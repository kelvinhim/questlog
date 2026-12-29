/**
 * Dynamic Emergent Sub-Attributes Engine (副屬性系統).
 * Sub-attributes CANNOT be manually allocated; they organically evolve and fluctuate
 * based on completed tasks, habits, cleanup actions, and low-stamina perseverance.
 */

import { daysSinceIsoHK, getHKDateStr } from "../utils/date.js";

export const SUBSTAT_DEFS = [
  {
    id: "discipline",
    label: "自律度",
    code: "DISC",
    color: "#38e296",
    baseline: 38,
    hint: "來自日常循環任務、家務內務、準時清債",
  },
  {
    id: "momentum",
    label: "爆發力",
    code: "MOMN",
    color: "#ffe066",
    baseline: 30,
    hint: "來自完成 Rank S/A 主線任務與連續推進",
  },
  {
    id: "focus",
    label: "專注深度",
    code: "FOCS",
    color: "#38d9ff",
    baseline: 42,
    hint: "來自工作項目、子目標拆解、閱讀與深度研究",
  },
  {
    id: "resilience",
    label: "抗壓韌性",
    code: "RESL",
    color: "#ff6b6b",
    baseline: 36,
    hint: "來自高強度體能訓練、或收工低電量仍堅持推進",
  },
  {
    id: "domesticity",
    label: "生活質感",
    code: "LIFE",
    color: "#5eead4",
    baseline: 35,
    hint: "來自洗衫、帶飯、執屋、超市與家居補給",
  },
  {
    id: "bond",
    label: "人情溫度",
    code: "BOND",
    color: "#ffd152",
    baseline: 34,
    hint: "來自探狗散步、陪伴家人、與朋友聚會交流",
  },
  {
    id: "curiosity",
    label: "好奇探索",
    code: "CURI",
    color: "#60a5fa",
    baseline: 40,
    hint: "來自閱讀書單、影劇動漫、寫作靈感、新工具探索",
  },
  {
    id: "decisiveness",
    label: "果斷清理",
    code: "DECI",
    color: "#fb923c",
    baseline: 28,
    hint: "來自果斷移除陳年／過時無用任務，減少心智負擔",
  },
];

export function createInitialSubstats() {
  const map = {};
  for (const def of SUBSTAT_DEFS) {
    map[def.id] = {
      value: def.baseline,
      lastDelta: 0,
      lastReason: "尚未觸發行為變化",
      lastUpdated: null,
      triggers: 0,
    };
  }
  return map;
}

export function normalizeSubstats(raw) {
  const base = createInitialSubstats();
  if (!raw || typeof raw !== "object") return base;
  for (const def of SUBSTAT_DEFS) {
    if (raw[def.id] && typeof raw[def.id] === "object") {
      base[def.id] = {
        ...base[def.id],
        ...raw[def.id],
        value: Math.max(5, Math.min(100, Math.round(Number(raw[def.id].value ?? def.baseline)))),
      };
    }
  }
  return base;
}

/**
 * Computes effective sub-attribute value with gentle drift back toward baseline after 10 inactive days.
 */
export function computeSubstatDisplay(def, entry) {
  const rawVal = entry?.value ?? def.baseline;
  let effective = rawVal;
  let cooling = 0;

  if (entry?.lastUpdated) {
    const idleDays = daysSinceIsoHK(entry.lastUpdated);
    if (idleDays > 10) {
      const steps = Math.min(8, Math.floor((idleDays - 10) / 3));
      if (rawVal > def.baseline) {
        cooling = -Math.min(rawVal - def.baseline, steps * 2);
      } else if (rawVal < def.baseline) {
        cooling = Math.min(def.baseline - rawVal, steps);
      }
      effective = Math.max(5, Math.min(100, rawVal + cooling));
    }
  }

  return {
    ...def,
    value: effective,
    storedValue: rawVal,
    lastDelta: entry?.lastDelta || 0,
    cooling,
    lastReason: entry?.lastReason || def.hint,
    triggers: entry?.triggers || 0,
    lastUpdated: entry?.lastUpdated || null,
  };
}

/**
 * Automatically evaluates an action/completed quest and mutates relevant sub-attributes dynamically.
 * Returns a list of `{ label, delta }` changes for subtle feedback.
 */
export function applySubstatReaction(substats, event) {
  if (!substats) return [];
  const changes = [];
  const text = `${event.title || ""} ${event.description || ""} ${event.projectName || ""}`.toLowerCase();
  const todayIso = new Date().toISOString();

  const nudge = (id, delta, reason) => {
    const def = SUBSTAT_DEFS.find((d) => d.id === id);
    if (!def || !substats[id] || delta === 0) return;
    const prev = substats[id].value;
    const next = Math.max(5, Math.min(100, prev + delta));
    const actual = next - prev;
    substats[id] = {
      value: next,
      lastDelta: actual,
      lastReason: reason,
      lastUpdated: todayIso,
      triggers: (substats[id].triggers || 0) + 1,
    };
    if (actual !== 0) {
      changes.push({ id, label: def.label, delta: actual });
    }
  };

  if (event.kind === "delete_task") {
    nudge("decisiveness", 4, `果斷斷捨離：${(event.title || "").slice(0, 18)}`);
    nudge("discipline", 1, "定期清理過時任務");
    return changes;
  }

  if (event.kind === "reschedule_today") {
    nudge("discipline", 2, "重新接管過期任務");
    return changes;
  }

  // Quest / habit completion dynamics
  if (event.questType === "main" || event.rank === "S" || event.rank === "A") {
    nudge("momentum", event.rank === "S" ? 6 : 4, `推進高難度委託 (${event.rank})`);
  }

  if (event.questType === "daily" || event.isRecurring) {
    nudge("discipline", 4, "維持日常循環節奏");
  }

  if (event.stat === "STR" || /gym|重訓|帶氧|運動|波|跑|伸展/.test(text)) {
    nudge("resilience", 4, "完成體能訓練強化抗壓");
    nudge("discipline", 2, "貫徹運動習慣");
  }

  if (event.stat === "INT" || /工作|簡報|方案|code|研究|書|閱讀|伊利亞德|寫作|writing/.test(text)) {
    nudge("focus", 4, "完成高認知專注任務");
  }

  if (/書|閱讀|伊利亞德|電影|戲|劇|動漫|film|writing|寫作|工具|研究|探索|新/.test(text)) {
    nudge("curiosity", 4, "拓展閱讀、影劇或探索視野");
  }

  if (event.stat === "VIT" || /洗衫|煮飯|飯盒|執屋|超市|補貨|家居|買|home|shop/.test(text)) {
    nudge("domesticity", 4, "打理生活內務與補給");
    nudge("discipline", 2, "內務唔拖延");
  }

  if (event.stat === "CHA" || /狗|父母|朋友|食飯|聚會|約/.test(text)) {
    nudge("bond", 5, "維繫家人、愛犬與人際連結");
  }

  if (event.wasLowStamina) {
    nudge("resilience", 3, "低電量下依然完成推進");
  }

  if (event.fromBounty) {
    nudge("curiosity", 2, "主動接取公會委託探索新行動");
    nudge("momentum", 2, "主動開拓額外進度");
  }

  // Fallback subtle growth if no specific pattern matched
  if (!changes.length) {
    nudge("momentum", 2, `完成任務（${getHKDateStr()}）`);
  }

  return changes;
}
