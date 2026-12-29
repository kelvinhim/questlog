/**
 * Hong Kong Time (Asia/Hong_Kong) Gemini AI Overview & Memory Distillation Scheduler.
 * Checks whether a scheduled AI intervention window (Pre-Commute / Daily Evening Debrief / Weekly Review)
 * is due and hasn't run yet for the current HKT day or week.
 */

import { getHKDateStr, HK_TZ } from "../utils/date.js";

function getHKClockParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: HK_TZ,
    hour12: false,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(date);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const hour = Number(map.hour) % 24;
  const minute = Number(map.minute) || 0;
  return {
    dayOfWeek: weekdayMap[map.weekday] ?? 0,
    totalMinutes: hour * 60 + minute,
    dateStr: getHKDateStr(date),
  };
}

function parseTimeToMinutes(hhmm, fallbackMinutes) {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm)) return fallbackMinutes;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/** Returns ISO-like week identifier in HK timezone (YYYY-Wxx) */
export function getHKWeekKey(date = new Date()) {
  const dateStr = getHKDateStr(date);
  const [y, m, d] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc - yearStart) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

/**
 * Evaluates all configured HKT AI schedule slots and returns the highest-priority due slot (or null).
 */
export function getDueScheduledSlot(state, now = new Date()) {
  const sched = state?.aiSchedule;
  if (!sched?.enabled) return null;

  const clock = getHKClockParts(now);
  const weekKey = getHKWeekKey(now);
  const lastRuns = sched.lastRuns || {};

  // 1. Weekly Review (highest priority on configured weekday after configured time)
  if (sched.weeklyEnabled && clock.dayOfWeek === Number(sched.weeklyDay ?? 0)) {
    const targetMins = parseTimeToMinutes(sched.weeklyTime, 20 * 60 + 30);
    if (clock.totalMinutes >= targetMins && lastRuns.weekly_review !== weekKey) {
      return {
        id: "weekly_review",
        runKey: weekKey,
        title: "每週 AI 深度覆盤與記憶重整",
        description: `已到週日 ${sched.weeklyTime || "20:30"} HKT，可以由 Gemini 總結今個星期嘅行動規律、4 屬性變化，並更新長期記憶。`,
      };
    }
  }

  // 2. Daily Evening Debrief (e.g. 21:30 HKT after returning home & dinner)
  if (sched.dailyDebriefEnabled) {
    const targetMins = parseTimeToMinutes(sched.dailyDebriefTime, 21 * 60 + 30);
    if (clock.totalMinutes >= targetMins && lastRuns.daily_debrief !== clock.dateStr) {
      return {
        id: "daily_debrief",
        runKey: clock.dateStr,
        title: "晚間每日戰報覆盤",
        description: `已過 ${sched.dailyDebriefTime || "21:30"} HKT，由 Gemini 檢視今日進度、提煉新記憶規律，同幫你預排聽日節奏。`,
      };
    }
  }

  // 3. Pre-Commute Tactical Check-in (e.g. 18:30 HKT before leaving work at 7pm)
  if (sched.preCommuteEnabled) {
    const targetMins = parseTimeToMinutes(sched.preCommuteTime, 18 * 60 + 30);
    const eveningCutoff = parseTimeToMinutes(sched.dailyDebriefTime, 21 * 60 + 30);
    if (
      clock.totalMinutes >= targetMins &&
      clock.totalMinutes < eveningCutoff &&
      lastRuns.pre_commute !== clock.dateStr
    ) {
      return {
        id: "pre_commute",
        runKey: clock.dateStr,
        title: "放工前戰術簡報",
        description: `即將收工（${sched.preCommuteTime || "18:30"} HKT），由 Gemini 按今晚體力幫你揀 1–2 件最值得完成嘅委託。`,
      };
    }
  }

  return null;
}

export function markSlotCompleted(state, slot) {
  if (!state.aiSchedule) return;
  if (!state.aiSchedule.lastRuns) state.aiSchedule.lastRuns = {};
  state.aiSchedule.lastRuns[slot.id] = slot.runKey;
}
