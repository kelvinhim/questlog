/**
 * QuestLog Bridge Sync Service:
 * Connects to the user's free Cloudflare Worker Bridge (`GET /feed`, `GET /health`)
 * to merge:
 * 1. Multiple iCloud Calendars (pushed via iPhone Apple Shortcuts)
 * 2. Work Google Calendar (pushed via 100% Read-Only Google Apps Script)
 * 3. Starred / Pinned Work Gmail threads (100% Read-Only -> auto-synced into personal Todoist Work Zone)
 */

import { diffDaysYYYYMMDD, getHKDateStr } from "../utils/date.js";
import { apiRequest, recordDiag, setServiceHealth } from "./diagnostics.js";

const BRIDGE_CACHE_TTL_MS = 5 * 60 * 1000;
let lastFetchAt = 0;
let memorySnapshot = null;

export function hasBridgeConfigured(config) {
  return Boolean((config?.bridgeUrl || "").trim() && (config?.bridgeToken || "").trim());
}

export function normalizeBridgeUrl(rawUrl) {
  let clean = String(rawUrl || "").trim();
  if (!clean) return "";
  if (!/^https?:\/\//i.test(clean)) {
    clean = `https://${clean}`;
  }
  // Strip accidental trailing endpoint paths (/feed, /health, /ingest/...)
  clean = clean.replace(/\/(feed|health|ingest\/[^/?#]+)\/?$/i, "");
  return clean.replace(/\/+$/, "");
}

function getCleanBridgeUrl(config) {
  const url = normalizeBridgeUrl(config?.bridgeUrl);
  if (typeof window !== "undefined" && url) {
    try {
      const parsed = new URL(url);
      if (parsed.host === window.location.host || /github\.io$/i.test(parsed.hostname)) {
        throw new Error(
          `橋接網址填錯咗網頁本身（${parsed.host}），請改填你嘅 Cloudflare Worker 網址（例如 https://questlog-bridge.kelvinhimz.workers.dev）。`
        );
      }
    } catch (err) {
      if (err.message?.includes("橋接網址填錯")) throw err;
    }
  }
  return url;
}

function formatHKDateFromDate(date) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Hong_Kong",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return fmt.format(date);
}

function formatHKTimeFromDate(date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Hong_Kong",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function parseFlexibleDate(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s) return null;

  // Date-only YYYY-MM-DD -> treat as HKT midnight
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const d = new Date(`${s}T00:00:00+08:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // Common Apple Shortcuts format "2026-12-30 14:30" without timezone -> HKT
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(:\d{2})?$/.test(s)) {
    const normalized = s.replace(/\s+/, "T");
    const withSec = normalized.length === 16 ? `${normalized}:00` : normalized;
    const d = new Date(`${withSec}+08:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Classifies calendar name/source into visual color-coded tags for the Top Intel Bar.
 */
export function classifyCalendarTag(calendarName = "", source = "") {
  const name = String(calendarName || "").trim();
  const hay = `${name} ${source}`.toLowerCase();

  if (source === "work" || /工作|公司|work|office|business|client|emt/i.test(hay)) {
    return { key: "work", label: name && name !== "工作" ? `工作·${name.slice(0, 8)}` : "工作", colorClass: "cal-work" };
  }
  if (/屋企|家人|父母|爸媽|family|home|parents/i.test(hay)) {
    return { key: "family", label: name.slice(0, 10) || "屋企", colorClass: "cal-family" };
  }
  if (/朋友|friend|social|聚會|飯局|party/i.test(hay)) {
    return { key: "friends", label: name.slice(0, 10) || "朋友", colorClass: "cal-friends" };
  }
  if (/週末|weekend|假日|holiday|放假/i.test(hay)) {
    return { key: "weekend", label: name.slice(0, 10) || "週末", colorClass: "cal-weekend" };
  }
  return {
    key: "personal",
    label: name ? name.slice(0, 10) : "個人",
    colorClass: "cal-personal",
  };
}

/**
 * Normalizes and enriches raw events + starred emails into an actionable HKT timeline.
 */
export function compileBridgeSnapshot(rawFeed, now = new Date()) {
  const todayHK = getHKDateStr(now);
  const nowMs = now.getTime();
  const rawEvents = Array.isArray(rawFeed?.events) ? rawFeed.events : [];
  const rawEmails = Array.isArray(rawFeed?.starredEmails) ? rawFeed.starredEmails : [];

  const seen = new Set();
  const enriched = [];

  for (let i = 0; i < rawEvents.length; i += 1) {
    const ev = rawEvents[i];
    if (!ev?.title || !ev?.start) continue;
    const startDate = parseFlexibleDate(ev.start);
    if (!startDate) continue;
    const endDate = parseFlexibleDate(ev.end) || new Date(startDate.getTime() + 60 * 60 * 1000);
    const hkDate = formatHKDateFromDate(startDate);
    const diffDays = diffDaysYYYYMMDD(hkDate, todayHK);

    // Keep events from today up to +4 days ahead
    if (diffDays < 0 || diffDays > 4) continue;

    const dedupeKey = `${ev.title.trim().toLowerCase()}|${hkDate}|${ev.allDay ? "all" : formatHKTimeFromDate(startDate)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const tag = classifyCalendarTag(ev.calendar, ev.source);
    const startMs = startDate.getTime();
    const endMs = Math.max(endDate.getTime(), startMs + 15 * 60 * 1000);
    const isAllDay = Boolean(ev.allDay) || (/^\d{4}-\d{2}-\d{2}$/.test(String(ev.start).trim()));
    const isLive = !isAllDay && nowMs >= startMs && nowMs <= endMs;
    const isPast = !isAllDay && endMs < nowMs;
    const minsUntil = Math.round((startMs - nowMs) / 60000);

    let relativeLabel = "";
    if (isLive) {
      relativeLabel = "進行中";
    } else if (diffDays === 0) {
      if (isAllDay) relativeLabel = "今日全天";
      else if (minsUntil > 0 && minsUntil <= 60) relativeLabel = `${minsUntil} 分鐘後`;
      else if (minsUntil > 60 && minsUntil <= 360) relativeLabel = `${Math.floor(minsUntil / 60)} 小時後`;
      else if (isPast) relativeLabel = "已完結";
      else relativeLabel = "今日稍後";
    } else if (diffDays === 1) {
      relativeLabel = "聽日";
    } else if (diffDays === 2) {
      relativeLabel = "後日";
    } else {
      relativeLabel = `${diffDays} 日後`;
    }

    enriched.push({
      id: String(ev.id || `${ev.source || "cal"}-${i}`),
      title: String(ev.title).trim(),
      calendar: String(ev.calendar || tag.label).trim(),
      source: String(ev.source || "icloud"),
      location: String(ev.location || "").trim(),
      allDay: isAllDay,
      hkDate,
      diffDays,
      startTime: isAllDay ? "全天" : formatHKTimeFromDate(startDate),
      endTime: isAllDay ? "" : formatHKTimeFromDate(endDate),
      startMs,
      endMs,
      isLive,
      isPast,
      minsUntil,
      relativeLabel,
      tag,
    });
  }

  enriched.sort((a, b) => {
    if (a.diffDays !== b.diffDays) return a.diffDays - b.diffDays;
    if (a.allDay !== b.allDay) return a.allDay ? 1 : -1; // timed events above all-day noise
    return a.startMs - b.startMs;
  });

  const todayEvents = enriched.filter((e) => e.diffDays === 0);
  const todayRemaining = todayEvents.filter((e) => !e.isPast);
  const upcomingEvents = enriched.filter((e) => e.diffDays > 0);
  const liveEvent = todayEvents.find((e) => e.isLive) || null;
  const nextEvent =
    todayRemaining.find((e) => !e.isLive && !e.allDay) ||
    todayRemaining.find((e) => !e.isLive) ||
    upcomingEvents.find((e) => !e.allDay) ||
    upcomingEvents[0] ||
    null;

  const starredEmails = rawEmails
    .filter((m) => m && m.threadId && m.subject)
    .map((m) => ({
      threadId: String(m.threadId),
      subject: String(m.subject).trim(),
      from: String(m.from || "").trim(),
      date: String(m.date || "").trim(),
      snippet: String(m.snippet || "").trim(),
      url: String(m.url || `https://mail.google.com/mail/u/0/#inbox/${encodeURIComponent(m.threadId)}`),
    }))
    .slice(0, 25);

  const healthLedger = Array.isArray(rawFeed?.healthLedger) ? rawFeed.healthLedger.slice(0, 30) : [];
  const pendingTriggers = Array.isArray(rawFeed?.pendingTriggers) ? rawFeed.pendingTriggers.slice(0, 20) : [];

  return {
    updatedAt: rawFeed?.updatedAt || new Date().toISOString(),
    icloudUpdatedAt: rawFeed?.icloudUpdatedAt || null,
    workUpdatedAt: rawFeed?.workUpdatedAt || null,
    healthUpdatedAt: rawFeed?.healthUpdatedAt || null,
    events: enriched,
    todayEvents,
    todayRemaining,
    upcomingEvents,
    liveEvent,
    nextEvent,
    starredEmails,
    healthLedger,
    pendingTriggers,
  };
}

/**
 * Acknowledges processed silent background triggers so they are cleared from Cloudflare KV.
 */
export async function ackBridgeTriggers(config, ids = []) {
  if (!hasBridgeConfigured(config) || !Array.isArray(ids) || !ids.length) return false;
  const baseUrl = getCleanBridgeUrl(config);
  const token = String(config.bridgeToken || "").trim();
  try {
    await apiRequest({
      service: "Bridge Sync",
      operation: "Ack Background Triggers",
      url: `${baseUrl}/trigger/ack`,
      options: {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ids }),
      },
      timeoutMs: 10000,
    });
    if (memorySnapshot && Array.isArray(memorySnapshot.pendingTriggers)) {
      const idSet = new Set(ids.map((x) => String(x)));
      memorySnapshot.pendingTriggers = memorySnapshot.pendingTriggers.filter((t) => !idSet.has(String(t?.id)));
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Fetches latest combined feed from the user's Cloudflare Worker Bridge.
 */
export async function fetchBridgeFeed(config, { force = false } = {}) {
  if (!hasBridgeConfigured(config)) {
    setServiceHealth("bridge", "idle", "未設定橋接");
    return null;
  }

  if (!force && memorySnapshot && Date.now() - lastFetchAt < BRIDGE_CACHE_TTL_MS) {
    return { raw: memorySnapshot, compiled: compileBridgeSnapshot(memorySnapshot) };
  }

  const baseUrl = getCleanBridgeUrl(config);
  const token = String(config.bridgeToken || "").trim();

  try {
    const res = await apiRequest({
      service: "Bridge Sync",
      operation: "Fetch Calendars, Health & Starred Gmail",
      url: `${baseUrl}/feed`,
      options: {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      },
      timeoutMs: 12000,
    });

    if (!res.data || res.data.ok === false) {
      throw new Error(res.data?.error || "Bridge 回傳格式異常");
    }

    memorySnapshot = res.data;
    lastFetchAt = Date.now();
    const compiled = compileBridgeSnapshot(res.data);

    setServiceHealth(
      "bridge",
      "ok",
      `今日 ${compiled.todayEvents.length} 行程 · ${compiled.starredEmails.length} 星標 · ${compiled.healthLedger.length} 日健康`
    );
    recordDiag({
      source: "Bridge · Sync",
      ok: true,
      statusCode: res.status,
      ms: res.ms,
      summary: `已同步 ${compiled.events.length} 項行程、${compiled.starredEmails.length} 封星標郵件與 ${compiled.healthLedger.length} 日 Apple Health 數據`,
    });

    return { raw: res.data, compiled };
  } catch (err) {
    setServiceHealth("bridge", "err", err.message);
    throw err;
  }
}

export async function testBridgeConnection(config) {
  if (!hasBridgeConfigured(config)) {
    throw new Error("請先填入 Cloudflare Worker 網址同橋接密鑰（BRIDGE_TOKEN）。");
  }
  const baseUrl = getCleanBridgeUrl(config);
  const healthRes = await apiRequest({
    service: "Bridge Sync",
    operation: "Health Check",
    url: `${baseUrl}/health`,
    options: { method: "GET", headers: { Accept: "application/json" } },
    timeoutMs: 10000,
  });
  if (!healthRes.data?.hasKv) {
    throw new Error("Worker 已啟動，但未綁定 KV Namespace `QL_BRIDGE`，請檢查 Cloudflare Settings → Bindings。");
  }
  if (!healthRes.data?.hasToken) {
    throw new Error("Worker 已啟動，但未設定 Secret `BRIDGE_TOKEN`，請檢查 Cloudflare Settings → Variables and Secrets。");
  }

  const feedResult = await fetchBridgeFeed(config, { force: true });
  return {
    ms: healthRes.ms,
    todayCount: feedResult?.compiled?.todayEvents?.length || 0,
    totalCount: feedResult?.compiled?.events?.length || 0,
    emailCount: feedResult?.compiled?.starredEmails?.length || 0,
    healthDaysCount: feedResult?.compiled?.healthLedger?.length || 0,
  };
}

/**
 * Compiles merged iCloud + Work Google Calendar events into a compact prompt block for Gemini AI.
 */
export function buildCalendarPromptContext(compiled) {
  if (!compiled || (!compiled.todayEvents?.length && !compiled.upcomingEvents?.length)) return "";
  const lines = ["【用戶真實行事曆（已整合多組 iCloud 日曆＋工作 Google 日曆）】"];
  if (compiled.todayEvents.length) {
    lines.push("今日行程：");
    for (const ev of compiled.todayEvents.slice(0, 8)) {
      const loc = ev.location ? ` @${ev.location}` : "";
      lines.push(`- ${ev.startTime}${ev.endTime ? `–${ev.endTime}` : ""} [${ev.tag.label}] ${ev.title}${loc}${ev.isPast ? " (已完結)" : ""}`);
    }
  } else {
    lines.push("今日暫無已登記嘅日曆會議／約會。");
  }
  if (compiled.upcomingEvents.length) {
    lines.push("未來 1–3 日重點行程：");
    for (const ev of compiled.upcomingEvents.slice(0, 5)) {
      lines.push(`- ${ev.relativeLabel} ${ev.startTime} [${ev.tag.label}] ${ev.title}`);
    }
  }
  return lines.join("\n");
}

/**
 * Generates a ready-to-paste 100% Read-Only Google Apps Script pre-filled with the user's Worker URL & Token.
 */
export function buildWorkAppsScriptCode(bridgeUrl = "", bridgeToken = "") {
  const cleanUrl = normalizeBridgeUrl(bridgeUrl) || "https://YOUR-WORKER-NAME.YOUR-SUBDOMAIN.workers.dev";
  const cleanTok = String(bridgeToken || "").trim() || "YOUR_OWN_SECRET_BRIDGE_TOKEN";
  return `/**
 * QuestLog Work Google Read-Only Sync (100% 唯讀 — 絕無發送／回覆／修改權限)
 * 只同步：1. 今日＋未來 3 日工作 Google 日曆  2. 已加星號（Starred/Pinned）工作 Gmail
 */
const WORKER_URL = ${JSON.stringify(cleanUrl)};
const BRIDGE_TOKEN = ${JSON.stringify(cleanTok)};
const DAYS_AHEAD = 3;
const MAX_STARRED_EMAILS = 25;
// 按最新有活動時間排序；如果想同步超過 30 日嘅全部星標郵件，改為 "is:starred"
const STARRED_GMAIL_QUERY = "is:starred newer_than:30d";

function syncWorkGoogleReadOnly() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const end = new Date(start.getTime() + (DAYS_AHEAD + 1) * 24 * 60 * 60 * 1000);

  const cal = CalendarApp.getDefaultCalendar();
  const rawEvents = cal ? cal.getEvents(start, end) : [];
  const calendarEvents = [];

  for (var i = 0; i < rawEvents.length && calendarEvents.length < 40; i++) {
    var ev = rawEvents[i];
    if (ev.getMyStatus && ev.getMyStatus() === CalendarApp.GuestStatus.NO) continue;
    calendarEvents.push({
      id: ev.getId(),
      title: ev.getTitle() || "(無標題會議)",
      start: ev.getStartTime().toISOString(),
      end: ev.getEndTime().toISOString(),
      allDay: ev.isAllDayEvent(),
      location: ev.getLocation() || "",
      calendar: "工作",
      source: "work",
    });
  }

  // 嚴格只讀已加星號郵件（完全無寫入或回覆呼叫）
  const threads = GmailApp.search(STARRED_GMAIL_QUERY, 0, MAX_STARRED_EMAILS);
  const starredEmails = [];
  for (var j = 0; j < threads.length; j++) {
    var thread = threads[j];
    var msgs = thread.getMessages();
    var lastMsg = msgs.length ? msgs[msgs.length - 1] : null;
    if (!lastMsg) continue;
    var snippet = "";
    try { snippet = (lastMsg.getPlainBody() || "").replace(/\\s+/g, " ").trim().slice(0, 160); } catch (e) {}
    var tid = thread.getId();
    starredEmails.push({
      threadId: tid,
      subject: thread.getFirstMessageSubject() || "(無主旨郵件)",
      from: lastMsg.getFrom() || "",
      date: lastMsg.getDate().toISOString(),
      snippet: snippet,
      url: "https://mail.google.com/mail/u/0/#inbox/" + encodeURIComponent(tid),
    });
  }

  const res = UrlFetchApp.fetch(WORKER_URL + "/ingest/work-google", {
    method: "post",
    contentType: "application/json",
    headers: { Authorization: "Bearer " + BRIDGE_TOKEN },
    payload: JSON.stringify({ calendarEvents: calendarEvents, starredEmails: starredEmails }),
    muteHttpExceptions: true,
  });
  Logger.log("QuestLog Sync HTTP " + res.getResponseCode() + ": " + res.getContentText());
  if (res.getResponseCode() >= 300) throw new Error(res.getContentText());
}`;
}

/**
 * Generates an Apple Shortcuts AI setup prompt pre-filled with the user's Worker URL & Token
 * to sync multiple native iPhone iCloud Calendars silently on a daily schedule.
 */
export function buildICloudCalendarShortcutPrompt(bridgeUrl = "", bridgeToken = "") {
  const cleanUrl = normalizeBridgeUrl(bridgeUrl) || "https://YOUR-WORKER-NAME.YOUR-SUBDOMAIN.workers.dev";
  const cleanTok = String(bridgeToken || "").trim() || "YOUR_OWN_SECRET_BRIDGE_TOKEN";
  return [
    "請幫我喺 Apple 捷徑（Shortcuts）建立一個名為「QuestLog 同步 iCloud 日曆」嘅捷徑同定時個人自動化：",
    "1. 動作一「尋找日曆行程 (Find Calendar Events)」：篩選「開始日期」喺未來 4 日內（由今日開始計 4 日），並且喺「日曆」篩選中揀選我所有要同步嘅 iCloud 日曆（Personal Weekday、Personal Weekend、朋友、屋企等；注意如果同時篩多過一個日曆，篩選條件頂部要揀「任何 (ANY)」而唔係「全部 (ALL)」），按開始日期由舊至新排序。",
    "2. 動作二「重複每一個項目 (Repeat with Each)」上述日曆行程：",
    "   - 喺重複區塊入面建立一個「文字 (Text)」動作，格式用三個豎線分隔：",
    "     `標題|||開始日期(ISO 8601)|||結束日期(ISO 8601)|||日曆名稱|||是否全天|||位置`",
    "     （即：Repeat Item 的 Title ||| Start Date (ISO 8601) ||| End Date (ISO 8601) ||| Calendar ||| Is All Day ||| Location）",
    "3. 動作三「合併文字 (Combine Text)」：將「重複結果 (Repeat Results)」以「換行 (New Lines)」合併。",
    `4. 動作四「取得 URL 內容 (Get Contents of URL)」：`,
    `   - URL：${cleanUrl}/ingest/icloud-calendar`,
    "   - 方法 (Method)：POST",
    "   - 標頭 (Headers)：",
    `     • Authorization = Bearer ${cleanTok}`,
    "     • Content-Type = application/json",
    "   - 要求內文 (Request Body)：JSON，加入一個欄位 `eventsText`，值為上面「合併文字」嘅結果。",
    "5. 個人自動化設定：建立「特定時間 (Time of Day)」自動化（每日 08:45、13:00、18:30 各一次），設為「立即執行 (Run Immediately)」並執行「QuestLog 同步 iCloud 日曆」。",
  ].join("\n");
}

/**
 * Generates an Apple Shortcuts AI setup prompt pre-filled with the user's Worker URL & Token
 * to sync Apple Health daily telemetry (supporting irregular wake times + checkpoint catch-up).
 */
export function buildAppleHealthShortcutPrompt(bridgeUrl = "", bridgeToken = "") {
  const cleanUrl = normalizeBridgeUrl(bridgeUrl) || "https://YOUR-WORKER-NAME.YOUR-SUBDOMAIN.workers.dev";
  const cleanTok = String(bridgeToken || "").trim() || "YOUR_OWN_SECRET_BRIDGE_TOKEN";
  return [
    "請幫我喺 iPhone Apple 捷徑（Shortcuts）建立一個名為「QuestLog 同步 Apple Health」嘅捷徑（首次執行時我會授權 Apple Health 唯讀權限），支援不定時起身＋手動一鍵補追同步：",
    `1. （可選補追檢查）動作「取得 URL 內容 (Get Contents of URL)」：GET ${cleanUrl}/health/checkpoint，Header 加 \`Authorization: Bearer ${cleanTok}\`，可確認上次同步時間（亦可直接同步今日完整摘要，Worker 會按香港日期冪等合併唔會重複計分）。`,
    "2. 讀取今日（開始日期 = 今日）嘅 Apple Health 樣本（Find Health Samples）：",
    "   - `steps`：步數（Steps）→ 今日總和（Sum）",
    "   - `exerciseMinutes`：運動時間（Apple Exercise Time，分鐘）→ 今日總和",
    "   - `activeKcal`：活動能量（Active Energy，kcal）→ 今日總和",
    "   - `standHours`：站立小時（Apple Stand Hour）→ 今日計數",
    "   - `sleepHours`：睡眠分析（Sleep Analysis，過去 24 小時內結束於今日嘅「已入睡 / Asleep」總時數；直接傳小時或分鐘都可以，Worker 會自動換算）",
    "   - `restingHr`：靜息心率（Resting Heart Rate，最近 1 筆，bpm）",
    "   - `hrvMs`：心率變異度（Heart Rate Variability SDNN，最近 1 筆，ms）",
    "   - `bodyWeightKg`：體重（Weight，最近 1 筆，kg）",
    "   - `mindfulMinutes`：正念分鐘數（Mindful Minutes，今日總和，選填）",
    "   - `vo2Max`：最大攝氧量（VO2 Max，最近 1 筆，選填）",
    "   - `workoutsText`：今日「體能訓練 (Workouts)」每項以 `訓練類型|||時長分鐘|||卡路里|||開始時間` 換行合併（選填）",
    "3. 動作「取得 URL 內容 (Get Contents of URL)」上傳至我私人嘅 Cloudflare Worker：",
    `   - URL：${cleanUrl}/ingest/health`,
    "   - 方法 (Method)：POST",
    "   - 標頭 (Headers)：",
    `     • Authorization = Bearer ${cleanTok}`,
    "     • Content-Type = application/json",
    "   - 要求內文 (Request Body)：JSON，包含欄位：`date`（今日 YYYY-MM-DD）、`steps`、`exerciseMinutes`、`activeKcal`、`standHours`、`sleepHours`、`restingHr`、`hrvMs`、`bodyWeightKg`、`mindfulMinutes`、`vo2Max`、`workoutsText`。",
    "4. 觸發方式（配合不定時作息）：",
    "   - 將此捷徑加去 iPhone 主畫面／控制中心，幾點起身都可以一撳即同步；",
    "   - 再加兩個個人自動化（全部設為「立即執行」）：(a)「體能訓練結束時 (When Workout Ends)」自動跑一次；(b)「睡眠結束／起床時 (Waking Up)」或每日 22:30 晚間自動補齊一次。",
  ].join("\n");
}
