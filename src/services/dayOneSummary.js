/**
 * Natural-Day (HKT) Day One Journal Synthesizer.
 * Never dumps raw verbatim chat utterances directly — instead synthesizes everything
 * that happened within the current HKT calendar day (completed tasks, habits, energy,
 * commander inputs, and cleanup decisions) into a cohesive, readable Day One reflection draft.
 */

import { getHKDateStr, getHKDisplayDate } from "../utils/date.js";

/** Extracts all logs belonging to the specified HKT natural day (YYYY-MM-DD) */
export function getNaturalDayLogs(logs = [], targetDateStr = getHKDateStr()) {
  const [ty, tm, td] = targetDateStr.split("-");
  const hkSlashFormats = [
    `${td}/${tm}/${ty}`,
    `${Number(td)}/${Number(tm)}/${ty}`,
    `${ty}/${tm}/${td}`,
    `${ty}/${Number(tm)}/${Number(td)}`,
  ];

  return logs.filter((l) => {
    if (l.dateStr) return l.dateStr === targetDateStr;
    const t = String(l.time || "");
    return hkSlashFormats.some((fmt) => t.includes(fmt));
  });
}

/**
 * Builds an instant, structured natural-day journal summary without raw verbatim bullet dumps.
 */
export function buildLocalNaturalDaySummary({ state, todayStr = getHKDateStr() }) {
  const todayLogs = getNaturalDayLogs(state.logs || [], todayStr);
  const displayDate = getHKDisplayDate();

  const completed = todayLogs.filter(
    (l) => l.kind === "quest_complete" || l.kind === "habit" || /^完成/.test(l.text || "")
  );
  const cleaned = todayLogs.filter((l) => l.kind === "cleanup");
  const reflections = todayLogs.filter(
    (l) =>
      l.kind === "commander" ||
      l.kind === "note" ||
      (!completed.includes(l) && !cleaned.includes(l))
  );

  const totalXpToday = todayLogs.reduce((sum, l) => sum + (Number(l.xp) || 0), 0);
  const touchedStats = Array.from(
    new Set(todayLogs.map((l) => l.stat).filter(Boolean))
  );
  const statNameMap = {
    STR: "體能訓練",
    INT: "事業／認知",
    VIT: "生活內務",
    CHA: "人際／放鬆",
  };

  const lines = [`【QuestLog 每日總結 · ${todayStr} ${displayDate}】`, ""];

  if (!todayLogs.length) {
    lines.push(
      `今日（${todayStr}）暫未有任務完成或碎片紀錄，整體以日常過渡／休整為主。目前行動力維持 ${state.stamina}/${state.maxStamina}。`
    );
    return {
      text: lines.join("\n"),
      stats: { completedCount: 0, reflectionCount: 0, totalXpToday: 0 },
    };
  }

  // Paragraph 1: Overall rhythm & execution
  if (completed.length > 0) {
    const domains = touchedStats.map((s) => statNameMap[s] || s).join("、");
    lines.push(
      `今日一共推進並完成咗 ${completed.length} 項行動` +
        `${domains ? `（主要涵蓋${domains}）` : ""}，` +
        `${totalXpToday > 0 ? `累積 +${totalXpToday} XP，` : ""}` +
        `晚間行動力剩餘 ${state.stamina}/${state.maxStamina}。`
    );
  } else {
    lines.push(
      `今日未有勾選完成特定任務，屬於低耗能休整或記錄日（目前行動力 ${state.stamina}/${state.maxStamina}）。`
    );
  }

  // Paragraph 2: Synthesized completed highlights (clean titles, not raw log prefix)
  if (completed.length > 0) {
    const cleanTitles = completed
      .slice(0, 6)
      .map((l) =>
        String(l.title || l.text || "")
          .replace(/^完成\s*\[[^\]]+\]\s*/i, "")
          .replace(/\s*\(\+\d+\s*XP\)\s*$/i, "")
          .trim()
      )
      .filter(Boolean);
    if (cleanTitles.length) {
      lines.push("", `重點完成：${cleanTitles.join("；")}。`);
    }
  }

  // Paragraph 3: Synthesized thoughts & day-to-day context
  if (reflections.length > 0) {
    const topics = reflections
      .slice(0, 4)
      .map((l) => String(l.text || "").trim())
      .filter(Boolean);
    lines.push(
      "",
      `今日思考與近況備忘（共 ${reflections.length} 則紀錄）：重點圍繞「${topics
        .map((t) => (t.length > 26 ? `${t.slice(0, 26)}…` : t))
        .join("」、「")}」。`
    );
  }

  if (cleaned.length > 0) {
    lines.push("", `清單斷捨離：今日清理／重整咗 ${cleaned.length} 項舊任務，減輕待辦負擔。`);
  }

  return {
    text: lines.join("\n"),
    stats: {
      completedCount: completed.length,
      reflectionCount: reflections.length,
      totalXpToday,
    },
  };
}
