/**
 * QuestLog Domain State (v4 · 8-Bit RPG Edition):
 * - Schema migration v1/v2/v3 -> v4 safely preserving all user XP, gold, memory, and logs
 * - Dynamic Emergent Sub-Attributes (`substats`)
 * - In-app Guild Bounty Board state (`bountyState`: daily dismissed IDs + AI-generated fresh bounties)
 * - Natural-day Day One draft cache (`dayOneDrafts`)
 * - Structured Evolving Memory Codex (`memoryProfile`) & HKT AI Scheduler (`aiSchedule`)
 */

import { createDefaultSavedPlaces, normalizeSavedPlaces } from "../services/fieldExplorer.js";
import { daysSinceIsoHK, getHKDateStr } from "../utils/date.js";
import { DEFAULT_BODY_PROFILE, normalizeBodyProfile, normalizeHealthHistory } from "./healthEngine.js";
import { createInitialRpgWorld, normalizeRpgWorld } from "./rpgWorld.js";
import { createInitialSubstats, normalizeSubstats } from "./substats.js";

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
    "平日早出晚歸：約 09:00 起身、10:00 返工、19:00 收工、20:00 後返到屋企，晚間體力偏低；週末及香港公眾假期較有彈性。",
  habitsAndGoals:
    "1. 減脂與體能（每週 3–5 次 Gym／球類，特別留意肩關節保護）\n2. 定期返父母屋企探狗散步\n3. 生活內務（洗衫、煮飯帶飯、執屋）唔拖延\n4. 閱讀《伊利亞德》與新工具研究\n5. 曼聯 (Manchester United) 球迷，留意英超／歐聯／盃賽賽程",
  preferences:
    "廣東話精簡直接、唔好囉嗦；平日晚間優先推薦 1–2 件高回報低阻力任務；安排行程需配合香港公眾假期同週末節奏；有曼聯比賽日可預留放鬆睇波時間；Todoist 只處理個人項目，絕對唔郁 EMTMENA／MENA 共享工作專案。",
  recentFocus:
    "建立低阻力個人 RPG 節奏，清理積壓舊清單，令 AI 越用越了解日常習慣。",
  learnedInsights: [
    {
      id: "seed-1",
      date: getHKDateStr(),
      source: "初始設定",
      text: "平日放工返屋企已超過晚上 8 點，高耗能任務宜提早排喺收工順路（如 Gym）或週末／公眾假期。",
    },
    {
      id: "seed-mufc",
      date: getHKDateStr(),
      source: "個人興趣",
      text: "曼聯（Manchester United）球迷：會留意曼聯英超及盃賽香港開波時間，比賽日適合安排輕鬆睇波。",
    },
  ],
};

export const DEFAULT_AI_SCHEDULE = {
  enabled: true,
  autoRun: false,
  preCommuteEnabled: true,
  preCommuteTime: "18:30",
  dailyDebriefEnabled: true,
  dailyDebriefTime: "21:30",
  weeklyEnabled: true,
  weeklyDay: 0,
  weeklyTime: "20:30",
  lastRuns: {
    pre_commute: "",
    daily_debrief: "",
    weekly_review: "",
  },
};

export const DEFAULT_BOUNTY_STATE = {
  date: getHKDateStr(),
  dismissedIds: [],
  aiBounties: [],
  fieldBounties: [],
  fieldZone: null,
  rerollCount: 0,
};

export const DEFAULT_STATE = {
  schemaVersion: 9,
  level: 1,
  xp: 0,
  gold: 120,
  stamina: 6,
  maxStamina: 6,
  lastStaminaResetDate: getHKDateStr(),
  dailyMicroXp: 0,
  lastMicroXpDate: getHKDateStr(),
  exploredZones: [],
  lastFieldZone: null,
  savedPlaces: createDefaultSavedPlaces(),
  bridgeCache: null,
  importedEmailIds: [],
  processedTriggerIds: [],
  bodyProfile: structuredClone(DEFAULT_BODY_PROFILE),
  healthHistory: {},
  healthXpAwarded: {},
  dismissedSleepPromptDate: "",
  rpgWorld: createInitialRpgWorld(),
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
  substats: createInitialSubstats(),
  memory: "",
  memoryProfile: structuredClone(DEFAULT_MEMORY_PROFILE),
  aiSchedule: structuredClone(DEFAULT_AI_SCHEDULE),
  aiBriefings: [],
  bountyState: structuredClone(DEFAULT_BOUNTY_STATE),
  dayOneDrafts: {},
  logs: [],
  categoryRules: structuredClone(DEFAULT_CATEGORY_RULES),
  aiTaskCache: {},
};

export function createInitialState() {
  return structuredClone(DEFAULT_STATE);
}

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

export function normalizeState(raw) {
  const base = createInitialState();
  if (!raw || typeof raw !== "object") return base;

  const todayHK = getHKDateStr();
  const isSameMicroDay = raw.lastMicroXpDate === todayHK;
  const normalizedZones = Array.isArray(raw.exploredZones)
    ? raw.exploredZones
        .filter((z) => z && typeof z === "object" && z.id)
        .map((z) => ({
          id: String(z.id),
          name: String(z.name || z.id),
          district: String(z.district || ""),
          firstVisited: String(z.firstVisited || todayHK),
          isOverseas: Boolean(z.isOverseas),
        }))
        .slice(0, 60)
    : [];

  const rawHealthAwarded = raw.healthXpAwarded && typeof raw.healthXpAwarded === "object" ? raw.healthXpAwarded : {};
  const trimmedHealthAwarded = {};
  for (const dKey of Object.keys(rawHealthAwarded)
    .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k))
    .sort((a, b) => (a < b ? 1 : -1))
    .slice(0, 14)) {
    if (Array.isArray(rawHealthAwarded[dKey])) {
      trimmedHealthAwarded[dKey] = rawHealthAwarded[dKey].map((x) => String(x)).slice(0, 20);
    }
  }

  const merged = {
    ...base,
    ...raw,
    schemaVersion: 9,
    maxStamina: Math.max(3, Math.min(12, Number(raw.maxStamina) || 6)),
    dailyMicroXp: isSameMicroDay ? Math.max(0, Math.round(Number(raw.dailyMicroXp) || 0)) : 0,
    lastMicroXpDate: todayHK,
    exploredZones: normalizedZones,
    savedPlaces: normalizeSavedPlaces(raw.savedPlaces),
    bridgeCache:
      raw.bridgeCache && typeof raw.bridgeCache === "object"
        ? {
            updatedAt: String(raw.bridgeCache.updatedAt || ""),
            icloudUpdatedAt: raw.bridgeCache.icloudUpdatedAt || null,
            workUpdatedAt: raw.bridgeCache.workUpdatedAt || null,
            healthUpdatedAt: raw.bridgeCache.healthUpdatedAt || null,
            events: Array.isArray(raw.bridgeCache.events) ? raw.bridgeCache.events.slice(0, 80) : [],
            starredEmails: Array.isArray(raw.bridgeCache.starredEmails)
              ? raw.bridgeCache.starredEmails.slice(0, 25)
              : [],
            healthLedger: Array.isArray(raw.bridgeCache.healthLedger)
              ? raw.bridgeCache.healthLedger.slice(0, 30)
              : [],
          }
        : null,
    importedEmailIds: Array.isArray(raw.importedEmailIds)
      ? raw.importedEmailIds.map((id) => String(id)).slice(-120)
      : [],
    processedTriggerIds: Array.isArray(raw.processedTriggerIds)
      ? raw.processedTriggerIds.map((id) => String(id)).slice(-100)
      : [],
    bodyProfile: normalizeBodyProfile(raw.bodyProfile),
    healthHistory: normalizeHealthHistory(raw.healthHistory),
    healthXpAwarded: trimmedHealthAwarded,
    dismissedSleepPromptDate: String(raw.dismissedSleepPromptDate || ""),
    rpgWorld: normalizeRpgWorld(raw.rpgWorld),
    lastFieldZone:
      raw.lastFieldZone && typeof raw.lastFieldZone === "object" && raw.lastFieldZone.id
        ? {
            id: String(raw.lastFieldZone.id),
            name: String(raw.lastFieldZone.name || ""),
            district: String(raw.lastFieldZone.district || ""),
            date: String(raw.lastFieldZone.date || todayHK),
            viaGps: Boolean(raw.lastFieldZone.viaGps),
          }
        : null,
    logs: Array.isArray(raw.logs) ? raw.logs.slice(0, 100) : [],
    aiBriefings: Array.isArray(raw.aiBriefings) ? raw.aiBriefings.slice(0, 15) : [],
    dayOneDrafts:
      raw.dayOneDrafts && typeof raw.dayOneDrafts === "object" ? { ...raw.dayOneDrafts } : {},
    categoryRules:
      Array.isArray(raw.categoryRules) && raw.categoryRules.length > 0
        ? raw.categoryRules
        : structuredClone(DEFAULT_CATEGORY_RULES),
    aiTaskCache:
      raw.aiTaskCache && typeof raw.aiTaskCache === "object" ? { ...raw.aiTaskCache } : {},
    substats: normalizeSubstats(raw.substats),
  };

  // Reset daily bounty state on a new HK calendar day
  const incomingBounty = raw.bountyState;
  if (incomingBounty && incomingBounty.date === todayHK) {
    merged.bountyState = {
      date: todayHK,
      dismissedIds: Array.isArray(incomingBounty.dismissedIds) ? incomingBounty.dismissedIds : [],
      aiBounties: Array.isArray(incomingBounty.aiBounties) ? incomingBounty.aiBounties : [],
      fieldBounties: Array.isArray(incomingBounty.fieldBounties) ? incomingBounty.fieldBounties : [],
      fieldZone: incomingBounty.fieldZone || null,
      rerollCount: Number(incomingBounty.rerollCount) || 0,
    };
  } else {
    merged.bountyState = {
      date: todayHK,
      dismissedIds: [],
      aiBounties: [],
      fieldBounties: [],
      fieldZone: null,
      rerollCount: 0,
    };
  }

  const incomingMp = raw.memoryProfile || {};
  const mergedInsights = Array.isArray(incomingMp.learnedInsights)
    ? incomingMp.learnedInsights.slice(0, 25)
    : structuredClone(DEFAULT_MEMORY_PROFILE.learnedInsights);

  // Gently record Manchester United fandom for existing v1-v4 users once
  const allMemText = `${incomingMp.habitsAndGoals || ""} ${incomingMp.preferences || ""} ${mergedInsights.map((i) => i.text).join(" ")}`;
  if (!/曼聯|manchester united|mufc/i.test(allMemText)) {
    mergedInsights.unshift({
      id: "seed-mufc",
      date: todayHK,
      source: "個人興趣",
      text: "曼聯（Manchester United）球迷：會留意曼聯英超及盃賽香港開波時間，比賽日適合安排輕鬆睇波。",
    });
  }

  merged.memoryProfile = {
    ...structuredClone(DEFAULT_MEMORY_PROFILE),
    ...incomingMp,
    learnedInsights: mergedInsights.slice(0, 25),
  };

  const incomingSched = raw.aiSchedule || {};
  merged.aiSchedule = {
    ...structuredClone(DEFAULT_AI_SCHEDULE),
    ...incomingSched,
    lastRuns: {
      ...DEFAULT_AI_SCHEDULE.lastRuns,
      ...(incomingSched.lastRuns || {}),
    },
  };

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

export function hasAnyConfigSecrets(cfg = {}) {
  return Boolean(
    (cfg.todoist || "").trim() ||
    (cfg.gemini || "").trim() ||
    (cfg.bridgeUrl || "").trim() ||
    (cfg.bridgeToken || "").trim() ||
    (cfg.firebase || "").trim()
  );
}

/**
 * Non-destructive config merge between local and cloud configs:
 * - Never wipes a valid key with an empty string!
 * - If both sides have different non-empty values, prefers the side with newer updatedAt (defaulting to local).
 */
export function mergeConfigsNonDestructive(localCfg = {}, cloudCfg = {}) {
  const local = { ...(localCfg || {}) };
  const cloud = { ...(cloudCfg || {}) };
  const localTs = Date.parse(local.updatedAt || "") || 0;
  const cloudTs = Date.parse(cloud.updatedAt || "") || 0;
  const cloudIsNewer = cloudTs > localTs;

  const secretKeys = [
    "firebase",
    "todoist",
    "gemini",
    "geminiModel",
    "bridgeUrl",
    "bridgeToken",
    "todoistProxyUrl",
    "geminiProxyUrl",
  ];
  const merged = {
    excludeSharedProjects: true,
    excludedProjects: "EMTMENA, MENA, Team Setup Guide",
    autoAiReview: true,
    autoSyncStarredGmail: true,
    autoCloudConfigSync: true,
    ...cloud,
    ...local,
  };

  for (const k of secretKeys) {
    const lv = String(local[k] || "").trim();
    const cv = String(cloud[k] || "").trim();
    if (!lv && cv) {
      merged[k] = cv;
    } else if (lv && !cv) {
      merged[k] = lv;
    } else if (lv && cv) {
      merged[k] = cloudIsNewer ? cv : lv;
    }
  }

  // Track whether local was missing any secrets that cloud supplied
  let restoredCount = 0;
  let needsCloudPush = false;
  for (const k of secretKeys) {
    const lv = String(local[k] || "").trim();
    const cv = String(cloud[k] || "").trim();
    if (!lv && cv) restoredCount += 1;
    if (lv && lv !== cv && !cloudIsNewer) needsCloudPush = true;
  }

  if (cloud.overdueGraceDays !== undefined && local.overdueGraceDays === undefined) {
    merged.overdueGraceDays = cloud.overdueGraceDays;
  }
  merged.updatedAt = new Date(Math.max(localTs, cloudTs, Date.now())).toISOString();

  return { merged, restoredCount, needsCloudPush };
}

const IDB_NAME = "questlog_backup_db";
const IDB_STORE = "kv";

function openConfigIdb() {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveConfigToIdb(config) {
  const db = await openConfigIdb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(config, "ql_config");
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function loadConfigFromIdb() {
  const db = await openConfigIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get("ql_config");
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function requestPersistentStorage() {
  try {
    if (typeof navigator !== "undefined" && navigator.storage?.persist) {
      navigator.storage.persist().catch(() => {});
    }
  } catch {
    // ignore unsupported environments
  }
}

export function loadLocalConfig() {
  try {
    const cfg = JSON.parse(localStorage.getItem("ql_config") || "{}") || {};
    if (cfg.excludeSharedProjects === undefined) cfg.excludeSharedProjects = true;
    if (cfg.excludedProjects === undefined) cfg.excludedProjects = "EMTMENA, MENA, Team Setup Guide";
    if (cfg.autoCloudConfigSync === undefined) cfg.autoCloudConfigSync = true;
    return cfg;
  } catch {
    return {
      excludeSharedProjects: true,
      excludedProjects: "EMTMENA, MENA, Team Setup Guide",
      autoCloudConfigSync: true,
    };
  }
}

export function persistLocalConfig(config) {
  const stamped = {
    ...config,
    updatedAt: config?.updatedAt || new Date().toISOString(),
  };
  try {
    localStorage.setItem("ql_config", JSON.stringify(stamped));
  } catch {
    // ignore quota errors
  }
  saveConfigToIdb(stamped).catch(() => {});
}
