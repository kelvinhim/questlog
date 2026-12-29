/**
 * QuestLog Domain State (v3 · 8-Bit RPG Edition):
 * - Schema migration v1/v2 -> v3 without losing user XP/gold/logs
 * - Structured Evolving Memory Codex (`memoryProfile`) + prompt compiler
 * - Scheduled Gemini AI Overview configuration (`aiSchedule`) & briefing history (`aiBriefings`)
 * - HK daily stamina reset & non-destructive stat decay
 */

import { daysSinceIsoHK, getHKDateStr } from "../utils/date.js";

export const DEFAULT_CATEGORY_RULES = [
  {
    id: "media",
    name: "影劇與動漫",
    icon: "film",
    keywords: ["films", "film", "watch", "movie", "anime", "series", "netflix", "劇", "動漫", "動畫", "電影", "戲", "番", "youtube"],
  },
  {
    id: "reading",
    name: "閱讀清單",
    icon: "book",
    keywords: ["books", "book", "read", "reading", "kindle", "書", "閱讀", "讀完", "伊利亞德", "小說", "文章"],
  },
  {
    id: "shopping",
    name: "超市與採購",
    icon: "cart",
    keywords: ["shopping", "buying", "delivery", "grocery", "supermarket", "超市", "買餸", "買", "皮鞋", "docking", "雞胸", "生果", "牛奶", "惠康", "百佳", "donki"],
  },
  {
    id: "home_supplies",
    name: "家居與內務",
    icon: "home",
    keywords: ["home", "家居", "紙巾", "洗衣液", "牙膏", "補貨", "日用品", "收納", "電器", "家務", "regular tasks"],
  },
  {
    id: "writing_ideas",
    name: "寫作與靈感",
    icon: "bulb",
    keywords: ["writing", "inspiration", "why?", "寫作", "靈感", "想法", "研究", "試下", "遲啲", "工具", "someday", "wish list", "wishlist"],
  },
];

export const DEFAULT_MEMORY_PROFILE = {
  routines:
    "平日早出晚歸：約 09:00 起身、10:00 返工、19:00 收工、20:00 後返到屋企，晚間體力偏低；週末較有彈性。",
  habitsAndGoals:
    "1. 減脂與體能（每週 3–5 次 Gym／球類，特別留意肩關節保護）\n2. 定期返父母屋企探狗散步\n3. 生活內務（洗衫、煮飯帶飯、執屋）唔拖延\n4. 閱讀《伊利亞德》與新工具研究",
  preferences:
    "廣東話精簡直接、唔好囉嗦；平日晚間優先推薦 1–2 件高回報低阻力任務；Todoist 只處理個人項目，絕對唔郁 EMTMENA／MENA 共享工作專案。",
  recentFocus:
    "建立低阻力個人 RPG 節奏，清理積壓舊清單，令 AI 越用越了解日常習慣。",
  learnedInsights: [
    {
      id: "seed-1",
      date: getHKDateStr(),
      source: "初始設定",
      text: "平日放工返屋企已超過晚上 8 點，高耗能任務宜提早排喺收工順路（如 Gym）或週末。",
    },
  ],
};

export const DEFAULT_AI_SCHEDULE = {
  enabled: true,
  autoRun: false, // false = show 8-bit 1-tap alert banner; true = run automatically when opening app after scheduled HKT time
  preCommuteEnabled: true,
  preCommuteTime: "18:30",
  dailyDebriefEnabled: true,
  dailyDebriefTime: "21:30",
  weeklyEnabled: true,
  weeklyDay: 0, // 0 = Sunday
  weeklyTime: "20:30",
  lastRuns: {
    pre_commute: "",
    daily_debrief: "",
    weekly_review: "",
  },
};

export const DEFAULT_STATE = {
  schemaVersion: 3,
  level: 1,
  xp: 0,
  gold: 120,
  stamina: 6,
  maxStamina: 6,
  lastStaminaResetDate: getHKDateStr(),
  stats: {
    STR: {
      value: 65,
      color: "#ff6b6b",
      label: "STR 體能",
      icon: "dumbbell",
      cooldownDays: 3,
      lastDone: new Date().toISOString(),
    },
    INT: {
      value: 72,
      color: "#38d9ff",
      label: "INT 事業/認知",
      icon: "brain",
      cooldownDays: 2,
      lastDone: new Date().toISOString(),
    },
    VIT: {
      value: 58,
      color: "#38e296",
      label: "VIT 生活/內務",
      icon: "heart",
      cooldownDays: 4,
      lastDone: new Date().toISOString(),
    },
    CHA: {
      value: 55,
      color: "#ffd152",
      label: "CHA 連結/放鬆",
      icon: "users",
      cooldownDays: 6,
      lastDone: new Date().toISOString(),
    },
  },
  memory: "",
  memoryProfile: structuredClone(DEFAULT_MEMORY_PROFILE),
  aiSchedule: structuredClone(DEFAULT_AI_SCHEDULE),
  aiBriefings: [],
  logs: [],
  categoryRules: structuredClone(DEFAULT_CATEGORY_RULES),
  aiTaskCache: {},
};

export function createInitialState() {
  return structuredClone(DEFAULT_STATE);
}

/**
 * Compiles structured Memory Codex into a crisp prompt block for Gemini AI.
 */
export function compileMemoryContext(state) {
  const mp = state?.memoryProfile || DEFAULT_MEMORY_PROFILE;
  const insightsText = (mp.learnedInsights || [])
    .slice(0, 15)
    .map((ins) => `- [${ins.date || ""}] ${ins.text}`)
    .join("\n");

  const blocks = [
    `【作息與體力節奏】\n${mp.routines || "未填寫"}`,
    `【核心習慣與目標】\n${mp.habitsAndGoals || "未填寫"}`,
    `【個人偏好與界線】\n${mp.preferences || "未填寫"}`,
    `【近期焦點】\n${mp.recentFocus || "未填寫"}`,
  ];

  if (insightsText) {
    blocks.push(`【AI 過往學習到的規律與洞察】\n${insightsText}`);
  }
  if (state?.memory && state.memory.trim()) {
    blocks.push(`【補充備忘】\n${state.memory.trim()}`);
  }

  return blocks.join("\n\n");
}

/**
 * Safely migrates v1 / v2 persisted state to v3 while keeping all progress intact.
 */
export function normalizeState(raw) {
  const base = createInitialState();
  if (!raw || typeof raw !== "object") return base;

  const merged = {
    ...base,
    ...raw,
    schemaVersion: 3,
    maxStamina: Math.max(3, Math.min(12, Number(raw.maxStamina) || 6)),
    logs: Array.isArray(raw.logs) ? raw.logs.slice(0, 80) : [],
    aiBriefings: Array.isArray(raw.aiBriefings) ? raw.aiBriefings.slice(0, 15) : [],
    categoryRules:
      Array.isArray(raw.categoryRules) && raw.categoryRules.length > 0
        ? raw.categoryRules
        : structuredClone(DEFAULT_CATEGORY_RULES),
    aiTaskCache:
      raw.aiTaskCache && typeof raw.aiTaskCache === "object" ? { ...raw.aiTaskCache } : {},
  };

  // Merge structured memoryProfile cleanly
  const incomingMp = raw.memoryProfile || {};
  merged.memoryProfile = {
    ...structuredClone(DEFAULT_MEMORY_PROFILE),
    ...incomingMp,
    learnedInsights: Array.isArray(incomingMp.learnedInsights)
      ? incomingMp.learnedInsights.slice(0, 25)
      : structuredClone(DEFAULT_MEMORY_PROFILE.learnedInsights),
  };

  // Merge aiSchedule cleanly
  const incomingSched = raw.aiSchedule || {};
  merged.aiSchedule = {
    ...structuredClone(DEFAULT_AI_SCHEDULE),
    ...incomingSched,
    lastRuns: {
      ...DEFAULT_AI_SCHEDULE.lastRuns,
      ...(incomingSched.lastRuns || {}),
    },
  };

  // Merge 4 stats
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

  // Daily HK stamina reset
  const todayHK = getHKDateStr();
  if (!raw.schemaVersion || raw.schemaVersion < 2) {
    merged.stamina = merged.maxStamina;
    merged.lastStaminaResetDate = todayHK;
  } else if (merged.lastStaminaResetDate !== todayHK) {
    merged.stamina = merged.maxStamina;
    merged.lastStaminaResetDate = todayHK;
  } else {
    merged.stamina = Math.max(
      0,
      Math.min(merged.maxStamina, Number(raw.stamina ?? merged.maxStamina))
    );
  }

  return merged;
}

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
  if (level >= 25) return "S-RANK 像素總指揮";
  if (level >= 15) return "A-RANK 夜間突擊官";
  if (level >= 10) return "B-RANK 精銳冒險者";
  if (level >= 5) return "C-RANK 實戰探員";
  return "D-RANK 見習冒險者";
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
    const cfg = JSON.parse(localStorage.getItem("ql_config") || "{}") || {};
    if (cfg.excludeSharedProjects === undefined) cfg.excludeSharedProjects = true;
    if (cfg.excludedProjects === undefined) cfg.excludedProjects = "EMTMENA, MENA, Team Setup Guide";
    return cfg;
  } catch {
    return {
      excludeSharedProjects: true,
      excludedProjects: "EMTMENA, MENA, Team Setup Guide",
    };
  }
}

export function persistLocalConfig(config) {
  localStorage.setItem("ql_config", JSON.stringify(config));
}
