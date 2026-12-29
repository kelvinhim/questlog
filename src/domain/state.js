/**
 * QuestLog Domain State, Migration (v1 -> v2), Daily HK Stamina Reset, and Stat Decay Calculation.
 */

import { daysSinceIsoHK, getHKDateStr } from "../utils/date.js";

export const DEFAULT_CATEGORY_RULES = [
  {
    id: "reading",
    name: "閱讀清單",
    icon: "book",
    keywords: ["書", "閱讀", "讀完", "伊利亞德", "小說", "文章", "read", "book", "kindle"],
  },
  {
    id: "media",
    name: "影劇與動漫",
    icon: "film",
    keywords: ["劇", "動漫", "動畫", "電影", "戲", "番", "netflix", "anime", "movie", "series", "podcast", "youtube"],
  },
  {
    id: "groceries",
    name: "超市採購",
    icon: "cart",
    keywords: ["超市", "買餸", "生果", "牛奶", "雞蛋", "雞胸", "米", "飲品", "零食", "grocery", "supermarket", "惠康", "百佳", "donki"],
  },
  {
    id: "home_supplies",
    name: "家居補貨",
    icon: "home",
    keywords: ["家居", "紙巾", "洗衣液", "牙膏", "洗頭水", "燈膽", "ikea", "補貨", "日用品", "收納", "電器"],
  },
  {
    id: "someday",
    name: "靈感與待定",
    icon: "bulb",
    keywords: ["研究", "試下", "遲啲", "想法", "工具", "旅行", "someday", "wishlist", "maybe", "backlog"],
  },
];

export const DEFAULT_STATE = {
  schemaVersion: 2,
  level: 1,
  xp: 0,
  gold: 120,
  stamina: 6,
  maxStamina: 6,
  lastStaminaResetDate: getHKDateStr(),
  stats: {
    STR: {
      value: 65,
      color: "#e05a5a",
      label: "STR 體能",
      icon: "dumbbell",
      cooldownDays: 3,
      lastDone: new Date().toISOString(),
    },
    INT: {
      value: 72,
      color: "#38bdf8",
      label: "INT 事業/認知",
      icon: "brain",
      cooldownDays: 2,
      lastDone: new Date().toISOString(),
    },
    VIT: {
      value: 58,
      color: "#34d399",
      label: "VIT 生活/內務",
      icon: "heart",
      cooldownDays: 4,
      lastDone: new Date().toISOString(),
    },
    CHA: {
      value: 55,
      color: "#f0b429",
      label: "CHA 連結/放鬆",
      icon: "users",
      cooldownDays: 6,
      lastDone: new Date().toISOString(),
    },
  },
  memory:
    "作息：平日 9 點幾起身、10 點幾返工、7 點收工、8 點幾返到屋企，晚間體力有限。\n重點目標：減脂健身（留意肩關節）、定期返父母屋企探狗散步、洗衫做家務唔拖延、閱讀《伊利亞德》。",
  logs: [],
  categoryRules: structuredClone(DEFAULT_CATEGORY_RULES),
  aiTaskCache: {},
};

export function createInitialState() {
  return structuredClone(DEFAULT_STATE);
}

/**
 * Safely merges persisted v1 or v2 data into a valid v2 state without losing user progress.
 */
export function normalizeState(raw) {
  const base = createInitialState();
  if (!raw || typeof raw !== "object") return base;

  const merged = {
    ...base,
    ...raw,
    schemaVersion: 2,
    maxStamina: Math.max(3, Math.min(12, Number(raw.maxStamina) || 6)),
    logs: Array.isArray(raw.logs) ? raw.logs.slice(0, 60) : [],
    categoryRules:
      Array.isArray(raw.categoryRules) && raw.categoryRules.length > 0
        ? raw.categoryRules
        : structuredClone(DEFAULT_CATEGORY_RULES),
    aiTaskCache:
      raw.aiTaskCache && typeof raw.aiTaskCache === "object" ? { ...raw.aiTaskCache } : {},
  };

  // Merge stats cleanly and update INT color from legacy purple to tactical cyan
  merged.stats = {};
  for (const key of Object.keys(base.stats)) {
    const incoming = raw.stats?.[key] || {};
    merged.stats[key] = {
      ...base.stats[key],
      ...incoming,
      color: base.stats[key].color,
      icon: base.stats[key].icon,
      value: Math.max(0, Math.min(100, Number(incoming.value ?? base.stats[key].value))),
    };
  }

  // Upgrade v1 stamina (previously fixed at 2) or reset daily on new HK calendar day
  const todayHK = getHKDateStr();
  if (!raw.schemaVersion || raw.schemaVersion < 2) {
    merged.stamina = merged.maxStamina;
    merged.lastStaminaResetDate = todayHK;
  } else if (merged.lastStaminaResetDate !== todayHK) {
    merged.stamina = merged.maxStamina;
    merged.lastStaminaResetDate = todayHK;
  } else {
    merged.stamina = Math.max(0, Math.min(merged.maxStamina, Number(raw.stamina ?? merged.maxStamina)));
  }

  return merged;
}

/**
 * Computes effective attribute score with non-destructive freshness decay.
 * Every day past cooldownDays applies -3 effective decay (capped at -24).
 */
export function computeStatStatus(stat) {
  const elapsed = daysSinceIsoHK(stat.lastDone);
  const remainDays = stat.cooldownDays - elapsed;
  const overdueDays = remainDays < 0 ? Math.abs(remainDays) : 0;
  const decayPenalty = Math.min(24, overdueDays * 3);
  const effectiveValue = Math.max(10, Math.round(stat.value - decayPenalty));
  return {
    baseValue: stat.value,
    effectiveValue,
    elapsed,
    remainDays,
    overdueDays,
    decayPenalty,
    isDecayed: overdueDays > 0,
  };
}

export function getNextLevelXp(level) {
  return Math.max(1, Number(level) || 1) * 200;
}

export function getOperatorRankTitle(level) {
  if (level >= 25) return "S-Rank 戰術總指揮";
  if (level >= 15) return "A-Rank 夜間突擊官";
  if (level >= 10) return "B-Rank 精銳探員";
  if (level >= 5) return "C-Rank 實戰特工";
  return "D-Rank 見習特工";
}

export function loadLocalState() {
  try {
    const raw = JSON.parse(localStorage.getItem("ql_state") || "null");
    return normalizeState(raw);
  } catch {
    return createInitialState();
  }
}

export function persistLocalState(state) {
  localStorage.setItem("ql_state", JSON.stringify(state));
}

export function loadLocalConfig() {
  try {
    return JSON.parse(localStorage.getItem("ql_config") || "{}") || {};
  } catch {
    return {};
  }
}

export function persistLocalConfig(config) {
  localStorage.setItem("ql_config", JSON.stringify(config));
}
