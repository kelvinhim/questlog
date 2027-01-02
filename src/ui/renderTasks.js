/**
 * Renders the 8-Bit Tactical Quest Board:
 * - 4 Sub-tabs (今日作戰 / 限期推進 / 彈性分類 / 過期清理)
 * - Personal RPG Tag / Category 1-tap filter strip with live counts
 * - Pending-deletion review for both Overdue AND >180-day Stale items with 2-tap manual confirm
 */

import {
  buildCollectionGroups,
  buildTodayGroups,
  buildUpcomingGroups,
  buildWorkGroups,
  extractFilterTags,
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

function renderQuestCard(quest, uiState, { showCleanupActions = false, isStaleCard = false } = {}) {
  const rpg = quest._rpg;
  const isOverdue = quest._diffDays !== null && quest._diffDays < 0;
  const isGraceCatchup = Boolean(quest._isGraceOverdue);
  const isToday = quest._diffDays === 0;
  const dueText = formatRelativeDue(quest._dueDate);
  const pendingDelete = uiState.confirmDeleteId === String(quest.id);

  const cardClasses = [
    "quest-card",
    `type-${rpg.questType}`,
    isGraceCatchup ? "is-catchup" : isOverdue ? "is-overdue" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const typeLabel = QUEST_TYPE_LABELS[rpg.questType] || "支線";

  return `
    <div class="quest-swipe-wrap" data-swipe-id="${escapeHtml(quest.id)}">
      <div class="quest-swipe-action">
        <button type="button" class="quest-swipe-btn delay1" data-action="swipe-delay-task" data-days="1" data-id="${escapeHtml(quest.id)}" aria-label="延後一日：${escapeHtml(quest.content)}">
          ${icon("clock")}
          <span>+1日</span>
        </button>
        <button type="button" class="quest-swipe-btn delay2" data-action="swipe-delay-task" data-days="2" data-id="${escapeHtml(quest.id)}" aria-label="延後兩日：${escapeHtml(quest.content)}">
          ${icon("calendar")}
          <span>+2日</span>
        </button>
        <button type="button" class="quest-swipe-btn delete" data-action="swipe-delete-task" data-id="${escapeHtml(quest.id)}" aria-label="刪除任務：${escapeHtml(quest.content)}">
          ${icon("trash")}
          <span>刪除</span>
        </button>
      </div>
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
                isStaleCard && quest._ageDays
                  ? `<span class="meta-chip overdue">${icon("clock")}存放約 ${Math.round(quest._ageDays / 30)} 個月</span>`
                  : quest._dueDate
                    ? `<span class="meta-chip ${isGraceCatchup ? "catchup" : isOverdue ? "overdue" : isToday ? "today" : ""}">${icon("clock")}${escapeHtml(dueText)}</span>`
                    : ""
              }
              ${
                quest._projectName && !/^inbox$/i.test(quest._projectName)
                  ? `<span class="meta-chip">${icon("folder")}${escapeHtml(quest._projectName)}</span>`
                  : ""
              }
              ${
                (quest.labels || [])
                  .filter((l) => /^(work|工作|gmail|feishu|飛書)$/i.test(String(l)))
                  .slice(0, 3)
                  .map((l) => `<span class="meta-chip work-tag">#${escapeHtml(l)}</span>`)
                  .join("")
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
            showCleanupActions
              ? `
            <div class="quest-actions-row">
              <button type="button" class="btn btn-secondary btn-sm" data-action="reschedule-today" data-id="${escapeHtml(quest.id)}">
                ${icon("calendar")}留返今日做
              </button>
              <button type="button" class="btn ${pendingDelete ? "btn-gold" : "btn-danger"} btn-sm" data-action="delete-task" data-id="${escapeHtml(quest.id)}">
                ${icon("trash")}${pendingDelete ? "再按確認刪除" : "確認刪除"}
              </button>
            </div>`
              : ""
          }
        </div>
      </article>
    </div>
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
          ${visibleItems.map((q) => renderQuestCard(q, uiState, cardOptions)).join("")}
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

export function renderTagFilterBar(container, allQuests, activeTag, activeSubtab = "today") {
  if (!container) return;
  const tags = extractFilterTags(allQuests, activeSubtab);
  if (!tags.length) {
    container.style.display = "none";
    container.innerHTML = "";
    return;
  }
  container.style.display = "flex";
  container.innerHTML = [
    `<button type="button" class="filter-chip ${activeTag === "ALL" ? "active" : ""}" data-action="filter-tag" data-tag="ALL">${icon("tag")}全部分類</button>`,
    ...tags.map(
      (t) =>
        `<button type="button" class="filter-chip ${activeTag === t.name ? "active" : ""}" data-action="filter-tag" data-tag="${escapeHtml(t.name)}">${escapeHtml(t.name)} <span class="mono" style="opacity:0.75;">(${t.count})</span></button>`
    ),
  ].join("");
}

function renderStarredEmailsPanel({ starredEmails = [], importedEmailIds = [], bridgeConfigured = false }) {
  const importedSet = new Set(importedEmailIds || []);
  if (!bridgeConfigured && !starredEmails.length) {
    return `
      <div class="work-email-panel">
        <div class="work-quickbar-head" style="margin-bottom:4px;">
          <span class="work-quickbar-title" style="color:var(--gold-bright);">${icon("mail")}星標工作 Gmail 自動同步（100% 唯讀）</span>
          <button type="button" class="btn-micro" style="color:var(--gold-bright);" data-action="goto-bridge-setup">設定橋接</button>
        </div>
        <div style="font-size:11.5px; color:var(--text-secondary); line-height:1.5;">
          連接免費 Cloudflare Worker 後，你在工作 Gmail 加咗星號／Pin 嘅郵件會自動同步入你個人 Todoist 嘅「💼 工作跟進」分區（附 <code>#work</code> <code>#gmail</code> 標籤），系統絕無任何覆 Email 權限。
        </div>
      </div>`;
  }

  return `
    <div class="work-email-panel">
      <div class="work-quickbar-head" style="margin-bottom:4px;">
        <span class="work-quickbar-title" style="color:var(--gold-bright);">${icon("mail")}已星標工作郵件（100% 唯讀 · ${starredEmails.length}）</span>
        <button type="button" class="btn-micro" data-action="sync-bridge">${icon("refresh")}立即同步</button>
      </div>
      ${
        starredEmails.length
          ? starredEmails
              .slice(0, 25)
              .map((em) => {
                const synced = importedSet.has(String(em.threadId));
                return `
                  <div class="work-email-card">
                    <div class="work-email-head">
                      <div class="work-email-subj">${escapeHtml(em.subject)}</div>
                      <span class="status-chip ${synced ? "ok" : "warn"}" style="flex-shrink:0;">
                        <span class="status-dot"></span>
                        <span>${synced ? "已入 Todoist" : "待同步"}</span>
                      </span>
                    </div>
                    <div class="work-email-meta">${escapeHtml(em.from || "未知寄件人")}</div>
                    ${em.snippet ? `<div class="work-email-snip">${escapeHtml(em.snippet)}</div>` : ""}
                    <div class="btn-row" style="margin-top:6px;">
                      <button type="button" class="btn btn-secondary btn-sm" data-action="import-starred-email" data-thread-id="${escapeHtml(em.threadId)}">
                        ${icon("plus")}${synced ? "再次加入工作任務" : "加入工作任務 (#work)"}
                      </button>
                      ${
                        em.url
                          ? `<a class="btn btn-secondary btn-sm" href="${escapeHtml(em.url)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">在 Gmail 檢視</a>`
                          : ""
                      }
                    </div>
                  </div>`;
              })
              .join("")
          : `<div style="font-size:11.5px; color:var(--text-tertiary); margin-top:4px;">目前工作 Gmail 暫無近 14 日星標郵件。</div>`
      }
    </div>`;
}

export function renderQuestBoard({
  subtabsEl,
  tagFilterEl,
  boardEl,
  organized,
  uiState,
  todoistStatus,
  todoistError,
  isDemo,
  bridgeIntel = null,
  bridgeConfigured = false,
  importedEmailIds = [],
  overdueGraceDays = 7,
}) {
  const { buckets } = organized;
  const workList = buckets.work || [];
  const cleanupCount = buckets.overdue.length + buckets.stale.length;

  const tabDefs = [
    { id: "today", label: "今日作戰", count: buckets.today.length, iconName: "sword" },
    { id: "work", label: "工作專區", count: workList.length, iconName: "briefcase" },
    { id: "upcoming", label: "限期推進", count: buckets.upcoming.length, iconName: "clock" },
    { id: "collections", label: "彈性分類", count: buckets.collections.length, iconName: "layers" },
    {
      id: "overdue",
      label: "待刪清理",
      count: cleanupCount,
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

  // Dynamic personal category / label filter strip
  const tagPool = uiState.activeSubtab === "overdue"
    ? [...buckets.overdue, ...buckets.stale]
    : (buckets[uiState.activeSubtab] || organized.all);
  renderTagFilterBar(tagFilterEl, tagPool, uiState.tagFilter, uiState.activeSubtab);

  if (todoistStatus === "loading") {
    boardEl.innerHTML = `
      <div class="empty-state">
        ${icon("refresh", "spin")}
        <div>正在從 Todoist /api/v1 同步個人任務、專案與標籤...</div>
      </div>`;
    return;
  }

  if (todoistStatus === "err") {
    boardEl.innerHTML = `
      <div class="panel" style="box-shadow:var(--px-frame-err);">
        <div class="panel-head">
          <h3 class="panel-title" style="color:var(--err);">${icon("alert")}Todoist 同步失敗</h3>
          <button type="button" class="btn btn-secondary btn-sm" data-action="sync-todoist">重試連線</button>
        </div>
        <div style="font-size:13px; color:#ffc2c2; margin-bottom:10px;">${escapeHtml(todoistError)}</div>
        <button type="button" class="btn btn-secondary btn-sm" data-action="goto-settings">前往系統診斷檢查</button>
      </div>`;
    return;
  }

  const filterCfg = {
    query: uiState.searchQuery,
    stat: uiState.statFilter,
    questType: uiState.typeFilter,
    tag: uiState.tagFilter,
  };

  if (uiState.activeSubtab === "work") {
    const workFiltered = filterQuests(workList, filterCfg);
    const starredEmails = bridgeIntel?.starredEmails || [];
    const quickBarHtml = `
      <div class="work-quickbar">
        <div class="work-quickbar-head">
          <span class="work-quickbar-title">${icon("briefcase")}個人 Todoist 獨立工作分區（#work · 不碰 EMTMENA）</span>
          <button type="button" class="btn-micro" data-action="sync-bridge">${icon("refresh")}同步星標</button>
        </div>
        <div class="work-quickbar-form">
          <input id="quickWorkInput" type="text" placeholder="快速記低飛書／工作跟進（自動加 #work 入「💼 工作跟進」）..." />
          <button type="button" class="btn btn-primary btn-sm" data-action="quick-add-work-input">${icon("plus")}加入</button>
        </div>
      </div>`;

    const groupsHtml = workFiltered.length
      ? buildWorkGroups(workFiltered)
          .map((g) => renderGroupSection(g, uiState))
          .join("")
      : `<div class="empty-state">
          ${icon("briefcase")}
          <div>工作專區目前暫無待辦！可以直接喺上方輸入、用 Gemini 指揮官語音交代飛書／電郵事項，或喺工作 Gmail 加星號自動同步。</div>
        </div>`;

    const emailsHtml = renderStarredEmailsPanel({
      starredEmails,
      importedEmailIds,
      bridgeConfigured,
    });

    boardEl.innerHTML = `${quickBarHtml}${groupsHtml}${emailsHtml}`;
    return;
  }

  if (uiState.activeSubtab === "overdue") {
    const overdueFiltered = filterQuests(buckets.overdue, filterCfg);
    const staleFiltered = filterQuests(buckets.stale, filterCfg);

    if (!overdueFiltered.length && !staleFiltered.length) {
      boardEl.innerHTML = `
        <div class="empty-state">
          ${icon("check")}
          <div>過期同陳年待審清單完全乾淨，冇任何積壓！</div>
        </div>`;
      return;
    }

    let html = `
      <div class="collections-toolbar">
        <span class="collections-hint">只收集逾期超過 <strong>${overdueGraceDays} 日</strong> 或超過半年未動嘅項目（遲咗 1–${overdueGraceDays} 日內會留喺「今日作戰 · 近期未完」，唔會即刻扔嚟待刪）。</span>
      </div>`;

    if (overdueFiltered.length) {
      html += renderGroupSection(
        {
          id: "overdue-all",
          title: `長期過期任務（超過 ${overdueGraceDays} 日）`,
          subtitle: "可完成、移去今日，或確認移除",
          icon: "alert",
          variant: "overdue",
          defaultOpen: true,
          collapseLimit: 8,
          items: overdueFiltered,
        },
        uiState,
        { showCleanupActions: true }
      );
    }

    if (staleFiltered.length) {
      html += renderGroupSection(
        {
          id: "stale-all",
          title: "陳年無期限清單（超過半年未動）",
          subtitle: "由你自行揀邊啲要保留或果斷移除",
          icon: "trash",
          variant: "arc",
          defaultOpen: !overdueFiltered.length,
          collapseLimit: 6,
          items: staleFiltered,
        },
        uiState,
        { showCleanupActions: true, isStaleCard: true }
      );
    }

    boardEl.innerHTML = html;
    return;
  }

  const rawBucketItems = buckets[uiState.activeSubtab] || [];
  const filtered = filterQuests(rawBucketItems, filterCfg);

  let extraToolbar = "";
  if (uiState.activeSubtab === "today") {
    const urgentWorkCount = workList.filter((q) => q._diffDays !== null && q._diffDays <= 0).length;
    if (urgentWorkCount > 0) {
      extraToolbar += `
        <div class="work-today-callout">
          <span>${icon("briefcase")}工作專區有 <strong>${urgentWorkCount}</strong> 項今日／急辦工作（已獨立分隔）</span>
          <button type="button" class="btn-micro" style="color:#7ee8ff;" data-action="switch-subtab" data-subtab="work">查看工作 →</button>
        </div>`;
    }
    if (isDemo) {
      extraToolbar += `
        <div class="collections-toolbar">
          <span class="collections-hint">目前顯示示範委託 · 去「系統」填入 Todoist Token 即可載入個人真實任務</span>
        </div>`;
    }
  } else if (uiState.activeSubtab === "collections") {
    const catTags = extractFilterTags(buckets.collections, "collections");
    const quickPills = catTags
      .map(
        (t) =>
          `<button type="button" class="filter-chip ${uiState.tagFilter === t.name ? "active" : ""}" data-action="filter-tag" data-tag="${escapeHtml(t.name)}">${escapeHtml(t.name)} (${t.count})</button>`
      )
      .join("");
    extraToolbar = `
      <div class="collections-toolbar">
        <span class="collections-hint">先排「隨時可做清單（超市／家居）」，後排「影劇／閱讀／靈感」</span>
        <button type="button" class="btn btn-secondary btn-sm" data-action="open-category-modal">
          ${icon("sliders")}自訂分類
        </button>
      </div>
      ${
        catTags.length
          ? `<div class="chip-scroll" style="margin-bottom:10px;">
              <button type="button" class="filter-chip ${uiState.tagFilter === "ALL" ? "active" : ""}" data-action="filter-tag" data-tag="ALL">全部分類 (${buckets.collections.length})</button>
              ${quickPills}
            </div>`
          : ""
      }`;
  }

  if (!filtered.length) {
    const hasFilter =
      uiState.searchQuery ||
      uiState.statFilter !== "ALL" ||
      uiState.typeFilter !== "ALL" ||
      uiState.tagFilter !== "ALL";
    const emptyMsg = hasFilter
      ? "沒有符合目前篩選條件的任務。"
      : uiState.activeSubtab === "today"
        ? "今日個人作戰任務暫無待辦！可以喺下方「公會委託板」揀 1–2 張微委託，或者安心休整。"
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
    if (uiState.eveningFocus && filtered.length > 2) {
      const topTwo = filtered.slice(0, 2);
      const hiddenCount = filtered.length - 2;
      html += `
        <div class="evening-focus-banner">
          <span>${icon("moon")}收工極簡模式：集中搞掂最優先 2 項（已暫隱其餘 ${hiddenCount} 項）</span>
          <button type="button" class="btn-micro" data-action="toggle-evening-focus">顯示全部</button>
        </div>
        <div class="quest-list">${topTwo.map((q) => renderQuestCard(q, uiState)).join("")}</div>`;
    } else {
      const groups = buildTodayGroups(filtered);
      html += groups.map((g) => renderGroupSection(g, uiState)).join("");
    }
  } else if (uiState.activeSubtab === "upcoming") {
    const groups = buildUpcomingGroups(filtered);
    html += groups.map((g) => renderGroupSection(g, uiState)).join("");
  } else if (uiState.activeSubtab === "collections") {
    const groups = buildCollectionGroups(filtered);
    const adjustedGroups = uiState.tagFilter !== "ALL"
      ? groups.map((g) => ({ ...g, defaultOpen: true }))
      : groups;
    html += adjustedGroups.map((g) => renderGroupSection(g, uiState)).join("");
  }

  boardEl.innerHTML = html;
}
