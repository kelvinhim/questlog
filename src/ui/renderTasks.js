/**
 * Renders the Tactical Quest Board:
 * - 4 Sub-tabs (今日作戰 / 限期推進 / 彈性分類 / 過期清理)
 * - Grouped RPG Quest Sections (Main Quests, Quest Arcs, Dynamic Collections, Overdue)
 * - Subtask nesting, dynamic AI XP badges, and default collapse limits
 */

import {
  buildCollectionGroups,
  buildTodayGroups,
  buildUpcomingGroups,
  filterQuests,
} from "../domain/classifier.js";
import { escapeHtml, formatRelativeDue } from "../utils/date.js";
import { icon } from "./icons.js";

const QUEST_TYPE_LABELS = {
  main: "主線",
  daily: "日常",
  side: "支線",
};

function renderSubtasks(subtasks) {
  if (!subtasks?.length) return "";
  return `
    <div class="subtasks-wrap">
      ${subtasks
        .map(
          (sub) => `
        <div class="subtask-row">
          <button type="button" class="subtask-check" data-action="complete-task" data-id="${escapeHtml(sub.id)}" aria-label="完成子目標：${escapeHtml(sub.content)}">
            ${icon("check")}
          </button>
          <span style="flex:1; min-width:0; word-break:break-word;">${escapeHtml(sub.content)}</span>
          <span class="mono" style="font-size:10.5px; color:var(--accent);">+${sub._rpg.xp} XP</span>
        </div>`
        )
        .join("")}
    </div>
  `;
}

function renderQuestCard(quest, { showOverdueActions = false } = {}) {
  const rpg = quest._rpg;
  const isOverdue = quest._diffDays !== null && quest._diffDays < 0;
  const isToday = quest._diffDays === 0;
  const dueText = formatRelativeDue(quest._dueDate);

  const cardClasses = [
    "quest-card",
    `type-${rpg.questType}`,
    isOverdue ? "is-overdue" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const typeLabel = QUEST_TYPE_LABELS[rpg.questType] || "支線";

  return `
    <article class="${cardClasses}" data-quest-id="${escapeHtml(quest.id)}">
      <button type="button" class="quest-check-btn" data-action="complete-task" data-id="${escapeHtml(quest.id)}" aria-label="完成任務：${escapeHtml(quest.content)}">
        <span class="quest-check-box">${icon("check")}</span>
      </button>

      <div class="quest-body">
        <div class="quest-top-line">
          <span class="rank-badge rank-${rpg.rank}">RANK ${rpg.rank}</span>
          <span class="quest-type-tag ${rpg.questType}">${typeLabel}</span>
          <span class="stat-pill stat-${rpg.stat}">${rpg.stat}</span>
          ${rpg.source === "ai" ? `<span class="ai-badge">${icon("sparkles")}AI 評級</span>` : ""}
        </div>

        <div class="quest-title">${escapeHtml(quest.content)}</div>
        ${quest.description ? `<div class="quest-desc">${escapeHtml(quest.description)}</div>` : ""}
        ${rpg.reason ? `<div class="ai-reason-line">${escapeHtml(rpg.reason)}</div>` : ""}

        <div class="quest-meta-row">
          <div class="quest-tags-inline">
            ${
              quest._dueDate
                ? `<span class="meta-chip ${isOverdue ? "overdue" : isToday ? "today" : ""}">${icon("clock")}${escapeHtml(dueText)}</span>`
                : ""
            }
            ${
              quest._projectName && !/^inbox$/i.test(quest._projectName)
                ? `<span class="meta-chip">${icon("folder")}${escapeHtml(quest._projectName)}</span>`
                : ""
            }
            ${
              rpg.questLine && rpg.questLine !== quest._projectName
                ? `<span class="meta-chip">${icon("layers")}${escapeHtml(rpg.questLine)}</span>`
                : ""
            }
            ${
              quest.due?.is_recurring
                ? `<span class="meta-chip">${icon("repeat")}循環</span>`
                : ""
            }
          </div>

          <div class="quest-rewards">
            <span class="rew-xp">+${rpg.xp} XP</span>
            <span class="rew-gold">+${rpg.gold}G</span>
            <span class="rew-ap">-${rpg.staminaCost}AP</span>
          </div>
        </div>

        ${renderSubtasks(quest._subtasks)}

        ${
          showOverdueActions
            ? `
          <div class="quest-actions-row">
            <button type="button" class="btn btn-secondary btn-sm" data-action="reschedule-today" data-id="${escapeHtml(quest.id)}">
              ${icon("calendar")}移去今日
            </button>
            <button type="button" class="btn btn-danger btn-sm" data-action="delete-task" data-id="${escapeHtml(quest.id)}">
              ${icon("trash")}移除
            </button>
          </div>`
            : ""
        }
      </div>
    </article>
  `;
}

function renderGroupSection(group, uiState, cardOptions = {}) {
  const isOpen =
    group.id in uiState.groupOpenState
      ? uiState.groupOpenState[group.id]
      : group.defaultOpen;
  const isExpandedAll = Boolean(uiState.groupExpandAll[group.id]);
  const limit = group.collapseLimit || 6;
  const visibleItems = isExpandedAll ? group.items : group.items.slice(0, limit);
  const hiddenCount = Math.max(0, group.items.length - visibleItems.length);
  const totalXp = group.items.reduce((sum, item) => sum + (item._rpg?.xp || 0), 0);

  return `
    <div class="quest-group" data-group-id="${escapeHtml(group.id)}">
      <button type="button" class="group-header" data-action="toggle-group" data-group-id="${escapeHtml(group.id)}" aria-expanded="${isOpen ? "true" : "false"}">
        <div class="group-header-left">
          <span class="group-icon ${group.variant === "main" ? "main" : group.variant === "overdue" ? "overdue" : ""}">
            ${icon(group.icon)}
          </span>
          <div style="min-width:0;">
            <div class="group-title">${escapeHtml(group.title)}</div>
            <div class="group-subtitle">${escapeHtml(group.subtitle)}</div>
          </div>
        </div>
        <div class="group-header-right">
          <span class="group-xp-sum">+${totalXp} XP</span>
          <span class="group-count">${group.items.length}</span>
          <span class="chevron">${icon("chevronDown")}</span>
        </div>
      </button>

      ${
        isOpen
          ? `
        <div class="quest-list">
          ${visibleItems.map((q) => renderQuestCard(q, cardOptions)).join("")}
        </div>
        ${
          hiddenCount > 0
            ? `<button type="button" class="btn-expand-more" data-action="expand-group-all" data-group-id="${escapeHtml(group.id)}">
                ${icon("chevronDown")}展開其餘 ${hiddenCount} 項委託
              </button>`
            : ""
        }`
          : ""
      }
    </div>
  `;
}

export function renderQuestBoard({
  subtabsEl,
  boardEl,
  organized,
  uiState,
  todoistStatus,
  todoistError,
  isDemo,
}) {
  const { buckets } = organized;

  // Render Sub-tabs
  const tabDefs = [
    { id: "today", label: "今日作戰", count: buckets.today.length, iconName: "sword" },
    { id: "upcoming", label: "限期推進", count: buckets.upcoming.length, iconName: "clock" },
    { id: "collections", label: "彈性分類", count: buckets.collections.length, iconName: "layers" },
    {
      id: "overdue",
      label: "過期清理",
      count: buckets.overdue.length,
      iconName: "alert",
      alert: buckets.overdue.length > 0,
    },
  ];

  subtabsEl.innerHTML = tabDefs
    .map(
      (t) => `
      <button type="button" class="subtab-btn ${uiState.activeSubtab === t.id ? "active" : ""} ${t.alert ? "overdue-alert" : ""}" data-action="switch-subtab" data-subtab="${t.id}">
        <span class="subtab-top">
          ${icon(t.iconName)}
          <span class="subtab-count">${t.count}</span>
        </span>
        <span>${t.label}</span>
      </button>`
    )
    .join("");

  // Loading / Error States
  if (todoistStatus === "loading") {
    boardEl.innerHTML = `
      <div class="empty-state">
        ${icon("refresh", "spin")}
        <div>正在從 Todoist /api/v1 同步任務、專案與標籤...</div>
      </div>`;
    return;
  }

  if (todoistStatus === "err") {
    boardEl.innerHTML = `
      <div class="panel" style="border-color:rgba(248,113,113,0.45);">
        <div class="panel-head">
          <h3 class="panel-title" style="color:var(--err);">${icon("alert")}Todoist 同步失敗</h3>
          <button type="button" class="btn btn-secondary btn-sm" data-action="sync-todoist">重試連線</button>
        </div>
        <div style="font-size:13px; color:#fecaca; margin-bottom:10px;">${escapeHtml(todoistError)}</div>
        <button type="button" class="btn btn-secondary btn-sm" data-action="goto-settings">前往系統診斷檢查</button>
      </div>`;
    return;
  }

  const rawBucketItems = buckets[uiState.activeSubtab] || [];
  const filtered = filterQuests(rawBucketItems, {
    query: uiState.searchQuery,
    stat: uiState.statFilter,
    questType: uiState.typeFilter,
  });

  let extraToolbar = "";
  if (uiState.activeSubtab === "collections") {
    extraToolbar = `
      <div class="collections-toolbar">
        <span class="collections-hint">自動按 Todoist 專案、AI 語意同自訂規則分組（書單、動漫、超市、家居等）</span>
        <button type="button" class="btn btn-secondary btn-sm" data-action="open-category-modal">
          ${icon("sliders")}自訂分類
        </button>
      </div>`;
  } else if (isDemo && uiState.activeSubtab === "today") {
    extraToolbar = `
      <div class="collections-toolbar">
        <span class="collections-hint">目前顯示示範委託 · 去「系統」填入 Todoist Token 即可載入真實任務</span>
      </div>`;
  }

  if (!filtered.length) {
    const hasFilter = uiState.searchQuery || uiState.statFilter !== "ALL" || uiState.typeFilter !== "ALL";
    const emptyMsg = hasFilter
      ? "沒有符合目前篩選條件的任務。"
      : uiState.activeSubtab === "today"
        ? "今日作戰任務已全部清空，可以安心進入晚間休整模式。"
        : uiState.activeSubtab === "overdue"
          ? "過期清單完全乾淨，冇任何積壓債務！"
          : uiState.activeSubtab === "upcoming"
            ? "未來暫無已排期任務。"
            : "目前未有彈性分類項目。";

    boardEl.innerHTML = `
      ${extraToolbar}
      <div class="empty-state">
        ${icon(hasFilter ? "search" : "check")}
        <div>${emptyMsg}</div>
        ${hasFilter ? `<button type="button" class="btn btn-secondary btn-sm" style="margin-top:10px;" data-action="reset-filters">重設篩選</button>` : ""}
      </div>`;
    return;
  }

  let html = extraToolbar;

  if (uiState.activeSubtab === "today") {
    const groups = buildTodayGroups(filtered);
    html += groups.map((g) => renderGroupSection(g, uiState)).join("");
  } else if (uiState.activeSubtab === "upcoming") {
    const groups = buildUpcomingGroups(filtered);
    html += groups.map((g) => renderGroupSection(g, uiState)).join("");
  } else if (uiState.activeSubtab === "collections") {
    const groups = buildCollectionGroups(filtered);
    html += groups.map((g) => renderGroupSection(g, uiState)).join("");
  } else if (uiState.activeSubtab === "overdue") {
    const group = {
      id: "overdue-all",
      title: "過期任務大掃除",
      subtitle: "直接完成、移去今日，或果斷清理無用舊債",
      icon: "alert",
      variant: "overdue",
      defaultOpen: true,
      collapseLimit: 8,
      items: filtered,
    };
    html += renderGroupSection(group, uiState, { showOverdueActions: true });
  }

  boardEl.innerHTML = html;
}
