/**
 * RPG Guild Bounty Board (委託板建議引擎).
 * When Today's task load is light (or on demand), proposes a curated mix of:
 *   1) Backlog Awakening: existing unscheduled personal Todoist tasks (confirmed -> rescheduled to Today, no duplicates)
 *   2) Fresh / Serendipity Bounties: tailored or fun wildcard suggestions (stored in-app ONLY until user confirms -> creates Todoist task!)
 */

import { getHKDateStr } from "../utils/date.js";
import { computeStatStatus } from "./state.js";

const SERENDIPITY_POOL = [
  {
    seedId: "s-shoulder",
    title: "做 12 分鐘肩關節活動度＋胸椎伸展",
    description: "放工對住電腦成日，輕鬆拉返開膊頭同上背，保護訓練關節。",
    stat: "STR",
    rank: "C",
    xp: 30,
    gold: 15,
    staminaCost: 1,
    tag: "體能保養",
  },
  {
    seedId: "s-walk-album",
    title: "落街散步 20 分鐘＋隨機聽半張未聽過嘅音樂專輯",
    description: "唔睇工作訊息，俾個腦同雙眼放空轉換節奏。",
    stat: "CHA",
    rank: "C",
    xp: 30,
    gold: 15,
    staminaCost: 1,
    tag: "隨機探索",
  },
  {
    seedId: "s-photo-purge",
    title: "清理手機相簿 25 張無用截圖／重複相",
    description: "5 分鐘低阻力微任務，清完即刻有清爽感。",
    stat: "VIT",
    rank: "D",
    xp: 20,
    gold: 10,
    staminaCost: 0,
    tag: "極速清障",
  },
  {
    seedId: "s-iliad-15",
    title: "臨瞓前讀 15 分鐘書（唔帶手機上床）",
    description: "哪怕只係幾頁《伊利亞德》或任何一本書，穩住 INT 保鮮期。",
    stat: "INT",
    rank: "C",
    xp: 35,
    gold: 18,
    staminaCost: 1,
    tag: "夜間閱讀",
  },
  {
    seedId: "s-new-cafe",
    title: "搵一間未試過嘅餐廳／咖啡店加入週末探店名單",
    description: "完全唔關公事嘅生活小探險，為週末留一個期待。",
    stat: "CHA",
    rank: "D",
    xp: 20,
    gold: 12,
    staminaCost: 0,
    tag: "生活靈感",
  },
  {
    seedId: "s-protein-recipe",
    title: "研究一道 15 分鐘搞掂嘅高蛋白快手晚餐食譜",
    description: "搵齊材料清單，平日放工唔使諗食咩又幫到減脂。",
    stat: "VIT",
    rank: "C",
    xp: 30,
    gold: 15,
    staminaCost: 1,
    tag: "減脂補給",
  },
  {
    seedId: "s-desk-reset",
    title: "10 分鐘書檯／背囊 Reset（清走舊單據同雜物）",
    description: "聽日出門口返工會順手好多。",
    stat: "VIT",
    rank: "C",
    xp: 25,
    gold: 12,
    staminaCost: 1,
    tag: "內務整備",
  },
  {
    seedId: "s-message-friend",
    title: "隨意搵一位好耐冇聯絡嘅朋友／屋企人講兩句近況",
    description: "唔使約大局，簡單問候一句已經好暖。",
    stat: "CHA",
    rank: "C",
    xp: 30,
    gold: 15,
    staminaCost: 0,
    tag: "人情連結",
  },
  {
    seedId: "s-wildcard-doc",
    title: "隨機睇一條 15 分鐘冷知識／歷史／科技短片",
    description: "跳出日常演算法，純粹滿足好奇心。",
    stat: "INT",
    rank: "D",
    xp: 20,
    gold: 10,
    staminaCost: 0,
    tag: "奇趣支線",
  },
  {
    seedId: "s-core-10",
    title: "屋企做 10 分鐘核心 Plank + 徒手深蹲",
    description: "唔使去 Gym 都可以維持體能手感。",
    stat: "STR",
    rank: "C",
    xp: 35,
    gold: 18,
    staminaCost: 1,
    tag: "家居訓練",
  },
];

/** Ranks the 4 main stats from most in need of attention (decayed / lowest) to freshest */
function getMostNeededStats(state) {
  return Object.entries(state?.stats || {})
    .map(([key, stat]) => ({ key, info: computeStatStatus(stat) }))
    .sort((a, b) => a.info.remainDays - b.info.remainDays || a.info.effectiveValue - b.info.effectiveValue)
    .map((x) => x.key);
}

/**
 * Generates up to 4 curated in-app Bounty suggestions:
 * - Up to 2 Backlog Awakening picks from unscheduled personal Todoist tasks
 * - Up to 2 Fresh / Serendipity picks (tailored to needed stats + 1 fun wildcard)
 */
export function buildDefaultBounties({ state, collectionTasks = [], dismissedIds = [], seedOffset = 0 }) {
  const dismissed = new Set(dismissedIds);
  const neededStats = getMostNeededStats(state);
  const todayStr = getHKDateStr();
  const dayHash = todayStr.split("-").reduce((acc, n) => acc + Number(n), 0) + seedOffset;

  const bounties = [];

  // 1. Backlog Awakening (from user's existing unscheduled Todoist tasks)
  const backlogCandidates = collectionTasks.filter((t) => !dismissed.has(`backlog-${t.id}`));
  if (backlogCandidates.length) {
    // Prioritize tasks matching the most-needed stat, plus diversity across categories
    const scoredBacklog = backlogCandidates
      .map((t, idx) => {
        const statPriority = neededStats.indexOf(t._rpg?.stat);
        const needBonus = statPriority === 0 ? 30 : statPriority === 1 ? 15 : 0;
        const rot = ((idx + dayHash) % 7) * 2;
        return { task: t, score: needBonus + rot };
      })
      .sort((a, b) => b.score - a.score);

    const usedCategories = new Set();
    for (const item of scoredBacklog) {
      if (bounties.length >= 2) break;
      const cat = item.task._collection?.name || item.task._projectName || "other";
      if (usedCategories.has(cat) && scoredBacklog.length > 2) continue;
      usedCategories.add(cat);
      const t = item.task;
      bounties.push({
        id: `backlog-${t.id}`,
        kind: "backlog",
        existingTaskId: String(t.id),
        title: t.content,
        description: t.description || `來自你嘅「${cat}」無期限清單，今日拎出嚟順手推進！`,
        stat: t._rpg?.stat || "INT",
        rank: t._rpg?.rank || "C",
        xp: t._rpg?.xp || 25,
        gold: t._rpg?.gold || 12,
        staminaCost: t._rpg?.staminaCost ?? 1,
        badge: `喚醒存貨 · ${cat}`,
      });
    }
  }

  // 2. Fresh & Serendipity Suggestions (NOT in Todoist until user clicks Confirm!)
  const freshPool = SERENDIPITY_POOL.filter((s) => !dismissed.has(s.seedId));
  // First pick: match most decayed/needed stat
  const primaryStat = neededStats[0] || "STR";
  const tailored = freshPool.filter((s) => s.stat === primaryStat);
  const firstFresh = tailored.length
    ? tailored[dayHash % tailored.length]
    : freshPool[dayHash % Math.max(1, freshPool.length)];

  if (firstFresh) {
    bounties.push({
      id: firstFresh.seedId,
      kind: "fresh",
      title: firstFresh.title,
      description: firstFresh.description,
      stat: firstFresh.stat,
      rank: firstFresh.rank,
      xp: firstFresh.xp,
      gold: firstFresh.gold,
      staminaCost: firstFresh.staminaCost,
      badge: `公會推薦 · ${firstFresh.tag}`,
    });
  }

  // Second pick: fun wildcard (can be totally unrelated!)
  const wildPool = freshPool.filter((s) => s.seedId !== firstFresh?.seedId);
  const wildcard = wildPool.length ? wildPool[(dayHash * 3 + 2) % wildPool.length] : null;
  if (wildcard) {
    bounties.push({
      id: wildcard.seedId,
      kind: "fresh",
      title: wildcard.title,
      description: wildcard.description,
      stat: wildcard.stat,
      rank: wildcard.rank,
      xp: wildcard.xp,
      gold: wildcard.gold,
      staminaCost: wildcard.staminaCost,
      badge: `奇遇懸賞 · ${wildcard.tag}`,
    });
  }

  return bounties;
}
