/**
 * Renders Log & Audit Page, Diagnostics Console, Service Health Grid, and Custom Category Manager Modal.
 */

import { CATEGORY_ICON_CHOICES, icon } from "./icons.js";
import { escapeHtml, formatRelativeDue } from "../utils/date.js";

const HEALTH_LABELS = {
  firebase: "Firebase 同步",
  todoist: "Todoist v1",
  gemini: "Gemini AI",
  vault: "加密保險庫",
};

export function renderLogPage({ dayOnePreviewEl, logListEl, overdueAuditEl, state, overdueTasks }) {
  if (dayOnePreviewEl) {
    const previewLines = state.logs.slice(0, 6).map((l) => `• ${l.text}`);
    dayOnePreviewEl.textContent = previewLines.length
      ? previewLines.join("\n")
      : "今日暫未有碎片戰報。完成委託或同指揮官講幾句就會自動累積。";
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
    if (!overdueTasks?.length) {
      overdueAuditEl.innerHTML = `<div style="font-size:13px; color:var(--ok);">過期任務為 0，清單好乾淨。</div>`;
    } else {
      overdueAuditEl.innerHTML = overdueTasks
        .slice(0, 10)
        .map(
          (t) => `
          <div class="category-rule-item">
            <div class="category-rule-info">
              <div class="category-rule-name">${escapeHtml(t.content)}</div>
              <div class="category-rule-kw" style="color:var(--err);">${escapeHtml(formatRelativeDue(t._dueDate))} · +${t._rpg.xp} XP</div>
            </div>
            <div style="display:flex; gap:6px;">
              <button type="button" class="btn btn-secondary btn-sm" data-action="reschedule-today" data-id="${escapeHtml(t.id)}">今日</button>
              <button type="button" class="btn btn-danger btn-sm" data-action="delete-task" data-id="${escapeHtml(t.id)}">刪</button>
            </div>
          </div>`
        )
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
