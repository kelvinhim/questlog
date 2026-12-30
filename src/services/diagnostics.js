/**
 * Unified API Diagnostics, Error Translator & Service Health Tracker.
 * Guarantees zero silent failures: every external call records status, latency (ms),
 * actionable Cantonese hint, and redacted error details.
 */

import { getHKTimeStr } from "../utils/date.js";

const MAX_DIAG_ENTRIES = 30;
const listeners = new Set();

const health = {
  firebase: { status: "idle", detail: "未設定" },
  todoist: { status: "idle", detail: "示範模式" },
  gemini: { status: "idle", detail: "未設定" },
  vault: { status: "idle", detail: "本機模式" },
  weather: { status: "idle", detail: "載入中" },
  mufc: { status: "idle", detail: "載入中" },
  bridge: { status: "idle", detail: "未設定橋接" },
};

let entries = [];

export function subscribeDiagnostics(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify() {
  for (const fn of listeners) {
    try {
      fn({ entries, health });
    } catch {
      // ignore observer errors
    }
  }
}

/** Strips potential API tokens/keys before displaying or copying diagnostic logs */
export function redactSecrets(text) {
  return String(text ?? "")
    .replace(/key=[A-Za-z0-9_\-]+/gi, "key=[REDACTED]")
    .replace(/Bearer\s+[A-Za-z0-9_\-\.]+/gi, "Bearer [REDACTED]")
    .replace(/AIza[0-9A-Za-z_\-]{20,}/g, "[GEMINI_KEY_REDACTED]");
}

export function setServiceHealth(serviceKey, status, detail) {
  if (!health[serviceKey]) return;
  health[serviceKey] = { status, detail: redactSecrets(detail) };
  notify();
}

export function getHealthSnapshot() {
  return { ...health };
}

export function getDiagnostics() {
  return entries;
}

export function clearDiagnostics() {
  entries = [];
  notify();
}

/**
 * Records a structured diagnostic event.
 */
export function recordDiag({
  source,
  ok,
  statusCode = null,
  ms = null,
  summary = "",
  detail = "",
}) {
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    time: getHKTimeStr(),
    source,
    ok: Boolean(ok),
    statusCode,
    ms,
    summary: redactSecrets(summary),
    detail: redactSecrets(detail),
  };
  entries = [entry, ...entries].slice(0, MAX_DIAG_ENTRIES);
  notify();
  return entry;
}

/** Translates HTTP status codes into clear Cantonese remediation guidance */
export function explainHttpError(service, status, rawMessage = "") {
  const clean = redactSecrets(rawMessage).slice(0, 220);
  if (status === 400) {
    return `HTTP 400（請求參數錯誤）：${clean || "請檢查設定或 API 欄位格式。"}`;
  }
  if (status === 401 || status === 403) {
    return `HTTP ${status}（驗證被拒）：${service} API Key/Token 無效、過期或權限不足。${clean ? ` 詳情：${clean}` : ""}`;
  }
  if (status === 404) {
    return `HTTP 404（找不到資源／模型）：請檢查 API 網址或模型名稱是否有效。${clean ? ` 詳情：${clean}` : ""}`;
  }
  if (status === 410) {
    return `HTTP 410（舊版端點已停用）：必須使用新版 API 端點。${clean ? ` 詳情：${clean}` : ""}`;
  }
  if (status === 429) {
    return `HTTP 429（請求過頻／免費額度已滿）：請稍等 30–60 秒後再試。${clean ? ` 詳情：${clean}` : ""}`;
  }
  if (status >= 500) {
    return `HTTP ${status}（${service} 伺服器暫時故障）：請稍後重試。${clean ? ` 詳情：${clean}` : ""}`;
  }
  return `HTTP ${status}：${clean || "未知伺服器錯誤"}`;
}

/**
 * Standardized fetch wrapper with timeout, latency measurement, status validation,
 * and structured error object so callers never silently swallow errors.
 */
export async function apiRequest({
  service,
  operation,
  url,
  options = {},
  timeoutMs = 15000,
  expectJson = true,
}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const t0 = performance.now();

  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    const ms = Math.round(performance.now() - t0);

    let data = null;
    let rawText = "";
    if (res.status !== 204) {
      rawText = await res.text().catch(() => "");
      if (expectJson && rawText) {
        try {
          data = JSON.parse(rawText);
        } catch {
          data = null;
        }
      }
    }

    if (!res.ok) {
      const apiMsg =
        data?.error?.message ||
        data?.error ||
        data?.message ||
        rawText.slice(0, 180) ||
        res.statusText;
      const friendly = explainHttpError(service, res.status, apiMsg);
      recordDiag({
        source: `${service} · ${operation}`,
        ok: false,
        statusCode: res.status,
        ms,
        summary: friendly,
        detail: rawText.slice(0, 260),
      });
      const err = new Error(friendly);
      err.status = res.status;
      err.ms = ms;
      err.raw = apiMsg;
      throw err;
    }

    return { ok: true, status: res.status, ms, data, rawText };
  } catch (err) {
    if (err.status) throw err; // already recorded above
    const ms = Math.round(performance.now() - t0);
    const isAbort = err?.name === "AbortError";
    const friendly = isAbort
      ? `連線逾時（>${Math.round(timeoutMs / 1000)}秒）：${service} 沒有回應，請檢查網絡。`
      : `網絡／CORS 例外：${redactSecrets(err?.message || String(err))}`;
    recordDiag({
      source: `${service} · ${operation}`,
      ok: false,
      statusCode: 0,
      ms,
      summary: friendly,
    });
    const wrapped = new Error(friendly);
    wrapped.status = 0;
    wrapped.ms = ms;
    throw wrapped;
  } finally {
    clearTimeout(timer);
  }
}

export function buildDiagnosticReportText() {
  const header = `QuestLog 診斷報告 (${new Date().toISOString()})\n` +
    Object.entries(health)
      .map(([k, v]) => `- ${k}: [${v.status}] ${v.detail}`)
      .join("\n");
  const lines = entries.map(
    (e) =>
      `[${e.time}] ${e.ok ? "OK" : "ERR"} ${e.source}` +
      `${e.statusCode !== null ? ` (HTTP ${e.statusCode})` : ""}` +
      `${e.ms !== null ? ` ${e.ms}ms` : ""} :: ${e.summary}`
  );
  return `${header}\n\n--- 最近紀錄 ---\n${lines.join("\n") || "(無紀錄)"}`;
}
