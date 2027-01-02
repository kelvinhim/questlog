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
  "https://questlog.teambhjs.com",
  "https://kelvinhim.github.io",
  "http://localhost:8787",
  "http://localhost:8080",
  "http://localhost:4173",
  "http://127.0.0.1:8080",
];

function getHKDateStr(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Hong_Kong",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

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
      : "https://questlog.teambhjs.com";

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

// ==========================================
// Apple Health 30-Day Rolling Ledger Helpers
// ==========================================
function toCleanNum(val, { min = 0, max = 999999, decimals = 1 } = {}) {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "boolean") return null;
  const cleaned = typeof val === "string" ? val.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/)?.[0] : val;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  const factor = 10 ** decimals;
  return Math.round(n * factor) / factor;
}

function normalizeDateKey(raw, fallbackDate) {
  const s = String(raw || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (s) {
    const parsed = new Date(s);
    if (!Number.isNaN(parsed.getTime())) return getHKDateStr(parsed);
  }
  return fallbackDate;
}

function normalizeWorkouts(rawWorkouts, workoutsText = "") {
  const list = [];
  if (Array.isArray(rawWorkouts)) {
    for (const w of rawWorkouts) {
      if (!w) continue;
      if (typeof w === "string") {
        const clean = w.trim();
        if (clean) list.push({ type: clean.slice(0, 50), durationMin: null, kcal: null, start: "" });
      } else if (typeof w === "object") {
        const type = String(w.type || w.name || w.activity || "運動").trim().slice(0, 50);
        if (!type) continue;
        list.push({
          type,
          durationMin: toCleanNum(w.durationMin ?? w.duration ?? w.minutes, { min: 1, max: 720, decimals: 0 }),
          kcal: toCleanNum(w.kcal ?? w.activeKcal ?? w.calories, { min: 0, max: 8000, decimals: 0 }),
          start: String(w.start || w.startTime || "").trim().slice(0, 40),
        });
      }
    }
  }
  if (typeof workoutsText === "string" && workoutsText.trim()) {
    for (const line of workoutsText.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const parts = trimmed.includes("|||") ? trimmed.split("|||") : trimmed.split("|");
      const type = String(parts[0] || "").trim().slice(0, 50);
      if (!type) continue;
      list.push({
        type,
        durationMin: toCleanNum(parts[1], { min: 1, max: 720, decimals: 0 }),
        kcal: toCleanNum(parts[2], { min: 0, max: 8000, decimals: 0 }),
        start: String(parts[3] || "").trim().slice(0, 40),
      });
    }
  }
  return list.slice(0, 12);
}

function normalizeHealthDayPatch(raw, fallbackDate) {
  if (!raw || typeof raw !== "object") return null;
  const date = normalizeDateKey(raw.date || raw.day || raw.hkDate, fallbackDate);

  let sleepHours = toCleanNum(raw.sleepHours ?? raw.sleep, { min: 0, max: 1440, decimals: 2 });
  if (sleepHours !== null && sleepHours > 24) {
    // Auto-convert Apple Shortcuts minutes (e.g. 435 min -> 7.25 hr)
    sleepHours = Math.round((sleepHours / 60) * 100) / 100;
  }
  if (sleepHours === null && raw.sleepMinutes !== undefined) {
    const mins = toCleanNum(raw.sleepMinutes, { min: 1, max: 1440, decimals: 0 });
    if (mins !== null) sleepHours = Math.round((mins / 60) * 100) / 100;
  }
  if (sleepHours !== null && sleepHours > 24) sleepHours = null;

  return {
    date,
    steps: toCleanNum(raw.steps ?? raw.stepCount, { min: 0, max: 200000, decimals: 0 }),
    exerciseMinutes: toCleanNum(raw.exerciseMinutes ?? raw.exerciseMin ?? raw.exercise, { min: 0, max: 1440, decimals: 0 }),
    activeKcal: toCleanNum(raw.activeKcal ?? raw.activeCalories ?? raw.activeEnergy, { min: 0, max: 15000, decimals: 0 }),
    standHours: toCleanNum(raw.standHours ?? raw.standHr, { min: 0, max: 24, decimals: 0 }),
    sleepHours,
    sleepStart: String(raw.sleepStart || raw.bedtime || "").trim().slice(0, 40) || null,
    sleepEnd: String(raw.sleepEnd || raw.wakeTime || "").trim().slice(0, 40) || null,
    restingHr: toCleanNum(raw.restingHr ?? raw.restingHeartRate ?? raw.rhr, { min: 25, max: 180, decimals: 0 }),
    hrvMs: toCleanNum(raw.hrvMs ?? raw.hrv, { min: 5, max: 300, decimals: 0 }),
    bodyWeightKg: toCleanNum(raw.bodyWeightKg ?? raw.weightKg ?? raw.weight, { min: 25, max: 300, decimals: 1 }),
    mindfulMinutes: toCleanNum(raw.mindfulMinutes ?? raw.mindfulness, { min: 0, max: 600, decimals: 0 }),
    vo2Max: toCleanNum(raw.vo2Max ?? raw.vo2max, { min: 10, max: 95, decimals: 1 }),
    workouts: normalizeWorkouts(raw.workouts, raw.workoutsText),
    overwrite: Boolean(raw.overwrite),
  };
}

function parseHealthIngestPayload(body, now = new Date()) {
  const todayHK = getHKDateStr(now);
  if (!body || typeof body !== "object") return [];

  if (Array.isArray(body)) {
    return body.map((item) => normalizeHealthDayPatch(item, todayHK)).filter(Boolean);
  }
  if (Array.isArray(body.days)) {
    return body.days.map((item) => normalizeHealthDayPatch(item, todayHK)).filter(Boolean);
  }
  if (body.days && typeof body.days === "object") {
    return Object.entries(body.days)
      .map(([dateKey, item]) => normalizeHealthDayPatch({ ...(item || {}), date: item?.date || dateKey }, todayHK))
      .filter(Boolean);
  }
  const single = normalizeHealthDayPatch(body, todayHK);
  return single ? [single] : [];
}

function mergeCumulative(existingVal, incomingVal, overwrite) {
  if (incomingVal === null || incomingVal === undefined) return existingVal ?? null;
  if (overwrite || existingVal === null || existingVal === undefined) return incomingVal;
  return Math.max(Number(existingVal) || 0, Number(incomingVal) || 0);
}

function mergeLatest(existingVal, incomingVal) {
  if (incomingVal === null || incomingVal === undefined || incomingVal === "") return existingVal ?? null;
  if (typeof incomingVal === "number" && incomingVal <= 0 && existingVal > 0) return existingVal;
  return incomingVal;
}

function mergeWorkoutLists(existing = [], incoming = []) {
  const merged = [];
  const seen = new Set();
  for (const w of [...(Array.isArray(existing) ? existing : []), ...(Array.isArray(incoming) ? incoming : [])]) {
    if (!w || !w.type) continue;
    const key = `${String(w.type).toLowerCase()}|${w.durationMin || 0}|${String(w.start || "").slice(0, 16)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(w);
  }
  return merged.slice(0, 12);
}

function mergeHealthDayRecord(existing, patch, nowIso) {
  const prev = existing && typeof existing === "object" ? existing : { date: patch.date };
  const ow = Boolean(patch.overwrite);
  return {
    date: patch.date,
    steps: mergeCumulative(prev.steps, patch.steps, ow),
    exerciseMinutes: mergeCumulative(prev.exerciseMinutes, patch.exerciseMinutes, ow),
    activeKcal: mergeCumulative(prev.activeKcal, patch.activeKcal, ow),
    standHours: mergeCumulative(prev.standHours, patch.standHours, ow),
    mindfulMinutes: mergeCumulative(prev.mindfulMinutes, patch.mindfulMinutes, ow),
    sleepHours: mergeLatest(prev.sleepHours, patch.sleepHours),
    sleepStart: mergeLatest(prev.sleepStart, patch.sleepStart),
    sleepEnd: mergeLatest(prev.sleepEnd, patch.sleepEnd),
    restingHr: mergeLatest(prev.restingHr, patch.restingHr),
    hrvMs: mergeLatest(prev.hrvMs, patch.hrvMs),
    bodyWeightKg: mergeLatest(prev.bodyWeightKg, patch.bodyWeightKg),
    vo2Max: mergeLatest(prev.vo2Max, patch.vo2Max),
    workouts: mergeWorkoutLists(prev.workouts, patch.workouts),
    source: "apple_health",
    updatedAt: nowIso,
  };
}

function trimHealthDaysMap(daysMap, maxDays = 30) {
  const sortedKeys = Object.keys(daysMap || {})
    .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k))
    .sort((a, b) => (a < b ? 1 : -1))
    .slice(0, maxDays);
  const next = {};
  for (const k of sortedKeys) next[k] = daysMap[k];
  return { days: next, sortedKeys };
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
          version: "v3-triggers",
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

    // 3. Apple Health Checkpoint (so Apple Shortcuts knows last sync time for delta catch-up)
    if (request.method === "GET" && path === "/health/checkpoint") {
      const ledger = await env.QL_BRIDGE.get("health:ledger", "json");
      const days = ledger?.days && typeof ledger.days === "object" ? ledger.days : {};
      const keys = Object.keys(days).sort((a, b) => (a < b ? 1 : -1));
      return jsonResponse(
        {
          ok: true,
          lastSyncedAt: ledger?.updatedAt || null,
          latestDate: keys[0] || null,
          daysStored: keys.length,
          todayHK: getHKDateStr(),
        },
        200,
        cors
      );
    }

    // 4. Ingest Apple Health Daily Telemetry (pushed by iPhone Apple Shortcuts with user approval)
    if (request.method === "POST" && path === "/ingest/health") {
      const body = await readBodyFlexible(request);
      const now = new Date();
      const nowIso = now.toISOString();
      const patches = parseHealthIngestPayload(body, now);
      if (!patches.length) {
        return jsonResponse({ ok: false, error: "No valid health payload fields found." }, 400, cors);
      }

      const existingLedger = (await env.QL_BRIDGE.get("health:ledger", "json")) || {};
      const daysMap = existingLedger?.days && typeof existingLedger.days === "object" ? { ...existingLedger.days } : {};

      const updatedDates = [];
      for (const patch of patches) {
        daysMap[patch.date] = mergeHealthDayRecord(daysMap[patch.date], patch, nowIso);
        if (!updatedDates.includes(patch.date)) updatedDates.push(patch.date);
      }

      const { days, sortedKeys } = trimHealthDaysMap(daysMap, 30);
      const nextLedger = {
        updatedAt: nowIso,
        latestDate: sortedKeys[0] || null,
        days,
      };
      await env.QL_BRIDGE.put("health:ledger", JSON.stringify(nextLedger));

      return jsonResponse(
        {
          ok: true,
          source: "apple-health",
          updatedDates,
          daysStored: sortedKeys.length,
          latestDate: nextLedger.latestDate,
          updatedAt: nowIso,
        },
        200,
        cors
      );
    }

    // 5. Silent Background Trigger Queue (avoids iOS Shortcuts launching Safari!)
    if (request.method === "POST" && path === "/trigger/queue") {
      const body = await readBodyFlexible(request);
      const action = String(body?.action || "").trim().toLowerCase();
      const allowedActions = new Set(["ai_briefing", "gym_done", "dog_done", "custom"]);
      if (!allowedActions.has(action)) {
        return jsonResponse(
          { ok: false, error: "Invalid trigger action. Expected: ai_briefing | gym_done | dog_done | custom" },
          400,
          cors
        );
      }

      const nowMs = Date.now();
      const title = String(body?.title || "").trim().slice(0, 80);
      const stat = ["STR", "INT", "VIT", "CHA"].includes(body?.stat) ? body.stat : null;
      const xp = toCleanNum(body?.xp, { min: 5, max: 120, decimals: 0 });
      const existing = (await env.QL_BRIDGE.get("triggers:queue", "json")) || [];
      const queue = Array.isArray(existing) ? existing.slice(-20) : [];

      const duplicate = queue.find(
        (t) => t.action === action && (t.title || "") === title && nowMs - (Date.parse(t.createdAt) || 0) < 60000
      );
      if (duplicate) {
        return jsonResponse({ ok: true, deduped: true, queued: duplicate, pendingCount: queue.length }, 200, cors);
      }

      const item = {
        id: `trg-${nowMs.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        action,
        title,
        stat,
        xp,
        createdAt: new Date(nowMs).toISOString(),
        hkDate: getHKDateStr(new Date(nowMs)),
      };
      queue.push(item);
      const trimmed = queue.slice(-20);
      await env.QL_BRIDGE.put("triggers:queue", JSON.stringify(trimmed));
      return jsonResponse({ ok: true, queued: item, pendingCount: trimmed.length }, 200, cors);
    }

    // 6. Acknowledge Processed Triggers from Home Screen PWA
    if (request.method === "POST" && path === "/trigger/ack") {
      const body = await readBodyFlexible(request);
      const ids = new Set(Array.isArray(body?.ids) ? body.ids.map((x) => String(x)) : []);
      const existing = (await env.QL_BRIDGE.get("triggers:queue", "json")) || [];
      const remaining = Array.isArray(existing) ? existing.filter((t) => !ids.has(String(t?.id))) : [];
      await env.QL_BRIDGE.put("triggers:queue", JSON.stringify(remaining));
      return jsonResponse({ ok: true, acked: ids.size, remaining: remaining.length }, 200, cors);
    }

    // 7. Read Combined Feed for QuestLog Frontend (Calendars + Starred Gmail + 30-Day Health + Pending Triggers)
    if (request.method === "GET" && path === "/feed") {
      const [icloudRaw, workRaw, healthRaw, triggersRaw] = await Promise.all([
        env.QL_BRIDGE.get("cal:icloud", "json"),
        env.QL_BRIDGE.get("work:google", "json"),
        env.QL_BRIDGE.get("health:ledger", "json"),
        env.QL_BRIDGE.get("triggers:queue", "json"),
      ]);

      const icloudEvents = Array.isArray(icloudRaw?.events) ? icloudRaw.events : [];
      const workEvents = Array.isArray(workRaw?.calendarEvents) ? workRaw.calendarEvents : [];
      const starredEmails = Array.isArray(workRaw?.starredEmails) ? workRaw.starredEmails : [];
      const healthDaysMap = healthRaw?.days && typeof healthRaw.days === "object" ? healthRaw.days : {};
      const healthLedger = Object.keys(healthDaysMap)
        .sort((a, b) => (a < b ? 1 : -1))
        .slice(0, 30)
        .map((date) => ({ ...healthDaysMap[date], date }));
      const pendingTriggers = Array.isArray(triggersRaw) ? triggersRaw.slice(0, 20) : [];

      return jsonResponse(
        {
          ok: true,
          updatedAt: new Date().toISOString(),
          icloudUpdatedAt: icloudRaw?.updatedAt || null,
          workUpdatedAt: workRaw?.updatedAt || null,
          healthUpdatedAt: healthRaw?.updatedAt || null,
          events: [...icloudEvents, ...workEvents],
          starredEmails,
          healthLedger,
          pendingTriggers,
        },
        200,
        cors
      );
    }

    return jsonResponse({ ok: false, error: `Route not found: ${request.method} ${path}` }, 404, cors);
  },
};

