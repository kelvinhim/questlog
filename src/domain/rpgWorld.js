/**
 * QuestLog Pure High-Fantasy ARPG World Engine (Diablo / Path of Exile inspired):
 * 100% pure fantasy RPG lore — ZERO real-world work/football references!
 *
 * Systems:
 * - 6 Equipment Slots: Weapon / Off-Hand / Helm / Armor / Gloves / Relic
 * - Procedural ARPG Loot Generator: Normal / Magic / Rare / Legendary rarities + Random Prefixes/Suffixes/Affixes
 * - Inventory Stash (compare, equip, reforge affixes, salvage into Gold)
 * - Dungeon Floor Progression: 3 Trash Mob Waves (1/3 -> 2/3 -> 3/3) -> Floor Boss Encounter
 * - Hero HP & DEF with Monster Counter-Attack Attrition + Potion / Buff Shop
 * - Swappable Fantasy Familiar Roster (6 unique creatures with distinct passives & summoning)
 */

export const GEAR_SLOTS = [
  { key: "weapon", label: "武器", short: "主手", icon: "sword" },
  { key: "offhand", label: "副手", short: "副手", icon: "shield" },
  { key: "helm", label: "頭盔", short: "頭部", icon: "crown" },
  { key: "armor", label: "護甲", short: "胸甲", icon: "armor" },
  { key: "gloves", label: "護手", short: "手部", icon: "gauntlet" },
  { key: "relic", label: "飾品", short: "飾品", icon: "ring" },
];

export const RARITIES = {
  normal: { id: "normal", label: "普通", color: "#d5d2cb", mult: 1.0, affixes: 0, salvageBase: 14 },
  magic: { id: "magic", label: "魔法", color: "#58b8ff", mult: 1.28, affixes: 1, salvageBase: 28 },
  rare: { id: "rare", label: "稀有", color: "#f7ce56", mult: 1.6, affixes: 2, salvageBase: 55 },
  legendary: { id: "legendary", label: "傳奇", color: "#ff7e38", mult: 2.1, affixes: 3, salvageBase: 110 },
};

const BASE_ITEMS = {
  weapon: [
    { name: "鐵製長劍", atk: 6, def: 0, hp: 0, crit: 2 },
    { name: "雙刃戰斧", atk: 8, def: 0, hp: 0, crit: 3 },
    { name: "秘法橡木杖", atk: 7, def: 0, hp: 6, crit: 4 },
    { name: "暗影短刃", atk: 6, def: 0, hp: 0, crit: 7 },
    { name: "破甲戰錘", atk: 9, def: 1, hp: 4, crit: 1 },
  ],
  offhand: [
    { name: "鳶形木盾", atk: 1, def: 5, hp: 14, crit: 0 },
    { name: "精鋼塔盾", atk: 1, def: 7, hp: 20, crit: 0 },
    { name: "古秘魔典", atk: 5, def: 2, hp: 8, crit: 4 },
    { name: "獵魂箭袋", atk: 4, def: 1, hp: 5, crit: 6 },
    { name: "聖光紋章", atk: 3, def: 4, hp: 14, crit: 2 },
  ],
  helm: [
    { name: "旅人兜帽", atk: 1, def: 3, hp: 12, crit: 2 },
    { name: "鎖甲頭盔", atk: 0, def: 5, hp: 18, crit: 0 },
    { name: "秘銀戰冠", atk: 3, def: 4, hp: 16, crit: 3 },
    { name: "幽影面罩", atk: 3, def: 2, hp: 10, crit: 5 },
  ],
  armor: [
    { name: "鞣革輕甲", atk: 1, def: 5, hp: 22, crit: 1 },
    { name: "精鋼鎖子甲", atk: 0, def: 8, hp: 32, crit: 0 },
    { name: "星界法袍", atk: 4, def: 4, hp: 24, crit: 4 },
    { name: "龍鱗胸鎧", atk: 2, def: 10, hp: 40, crit: 1 },
  ],
  gloves: [
    { name: "粗革手套", atk: 2, def: 2, hp: 8, crit: 2 },
    { name: "鐵爪護手", atk: 4, def: 3, hp: 10, crit: 3 },
    { name: "符文指虎", atk: 5, def: 2, hp: 12, crit: 4 },
    { name: "疾風腕甲", atk: 3, def: 2, hp: 8, crit: 6 },
  ],
  relic: [
    { name: "紅寶石戒指", atk: 4, def: 1, hp: 10, crit: 3 },
    { name: "翡翠護符", atk: 1, def: 3, hp: 24, crit: 1 },
    { name: "虛空指環", atk: 5, def: 0, hp: 6, crit: 6 },
    { name: "星辰徽章", atk: 3, def: 3, hp: 16, crit: 4 },
  ],
};

const PREFIXES = [
  { name: "銳利", stat: "atk", val: 3 },
  { name: "烈焰", stat: "atk", val: 5 },
  { name: "堅壁", stat: "def", val: 3 },
  { name: "泰坦", stat: "hp", val: 18 },
  { name: "冰霜", stat: "def", val: 4 },
  { name: "星界", stat: "crit", val: 4 },
  { name: "雷鳴", stat: "atk", val: 4 },
  { name: "秘銀", stat: "hp", val: 24 },
];

const SUFFIXES = [
  { name: "鷹眼", label: "暴擊", stat: "crit", val: 4 },
  { name: "貪婪", label: "金幣%", stat: "goldPct", val: 10 },
  { name: "吸血", label: "吸血", stat: "lifesteal", val: 6 },
  { name: "巨力", label: "攻擊", stat: "atk", val: 4 },
  { name: "守護", label: "防禦", stat: "def", val: 4 },
  { name: "生機", label: "生命", stat: "hp", val: 20 },
];

const LEGENDARY_TITLES = [
  "晨曦破曉",
  "深淵裁決",
  "星穹誓約",
  "永霜王權",
  "龍血遺產",
  "虛空裂隙",
  "秘法真理",
  "緋紅聖痕",
];

export const FAMILIAR_CATALOG = [
  {
    id: "fenrir",
    name: "芬里爾",
    species: "霜牙銀狼",
    rarity: "magic",
    sprite: "petWolf",
    passive: "物理撕裂：大幅提升基礎攻擊力",
    atkBonus: 6,
    critBonus: 3,
    healOnHit: 0,
    goldPct: 0,
  },
  {
    id: "ignis",
    name: "伊格尼斯",
    species: "餘燼幼龍",
    rarity: "rare",
    sprite: "petDrake",
    passive: "龍息灼燒：高額攻擊與暴擊傷害",
    atkBonus: 9,
    critBonus: 6,
    healOnHit: 0,
    goldPct: 5,
  },
  {
    id: "elda",
    name: "艾爾達",
    species: "翡翠樹靈",
    rarity: "magic",
    sprite: "petSpirit",
    passive: "森林治癒：每次戰鬥自動回復英雄 10 HP",
    atkBonus: 4,
    critBonus: 1,
    healOnHit: 10,
    goldPct: 0,
  },
  {
    id: "luna",
    name: "露娜",
    species: "星光靈狐",
    rarity: "rare",
    sprite: "petFox",
    passive: "星辰直覺：暴擊率 +9% 且提高掉寶率",
    atkBonus: 6,
    critBonus: 9,
    healOnHit: 4,
    goldPct: 10,
  },
  {
    id: "nox",
    name: "諾克斯",
    species: "暗影渡鴉",
    rarity: "rare",
    sprite: "petRaven",
    passive: "秘寶獵手：戰利品金幣 +20%",
    atkBonus: 7,
    critBonus: 5,
    healOnHit: 0,
    goldPct: 20,
  },
  {
    id: "valkyr",
    name: "奧利安",
    species: "秘銀聖鷹",
    rarity: "legendary",
    sprite: "petGriffin",
    passive: "王者庇佑：全能攻防＋每次攻擊回復 8 HP",
    atkBonus: 12,
    critBonus: 8,
    healOnHit: 8,
    goldPct: 15,
  },
];

export const TRASH_MOBS = [
  { id: "goblin", name: "洞穴哥布林", title: "荒野斥候", baseHp: 58, baseAtk: 10, gold: 18, sprite: "mobGoblin", weakness: "STR" },
  { id: "slime", name: "腐化史萊姆", title: "沼澤魔物", baseHp: 64, baseAtk: 9, gold: 16, sprite: "mobSlime", weakness: "VIT" },
  { id: "skeleton", name: "骸骨劍士", title: "古墓守衛", baseHp: 72, baseAtk: 13, gold: 22, sprite: "mobSkeleton", weakness: "STR" },
  { id: "wisp", name: "秘法幽魂", title: "虛空徘徊者", baseHp: 66, baseAtk: 14, gold: 24, sprite: "mobWisp", weakness: "INT" },
  { id: "bat", name: "血翼魔蝠", title: "深穴群魔", baseHp: 62, baseAtk: 12, gold: 20, sprite: "mobBat", weakness: "CHA" },
  { id: "gargoyle", name: "赤銅石像鬼", title: "尖塔哨兵", baseHp: 82, baseAtk: 15, gold: 26, sprite: "mobGolem", weakness: "INT" },
];

export const FLOOR_BOSSES = [
  { id: "gruk", name: "哥布林督軍・格魯克", title: "地下城層主", baseHp: 170, baseAtk: 18, gold: 75, sprite: "bossKnight", weakness: "STR" },
  { id: "mordred", name: "白骨暴君・莫德雷德", title: "冥殿霸主", baseHp: 215, baseAtk: 21, gold: 95, sprite: "bossGolem", weakness: "VIT" },
  { id: "azrael", name: "深淵魔眼・阿茲拉爾", title: "虛空凝視者", baseHp: 255, baseAtk: 23, gold: 115, sprite: "bossEye", weakness: "INT" },
  { id: "bahamut", name: "熔岩古龍・巴哈姆特", title: "炎獄龍王", baseHp: 310, baseAtk: 26, gold: 145, sprite: "bossDragon", weakness: "CHA" },
];

export const SHOP_ITEMS = [
  {
    id: "potion_small",
    name: "紅寶石生命藥水",
    cost: 25,
    kind: "consumable",
    desc: "立即回復英雄 50% 最大生命值 (HP)。",
  },
  {
    id: "potion_elixir",
    name: "聖靈精煉秘藥",
    cost: 55,
    kind: "consumable",
    desc: "完全回滿 100% HP，並賦予下次攻擊「必定暴擊」。",
  },
  {
    id: "whetstone",
    name: "符文磨刀石",
    cost: 45,
    kind: "consumable",
    desc: "接下來 3 次攻擊傷害提升 +35%（可疊加回合）。",
  },
  {
    id: "chest_iron",
    name: "鐵匠神秘寶箱",
    cost: 70,
    kind: "loot",
    desc: "隨機開出 1 件帶隨機詞綴裝備（魔法／稀有／低機率傳奇）。",
  },
  {
    id: "chest_mythril",
    name: "秘銀高階寶箱",
    cost: 160,
    kind: "loot",
    desc: "保底開出「稀有」或以上裝備，大幅提高「傳奇」掉落率！",
  },
  {
    id: "summon_crystal",
    name: "靈魂召喚石",
    cost: 130,
    kind: "pet",
    desc: "召喚 1 隻奇幻戰寵加入隊伍（如已擁有則轉為大幅經驗強化）。",
  },
];

function randChoice(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Generates a Diablo/PoE-style procedural RPG equipment item with random base, rarity, and affixes.
 */
export function generateLootItem({ floor = 1, slot = null, minRarity = "normal" } = {}) {
  const chosenSlot = slot || randChoice(GEAR_SLOTS).key;
  const bases = BASE_ITEMS[chosenSlot] || BASE_ITEMS.weapon;
  const base = randChoice(bases);

  const roll = Math.random();
  let rarityId = "normal";
  if (minRarity === "rare") {
    rarityId = roll < 0.34 ? "legendary" : "rare";
  } else if (minRarity === "magic") {
    if (roll < 0.12) rarityId = "legendary";
    else if (roll < 0.45) rarityId = "rare";
    else rarityId = "magic";
  } else {
    if (roll < 0.06) rarityId = "legendary";
    else if (roll < 0.28) rarityId = "rare";
    else if (roll < 0.68) rarityId = "magic";
    else rarityId = "normal";
  }

  const rarity = RARITIES[rarityId];
  const itemLevel = Math.max(1, Number(floor) || 1);
  const scale = (1 + (itemLevel - 1) * 0.22) * rarity.mult;

  const stats = {
    atk: Math.round(base.atk * scale),
    def: Math.round(base.def * scale),
    hp: Math.round(base.hp * scale),
    crit: Math.round(base.crit * (0.85 + rarity.mult * 0.25)),
    goldPct: 0,
    lifesteal: 0,
  };

  const affixes = [];
  let itemName = base.name;

  if (rarity.affixes >= 1) {
    const pre = randChoice(PREFIXES);
    const val = Math.max(1, Math.round(pre.val * (1 + (itemLevel - 1) * 0.18)));
    stats[pre.stat] = (stats[pre.stat] || 0) + val;
    affixes.push(`${pre.name} (${pre.stat.toUpperCase()} +${val})`);
    itemName = `${pre.name}的${base.name}`;
  }
  if (rarity.affixes >= 2) {
    const suf = randChoice(SUFFIXES);
    const val = Math.max(1, Math.round(suf.val * (1 + (itemLevel - 1) * 0.15)));
    stats[suf.stat] = (stats[suf.stat] || 0) + val;
    affixes.push(`${suf.label} +${val}${suf.stat === "goldPct" || suf.stat === "crit" ? "%" : ""}`);
    itemName = `${itemName}・${suf.name}`;
  }
  if (rarity.affixes >= 3) {
    const extra = randChoice(SUFFIXES);
    const val = Math.max(2, Math.round(extra.val * 1.35));
    stats[extra.stat] = (stats[extra.stat] || 0) + val;
    affixes.push(`傳奇詞綴：${extra.label} +${val}${extra.stat === "goldPct" || extra.stat === "crit" ? "%" : ""}`);
    itemName = `【${randChoice(LEGENDARY_TITLES)}】${base.name}`;
  }

  return {
    uid: `eq-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    slot: chosenSlot,
    rarity: rarityId,
    ilvl: itemLevel,
    name: itemName,
    stats,
    affixes,
    salvageValue: Math.round(rarity.salvageBase * (1 + (itemLevel - 1) * 0.18)),
  };
}

function makeStarterItem(slot, name, stats) {
  return {
    uid: `starter-${slot}`,
    slot,
    rarity: "normal",
    ilvl: 1,
    name,
    stats: { atk: 0, def: 0, hp: 0, crit: 0, goldPct: 0, lifesteal: 0, ...stats },
    affixes: [],
    salvageValue: 8,
  };
}

export function spawnDungeonEncounter(floor = 1, wave = 1) {
  const isBoss = wave >= 4;
  const scale = 1 + (Math.max(1, floor) - 1) * 0.28;
  const tpl = isBoss
    ? FLOOR_BOSSES[(floor - 1) % FLOOR_BOSSES.length]
    : TRASH_MOBS[(floor * 3 + wave - 1) % TRASH_MOBS.length];

  const maxHp = Math.round(tpl.baseHp * scale);
  const atk = Math.round(tpl.baseAtk * (1 + (floor - 1) * 0.2));
  const rewardGold = Math.round(tpl.gold * (1 + (floor - 1) * 0.22));

  return {
    id: tpl.id,
    name: floor > 1 && isBoss ? `${tpl.name} (F${floor})` : tpl.name,
    title: isBoss ? `第 ${floor} 層首領 · BOSS` : `第 ${floor} 層遭遇戰 (${wave}/3)`,
    isBoss,
    sprite: tpl.sprite,
    weakness: tpl.weakness,
    hp: maxHp,
    maxHp,
    atk,
    rewardGold,
  };
}

export function createInitialRpgWorld() {
  const equipped = {
    weapon: makeStarterItem("weapon", "見習鐵劍", { atk: 7, crit: 2 }),
    offhand: makeStarterItem("offhand", "舊木圓盾", { def: 4, hp: 12 }),
    helm: makeStarterItem("helm", "旅人布帽", { def: 2, hp: 10 }),
    armor: makeStarterItem("armor", "冒險者皮甲", { def: 5, hp: 20 }),
    gloves: makeStarterItem("gloves", "粗革護手", { atk: 2, def: 2, hp: 8 }),
    relic: makeStarterItem("relic", "旅途銀戒", { atk: 2, crit: 2, hp: 8 }),
  };

  return {
    version: 2,
    floor: 1,
    wave: 1, // 1..3 = Trash Mobs, 4 = Floor Boss
    monstersSlain: 0,
    bossesSlain: 0,
    heroHp: 138,
    buffs: {
      guaranteedCrit: false,
      atkBoostCharges: 0,
    },
    equipped,
    inventory: [
      generateLootItem({ floor: 1, slot: "weapon", minRarity: "magic" }),
    ],
    familiars: [
      { id: "fenrir", level: 1, exp: 0 },
    ],
    activeFamiliarId: "fenrir",
    encounter: spawnDungeonEncounter(1, 1),
    combatLog: "踏入地下城第 1 層！完成真實任務或習慣即自動對怪物發動攻擊。",
  };
}

export function normalizeRpgWorld(raw) {
  const base = createInitialRpgWorld();
  if (!raw || typeof raw !== "object" || raw.version !== 2) {
    // Cleanly migrate older v1 world while keeping any boss slay history as bonus slain count
    if (raw?.boss?.slainCount) {
      base.bossesSlain = Number(raw.boss.slainCount) || 0;
    }
    return base;
  }

  const equipped = {};
  for (const s of GEAR_SLOTS) {
    const incoming = raw.equipped?.[s.key];
    equipped[s.key] = incoming && incoming.uid ? incoming : base.equipped[s.key];
  }

  const familiars = Array.isArray(raw.familiars) && raw.familiars.length
    ? raw.familiars
        .filter((f) => f && FAMILIAR_CATALOG.some((c) => c.id === f.id))
        .map((f) => ({
          id: f.id,
          level: Math.max(1, Math.min(20, Number(f.level) || 1)),
          exp: Math.max(0, Number(f.exp) || 0),
        }))
    : base.familiars;

  const activeFamiliarId = familiars.some((f) => f.id === raw.activeFamiliarId)
    ? raw.activeFamiliarId
    : familiars[0].id;

  const floor = Math.max(1, Number(raw.floor) || 1);
  const wave = Math.max(1, Math.min(4, Number(raw.wave) || 1));

  const world = {
    version: 2,
    floor,
    wave,
    monstersSlain: Math.max(0, Number(raw.monstersSlain) || 0),
    bossesSlain: Math.max(0, Number(raw.bossesSlain) || 0),
    heroHp: Math.max(1, Number(raw.heroHp) || 120),
    buffs: {
      guaranteedCrit: Boolean(raw.buffs?.guaranteedCrit),
      atkBoostCharges: Math.max(0, Number(raw.buffs?.atkBoostCharges) || 0),
    },
    equipped,
    inventory: Array.isArray(raw.inventory) ? raw.inventory.slice(0, 24) : [],
    familiars,
    activeFamiliarId,
    encounter:
      raw.encounter && raw.encounter.maxHp
        ? { ...raw.encounter, hp: Math.max(1, Math.min(raw.encounter.maxHp, Number(raw.encounter.hp) || raw.encounter.maxHp)) }
        : spawnDungeonEncounter(floor, wave),
    combatLog: String(raw.combatLog || base.combatLog),
  };

  const stats = computeHeroCombatStats(world);
  world.heroHp = Math.max(1, Math.min(stats.maxHp, world.heroHp));
  return world;
}

export function getFamiliarSpec(id) {
  return FAMILIAR_CATALOG.find((f) => f.id === id) || FAMILIAR_CATALOG[0];
}

export function getFamiliarNextExp(level) {
  return Math.max(1, Number(level) || 1) * 40;
}

export function computeHeroCombatStats(rpgWorld, heroLevel = 1) {
  const eq = rpgWorld?.equipped || {};
  let atk = 8 + Math.max(1, heroLevel) * 2;
  let def = 3 + Math.floor(Math.max(1, heroLevel) * 0.8);
  let maxHp = 80 + Math.max(1, heroLevel) * 10;
  let crit = 6;
  let goldPct = 0;
  let lifesteal = 0;

  for (const s of GEAR_SLOTS) {
    const item = eq[s.key];
    if (!item?.stats) continue;
    atk += Number(item.stats.atk) || 0;
    def += Number(item.stats.def) || 0;
    maxHp += Number(item.stats.hp) || 0;
    crit += Number(item.stats.crit) || 0;
    goldPct += Number(item.stats.goldPct) || 0;
    lifesteal += Number(item.stats.lifesteal) || 0;
  }

  const activeFamRow = (rpgWorld?.familiars || []).find((f) => f.id === rpgWorld?.activeFamiliarId);
  const famSpec = activeFamRow ? getFamiliarSpec(activeFamRow.id) : null;
  const famLv = activeFamRow?.level || 1;
  let healOnHit = 0;

  if (famSpec) {
    const famScale = 1 + (famLv - 1) * 0.25;
    atk += Math.round(famSpec.atkBonus * famScale);
    crit += Math.round(famSpec.critBonus * (1 + (famLv - 1) * 0.1));
    goldPct += Math.round(famSpec.goldPct * (1 + (famLv - 1) * 0.1));
    healOnHit = Math.round(famSpec.healOnHit * famScale);
  }

  return {
    atk,
    def,
    maxHp,
    critChancePct: Math.min(60, crit),
    goldBonusPct: goldPct,
    lifesteal,
    healOnHit,
    activeFamiliar: famSpec ? { ...famSpec, level: famLv, exp: activeFamRow.exp } : null,
  };
}

/**
 * Executes a Hero Attack + Monster Counter-Attack (with HP attrition, Loot Drops, and Floor Progression)
 * whenever the player completes a task or habit.
 */
export function applyDungeonCombat(rpgWorld, { xp = 20, stat = null, heroLevel = 1 } = {}) {
  if (!rpgWorld?.encounter) {
    return { damage: 0, takenDmg: 0, defeated: false, bonusGold: 0, droppedLoot: null };
  }

  const combat = computeHeroCombatStats(rpgWorld, heroLevel);
  const enc = rpgWorld.encounter;

  const isWeakness = Boolean(stat && stat === enc.weakness);
  const isCrit = rpgWorld.buffs?.guaranteedCrit || Math.random() * 100 < combat.critChancePct;
  if (rpgWorld.buffs?.guaranteedCrit) {
    rpgWorld.buffs.guaranteedCrit = false;
  }

  let dmg = Math.max(10, Math.round(xp * 0.65 + combat.atk * 0.9));
  if (rpgWorld.buffs?.atkBoostCharges > 0) {
    dmg = Math.round(dmg * 1.35);
    rpgWorld.buffs.atkBoostCharges -= 1;
  }
  if (isWeakness) dmg = Math.round(dmg * 1.3);
  if (isCrit) dmg = Math.round(dmg * 1.5);

  enc.hp = Math.max(0, enc.hp - dmg);

  // Passive healing from Lifesteal + Familiar
  const healed = combat.lifesteal + combat.healOnHit;
  if (healed > 0) {
    rpgWorld.heroHp = Math.min(combat.maxHp, rpgWorld.heroHp + healed);
  }

  // Active Familiar gains tiny battle EXP
  const activeFam = (rpgWorld.familiars || []).find((f) => f.id === rpgWorld.activeFamiliarId);
  if (activeFam) {
    activeFam.exp += 6;
    while (activeFam.exp >= getFamiliarNextExp(activeFam.level) && activeFam.level < 20) {
      activeFam.exp -= getFamiliarNextExp(activeFam.level);
      activeFam.level += 1;
    }
  }

  let defeated = false;
  let defeatedName = "";
  let wasBoss = enc.isBoss;
  let bonusGold = 0;
  let droppedLoot = null;
  let takenDmg = 0;
  let heroRetreated = false;

  if (enc.hp <= 0) {
    defeated = true;
    defeatedName = enc.name;
    bonusGold = enc.rewardGold;
    rpgWorld.monstersSlain = (rpgWorld.monstersSlain || 0) + 1;

    // Loot Drop chance: 100% on Boss (at least Magic/Rare), 55% on Trash Mobs!
    if (wasBoss) {
      rpgWorld.bossesSlain = (rpgWorld.bossesSlain || 0) + 1;
      droppedLoot = generateLootItem({ floor: rpgWorld.floor, minRarity: "magic" });
    } else if (Math.random() < 0.55) {
      droppedLoot = generateLootItem({ floor: rpgWorld.floor, minRarity: "normal" });
    }

    if (droppedLoot) {
      rpgWorld.inventory = [droppedLoot, ...(rpgWorld.inventory || [])].slice(0, 24);
    }

    // Advance Wave / Dungeon Floor
    if (wasBoss) {
      rpgWorld.floor += 1;
      rpgWorld.wave = 1;
    } else {
      rpgWorld.wave = Math.min(4, (rpgWorld.wave || 1) + 1);
    }
    rpgWorld.encounter = spawnDungeonEncounter(rpgWorld.floor, rpgWorld.wave);

    rpgWorld.combatLog = `擊倒「${defeatedName}」(+${bonusGold}G)${droppedLoot ? `，掉落【${RARITIES[droppedLoot.rarity].label}】${droppedLoot.name}！` : "！"} 遭遇「${rpgWorld.encounter.name}」`;
  } else {
    // Surviving monster counter-attacks! Hero DEF reduces damage
    takenDmg = Math.max(3, Math.round(enc.atk - combat.def * 0.65 + (Math.random() * 4 - 2)));
    rpgWorld.heroHp = Math.max(0, rpgWorld.heroHp - takenDmg);

    if (rpgWorld.heroHp <= 0) {
      heroRetreated = true;
      rpgWorld.heroHp = Math.round(combat.maxHp * 0.55);
      enc.hp = enc.maxHp;
      rpgWorld.combatLog = `英雄體力耗盡撤退回營地休整（恢復至 55% HP），建議喺商店購買藥水再戰「${enc.name}」！`;
    } else {
      const tags = [isWeakness ? "弱點!" : "", isCrit ? "暴擊!" : ""].filter(Boolean).join(" ");
      rpgWorld.combatLog = `對「${enc.name}」造成 -${dmg} HP${tags ? ` (${tags})` : ""} · 受到反擊 -${takenDmg} HP${healed ? ` (回復 +${healed})` : ""}`;
    }
  }

  return {
    damage: dmg,
    takenDmg,
    defeated,
    defeatedName,
    wasBoss,
    bonusGold,
    droppedLoot,
    heroRetreated,
    isWeakness,
    isCrit,
  };
}

/** Equips an item from inventory stash into its slot, swapping old equipped gear back to stash */
export function equipInventoryItem(state, itemUid) {
  const world = state.rpgWorld;
  const idx = (world.inventory || []).findIndex((i) => i.uid === itemUid);
  if (idx === -1) return { ok: false, message: "背包找不到該件裝備" };

  const nextItem = world.inventory[idx];
  const prevItem = world.equipped[nextItem.slot];

  world.inventory.splice(idx, 1);
  if (prevItem) {
    world.inventory.unshift(prevItem);
    world.inventory = world.inventory.slice(0, 24);
  }
  world.equipped[nextItem.slot] = nextItem;

  const newStats = computeHeroCombatStats(world, state.level);
  world.heroHp = Math.min(newStats.maxHp, world.heroHp);
  return { ok: true, message: `已裝備【${RARITIES[nextItem.rarity].label}】${nextItem.name}` };
}

/** Salvages an unequipped inventory item into Gold */
export function salvageInventoryItem(state, itemUid) {
  const world = state.rpgWorld;
  const idx = (world.inventory || []).findIndex((i) => i.uid === itemUid);
  if (idx === -1) return { ok: false, message: "找不到可分解裝備" };

  const item = world.inventory[idx];
  world.inventory.splice(idx, 1);
  const goldGain = Math.max(5, Number(item.salvageValue) || 12);
  state.gold = (state.gold || 0) + goldGain;
  return { ok: true, message: `分解「${item.name}」獲得 +${goldGain}G` };
}

/** Reforges (PoE Chaos Orb style) an equipped slot item to roll fresh random affixes */
export function reforgeEquippedSlot(state, slotKey) {
  const cost = 50;
  if ((state.gold || 0) < cost) {
    return { ok: false, message: `重鑄詞綴需要 ${cost}G（目前 ${state.gold || 0}G）` };
  }
  state.gold -= cost;
  const world = state.rpgWorld;
  const rolled = generateLootItem({ floor: world.floor, slot: slotKey, minRarity: "magic" });
  world.equipped[slotKey] = rolled;
  const newStats = computeHeroCombatStats(world, state.level);
  world.heroHp = Math.min(newStats.maxHp, world.heroHp);
  return {
    ok: true,
    message: `重鑄完成！獲得【${RARITIES[rolled.rarity].label}】${rolled.name} (-${cost}G)`,
  };
}

/** Switches active fantasy familiar */
export function setActiveFamiliar(state, familiarId) {
  const world = state.rpgWorld;
  const owned = (world.familiars || []).find((f) => f.id === familiarId);
  if (!owned) return { ok: false, message: "尚未召喚該戰寵" };
  world.activeFamiliarId = familiarId;
  const spec = getFamiliarSpec(familiarId);
  return { ok: true, message: `已切換出戰戰寵：${spec.name}（${spec.species}）` };
}

/** Buys consumables, mystery loot chests, or familiar summoning stones using in-app Gold */
export function buyShopItem(state, shopId) {
  const item = SHOP_ITEMS.find((s) => s.id === shopId);
  if (!item) return { ok: false, message: "找不到該商品" };
  if ((state.gold || 0) < item.cost) {
    return { ok: false, message: `金幣不足（需要 ${item.cost}G，目前 ${state.gold || 0}G）` };
  }

  const world = state.rpgWorld;
  const combat = computeHeroCombatStats(world, state.level);

  if (shopId === "potion_small") {
    if (world.heroHp >= combat.maxHp) {
      return { ok: false, message: "英雄生命值已滿，毋須飲藥水！" };
    }
    state.gold -= item.cost;
    const heal = Math.round(combat.maxHp * 0.5);
    world.heroHp = Math.min(combat.maxHp, world.heroHp + heal);
    return { ok: true, message: `飲用紅寶石藥水，回復 +${heal} HP (${world.heroHp}/${combat.maxHp})` };
  }

  if (shopId === "potion_elixir") {
    state.gold -= item.cost;
    world.heroHp = combat.maxHp;
    world.buffs.guaranteedCrit = true;
    return { ok: true, message: `飲用聖靈秘藥！HP 全滿且下次攻擊「必定暴擊」！` };
  }

  if (shopId === "whetstone") {
    state.gold -= item.cost;
    world.buffs.atkBoostCharges = (world.buffs.atkBoostCharges || 0) + 3;
    return { ok: true, message: `已塗上符文磨刀石！未來 ${world.buffs.atkBoostCharges} 次攻擊傷害 +35%` };
  }

  if (shopId === "chest_iron" || shopId === "chest_mythril") {
    state.gold -= item.cost;
    const minRarity = shopId === "chest_mythril" ? "rare" : "magic";
    const loot = generateLootItem({ floor: world.floor, minRarity });
    world.inventory = [loot, ...(world.inventory || [])].slice(0, 24);
    return {
      ok: true,
      loot,
      message: `開啟寶箱獲得【${RARITIES[loot.rarity].label}】${loot.name}！（已放入裝備背包）`,
    };
  }

  if (shopId === "summon_crystal") {
    state.gold -= item.cost;
    const ownedIds = new Set((world.familiars || []).map((f) => f.id));
    const unowned = FAMILIAR_CATALOG.filter((f) => !ownedIds.has(f.id));
    if (unowned.length > 0) {
      const picked = randChoice(unowned);
      world.familiars.push({ id: picked.id, level: 1, exp: 0 });
      world.activeFamiliarId = picked.id;
      return {
        ok: true,
        message: `召喚成功！新戰寵「${picked.name}（${picked.species}）」加入並出戰！`,
      };
    }
    // All 6 familiars owned -> grant large EXP surge to active familiar
    const active = world.familiars.find((f) => f.id === world.activeFamiliarId) || world.familiars[0];
    active.exp += 65;
    let leveled = false;
    while (active.exp >= getFamiliarNextExp(active.level) && active.level < 20) {
      active.exp -= getFamiliarNextExp(active.level);
      active.level += 1;
      leveled = true;
    }
    const spec = getFamiliarSpec(active.id);
    return {
      ok: true,
      message: leveled
        ? `靈魂共鳴！「${spec.name}」突破至 LV.${active.level}！`
        : `全戰寵已齊集，靈魂結晶轉化為「${spec.name}」+65 EXP！`,
    };
  }

  return { ok: false, message: "無法購買此項目" };
}
