/**
 * Renders the HD-2D Pixel RPG Character HUD with 16-bit Hero Avatar,
 * Ivory LVL Keycap, Gold Counter, Segmented XP Bar, Action Points Pips, and 4 Mini Stats.
 */

import { computeHeroCombatStats } from "../domain/rpgWorld.js";
import { computeStatStatus, getNextLevelXp, getOperatorRankTitle } from "../domain/state.js";
import { escapeHtml, getHKDisplayDate } from "../utils/date.js";
import { icon } from "./icons.js";

export function renderHud(container, { state, user }) {
  if (!container) return;

  const nextXp = getNextLevelXp(state.level);
  const xpPct = Math.min(100, Math.round((state.xp / nextXp) * 100));
  const rankTitle = getOperatorRankTitle(state.level);
  const operatorName = user
    ? (user.displayName || user.email || "已登入冒險者")
    : "本機冒險模式";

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

  const world = state.rpgWorld;
  const enc = world?.encounter;
  const combat = world ? computeHeroCombatStats(world, state.level) : null;
  const encPct = enc ? Math.max(0, Math.min(100, Math.round((enc.hp / enc.maxHp) * 100))) : 0;
  const fam = combat?.activeFamiliar;
  const lowHeroHp = world && combat && world.heroHp / combat.maxHp <= 0.35;

  const adventureStripHtml = enc
    ? `
      <button type="button" class="hud-adventure-strip" data-action="goto-stats" title="前往角色頁管理地下城、裝備、商店與戰寵">
        <div class="hud-adv-left">
          <span class="hud-adv-tag">${icon("flame")}F${world.floor} ${enc.isBoss ? "首領" : `(${world.wave}/3)`}：${escapeHtml(enc.name)}</span>
          <div class="hud-adv-bar"><div class="hud-adv-fill" style="width:${encPct}%;"></div></div>
        </div>
        <div class="hud-adv-right mono">
          <span style="color:${lowHeroHp ? "#ff7a7a" : "#86f7a8"};">HP ${world.heroHp}/${combat.maxHp}</span>
          <span style="color:var(--gold-bright);">ATK ${combat.atk} · ${escapeHtml(fam?.name || "戰寵")} LV.${fam?.level || 1}</span>
        </div>
      </button>`
    : "";

  container.innerHTML = `
    <div class="hud-scene-strip">
      <div class="hud-scene-scrim"></div>
      <div class="hud-row-top" style="position:relative; z-index:1; margin-bottom:0;">
        <div class="hud-identity">
          <div class="hero-portrait-frame">
            <img src="./assets/hero-avatar.jpg" alt="QuestLog 像素主角" class="hero-portrait-img" />
            <span class="hero-lvl-keycap">LV.${state.level}</span>
          </div>
          <div class="hud-title-block">
            <div class="hud-rank-title">${escapeHtml(rankTitle)}</div>
            <div class="hud-operator">${escapeHtml(operatorName)}</div>
          </div>
        </div>
        <div class="hud-currencies">
          <div class="gold-counter">${icon("coin")}<span>${state.gold}</span></div>
          <div class="hk-date-pill">${escapeHtml(getHKDisplayDate())}</div>
        </div>
      </div>
    </div>

    <div class="hud-body-pad">
    <div class="xp-block">
      <div class="xp-meta">
        <span>EXP 經驗進度</span>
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

    ${adventureStripHtml}
    <div class="hud-mini-stats">${miniStatsHtml}</div>
    </div>
  `;
}
