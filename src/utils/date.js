/**
 * Hong Kong timezone (Asia/Hong_Kong) date helpers & safe DOM utilities.
 * Fixes UTC midnight drift where 00:00-07:59 HKT was previously treated as yesterday.
 */

export const HK_TZ = "Asia/Hong_Kong";

const hkDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: HK_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const hkTimeFormatter = new Intl.DateTimeFormat("zh-HK", {
  timeZone: HK_TZ,
  hour12: false,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

const hkDateTimeFormatter = new Intl.DateTimeFormat("zh-HK", {
  timeZone: HK_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const hkWeekdayFormatter = new Intl.DateTimeFormat("zh-HK", {
  timeZone: HK_TZ,
  month: "numeric",
  day: "numeric",
  weekday: "short",
});

/** Returns YYYY-MM-DD in Asia/Hong_Kong timezone */
export function getHKDateStr(date = new Date()) {
  return hkDateFormatter.format(date);
}

/** Returns HH:MM:SS in Asia/Hong_Kong timezone */
export function getHKTimeStr(date = new Date()) {
  return hkTimeFormatter.format(date);
}

/** Returns YYYY/MM/DD HH:MM in Asia/Hong_Kong timezone */
export function getHKDateTimeStr(date = new Date()) {
  return hkDateTimeFormatter.format(date);
}

/** Returns concise HK display header like "12月29日 (週二)" */
export function getHKDisplayDate(date = new Date()) {
  return hkWeekdayFormatter.format(date);
}

/**
 * Safely extracts YYYY-MM-DD from a Todoist due object (`due.datetime` or `due.date`).
 * If `due.datetime` has a timezone offset or Z, converts it to Asia/Hong_Kong date.
 */
export function parseTodoistDueDate(due) {
  if (!due) return null;
  if (due.datetime) {
    const parsed = new Date(due.datetime);
    if (!Number.isNaN(parsed.getTime())) {
      return getHKDateStr(parsed);
    }
  }
  if (typeof due.date === "string" && due.date.length >= 10) {
    if (due.date.includes("T")) {
      const parsed = new Date(due.date);
      if (!Number.isNaN(parsed.getTime())) {
        return getHKDateStr(parsed);
      }
    }
    return due.date.slice(0, 10);
  }
  return null;
}

/**
 * Returns integer day difference: (targetYYYYMMDD - baseYYYYMMDD).
 * Positive => future, 0 => today, Negative => overdue.
 */
export function diffDaysYYYYMMDD(targetDateStr, baseDateStr = getHKDateStr()) {
  if (!targetDateStr || !baseDateStr) return null;
  const [ty, tm, td] = targetDateStr.split("-").map(Number);
  const [by, bm, bd] = baseDateStr.split("-").map(Number);
  if (!ty || !by) return null;
  const targetUtc = Date.UTC(ty, tm - 1, td);
  const baseUtc = Date.UTC(by, bm - 1, bd);
  return Math.round((targetUtc - baseUtc) / 86400000);
}

/** Returns integer days elapsed between an ISO timestamp and now in HK calendar days */
export function daysSinceIsoHK(isoString) {
  if (!isoString) return 0;
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return 0;
  const thenStr = getHKDateStr(d);
  const todayStr = getHKDateStr();
  const diff = diffDaysYYYYMMDD(todayStr, thenStr);
  return Math.max(0, diff ?? 0);
}

/** Formats relative due label in Cantonese */
export function formatRelativeDue(dueDateStr, todayStr = getHKDateStr()) {
  if (!dueDateStr) return "無期限";
  const diff = diffDaysYYYYMMDD(dueDateStr, todayStr);
  if (diff === 0) return "今日到期";
  if (diff === 1) return "聽日到期";
  if (diff === -1) return "遲咗 1 日";
  if (diff < -1) return `遲咗 ${Math.abs(diff)} 日`;
  if (diff <= 7) return `${diff} 日後`;
  return dueDateStr.slice(5);
}

/** Escapes text for safe HTML interpolation */
export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Deterministic lightweight 32-bit FNV-1a hash for AI review cache keys */
export function fingerprint(input) {
  const str = String(input ?? "");
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}
