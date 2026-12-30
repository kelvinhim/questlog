/**
 * QuestLog Free Cloudflare Worker Bridge (iCloud Calendars + Read-Only Work Google Calendar & Starred Gmail)
 *
 * Free Tier Limits (more than enough for personal use):
 * - Workers: 100,000 requests/day FREE
 * - Workers KV: 100,000 reads/day, 1,000 writes/day FREE
 *
 * Required Bindings in Cloudflare Dashboard -> Worker -> Settings:
 * 1. KV Namespace Binding: Variable name = `QL_BRIDGE`
 * 2. Environment Variable (Secret): Name = `BRIDGE_TOKEN`, Value = <your own random passphrase/secret>
 * 3. Optional Variable: Name = `ALLOWED_ORIGINS`, Value = `https://kelvinhim.github.io`
 *
 * STRICT SECURITY GUARANTEE:
 * - This Worker NEVER holds Gmail/Calendar write credentials and NEVER sends emails or modifies calendars.
 * - It only accepts read-only snapshots pushed by your own iPhone Apple Shortcut & your own read-only Google Apps Script.
 */

const DEFAULT_ALLOWED_ORIGINS = [
  "https://kelvinhim.github.io",
  "http://localhost:8787",
  "http://localhost:8080",
  "http://localhost:4173",
  "http://127.0.0.1:8080",
];

function buildCorsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const extra = String(env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const allowed = new Set([...DEFAULT_ALLOWED_ORIGINS, ...extra]);
  const allowOrigin =
    allowed.has(origin) || origin.startsWith("http://localhost:") || origin.startsWith("http://127.0.0.1:")
      ? origin
      : "https://kelvinhim.github.io";

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function jsonResponse(data, status, corsHeaders) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...corsHeaders,
    },
  });
}

function timingSafeEqual(a, b) {
  const strA = String(a || "");
  const strB = String(b || "");
  if (!strA || strA.length !== strB.length) return false;
  let diff = 0;
  for (let i = 0; i < strA.length; i += 1) {
    diff |= strA.charCodeAt(i) ^ strB.charCodeAt(i);
  }
  return diff === 0;
}

function isAuthorized(request, env) {
  const expected = String(env.BRIDGE_TOKEN || "").trim();
  if (!expected) return false;
  const auth = request.headers.get("Authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "").trim();
  return timingSafeEqual(token, expected);
}

/**
 * Tolerantly parses events from either JSON `{ events: [...] }`, a raw JSON array,
 * or Apple Shortcuts newline/pipe-delimited text (`title|||start|||end|||calendar|||allDay|||location`).
 */
function parseIncomingEvents(rawBody, defaultSource = "icloud") {
  let list = [];
  if (rawBody && typeof rawBody === "object") {
    if (Array.isArray(rawBody)) {
      list = rawBody;
    } else if (Array.isArray(rawBody.events)) {
      list = rawBody.events;
    } else if (typeof rawBody.eventsText === "string") {
      list = parseDelimitedLines(rawBody.eventsText, defaultSource);
    } else if (typeof rawBody.text === "string") {
      list = parseDelimitedLines(rawBody.text, defaultSource);
    }
  } else if (typeof rawBody === "string") {
    const trimmed = rawBody.trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        return parseIncomingEvents(JSON.parse(trimmed), defaultSource);
      } catch {
        list = parseDelimitedLines(trimmed, defaultSource);
      }
    } else {
      list = parseDelimitedLines(trimmed, defaultSource);
    }
  }

  return list
    .map((ev, idx) => normalizeEvent(ev, defaultSource, idx))
    .filter(Boolean)
    .slice(0, 80);
}

function parseDelimitedLines(text, defaultSource) {
  return String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.includes("|||") ? line.split("|||") : line.split("|");
      return {
        title: (parts[0] || "").trim(),
        start: (parts[1] || "").trim(),
        end: (parts[2] || "").trim(),
        calendar: (parts[3] || (defaultSource === "work" ? "工作" : "個人")).trim(),
        allDay: /^(true|1|yes|是)$/i.test(String(parts[4] || "").trim()),
        location: (parts[5] || "").trim(),
        source: defaultSource,
      };
    });
}

function normalizeEvent(ev, defaultSource, idx) {
  if (!ev || typeof ev !== "object") return null;
  const title = String(ev.title || ev.summary || "").trim();
  const start = String(ev.start || ev.startTime || "").trim();
  if (!title || !start) return null;
  return {
    id: String(ev.id || `${defaultSource}-${idx}-${start}`).slice(0, 120),
    title: title.slice(0, 140),
    start,
    end: String(ev.end || ev.endTime || "").trim(),
    calendar: String(ev.calendar || ev.calendarName || (defaultSource === "work" ? "工作" : "個人")).trim().slice(0, 60),
    allDay: Boolean(ev.allDay || ev.isAllDay),
    location: String(ev.location || "").trim().slice(0, 100),
    source: String(ev.source || defaultSource),
  };
}

function normalizeStarredEmails(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .map((m) => {
      if (!m || typeof m !== "object") return null;
      const threadId = String(m.threadId || m.id || "").trim();
      const subject = String(m.subject || "").trim();
      if (!threadId || !subject) return null;
      return {
        threadId: threadId.slice(0, 80),
        subject: subject.slice(0, 160),
        from: String(m.from || "").trim().slice(0, 100),
        date: String(m.date || "").trim().slice(0, 40),
        snippet: String(m.snippet || "").trim().slice(0, 220),
        url: String(m.url || `https://mail.google.com/mail/u/0/#inbox/${encodeURIComponent(threadId)}`).slice(0, 240),
      };
    })
    .filter(Boolean)
    .slice(0, 25);
}

async function readBodyFlexible(request) {
  const ct = (request.headers.get("Content-Type") || "").toLowerCase();
  const rawText = await request.text();
  if (!rawText.trim()) return {};
  if (ct.includes("application/json") || rawText.trim().startsWith("{") || rawText.trim().startsWith("[")) {
    try {
      return JSON.parse(rawText);
    } catch {
      return rawText;
    }
  }
  return rawText;
}

export default {
  async fetch(request, env) {
    const cors = buildCorsHeaders(request, env);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "GET" && (path === "/" || path === "/health")) {
      return jsonResponse(
        {
          ok: true,
          service: "questlog-bridge",
          hasKv: Boolean(env.QL_BRIDGE),
          hasToken: Boolean(env.BRIDGE_TOKEN),
          now: new Date().toISOString(),
        },
        200,
        cors
      );
    }

    if (!env.QL_BRIDGE) {
      return jsonResponse({ ok: false, error: "KV namespace binding `QL_BRIDGE` is missing." }, 500, cors);
    }

    if (!isAuthorized(request, env)) {
      return jsonResponse({ ok: false, error: "Unauthorized: invalid or missing Bearer BRIDGE_TOKEN." }, 401, cors);
    }

    // 1. Ingest iCloud Calendars (pushed by iPhone Apple Shortcuts)
    if (request.method === "POST" && path === "/ingest/icloud-calendar") {
      const body = await readBodyFlexible(request);
      const events = parseIncomingEvents(body, "icloud");
      const record = {
        updatedAt: new Date().toISOString(),
        count: events.length,
        events,
      };
      await env.QL_BRIDGE.put("cal:icloud", JSON.stringify(record));
      return jsonResponse({ ok: true, source: "icloud", storedEvents: events.length, updatedAt: record.updatedAt }, 200, cors);
    }

    // 2. Ingest Read-Only Work Google Calendar + Starred Gmail (pushed by Google Apps Script)
    if (request.method === "POST" && path === "/ingest/work-google") {
      const body = await readBodyFlexible(request);
      const calendarEvents = parseIncomingEvents(
        body?.calendarEvents ? { events: body.calendarEvents } : body,
        "work"
      );
      const starredEmails = normalizeStarredEmails(body?.starredEmails || []);
      const record = {
        updatedAt: new Date().toISOString(),
        calendarCount: calendarEvents.length,
        emailCount: starredEmails.length,
        calendarEvents,
        starredEmails,
      };
      await env.QL_BRIDGE.put("work:google", JSON.stringify(record));
      return jsonResponse(
        {
          ok: true,
          source: "work-google",
          storedEvents: calendarEvents.length,
          storedEmails: starredEmails.length,
          updatedAt: record.updatedAt,
        },
        200,
        cors
      );
    }

    // 3. Read Combined Feed for QuestLog Frontend
    if (request.method === "GET" && path === "/feed") {
      const [icloudRaw, workRaw] = await Promise.all([
        env.QL_BRIDGE.get("cal:icloud", "json"),
        env.QL_BRIDGE.get("work:google", "json"),
      ]);

      const icloudEvents = Array.isArray(icloudRaw?.events) ? icloudRaw.events : [];
      const workEvents = Array.isArray(workRaw?.calendarEvents) ? workRaw.calendarEvents : [];
      const starredEmails = Array.isArray(workRaw?.starredEmails) ? workRaw.starredEmails : [];

      return jsonResponse(
        {
          ok: true,
          updatedAt: new Date().toISOString(),
          icloudUpdatedAt: icloudRaw?.updatedAt || null,
          workUpdatedAt: workRaw?.updatedAt || null,
          events: [...icloudEvents, ...workEvents],
          starredEmails,
        },
        200,
        cors
      );
    }

    return jsonResponse({ ok: false, error: `Route not found: ${request.method} ${path}` }, 404, cors);
  },
};
