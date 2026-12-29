/**
 * Renders the Tactical Hero Character HUD (Level, XP, Gold, Stamina Pips, Mini Attribute Strip).
 */

import { computeStatStatus, getNextLevelXp, getOperatorRankTitle } from "../domain/state.js";
import { escapeHtml, getHKDisplayDate } from "../utils/date.js";
import { icon } from "./icons.js";

export function renderHud(container, { state, user }) {
  if (!container) return;

  const nextXp = getNextLevelXp(state.level);
  const xpPct = Math.min(100, Math.round((state.xp / nextXp) * 100));
  const rankTitle = getOperatorRankTitle(state.level);
  const operatorName = user
    ? (user.displayName || user.email || "已登入特工")
    : "本機特工模式";

  const maxAp = state.maxStamina || 6;
  const curAp = Math.max(0, Math.min(maxAp, state.stamina ?? maxAp));
  const isLowAp = curAp <= 1;

  const pipsHtml = Array.from({ length: maxAp }, (_, idx) => {
    const active = idx < curAp;
    const cls = active ? (isLowAp ? "pip active low" : "pip active") : "pip";
    return `<span class="${cls}" aria-hidden="true"></span>`;
  }).join("");

  const miniStatsHtml = Object.entries(state.stats)
    .map(([key, stat]) => {
      const info = computeStatStatus(stat);
      return `
        <button type="button" class="mini-stat ${info.isDecayed ? "decayed" : ""}" data-action="goto-stats" title="${escapeHtml(stat.label)}">
          <div class="mini-stat-top">
            <span style="color:${stat.color};">${key}</span>
            <span class="mono" style="color:${info.isDecayed ? "var(--err)" : "var(--text-primary)"};">${info.effectiveValue}</span>
          </div>
          <div class="mini-stat-bar">
            <div class="mini-stat-fill" style="width:${info.effectiveValue}%; background:${stat.color};"></div>
          </div>
        </button>
      `;
    })
    .join("");

  container.innerHTML = `
    <div class="hud-row-top">
      <div class="hud-identity">
        <div class="lvl-emblem">
          <span class="lvl-emblem-label">LVL</span>
          <span class="lvl-emblem-num">${state.level}</span>
        </div>
        <div class="hud-title-block">
          <div class="hud-rank-title">${escapeHtml(rankTitle)}</div>
          <div class="hud-operator">${escapeHtml(operatorName)}</div>
        </div>
      </div>
      <div class="hud-currencies">
        <div class="gold-counter">${icon("coin")}<span>${state.gold}</span></div>
        <div class="hk-date-pill">${escapeHtml(getHKDisplayDate())} · HKT</div>
      </div>
    </div>

    <div class="xp-block">
      <div class="xp-meta">
        <span>經驗值進度</span>
        <span><strong>${state.xp}</strong> / ${nextXp} XP (${xpPct}%)</span>
      </div>
      <div class="progress-track">
        <div class="progress-fill" style="width:${xpPct}%;"></div>
      </div>
    </div>

    <div class="stamina-bar">
      <div class="stamina-left">
        <span class="stamina-label">${icon("bolt")}行動力</span>
        <div class="pips-row" role="meter" aria-label="今日行動力" aria-valuemin="0" aria-valuemax="${maxAp}" aria-valuenow="${curAp}">
          ${pipsHtml}
        </div>
      </div>
      <div class="stamina-right">
        <span class="stamina-count">${curAp}/${maxAp}</span>
        ${
          curAp < maxAp
            ? `<button type="button" class="btn-micro" data-action="recover-stamina" title="短休回復 1 點行動力">+1 休整</button>`
            : ""
        }
      </div>
    </div>

    <div class="hud-mini-stats">${miniStatsHtml}</div>
  `;
}
