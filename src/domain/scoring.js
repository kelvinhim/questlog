/**
 * Dynamic RPG Scoring Engine:
 * - Layer 1: Deterministic heuristic scorer (instant, zero latency, offline-safe)
 * - Layer 2: Lightweight Gemini AI review overlay (cached by task content fingerprint)
 */

import { fingerprint } from "../utils/date.js";

const STAT_PATTERNS = {
  STR: /gym|重訓|操背|操胸|操腳|練肩|帶氧|跑步|踢波|網球|行山|游水|拉伸|伸展|運動|workout|run|cardio|str\b/i,
  CHA: /狗|散步|父母|屋企人|媽|爸|朋友|食飯|聚會|約|睇戲|影劇|動漫|生日|禮物|打機|放鬆|cha\b/i,
  VIT: /洗衫|摺衫|煮飯|飯盒|執屋|吸塵|買餸|超市|補貨|牙醫|睇醫生|剪頭髮|剪甲|整理|清潔|換床單|繳費|交租|家居|vit\b/i,
  INT: /工作|項目|report|簡報|會議|email|code|開發|研究|閱讀|書|伊利亞德|學習|筆記|寫|規劃|工具|int\b/i,
};

const HIGH_EFFORT_RE = /報告|簡報|方案|重訓|操|大掃除|搬|面試|醫生|報稅|專案|計畫|架構|重構|開發|準備|presentation|deliverable|deploy|workout|gym/i;
const LOW_EFFORT_RE = /買|覆|問|check|睇下|記錄|清單|書單|動漫|劇|remind|提醒|補貨/i;

export function buildTaskFingerprint(task) {
  const raw = [
    task.content || "",
    task.description || "",
    task.priority || 1,
    (task.labels || []).slice().sort().join(","),
    task.project_id || "",
    task.section_id || "",
  ].join("|");
  return fingerprint(raw);
}

export function detectStatHeuristic(task) {
  const labels = (task.labels || []).map((l) => String(l).toUpperCase());
  for (const key of ["STR", "INT", "VIT", "CHA"]) {
    if (labels.includes(key)) return key;
  }
  const haystack = `${task.content || ""} ${task.description || ""} ${task._projectName || ""} ${labels.join(" ")}`;
  if (STAT_PATTERNS.STR.test(haystack)) return "STR";
  if (STAT_PATTERNS.CHA.test(haystack)) return "CHA";
  if (STAT_PATTERNS.VIT.test(haystack)) return "VIT";
  return "INT";
}

export function detectQuestLineHeuristic(task) {
  if (task._sectionName) return task._sectionName;
  if (task._projectName && !/^inbox$/i.test(task._projectName)) {
    return task._projectName;
  }
  const haystack = `${task.content || ""} ${task.description || ""}`;
  if (/gym|重訓|帶氧|運動|減脂|肩/i.test(haystack)) return "體態重塑計劃";
  if (/洗衫|煮飯|飯盒|執屋|補貨|超市|家居/i.test(haystack)) return "內務補給線";
  if (/狗|父母|朋友|食飯|聚會/i.test(haystack)) return "人際與放鬆線";
  if (/工作|項目|簡報|report|會議|開發/i.test(haystack)) return "事業推進線";
  return null;
}

/**
 * Instant heuristic RPG evaluation (varies dynamically across Rank S/A/B/C/D and 15-105 XP).
 */
export function estimateTaskRPGHeuristic(task) {
  const priority = Number(task.priority) || 1; // Todoist API: 4=P1, 3=P2, 2=P3, 1=P4
  const content = String(task.content || "");
  const desc = String(task.description || "");
  const isRecurring = Boolean(task.due?.is_recurring);
  const labels = task.labels || [];
  const labelText = labels.join(" ");

  let score = 20;

  // Todoist Priority impact (4 is P1 highest)
  if (priority === 4) score += 35;
  else if (priority === 3) score += 20;
  else if (priority === 2) score += 10;

  // Content & Description effort signals
  if (HIGH_EFFORT_RE.test(`${content} ${desc}`)) score += 20;
  if (LOW_EFFORT_RE.test(content) && priority <= 2) score -= 10;
  if (desc.length >= 60) score += 12;
  else if (desc.length >= 20) score += 6;
  if (content.length >= 26) score += 5;

  // Subtasks bonus if parent quest
  if (task._subtaskCount > 0) {
    score += Math.min(25, task._subtaskCount * 8);
  }

  // Label hints: Outdoor Field Exploration quests are real exploration (15-20 XP, NOT micro-capped)
  const isField = labels.some((l) => /^field$/i.test(l));
  if (isField) {
    return {
      rank: "C",
      xp: /15\s*分鐘/.test(content) ? 18 : 16,
      gold: 8,
      staminaCost: 1,
      stat: detectStatHeuristic(task),
      questType: "side",
      questLine: "香港實地探索",
      category: null,
      reason: null,
      isMicro: false,
      isFieldQuest: true,
      source: "heuristic",
    };
  }

  const isMicro = labels.some((l) => /^micro$/i.test(l)) || /3\s*分鐘|5\s*分鐘|10\s*分鐘|預告|5\s*頁|3\s*句/.test(content);
  if (isMicro) {
    const microXp = /10\s*分鐘|15\s*分鐘/.test(content) ? 12 : 6;
    return {
      rank: microXp >= 12 ? "C" : "D",
      xp: microXp,
      gold: Math.round(microXp * 0.5),
      staminaCost: 0,
      stat: detectStatHeuristic(task),
      questType: "side",
      questLine: "公會微委託",
      category: null,
      reason: null,
      isMicro: true,
      source: "heuristic",
    };
  }

  if (/main|主線|boss|urgent|重要/i.test(labelText)) score += 22;
  if (/quick|5min|輕量|清單/i.test(labelText)) score -= 10;

  // Determine Rank
  let rank = "C";
  if (score >= 82) rank = "S";
  else if (score >= 60) rank = "A";
  else if (score >= 42) rank = "B";
  else if (score >= 24) rank = "C";
  else rank = "D";

  // Map score to XP & Gold dynamically (rounded to nearest 5 for crisp RPG feel)
  const rawXp = Math.max(15, Math.min(120, Math.round((score * 1.15) / 5) * 5));
  const gold = Math.max(8, Math.round(rawXp * 0.5));
  const staminaCost = rank === "S" || rank === "A" ? 2 : rank === "D" ? 0 : 1;

  // Quest Type: main | side | daily
  let questType = "side";
  if (
    priority >= 3 ||
    rank === "S" ||
    rank === "A" ||
    /main|主線/i.test(labelText) ||
    task._subtaskCount > 0
  ) {
    questType = "main";
  } else if (isRecurring || /daily|日常|習慣|每週|每日/i.test(`${content} ${labelText}`)) {
    questType = "daily";
  }

  return {
    rank,
    xp: rawXp,
    gold,
    staminaCost,
    stat: detectStatHeuristic(task),
    questType,
    questLine: detectQuestLineHeuristic(task),
    category: null,
    reason: null,
    source: "heuristic",
  };
}

/**
 * Resolves final RPG metadata for a task, preferring valid cached AI review if available.
 */
export function resolveTaskRPG(task, aiTaskCache = {}) {
  const fp = buildTaskFingerprint(task);
  const cached = aiTaskCache?.[String(task.id)];
  if (cached && cached.fp === fp && cached.review) {
    return {
      ...cached.review,
      source: "ai",
    };
  }
  return estimateTaskRPGHeuristic(task);
}
