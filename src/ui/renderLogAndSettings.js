/**
 * Renders Log & Audit Page (AI Briefings, Synthesized Day One Natural-Day Editor, Pending-Delete Audit),
 * Diagnostics Console, Structured Memory Insights, Interactive Apple Shortcuts Setup Cards,
 * and Custom Category Manager Modal.
 */

import { buildLocalNaturalDaySummary } from "../services/dayOneSummary.js";
import { getShortcutTriggerSpecs } from "../services/integrations.js";
import { escapeHtml, formatRelativeDue, getHKDateStr } from "../utils/date.js";
import { CATEGORY_ICON_CHOICES, icon } from "./icons.js";

const HEALTH_LABELS = {
  firebase: "Firebase 同步",
  todoist: "Todoist v1",
  gemini: "Gemini AI",
  vault: "加密保險庫",
  weather: "香港天文台",
  mufc: "曼聯賽程",
  bridge: "日曆／星標橋接",
};

export function renderAiBriefingsList(container, briefings = []) {
  if (!container) return;
  if (!briefings.length) {
    container.innerHTML = `
      <div class="empty-state">
        ${icon("bot")}
        <div>尚未有 Gemini AI 覆盤紀錄。你可以點擊上方「立即 AI 戰況覆盤」，或等排程時段自動提醒。</div>
      </div>`;
    return;
  }

  container.innerHTML = briefings
    .slice(0, 6)
    .map(
      (b) => `
      <article class="briefing-card">
        <div class="briefing-head">
          <div class="briefing-title">${escapeHtml(b.headline || b.slotTitle)}</div>
          <div class="briefing-time">${escapeHtml(b.time || b.date || "")}</div>
        </div>
        <div class="briefing-summary">${escapeHtml(b.summary)}</div>
        ${
          b.recommendations?.length
            ? `
          <div style="font-size:11.5px; font-weight:700; color:var(--accent); margin-top:6px;">作戰建議：</div>
          <ul class="briefing-list">
            ${b.recommendations.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}
          </ul>`
            : ""
        }
        ${
          b.cleanupSuggestions?.length
            ? `
          <div style="font-size:11.5px; font-weight:700; color:var(--warn); margin-top:6px;">清理建議：</div>
          <ul class="briefing-list">
            ${b.cleanupSuggestions.map((c) => `<li>${escapeHtml(c)}</li>`).join("")}
          </ul>`
            : ""
        }
        ${
          b.newInsights?.length
            ? `
          <div style="font-size:11px; color:var(--ok); margin-top:6px;">
            已提煉寫入長期記憶：${b.newInsights.map((i) => `「${escapeHtml(i)}」`).join("、")}
          </div>`
            : ""
        }
      </article>`
    )
    .join("");
}

export function renderMemoryInsightsList(container, insights = []) {
  if (!container) return;
  if (!insights.length) {
    container.innerHTML = `<div style="font-size:12px; color:var(--text-tertiary);">暫無 AI 學習洞察。隨住你日常輸入與定時覆盤，系統會自動累積對你嘅認識。</div>`;
    return;
  }

  container.innerHTML = insights
    .map(
      (item) => `
      <div class="insight-item">
        <div style="min-width:0; flex:1;">
          <div class="insight-text">${escapeHtml(item.text)}</div>
          <div class="insight-meta">${escapeHtml(item.date || "")} · ${escapeHtml(item.source || "AI 學習")}</div>
        </div>
        <button type="button" class="btn btn-danger btn-sm" data-action="delete-insight" data-insight-id="${escapeHtml(item.id)}" aria-label="移除洞察">
          ${icon("trash")}
        </button>
      </div>`
    )
    .join("");
}

export function renderShortcutsSetupCards(container, aiSchedule = {}, config = {}) {
  if (!container) return;
  const specs = getShortcutTriggerSpecs(aiSchedule, config);
  container.innerHTML = specs
    .map(
      (s) => `
      <div class="shortcut-card">
        <div class="shortcut-title">${escapeHtml(s.title)}</div>
        <div class="shortcut-sub">${escapeHtml(s.subtitle)}</div>
        <pre class="shortcut-prompt-box">${escapeHtml(s.aiPrompt)}</pre>
        <div class="shortcut-actions">
          <button type="button" class="btn btn-gold btn-sm" data-action="copy-shortcut-prompt" data-trigger-id="${escapeHtml(s.id)}">
            ${icon("copy")}<span>複製 AI 設定指令</span>
          </button>
          <a class="btn btn-primary btn-sm" href="shortcuts://">
            ${icon("sparkles")}<span>打開捷徑 App</span>
          </a>
          <button type="button" class="btn btn-secondary btn-sm" data-action="test-shortcut-trigger" data-trigger-id="${escapeHtml(s.id)}">
            ${icon("bolt")}<span>試跑</span>
          </button>
        </div>
      </div>`
    )
    .join("");
}

export function renderLogPage({
  aiBriefingsEl,
  dayOneDraftEl,
  dayOneMetaEl,
  logListEl,
  overdueAuditEl,
  state,
  overdueTasks,
  staleTasks = [],
  confirmDeleteId = null,
}) {
  renderAiBriefingsList(aiBriefingsEl, state.aiBriefings || []);

  const todayStr = getHKDateStr();
  const cachedDraft = state.dayOneDrafts?.[todayStr];
  const localSynth = buildLocalNaturalDaySummary({ state, todayStr });

  if (dayOneDraftEl && document.activeElement !== dayOneDraftEl) {
    dayOneDraftEl.value = cachedDraft?.text || localSynth.text;
  }
  if (dayOneMetaEl) {
    const modeLabel = cachedDraft?.source === "ai" ? "AI 自然日潤飾版" : "自然日自動總結版";
    dayOneMetaEl.textContent = `${todayStr} HKT · ${modeLabel}（完成 ${localSynth.stats.completedCount} 項 · 紀錄 ${localSynth.stats.reflectionCount} 則）`;
  }

  if (logListEl) {
    logListEl.innerHTML = state.logs.length
      ? state.logs
          .slice(0, 20)
          .map(
            (l) => `
          <div class="log-entry">
            <span class="log-dot"></span>
            <div style="min-width:0;">
              <div class="log-time">${escapeHtml(l.time)}</div>
              <div class="log-text">${escapeHtml(l.text)}</div>
            </div>
          </div>`
          )
          .join("")
      : `<div class="empty-state">${icon("journal")}<div>暫時未有行動紀錄。</div></div>`;
  }

  if (overdueAuditEl) {
    const combined = [
      ...(overdueTasks || []).map((t) => ({ task: t, reason: formatRelativeDue(t._dueDate) })),
      ...(staleTasks || []).slice(0, 6).map((t) => ({
        task: t,
        reason: `陳年清單（約 ${Math.round((t._ageDays || 0) / 30)} 個月）`,
      })),
    ];

    if (!combined.length) {
      overdueAuditEl.innerHTML = `<div style="font-size:13px; color:var(--ok);">過期同陳年待刪任務為 0，個人清單好乾淨。</div>`;
    } else {
      overdueAuditEl.innerHTML = combined
        .slice(0, 12)
        .map(({ task: t, reason }) => {
          const armed = confirmDeleteId === String(t.id);
          return `
            <div class="category-rule-item">
              <div class="category-rule-info">
                <div class="category-rule-name">${escapeHtml(t.content)}</div>
                <div class="category-rule-kw" style="color:var(--err);">${escapeHtml(reason)} · +${t._rpg.xp} XP</div>
              </div>
              <div style="display:flex; gap:6px; flex-shrink:0;">
                <button type="button" class="btn btn-secondary btn-sm" data-action="reschedule-today" data-id="${escapeHtml(t.id)}">今日</button>
                <button type="button" class="btn ${armed ? "btn-gold" : "btn-danger"} btn-sm" data-action="delete-task" data-id="${escapeHtml(t.id)}">${armed ? "確認刪" : "刪"}</button>
              </div>
            </div>`;
        })
        .join("");
    }
  }
}

export function renderDiagnosticsPanel({ healthGridEl, diagListEl, entries, health }) {
  if (healthGridEl) {
    healthGridEl.innerHTML = Object.entries(health)
      .map(([key, item]) => {
        const badgeClass =
          item.status === "ok"
            ? "ok"
            : item.status === "err"
              ? "err"
              : item.status === "warn"
                ? "warn"
                : "";
        return `
          <div class="health-item" title="${escapeHtml(item.detail)}">
            <span class="health-name">${HEALTH_LABELS[key] || key}</span>
            <span class="status-chip ${badgeClass}">
              <span class="status-dot"></span>
              <span>${item.status === "ok" ? "正常" : item.status === "err" ? "錯誤" : item.status === "warn" ? "待處理" : "待機"}</span>
            </span>
          </div>`;
      })
      .join("");
  }

  if (diagListEl) {
    diagListEl.innerHTML = entries.length
      ? entries
          .map(
            (d) => `
          <div class="diag-item ${d.ok ? "ok" : "err"}">
            <div class="diag-top">
              <span class="diag-source">${escapeHtml(d.source)}</span>
              <span class="diag-meta">
                ${escapeHtml(d.time)}
                ${d.statusCode !== null ? ` · HTTP ${d.statusCode}` : ""}
                ${d.ms !== null ? ` · ${d.ms}ms` : ""}
              </span>
            </div>
            <div class="diag-detail">${escapeHtml(d.summary)}</div>
          </div>`
          )
          .join("")
      : `<div style="font-size:12.5px; color:var(--text-tertiary);">暫無連線紀錄。</div>`;
  }
}

export function renderCategoryModalList(container, rules) {
  if (!container) return;
  container.innerHTML = rules
    .map(
      (r) => `
      <div class="category-rule-item">
        <div class="category-rule-info">
          <div class="category-rule-name">${icon(r.icon || "folder")}<span>${escapeHtml(r.name)}</span></div>
          <div class="category-rule-kw">關鍵字：${escapeHtml((r.keywords || []).join("、") || "（無）")}</div>
        </div>
        <button type="button" class="btn btn-danger btn-sm" data-action="delete-category-rule" data-rule-id="${escapeHtml(r.id)}">
          ${icon("trash")}
        </button>
      </div>`
    )
    .join("");
}

export function renderCategoryIconSelect(selectEl) {
  if (!selectEl) return;
  selectEl.innerHTML = CATEGORY_ICON_CHOICES.map(
    (c) => `<option value="${c.id}">${c.label}</option>`
  ).join("");
}
