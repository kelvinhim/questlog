/**
 * RPG Guild Bounty Board (公會微委託建議引擎).
 * Balanced RPG Economy:
 * - 3–5 min ultra-quick micro-quests: +5 to +8 XP / +2 to +4G (0 AP)
 * - 10–15 min light micro-quests: +10 to +15 XP / +5 to +8G (0–1 AP)
 * - Daily Micro-Quest XP Cap: 45 XP / day (HKT) so micro-quests build momentum
 *   without letting players farm tiny tasks to bypass Main Quests or core habits!
 * - Heavy backlog items (movies, full books, essays) are auto-sliced into 5–10 min micro-steps.
 */

import { getHKDateStr } from "../utils/date.js";
import { computeStatStatus } from "./state.js";

export const DAILY_MICRO_XP_CAP = 45;

const MICRO_QUEST_POOL = [
  // === 3–5 分鐘極速微任務 (0 AP · +5 至 +8 XP) ===
  {
    seedId: "m-water-stretch",
    title: "飲一大杯水＋起身轉 2 分鐘肩頸",
    description: "對住螢幕成日，3 分鐘即刻鬆返條頸同上背。",
    stat: "STR",
    rank: "D",
    xp: 5,
    gold: 3,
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
    xp: 6,
    gold: 3,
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
    xp: 5,
    gold: 3,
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
    xp: 8,
    gold: 4,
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
    xp: 5,
    gold: 2,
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
    xp: 8,
    gold: 4,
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
    xp: 6,
    gold: 3,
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
    xp: 6,
    gold: 3,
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
    xp: 6,
    gold: 3,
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
    xp: 5,
    gold: 3,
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
    xp: 8,
    gold: 4,
    staminaCost: 0,
    durationMin: 5,
    tag: "5分鐘進修",
  },

  // === 10–15 分鐘輕量微任務 (0–1 AP · +10 至 +15 XP) ===
  {
    seedId: "m-shoulder-10",
    title: "做 10 分鐘肩關節活動度＋胸椎伸展",
    description: "溫和護肩拉伸，放工做完瞓覺會舒服好多。",
    stat: "STR",
    rank: "C",
    xp: 12,
    gold: 6,
    staminaCost: 0,
    durationMin: 10,
    tag: "10分鐘護肩",
  },
  {
    seedId: "m-squat-plank",
    title: "屋企做 3 組徒手深蹲＋平板支撐（10 分鐘）",
    description: "唔使落街去 Gym，10 分鐘維持體能手感。",
    stat: "STR",
    rank: "C",
    xp: 15,
    gold: 8,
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
    xp: 12,
    gold: 6,
    staminaCost: 0,
    durationMin: 10,
    tag: "10分鐘閱讀",
  },
  {
    seedId: "m-desk-10",
    title: "10 分鐘執好書檯／床頭檯面",
    description: "擺返好充電線同水杯，即刻換個心情。",
    stat: "VIT",
    rank: "C",
    xp: 12,
    gold: 6,
    staminaCost: 0,
    durationMin: 10,
    tag: "10分鐘執屋",
  },
  {
    seedId: "m-fold-laundry",
    title: "順手摺好／收好一轉衫（10 分鐘）",
    description: "播首歌或 Podcast 順手摺完，內務唔積壓。",
    stat: "VIT",
    rank: "C",
    xp: 12,
    gold: 6,
    staminaCost: 0,
    durationMin: 10,
    tag: "10分鐘家務",
  },
  {
    seedId: "m-walk-15",
    title: "落街散步 15 分鐘＋聽 3 首新歌",
    description: "放低工作訊息，出去吸啖空氣轉下腦。",
    stat: "CHA",
    rank: "C",
    xp: 14,
    gold: 7,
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
    xp: 12,
    gold: 6,
    staminaCost: 0,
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
 * Turns heavy backlog items (full movie, whole book, full essay) into a tiny
 * 5–10 min bite-sized micro-step with proportionally small XP (6–12 XP).
 */
function buildMicroSlicedBacklogBounty(task) {
  const catName = task._collection?.name || task._projectName || "";
  const pLower = `${catName} ${task._projectName || ""}`.toLowerCase();
  const title = String(task.content || "").trim();

  if (/film|movie|影劇|動漫|watch/.test(pLower)) {
    return {
      id: `slice-${task.id}`,
      kind: "fresh",
      isMicro: true,
      title: `《${title}》先睇 3 分鐘預告／決定留唔留週末睇`,
      description: `唔使今晚睇晒成套！用 5 分鐘睇下有冇興趣，唔想睇仲可以順手清走。`,
      stat: "CHA",
      rank: "D",
      xp: 6,
      gold: 3,
      staminaCost: 0,
      durationMin: 5,
      badge: "舊清單拆細 · 5分鐘",
    };
  }

  if (/book|read|閱讀|書/.test(pLower)) {
    return {
      id: `slice-${task.id}`,
      kind: "fresh",
      isMicro: true,
      title: `《${title}》只讀 10 分鐘／5 頁即止`,
      description: `將成本書拆成 10 分鐘微任務，輕鬆起手唔會有壓力。`,
      stat: "INT",
      rank: "C",
      xp: 12,
      gold: 6,
      staminaCost: 0,
      durationMin: 10,
      badge: "舊清單拆細 · 10分鐘",
    };
  }

  if (/writing|寫作|靈感/.test(pLower)) {
    return {
      id: `slice-${task.id}`,
      kind: "fresh",
      isMicro: true,
      title: `「${title}」隨手寫 3 句想法碎片（5 分鐘）`,
      description: `唔使寫成篇文，只係趁有感覺留 3 行筆記。`,
      stat: "INT",
      rank: "D",
      xp: 8,
      gold: 4,
      staminaCost: 0,
      durationMin: 5,
      badge: "靈感拆細 · 5分鐘",
    };
  }

  return {
    id: `backlog-${task.id}`,
    kind: "backlog",
    isMicro: true,
    existingTaskId: String(task.id),
    title: task.content,
    description: task.description || `來自「${catName || "個人清單"}」，幾分鐘可以順手處理或決定去留。`,
    stat: task._rpg?.stat || "VIT",
    rank: "D",
    xp: Math.min(12, Math.max(6, Math.round((task._rpg?.xp || 15) * 0.5))),
    gold: 5,
    staminaCost: 0,
    durationMin: 5,
    badge: `順手清存貨 · ${catName || "個人"}`,
  };
}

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
      isMicro: true,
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

  const quickNeeded = ultraQuick.filter((m) => m.stat === neededStats[0] || m.stat === neededStats[1]);
  const q1 = pickOne(quickNeeded.length ? quickNeeded : ultraQuick, 0);
  if (q1) picked.push(q1);
  const q2 = pickOne(ultraQuick, 3);
  if (q2) picked.push(q2);

  const lightNeeded = lightQuests.filter((m) => m.stat === neededStats[0]);
  const q3 = pickOne(lightNeeded.length ? lightNeeded : lightQuests, 1);
  if (q3) picked.push(q3);

  const q4 = pickOne(lightQuests.length ? lightQuests : availablePool, 4);
  if (q4) picked.push(q4);

  const backlogCandidates = collectionTasks.filter(
    (t) => !dismissed.has(`backlog-${t.id}`) && !dismissed.has(`slice-${t.id}`)
  );
  if (backlogCandidates.length) {
    const chosen = backlogCandidates[dayHash % backlogCandidates.length];
    picked.push(buildMicroSlicedBacklogBounty(chosen));
  }

  return picked;
}
