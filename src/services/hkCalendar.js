/**
 * Hong Kong Calendar & Official Gazetted General Holidays (2026–2027, source: GovHK 1823).
 * Gives QuestLog & Gemini AI exact awareness of today's HK date, weekday, workdays vs weekends,
 * HK public holidays, tomorrow-off status, and upcoming long weekends.
 */

import { diffDaysYYYYMMDD, getHKDateStr, HK_TZ } from "../utils/date.js";

// Official HKSAR General Holidays from https://www.1823.gov.hk/common/ical/tc.json (2026-2027)
export const HK_PUBLIC_HOLIDAYS = {
  // 2026
  "2026-01-01": "一月一日",
  "2026-02-17": "農曆年初一",
  "2026-02-18": "農曆年初二",
  "2026-02-19": "農曆年初三",
  "2026-04-03": "耶穌受難節",
  "2026-04-04": "耶穌受難節翌日",
  "2026-04-06": "清明節翌日",
  "2026-04-07": "復活節星期一翌日",
  "2026-05-01": "勞動節",
  "2026-05-25": "佛誕翌日",
  "2026-06-19": "端午節",
  "2026-07-01": "香港特區成立紀念日",
  "2026-09-26": "中秋節翌日",
  "2026-10-01": "國慶日",
  "2026-10-19": "重陽節翌日",
  "2026-12-25": "聖誕節",
  "2026-12-26": "聖誕節後第一個周日",
  // 2027
  "2027-01-01": "一月一日",
  "2027-02-06": "農曆年初一",
  "2027-02-08": "農曆年初三",
  "2027-02-09": "農曆年初四",
  "2027-03-26": "耶穌受難節",
  "2027-03-27": "耶穌受難節翌日",
  "2027-03-29": "復活節星期一",
  "2027-04-05": "清明節",
  "2027-05-01": "勞動節",
  "2027-05-13": "佛誕",
  "2027-06-09": "端午節",
  "2027-07-01": "香港特區成立紀念日",
  "2027-09-16": "中秋節翌日",
  "2027-10-01": "國慶日",
  "2027-10-08": "重陽節",
  "2027-12-25": "聖誕節",
  "2027-12-27": "聖誕節後第一個周日",
};

const WEEKDAY_FULL = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
const WEEKDAY_SHORT = ["週日", "週一", "週二", "週三", "週四", "週五", "週六"];

function getDayOfWeekFromYYYYMMDD(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function addDaysYYYYMMDD(dateStr, delta) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

export function isHKOffDay(dateStr) {
  const dow = getDayOfWeekFromYYYYMMDD(dateStr);
  return dow === 0 || dow === 6 || Boolean(HK_PUBLIC_HOLIDAYS[dateStr]);
}

/** Counts length of consecutive off-days containing `dateStr` */
function measureBreakSpan(dateStr) {
  if (!isHKOffDay(dateStr)) return 0;
  let span = 1;
  let cursor = dateStr;
  for (let i = 0; i < 10; i += 1) {
    cursor = addDaysYYYYMMDD(cursor, -1);
    if (isHKOffDay(cursor)) span += 1;
    else break;
  }
  cursor = dateStr;
  for (let i = 0; i < 10; i += 1) {
    cursor = addDaysYYYYMMDD(cursor, 1);
    if (isHKOffDay(cursor)) span += 1;
    else break;
  }
  return span;
}

/**
 * Returns complete Hong Kong date, weekday, holiday, tomorrow-off, and upcoming holiday context.
 */
export function getHKCalendarContext(now = new Date()) {
  const dateStr = getHKDateStr(now);
  const dow = getDayOfWeekFromYYYYMMDD(dateStr);
  const weekdayFull = WEEKDAY_FULL[dow];
  const weekdayShort = WEEKDAY_SHORT[dow];
  const timeStr = new Intl.DateTimeFormat("zh-HK", {
    timeZone: HK_TZ,
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
  }).format(now);

  const todayHoliday = HK_PUBLIC_HOLIDAYS[dateStr] || null;
  const isWeekend = dow === 0 || dow === 6;
  const isOffDay = isWeekend || Boolean(todayHoliday);

  const dayType = todayHoliday ? "holiday" : isWeekend ? "weekend" : "workday";
  const dayTypeLabel = todayHoliday
    ? `公眾假期 · ${todayHoliday}`
    : isWeekend
      ? "週末休假"
      : "工作日";

  const tomorrowStr = addDaysYYYYMMDD(dateStr, 1);
  const tomorrowDow = getDayOfWeekFromYYYYMMDD(tomorrowStr);
  const tomorrowHoliday = HK_PUBLIC_HOLIDAYS[tomorrowStr] || null;
  const tomorrowIsOff = isHKOffDay(tomorrowStr);
  const tomorrowBreakSpan = tomorrowIsOff ? measureBreakSpan(tomorrowStr) : 0;
  const tomorrowNote = tomorrowHoliday
    ? `聽日係香港公眾假期「${tomorrowHoliday}」${tomorrowBreakSpan >= 3 ? `（${tomorrowBreakSpan} 日連假開始）` : ""}`
    : tomorrowDow === 6
      ? `聽日星期六放假${tomorrowBreakSpan >= 3 ? `（${tomorrowBreakSpan} 日連假）` : ""}`
      : tomorrowDow === 0
        ? "聽日星期日放假"
        : null;

  // Upcoming HK public holidays strictly after today
  const upcomingHolidays = Object.entries(HK_PUBLIC_HOLIDAYS)
    .filter(([d]) => d > dateStr)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, 4)
    .map(([d, name]) => {
      const hDow = getDayOfWeekFromYYYYMMDD(d);
      const breakSpan = measureBreakSpan(d);
      return {
        date: d,
        shortDate: `${d.slice(5, 7)}/${d.slice(8, 10)}`,
        name,
        weekday: WEEKDAY_SHORT[hDow],
        daysUntil: diffDaysYYYYMMDD(d, dateStr),
        breakSpan,
        isLongWeekend: breakSpan >= 3,
      };
    });

  const nextHoliday = upcomingHolidays[0] || null;

  // Build concise structured block for Gemini AI prompts
  const promptLines = [
    `【香港實時日曆與公眾假期】`,
    `- 今日：${dateStr} ${weekdayFull} ${timeStr} HKT（${dayTypeLabel}）`,
  ];
  if (tomorrowNote) {
    promptLines.push(`- 明日預告：${tomorrowNote}（今晚可以較輕鬆，無需太趕早睡）`);
  } else {
    promptLines.push(`- 明日預告：聽日（${WEEKDAY_SHORT[tomorrowDow]}）要返工，今晚宜保留體力早點休整`);
  }
  if (nextHoliday) {
    promptLines.push(
      `- 下一個香港公眾假期：${nextHoliday.date} (${nextHoliday.weekday})「${nextHoliday.name}」，距離 ${nextHoliday.daysUntil} 日` +
        `${nextHoliday.isLongWeekend ? `（連埋週末共 ${nextHoliday.breakSpan} 日連假，適合安排較大項目、聚會或放鬆）` : ""}`
    );
  }
  if (upcomingHolidays.length > 1) {
    const more = upcomingHolidays
      .slice(1, 3)
      .map((h) => `${h.shortDate}(${h.weekday})${h.name}`)
      .join("、");
    promptLines.push(`- 其後公眾假期：${more}`);
  }

  return {
    dateStr,
    displayDate: dateStr.replace(/-/g, "."),
    weekdayFull,
    weekdayShort,
    timeStr,
    dayType,
    dayTypeLabel,
    todayHoliday,
    isWeekend,
    isOffDay,
    tomorrowIsOff,
    tomorrowNote,
    nextHoliday,
    upcomingHolidays,
    promptContext: promptLines.join("\n"),
  };
}
