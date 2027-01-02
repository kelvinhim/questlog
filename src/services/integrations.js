/**
 * External Apple Ecosystem Integrations:
 * - Day One URL Scheme (sends synthesized natural-day journal text)
 * - Fantastical URL Scheme
 * - Apple Shortcuts / Bevel Deep Links with full runtime URL builders & replay protection
 */

const REPLAY_GUARD_MS = 60 * 1000;

export function openDayOneEntry(entryText) {
  const text = String(entryText || "").trim() || "今日有打開 QuestLog 檢查生活進度。";
  window.location.href = `dayone://post?entry=${encodeURIComponent(text)}&tags=QuestLog`;
}

export function buildFantasticalUrl(sentence) {
  return `x-fantastical3://parse?sentence=${encodeURIComponent(sentence)}&add=1`;
}

import { normalizeBridgeUrl } from "./bridgeSync.js";

/**
 * Builds full QuestLog Shortcut trigger specs + ready-to-paste Apple Shortcuts AI
 * natural-language setup prompts.
 * Uses silent background POST /trigger/queue (NO Safari popup!) so triggers execute cleanly
 * inside the iPhone Home Screen PWA instead of opening an isolated Safari tab.
 */
export function getShortcutTriggerSpecs(aiSchedule = {}, config = {}) {
  const cleanBridge =
    normalizeBridgeUrl(config?.bridgeUrl) || "https://questlog-bridge.YOUR-SUBDOMAIN.workers.dev";
  const cleanToken = String(config?.bridgeToken || "").trim() || "YOUR_BRIDGE_TOKEN";
  const queueEndpoint = `${cleanBridge}/trigger/queue`;
  const dailyTime = aiSchedule?.dailyDebriefTime || "21:30";

  const makeSilentPrompt = ({ name, bodyJson, notifyTitle, notifyBody, triggerDesc }) =>
    [
      `請幫我喺 Apple 捷徑建立一個名為「${name}」嘅靜默背景捷徑同個人自動化（重要：唔好用「打開 URL」，避免彈出 Safari 分頁）：`,
      `1. 動作一「取得 URL 內容 (Get Contents of URL)」：`,
      `   - URL：${queueEndpoint}`,
      `   - 方法 (Method)：POST`,
      `   - 標頭 (Headers)：`,
      `     • Authorization = Bearer ${cleanToken}`,
      `     • Content-Type = application/json`,
      `   - 要求內文 (Request Body)：JSON，內容為 ${bodyJson}`,
      `2. 動作二（可選提醒）「顯示通知 (Show Notification)」：標題「${notifyTitle}」，內文「${notifyBody}」（唔好打開 Safari，等我隨時從主畫面開 QuestLog Web App 就會自動執行！）。`,
      `3. 個人自動化觸發條件：${triggerDesc}`,
    ].join("\n");

  return [
    {
      id: "ai_briefing",
      title: `每晚 ${dailyTime} 靜默排程 AI 戰況覆盤（免開 Safari）`,
      subtitle: `到點背景入隊＋發 iOS 通知；下次從主畫面開 QuestLog 即自動執行覆盤，絕唔彈 Safari！`,
      url: queueEndpoint,
      aiPrompt: makeSilentPrompt({
        name: "QuestLog 每晚 AI 覆盤",
        bodyJson: '{"action":"ai_briefing"}',
        notifyTitle: "QuestLog 晚間 AI 覆盤已就緒",
        notifyBody: "打開主畫面 QuestLog 即自動運行覆盤並整理記憶",
        triggerDesc: `「特定時間 (Time of Day)」每日 ${dailyTime}（重複：每日），設為「立即執行 (Run Immediately)」，並執行「QuestLog 每晚 AI 覆盤」。`,
      }),
    },
    {
      id: "gym_done",
      title: "Gym / 體能訓練完成靜默入數（免開 Safari）",
      subtitle: "Apple Watch 訓練結束後背景入隊（+65 XP · STR），開主畫面 QuestLog 自動領獎",
      url: queueEndpoint,
      aiPrompt: makeSilentPrompt({
        name: "QuestLog 體能打卡",
        bodyJson: '{"action":"gym_done"}',
        notifyTitle: "QuestLog 體能打卡已記錄",
        notifyBody: "+65 XP (STR) 已入隊，打開主畫面 QuestLog 自動結算",
        triggerDesc: `當「體能訓練 (Apple Watch Workout)」結束時（任何體能訓練類型），設為「立即執行 (Run Immediately)」，並執行「QuestLog 體能打卡」。`,
      }),
    },
    {
      id: "dog_done",
      title: "返父母屋企探狗散步靜默打卡（免開 Safari）",
      subtitle: "離開／抵達父母屋企自動背景入數（+45 XP · CHA），鎖機都跑到",
      url: queueEndpoint,
      aiPrompt: makeSilentPrompt({
        name: "QuestLog 探狗打卡",
        bodyJson: '{"action":"dog_done"}',
        notifyTitle: "QuestLog 探狗散步已記錄",
        notifyBody: "+45 XP (CHA) 已入隊，打開主畫面 QuestLog 自動結算",
        triggerDesc: `當我「離開／抵達」父母屋企位置時（我可以再手動揀實際地址），觸發執行「QuestLog 探狗打卡」。`,
      }),
    },
    {
      id: "custom",
      title: "自訂任務靜默快捷入數範本",
      subtitle: "背景 POST 入隊自訂習慣（可改 title / stat / xp），唔會跳轉 Safari",
      url: queueEndpoint,
      aiPrompt: makeSilentPrompt({
        name: "QuestLog 快速打卡",
        bodyJson: '{"action":"custom","title":"洗衫整理","stat":"VIT","xp":35}',
        notifyTitle: "QuestLog 快速打卡已入隊",
        notifyBody: "打開主畫面 QuestLog 自動領取 XP",
        triggerDesc: `加去控制中心或主畫面捷徑一鍵觸發（唔需打開 Safari）。`,
      }),
    },
  ];
}

/** Combines the 3 core automations into one master prompt for Apple Shortcuts AI */
export function getAllShortcutsMasterPrompt(aiSchedule = {}, config = {}) {
  const specs = getShortcutTriggerSpecs(aiSchedule, config).slice(0, 3);
  const body = specs
    .map(
      (s, i) =>
        `【自動化 ${i + 1}：${s.title}】\n${s.aiPrompt}`
    )
    .join("\n\n");
  return `請用 Apple 捷徑（Shortcuts）一次過幫我建立以下 3 個 QuestLog 靜默背景捷徑同對應嘅個人自動化設定（全部用 Get Contents of URL POST，絕對唔好用 Open URLs 彈出 Safari）：\n\n${body}`;
}

export function processDeepLinkOnce(handlers) {
  const params = new URLSearchParams(window.location.search);
  const action = params.get("action");
  if (!action) return null;

  const dedupeKey = `ql_dl_${action}_${params.get("title") || ""}`;
  const lastRun = Number(sessionStorage.getItem(dedupeKey) || 0);
  const now = Date.now();

  const cleanUrl = `${window.location.pathname}${window.location.hash || ""}`;
  try {
    window.history.replaceState({}, document.title, cleanUrl);
  } catch {
    // ignore restricted history environments
  }

  if (now - lastRun < REPLAY_GUARD_MS) {
    return { skipped: true, action };
  }
  sessionStorage.setItem(dedupeKey, String(now));

  if (action === "gym_done") {
    handlers.onReward({
      title: "Bevel / Health 自動回報：完成 Gym 訓練",
      xp: 65,
      gold: 32,
      stat: "STR",
      staminaCost: 2,
      toast: "Gym 訓練已自動入數！+65 XP · STR +2",
    });
    return { handled: true, action };
  }

  if (action === "dog_done") {
    handlers.onReward({
      title: "探完父母屋企隻狗散步",
      xp: 45,
      gold: 22,
      stat: "CHA",
      staminaCost: 1,
      toast: "探狗散步已自動入數！+45 XP · CHA +2",
    });
    return { handled: true, action };
  }

  if (action === "ai_briefing") {
    handlers.onAiBriefing?.();
    return { handled: true, action };
  }

  if (action === "custom") {
    const title = (params.get("title") || "Shortcut 快速回報").slice(0, 80);
    const stat = ["STR", "INT", "VIT", "CHA"].includes(params.get("stat"))
      ? params.get("stat")
      : "VIT";
    const xp = Math.max(10, Math.min(120, Number(params.get("xp")) || 30));
    handlers.onReward({
      title,
      xp,
      gold: Math.round(xp * 0.5),
      stat,
      staminaCost: 1,
      toast: `${title} 已入數！+${xp} XP (${stat})`,
    });
    return { handled: true, action };
  }

  return null;
}
