/**
 * External Apple Ecosystem Integrations:
 * - Day One URL Scheme
 * - Fantastical URL Scheme
 * - Apple Shortcuts / Bevel Deep Links with replay/refresh protection
 */

import { getHKDateStr } from "../utils/date.js";

const REPLAY_GUARD_MS = 60 * 1000;

export function openDayOneEntry(logs) {
  const dateLabel = getHKDateStr();
  const body = logs.length
    ? logs.slice(0, 8).map((l) => `- ${l.text}`).join("\n")
    : "今日有打開 QuestLog 檢查生活進度。";
  const entry = encodeURIComponent(`QuestLog 戰報 (${dateLabel})\n\n${body}`);
  window.location.href = `dayone://post?entry=${entry}&tags=QuestLog`;
}

export function buildFantasticalUrl(sentence) {
  return `x-fantastical3://parse?sentence=${encodeURIComponent(sentence)}&add=1`;
}

/**
 * Processes URL deep links safely ONCE:
 * - Strips query params via history.replaceState immediately so Safari refresh won't double-credit.
 * - Uses sessionStorage timestamp dedupe against rapid duplicate triggers (e.g., iOS PWA relaunch).
 */
export function processDeepLinkOnce(handlers) {
  const params = new URLSearchParams(window.location.search);
  const action = params.get("action");
  if (!action) return null;

  const dedupeKey = `ql_dl_${action}_${params.get("title") || ""}`;
  const lastRun = Number(sessionStorage.getItem(dedupeKey) || 0);
  const now = Date.now();

  // Always strip query params right away so page reloads never replay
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
