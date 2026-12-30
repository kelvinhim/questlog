/**
 * QuestLog Work Google Read-Only Sync (Google Apps Script)
 *
 * STRICT 100% READ-ONLY GUARANTEE:
 * - Only calls CalendarApp read methods (`getEvents`) and GmailApp read methods (`search`, `getMessages`).
 * - Contains ZERO write calls (no `sendEmail`, no `reply`, no `markRead`, no `createEvent`, no `moveToTrash`).
 * - Syncs ONLY:
 *   1. Today + next 3 days of your Work Google Calendar events
 *   2. Starred / pinned Gmail threads (`is:starred newer_than:14d`, max 15)
 *
 * Setup (in your Work Google Account):
 * 1. Open https://script.google.com -> "New project" -> name it "QuestLog Read-Only Sync"
 * 2. Paste this script and fill in WORKER_URL and BRIDGE_TOKEN below (or use Project Settings -> Script Properties).
 * 3. Click "Run" once on `syncWorkGoogleReadOnly` and approve the read-only permissions.
 * 4. Click Triggers (clock icon on left) -> Add Trigger -> `syncWorkGoogleReadOnly` -> Time-driven -> Every 30 minutes or Hour timer.
 */

const WORKER_URL = "https://YOUR-WORKER-NAME.YOUR-SUBDOMAIN.workers.dev";
const BRIDGE_TOKEN = "YOUR_OWN_SECRET_BRIDGE_TOKEN";
const DAYS_AHEAD = 3;
const MAX_STARRED_EMAILS = 25;
// Gmail 預設按「最新有活動／最新收發」排序；如需同步超過 30 日嘅全部星標郵件，可將下方改為 "is:starred"
const STARRED_GMAIL_QUERY = "is:starred newer_than:30d";

function syncWorkGoogleReadOnly() {
  const props = PropertiesService.getScriptProperties();
  const baseUrl = (props.getProperty("WORKER_URL") || WORKER_URL || "").replace(/\/+$/, "");
  const token = (props.getProperty("BRIDGE_TOKEN") || BRIDGE_TOKEN || "").trim();

  if (!baseUrl || baseUrl.indexOf("YOUR-WORKER-NAME") !== -1 || !token || token === "YOUR_OWN_SECRET_BRIDGE_TOKEN") {
    throw new Error("請先填入你的 Cloudflare Worker 網址（WORKER_URL）同自訂密鑰（BRIDGE_TOKEN）。");
  }

  // 1. Read-Only Work Google Calendar (Today 00:00 HKT -> +3 days)
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const end = new Date(start.getTime() + (DAYS_AHEAD + 1) * 24 * 60 * 60 * 1000);

  const cal = CalendarApp.getDefaultCalendar();
  const rawEvents = cal ? cal.getEvents(start, end) : [];
  const calendarEvents = [];

  for (var i = 0; i < rawEvents.length && calendarEvents.length < 40; i++) {
    var ev = rawEvents[i];
    // Skip events the user explicitly declined
    if (ev.getMyStatus && ev.getMyStatus() === CalendarApp.GuestStatus.NO) {
      continue;
    }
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

  // 2. Read-Only Starred / Pinned Gmail Threads ONLY (strictly zero write calls)
  const threads = GmailApp.search(STARRED_GMAIL_QUERY, 0, MAX_STARRED_EMAILS);
  const starredEmails = [];

  for (var j = 0; j < threads.length; j++) {
    var thread = threads[j];
    var messages = thread.getMessages();
    var lastMsg = messages.length ? messages[messages.length - 1] : null;
    if (!lastMsg) continue;

    var rawBody = "";
    try {
      rawBody = lastMsg.getPlainBody() || "";
    } catch (e) {
      rawBody = "";
    }
    var snippet = rawBody.replace(/\s+/g, " ").trim().slice(0, 160);
    var threadId = thread.getId();

    starredEmails.push({
      threadId: threadId,
      subject: thread.getFirstMessageSubject() || "(無主旨郵件)",
      from: lastMsg.getFrom() || "",
      date: lastMsg.getDate().toISOString(),
      snippet: snippet,
      url: "https://mail.google.com/mail/u/0/#inbox/" + encodeURIComponent(threadId),
    });
  }

  // 3. Push Read-Only Digest to Your Personal Cloudflare Worker
  const response = UrlFetchApp.fetch(baseUrl + "/ingest/work-google", {
    method: "post",
    contentType: "application/json",
    headers: {
      Authorization: "Bearer " + token,
    },
    payload: JSON.stringify({
      calendarEvents: calendarEvents,
      starredEmails: starredEmails,
    }),
    muteHttpExceptions: true,
  });

  const code = response.getResponseCode();
  const body = response.getContentText();
  Logger.log("QuestLog Work Sync HTTP " + code + ": " + body);
  if (code < 200 || code >= 300) {
    throw new Error("Worker 回應錯誤 HTTP " + code + ": " + body);
  }
}
