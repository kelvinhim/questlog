/**
 * Renders Character Main Attributes (STR/INT/VIT/CHA) with Freshness Decay,
 * Dynamic Emergent Sub-Attributes (副屬性 — auto-evolving from behavior, not manually editable),
 * and low-friction Quick Habit Check-ins.
 */

import { computeStatStatus } from "../domain/state.js";
import { computeSubstatDisplay, SUBSTAT_DEFS } from "../domain/substats.js";
import { HK_ZONES } from "../services/fieldExplorer.js";
import { escapeHtml, getRecentHKDates } from "../utils/date.js";
import { icon } from "./icons.js";

const QUICK_HABITS = [
  {
    id: "gym",
    stat: "STR",
    icon: "dumbbell",
    title: "完成 Gym / 運動",
    sub: "+65 XP · STR 刷新",
    xp: 65,
    gold: 32,
    staminaCost: 2,
    logText: "完成體能／Gym 訓練",
  },
  {
    id: "study",
    stat: "INT",
    icon: "book",
    title: "閱讀 / 新工具研究",
    sub: "+40 XP · INT 刷新",
    xp: 40,
    gold: 20,
    staminaCost: 1,
    logText: "完成深度閱讀／認知進修",
  },
  {
    id: "chores",
    stat: "VIT",
    icon: "home",
    title: "洗衫 / 飯盒 / 執屋",
    sub: "+35 XP · VIT 刷新",
    xp: 35,
    gold: 18,
    staminaCost: 1,
    logText: "完成生活內務（洗衫／備餐／整理）",
  },
  {
    id: "social",
    stat: "CHA",
    icon: "users",
    title: "探狗散步 / 朋友聚會",
    sub: "+45 XP · CHA 刷新",
    xp: 45,
    gold: 22,
    staminaCost: 1,
    logText: "返父母屋企探狗散步／社交放鬆",
  },
];

export function getQuickHabitById(id) {
  return QUICK_HABITS.find((h) => h.id === id) || null;
}

function buildHeatmapData(logs = [], days = 14) {
  const calendar = getRecentHKDates(days);
  const byDate = new Map();

  for (const log of logs) {
    let dStr = log.dateStr || "";
    if (!dStr && typeof log.time === "string") {
      const m = log.time.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/);
      if (m) dStr = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    }
    if (!dStr) continue;
    if (!byDate.has(dStr)) {
      byDate.set(dStr, { count: 0, xp: 0, stats: {} });
    }
    const entry = byDate.get(dStr);
    entry.count += 1;
    entry.xp += Number(log.xp) || 0;
    if (log.stat) entry.stats[log.stat] = (entry.stats[log.stat] || 0) + 1;
  }

  const cells = calendar.map((day) => {
    const info = byDate.get(day.dateStr) || { count: 0, xp: 0, stats: {} };
    let level = 0;
    if (info.count >= 5 || info.xp >= 120) level = 4;
    else if (info.count >= 3 || info.xp >= 70) level = 3;
    else if (info.count >= 2 || info.xp >= 35) level = 2;
    else if (info.count >= 1) level = 1;

    let topStat = null;
    let topStatCount = 0;
    for (const [k, v] of Object.entries(info.stats)) {
      if (v > topStatCount) {
        topStat = k;
        topStatCount = v;
      }
    }
    return { ...day, ...info, level, topStat };
  });

  // Compute consecutive active streak ending today (or yesterday if today hasn't started yet)
  let streak = 0;
  for (let i = cells.length - 1; i >= 0; i -= 1) {
    if (cells[i].count > 0) {
      streak += 1;
    } else if (i === cells.length - 1) {
      continue;
    } else {
      break;
    }
  }

  const activeDays = cells.filter((c) => c.count > 0).length;
  return { cells, streak, activeDays };
}

export function renderStatsPage({
  statsListEl,
  substatsListEl,
  quickHabitsEl,
  activityHeatmapEl,
  activityStreakEl,
  exploredZonesEl,
  exploredZonesCountEl,
  state,
}) {
  if (activityHeatmapEl) {
    const { cells, streak, activeDays } = buildHeatmapData(state.logs || [], 14);
    if (activityStreakEl) {
      activityStreakEl.textContent = `連續活躍 ${streak} 日 · 近 14 日活躍 ${activeDays}/14`;
    }
    activityHeatmapEl.innerHTML = `
      <div class="heatmap-grid">
        ${cells
          .map(
            (c) => `
          <div class="heatmap-cell lv-${c.level} ${c.isToday ? "is-today" : ""}" title="${escapeHtml(`${c.dateStr} (週${c.weekdayShort}) · ${c.count} 次行動 · +${c.xp} XP${c.topStat ? ` · 主力 ${c.topStat}` : ""}`)}">
            <span class="heatmap-wk">${c.weekdayShort}</span>
            <span class="heatmap-box">${c.count > 0 ? c.count : ""}</span>
            <span class="heatmap-day">${c.dayNum}</span>
          </div>`
          )
          .join("")}
      </div>
      <div class="heatmap-legend">
        <span>低</span>
        <span class="legend-sq lv-0"></span>
        <span class="legend-sq lv-1"></span>
        <span class="legend-sq lv-2"></span>
        <span class="legend-sq lv-3"></span>
        <span class="legend-sq lv-4"></span>
        <span>高活躍</span>
      </div>`;
  }

  if (statsListEl) {
    statsListEl.innerHTML = Object.entries(state.stats)
      .map(([key, stat]) => {
        const info = computeStatStatus(stat);
        const statusMsg = info.isDecayed
          ? `已超出保鮮期 ${info.overdueDays} 日（有效值 -${info.decayPenalty}，建議盡快補充）`
          : info.remainDays === 0
            ? `今日係保鮮期最後一日`
            : `保鮮期剩餘 ${info.remainDays} 日（每 ${stat.cooldownDays} 日需觸發）`;

        return `
          <div class="stat-card ${info.isDecayed ? "decayed" : ""}">
            <div class="stat-head">
              <div class="stat-name">
                <span style="color:${stat.color};">${icon(stat.icon)}</span>
                <span>${escapeHtml(stat.label)}</span>
              </div>
              <div class="stat-score">
                <span style="color:${info.isDecayed ? "var(--err)" : "var(--text-primary)"};">${info.effectiveValue}</span>
                <span style="color:var(--text-tertiary);"> / 100</span>
                ${info.decayPenalty > 0 ? `<span style="color:var(--err); font-size:10px;"> (-${info.decayPenalty})</span>` : ""}
              </div>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${info.effectiveValue}%; background:${stat.color};"></div>
            </div>
            <div class="stat-meta-row">
              <span style="color:${info.isDecayed ? "var(--err)" : "var(--text-secondary)"};">${escapeHtml(statusMsg)}</span>
              <span class="mono" style="color:var(--text-tertiary);">基準 ${info.baseValue}</span>
            </div>
          </div>`;
      })
      .join("");
  }

  if (substatsListEl) {
    const computed = SUBSTAT_DEFS.map((def) =>
      computeSubstatDisplay(def, state.substats?.[def.id])
    ).sort((a, b) => b.value - a.value);

    substatsListEl.innerHTML = computed
      .map((sub) => {
        const netTrend = sub.cooling !== 0 ? sub.cooling : sub.lastDelta;
        const trendHtml =
          netTrend > 0
            ? `<span class="substat-trend up">+${netTrend}</span>`
            : netTrend < 0
              ? `<span class="substat-trend down">${netTrend}</span>`
              : `<span class="substat-trend flat">--</span>`;

        return `
          <div class="substat-card">
            <div class="substat-top">
              <div class="substat-name-row">
                <span class="substat-code" style="color:${sub.color};">${sub.code}</span>
                <span class="substat-label">${escapeHtml(sub.label)}</span>
              </div>
              <div class="substat-right">
                ${trendHtml}
                <span class="substat-val">${sub.value}</span>
              </div>
            </div>
            <div class="mini-stat-bar" style="height:6px; margin:6px 0;">
              <div class="mini-stat-fill" style="width:${sub.value}%; background:${sub.color};"></div>
            </div>
            <div class="substat-reason">${escapeHtml(sub.lastReason)}</div>
          </div>`;
      })
      .join("");
  }

  if (quickHabitsEl) {
    quickHabitsEl.innerHTML = QUICK_HABITS.map(
      (h) => `
      <button type="button" class="quick-habit-btn" data-action="quick-habit" data-habit-id="${h.id}">
        <span style="color:var(--stat-${h.stat.toLowerCase()}); font-size:18px;">${icon(h.icon)}</span>
        <span>
          <span class="quick-habit-title">${escapeHtml(h.title)}</span>
          <span class="quick-habit-sub">${escapeHtml(h.sub)}</span>
        </span>
      </button>`
    ).join("");
  }

  if (exploredZonesEl) {
    const visitedMap = new Map(
      (state.exploredZones || []).map((z) => [String(z.id), z])
    );
    const unlockedHkCount = HK_ZONES.filter((z) => visitedMap.has(z.id)).length;
    const overseasList = (state.exploredZones || []).filter((z) => z.isOverseas);

    if (exploredZonesCountEl) {
      exploredZonesCountEl.textContent = `已解鎖 ${unlockedHkCount} / ${HK_ZONES.length} 香港區域${overseasList.length ? ` · +${overseasList.length} 海外` : ""}`;
    }

    const hkChips = HK_ZONES.map((z) => {
      const hit = visitedMap.get(z.id);
      return `
        <div class="codex-zone-chip ${hit ? "unlocked" : "locked"}" title="${escapeHtml(hit ? `首次踏足：${hit.firstVisited}` : `${z.district} · 尚未實地解鎖`)}">
          ${icon(hit ? "pin" : "lock")}
          <span>${escapeHtml(z.name)}</span>
        </div>`;
    });

    const overseasChips = overseasList.map(
      (z) => `
        <div class="codex-zone-chip unlocked overseas" title="首次踏足：${escapeHtml(z.firstVisited)}">
          ${icon("compass")}
          <span>${escapeHtml(z.name)}</span>
        </div>`
    );

    exploredZonesEl.innerHTML = [...hkChips, ...overseasChips].join("");
  }
}
