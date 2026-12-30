/**
 * RPG Guild Bounty Board (公會微委託建議引擎).
 * Focused on bite-sized, low-friction 3–15 minute quick wins that are actually easy
 * to pick up and finish on the spot (especially after an 8pm HK workday).
 * Heavy backlog items (movies, full books, essays) are automatically micro-sliced into
 * tiny 5–15 min bite-sized steps instead of intimidating all-or-nothing commitments!
 */

import { getHKDateStr } from "../utils/date.js";
import { computeStatStatus } from "./state.js";

const MICRO_QUEST_POOL = [
  // === 3–5 分鐘極速微任務 (0 AP · 即做即拎 XP) ===
  {
    seedId: "m-water-stretch",
    title: "飲一大杯水＋起身轉 2 分鐘肩頸",
    description: "對住螢幕成日，3 分鐘即刻鬆返條頸同上背。",
    stat: "STR",
    rank: "D",
    xp: 15,
    gold: 8,
    staminaCost: 0,
    durationMin: 3,
    tag: "3分鐘極速",
  },
  {
    seedId: "m-photo-15",
    title: "清走手機相簿 15 張無用截圖／重複相",
    description: "坐梳化／搭車順手刪，5 分鐘就有清爽成就感。",
    stat: "VIT",
    rank: "D",
    xp: 15,
    gold: 8,
    staminaCost: 0,
    durationMin: 5,
    tag: "5分鐘清障",
  },
  {
    seedId: "m-bag-receipts",
    title: "清走背囊／銀包入面嘅舊單據同雜紙",
    description: "3 分鐘令聽日出門口順手好多。",
    stat: "VIT",
    rank: "D",
    xp: 15,
    gold: 8,
    staminaCost: 0,
    durationMin: 3,
    tag: "3分鐘整理",
  },
  {
    seedId: "m-prep-door",
    title: "將聽日返工／運動要帶嘅嘢預先放喺門口",
    description: "水樽、運動衫或鎖匙擺好，聽朝完全唔使趕。",
    stat: "VIT",
    rank: "D",
    xp: 20,
    gold: 10,
    staminaCost: 0,
    durationMin: 5,
    tag: "5分鐘準備",
  },
  {
    seedId: "m-charge-gear",
    title: "幫手錶、耳機同尿袋檢查並插好電",
    description: "2 分鐘搞掂，防止聽朝出門冇電。",
    stat: "VIT",
    rank: "D",
    xp: 15,
    gold: 8,
    staminaCost: 0,
    durationMin: 3,
    tag: "3分鐘補給",
  },
  {
    seedId: "m-ping-friend",
    title: "搵一位屋企人或朋友 Send 句輕鬆近況問候",
    description: "唔使約大局，簡單一句關心已經維持人情溫度。",
    stat: "CHA",
    rank: "D",
    xp: 20,
    gold: 10,
    staminaCost: 0,
    durationMin: 3,
    tag: "3分鐘連結",
  },
  {
    seedId: "m-bookmark-spot",
    title: "Bookmark 一間未試過嘅餐廳／咖啡店留週末去",
    description: "5 分鐘生活小探索，為放假留一個小期待。",
    stat: "CHA",
    rank: "D",
    xp: 15,
    gold: 10,
    staminaCost: 0,
    durationMin: 5,
    tag: "5分鐘探店",
  },
  {
    seedId: "m-inbox-zero5",
    title: "用 5 分鐘清走 10 封無用推廣 Email／未讀紅點",
    description: "只清 5 分鐘就停，減少數碼雜訊。",
    stat: "INT",
    rank: "D",
    xp: 15,
    gold: 8,
    staminaCost: 0,
    durationMin: 5,
    tag: "5分鐘清箱",
  },
  {
    seedId: "m-3-lines-note",
    title: "隨手記低今日 1 件好笑或值得記住嘅小事",
    description: "寫 2–3 句就夠，順便幫今晚 Day One 儲素材。",
    stat: "CHA",
    rank: "D",
    xp: 15,
    gold: 8,
    staminaCost: 0,
    durationMin: 3,
    tag: "3分鐘隨筆",
  },
  {
    seedId: "m-mufc-clip",
    title: "睇一條 5 分鐘曼聯精華／戰術短片輕鬆下",
    description: "純放鬆小獎勵，充完電再繼續。",
    stat: "CHA",
    rank: "D",
    xp: 15,
    gold: 8,
    staminaCost: 0,
    durationMin: 5,
    tag: "5分鐘放鬆",
  },
  {
    seedId: "m-tool-tip",
    title: "睇一個 5 分鐘新工具／快捷鍵冷知識",
    description: "學 1 個小技巧即收工，輕量補滿 INT 保鮮期。",
    stat: "INT",
    rank: "D",
    xp: 20,
    gold: 10,
    staminaCost: 0,
    durationMin: 5,
    tag: "5分鐘進修",
  },

  // === 10–15 分鐘輕量小任務 (1 AP · 易起手又有感) ===
  {
    seedId: "m-shoulder-10",
    title: "做 10 分鐘肩關節活動度＋胸椎伸展",
    description: "溫和護肩拉伸，放工做完瞓覺會舒服好多。",
    stat: "STR",
    rank: "C",
    xp: 30,
    gold: 15,
    staminaCost: 1,
    durationMin: 10,
    tag: "10分鐘護肩",
  },
  {
    seedId: "m-squat-plank",
    title: "屋企做 3 組徒手深蹲＋平板支撐（10 分鐘）",
    description: "唔使落街去 Gym，10 分鐘維持體能手感。",
    stat: "STR",
    rank: "C",
    xp: 30,
    gold: 15,
    staminaCost: 1,
    durationMin: 10,
    tag: "10分鐘體能",
  },
  {
    seedId: "m-read-5pages",
    title: "臨瞓前讀 10 分鐘書（只需睇 4–5 頁）",
    description: "門檻極低，唔使強迫自己睇晒成章。",
    stat: "INT",
    rank: "C",
    xp: 25,
    gold: 12,
    staminaCost: 1,
    durationMin: 10,
    tag: "10分鐘閱讀",
  },
  {
    seedId: "m-desk-10",
    title: "10 分鐘執好書檯／床頭檯面",
    description: "擺返好充電線同水杯，即刻換個心情。",
    stat: "VIT",
    rank: "C",
    xp: 25,
    gold: 12,
    staminaCost: 1,
    durationMin: 10,
    tag: "10分鐘執屋",
  },
  {
    seedId: "m-fold-laundry",
    title: "順手摺好／收好一轉衫（10 分鐘）",
    description: "播首歌或 Podcast 順手摺完，內務唔積壓。",
    stat: "VIT",
    rank: "C",
    xp: 25,
    gold: 12,
    staminaCost: 1,
    durationMin: 10,
    tag: "10分鐘家務",
  },
  {
    seedId: "m-walk-15",
    title: "落街散步 15 分鐘＋聽 3 首新歌",
    description: "放低工作訊息，出去吸啖空氣轉下腦。",
    stat: "CHA",
    rank: "C",
    xp: 30,
    gold: 15,
    staminaCost: 1,
    durationMin: 15,
    tag: "15分鐘散步",
  },
  {
    seedId: "m-protein-prep",
    title: "準備聽日高蛋白輕食／搵一款 10 分鐘快手減脂菜",
    description: "簡簡單單準備好，減脂唔使靠意志力硬撐。",
    stat: "VIT",
    rank: "C",
    xp: 25,
    gold: 12,
    staminaCost: 1,
    durationMin: 10,
    tag: "10分鐘補給",
  },
];

function getMostNeededStats(state) {
  return Object.entries(state?.stats || {})
    .map(([key, stat]) => ({ key, info: computeStatStatus(stat) }))
    .sort((a, b) => a.info.remainDays - b.info.remainDays || a.info.effectiveValue - b.info.effectiveValue)
    .map((x) => x.key);
}

/**
 * Turns heavy backlog items (full movie, whole book, full writing essay) into a tiny
 * 5–15 minute micro-slice bounty so it never feels intimidating to accept!
 */
function buildMicroSlicedBacklogBounty(task) {
  const catName = task._collection?.name || task._projectName || "";
  const pLower = `${catName} ${task._projectName || ""}`.toLowerCase();
  const title = String(task.content || "").trim();

  if (/film|movie|影劇|動漫|watch/.test(pLower)) {
    return {
      id: `slice-${task.id}`,
      kind: "fresh", // Creates a tiny micro-step rather than forcing the whole 2.5h movie due today
      title: `《${title}》先睇 3 分鐘預告／決定留唔留週末睇`,
      description: `唔使今晚睇晒成套！用 5 分鐘睇下有冇興趣，唔想睇仲可以順手清走。`,
      stat: "CHA",
      rank: "D",
      xp: 15,
      gold: 8,
      staminaCost: 0,
      durationMin: 5,
      badge: "舊清單拆細 · 5分鐘",
    };
  }

  if (/book|read|閱讀|書/.test(pLower)) {
    return {
      id: `slice-${task.id}`,
      kind: "fresh",
      title: `《${title}》只讀 10 分鐘／5 頁即止`,
      description: `將成舊書拆成 10 分鐘微任務，輕鬆起手唔會有壓力。`,
      stat: "INT",
      rank: "C",
      xp: 25,
      gold: 12,
      staminaCost: 1,
      durationMin: 10,
      badge: "舊清單拆細 · 10分鐘",
    };
  }

  if (/writing|寫作|靈感/.test(pLower)) {
    return {
      id: `slice-${task.id}`,
      kind: "fresh",
      title: `「${title}」隨手寫 3 句想法碎片（5 分鐘）`,
      description: `唔使寫成篇文，只係趁有感覺留 3 行筆記。`,
      stat: "INT",
      rank: "D",
      xp: 20,
      gold: 10,
      staminaCost: 0,
      durationMin: 5,
      badge: "靈感拆細 · 5分鐘",
    };
  }

  // Truly quick/small backlog items (shopping/home check) can wake up directly
  return {
    id: `backlog-${task.id}`,
    kind: "backlog",
    existingTaskId: String(task.id),
    title: task.content,
    description: task.description || `來自「${catName || "個人清單"}」，幾分鐘可以順手處理或決定去留。`,
    stat: task._rpg?.stat || "VIT",
    rank: "D",
    xp: Math.min(30, task._rpg?.xp || 20),
    gold: Math.min(15, task._rpg?.gold || 10),
    staminaCost: 0,
    durationMin: 5,
    badge: `順手清存貨 · ${catName || "個人"}`,
  };
}

/**
 * Generates 5 bite-sized, easy-to-finish Guild Bounties:
 * - 2 ultra-quick 3–5 min micro-wins (0 AP, instant dopamine!)
 * - 2 light 10–15 min quests (matching decayed stats + 1 fun wildcard)
 * - At most 1 micro-sliced backlog card (never dumps a whole 3-hour movie or whole book!)
 */
export function buildDefaultBounties({ state, collectionTasks = [], dismissedIds = [], seedOffset = 0 }) {
  const dismissed = new Set(dismissedIds);
  const neededStats = getMostNeededStats(state);
  const todayStr = getHKDateStr();
  const dayHash = todayStr.split("-").reduce((acc, n) => acc + Number(n), 0) + seedOffset * 5;

  const availablePool = MICRO_QUEST_POOL.filter((m) => !dismissed.has(m.seedId));
  const ultraQuick = availablePool.filter((m) => m.durationMin <= 5);
  const lightQuests = availablePool.filter((m) => m.durationMin > 5);

  const picked = [];
  const usedIds = new Set();

  const pickOne = (arr, offset = 0) => {
    const candidates = arr.filter((x) => !usedIds.has(x.seedId));
    if (!candidates.length) return null;
    const item = candidates[(dayHash + offset) % candidates.length];
    usedIds.add(item.seedId);
    return {
      id: item.seedId,
      kind: "fresh",
      title: item.title,
      description: item.description,
      stat: item.stat,
      rank: item.rank,
      xp: item.xp,
      gold: item.gold,
      staminaCost: item.staminaCost,
      durationMin: item.durationMin,
      badge: `微委託 · ${item.tag}`,
    };
  };

  // Slot 1 & 2: Two effortless 3–5 min quick wins (prioritizing needed stats first)
  const quickNeeded = ultraQuick.filter((m) => m.stat === neededStats[0] || m.stat === neededStats[1]);
  const q1 = pickOne(quickNeeded.length ? quickNeeded : ultraQuick, 0);
  if (q1) picked.push(q1);
  const q2 = pickOne(ultraQuick, 3);
  if (q2) picked.push(q2);

  // Slot 3: One 10–15 min quest matching top needed stat
  const lightNeeded = lightQuests.filter((m) => m.stat === neededStats[0]);
  const q3 = pickOne(lightNeeded.length ? lightNeeded : lightQuests, 1);
  if (q3) picked.push(q3);

  // Slot 4: One fun/different 10–15 min or quick wildcard quest
  const q4 = pickOne(lightQuests.length ? lightQuests : availablePool, 4);
  if (q4) picked.push(q4);

  // Slot 5 (Optional max 1): Micro-sliced backlog item so old lists stay approachable!
  const backlogCandidates = collectionTasks.filter(
    (t) => !dismissed.has(`backlog-${t.id}`) && !dismissed.has(`slice-${t.id}`)
  );
  if (backlogCandidates.length) {
    const chosen = backlogCandidates[dayHash % backlogCandidates.length];
    picked.push(buildMicroSlicedBacklogBounty(chosen));
  }

  return picked;
}
