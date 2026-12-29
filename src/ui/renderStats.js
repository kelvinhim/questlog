/**
 * Renders the Character Attributes & Freshness Decay page + low-friction quick habit check-ins.
 */

import { computeStatStatus } from "../domain/state.js";
import { escapeHtml } from "../utils/date.js";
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

export function renderStatsPage({ statsListEl, quickHabitsEl, state }) {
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
                ${info.decayPenalty > 0 ? `<span style="color:var(--err); font-size:11px;"> (-${info.decayPenalty})</span>` : ""}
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
}
