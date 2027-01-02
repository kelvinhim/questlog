/**
 * QuestLog Offline -> Online Health Telemetry, 4-Category Hydration,
 * Personalized Body Baseline, Readiness Insights & Calibrated Health XP Engine.
 */

import { getHKDateStr, getRecentHKDates } from "../utils/date.js";

export const DAILY_HEALTH_XP_CAP = 65;

export const ACTIVITY_LEVELS = {
  light: { id: "light", label: "輕度活動（返工久坐為主）", waterBonusMl: 0, stepSuggestion: 6500 },
  moderate: { id: "moderate", label: "中度活躍（每週運動 2–4 次）", waterBonusMl: 100, stepSuggestion: 8000 },
  active: { id: "active", label: "高度活躍（每週運動 5 次以上）", waterBonusMl: 300, stepSuggestion: 10000 },
};

export const DEFAULT_BODY_PROFILE = {
  age: 30,
  heightCm: 175,
  weightKg: 72,
  activityLevel: "moderate",
  dailyStepGoal: 8000,
  dailyExerciseMinGoal: 30,
  dailySleepHoursGoal: 7.5,
  dailyWaterMlGoal: 2500,
  maxCaffeineCups: 2,
  healthAutoXp: true,
};

export function computeRecommendedWaterMl(weightKg = 72, activityLevel = "moderate") {
  const w = Math.max(35, Math.min(180, Number(weightKg) || 72));
  const bonus = ACTIVITY_LEVELS[activityLevel]?.waterBonusMl ?? 100;
  const raw = w * 33 + bonus;
  const rounded = Math.round(raw / 50) * 50;
  return Math.max(1500, Math.min(4500, rounded));
}

export function normalizeBodyProfile(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const activityLevel = ACTIVITY_LEVELS[src.activityLevel] ? src.activityLevel : DEFAULT_BODY_PROFILE.activityLevel;
  const weightKg = Math.max(35, Math.min(180, Math.round((Number(src.weightKg) || DEFAULT_BODY_PROFILE.weightKg) * 10) / 10));
  const defaultWater = computeRecommendedWaterMl(weightKg, activityLevel);
  return {
    age: Math.max(16, Math.min(90, Math.round(Number(src.age) || DEFAULT_BODY_PROFILE.age))),
    heightCm: Math.max(130, Math.min(220, Math.round(Number(src.heightCm) || DEFAULT_BODY_PROFILE.heightCm))),
    weightKg,
    activityLevel,
    dailyStepGoal: Math.max(2000, Math.min(30000, Math.round(Number(src.dailyStepGoal) || DEFAULT_BODY_PROFILE.dailyStepGoal))),
    dailyExerciseMinGoal: Math.max(10, Math.min(180, Math.round(Number(src.dailyExerciseMinGoal) || DEFAULT_BODY_PROFILE.dailyExerciseMinGoal))),
    dailySleepHoursGoal: Math.max(5, Math.min(11, Math.round((Number(src.dailySleepHoursGoal) || DEFAULT_BODY_PROFILE.dailySleepHoursGoal) * 2) / 2)),
    dailyWaterMlGoal: Math.max(1000, Math.min(5000, Math.round(Number(src.dailyWaterMlGoal) || defaultWater))),
    maxCaffeineCups: Math.max(1, Math.min(6, Math.round(Number(src.maxCaffeineCups) || DEFAULT_BODY_PROFILE.maxCaffeineCups))),
    healthAutoXp: src.healthAutoXp !== false,
  };
}

/**
 * 4-Category Hydration & Drink Taxonomy with tailored Volume Submenu presets.
 */
export const DRINK_TYPES = {
  water: {
    id: "water",
    shortLabel: "清水",
    label: "清水 / 無糖茶",
    sublabel: "100% 淨補水",
    color: "#38d9ff",
    multiplier: 1.0,
    defaultCustomMl: 300,
    presets: [
      { ml: 150, label: "150 ml", desc: "細杯 / 紙杯" },
      { ml: 250, label: "250 ml", desc: "標準水杯" },
      { ml: 350, label: "350 ml", desc: "細支 / 無糖茶" },
      { ml: 500, label: "500 ml", desc: "標準支裝" },
      { ml: 750, label: "750 ml", desc: "大運動水樽" },
    ],
  },
  coffee: {
    id: "coffee",
    shortLabel: "咖啡",
    label: "咖啡 / 濃茶",
    sublabel: "80% 補水 · 計咖啡因",
    color: "#d49559",
    multiplier: 0.8,
    defaultCustomMl: 250,
    presets: [
      { ml: 60, label: "60 ml", desc: "Espresso / 濃茶", units: 1 },
      { ml: 180, label: "180 ml", desc: "齋啡 / 港式熱茶", units: 1 },
      { ml: 250, label: "250 ml", desc: "手沖 / Flat White", units: 1 },
      { ml: 350, label: "350 ml", desc: "Tall / 凍美式", units: 1.2 },
      { ml: 480, label: "480 ml", desc: "Grande / 大杯凍啡", units: 1.5 },
    ],
  },
  sugary: {
    id: "sugary",
    shortLabel: "有糖",
    label: "有糖飲品",
    sublabel: "50% 補水 · 減脂提醒",
    color: "#ff9f43",
    multiplier: 0.5,
    defaultCustomMl: 350,
    presets: [
      { ml: 250, label: "250 ml", desc: "紙包飲品" },
      { ml: 330, label: "330 ml", desc: "罐裝汽水" },
      { ml: 400, label: "400 ml", desc: "茶記凍檸茶 / 奶茶" },
      { ml: 500, label: "500 ml", desc: "支裝甜飲 / 中杯手搖" },
      { ml: 700, label: "700 ml", desc: "大杯台式手搖" },
    ],
  },
  alcohol: {
    id: "alcohol",
    shortLabel: "飲酒",
    label: "飲酒",
    sublabel: "利尿扣減補水 · 追蹤酒精",
    color: "#ff5e78",
    multiplier: 0,
    defaultCustomMl: 330,
    presets: [
      { ml: 45, label: "45 ml", desc: "烈酒 / Whisky Shot", units: 1, netMl: -150 },
      { ml: 150, label: "150 ml", desc: "紅白酒 1 杯", units: 1.2, netMl: -160 },
      { ml: 250, label: "250 ml", desc: "Cocktail / Highball", units: 1.2, netMl: -160 },
      { ml: 330, label: "330 ml", desc: "啤酒 1 罐 / 枝", units: 1, netMl: -150 },
      { ml: 500, label: "500 ml", desc: "啤酒 1 Pint / 大罐", units: 1.5, netMl: -220 },
    ],
  },
};

export const DRINK_TYPE_ORDER = ["water", "coffee", "sugary", "alcohol"];

export function createDrinkEntry({ type, ml, presetDesc = "", now = new Date() }) {
  const def = DRINK_TYPES[type] || DRINK_TYPES.water;
  const cleanMl = Math.max(20, Math.min(2000, Math.round(Number(ml) || def.defaultCustomMl)));
  const matchedPreset = def.presets.find((p) => p.ml === cleanMl);

  let netMl;
  let units = 1;
  if (def.id === "alcohol") {
    netMl = matchedPreset?.netMl ?? -Math.max(120, Math.min(260, Math.round(cleanMl * 0.45)));
    units = matchedPreset?.units ?? Math.max(0.5, Math.round((cleanMl / 330) * 10) / 10);
  } else if (def.id === "coffee") {
    netMl = Math.round(cleanMl * def.multiplier);
    units = matchedPreset?.units ?? (cleanMl >= 420 ? 1.5 : 1);
  } else {
    netMl = Math.round(cleanMl * def.multiplier);
  }

  const hkHour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Hong_Kong", hour: "2-digit", hour12: false }).format(now)
  );
  const hkTime = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Hong_Kong",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);

  return {
    id: `drk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    type: def.id,
    ml: cleanMl,
    netMl,
    units,
    desc: presetDesc || matchedPreset?.desc || `${cleanMl} ml`,
    time: hkTime,
    hkHour: Number.isFinite(hkHour) ? hkHour : 12,
    at: now.toISOString(),
  };
}

export function createEmptyHealthDay(date) {
  return {
    date,
    steps: null,
    exerciseMinutes: null,
    activeKcal: null,
    standHours: null,
    mindfulMinutes: null,
    sleepHours: null,
    sleepStart: null,
    sleepEnd: null,
    sleepSource: null, // "apple_health" | "manual"
    sleepQuality: null, // "good" | "ok" | "poor"
    restingHr: null,
    hrvMs: null,
    bodyWeightKg: null,
    vo2Max: null,
    workouts: [],
    drinks: [],
    updatedAt: null,
  };
}

function normalizeDrinkList(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((d) => d && typeof d === "object" && DRINK_TYPES[d.type])
    .map((d) => ({
      id: String(d.id || `drk-${Math.random().toString(36).slice(2, 7)}`),
      type: d.type,
      ml: Math.max(20, Math.min(2000, Math.round(Number(d.ml) || 250))),
      netMl: Number.isFinite(Number(d.netMl)) ? Math.round(Number(d.netMl)) : Math.round((Number(d.ml) || 250) * DRINK_TYPES[d.type].multiplier),
      units: Number.isFinite(Number(d.units)) ? Number(d.units) : 1,
      desc: String(d.desc || "").slice(0, 40),
      time: String(d.time || "").slice(0, 10),
      hkHour: Number.isFinite(Number(d.hkHour)) ? Number(d.hkHour) : 12,
      at: String(d.at || ""),
    }))
    .slice(-40);
}

function toOptNum(val, min = 0, max = 999999) {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

export function normalizeHealthHistory(rawHistory) {
  if (!rawHistory || typeof rawHistory !== "object") return {};
  const keys = Object.keys(rawHistory)
    .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k))
    .sort((a, b) => (a < b ? 1 : -1))
    .slice(0, 30);

  const out = {};
  for (const date of keys) {
    const r = rawHistory[date] || {};
    out[date] = {
      ...createEmptyHealthDay(date),
      steps: toOptNum(r.steps, 0, 200000),
      exerciseMinutes: toOptNum(r.exerciseMinutes, 0, 1440),
      activeKcal: toOptNum(r.activeKcal, 0, 15000),
      standHours: toOptNum(r.standHours, 0, 24),
      mindfulMinutes: toOptNum(r.mindfulMinutes, 0, 600),
      sleepHours: toOptNum(r.sleepHours, 0, 24),
      sleepStart: r.sleepStart ? String(r.sleepStart).slice(0, 40) : null,
      sleepEnd: r.sleepEnd ? String(r.sleepEnd).slice(0, 40) : null,
      sleepSource: r.sleepSource === "manual" || r.sleepSource === "apple_health" ? r.sleepSource : null,
      sleepQuality: ["good", "ok", "poor"].includes(r.sleepQuality) ? r.sleepQuality : null,
      restingHr: toOptNum(r.restingHr, 25, 180),
      hrvMs: toOptNum(r.hrvMs, 5, 300),
      bodyWeightKg: toOptNum(r.bodyWeightKg, 25, 300),
      vo2Max: toOptNum(r.vo2Max, 10, 95),
      workouts: Array.isArray(r.workouts) ? r.workouts.slice(0, 12) : [],
      drinks: normalizeDrinkList(r.drinks),
      updatedAt: r.updatedAt ? String(r.updatedAt) : null,
    };
  }
  return out;
}

/**
 * Merges Cloudflare Worker `healthLedger` (array of up to 30 days) into local `state.healthHistory`,
 * preserving local `drinks` logs and manual sleep logs unless Apple Health provides actual sleepHours > 0.
 */
export function mergeHealthLedgerIntoHistory(localHistory = {}, remoteLedger = []) {
  const merged = normalizeHealthHistory(localHistory);
  if (!Array.isArray(remoteLedger) || !remoteLedger.length) return merged;

  const mergeMax = (a, b) => {
    if (b === null || b === undefined) return a ?? null;
    if (a === null || a === undefined) return b;
    return Math.max(Number(a) || 0, Number(b) || 0);
  };
  const mergeLatestNum = (a, b) => {
    if (b === null || b === undefined || b <= 0) return a ?? null;
    return b;
  };

  for (const remote of remoteLedger) {
    if (!remote || !/^\d{4}-\d{2}-\d{2}$/.test(String(remote.date || ""))) continue;
    const date = remote.date;
    const prev = merged[date] || createEmptyHealthDay(date);

    // Preserve manual sleep unless Apple Health supplies actual sleep > 0
    const remoteSleep = toOptNum(remote.sleepHours, 0, 24);
    const hasRemoteSleep = remoteSleep !== null && remoteSleep > 0;
    const sleepHours = hasRemoteSleep ? remoteSleep : prev.sleepHours;
    const sleepStart = hasRemoteSleep && remote.sleepStart ? String(remote.sleepStart) : prev.sleepStart;
    const sleepEnd = hasRemoteSleep && remote.sleepEnd ? String(remote.sleepEnd) : prev.sleepEnd;
    const sleepSource = hasRemoteSleep ? "apple_health" : prev.sleepSource;

    // Dedupe workouts
    const workoutMap = new Map();
    for (const w of [...(prev.workouts || []), ...(Array.isArray(remote.workouts) ? remote.workouts : [])]) {
      if (!w?.type) continue;
      const k = `${String(w.type).toLowerCase()}|${w.durationMin || 0}|${String(w.start || "").slice(0, 16)}`;
      if (!workoutMap.has(k)) workoutMap.set(k, w);
    }

    merged[date] = {
      ...prev,
      date,
      steps: mergeMax(prev.steps, toOptNum(remote.steps, 0, 200000)),
      exerciseMinutes: mergeMax(prev.exerciseMinutes, toOptNum(remote.exerciseMinutes, 0, 1440)),
      activeKcal: mergeMax(prev.activeKcal, toOptNum(remote.activeKcal, 0, 15000)),
      standHours: mergeMax(prev.standHours, toOptNum(remote.standHours, 0, 24)),
      mindfulMinutes: mergeMax(prev.mindfulMinutes, toOptNum(remote.mindfulMinutes, 0, 600)),
      sleepHours,
      sleepStart,
      sleepEnd,
      sleepSource,
      restingHr: mergeLatestNum(prev.restingHr, toOptNum(remote.restingHr, 25, 180)),
      hrvMs: mergeLatestNum(prev.hrvMs, toOptNum(remote.hrvMs, 5, 300)),
      bodyWeightKg: mergeLatestNum(prev.bodyWeightKg, toOptNum(remote.bodyWeightKg, 25, 300)),
      vo2Max: mergeLatestNum(prev.vo2Max, toOptNum(remote.vo2Max, 10, 95)),
      workouts: Array.from(workoutMap.values()).slice(0, 12),
      drinks: prev.drinks || [],
      updatedAt: remote.updatedAt || prev.updatedAt || new Date().toISOString(),
    };
  }

  return normalizeHealthHistory(merged);
}

/**
 * Calculates sleep duration in hours from HH:MM bedtime and HH:MM wake time.
 * Supports both overnight sleep (e.g. 02:30 -> 10:00 = 7.5h, 23:45 -> 07:15 = 7.5h)
 * and irregular daytime sleep (e.g. 09:00 -> 17:30 = 8.5h).
 */
export function calculateSleepDurationHours(bedtimeHHMM, wakeHHMM) {
  const parseHHMM = (str) => {
    const m = String(str || "").trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    const hh = Number(m[1]);
    const mm = Number(m[2]);
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
    return hh * 60 + mm;
  };
  const startMin = parseHHMM(bedtimeHHMM);
  const endMin = parseHHMM(wakeHHMM);
  if (startMin === null || endMin === null) return null;
  let diff = endMin - startMin;
  if (diff <= 0) diff += 1440;
  const hrs = Math.round((diff / 60) * 100) / 100;
  return Math.max(0.5, Math.min(18, hrs));
}

export function computeDailyHydration(dayRecord, bodyProfile = DEFAULT_BODY_PROFILE) {
  const drinks = Array.isArray(dayRecord?.drinks) ? dayRecord.drinks : [];
  const goalMl = Math.max(1000, Number(bodyProfile?.dailyWaterMlGoal) || DEFAULT_BODY_PROFILE.dailyWaterMlGoal);

  let rawNetMl = 0;
  let totalIntakeMl = 0;
  let waterMl = 0;
  let coffeeMl = 0;
  let coffeeCups = 0;
  let sugaryMl = 0;
  let sugaryCups = 0;
  let alcoholMl = 0;
  let alcoholUnits = 0;
  let lateCaffeineCount = 0;

  for (const d of drinks) {
    const ml = Number(d.ml) || 0;
    const net = Number(d.netMl) || 0;
    rawNetMl += net;
    totalIntakeMl += ml;
    if (d.type === "water") {
      waterMl += ml;
    } else if (d.type === "coffee") {
      coffeeMl += ml;
      coffeeCups += Number(d.units) || 1;
      if ((Number(d.hkHour) || 0) >= 16) lateCaffeineCount += 1;
    } else if (d.type === "sugary") {
      sugaryMl += ml;
      sugaryCups += 1;
    } else if (d.type === "alcohol") {
      alcoholMl += ml;
      alcoholUnits += Number(d.units) || 1;
    }
  }

  const netWaterMl = Math.max(0, Math.round(rawNetMl));
  const pct = Math.max(0, Math.min(100, Math.round((netWaterMl / goalMl) * 100)));

  return {
    goalMl,
    netWaterMl,
    rawNetMl: Math.round(rawNetMl),
    totalIntakeMl: Math.round(totalIntakeMl),
    waterMl: Math.round(waterMl),
    coffeeMl: Math.round(coffeeMl),
    coffeeCups: Math.round(coffeeCups * 10) / 10,
    sugaryMl: Math.round(sugaryMl),
    sugaryCups,
    alcoholMl: Math.round(alcoholMl),
    alcoholUnits: Math.round(alcoholUnits * 10) / 10,
    lateCaffeineCount,
    pct,
    count: drinks.length,
    drinks,
  };
}

/**
 * Determines whether to show the Missing-Sleep Manual Entry prompt banner today
 * (for nights when the user forgot to wear Apple Watch / iPhone didn't capture sleep).
 */
export function needsManualSleepPrompt(
  todayRecord,
  { hasActivityToday = false, dismissedDate = "", todayHK = getHKDateStr(), now = new Date() } = {}
) {
  if (todayRecord && Number(todayRecord.sleepHours) > 0) return false;
  if (dismissedDate === todayHK) return false;

  const steps = Number(todayRecord?.steps) || 0;
  const drinksCount = Array.isArray(todayRecord?.drinks) ? todayRecord.drinks.length : 0;
  const hkHour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Hong_Kong", hour: "2-digit", hour12: false }).format(now)
  );

  // Trigger if user has already shown signs of being awake/active today
  return Boolean(hasActivityToday || steps >= 300 || drinksCount >= 1 || (Number.isFinite(hkHour) && hkHour >= 11));
}

/**
 * Computes Readiness Score (0–100), status tier, and actionable Cantonese health insights.
 */
export function computeReadinessAndInsights(history = {}, bodyProfile = DEFAULT_BODY_PROFILE, todayHK = getHKDateStr()) {
  const profile = normalizeBodyProfile(bodyProfile);
  const today = history[todayHK] || createEmptyHealthDay(todayHK);
  const hydration = computeDailyHydration(today, profile);

  // 7-day baseline for HRV / RHR comparison (excluding today)
  const recentKeys = Object.keys(history)
    .filter((k) => k < todayHK)
    .sort((a, b) => (a < b ? 1 : -1))
    .slice(0, 7);

  const avg = (arr) => (arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : null);
  const hrvBaseline = avg(recentKeys.map((k) => history[k]?.hrvMs).filter((v) => v > 0));
  const rhrBaseline = avg(recentKeys.map((k) => history[k]?.restingHr).filter((v) => v > 0));

  let score = 74;
  let signalsCount = 0;
  const insights = [];

  // 1. Sleep signal
  if (today.sleepHours !== null && today.sleepHours > 0) {
    signalsCount += 1;
    const diff = today.sleepHours - profile.dailySleepHoursGoal;
    if (diff >= -0.3) {
      score += 12;
      insights.push(`昨晚睡眠 ${today.sleepHours.toFixed(1)}h 達標，體力恢復理想，適合安排高回報任務或強度訓練。`);
    } else if (diff >= -1.5) {
      score -= 6;
      insights.push(`睡眠 ${today.sleepHours.toFixed(1)}h 略少於目標（${profile.dailySleepHoursGoal}h），留意收工後留返啲電量休息。`);
    } else {
      score -= 20;
      insights.push(`睡眠不足（${today.sleepHours.toFixed(1)}h）：建議今晚縮減高耗能待辦，避免過高強度訓練並保護肩關節。`);
    }
    if (today.sleepQuality === "poor") score -= 8;
    if (today.sleepQuality === "good") score += 4;
  }

  // 2. HRV & RHR signals
  if (today.hrvMs !== null && today.hrvMs > 0) {
    signalsCount += 1;
    if (hrvBaseline) {
      const ratio = today.hrvMs / hrvBaseline;
      if (ratio >= 1.05) score += 8;
      else if (ratio < 0.85) {
        score -= 12;
        insights.push(`今日 HRV (${today.hrvMs}ms) 低於 7 日均值 (${Math.round(hrvBaseline)}ms)，身體處於恢復期，宜改做輕量伸展或散步。`);
      }
    } else if (today.hrvMs >= 50) {
      score += 5;
    } else if (today.hrvMs < 30) {
      score -= 8;
    }
  }

  if (today.restingHr !== null && today.restingHr > 0) {
    signalsCount += 1;
    if (rhrBaseline && today.restingHr >= rhrBaseline + 5) {
      score -= 8;
      insights.push(`靜息心率偏高（${today.restingHr} bpm，平日約 ${Math.round(rhrBaseline)} bpm），注意補水同減壓。`);
    }
  }

  // 3. Hydration & drinks signals
  if (hydration.count > 0) {
    signalsCount += 1;
    if (hydration.pct >= 85) {
      score += 8;
    } else if (hydration.pct < 40) {
      score -= 5;
    }
    if (hydration.alcoholUnits > 0) {
      score -= Math.min(18, Math.round(hydration.alcoholUnits * 7));
      insights.push(`今日飲咗 ${hydration.alcoholUnits} 單位酒精，建議臨瞓前額外補飲 300–500ml 清水減輕恢復負擔。`);
    }
    if (hydration.lateCaffeineCount > 0 || hydration.coffeeCups > profile.maxCaffeineCups) {
      score -= 4;
      insights.push(
        hydration.lateCaffeineCount > 0
          ? "下晝 4 點後攝取過咖啡因，留意今晚入睡節奏，轉飲清水或無糖草本茶更穩陣。"
          : `今日咖啡因已達 ${hydration.coffeeCups} 杯（上限 ${profile.maxCaffeineCups} 杯），之後改飲清水補水。`
      );
    }
    if (hydration.sugaryCups >= 2) {
      insights.push(`今日飲咗 ${hydration.sugaryCups} 杯有糖飲品（${hydration.sugaryMl}ml），如果喺減脂期，下一杯建議揀清水或無糖茶。`);
    }
  }

  // 4. Movement & activity signal
  if ((today.steps ?? 0) >= profile.dailyStepGoal || (today.exerciseMinutes ?? 0) >= profile.dailyExerciseMinGoal) {
    signalsCount += 1;
    score += 6;
    insights.push(
      `今日活動達標（${today.steps ?? 0} 步${today.exerciseMinutes ? ` · 運動 ${today.exerciseMinutes} 分鐘` : ""}），保持好節奏！`
    );
  } else if (today.steps !== null && today.steps < 2500 && hydration.count > 0) {
    insights.push(`今日暫時行咗 ${today.steps.toLocaleString()} 步，放工或飯後順路行多 10–15 分鐘就易達標。`);
  }

  if (!insights.length) {
    insights.push("同步 Apple Health 或記錄飲水／睡眠後，系統會自動計算今日身體電量同個人化建議。");
  }

  score = Math.max(20, Math.min(100, Math.round(score)));
  const tier =
    score >= 78
      ? { id: "high", label: "滿血作戰", color: "#38e296" }
      : score >= 55
        ? { id: "mid", label: "平穩節奏", color: "#ffd152" }
        : { id: "low", label: "低電量護肝", color: "#ff6b6b" };

  return {
    score,
    tier,
    signalsCount,
    today,
    hydration,
    insights: insights.slice(0, 4),
    baselines: {
      hrvMs: hrvBaseline ? Math.round(hrvBaseline) : null,
      restingHr: rhrBaseline ? Math.round(rhrBaseline) : null,
    },
  };
}

/**
 * Evaluates fair, body-calibrated daily Health XP milestones with strict per-day dedupe
 * and a hard 65 XP/day ceiling so offline telemetry complements (never inflates) quests.
 */
export function evaluateHealthXpMilestones(
  todayRecord,
  bodyProfile = DEFAULT_BODY_PROFILE,
  awardedByDate = {},
  todayHK = getHKDateStr()
) {
  const profile = normalizeBodyProfile(bodyProfile);
  if (!profile.healthAutoXp) {
    return { awards: [], totalXp: 0, totalGold: 0, nextAwardedKeys: awardedByDate[todayHK] || [] };
  }

  const existingKeys = new Set(Array.isArray(awardedByDate?.[todayHK]) ? awardedByDate[todayHK] : []);
  const hydration = computeDailyHydration(todayRecord, profile);
  const steps = Number(todayRecord?.steps) || 0;
  const exerciseMin = Number(todayRecord?.exerciseMinutes) || 0;
  const sleepHours = Number(todayRecord?.sleepHours) || 0;
  const standHours = Number(todayRecord?.standHours) || 0;
  const mindfulMin = Number(todayRecord?.mindfulMinutes) || 0;
  const workoutsCount = Array.isArray(todayRecord?.workouts) ? todayRecord.workouts.length : 0;

  // Age/activity slight gentle calibration on step threshold
  const halfStepGoal = Math.round(profile.dailyStepGoal * 0.5);

  const candidates = [
    {
      key: "steps_50",
      met: steps >= halfStepGoal,
      xp: 10,
      gold: 5,
      stat: "STR",
      title: `日行半標（${steps.toLocaleString()} 步）`,
    },
    {
      key: "steps_100",
      met: steps >= profile.dailyStepGoal,
      xp: 15,
      gold: 8,
      stat: "STR",
      title: `步數達標（${steps.toLocaleString()} / ${profile.dailyStepGoal.toLocaleString()} 步）`,
    },
    {
      key: "exercise_goal",
      met: exerciseMin >= profile.dailyExerciseMinGoal,
      xp: 15,
      gold: 8,
      stat: "STR",
      title: `運動達標（${exerciseMin} 分鐘）`,
    },
    {
      key: "workout_done",
      met: workoutsCount >= 1,
      xp: 10,
      gold: 6,
      stat: "STR",
      title: `完成 Apple Health 訓練（${todayRecord?.workouts?.[0]?.type || "體能訓練"}）`,
    },
    {
      key: "sleep_goal",
      met: sleepHours >= Math.max(5.5, profile.dailySleepHoursGoal - 0.5),
      xp: 10,
      gold: 5,
      stat: "VIT",
      title: `充足睡眠恢復（${sleepHours.toFixed(1)}h）`,
    },
    {
      key: "water_goal",
      met: hydration.netWaterMl >= profile.dailyWaterMlGoal,
      xp: 10,
      gold: 5,
      stat: "VIT",
      title: `今日淨補水達標（${hydration.netWaterMl} ml）`,
    },
    {
      key: "stand_mindful",
      met: standHours >= 10 || mindfulMin >= 5,
      xp: 5,
      gold: 3,
      stat: "VIT",
      title: mindfulMin >= 5 ? `正念減壓 ${mindfulMin} 分鐘` : `企立活動達 ${standHours} 小時`,
    },
  ];

  // Calculate XP already earned today from previous health awards
  const xpByKey = Object.fromEntries(candidates.map((c) => [c.key, c.xp]));
  let alreadyEarnedXp = 0;
  for (const k of existingKeys) {
    alreadyEarnedXp += xpByKey[k] || 0;
  }

  let remainingCap = Math.max(0, DAILY_HEALTH_XP_CAP - alreadyEarnedXp);
  const awards = [];
  const nextKeys = new Set(existingKeys);

  for (const item of candidates) {
    if (!item.met || nextKeys.has(item.key)) continue;
    nextKeys.add(item.key);
    const grantedXp = Math.min(item.xp, remainingCap);
    remainingCap = Math.max(0, remainingCap - grantedXp);
    if (grantedXp > 0) {
      awards.push({
        key: item.key,
        title: item.title,
        xp: grantedXp,
        gold: item.gold,
        stat: item.stat,
      });
    }
  }

  return {
    awards,
    totalXp: awards.reduce((s, a) => s + a.xp, 0),
    totalGold: awards.reduce((s, a) => s + a.gold, 0),
    nextAwardedKeys: Array.from(nextKeys),
    earnedTodayXp: Math.min(DAILY_HEALTH_XP_CAP, alreadyEarnedXp + awards.reduce((s, a) => s + a.xp, 0)),
  };
}

/**
 * Builds ordered 7-day or 30-day historical dashboard series + summary averages.
 */
export function computeHistoricalHealthSeries(
  history = {},
  bodyProfile = DEFAULT_BODY_PROFILE,
  rangeDays = 7,
  baseDate = new Date()
) {
  const profile = normalizeBodyProfile(bodyProfile);
  const dates = getRecentHKDates(rangeDays === 30 ? 30 : 7, baseDate);
  const series = dates.map((d) => {
    const rec = history[d.dateStr] || createEmptyHealthDay(d.dateStr);
    const hyd = computeDailyHydration(rec, profile);
    return {
      dateStr: d.dateStr,
      dayNum: d.dayNum,
      weekdayShort: d.weekdayShort,
      isToday: d.isToday,
      steps: rec.steps ?? 0,
      hasSteps: rec.steps !== null && rec.steps > 0,
      exerciseMinutes: rec.exerciseMinutes ?? 0,
      activeKcal: rec.activeKcal ?? 0,
      sleepHours: rec.sleepHours ?? 0,
      hasSleep: rec.sleepHours !== null && rec.sleepHours > 0,
      sleepSource: rec.sleepSource,
      restingHr: rec.restingHr,
      hrvMs: rec.hrvMs,
      bodyWeightKg: rec.bodyWeightKg,
      netWaterMl: hyd.netWaterMl,
      waterMl: hyd.waterMl,
      coffeeCups: hyd.coffeeCups,
      sugaryCups: hyd.sugaryCups,
      alcoholUnits: hyd.alcoholUnits,
      waterPct: hyd.pct,
      workoutsCount: Array.isArray(rec.workouts) ? rec.workouts.length : 0,
    };
  });

  const avgPositive = (key) => {
    const vals = series.map((s) => s[key]).filter((v) => typeof v === "number" && v > 0);
    if (!vals.length) return null;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  };

  return {
    rangeDays: rangeDays === 30 ? 30 : 7,
    series,
    averages: {
      sleepHours: avgPositive("sleepHours"),
      steps: avgPositive("steps"),
      exerciseMinutes: avgPositive("exerciseMinutes"),
      netWaterMl: avgPositive("netWaterMl"),
      restingHr: avgPositive("restingHr"),
      hrvMs: avgPositive("hrvMs"),
      totalCoffeeCups: Math.round(series.reduce((s, d) => s + d.coffeeCups, 0) * 10) / 10,
      totalSugaryCups: series.reduce((s, d) => s + d.sugaryCups, 0),
      totalAlcoholUnits: Math.round(series.reduce((s, d) => s + d.alcoholUnits, 0) * 10) / 10,
      daysWithSleep: series.filter((s) => s.hasSleep).length,
      daysWaterGoalMet: series.filter((s) => s.netWaterMl >= profile.dailyWaterMlGoal).length,
      daysStepGoalMet: series.filter((s) => s.steps >= profile.dailyStepGoal).length,
    },
  };
}

/**
 * Compact body telemetry context injected into Gemini Commander, AI Overview & Day One Summary.
 */
export function buildHealthPromptContext(history = {}, bodyProfile = DEFAULT_BODY_PROFILE, todayHK = getHKDateStr()) {
  const profile = normalizeBodyProfile(bodyProfile);
  const readiness = computeReadinessAndInsights(history, profile, todayHK);
  const today = readiness.today;
  const hyd = readiness.hydration;

  const hasAnyToday =
    today.steps !== null ||
    today.sleepHours !== null ||
    today.exerciseMinutes !== null ||
    today.restingHr !== null ||
    today.hrvMs !== null ||
    hyd.count > 0;

  if (!hasAnyToday) {
    return `【用戶身體基準】年齡 ${profile.age} 歲、${profile.heightCm}cm / ${profile.weightKg}kg，目標每日 ${profile.dailyStepGoal} 步、睡眠 ${profile.dailySleepHoursGoal}h、淨補水 ${profile.dailyWaterMlGoal}ml（今日暫未同步身體數據）。`;
  }

  const metrics = [];
  if (today.sleepHours !== null) {
    metrics.push(
      `睡眠 ${today.sleepHours.toFixed(1)}h${today.sleepStart && today.sleepEnd ? ` (${today.sleepStart}–${today.sleepEnd})` : ""}${today.sleepSource === "manual" ? " [手填]" : ""}`
    );
  } else {
    metrics.push("睡眠：今日未有紀錄");
  }
  if (today.steps !== null) metrics.push(`步數 ${today.steps.toLocaleString()}/${profile.dailyStepGoal.toLocaleString()}`);
  if (today.exerciseMinutes !== null) metrics.push(`運動 ${today.exerciseMinutes}/${profile.dailyExerciseMinGoal} 分鐘`);
  if (today.activeKcal !== null) metrics.push(`動態消耗 ${today.activeKcal} kcal`);
  if (today.restingHr !== null) metrics.push(`靜息心率 ${today.restingHr} bpm`);
  if (today.hrvMs !== null) metrics.push(`HRV ${today.hrvMs} ms`);
  if (today.workouts?.length) {
    metrics.push(`訓練：${today.workouts.map((w) => `${w.type}${w.durationMin ? ` ${w.durationMin}m` : ""}`).join("、")}`);
  }

  const drinkSummary = `淨補水 ${hyd.netWaterMl}/${hyd.goalMl}ml (${hyd.pct}%) · 清水 ${hyd.waterMl}ml · 咖啡 ${hyd.coffeeCups}杯 · 有糖 ${hyd.sugaryCups}杯 · 酒精 ${hyd.alcoholUnits}單位`;

  return [
    `【用戶今日身體狀態與飲水（Offline→Online 遙測）】`,
    `- 身體電量 Readiness：${readiness.score}/100（${readiness.tier.label}）`,
    `- 身體指標：${metrics.join(" · ")}`,
    `- 飲水與飲品：${drinkSummary}`,
    `- 基準設定：${profile.age}歲 ${profile.heightCm}cm/${profile.weightKg}kg（目標步數 ${profile.dailyStepGoal}、睡眠 ${profile.dailySleepHoursGoal}h）`,
  ].join("\n");
}
