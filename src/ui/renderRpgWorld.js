/**
 * Renders the In-App RPG World Panel on the Character (角色) tab:
 * 1. Pixel Boss Raid Arena (live HP bar, weakness badge, hero ATK/Crit, combat log)
 * 2. Pixel Companion Pet ("阿柴" Shiba Inu buddy — mood, level, in-app Gold feeding/playing)
 * 3. Equipment Loadout & Forge Shop (Weapon / Armor / Relic — buy, equip, and forge +1..+5 using Gold)
 */

import {
  computeHeroCombatStats,
  GEAR_CATALOG,
  getCurrentBossSpec,
  getForgeUpgradeCost,
  getPetNextExp,
  getPetStageTitle,
  PET_CARE_ACTIONS,
} from "../domain/rpgWorld.js";
import { escapeHtml } from "../utils/date.js";
import { icon } from "./icons.js";

const PIXEL_ART = {
  bossSlime: `
    <svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="rpg-sprite">
      <rect x="5" y="3" width="6" height="2" fill="#7be070"/>
      <rect x="3" y="5" width="10" height="2" fill="#52c449"/>
      <rect x="2" y="7" width="12" height="5" fill="#3da337"/>
      <rect x="1" y="12" width="14" height="2" fill="#2c7a28"/>
      <rect x="4" y="8" width="2" height="2" fill="#130f12"/>
      <rect x="10" y="8" width="2" height="2" fill="#130f12"/>
      <rect x="5" y="8" width="1" height="1" fill="#ff5e5e"/>
      <rect x="11" y="8" width="1" height="1" fill="#ff5e5e"/>
      <rect x="6" y="11" width="4" height="1" fill="#130f12"/>
      <rect x="4" y="5" width="2" height="1" fill="#c6ffbd"/>
    </svg>`,
  bossKnight: `
    <svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="rpg-sprite">
      <rect x="5" y="1" width="6" height="2" fill="#9a4dff"/>
      <rect x="4" y="3" width="8" height="5" fill="#4f566b"/>
      <rect x="5" y="5" width="6" height="2" fill="#16141a"/>
      <rect x="6" y="5" width="1" height="1" fill="#ff5e5e"/>
      <rect x="9" y="5" width="1" height="1" fill="#ff5e5e"/>
      <rect x="3" y="8" width="10" height="5" fill="#343949"/>
      <rect x="5" y="9" width="6" height="3" fill="#636b82"/>
      <rect x="1" y="8" width="2" height="5" fill="#8b94ad"/>
      <rect x="13" y="5" width="2" height="8" fill="#c4cde0"/>
      <rect x="4" y="13" width="3" height="2" fill="#252834"/>
      <rect x="9" y="13" width="3" height="2" fill="#252834"/>
    </svg>`,
  bossEye: `
    <svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="rpg-sprite">
      <rect x="5" y="2" width="6" height="2" fill="#5e3a8c"/>
      <rect x="3" y="4" width="10" height="8" fill="#7d4ec2"/>
      <rect x="2" y="6" width="12" height="4" fill="#9964e3"/>
      <rect x="4" y="5" width="8" height="6" fill="#fff7e6"/>
      <rect x="6" y="6" width="4" height="4" fill="#ff4769"/>
      <rect x="7" y="7" width="2" height="2" fill="#140c14"/>
      <rect x="4" y="12" width="2" height="3" fill="#5e3a8c"/>
      <rect x="7" y="12" width="2" height="3" fill="#5e3a8c"/>
      <rect x="10" y="12" width="2" height="3" fill="#5e3a8c"/>
    </svg>`,
  bossDragon: `
    <svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="rpg-sprite">
      <rect x="2" y="2" width="2" height="3" fill="#f7ce56"/>
      <rect x="12" y="2" width="2" height="3" fill="#f7ce56"/>
      <rect x="4" y="3" width="8" height="5" fill="#d93838"/>
      <rect x="5" y="5" width="2" height="2" fill="#ffe66d"/>
      <rect x="9" y="5" width="2" height="2" fill="#ffe66d"/>
      <rect x="1" y="7" width="3" height="5" fill="#9e2020"/>
      <rect x="12" y="7" width="3" height="5" fill="#9e2020"/>
      <rect x="4" y="8" width="8" height="5" fill="#bd2a2a"/>
      <rect x="6" y="9" width="4" height="4" fill="#f5b851"/>
      <rect x="4" y="13" width="3" height="2" fill="#821919"/>
      <rect x="9" y="13" width="3" height="2" fill="#821919"/>
    </svg>`,
  bossGolem: `
    <svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="rpg-sprite">
      <rect x="4" y="2" width="8" height="4" fill="#7d8491"/>
      <rect x="6" y="4" width="1" height="1" fill="#38d9ff"/>
      <rect x="9" y="4" width="1" height="1" fill="#38d9ff"/>
      <rect x="2" y="6" width="12" height="6" fill="#5e6573"/>
      <rect x="5" y="7" width="6" height="4" fill="#9198a6"/>
      <rect x="7" y="8" width="2" height="2" fill="#38d9ff"/>
      <rect x="1" y="7" width="2" height="5" fill="#4b505c"/>
      <rect x="13" y="7" width="2" height="5" fill="#4b505c"/>
      <rect x="3" y="12" width="4" height="3" fill="#4b505c"/>
      <rect x="9" y="12" width="4" height="3" fill="#4b505c"/>
    </svg>`,
  petShiba: `
    <svg viewBox="0 0 16 16" shape-rendering="crispEdges" class="rpg-sprite">
      <rect x="3" y="2" width="2" height="3" fill="#d98a36"/>
      <rect x="11" y="2" width="2" height="3" fill="#d98a36"/>
      <rect x="4" y="4" width="8" height="6" fill="#e89f48"/>
      <rect x="5" y="7" width="6" height="3" fill="#fff3d6"/>
      <rect x="5" y="6" width="1" height="1" fill="#181210"/>
      <rect x="10" y="6" width="1" height="1" fill="#181210"/>
      <rect x="7" y="7" width="2" height="1" fill="#181210"/>
      <rect x="4" y="10" width="8" height="1" fill="#d93838"/>
      <rect x="4" y="11" width="8" height="3" fill="#e89f48"/>
      <rect x="6" y="11" width="4" height="3" fill="#fff3d6"/>
      <rect x="12" y="10" width="2" height="2" fill="#e89f48"/>
      <rect x="4" y="14" width="2" height="1" fill="#fff3d6"/>
      <rect x="10" y="14" width="2" height="1" fill="#fff3d6"/>
    </svg>`,
};

const SLOT_META = [
  { key: "weapon", label: "武器 WEAPON", icon: "sword" },
  { key: "armor", label: "防具 ARMOR", icon: "shield" },
  { key: "relic", label: "飾品 RELIC", icon: "compass" },
];

export function renderRpgWorldPanel({
  container,
  state,
  activeGearSlot = "weapon",
}) {
  if (!container || !state?.rpgWorld) return;

  const world = state.rpgWorld;
  const boss = getCurrentBossSpec(world);
  const combat = computeHeroCombatStats(world);
  const bossPct = Math.max(0, Math.min(100, Math.round((boss.hp / boss.maxHp) * 100)));

  const pet = world.pet;
  const petNext = getPetNextExp(pet.level);
  const petPct = Math.min(100, Math.round((pet.exp / petNext) * 100));
  const petMoodText = pet.mood >= 80 ? "精神飽滿" : pet.mood >= 50 ? "狀態良好" : "有啲肚餓";

  const slotTabsHtml = SLOT_META.map((s) => {
    const eq = combat[s.key];
    const forgeLv = combat.forgeLevels[s.key] || 0;
    return `
      <button type="button" class="gear-slot-tab ${activeGearSlot === s.key ? "active" : ""}" data-action="select-gear-slot" data-slot="${s.key}">
        <span class="gear-slot-head">${icon(s.icon)}<span>${s.label.split(" ")[0]}</span></span>
        <span class="gear-slot-eq">${escapeHtml(eq.name)}${forgeLv > 0 ? ` +${forgeLv}` : ""}</span>
      </button>`;
  }).join("");

  const curSlotForgeLv = combat.forgeLevels[activeGearSlot] || 0;
  const forgeCost = getForgeUpgradeCost(curSlotForgeLv);
  const gearItems = GEAR_CATALOG[activeGearSlot] || [];
  const gearListHtml = gearItems
    .map((g) => {
      const owned = world.ownedGear.includes(g.id);
      const equipped = world.equipped[activeGearSlot] === g.id;
      const canAfford = (state.gold || 0) >= g.cost;
      const bonusParts = [`ATK +${g.atk}`];
      if (g.critBonus) bonusParts.push(`暴擊 +${g.critBonus}%`);
      if (g.goldBonusPct) bonusParts.push(`金幣 +${g.goldBonusPct}%`);

      let btnHtml = "";
      if (equipped) {
        btnHtml = `<span class="gear-equipped-tag">裝備中</span>`;
      } else if (owned) {
        btnHtml = `<button type="button" class="btn btn-secondary btn-sm" data-action="equip-gear" data-slot="${activeGearSlot}" data-gear-id="${g.id}">換上</button>`;
      } else {
        btnHtml = `<button type="button" class="btn btn-gold btn-sm" data-action="buy-gear" data-slot="${activeGearSlot}" data-gear-id="${g.id}" ${canAfford ? "" : "disabled"}>${icon("coin")}${g.cost}G 購入</button>`;
      }

      return `
        <div class="gear-item-row ${equipped ? "is-equipped" : ""}">
          <div class="gear-item-info">
            <div class="gear-item-name">
              <span>${escapeHtml(g.name)}</span>
              <span class="gear-tier-tag">T${g.tier}</span>
            </div>
            <div class="gear-item-desc">${escapeHtml(g.desc)}</div>
            <div class="gear-item-stat">${bonusParts.join(" · ")}</div>
          </div>
          <div class="gear-item-action">${btnHtml}</div>
        </div>`;
    })
    .join("");

  const petButtonsHtml = PET_CARE_ACTIONS.map((a) => {
    const canAfford = (state.gold || 0) >= a.cost;
    return `
      <button type="button" class="btn btn-secondary btn-sm" data-action="pet-care" data-care-id="${a.id}" ${canAfford ? "" : "disabled"}>
        ${icon("coin")}<span>${escapeHtml(a.label)} (${a.cost}G)</span>
      </button>`;
  }).join("");

  container.innerHTML = `
    <!-- 1. Pixel Boss Raid -->
    <section class="panel rpg-boss-panel" style="box-shadow:var(--px-frame-err);">
      <div class="panel-head">
        <h2 class="panel-title">${icon("sword")}像素討伐戰 · BOSS RAID</h2>
        <span class="field-hint">已討伐 ${boss.slainCount} 隻 · 懸賞 +${boss.rewardGold}G</span>
      </div>

      <div class="boss-arena">
        <div class="boss-sprite-box">${PIXEL_ART[boss.sprite] || PIXEL_ART.bossSlime}</div>
        <div class="boss-info">
          <div class="boss-name-row">
            <strong>${escapeHtml(boss.displayName)}</strong>
            <span class="stat-pill stat-${boss.weakness}">弱點 ${boss.weakness}</span>
          </div>
          <div class="boss-subtitle">${escapeHtml(boss.title)}</div>
          <div class="progress-track" style="margin:6px 0;">
            <div class="progress-fill boss-hp-fill" style="width:${bossPct}%;"></div>
          </div>
          <div class="boss-hp-meta">
            <span class="mono">HP ${boss.hp} / ${boss.maxHp}</span>
            <span class="mono" style="color:var(--gold-bright);">戰力 ATK ${combat.totalAtk} · 暴擊 ${combat.critChancePct}%</span>
          </div>
        </div>
      </div>
      <div class="boss-log-line">${icon("flame")}<span>${escapeHtml(boss.lastHitText)}</span></div>
    </section>

    <!-- 2. Pixel Companion Pet -->
    <section class="panel" style="box-shadow:var(--px-frame-gold);">
      <div class="panel-head">
        <h2 class="panel-title">${icon("heart")}像素戰寵夥伴 · ${escapeHtml(pet.name)}</h2>
        <span class="field-hint">LV.${pet.level} ${escapeHtml(getPetStageTitle(pet.level))}</span>
      </div>

      <div class="pet-row">
        <div class="pet-sprite-box">${PIXEL_ART.petShiba}</div>
        <div class="pet-info">
          <div class="pet-meta-line">
            <span>心情：<strong>${pet.mood}%</strong>（${petMoodText}）</span>
            <span class="mono" style="color:#86f7a8;">協戰 ATK +${combat.petAtk}</span>
          </div>
          <div class="progress-track" style="margin:6px 0;">
            <div class="progress-fill" style="width:${petPct}%;"></div>
          </div>
          <div class="pet-exp-line">成長經驗 ${pet.exp} / ${petNext} EXP（用金幣餵食互動升級）</div>
        </div>
      </div>

      <div class="btn-row" style="margin-top:10px;">
        ${petButtonsHtml}
      </div>
    </section>

    <!-- 3. Equipment Loadout & Forge Shop -->
    <section class="panel" style="box-shadow:var(--px-frame-cyan);">
      <div class="panel-head">
        <h2 class="panel-title">${icon("shield")}裝備表與鐵匠鍛造（持有 ${state.gold}G）</h2>
        <span class="field-hint">金幣加成 +${combat.goldBonusPct}%</span>
      </div>

      <div class="gear-slot-tabs">${slotTabsHtml}</div>

      <div class="forge-bar">
        <div class="forge-info">
          <strong>目前部位強化：+${curSlotForgeLv} / +5</strong>
          <span>每次鍛造永久提升此部位數值</span>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-action="forge-gear" data-slot="${activeGearSlot}" ${curSlotForgeLv >= 5 || (state.gold || 0) < forgeCost ? "disabled" : ""}>
          ${icon("sparkles")}<span>${curSlotForgeLv >= 5 ? "已滿級" : `鍛造強化 (${forgeCost}G)`}</span>
        </button>
      </div>

      <div class="gear-list">${gearListHtml}</div>
    </section>
  `;
}
