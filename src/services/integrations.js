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
 * Builds full absolute QuestLog Deep Link trigger specs for Apple Shortcuts setup UI.
 */
export function getShortcutTriggerSpecs() {
  const base =
    typeof window !== "undefined" && window.location?.origin
      ? `${window.location.origin}${window.location.pathname}`
      : "https://kelvinhim.github.io/questlog/";

  return [
    {
      id: "gym_done",
      title: "Gym / 體能訓練完成入數",
      subtitle: "配合 Bevel / Apple Watch 體能訓練結束自動化（+65 XP · STR）",
      query: "?action=gym_done",
      url: `${base}?action=gym_done`,
    },
    {
      id: "dog_done",
      title: "返父母屋企探狗散步",
      subtitle: "可綁定「抵達地點」或單手一按捷徑（+45 XP · CHA）",
      query: "?action=dog_done",
      url: `${base}?action=dog_done`,
    },
    {
      id: "ai_briefing",
      title: "每晚定時 Gemini AI 戰況覆盤",
      subtitle: "配合 Apple 捷徑「特定時間 21:30」自動化準時觸發覆盤同整理記憶",
      query: "?action=ai_briefing",
      url: `${base}?action=ai_briefing`,
    },
    {
      id: "custom",
      title: "自訂任務快捷入數範本",
      subtitle: "可自行更改 title / stat (STR/INT/VIT/CHA) / xp 參數",
      query: "?action=custom&title=洗衫整理&stat=VIT&xp=35",
      url: `${base}?action=custom&title=${encodeURIComponent("洗衫整理")}&stat=VIT&xp=35`,
    },
  ];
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
