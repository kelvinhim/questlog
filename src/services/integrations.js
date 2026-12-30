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

/**
 * Builds full absolute QuestLog Deep Link trigger specs + ready-to-paste Apple Shortcuts AI
 * natural-language setup prompts (covering both Shortcut actions AND Personal Automations).
 */
export function getShortcutTriggerSpecs(aiSchedule = {}) {
  const base =
    typeof window !== "undefined" && window.location?.origin
      ? `${window.location.origin}${window.location.pathname}`
      : "https://kelvinhim.github.io/questlog/";

  const dailyTime = aiSchedule?.dailyDebriefTime || "21:30";

  const gymUrl = `${base}?action=gym_done`;
  const dogUrl = `${base}?action=dog_done`;
  const briefingUrl = `${base}?action=ai_briefing`;
  const customUrl = `${base}?action=custom&title=${encodeURIComponent("洗衫整理")}&stat=VIT&xp=35`;

  return [
    {
      id: "gym_done",
      title: "Gym / 體能訓練完成自動入數",
      subtitle: "Apple Watch / Bevel 體能訓練結束後自動觸發（+65 XP · STR）",
      url: gymUrl,
      aiPrompt: [
        `請幫我喺 Apple 捷徑建立一個名為「QuestLog 體能打卡」嘅捷徑同個人自動化：`,
        `1. 捷徑動作：使用「打開 URL (Open URLs)」打開呢條連結：${gymUrl}`,
        `2. 個人自動化觸發條件：當「體能訓練 (Apple Watch Workout)」結束時（任何體能訓練類型），設為「立即執行 (Run Immediately)」，並執行上面嘅「QuestLog 體能打卡」捷徑。`,
      ].join("\n"),
    },
    {
      id: "dog_done",
      title: "返父母屋企探狗散步打卡",
      subtitle: "抵達父母屋企自動化或一鍵捷徑（+45 XP · CHA）",
      url: dogUrl,
      aiPrompt: [
        `請幫我喺 Apple 捷徑建立一個名為「QuestLog 探狗打卡」嘅捷徑同個人自動化：`,
        `1. 捷徑動作：使用「打開 URL (Open URLs)」打開呢條連結：${dogUrl}`,
        `2. 個人自動化觸發條件：當我「離開／抵達」父母屋企位置時（我可以再手動揀實際地址），觸發執行「QuestLog 探狗打卡」捷徑（亦方便我加落鎖定畫面或主畫面一按打卡）。`,
      ].join("\n"),
    },
    {
      id: "ai_briefing",
      title: `每晚 ${dailyTime} 定時 Gemini AI 戰況覆盤`,
      subtitle: `每日香港時間 ${dailyTime} 自動開啟 QuestLog 執行覆盤與記憶整理`,
      url: briefingUrl,
      aiPrompt: [
        `請幫我喺 Apple 捷徑建立一個名為「QuestLog 每晚 AI 覆盤」嘅捷徑同定時個人自動化：`,
        `1. 捷徑動作：使用「打開 URL (Open URLs)」打開呢條連結：${briefingUrl}`,
        `2. 個人自動化觸發條件：「特定時間 (Time of Day)」每日 ${dailyTime}（重複：每日），設為「立即執行 (Run Immediately)」，並執行上面嘅「QuestLog 每晚 AI 覆盤」捷徑。`,
      ].join("\n"),
    },
    {
      id: "custom",
      title: "自訂任務快捷入數範本",
      subtitle: "一按記低日常習慣（可改 title / stat / xp 參數）",
      url: customUrl,
      aiPrompt: [
        `請幫我喺 Apple 捷徑建立一個名為「QuestLog 快速打卡」嘅捷徑：`,
        `1. 捷徑動作：使用「打開 URL (Open URLs)」打開：${customUrl}`,
        `2. （可選進階）如果你想每次自訂項目，可以加入「詢問輸入」將文字套入 title 參數，再打開 URL。`,
      ].join("\n"),
    },
  ];
}

/** Combines the 3 core automations into one master prompt for Apple Shortcuts AI */
export function getAllShortcutsMasterPrompt(aiSchedule = {}) {
  const specs = getShortcutTriggerSpecs(aiSchedule).slice(0, 3);
  const body = specs
    .map(
      (s, i) =>
        `【自動化 ${i + 1}：${s.title}】\n${s.aiPrompt}`
    )
    .join("\n\n");
  return `請用 Apple 捷徑（Shortcuts）一次過幫我建立以下 3 個 QuestLog 捷徑同對應嘅個人自動化設定：\n\n${body}`;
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
