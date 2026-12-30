/**
 * Pure High-Fantasy ARPG Panel Renderer (Diablo / Path of Exile inspired):
 * Compact 4-mode RPG Sub-Panel on the Character (角色) tab:
 * 1. 地下城戰況 (Dungeon Arena: Trash Mobs 1/3..3/3 -> Floor Boss, Hero HP + Buffs + Combat Log)
 * 2. 裝備與背包 (6-Slot Paperdoll Loadout + Reforge + Random-Affix Inventory Stash with Equip/Salvage)
 * 3. 營地商店 (Potions, Whetstone Buffs, Iron/Mythril Mystery Chests, Soul Summon Crystal)
 * 4. 戰寵名冊 (6 Collectible Fantasy Familiars — Swap active companion & view passives)
 */

import {
  computeHeroCombatStats,
  FAMILIAR_CATALOG,
  GEAR_SLOTS,
  getFamiliarNextExp,
  RARITIES,
  SHOP_ITEMS,
} from "../domain/rpgWorld.js";
import { escapeHtml } from "../utils/date.js";
import { icon } from "./icons.js";

const SPRITES = {
  // === Trash Mobs ===
  mobGoblin: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="rpg-sprite"><rect x="2" y="4" width="3" height="2" fill="#5fb34b"/><rect x="11" y="4" width="3" height="2" fill="#5fb34b"/><rect x="4" y="3" width="8" height="6" fill="#70c95b"/><rect x="5" y="5" width="2" height="2" fill="#ffe14d"/><rect x="9" y="5" width="2" height="2" fill="#ffe14d"/><rect x="6" y="8" width="4" height="1" fill="#1a1210"/><rect x="4" y="9" width="8" height="4" fill="#6b4423"/><rect x="12" y="7" width="2" height="5" fill="#b7c2d4"/><rect x="5" y="13" width="2" height="2" fill="#4f993e"/><rect x="9" y="13" width="2" height="2" fill="#4f993e"/></svg>`,
  mobSlime: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="rpg-sprite"><rect x="5" y="4" width="6" height="2" fill="#7be070"/><rect x="3" y="6" width="10" height="3" fill="#4ec244"/><rect x="2" y="9" width="12" height="4" fill="#32942c"/><rect x="5" y="8" width="2" height="2" fill="#141014"/><rect x="9" y="8" width="2" height="2" fill="#141014"/><rect x="4" y="6" width="2" height="1" fill="#c9ffbf"/></svg>`,
  mobSkeleton: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="rpg-sprite"><rect x="5" y="2" width="6" height="5" fill="#e8e4d8"/><rect x="6" y="4" width="1" height="2" fill="#151216"/><rect x="9" y="4" width="1" height="2" fill="#151216"/><rect x="6" y="7" width="4" height="1" fill="#c9c3b4"/><rect x="5" y="8" width="6" height="4" fill="#d9d4c7"/><rect x="6" y="9" width="4" height="1" fill="#2c282e"/><rect x="6" y="11" width="4" height="1" fill="#2c282e"/><rect x="12" y="5" width="2" height="7" fill="#a8b8cc"/><rect x="5" y="12" width="2" height="3" fill="#e8e4d8"/><rect x="9" y="12" width="2" height="3" fill="#e8e4d8"/></svg>`,
  mobWisp: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="rpg-sprite"><rect x="6" y="2" width="4" height="2" fill="#82e6ff"/><rect x="4" y="4" width="8" height="6" fill="#38b6ff"/><rect x="5" y="6" width="2" height="2" fill="#ffffff"/><rect x="9" y="6" width="2" height="2" fill="#ffffff"/><rect x="5" y="10" width="6" height="2" fill="#2078c9"/><rect x="4" y="12" width="2" height="2" fill="#2078c9"/><rect x="7" y="12" width="2" height="3" fill="#38b6ff"/><rect x="10" y="12" width="2" height="2" fill="#2078c9"/></svg>`,
  mobBat: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="rpg-sprite"><rect x="1" y="5" width="4" height="4" fill="#59326e"/><rect x="11" y="5" width="4" height="4" fill="#59326e"/><rect x="2" y="9" width="2" height="2" fill="#402152"/><rect x="12" y="9" width="2" height="2" fill="#402152"/><rect x="5" y="4" width="6" height="6" fill="#73428c"/><rect x="6" y="6" width="1" height="1" fill="#ff4d6d"/><rect x="9" y="6" width="1" height="1" fill="#ff4d6d"/><rect x="7" y="8" width="2" height="1" fill="#ffffff"/></svg>`,
  mobGolem: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="rpg-sprite"><rect x="4" y="2" width="8" height="4" fill="#8c6c56"/><rect x="6" y="4" width="1" height="1" fill="#ffae42"/><rect x="9" y="4" width="1" height="1" fill="#ffae42"/><rect x="2" y="6" width="12" height="6" fill="#6e513e"/><rect x="5" y="7" width="6" height="4" fill="#a8846a"/><rect x="3" y="12" width="4" height="3" fill="#523b2d"/><rect x="9" y="12" width="4" height="3" fill="#523b2d"/></svg>`,
  // === Floor Bosses ===
  bossKnight: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="rpg-sprite"><rect x="5" y="1" width="6" height="2" fill="#9a4dff"/><rect x="4" y="3" width="8" height="5" fill="#4f566b"/><rect x="5" y="5" width="6" height="2" fill="#16141a"/><rect x="6" y="5" width="1" height="1" fill="#ff5e5e"/><rect x="9" y="5" width="1" height="1" fill="#ff5e5e"/><rect x="3" y="8" width="10" height="5" fill="#343949"/><rect x="5" y="9" width="6" height="3" fill="#636b82"/><rect x="1" y="8" width="2" height="5" fill="#8b94ad"/><rect x="13" y="4" width="2" height="9" fill="#d9e2f2"/><rect x="4" y="13" width="3" height="2" fill="#252834"/><rect x="9" y="13" width="3" height="2" fill="#252834"/></svg>`,
  bossGolem: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="rpg-sprite"><rect x="4" y="2" width="8" height="4" fill="#7d8491"/><rect x="6" y="4" width="1" height="1" fill="#38d9ff"/><rect x="9" y="4" width="1" height="1" fill="#38d9ff"/><rect x="2" y="6" width="12" height="6" fill="#5e6573"/><rect x="5" y="7" width="6" height="4" fill="#9198a6"/><rect x="7" y="8" width="2" height="2" fill="#38d9ff"/><rect x="1" y="7" width="2" height="5" fill="#4b505c"/><rect x="13" y="7" width="2" height="5" fill="#4b505c"/><rect x="3" y="12" width="4" height="3" fill="#4b505c"/><rect x="9" y="12" width="4" height="3" fill="#4b505c"/></svg>`,
  bossEye: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="rpg-sprite"><rect x="5" y="2" width="6" height="2" fill="#5e3a8c"/><rect x="3" y="4" width="10" height="8" fill="#7d4ec2"/><rect x="2" y="6" width="12" height="4" fill="#9964e3"/><rect x="4" y="5" width="8" height="6" fill="#fff7e6"/><rect x="6" y="6" width="4" height="4" fill="#ff4769"/><rect x="7" y="7" width="2" height="2" fill="#140c14"/><rect x="4" y="12" width="2" height="3" fill="#5e3a8c"/><rect x="7" y="12" width="2" height="3" fill="#5e3a8c"/><rect x="10" y="12" width="2" height="3" fill="#5e3a8c"/></svg>`,
  bossDragon: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="rpg-sprite"><rect x="2" y="2" width="2" height="3" fill="#f7ce56"/><rect x="12" y="2" width="2" height="3" fill="#f7ce56"/><rect x="4" y="3" width="8" height="5" fill="#d93838"/><rect x="5" y="5" width="2" height="2" fill="#ffe66d"/><rect x="9" y="5" width="2" height="2" fill="#ffe66d"/><rect x="1" y="7" width="3" height="5" fill="#9e2020"/><rect x="12" y="7" width="3" height="5" fill="#9e2020"/><rect x="4" y="8" width="8" height="5" fill="#bd2a2a"/><rect x="6" y="9" width="4" height="4" fill="#f5b851"/><rect x="4" y="13" width="3" height="2" fill="#821919"/><rect x="9" y="13" width="3" height="2" fill="#821919"/></svg>`,
  // === Fantasy Familiars ===
  petWolf: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="rpg-sprite"><rect x="3" y="2" width="2" height="3" fill="#9fb6cc"/><rect x="11" y="2" width="2" height="3" fill="#9fb6cc"/><rect x="4" y="4" width="8" height="6" fill="#c2d6e8"/><rect x="5" y="7" width="6" height="3" fill="#eef6fc"/><rect x="5" y="6" width="1" height="1" fill="#38d9ff"/><rect x="10" y="6" width="1" height="1" fill="#38d9ff"/><rect x="7" y="7" width="2" height="1" fill="#182028"/><rect x="4" y="10" width="8" height="4" fill="#9fb6cc"/><rect x="12" y="9" width="2" height="3" fill="#c2d6e8"/></svg>`,
  petDrake: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="rpg-sprite"><rect x="3" y="2" width="2" height="2" fill="#ffcf56"/><rect x="11" y="2" width="2" height="2" fill="#ffcf56"/><rect x="4" y="4" width="8" height="5" fill="#e85838"/><rect x="5" y="6" width="2" height="1" fill="#ffe66d"/><rect x="9" y="6" width="2" height="1" fill="#ffe66d"/><rect x="2" y="8" width="2" height="3" fill="#b83820"/><rect x="12" y="8" width="2" height="3" fill="#b83820"/><rect x="4" y="9" width="8" height="4" fill="#d44528"/><rect x="6" y="10" width="4" height="3" fill="#ffcf56"/></svg>`,
  petSpirit: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="rpg-sprite"><rect x="6" y="1" width="4" height="2" fill="#7cf7a0"/><rect x="4" y="3" width="8" height="3" fill="#46cf79"/><rect x="3" y="6" width="10" height="5" fill="#2ea85d"/><rect x="5" y="7" width="2" height="2" fill="#fffbe6"/><rect x="9" y="7" width="2" height="2" fill="#fffbe6"/><rect x="5" y="11" width="6" height="3" fill="#7a5436"/></svg>`,
  petFox: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="rpg-sprite"><rect x="3" y="2" width="2" height="3" fill="#9a7dff"/><rect x="11" y="2" width="2" height="3" fill="#9a7dff"/><rect x="4" y="4" width="8" height="6" fill="#c7b8ff"/><rect x="5" y="7" width="6" height="3" fill="#ffffff"/><rect x="5" y="6" width="1" height="1" fill="#ffd152"/><rect x="10" y="6" width="1" height="1" fill="#ffd152"/><rect x="4" y="10" width="8" height="4" fill="#b09eff"/><rect x="12" y="8" width="3" height="4" fill="#ffffff"/></svg>`,
  petRaven: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="rpg-sprite"><rect x="5" y="2" width="6" height="4" fill="#3a3d4d"/><rect x="6" y="4" width="1" height="1" fill="#a78bfa"/><rect x="9" y="4" width="1" height="1" fill="#a78bfa"/><rect x="7" y="5" width="2" height="2" fill="#f5b851"/><rect x="2" y="6" width="12" height="5" fill="#252836"/><rect x="4" y="11" width="8" height="2" fill="#3a3d4d"/><rect x="5" y="13" width="2" height="2" fill="#f5b851"/><rect x="9" y="13" width="2" height="2" fill="#f5b851"/></svg>`,
  petGriffin: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="rpg-sprite"><rect x="4" y="2" width="8" height="4" fill="#fff3c4"/><rect x="6" y="4" width="1" height="1" fill="#38d9ff"/><rect x="9" y="4" width="1" height="1" fill="#38d9ff"/><rect x="7" y="5" width="2" height="2" fill="#f7ce56"/><rect x="1" y="6" width="4" height="5" fill="#e5b240"/><rect x="11" y="6" width="4" height="5" fill="#e5b240"/><rect x="5" y="7" width="6" height="6" fill="#d99a2b"/><rect x="5" y="13" width="2" height="2" fill="#fff3c4"/><rect x="9" y="13" width="2" height="2" fill="#fff3c4"/></svg>`,
};

function formatItemStats(stats = {}) {
  const parts = [];
  if (stats.atk) parts.push(`ATK +${stats.atk}`);
  if (stats.def) parts.push(`DEF +${stats.def}`);
  if (stats.hp) parts.push(`HP +${stats.hp}`);
  if (stats.crit) parts.push(`CRIT +${stats.crit}%`);
  if (stats.goldPct) parts.push(`GOLD +${stats.goldPct}%`);
  if (stats.lifesteal) parts.push(`吸血 +${stats.lifesteal}`);
  return parts.join(" · ") || "基礎裝備";
}

function renderDungeonTab(world, combat, state) {
  const enc = world.encounter;
  const encPct = Math.max(0, Math.min(100, Math.round((enc.hp / enc.maxHp) * 100)));
  const heroPct = Math.max(0, Math.min(100, Math.round((world.heroHp / combat.maxHp) * 100)));
  const lowHp = heroPct <= 35;

  const wavePips = [1, 2, 3, 4]
    .map((w) => {
      const done = w < world.wave;
      const cur = w === world.wave;
      const lbl = w === 4 ? "BOSS" : `W${w}`;
      return `<span class="wave-pip ${done ? "done" : cur ? (w === 4 ? "boss-now" : "now") : ""}">${lbl}</span>`;
    })
    .join("");

  const buffTags = [];
  if (world.buffs?.guaranteedCrit) buffTags.push(`<span class="buff-pill">必暴擊</span>`);
  if (world.buffs?.atkBoostCharges > 0) buffTags.push(`<span class="buff-pill">攻+35% (${world.buffs.atkBoostCharges})</span>`);

  return `
    <div class="dungeon-wave-row">
      <span class="mono" style="font-size:11px; color:var(--gold-bright);">地下城 F${world.floor}</span>
      <div class="wave-pips">${wavePips}</div>
      <span class="mono" style="font-size:10px; color:var(--text-tertiary);">斬殺 ${world.monstersSlain} · 首領 ${world.bossesSlain}</span>
    </div>

    <div class="boss-arena ${enc.isBoss ? "is-boss-arena" : ""}">
      <div class="boss-sprite-box">${SPRITES[enc.sprite] || SPRITES.mobGoblin}</div>
      <div class="boss-info">
        <div class="boss-name-row">
          <strong>${escapeHtml(enc.name)}</strong>
          <span class="stat-pill stat-${enc.weakness}">弱點 ${enc.weakness}</span>
        </div>
        <div class="boss-subtitle">${escapeHtml(enc.title)} · 怪物攻擊 ${enc.atk} · 懸賞 +${enc.rewardGold}G</div>
        <div class="progress-track" style="margin:6px 0;">
          <div class="progress-fill boss-hp-fill" style="width:${encPct}%;"></div>
        </div>
        <div class="boss-hp-meta">
          <span class="mono">怪物 HP ${enc.hp} / ${enc.maxHp}</span>
          <span class="mono" style="color:var(--text-tertiary);">${enc.isBoss ? "100% 掉裝備" : "55% 掉裝備"}</span>
        </div>
      </div>
    </div>

    <!-- Hero Vitality & Combat Sheet -->
    <div class="hero-battle-bar ${lowHp ? "low-hp" : ""}">
      <div class="hero-hp-top">
        <span>${icon("heart")}英雄生命 HP <strong>${world.heroHp} / ${combat.maxHp}</strong> ${buffTags.join(" ")}</span>
        ${
          lowHp
            ? `<button type="button" class="btn-micro" style="color:#ff9c9c;" data-action="buy-shop" data-shop-id="potion_small">急飲藥水 (25G)</button>`
            : `<span class="mono" style="color:#86f7a8;">ATK ${combat.atk} · DEF ${combat.def} · CRIT ${combat.critChancePct}%</span>`
        }
      </div>
      <div class="progress-track" style="height:8px; margin-top:5px;">
        <div class="progress-fill ${lowHp ? "boss-hp-fill" : ""}" style="width:${heroPct}%;"></div>
      </div>
      ${
        lowHp
          ? `<div style="font-size:10.5px; color:#ffb4b4; margin-top:4px;">血量偏低！怪物反擊可能會令你撤退回營，建議去商店飲藥水。</div>`
          : ""
      }
    </div>

    <div class="boss-log-line">${icon("flame")}<span>${escapeHtml(world.combatLog)}</span></div>
  `;
}

function renderGearTab(world, combat, state) {
  const slotCards = GEAR_SLOTS.map((s) => {
    const item = world.equipped[s.key];
    const rar = RARITIES[item?.rarity] || RARITIES.normal;
    return `
      <div class="paperdoll-slot rarity-${rar.id}">
        <div class="paperdoll-head">
          <span class="paperdoll-slot-lbl">${icon(s.icon)}${s.label}</span>
          <span class="rarity-dot" style="color:${rar.color};">iLv.${item?.ilvl || 1} · ${rar.label}</span>
        </div>
        <div class="paperdoll-name" style="color:${rar.color};">${escapeHtml(item?.name || "未裝備")}</div>
        <div class="paperdoll-stats">${escapeHtml(formatItemStats(item?.stats))}</div>
        ${
          item?.affixes?.length
            ? `<div class="paperdoll-affixes">${item.affixes.map((a) => escapeHtml(a)).join(" / ")}</div>`
            : ""
        }
        <button type="button" class="btn-micro" style="margin-top:6px; width:100%;" data-action="reforge-slot" data-slot="${s.key}" ${(state.gold || 0) < 50 ? "disabled" : ""}>
          ${icon("sparkles")}<span>重鑄詞綴 (50G)</span>
        </button>
      </div>`;
  }).join("");

  const inv = world.inventory || [];
  const invHtml = inv.length
    ? inv
        .map((item) => {
          const rar = RARITIES[item.rarity] || RARITIES.normal;
          const slotDef = GEAR_SLOTS.find((s) => s.key === item.slot);
          const curEq = world.equipped[item.slot];
          const atkDiff = (item.stats?.atk || 0) - (curEq?.stats?.atk || 0);
          const defDiff = (item.stats?.def || 0) - (curEq?.stats?.def || 0);
          const diffBadges = [
            atkDiff !== 0 ? `<span style="color:${atkDiff > 0 ? "#86f7a8" : "#ff8585"};">ATK ${atkDiff > 0 ? `+${atkDiff}` : atkDiff}</span>` : "",
            defDiff !== 0 ? `<span style="color:${defDiff > 0 ? "#86f7a8" : "#ff8585"};">DEF ${defDiff > 0 ? `+${defDiff}` : defDiff}</span>` : "",
          ]
            .filter(Boolean)
            .join(" · ");

          return `
            <div class="gear-item-row rarity-border-${rar.id}">
              <div class="gear-item-info">
                <div class="gear-item-name">
                  <span style="color:${rar.color};">${escapeHtml(item.name)}</span>
                  <span class="gear-tier-tag" style="color:${rar.color};">${slotDef?.label || item.slot} · ${rar.label}</span>
                </div>
                <div class="gear-item-stat">${escapeHtml(formatItemStats(item.stats))} ${diffBadges ? `(${diffBadges})` : ""}</div>
                ${item.affixes?.length ? `<div class="gear-item-desc">${escapeHtml(item.affixes.join(" · "))}</div>` : ""}
              </div>
              <div class="inv-actions">
                <button type="button" class="btn btn-primary btn-sm" data-action="equip-inv" data-uid="${escapeHtml(item.uid)}">裝備</button>
                <button type="button" class="btn btn-secondary btn-sm" data-action="salvage-inv" data-uid="${escapeHtml(item.uid)}">+${item.salvageValue}G</button>
              </div>
            </div>`;
        })
        .join("")
    : `<div class="empty-state" style="padding:14px;">背包暫空 · 擊倒地下城怪物或到商店開啟「神秘寶箱」刷隨機詞綴神裝！</div>`;

  return `
    <div class="hero-stat-ribbon mono">
      <span>ATK ${combat.atk}</span>
      <span>DEF ${combat.def}</span>
      <span>MAX HP ${combat.maxHp}</span>
      <span>CRIT ${combat.critChancePct}%</span>
      <span>GOLD +${combat.goldBonusPct}%</span>
    </div>
    <div class="paperdoll-grid">${slotCards}</div>
    <div class="panel-head" style="margin-top:12px; margin-bottom:8px;">
      <span class="panel-title" style="font-size:12.5px;">戰利品背包 (${inv.length}/24)</span>
      <span class="field-hint">隨機詞綴掉落 · 可比較換裝或分解換金</span>
    </div>
    <div class="gear-list">${invHtml}</div>
  `;
}

function renderShopTab(world, combat, state) {
  const gold = state.gold || 0;
  return `
    <div class="hero-stat-ribbon mono" style="margin-bottom:10px;">
      <span style="color:var(--gold-bright);">持有金幣：${gold}G</span>
      <span>英雄 HP：${world.heroHp}/${combat.maxHp}</span>
    </div>
    <div class="gear-list">
      ${SHOP_ITEMS.map((item) => {
        const canAfford = gold >= item.cost;
        const iconName =
          item.kind === "consumable" ? "potion" : item.kind === "loot" ? "chest" : "sparkles";
        return `
          <div class="gear-item-row">
            <div class="gear-item-info">
              <div class="gear-item-name">${icon(iconName)}<span>${escapeHtml(item.name)}</span></div>
              <div class="gear-item-desc">${escapeHtml(item.desc)}</div>
            </div>
            <button type="button" class="btn ${item.kind === "consumable" ? "btn-primary" : "btn-gold"} btn-sm" data-action="buy-shop" data-shop-id="${item.id}" ${canAfford ? "" : "disabled"}>
              ${icon("coin")}<span>${item.cost}G</span>
            </button>
          </div>`;
      }).join("")}
    </div>
  `;
}

function renderFamiliarsTab(world, state) {
  const ownedMap = new Map((world.familiars || []).map((f) => [f.id, f]));
  const gold = state.gold || 0;

  return `
    <div class="forge-bar" style="margin-bottom:10px;">
      <div class="forge-info">
        <strong>已召喚戰寵：${ownedMap.size} / ${FAMILIAR_CATALOG.length}</strong>
        <span>每隻奇幻戰寵擁有獨特戰鬥被動，可隨時自由切換出戰</span>
      </div>
      <button type="button" class="btn btn-gold btn-sm" data-action="buy-shop" data-shop-id="summon_crystal" ${gold < 130 ? "disabled" : ""}>
        ${icon("sparkles")}<span>召喚 (130G)</span>
      </button>
    </div>
    <div class="familiar-grid">
      ${FAMILIAR_CATALOG.map((spec) => {
        const owned = ownedMap.get(spec.id);
        const isActive = world.activeFamiliarId === spec.id;
        const rar = RARITIES[spec.rarity] || RARITIES.magic;
        const nextExp = owned ? getFamiliarNextExp(owned.level) : 40;
        return `
          <div class="familiar-card ${owned ? "owned" : "locked"} ${isActive ? "is-active" : ""}">
            <div class="familiar-top">
              <div class="pet-sprite-box" style="width:48px; height:48px;">
                ${owned ? (SPRITES[spec.sprite] || SPRITES.petWolf) : icon("lock")}
              </div>
              <div style="flex:1; min-width:0;">
                <div style="display:flex; justify-content:space-between; gap:4px; align-items:center;">
                  <strong style="color:${owned ? rar.color : "var(--text-tertiary)"}; font-size:13px;">${escapeHtml(spec.name)}</strong>
                  <span class="gear-tier-tag" style="color:${rar.color};">${owned ? `LV.${owned.level}` : rar.label}</span>
                </div>
                <div style="font-size:11px; color:var(--text-secondary);">${escapeHtml(spec.species)}</div>
                <div style="font-size:10.5px; color:var(--text-tertiary); margin-top:2px;">${escapeHtml(spec.passive)}</div>
              </div>
            </div>
            ${
              owned
                ? `<div class="familiar-foot">
                    <span class="mono" style="font-size:10px; color:var(--text-tertiary);">EXP ${owned.exp}/${nextExp}</span>
                    ${
                      isActive
                        ? `<span class="gear-equipped-tag">出戰中</span>`
                        : `<button type="button" class="btn btn-secondary btn-sm" data-action="select-familiar" data-familiar-id="${spec.id}">換上場</button>`
                    }
                  </div>`
                : `<div class="familiar-foot"><span style="font-size:10.5px; color:var(--text-tertiary);">透過「靈魂召喚石」隨機召喚解鎖</span></div>`
            }
          </div>`;
      }).join("")}
    </div>
  `;
}

export function renderRpgWorldPanel({ container, state, activeRpgTab = "dungeon" }) {
  if (!container || !state?.rpgWorld) return;

  const world = state.rpgWorld;
  const combat = computeHeroCombatStats(world, state.level);
  const invCount = (world.inventory || []).length;

  const tabs = [
    { id: "dungeon", label: "地下城", icon: "sword" },
    { id: "gear", label: `裝備(${invCount})`, icon: "shield" },
    { id: "shop", label: "營地商店", icon: "potion" },
    { id: "familiars", label: `戰寵(${(world.familiars || []).length})`, icon: "sparkles" },
  ];

  let bodyHtml = "";
  if (activeRpgTab === "gear") bodyHtml = renderGearTab(world, combat, state);
  else if (activeRpgTab === "shop") bodyHtml = renderShopTab(world, combat, state);
  else if (activeRpgTab === "familiars") bodyHtml = renderFamiliarsTab(world, state);
  else bodyHtml = renderDungeonTab(world, combat, state);

  container.innerHTML = `
    <section class="panel" style="box-shadow:var(--px-frame-gold);" aria-label="奇幻地下城冒險">
      <div class="panel-head">
        <h2 class="panel-title">${icon("sword")}奇幻地下城與戰利品</h2>
        <span class="field-hint">${icon("coin")} ${state.gold || 0}G</span>
      </div>

      <div class="rpg-subtabs">
        ${tabs
          .map(
            (t) => `
          <button type="button" class="rpg-subtab-btn ${activeRpgTab === t.id ? "active" : ""}" data-action="switch-rpg-tab" data-rpg-tab="${t.id}">
            ${icon(t.icon)}<span>${t.label}</span>
          </button>`
          )
          .join("")}
      </div>

      ${bodyHtml}
    </section>
  `;
}
