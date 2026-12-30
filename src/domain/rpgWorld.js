/**
 * QuestLog In-App RPG World Engine:
 * Pure in-app Gold economy — spend earned Gold inside QuestLog on:
 * 1. Equipment Loadout & Forge Upgrades (Weapon / Armor / Relic — 4 tiers + up to +5 forge level)
 * 2. Pixel Companion Pet (Shiba Inu buddy "阿柴" — feed snacks / play to evolve & boost bond)
 * 3. Pixel Boss Raid (Every completed task / habit launches a Hero Attack scaling with ATK, Gear, Pet & Weakness!)
 */

import { getHKDateStr } from "../utils/date.js";

export const GEAR_CATALOG = {
  weapon: [
    { id: "w_wood", name: "見習木劍", tier: 1, cost: 0, atk: 4, desc: "新手冒險者嘅第一把劍。" },
    { id: "w_steel", name: "玄鐵長劍", tier: 2, cost: 80, atk: 10, desc: "鍛造精良，斬開拖延雜訊。" },
    { id: "w_reddevil", name: "紅魔烈焰刃", tier: 3, cost: 180, atk: 18, desc: "奧脫福戰魂加持，暴擊感滿分。" },
    { id: "w_pixelblade", name: "星辰像素聖劍", tier: 4, cost: 340, atk: 28, desc: "傳說級 8-Bit 武器，斬斷一切積壓。" },
  ],
  armor: [
    { id: "a_tunic", name: "冒險者布衣", tier: 1, cost: 0, atk: 2, critBonus: 0, desc: "輕便透氣，適合每日通勤。" },
    { id: "a_leather", name: "遊俠硬皮甲", tier: 2, cost: 75, atk: 6, critBonus: 4, desc: "抗壓耐磨，放工依然企得穩。" },
    { id: "a_emerald", name: "翡翠草地戰甲", tier: 3, cost: 170, atk: 12, critBonus: 8, desc: "HD-2D 草原精靈守護，暴擊率 +8%。" },
    { id: "a_dragon", name: "龍紋玄鐵重鎧", tier: 4, cost: 320, atk: 20, critBonus: 14, desc: "頂級裝備，暴擊率 +14%。" },
  ],
  relic: [
    { id: "r_watch", name: "舊銅懷錶", tier: 1, cost: 0, atk: 1, goldBonusPct: 0, desc: "紀錄香港時間節奏。" },
    { id: "r_wrist", name: "護肩鐵血護腕", tier: 2, cost: 70, atk: 5, goldBonusPct: 10, desc: "Gym 護肩必備，任務金幣 +10%。" },
    { id: "r_scarf", name: "曼徹斯特紅圍巾", tier: 3, cost: 165, atk: 11, goldBonusPct: 20, desc: "紅魔信仰飾品，任務金幣 +20%。" },
    { id: "r_compass", name: "維港星辰羅盤", tier: 4, cost: 300, atk: 17, goldBonusPct: 30, desc: "探索者聖物，任務金幣 +30%。" },
  ],
};

export const BOSS_ROSTER = [
  { id: "slime_delay", name: "拖延泥怪", title: "LV.1 雜念沼澤", maxHp: 180, weakness: "VIT", rewardGold: 65, sprite: "bossSlime" },
  { id: "shadow_overtime", name: "加班暗影騎士", title: "LV.2 疲勞城門", maxHp: 260, weakness: "STR", rewardGold: 90, sprite: "bossKnight" },
  { id: "doom_scroll", name: "無盡滑手機巨眼", title: "LV.3 專注裂縫", maxHp: 340, weakness: "INT", rewardGold: 115, sprite: "bossEye" },
  { id: "burnout_drake", name: "低電量赤龍", title: "LV.4 週五深淵", maxHp: 440, weakness: "CHA", rewardGold: 145, sprite: "bossDragon" },
  { id: "backlog_golem", name: "陳年清單石魔像", title: "LV.5 積壓古堡", maxHp: 560, weakness: "VIT", rewardGold: 180, sprite: "bossGolem" },
];

export const PET_CARE_ACTIONS = [
  { id: "snack", label: "餵雞胸肉乾", cost: 25, exp: 18, mood: 22, desc: "提升飽足與戰寵經驗" },
  { id: "play", label: "拋波散步玩耍", cost: 40, exp: 32, mood: 30, desc: "大幅提升親密度與心情" },
];

export function createInitialRpgWorld() {
  const firstBoss = BOSS_ROSTER[0];
  return {
    ownedGear: ["w_wood", "a_tunic", "r_watch"],
    equipped: {
      weapon: "w_wood",
      armor: "a_tunic",
      relic: "r_watch",
    },
    forgeLevels: {
      weapon: 0,
      armor: 0,
      relic: 0,
    },
    pet: {
      name: "阿柴",
      level: 1,
      exp: 0,
      mood: 80,
      lastCareDate: getHKDateStr(),
    },
    boss: {
      rosterIndex: 0,
      cycle: 1,
      hp: firstBoss.maxHp,
      maxHp: firstBoss.maxHp,
      slainCount: 0,
      lastHitText: "完成任何任務或習慣，即自動向魔物發動攻擊！",
    },
  };
}

export function normalizeRpgWorld(raw) {
  const base = createInitialRpgWorld();
  if (!raw || typeof raw !== "object") return base;

  const owned = new Set(Array.isArray(raw.ownedGear) ? raw.ownedGear : base.ownedGear);
  owned.add("w_wood");
  owned.add("a_tunic");
  owned.add("r_watch");

  const equipped = {
    weapon: owned.has(raw.equipped?.weapon) ? raw.equipped.weapon : "w_wood",
    armor: owned.has(raw.equipped?.armor) ? raw.equipped.armor : "a_tunic",
    relic: owned.has(raw.equipped?.relic) ? raw.equipped.relic : "r_watch",
  };

  const forgeLevels = {
    weapon: Math.max(0, Math.min(5, Number(raw.forgeLevels?.weapon) || 0)),
    armor: Math.max(0, Math.min(5, Number(raw.forgeLevels?.armor) || 0)),
    relic: Math.max(0, Math.min(5, Number(raw.forgeLevels?.relic) || 0)),
  };

  const todayHK = getHKDateStr();
  const petIn = raw.pet || {};
  const petLevel = Math.max(1, Math.min(20, Number(petIn.level) || 1));
  const petMood = Math.max(15, Math.min(100, Number(petIn.mood ?? 80)));

  const bossIn = raw.boss || {};
  const rosterIndex = Math.max(0, Number(bossIn.rosterIndex) || 0) % BOSS_ROSTER.length;
  const cycle = Math.max(1, Number(bossIn.cycle) || 1);
  const template = BOSS_ROSTER[rosterIndex];
  const computedMaxHp = Math.round(template.maxHp * (1 + (cycle - 1) * 0.35));

  return {
    ownedGear: Array.from(owned),
    equipped,
    forgeLevels,
    pet: {
      name: String(petIn.name || "阿柴").slice(0, 12),
      level: petLevel,
      exp: Math.max(0, Number(petIn.exp) || 0),
      mood: petMood,
      lastCareDate: String(petIn.lastCareDate || todayHK),
    },
    boss: {
      rosterIndex,
      cycle,
      maxHp: computedMaxHp,
      hp: Math.max(1, Math.min(computedMaxHp, Number(bossIn.hp ?? computedMaxHp))),
      slainCount: Math.max(0, Number(bossIn.slainCount) || 0),
      lastHitText: String(bossIn.lastHitText || base.boss.lastHitText),
    },
  };
}

export function getGearById(slot, id) {
  const list = GEAR_CATALOG[slot] || [];
  return list.find((g) => g.id === id) || list[0];
}

export function getForgeUpgradeCost(currentForgeLevel) {
  return 45 * (Math.max(0, Number(currentForgeLevel) || 0) + 1);
}

export function getPetNextExp(level) {
  return Math.max(1, Number(level) || 1) * 40;
}

export function getPetStageTitle(level) {
  if (level >= 8) return "傳說神犬";
  if (level >= 5) return "紅魔戰犬";
  if (level >= 3) return "冒險夥伴柴";
  return "見習幼柴";
}

export function getCurrentBossSpec(rpgWorld) {
  const idx = (rpgWorld?.boss?.rosterIndex || 0) % BOSS_ROSTER.length;
  const cycle = Math.max(1, rpgWorld?.boss?.cycle || 1);
  const tpl = BOSS_ROSTER[idx];
  return {
    ...tpl,
    displayName: cycle > 1 ? `${tpl.name} · 強化 Mk.${cycle}` : tpl.name,
    maxHp: rpgWorld?.boss?.maxHp || tpl.maxHp,
    hp: rpgWorld?.boss?.hp ?? tpl.maxHp,
    rewardGold: Math.round(tpl.rewardGold * (1 + (cycle - 1) * 0.25)),
    slainCount: rpgWorld?.boss?.slainCount || 0,
    lastHitText: rpgWorld?.boss?.lastHitText || "",
  };
}

export function computeHeroCombatStats(rpgWorld) {
  const w = getGearById("weapon", rpgWorld?.equipped?.weapon);
  const a = getGearById("armor", rpgWorld?.equipped?.armor);
  const r = getGearById("relic", rpgWorld?.equipped?.relic);
  const fw = rpgWorld?.forgeLevels?.weapon || 0;
  const fa = rpgWorld?.forgeLevels?.armor || 0;
  const fr = rpgWorld?.forgeLevels?.relic || 0;
  const petLv = rpgWorld?.pet?.level || 1;
  const petMoodMult = (rpgWorld?.pet?.mood || 80) >= 60 ? 1 : 0.6;
  const petAtk = Math.round((2 + petLv * 2) * petMoodMult);

  const gearAtk = (w.atk + fw * 3) + (a.atk + fa * 2) + (r.atk + fr * 2);
  const totalAtk = 10 + gearAtk + petAtk;
  const critChancePct = Math.min(45, 8 + (a.critBonus || 0) + fw * 2);
  const goldBonusPct = (r.goldBonusPct || 0) + fr * 3;

  return {
    weapon: w,
    armor: a,
    relic: r,
    forgeLevels: { weapon: fw, armor: fa, relic: fr },
    petAtk,
    totalAtk,
    critChancePct,
    goldBonusPct,
  };
}

/**
 * Applies combat damage to the current Pixel Boss whenever the player completes a task or habit.
 * Mutates `rpgWorld.boss` in place and returns combat feedback + defeat gold bounty if slain.
 */
export function applyBossAttack(rpgWorld, { xp = 20, stat = null, label = "任務" } = {}) {
  if (!rpgWorld?.boss) return { damage: 0, defeated: false, bonusGold: 0, isWeakness: false, isCrit: false };

  const combat = computeHeroCombatStats(rpgWorld);
  const spec = getCurrentBossSpec(rpgWorld);

  const isWeakness = Boolean(stat && stat === spec.weakness);
  const isCrit = Math.random() * 100 < combat.critChancePct;

  let rawDmg = Math.max(8, Math.round(xp * 0.75 + combat.totalAtk * 0.65));
  if (isWeakness) rawDmg = Math.round(rawDmg * 1.35);
  if (isCrit) rawDmg = Math.round(rawDmg * 1.45);

  rpgWorld.boss.hp = Math.max(0, rpgWorld.boss.hp - rawDmg);
  if (rpgWorld.pet) {
    rpgWorld.pet.mood = Math.min(100, (rpgWorld.pet.mood || 70) + 3);
  }

  let defeated = false;
  let bonusGold = 0;
  let defeatedName = "";

  if (rpgWorld.boss.hp <= 0) {
    defeated = true;
    bonusGold = spec.rewardGold;
    defeatedName = spec.displayName;
    rpgWorld.boss.slainCount = (rpgWorld.boss.slainCount || 0) + 1;

    const nextIdx = (rpgWorld.boss.rosterIndex + 1) % BOSS_ROSTER.length;
    const nextCycle = nextIdx === 0 ? (rpgWorld.boss.cycle || 1) + 1 : (rpgWorld.boss.cycle || 1);
    const nextTpl = BOSS_ROSTER[nextIdx];
    const nextMaxHp = Math.round(nextTpl.maxHp * (1 + (nextCycle - 1) * 0.35));

    rpgWorld.boss.rosterIndex = nextIdx;
    rpgWorld.boss.cycle = nextCycle;
    rpgWorld.boss.maxHp = nextMaxHp;
    rpgWorld.boss.hp = nextMaxHp;
    rpgWorld.boss.lastHitText = `討伐「${defeatedName}」成功（+${bonusGold}G）！新魔物「${nextTpl.name}」現身！`;
  } else {
    const tags = [isWeakness ? "弱點!" : "", isCrit ? "暴擊!" : ""].filter(Boolean).join(" ");
    rpgWorld.boss.lastHitText = `「${String(label).slice(0, 14)}」造成 -${rawDmg} HP${tags ? ` (${tags})` : ""}`;
  }

  return {
    damage: rawDmg,
    defeated,
    defeatedName,
    bonusGold,
    isWeakness,
    isCrit,
  };
}

/**
 * Buys or equips a piece of gear using in-app Gold.
 */
export function purchaseOrEquipGear(state, slot, gearId) {
  const gear = getGearById(slot, gearId);
  if (!gear) return { ok: false, message: "找不到該件裝備" };

  const world = state.rpgWorld;
  const isOwned = world.ownedGear.includes(gear.id);

  if (isOwned) {
    world.equipped[slot] = gear.id;
    return { ok: true, action: "equip", message: `已裝備「${gear.name}」` };
  }

  if ((state.gold || 0) < gear.cost) {
    return { ok: false, message: `金幣不足（需要 ${gear.cost}G，目前 ${state.gold || 0}G）` };
  }

  state.gold -= gear.cost;
  world.ownedGear.push(gear.id);
  world.equipped[slot] = gear.id;
  return { ok: true, action: "buy", message: `購入並裝備「${gear.name}」(-${gear.cost}G)！` };
}

/**
 * Forges / upgrades an equipment slot (+1 up to +5) using in-app Gold.
 */
export function forgeSlotGear(state, slot) {
  const world = state.rpgWorld;
  const curLv = world.forgeLevels[slot] || 0;
  if (curLv >= 5) {
    return { ok: false, message: "此部位已強化至最高 +5 滿級！" };
  }
  const cost = getForgeUpgradeCost(curLv);
  if ((state.gold || 0) < cost) {
    return { ok: false, message: `鍛造需要 ${cost}G（目前 ${state.gold || 0}G）` };
  }

  state.gold -= cost;
  world.forgeLevels[slot] = curLv + 1;
  return { ok: true, message: `鍛造成功！部位強化至 +${curLv + 1} (-${cost}G)` };
}

/**
 * Spends in-app Gold to feed or play with the Pixel Companion Pet.
 */
export function careForPet(state, actionId) {
  const act = PET_CARE_ACTIONS.find((a) => a.id === actionId);
  if (!act) return { ok: false, message: "未知互動" };
  if ((state.gold || 0) < act.cost) {
    return { ok: false, message: `金幣不足（需要 ${act.cost}G，目前 ${state.gold || 0}G）` };
  }

  state.gold -= act.cost;
  const pet = state.rpgWorld.pet;
  pet.mood = Math.min(100, (pet.mood || 70) + act.mood);
  pet.exp = (pet.exp || 0) + act.exp;
  pet.lastCareDate = getHKDateStr();

  let leveledUp = false;
  while (pet.exp >= getPetNextExp(pet.level) && pet.level < 20) {
    pet.exp -= getPetNextExp(pet.level);
    pet.level += 1;
    leveledUp = true;
  }

  return {
    ok: true,
    leveledUp,
    message: leveledUp
      ? `${pet.name} 升上 LV.${pet.level}（${getPetStageTitle(pet.level)}）！戰力提升！`
      : `已同 ${pet.name} ${act.label}（-${act.cost}G · 心情 ${pet.mood}%）`,
  };
}
