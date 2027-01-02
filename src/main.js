/**
 * QuestLog v4 · 8-Bit Pixel RPG Life OS
 * - Dynamic Emergent Sub-Attributes (auto-evolving from actions)
 * - Natural-Day Day One Journal Synthesizer (local + Gemini AI polish)
 * - Guild Bounty Board (Backlog Awakening + Fresh/Serendipity in-app suggestions -> Todoist on confirm)
 * - Personal RPG Tag Filtering & 2-step manual deletion confirmation for overdue/stale tasks
 * - Interactive Apple Shortcuts setup cards + EMTMENA shared workspace hard protection
 */

import { buildDefaultBounties, DAILY_MICRO_XP_CAP } from "./domain/bountyBoard.js";
import { DEFAULT_OVERDUE_CLEANUP_DAYS, organizeQuests } from "./domain/classifier.js";
import { buildDemoWorkspace } from "./domain/demoData.js";
import {
  calculateSleepDurationHours,
  computeRecommendedWaterMl,
  createDrinkEntry,
  createEmptyHealthDay,
  DRINK_TYPES,
  evaluateHealthXpMilestones,
  mergeHealthLedgerIntoHistory,
  normalizeBodyProfile,
} from "./domain/healthEngine.js";
import {
  applyDungeonCombat,
  buyShopItem,
  computeHeroCombatStats,
  equipInventoryItem,
  RARITIES,
  reforgeEquippedSlot,
  salvageInventoryItem,
  setActiveFamiliar,
} from "./domain/rpgWorld.js";
import { buildTaskFingerprint } from "./domain/scoring.js";
import {
  getNextLevelXp,
  hasAnyConfigSecrets,
  loadConfigFromIdb,
  loadLocalConfig,
  loadLocalState,
  mergeConfigsNonDestructive,
  normalizeState,
  persistLocalConfig,
  persistLocalState,
  requestPersistentStorage,
} from "./domain/state.js";
import { applySubstatReaction } from "./domain/substats.js";
import { getDueScheduledSlot, markSlotCompleted } from "./services/aiScheduler.js";
import {
  ackBridgeTriggers,
  buildAppleHealthShortcutPrompt,
  buildICloudCalendarShortcutPrompt,
  buildWorkAppsScriptCode,
  compileBridgeSnapshot,
  fetchBridgeFeed,
  hasBridgeConfigured,
  testBridgeConnection,
} from "./services/bridgeSync.js";
import { buildLocalNaturalDaySummary, getNaturalDayLogs } from "./services/dayOneSummary.js";
import {
  buildDiagnosticReportText,
  clearDiagnostics,
  getDiagnostics,
  getHealthSnapshot,
  recordDiag,
  setServiceHealth,
  subscribeDiagnostics,
} from "./services/diagnostics.js";
import {
  buildFieldEncounterBounties,
  buildPlaceContextBounties,
  HK_ZONES,
  matchSavedPlace,
  requestCurrentLocation,
  resolveZoneFromCoords,
  SAVED_PLACE_DEFS,
} from "./services/fieldExplorer.js";
import {
  getFirebaseStatus,
  hasDefaultFirebaseConfig,
  initFirebaseService,
  loadCloudConfig,
  loadMainStateFromCloud,
  loadVaultEnvelopeFromCloud,
  saveCloudConfig,
  saveMainStateToCloud,
  saveVaultEnvelopeToCloud,
  toggleGoogleAuth,
} from "./services/firebase.js";
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODEL_OPTIONS,
  generateAiBounties,
  reviewTasksWithAI,
  runScheduledOverviewAndMemoryReview,
  sendCommanderMessage,
  synthesizeDayOneWithAI,
  testGeminiConnection,
} from "./services/gemini.js";
import { getHKCalendarContext } from "./services/hkCalendar.js";
import {
  buildFantasticalUrl,
  getAllShortcutsMasterPrompt,
  getShortcutTriggerSpecs,
  openDayOneEntry,
  processDeepLinkOnce,
} from "./services/integrations.js";
import { fetchManUtdIntel } from "./services/manUtd.js";
import {
  closeTodoistTask,
  createTodoistTask,
  createWorkTodoistTask,
  deleteTodoistTaskRemote,
  rescheduleTodoistTaskByDays,
  rescheduleTodoistTaskToToday,
  syncTodoistWorkspace,
  testTodoistConnection,
} from "./services/todoist.js";
import { decodeSyncBundle, decryptSecrets, encodeSyncBundle, encryptSecrets } from "./services/vault.js";
import { fetchHKWeather } from "./services/weather.js";
import { icon } from "./ui/icons.js";
import { renderBountyBoard, renderQuestLocationBar } from "./ui/renderBounties.js";
import { renderDrinkSubmenuModal, renderHealthDashboardPage, renderHomeHealthCard } from "./ui/renderHealth.js";
import { renderHud } from "./ui/renderHud.js";
import {
  renderCategoryIconSelect,
  renderCategoryModalList,
  renderDiagnosticsPanel,
  renderLogPage,
  renderMemoryInsightsList,
  renderShortcutsSetupCards,
} from "./ui/renderLogAndSettings.js";
import { renderRpgWorldPanel } from "./ui/renderRpgWorld.js";
import { getQuickHabitById, renderStatsPage } from "./ui/renderStats.js";
import { renderQuestBoard } from "./ui/renderTasks.js";
import { renderTopIntel } from "./ui/renderTopIntel.js";
import { escapeHtml, getHKDateStr, getHKDateTimeStr } from "./utils/date.js";

const BOOT_TIMESTAMP = Date.now();
const completingTaskIds = new Set();

let state = loadLocalState();
let config = loadLocalConfig();
let workspace = buildDemoWorkspace();
let todoistStatus = "ok";
let todoistError = "";
let aiReviewing = false;
let aiOverviewRunning = false;
let aiBountiesLoading = false;
let aiDayOneLoading = false;
let fieldScanning = false;
let commanderSending = false;
let fullRefreshing = false;
let acceptingBountyId = null;
let pendingDueSlot = null;
let pendingMatchedTasks = [];
let toastTimer = null;
let lastTapActionKey = "";
let lastTapActionAt = 0;

const liveIntel = {
  calendar: getHKCalendarContext(),
  weather: null,
  weatherLoading: false,
  mufc: null,
  mufcLoading: false,
  bridge: state.bridgeCache ? compileBridgeSnapshot(state.bridgeCache) : null,
  bridgeLoading: false,
};

const uiState = {
  activeTab: "home",
  activeSubtab: "today",
  searchQuery: "",
  statFilter: "ALL",
  typeFilter: "ALL",
  tagFilter: "ALL",
  filtersOpen: false,
  eveningFocus: false,
  activeRpgTab: "dungeon",
  healthRangeDays: 7,
  healthChartMetric: "sleep",
  activeDrinkType: "water",
  backendUnlocked: false,
  bountyExpanded: null, // null = auto (open when today <= 3)
  mufcExpanded: false,
  calendarExpanded: false,
  confirmDeleteId: null,
  groupOpenState: {},
  groupExpandAll: {},
};

const $ = (id) => document.getElementById(id);

function showToast(message, variant = "ok") {
  const el = $("toast");
  if (!el) return;
  const iconName = variant === "err" ? "alert" : variant === "gold" ? "sparkles" : "check";
  el.className = `toast visible ${variant === "err" ? "err" : variant === "gold" ? "gold" : ""}`;
  el.innerHTML = `${icon(iconName)}<span>${escapeHtml(message)}</span>`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove("visible");
  }, 3600);
}

function showErrorBanner(title, detail) {
  const el = $("errorBanner");
  if (!el) return;
  $("errorBannerTitleText").textContent = title;
  $("errorBannerDetail").textContent = detail;
  el.classList.add("visible");
}

function clearErrorBanner() {
  $("errorBanner")?.classList.remove("visible");
}

function setSyncChip(text, mode = "") {
  const chip = $("syncBadge");
  if (!chip) return;
  chip.className = mode ? `status-chip ${mode}` : "status-chip";
  chip.innerHTML = `<span class="status-dot"></span><span>${escapeHtml(text)}</span>`;
}

function getOverdueGraceDays() {
  const n = Number(config.overdueGraceDays);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_OVERDUE_CLEANUP_DAYS;
}

function getOrganizedQuests() {
  return organizeQuests({
    rawTasks: workspace.tasks || [],
    projectsMap: workspace.projectsMap || {},
    sectionsMap: workspace.sectionsMap || {},
    categoryRules: state.categoryRules || [],
    aiTaskCache: state.aiTaskCache || {},
    todayStr: getHKDateStr(),
    overdueGraceDays: getOverdueGraceDays(),
  });
}

function findQuestById(id) {
  const organized = getOrganizedQuests();
  for (const q of organized.all) {
    if (String(q.id) === String(id)) return q;
    for (const sub of q._subtasks || []) {
      if (String(sub.id) === String(id)) return sub;
    }
  }
  return null;
}

function hasGeminiConfigured() {
  return Boolean((config.gemini || "").trim() || (config.geminiProxyUrl || "").trim());
}

function hasTodoistConfigured() {
  return Boolean((config.todoist || "").trim() || (config.todoistProxyUrl || "").trim());
}

function getCurrentBounties(organized) {
  const bState = state.bountyState || {
    dismissedIds: [],
    aiBounties: [],
    fieldBounties: [],
    rerollCount: 0,
  };
  const dismissed = new Set(bState.dismissedIds || []);
  const fieldActive = (bState.fieldBounties || []).filter((b) => !dismissed.has(b.id));
  const defaults = buildDefaultBounties({
    state,
    collectionTasks: organized.buckets.collections || [],
    dismissedIds: bState.dismissedIds || [],
    seedOffset: bState.rerollCount || 0,
  });

  const aiFresh = (bState.aiBounties || []).filter((b) => !dismissed.has(b.id));
  if (aiFresh.length) {
    const slicedOrBacklog = defaults
      .filter((b) => b.kind === "backlog" || String(b.id).startsWith("slice-"))
      .slice(0, 1);
    return [...fieldActive, ...aiFresh.slice(0, 4), ...slicedOrBacklog];
  }
  return [...fieldActive, ...defaults];
}

function appendMemoryInsight(text, source = "AI 學習") {
  const clean = String(text || "").trim();
  if (!clean) return false;
  if (!state.memoryProfile.learnedInsights) state.memoryProfile.learnedInsights = [];
  const exists = state.memoryProfile.learnedInsights.some(
    (i) => i.text.toLowerCase() === clean.toLowerCase()
  );
  if (exists) return false;
  state.memoryProfile.learnedInsights.unshift({
    id: `ins-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    date: getHKDateStr(),
    source,
    text: clean,
  });
  state.memoryProfile.learnedInsights = state.memoryProfile.learnedInsights.slice(0, 25);
  return true;
}

function updateAuthUI() {
  const { initialized, user } = getFirebaseStatus();
  const authBtn = $("authBtn");
  const settingsAuthBtn = $("settingsAuthBtn");
  const accountInfo = $("accountInfo");
  const vaultHint = $("vaultStatusBox");

  if (user) {
    setSyncChip("雲端同步", "ok");
    if (authBtn) authBtn.innerHTML = `${icon("unlock")}<span>登出</span>`;
    if (settingsAuthBtn) settingsAuthBtn.textContent = "登出 Google 帳號";
    if (accountInfo) {
      accountInfo.textContent = `已登入：${user.displayName || user.email}（UID: ${user.uid.slice(0, 8)}...）`;
    }
    if (vaultHint) {
      vaultHint.innerHTML =
        "<strong>個人加密保險庫已就緒</strong>：設定自訂密碼將 Todoist / Gemini API Keys 以 AES-256-GCM 加密同步至你專屬 Firestore，跨 MacBook／iPhone 免重複貼 Key，亦零明文寫入 GitHub。";
    }
  } else {
    setSyncChip(initialized ? "未登入" : "本機模式", initialized ? "warn" : "");
    if (authBtn) authBtn.innerHTML = `${icon("lock")}<span>登入</span>`;
    if (settingsAuthBtn) settingsAuthBtn.textContent = "使用 Google 帳號登入（彈窗·推薦）";
    if (accountInfo) {
      accountInfo.textContent = initialized
        ? "已連接 Firebase，登入 Google 後即可跨裝置同步存檔、記憶庫同加密保險庫。"
        : "目前為本機模式（資料只儲喺此瀏覽器）。";
    }
    if (vaultHint) {
      vaultHint.innerHTML =
        "<strong>跨裝置加密保險庫</strong>：先設定 Firebase 並登入 Google，即可用 AES-256-GCM 加密同步 API Keys，無需部署 Cloudflare Worker。";
    }
  }
}

function renderScheduleBanner() {
  const banner = $("aiScheduleBanner");
  if (!banner) return;
  if (!pendingDueSlot || !hasGeminiConfigured()) {
    banner.classList.remove("visible");
    return;
  }
  $("aiScheduleBannerTitle").textContent = pendingDueSlot.title;
  $("aiScheduleBannerDesc").textContent = pendingDueSlot.description;
  banner.classList.add("visible");
}

function renderTopIntelBar() {
  liveIntel.calendar = getHKCalendarContext();
  renderTopIntel({
    container: $("topIntelBar"),
    calendar: liveIntel.calendar,
    weather: liveIntel.weather,
    weatherLoading: liveIntel.weatherLoading,
    mufc: liveIntel.mufc,
    mufcLoading: liveIntel.mufcLoading,
    mufcExpanded: uiState.mufcExpanded,
    bridgeIntel: liveIntel.bridge,
    bridgeLoading: liveIntel.bridgeLoading,
    bridgeConfigured: hasBridgeConfigured(config),
    calendarExpanded: uiState.calendarExpanded,
  });
}

async function syncStarredEmailsToTodoist(starredEmails = []) {
  if (!starredEmails.length) return 0;
  if (config.autoSyncStarredGmail === false) return 0;
  if (!hasTodoistConfigured() || workspace.isDemo) return 0;

  const existingIds = new Set(state.importedEmailIds || []);
  const existingTaskDescs = (workspace.tasks || []).map((t) => String(t.description || ""));

  const toImport = [];
  for (const em of starredEmails) {
    const tid = String(em.threadId || "").trim();
    if (!tid || existingIds.has(tid)) continue;
    const marker = `[gmail:${tid}]`;
    if (existingTaskDescs.some((d) => d.includes(marker))) {
      existingIds.add(tid);
      continue;
    }
    toImport.push(em);
    if (toImport.length >= 15) break; // safety cap per sync
  }

  let createdCount = 0;
  for (const em of toImport) {
    const tid = String(em.threadId);
    try {
      await createWorkTodoistTask(
        {
          content: `📧 ${em.subject}`.slice(0, 140),
          description: [
            em.from ? `寄件人：${em.from}` : "",
            em.snippet ? `摘要：${em.snippet}` : "",
            em.url ? `唯讀檢視：${em.url}` : "",
            `[gmail:${tid}]`,
          ]
            .filter(Boolean)
            .join("\n"),
          due_date: getHKDateStr(),
          labels: ["work", "gmail"],
          source: "gmail",
          priority: 3,
          workspace,
        },
        config
      );
      existingIds.add(tid);
      createdCount += 1;
    } catch {
      // Stop on error; Diagnostics already recorded the failure
      break;
    }
  }

  if (existingIds.size !== (state.importedEmailIds || []).length) {
    state.importedEmailIds = Array.from(existingIds).slice(-120);
    await saveState();
  }

  if (createdCount > 0) {
    showToast(`已自動同步 ${createdCount} 封星標工作郵件入「💼 工作跟進」(#work)`, "gold");
    await runTodoistSync({ notify: false, triggerAi: false });
  }
  return createdCount;
}

function applyTodayHealthXpIfAny() {
  const todayHK = getHKDateStr();
  const todayRec = state.healthHistory?.[todayHK];
  if (!todayRec) return { totalXp: 0, totalGold: 0, count: 0, leveledUp: false };

  const res = evaluateHealthXpMilestones(
    todayRec,
    state.bodyProfile,
    state.healthXpAwarded || {},
    todayHK
  );
  if (!res.awards.length) return { totalXp: 0, totalGold: 0, count: 0, leveledUp: false };

  if (!state.healthXpAwarded || typeof state.healthXpAwarded !== "object") {
    state.healthXpAwarded = {};
  }
  state.healthXpAwarded[todayHK] = res.nextAwardedKeys;

  let leveledUp = false;
  for (const aw of res.awards) {
    const r = grantRewards({
      xp: aw.xp,
      gold: aw.gold,
      stat: aw.stat,
      staminaCost: 0,
      statBoost: 1,
      logText: `健康達標：${aw.title} (+${aw.xp} XP)`,
      logKind: "health_auto",
      logTitle: aw.title,
      attackBoss: false,
      skipSave: true,
    });
    if (r.leveledUp) leveledUp = true;
  }

  return { totalXp: res.totalXp, totalGold: res.totalGold, count: res.awards.length, leveledUp };
}

async function processQueuedBridgeTriggers(pendingTriggers = []) {
  if (!Array.isArray(pendingTriggers) || !pendingTriggers.length) return { count: 0, runBriefing: false };

  const processedSet = new Set(state.processedTriggerIds || []);
  const ackIds = [];
  let rewardedCount = 0;
  let shouldRunBriefing = false;

  for (const trg of pendingTriggers) {
    const id = String(trg?.id || "").trim();
    if (!id) continue;
    ackIds.push(id);
    if (processedSet.has(id)) continue;
    processedSet.add(id);

    const action = String(trg.action || "").toLowerCase();
    if (action === "gym_done") {
      grantRewards({
        xp: 65,
        gold: 32,
        stat: "STR",
        staminaCost: 2,
        statBoost: 2,
        logText: "捷徑靜默回報：完成 Gym 訓練",
        logKind: "habit",
        logTitle: "完成 Gym 訓練",
        substatEvent: { kind: "habit", title: "完成 Gym 訓練", stat: "STR" },
        skipSave: true,
      });
      rewardedCount += 1;
    } else if (action === "dog_done") {
      grantRewards({
        xp: 45,
        gold: 22,
        stat: "CHA",
        staminaCost: 1,
        statBoost: 2,
        logText: "捷徑靜默回報：探完父母屋企隻狗散步",
        logKind: "habit",
        logTitle: "探狗散步",
        substatEvent: { kind: "habit", title: "探狗散步", stat: "CHA" },
        skipSave: true,
      });
      rewardedCount += 1;
    } else if (action === "custom") {
      const title = String(trg.title || "捷徑靜默打卡").slice(0, 80);
      const stat = ["STR", "INT", "VIT", "CHA"].includes(trg.stat) ? trg.stat : "VIT";
      const xp = Math.max(10, Math.min(120, Number(trg.xp) || 35));
      grantRewards({
        xp,
        gold: Math.round(xp * 0.5),
        stat,
        staminaCost: 1,
        statBoost: 2,
        logText: `捷徑靜默回報：${title}`,
        logKind: "habit",
        logTitle: title,
        substatEvent: { kind: "habit", title, stat },
        skipSave: true,
      });
      rewardedCount += 1;
    } else if (action === "ai_briefing") {
      shouldRunBriefing = true;
    }
  }

  state.processedTriggerIds = Array.from(processedSet).slice(-100);
  if (rewardedCount > 0) {
    await saveState();
  } else if (ackIds.length > 0) {
    persistLocalState(state);
  }

  if (ackIds.length > 0) {
    await ackBridgeTriggers(config, ackIds);
  }

  if (rewardedCount > 0) {
    showToast(`已自動結算 ${rewardedCount} 項 Apple 捷徑背景打卡獎勵！`, "gold");
  }
  if (shouldRunBriefing && hasGeminiConfigured() && !aiOverviewRunning) {
    showToast("收到 Apple 捷徑排程訊號，正在於主畫面 Web App 執行 AI 戰況覆盤...", "gold");
    await runAiOverview(
      { id: "shortcut_briefing", runKey: getHKDateStr(), title: "Shortcut 靜默排程 AI 戰況覆盤" },
      { switchToLog: true }
    );
  }

  return { count: rewardedCount, runBriefing: shouldRunBriefing };
}

async function refreshBridgeSync({ force = false, notify = false } = {}) {
  if (!hasBridgeConfigured(config)) {
    if (notify) {
      showToast("尚未設定 Cloudflare Worker 橋接網址與密鑰", "err");
      switchTab("settings", { subpage: "sync" });
      $("bridgeWizardPanel")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    return null;
  }

  liveIntel.bridgeLoading = true;
  renderTopIntelBar();

  try {
    const result = await fetchBridgeFeed(config, { force });
    liveIntel.bridgeLoading = false;
    if (result?.compiled) {
      liveIntel.bridge = result.compiled;
      let healthXpRes = { totalXp: 0, count: 0, leveledUp: false };
      if (result.raw) {
        state.bridgeCache = {
          updatedAt: result.raw.updatedAt || new Date().toISOString(),
          icloudUpdatedAt: result.raw.icloudUpdatedAt || null,
          workUpdatedAt: result.raw.workUpdatedAt || null,
          healthUpdatedAt: result.raw.healthUpdatedAt || null,
          events: result.raw.events || [],
          starredEmails: result.raw.starredEmails || [],
          healthLedger: Array.isArray(result.raw.healthLedger) ? result.raw.healthLedger.slice(0, 30) : [],
        };
      }
      if (Array.isArray(result.compiled.healthLedger) && result.compiled.healthLedger.length) {
        state.healthHistory = mergeHealthLedgerIntoHistory(
          state.healthHistory || {},
          result.compiled.healthLedger
        );
        healthXpRes = applyTodayHealthXpIfAny();
      }
      if (healthXpRes.count > 0) {
        await saveState();
      } else {
        persistLocalState(state);
        renderAll();
      }

      const imported = await syncStarredEmailsToTodoist(result.compiled.starredEmails || []);
      const triggerRes = await processQueuedBridgeTriggers(result.compiled.pendingTriggers || []);
      if (healthXpRes.count > 0) {
        showToast(
          healthXpRes.leveledUp
            ? `LEVEL UP! 健康達標 +${healthXpRes.totalXp} XP，晉升 LVL ${state.level}`
            : `Apple Health 已同步 · 觸發 ${healthXpRes.count} 項健康獎勵 (+${healthXpRes.totalXp} XP)`,
          "gold"
        );
      } else if (notify && imported === 0 && triggerRes.count === 0 && !triggerRes.runBriefing) {
        const hCount = result.compiled.healthLedger?.length || 0;
        showToast(
          `橋接已同步：今日 ${result.compiled.todayEvents.length} 行程 · ${result.compiled.starredEmails.length} 星標 · ${hCount} 日健康`
        );
      }
    }
    return result?.compiled || null;
  } catch (err) {
    liveIntel.bridgeLoading = false;
    renderTopIntelBar();
    if (notify) {
      showErrorBanner("日曆／健康橋接同步失敗", err.message);
      showToast("橋接同步失敗，請查看診斷中心", "err");
    }
    return null;
  }
}

async function refreshLiveIntel({ force = false, notify = false } = {}) {
  liveIntel.calendar = getHKCalendarContext();
  liveIntel.weatherLoading = true;
  liveIntel.mufcLoading = true;
  renderTopIntelBar();

  const [weatherRes, mufcRes] = await Promise.allSettled([
    fetchHKWeather({ force }),
    fetchManUtdIntel({ force }),
    hasBridgeConfigured(config) ? refreshBridgeSync({ force, notify: false }) : Promise.resolve(null),
  ]);

  liveIntel.weatherLoading = false;
  liveIntel.mufcLoading = false;
  if (weatherRes.status === "fulfilled" && weatherRes.value) {
    liveIntel.weather = weatherRes.value;
  }
  if (mufcRes.status === "fulfilled" && mufcRes.value) {
    liveIntel.mufc = mufcRes.value;
  }
  renderTopIntelBar();
  if (notify) showToast("已更新香港天氣、日曆行程與曼聯賽程");
}

function renderAll() {
  const todayHK = getHKDateStr();
  let rolledOver = false;
  if (state.lastStaminaResetDate !== todayHK) {
    state.stamina = state.maxStamina;
    state.lastStaminaResetDate = todayHK;
    rolledOver = true;
  }
  if (state.lastMicroXpDate !== todayHK) {
    state.dailyMicroXp = 0;
    state.lastMicroXpDate = todayHK;
    rolledOver = true;
  }
  if (!state.bountyState || state.bountyState.date !== todayHK) {
    state.bountyState = {
      date: todayHK,
      dismissedIds: [],
      aiBounties: [],
      fieldBounties: [],
      fieldZone: null,
      rerollCount: 0,
    };
    rolledOver = true;
  }
  if (rolledOver) persistLocalState(state);

  const { user } = getFirebaseStatus();
  const organized = getOrganizedQuests();
  const todayCount = organized.buckets.today.length;
  const workCount = (organized.buckets.work || []).length;
  const overdueCount = organized.buckets.overdue.length;
  const todayLogsCount = (state.logs || []).filter((l) => l.dateStr === todayHK).length;
  const healthUpdatedAt =
    liveIntel.bridge?.healthUpdatedAt || state.bridgeCache?.healthUpdatedAt || null;

  renderTopIntelBar();
  renderHud($("hudCard"), { state, user });
  const homeQuickEl = $("homeQuestOverview");
  if (homeQuickEl) {
    homeQuickEl.innerHTML = `
      <button type="button" class="home-quick-card" data-action="goto-quests-subtab" data-subtab="today">
        <div class="home-quick-top">
          <span>${icon("sword")}今日個人作戰</span>
          <span>進入 →</span>
        </div>
        <div class="home-quick-num">${todayCount}</div>
        <div class="home-quick-sub">${overdueCount > 0 ? `另有 ${overdueCount} 項過期可清理` : "點入即睇任務＋左滑改期"}</div>
      </button>
      <button type="button" class="home-quick-card work" data-action="goto-quests-subtab" data-subtab="work">
        <div class="home-quick-top">
          <span>${icon("briefcase")}工作專區 (#work)</span>
          <span>進入 →</span>
        </div>
        <div class="home-quick-num">${workCount}</div>
        <div class="home-quick-sub">星標郵件＋飛書獨立分區</div>
      </button>
    `;
  }
  renderHomeHealthCard({
    container: $("homeHealthCard"),
    state,
    todayLogsCount,
    healthUpdatedAt,
    bridgeConfigured: hasBridgeConfigured(config),
  });
  renderScheduleBanner();
  renderQuestBoard({
    subtabsEl: $("questSubtabs"),
    tagFilterEl: $("tagFilterBar"),
    boardEl: $("questBoard"),
    organized,
    uiState,
    todoistStatus,
    todoistError,
    isDemo: Boolean(workspace.isDemo),
    bridgeIntel: liveIntel.bridge,
    bridgeConfigured: hasBridgeConfigured(config),
    importedEmailIds: state.importedEmailIds || [],
    overdueGraceDays: getOverdueGraceDays(),
  });

  renderQuestLocationBar({
    container: $("questLocationBar"),
    activeFieldZone: state.bountyState.fieldZone || null,
    isScanningField: fieldScanning,
    savedPlaces: state.savedPlaces || {},
  });

  // Guild Bounty Board (only shown on Today sub-tab)
  const bountySlot = $("bountyBoardSlot");
  if (bountySlot) {
    if (uiState.activeSubtab === "today") {
      const isExpanded =
        uiState.bountyExpanded !== null ? uiState.bountyExpanded : todayCount <= 3;
      renderBountyBoard({
        container: bountySlot,
        bounties: getCurrentBounties(organized),
        todayCount,
        isExpanded,
        isGeneratingAi: aiBountiesLoading,
        acceptingId: acceptingBountyId,
        dailyMicroXp: state.dailyMicroXp || 0,
        dailyMicroXpCap: DAILY_MICRO_XP_CAP,
        activeFieldZone: state.bountyState.fieldZone || null,
        isScanningField: fieldScanning,
      });
    } else {
      bountySlot.innerHTML = "";
    }
  }

  renderRpgWorldPanel({
    container: $("rpgWorldSlot"),
    state,
    activeRpgTab: uiState.activeRpgTab,
  });

  renderHealthDashboardPage({
    container: $("healthDashboardSlot"),
    state,
    uiState,
    healthUpdatedAt,
    bridgeConfigured: hasBridgeConfigured(config),
  });

  renderSavedPlacesPanel();
  renderBackendSummary();

  renderStatsPage({
    statsListEl: $("statsList"),
    substatsListEl: $("substatsList"),
    quickHabitsEl: $("quickHabitsGrid"),
    activityHeatmapEl: $("activityHeatmap"),
    activityStreakEl: $("activityStreakLabel"),
    exploredZonesEl: $("exploredZonesList"),
    exploredZonesCountEl: $("exploredZonesCount"),
    state,
  });

  // Sync Collapsible Filter Drawer & Evening Focus Toggle UI
  const activeFilterCount =
    (uiState.searchQuery ? 1 : 0) +
    (uiState.statFilter !== "ALL" ? 1 : 0) +
    (uiState.typeFilter !== "ALL" ? 1 : 0) +
    (uiState.tagFilter !== "ALL" ? 1 : 0);
  const drawerEl = $("filterDrawer");
  if (drawerEl) {
    drawerEl.classList.toggle("filter-drawer-hidden", !(uiState.filtersOpen || activeFilterCount > 0));
  }
  const filterBtn = $("filterToggleBtn");
  if (filterBtn) {
    filterBtn.setAttribute("aria-expanded", uiState.filtersOpen || activeFilterCount > 0 ? "true" : "false");
    filterBtn.classList.toggle("btn-focus-active", activeFilterCount > 0);
    filterBtn.innerHTML = `${icon("filter")}<span>${activeFilterCount > 0 ? `篩選(${activeFilterCount})` : "篩選"}</span>`;
  }
  const focusBtn = $("eveningFocusBtn");
  if (focusBtn) {
    focusBtn.classList.toggle("btn-focus-active", uiState.eveningFocus);
    focusBtn.innerHTML = `${icon("moon")}<span>${uiState.eveningFocus ? "極簡中" : "極簡"}</span>`;
  }
  const refreshBtn = $("topRefreshBtn");
  if (refreshBtn) {
    refreshBtn.disabled = fullRefreshing;
    refreshBtn.innerHTML = `${icon("refresh", fullRefreshing ? "spin" : "")}`;
  }

  renderLogPage({
    aiBriefingsEl: $("aiBriefingsList"),
    dayOneDraftEl: $("dayOneDraft"),
    dayOneMetaEl: $("dayOneMeta"),
    logListEl: $("logList"),
    overdueAuditEl: $("overdueAuditList"),
    state,
    overdueTasks: organized.buckets.overdue,
    staleTasks: organized.buckets.stale,
    confirmDeleteId: uiState.confirmDeleteId,
  });

  // Update AI button loading states
  const aiBtn = $("aiReviewBtn");
  if (aiBtn) {
    aiBtn.disabled = aiReviewing;
    aiBtn.innerHTML = aiReviewing
      ? `${icon("refresh", "spin")}<span>評級中</span>`
      : `${icon("sparkles")}<span>AI 評級</span>`;
  }

  const dayOneAiBtn = $("dayOneAiBtn");
  if (dayOneAiBtn) {
    dayOneAiBtn.disabled = aiDayOneLoading;
    dayOneAiBtn.innerHTML = aiDayOneLoading
      ? `${icon("refresh", "spin")}<span>整理中...</span>`
      : `${icon("sparkles")}<span>AI 潤飾自然日總結</span>`;
  }

  document.querySelectorAll('[data-action="run-ai-overview"]').forEach((btn) => {
    btn.disabled = aiOverviewRunning;
    btn.innerHTML = aiOverviewRunning
      ? `${icon("refresh", "spin")}<span>覆盤分析中...</span>`
      : `${icon("bot")}<span>立即 AI 戰況覆盤</span>`;
  });

  const demoTag = $("demoModeTag");
  if (demoTag) demoTag.style.display = workspace.isDemo ? "inline-flex" : "none";

  const shieldTag = $("shieldModeTag");
  if (shieldTag) {
    const protectedCount = Number(workspace.protectedTaskCount || 0);
    if (!workspace.isDemo && protectedCount > 0) {
      shieldTag.style.display = "inline-flex";
      shieldTag.innerHTML = `${icon("shield")}<span>已保護 ${protectedCount} 共享</span>`;
    } else {
      shieldTag.style.display = "none";
    }
  }

  const mp = state.memoryProfile || {};
  const setIfIdle = (id, val) => {
    const el = $(id);
    if (el && document.activeElement !== el) el.value = val || "";
  };
  setIfIdle("memRoutines", mp.routines);
  setIfIdle("memHabits", mp.habitsAndGoals);
  setIfIdle("memPreferences", mp.preferences);
  setIfIdle("memFocus", mp.recentFocus);
  renderMemoryInsightsList($("memInsightsList"), mp.learnedInsights || []);
  renderCategoryModalList($("categoryRulesList"), state.categoryRules || []);
  renderShortcutsSetupCards($("shortcutsSetupList"), state.aiSchedule, config);
}

function renderSavedPlacesPanel() {
  const container = $("savedPlacesList");
  if (!container) return;
  const places = state.savedPlaces || {};

  container.innerHTML = SAVED_PLACE_DEFS.map((def) => {
    const cfg = places[def.key] || {};
    const isSet = typeof cfg.lat === "number" && typeof cfg.lng === "number";
    const radius = Number(cfg.radiusM) || 250;
    const statusText = isSet
      ? `已定位${cfg.zoneLabel ? ` · ${cfg.zoneLabel}` : ""} (±${radius}m)`
      : "尚未定位";

    return `
      <div class="saved-place-row ${isSet ? "configured" : ""}">
        <div class="saved-place-top">
          <span class="saved-place-name">${icon(def.icon)}<span>${escapeHtml(def.name)}</span></span>
          <span class="saved-place-meta">${escapeHtml(statusText)}</span>
        </div>
        <div class="saved-place-hint">${escapeHtml(def.hint)}</div>
        <div class="saved-place-controls">
          <button type="button" class="btn btn-primary btn-sm" data-action="set-place-gps" data-place-key="${def.key}" ${fieldScanning ? "disabled" : ""}>
            ${icon("pin")}<span>用目前位置設為${escapeHtml(def.name)}</span>
          </button>
          <select class="saved-place-radius" data-place-radius="${def.key}" aria-label="${escapeHtml(def.name)}識別半徑">
            <option value="150" ${radius === 150 ? "selected" : ""}>半徑 150m</option>
            <option value="250" ${radius === 250 ? "selected" : ""}>半徑 250m</option>
            <option value="400" ${radius === 400 ? "selected" : ""}>半徑 400m</option>
          </select>
          ${
            isSet
              ? `<button type="button" class="btn btn-secondary btn-sm" data-action="clear-place" data-place-key="${def.key}">清除</button>`
              : ""
          }
        </div>
      </div>`;
  }).join("");
}

function renderBackendSummary() {
  const grid = $("backendSummaryGrid");
  const drawer = $("backendConfigDrawer");
  const badge = $("backendLockBadge");
  const toggleBtn = $("toggleBackendLockBtn");
  const { initialized, user } = getFirebaseStatus();

  const fbSet = Boolean((config.firebase || "").trim()) || hasDefaultFirebaseConfig();
  const tdSet = hasTodoistConfigured();
  const gmSet = hasGeminiConfigured();
  const brSet = hasBridgeConfigured(config);
  const anyConfigured = fbSet || tdSet || gmSet || brSet;

  if (grid) {
    grid.innerHTML = `
      <div class="backend-status-card ${fbSet ? "ok" : ""}">
        <span class="backend-status-title">Firebase</span>
        <span class="backend-status-state">${fbSet ? (user ? "已同步" : initialized ? "已連線" : "已就緒") : "未設定"}</span>
        <span class="backend-status-sub">${fbSet ? (user ? "雲端鎖定中" : hasDefaultFirebaseConfig() ? "預設專案已內建" : "待 Google 登入") : "本機存檔模式"}</span>
      </div>
      <div class="backend-status-card ${tdSet ? "ok" : ""}">
        <span class="backend-status-title">Todoist v1</span>
        <span class="backend-status-state">${tdSet ? "已設定" : "示範模式"}</span>
        <span class="backend-status-sub">${tdSet ? "共享保護已開啟" : "未填 API Token"}</span>
      </div>
      <div class="backend-status-card ${gmSet ? "ok" : ""}">
        <span class="backend-status-title">Gemini AI</span>
        <span class="backend-status-state">${gmSet ? "已設定" : "未設定"}</span>
        <span class="backend-status-sub">${escapeHtml(config.geminiModel || DEFAULT_GEMINI_MODEL)}</span>
      </div>
      <div class="backend-status-card ${brSet ? "ok" : ""}">
        <span class="backend-status-title">日曆／星標橋接</span>
        <span class="backend-status-state">${brSet ? "已連接" : "未設定"}</span>
        <span class="backend-status-sub">${brSet ? "100% 唯讀同步" : "可接 Cloudflare"}</span>
      </div>
    `;
  }

  if (drawer) {
    drawer.classList.toggle("backend-drawer-hidden", !uiState.backendUnlocked);
  }
  if (badge) {
    badge.textContent = uiState.backendUnlocked ? "解鎖編輯中" : anyConfigured ? "已設定並鎖定" : "已鎖定（按下方開始設定）";
  }
  if (toggleBtn) {
    toggleBtn.innerHTML = uiState.backendUnlocked
      ? `${icon("lock")}<span>鎖定並收起後台設定</span>`
      : `${icon("unlock")}<span>${anyConfigured ? "解鎖並修改 API / Firebase 設定" : "打開後台初次設定（API / Firebase）"}</span>`;
  }
}

async function saveState() {
  persistLocalState(state);
  renderAll();
  const { user } = getFirebaseStatus();
  if (user) {
    try {
      await saveMainStateToCloud(state);
      setSyncChip("雲端同步", "ok");
    } catch (err) {
      setSyncChip("同步失敗", "err");
      showErrorBanner("雲端存檔同步失敗", err.message);
    }
  }
}

function grantRewards({
  xp = 25,
  gold = 12,
  stat = null,
  staminaCost = 1,
  statBoost = 1,
  logText = "",
  logKind = "quest_complete",
  logTitle = "",
  substatEvent = null,
  attackBoss = true,
  skipSave = false,
}) {
  const todayHK = getHKDateStr();
  const combat = state.rpgWorld ? computeHeroCombatStats(state.rpgWorld, state.level) : { goldBonusPct: 0 };
  const finalGold = Math.max(0, Math.round(gold * (1 + (combat.goldBonusPct || 0) / 100)));

  if (logText) {
    state.logs.unshift({
      time: getHKDateTimeStr(),
      dateStr: todayHK,
      kind: logKind,
      title: logTitle || logText,
      stat: stat || null,
      xp: Math.max(0, Math.round(xp)),
      text: logText,
    });
    state.logs = state.logs.slice(0, 100);
  }

  state.xp += Math.max(0, Math.round(xp));
  state.gold += finalGold;

  const wasEmptyStamina = state.stamina <= 0;
  const wasLowStamina = state.stamina <= 2;
  state.stamina = Math.max(0, state.stamina - Math.max(0, staminaCost));

  if (stat && state.stats[stat]) {
    state.stats[stat].value = Math.min(100, state.stats[stat].value + statBoost);
    state.stats[stat].lastDone = new Date().toISOString();
  }

  // Launch Pure-Fantasy Dungeon Combat (Hero attack + Monster counter-attack + Loot drops)
  let bossResult = null;
  if (attackBoss && state.rpgWorld && (logKind === "quest_complete" || logKind === "habit")) {
    bossResult = applyDungeonCombat(state.rpgWorld, {
      xp: Math.max(8, xp),
      stat,
      heroLevel: state.level,
    });
    if (bossResult.defeated && bossResult.bonusGold > 0) {
      state.gold += bossResult.bonusGold;
      const lootTxt = bossResult.droppedLoot
        ? ` · 掉落【${RARITIES[bossResult.droppedLoot.rarity].label}】${bossResult.droppedLoot.name}`
        : "";
      state.logs.unshift({
        time: getHKDateTimeStr(),
        dateStr: todayHK,
        kind: "boss_slay",
        title: `擊倒怪物：${bossResult.defeatedName}`,
        stat,
        xp: 0,
        text: `擊倒「${bossResult.defeatedName}」(+${bossResult.bonusGold}G)${lootTxt}`,
      });
      state.logs = state.logs.slice(0, 100);
    }
  }

  // Dynamic Sub-Attributes react organically to behavior
  let substatChanges = [];
  if (substatEvent) {
    substatChanges = applySubstatReaction(state.substats, {
      ...substatEvent,
      stat,
      wasLowStamina,
    });
  }

  let leveledUp = false;
  while (state.xp >= getNextLevelXp(state.level)) {
    state.xp -= getNextLevelXp(state.level);
    state.level += 1;
    leveledUp = true;
  }

  if (!skipSave) saveState();
  return { leveledUp, wasEmptyStamina, substatChanges, bossResult, finalGold };
}

const TAB_TITLES = {
  home: "今日總覽",
  today: "任務作戰板",
  stats: "角色與冒險",
  log: "戰報與日誌",
  settings: "系統設定",
};

function switchSubpage(group, subpage) {
  if (!group || !subpage) return;
  document
    .querySelectorAll(`.page-seg-btn[data-group="${CSS.escape(group)}"]`)
    .forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.subpage === subpage);
    });
  document
    .querySelectorAll(`.subpage-section[data-subpage-group="${CSS.escape(group)}"]`)
    .forEach((sec) => {
      sec.classList.toggle("active", sec.dataset.subpage === subpage);
    });
}

function switchTab(tabName, { subpage = null } = {}) {
  uiState.activeTab = tabName;
  closeAllSwipedQuests();
  document.querySelectorAll(".page").forEach((p) => {
    p.classList.toggle("active", p.id === `page-${tabName}`);
  });
  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tabName);
  });
  const subEl = $("topbarPageSub");
  if (subEl && TAB_TITLES[tabName]) {
    subEl.textContent = TAB_TITLES[tabName];
  }
  if (subpage) {
    switchSubpage(tabName, subpage);
  }
  window.scrollTo(0, 0);
}

// ==========================================
// Todoist Sync & Personal Task Actions
// ==========================================
async function runTodoistSync({ notify = false, triggerAi = true } = {}) {
  if (!hasTodoistConfigured()) {
    workspace = buildDemoWorkspace();
    todoistStatus = "ok";
    todoistError = "";
    setServiceHealth("todoist", "idle", "示範任務模式");
    renderAll();
    if (notify) showToast("目前未填 Todoist Token，顯示示範委託");
    return;
  }

  todoistStatus = "loading";
  renderAll();

  try {
    const synced = await syncTodoistWorkspace(config);
    if (synced) {
      workspace = { ...synced, isDemo: false };
      todoistStatus = "ok";
      todoistError = "";
      renderAll();
      if (notify) {
        const shieldTxt = synced.protectedTaskCount
          ? `（已保護跳過 ${synced.protectedTaskCount} 項共享）`
          : "";
        showToast(`已同步 ${synced.tasks.length} 項個人任務${shieldTxt}`);
      }

      if (triggerAi && config.autoAiReview !== false && hasGeminiConfigured()) {
        runAiTaskReview({ silentIfAllCached: true });
      }
    }
  } catch (err) {
    todoistStatus = "err";
    todoistError = err.message;
    renderAll();
    showErrorBanner("Todoist 同步失敗", err.message);
    if (notify) showToast("Todoist 同步失敗", "err");
  }
}

async function handleCompleteTask(taskId, { silent = false, skipSave = false } = {}) {
  const key = String(taskId);
  if (completingTaskIds.has(key)) return null;
  const quest = findQuestById(key);
  if (!quest) return null;

  completingTaskIds.add(key);
  const cardEl = document.querySelector(`[data-quest-id="${CSS.escape(key)}"]`);
  if (cardEl) cardEl.classList.add("completing");

  try {
    await closeTodoistTask(key, config);
  } catch (err) {
    completingTaskIds.delete(key);
    if (cardEl) cardEl.classList.remove("completing");
    if (!silent) {
      showErrorBanner("完成任務同步失敗", err.message);
      showToast("未能同步完成狀態", "err");
    }
    return null;
  }

  try {
    workspace.tasks = workspace.tasks.filter((t) => String(t.id) !== key);
    const rpg = quest._rpg;
    const labels = quest.labels || [];
    const isField = Boolean(rpg.isFieldQuest) || labels.some((l) => /^field$/i.test(l));
    const isMicro = !isField && (Boolean(rpg.isMicro) || labels.some((l) => /^micro$/i.test(l)));

    let awardedXp = rpg.xp;
    let microCapHit = false;
    if (isMicro) {
      const todayHK = getHKDateStr();
      if (state.lastMicroXpDate !== todayHK) {
        state.dailyMicroXp = 0;
        state.lastMicroXpDate = todayHK;
      }
      const remaining = Math.max(0, DAILY_MICRO_XP_CAP - (state.dailyMicroXp || 0));
      awardedXp = Math.min(rpg.xp, remaining);
      state.dailyMicroXp = (state.dailyMicroXp || 0) + awardedXp;
      microCapHit = awardedXp < rpg.xp;
    }

    const res = grantRewards({
      xp: awardedXp,
      gold: rpg.gold,
      stat: rpg.stat,
      staminaCost: rpg.staminaCost,
      statBoost: rpg.rank === "S" || rpg.rank === "A" ? 2 : 1,
      logText: `完成 [${rpg.rank}/${rpg.stat}] ${quest.content} (+${awardedXp} XP${microCapHit ? " · 今日微委託上限已滿" : ""})`,
      logKind: "quest_complete",
      logTitle: quest.content,
      skipSave,
      substatEvent: {
        kind: "quest_complete",
        title: quest.content,
        description: quest.description,
        projectName: quest._projectName,
        rank: rpg.rank,
        questType: rpg.questType,
        isRecurring: Boolean(quest.due?.is_recurring),
        fromBounty: labels.includes("bounty") || isMicro || isField,
      },
    });

    if (!silent) {
      const subHint = res.substatChanges.length
        ? ` · ${res.substatChanges[0].label}${res.substatChanges[0].delta > 0 ? `+${res.substatChanges[0].delta}` : res.substatChanges[0].delta}`
        : "";
      const c = res.bossResult;
      let combatHint = "";
      if (c?.defeated) {
        const dropMsg = c.droppedLoot ? ` · 掉【${RARITIES[c.droppedLoot.rarity].label}】${c.droppedLoot.name}` : "";
        combatHint = ` · 擊倒${c.defeatedName} +${c.bonusGold}G${dropMsg}`;
      } else if (c?.heroRetreated) {
        combatHint = ` · 英雄血量歸零已撤退，記得買藥水！`;
      } else if (c?.damage) {
        combatHint = ` · 造成 -${c.damage} HP${c.takenDmg ? ` / 受反擊 -${c.takenDmg}` : ""}`;
      }

      if (res.leveledUp) {
        showToast(`LEVEL UP! 晉升 LVL ${state.level}${combatHint}${subHint}`, "gold");
      } else if (c?.defeated) {
        showToast(`+${awardedXp} XP${combatHint}`, "gold");
      } else if (microCapHit) {
        showToast(
          `微委託完成（+${awardedXp} XP · 今日上限 ${DAILY_MICRO_XP_CAP}/${DAILY_MICRO_XP_CAP} 已滿）${combatHint}`,
          "gold"
        );
      } else {
        showToast(`QUEST CLEAR! +${awardedXp} XP (${rpg.stat})${combatHint}${subHint}`);
      }
    }

    return {
      quest,
      awardedXp,
      finalGold: res.finalGold,
      leveledUp: res.leveledUp,
      bossResult: res.bossResult,
    };
  } finally {
    completingTaskIds.delete(key);
  }
}

async function handleDeleteTask(taskId, { skipConfirm = false } = {}) {
  const quest = findQuestById(taskId);
  if (!quest) return;

  // 2-step manual confirmation for inline Cleanup buttons; swipe-left already serves as step 1
  if (!skipConfirm && uiState.confirmDeleteId !== String(taskId)) {
    uiState.confirmDeleteId = String(taskId);
    renderAll();
    showToast("再按一次「確認刪除」先會永久移除", "gold");
    return;
  }

  uiState.confirmDeleteId = null;
  const wrapEl = document.querySelector(`.quest-swipe-wrap[data-swipe-id="${CSS.escape(String(taskId))}"]`);
  wrapEl?.classList.add("deleting");

  try {
    await deleteTodoistTaskRemote(taskId, config);
    workspace.tasks = workspace.tasks.filter((t) => String(t.id) !== String(taskId));
    const changes = applySubstatReaction(state.substats, {
      kind: "delete_task",
      title: quest.content,
    });
    state.logs.unshift({
      time: getHKDateTimeStr(),
      dateStr: getHKDateStr(),
      kind: "cleanup",
      title: quest.content,
      text: `${skipConfirm ? "左滑刪除無關任務" : "手動清理過時任務"}：${quest.content}`,
    });
    await saveState();
    const subHint = changes.length ? ` · ${changes[0].label}+${changes[0].delta}` : "";
    showToast(`已刪除任務：${quest.content.slice(0, 22)}${subHint}`);
  } catch (err) {
    wrapEl?.classList.remove("deleting");
    showErrorBanner("刪除任務失敗", err.message);
    showToast("刪除失敗", "err");
  }
}

async function handleRescheduleToday(taskId) {
  const quest = findQuestById(taskId);
  if (!quest) return;
  uiState.confirmDeleteId = null;
  try {
    await rescheduleTodoistTaskToToday(taskId, config);
    const todayStr = getHKDateStr();
    workspace.tasks = workspace.tasks.map((t) =>
      String(t.id) === String(taskId) ? { ...t, due: { ...(t.due || {}), date: todayStr } } : t
    );
    applySubstatReaction(state.substats, { kind: "reschedule_today", title: quest.content });
    await saveState();
    showToast("已改期至今日作戰");
  } catch (err) {
    showErrorBanner("改期失敗", err.message);
    showToast("改期失敗", "err");
  }
}

async function handleDelayTask(taskId, days = 1) {
  const quest = findQuestById(taskId);
  if (!quest) return;
  const shiftDays = Math.max(1, Math.min(7, Number(days) || 1));
  closeAllSwipedQuests();
  try {
    const res = await rescheduleTodoistTaskByDays(taskId, quest._dueDate, shiftDays, config);
    const nextDate = res?.targetDate || res?.due?.date || getHKDateStr();
    workspace.tasks = workspace.tasks.map((t) =>
      String(t.id) === String(taskId)
        ? { ...t, due: { ...(t.due || {}), date: nextDate } }
        : t
    );
    renderAll();
    showToast(`已順延 +${shiftDays} 日至 ${nextDate}：${quest.content.slice(0, 18)}`, "gold");
  } catch (err) {
    showErrorBanner("任務順延失敗", err.message);
    showToast("順延失敗", "err");
  }
}

// ==========================================
// Guild Bounty Board & Outdoor Field Explorer Actions
// ==========================================
async function handleAcceptBounty(bountyId) {
  const organized = getOrganizedQuests();
  const bounties = getCurrentBounties(organized);
  const bounty = bounties.find((b) => b.id === bountyId);
  if (!bounty) return;

  acceptingBountyId = bountyId;
  renderAll();

  try {
    const todayHK = getHKDateStr();
    const bountyLabels = [bounty.stat];
    if (bounty.isFieldQuest) bountyLabels.push("field");
    else if (bounty.isMicro) bountyLabels.push("micro");

    if (bounty.kind === "backlog" && bounty.existingTaskId) {
      await rescheduleTodoistTaskToToday(bounty.existingTaskId, config);
      workspace.tasks = workspace.tasks.map((t) =>
        String(t.id) === String(bounty.existingTaskId)
          ? { ...t, due: { ...(t.due || {}), date: todayHK } }
          : t
      );
      showToast(`已接取存貨委託去今日作戰：${bounty.title}`, "gold");
    } else {
      // Fresh bounty: ONLY creates a real Todoist task NOW after user confirms!
      if (hasTodoistConfigured()) {
        const created = await createTodoistTask(
          {
            content: bounty.title,
            description: bounty.description || "",
            due_date: todayHK,
            labels: bountyLabels,
          },
          config
        );
        workspace.tasks.unshift(created);
        showToast(`已確認接取並寫入 Todoist：${bounty.title}`, "gold");
      } else {
        workspace.tasks.unshift({
          id: `demo-bounty-${Date.now().toString(36)}`,
          content: bounty.title,
          description: bounty.description || "",
          priority: 1,
          labels: [...bountyLabels, "bounty"],
          due: { date: todayHK },
        });
        showToast(`已接取委託（示範模式）：${bounty.title}`, "gold");
      }
    }

    state.bountyState.dismissedIds = [
      ...(state.bountyState.dismissedIds || []),
      bounty.id,
    ];
    await saveState();
  } catch (err) {
    showErrorBanner("接取公會委託失敗", err.message);
    showToast("寫入 Todoist 失敗", "err");
  } finally {
    acceptingBountyId = null;
    renderAll();
  }
}

async function handleGenerateAiBounties() {
  if (!hasGeminiConfigured()) {
    showToast("請先喺「系統」填寫 Gemini API Key", "err");
    switchTab("settings");
    return;
  }
  aiBountiesLoading = true;
  renderAll();
  try {
    const organized = getOrganizedQuests();
    const generated = await generateAiBounties({
      state,
      collectionTasks: organized.buckets.collections || [],
      config,
      liveIntel,
      fieldZone: state.bountyState?.fieldZone || null,
    });
    state.bountyState.aiBounties = generated;
    uiState.bountyExpanded = true;
    await saveState();
    showToast(`公會發布咗 ${generated.length} 張全新個人化微委託！`, "gold");
  } catch (err) {
    showErrorBanner("AI 公會委託生成失敗", err.message);
    showToast("AI 靈感生成失敗", "err");
  } finally {
    aiBountiesLoading = false;
    renderAll();
  }
}

async function handleScanFieldArea() {
  fieldScanning = true;
  uiState.bountyExpanded = true;
  renderAll();

  try {
    const coords = await requestCurrentLocation();
    const todayHK = getHKDateStr();

    // 1. Check Personal Saved Places FIRST (Home / Parents' Home / Office)
    // -> Never trigger Outdoor Exploration or World Codex when at routine places!
    const matchedPlace = matchSavedPlace(coords.lat, coords.lng, state.savedPlaces);
    if (matchedPlace) {
      const placeQuests = buildPlaceContextBounties(matchedPlace.key, {
        weather: liveIntel.weather,
        seedOffset: state.bountyState?.rerollCount || 0,
      });
      state.bountyState.fieldZone = {
        id: `place-${matchedPlace.key}`,
        isSavedPlace: true,
        placeKey: matchedPlace.key,
        name: matchedPlace.name,
        icon: matchedPlace.icon,
        district: matchedPlace.zoneLabel || "",
        date: todayHK,
        viaGps: true,
      };
      state.bountyState.fieldBounties = placeQuests;
      state.bountyState.dismissedIds = (state.bountyState.dismissedIds || []).filter(
        (id) => !String(id).startsWith(`place-${matchedPlace.key}-`)
      );
      state.lastFieldZone = { ...state.bountyState.fieldZone };
      await saveState();
      recordDiag({
        source: "Location Context",
        ok: true,
        summary: `識別到常用地點「${matchedPlace.name}」（距離 ${matchedPlace.distanceM}m），已略過室外探索`,
      });
      showToast(`偵測到你喺【${matchedPlace.name}】· 已略過室外探索，改出 ${placeQuests.length} 張專屬委託！`, "gold");
      return;
    }

    // 2. Otherwise, genuinely exploring outdoors -> HK 19-zone / Overseas Field Exploration
    const zone = resolveZoneFromCoords(coords.lat, coords.lng);
    const encounters = buildFieldEncounterBounties(zone, { weather: liveIntel.weather });

    state.bountyState.fieldZone = {
      id: zone.id,
      isSavedPlace: false,
      name: zone.name,
      district: zone.district,
      date: todayHK,
      viaGps: true,
    };
    state.bountyState.fieldBounties = encounters;
    state.bountyState.dismissedIds = (state.bountyState.dismissedIds || []).filter(
      (id) => !String(id).startsWith(`field-${zone.id}-`)
    );
    state.lastFieldZone = { ...state.bountyState.fieldZone };

    const alreadyVisited = (state.exploredZones || []).some((z) => z.id === zone.id);
    if (!alreadyVisited) {
      state.exploredZones = [
        ...(state.exploredZones || []),
        {
          id: zone.id,
          name: zone.name,
          district: zone.district,
          firstVisited: todayHK,
          isOverseas: Boolean(zone.isOverseas),
        },
      ];
      const { leveledUp } = grantRewards({
        xp: 25,
        gold: 15,
        stat: "CHA",
        staminaCost: 0,
        statBoost: 1,
        logText: `首次探索解鎖新區域：${zone.name}（${zone.district}）+25 XP`,
        logKind: "quest_complete",
        logTitle: `探索圖鑑解鎖 · ${zone.name}`,
        substatEvent: {
          kind: "quest_complete",
          title: `室外探索 ${zone.name}`,
          fromBounty: true,
        },
      });
      recordDiag({
        source: "Field Explorer",
        ok: true,
        summary: `GPS 解鎖新區域：${zone.name}（精度 ±${coords.accuracy}m · +25 XP）`,
      });
      showToast(
        leveledUp
          ? `新區域解鎖「${zone.name}」+25 XP · LEVEL UP!`
          : `解鎖新區域「${zone.name}」！+25 XP · 已刷出 ${encounters.length} 張探索委託`,
        "gold"
      );
    } else {
      await saveState();
      recordDiag({
        source: "Field Explorer",
        ok: true,
        summary: `GPS 掃描區域：${zone.name}（±${coords.accuracy}m）`,
      });
      showToast(`已定位「${zone.name}」· 刷出 ${encounters.length} 張現場探索委託！`, "gold");
    }
  } catch (err) {
    recordDiag({
      source: "Field Explorer",
      ok: false,
      summary: err.message,
    });
    showToast(err.message, "err");
  } finally {
    fieldScanning = false;
    renderAll();
  }
}

async function handleSelectManualZone(rawValue) {
  if (!rawValue) return;
  const todayHK = getHKDateStr();

  // Manual Personal Place selection (Home / Parents / Office)
  if (rawValue.startsWith("place:")) {
    const placeKey = rawValue.slice("place:".length);
    const def = SAVED_PLACE_DEFS.find((p) => p.key === placeKey);
    if (!def) return;
    const placeQuests = buildPlaceContextBounties(placeKey, {
      weather: liveIntel.weather,
      seedOffset: state.bountyState?.rerollCount || 0,
    });
    state.bountyState.fieldZone = {
      id: `place-${placeKey}`,
      isSavedPlace: true,
      placeKey,
      name: def.name,
      icon: def.icon,
      district: "",
      date: todayHK,
      viaGps: false,
    };
    state.bountyState.fieldBounties = placeQuests;
    state.bountyState.dismissedIds = (state.bountyState.dismissedIds || []).filter(
      (id) => !String(id).startsWith(`place-${placeKey}-`)
    );
    state.lastFieldZone = { ...state.bountyState.fieldZone };
    uiState.bountyExpanded = true;
    await saveState();
    showToast(`已切換【${def.name}模式】· 刷出 ${placeQuests.length} 張專屬委託（唔會出室外探索）`, "gold");
    return;
  }

  // Manual Hong Kong outdoor zone selection
  const zone = HK_ZONES.find((z) => z.id === rawValue);
  if (!zone) return;

  const encounters = buildFieldEncounterBounties(zone, { weather: liveIntel.weather });
  state.bountyState.fieldZone = {
    id: zone.id,
    isSavedPlace: false,
    name: zone.name,
    district: zone.district,
    date: todayHK,
    viaGps: false,
  };
  state.bountyState.fieldBounties = encounters;
  state.bountyState.dismissedIds = (state.bountyState.dismissedIds || []).filter(
    (id) => !String(id).startsWith(`field-${zone.id}-`)
  );
  state.lastFieldZone = { ...state.bountyState.fieldZone };
  uiState.bountyExpanded = true;
  await saveState();
  showToast(`已切換「${zone.name}」· 刷出 ${encounters.length} 張區域委託（GPS 掃描可解鎖圖鑑 +25 XP）`);
}

async function handleSetSavedPlaceGps(placeKey) {
  const def = SAVED_PLACE_DEFS.find((p) => p.key === placeKey);
  if (!def) return;

  fieldScanning = true;
  renderAll();
  try {
    const coords = await requestCurrentLocation();
    const roughZone = resolveZoneFromCoords(coords.lat, coords.lng);
    if (!state.savedPlaces) state.savedPlaces = {};
    const curRadius = Number(state.savedPlaces[placeKey]?.radiusM) || 250;
    state.savedPlaces[placeKey] = {
      name: def.name,
      lat: Number(coords.lat.toFixed(5)),
      lng: Number(coords.lng.toFixed(5)),
      radiusM: curRadius,
      zoneLabel: roughZone?.district || roughZone?.name || "",
    };
    await saveState();
    recordDiag({
      source: "Saved Places",
      ok: true,
      summary: `已設定「${def.name}」私人定位（${roughZone?.district || "已定位"} · 半徑 ${curRadius}m）`,
    });
    showToast(`已將目前位置設為【${def.name}】（±${curRadius}m，已同步至個人雲端）`, "gold");
  } catch (err) {
    showToast(err.message, "err");
  } finally {
    fieldScanning = false;
    renderAll();
  }
}

async function handleClearSavedPlace(placeKey) {
  const def = SAVED_PLACE_DEFS.find((p) => p.key === placeKey);
  if (!def || !state.savedPlaces?.[placeKey]) return;
  state.savedPlaces[placeKey] = {
    name: def.name,
    lat: null,
    lng: null,
    radiusM: 250,
    zoneLabel: "",
  };
  await saveState();
  showToast(`已清除【${def.name}】定位設定`);
}

// ==========================================
// Day One Natural-Day AI Summary
// ==========================================
async function handleAiDayOneSummary() {
  if (!hasGeminiConfigured()) {
    showToast("請先喺「系統」填寫 Gemini API Key 先可以用 AI 潤飾", "err");
    return;
  }
  aiDayOneLoading = true;
  renderAll();
  try {
    const todayStr = getHKDateStr();
    const todayLogs = getNaturalDayLogs(state.logs || [], todayStr);
    const summaryText = await synthesizeDayOneWithAI({
      state,
      todayLogs,
      todayStr,
      config,
      liveIntel,
    });
    if (!state.dayOneDrafts) state.dayOneDrafts = {};
    state.dayOneDrafts[todayStr] = {
      text: summaryText,
      source: "ai",
      updatedAt: new Date().toISOString(),
    };
    const draftEl = $("dayOneDraft");
    if (draftEl) draftEl.value = summaryText;
    await saveState();
    showToast("已完成今日自然日 Day One 總結潤飾！", "gold");
  } catch (err) {
    showErrorBanner("Day One AI 總結失敗", err.message);
    showToast("AI 潤飾失敗", "err");
  } finally {
    aiDayOneLoading = false;
    renderAll();
  }
}

// ==========================================
// Gemini AI Task Review, Scheduled Overview & Commander
// ==========================================
async function runAiTaskReview({ silentIfAllCached = false, force = false } = {}) {
  if (!hasGeminiConfigured()) {
    if (!silentIfAllCached) {
      showToast("請先喺「系統」填寫 Gemini API Key", "err");
      switchTab("settings");
    }
    return;
  }

  const organized = getOrganizedQuests();
  const candidates = organized.all.filter((task) => {
    if (force) return true;
    const fp = buildTaskFingerprint(task);
    const cached = state.aiTaskCache?.[String(task.id)];
    return !(cached && cached.fp === fp);
  });

  if (!candidates.length) {
    if (!silentIfAllCached) showToast("所有個人任務均已有最新 AI 動態評級");
    return;
  }

  aiReviewing = true;
  renderAll();

  try {
    const reviews = await reviewTasksWithAI(candidates, {
      config,
      state,
      existingCategories: state.categoryRules,
    });

    const nextCache = { ...(state.aiTaskCache || {}) };
    let count = 0;
    for (const task of candidates) {
      const rev = reviews[String(task.id)];
      if (rev) {
        nextCache[String(task.id)] = {
          fp: buildTaskFingerprint(task),
          review: rev,
        };
        count += 1;
      }
    }

    const activeIds = new Set(workspace.tasks.map((t) => String(t.id)));
    for (const key of Object.keys(nextCache)) {
      if (!activeIds.has(key) && Object.keys(nextCache).length > 150) {
        delete nextCache[key];
      }
    }

    state.aiTaskCache = nextCache;
    await saveState();
    showToast(`AI 已動態評核 ${count} 項任務 XP 與分類`, "gold");
  } catch (err) {
    showErrorBanner("AI 任務評級失敗", err.message);
    if (!silentIfAllCached) showToast("AI 評級失敗", "err");
  } finally {
    aiReviewing = false;
    renderAll();
  }
}

async function runAiOverview(slotOverride = null, { switchToLog = true } = {}) {
  if (!hasGeminiConfigured()) {
    showToast("請先喺「系統」填寫 Gemini API Key", "err");
    switchTab("settings");
    return;
  }
  if (aiOverviewRunning) return;

  aiOverviewRunning = true;
  renderAll();

  const slot = slotOverride || pendingDueSlot || {
    id: "manual",
    runKey: getHKDateStr(),
    title: "即時 AI 戰況覆盤與記憶整理",
  };

  try {
    const organized = getOrganizedQuests();
    const briefing = await runScheduledOverviewAndMemoryReview({
      slot,
      state,
      organized,
      config,
      liveIntel,
    });

    state.aiBriefings = [briefing, ...(state.aiBriefings || [])].slice(0, 15);

    let addedInsights = 0;
    for (const ins of briefing.newInsights || []) {
      if (appendMemoryInsight(ins, briefing.slotTitle)) addedInsights += 1;
    }
    if (briefing.recentFocusUpdate) {
      state.memoryProfile.recentFocus = briefing.recentFocusUpdate;
    }

    if (slot.id !== "manual") {
      markSlotCompleted(state, slot);
    }
    pendingDueSlot = null;

    await saveState();
    if (switchToLog) switchTab("log", { subpage: "briefings" });
    showToast(
      addedInsights
        ? `AI 覆盤完成！已自動寫入 ${addedInsights} 條長期記憶`
        : "AI 戰況覆盤已完成",
      "gold"
    );
  } catch (err) {
    showErrorBanner("AI 定時覆盤失敗", err.message);
    showToast("AI 覆盤失敗", "err");
  } finally {
    aiOverviewRunning = false;
    renderAll();
  }
}

async function checkScheduledAiOverview() {
  if (!hasGeminiConfigured()) return;
  const dueSlot = getDueScheduledSlot(state);
  if (!dueSlot) {
    pendingDueSlot = null;
    renderScheduleBanner();
    return;
  }
  pendingDueSlot = dueSlot;
  if (state.aiSchedule?.autoRun) {
    await runAiOverview(dueSlot, { switchToLog: false });
  } else {
    renderScheduleBanner();
  }
}

function renderMatchConfirmModal() {
  const listEl = $("matchConfirmList");
  const summaryEl = $("matchSummaryBar");
  const submitBtn = $("matchConfirmSubmitBtn");
  if (!listEl || !summaryEl) return;

  const selected = pendingMatchedTasks.filter((m) => m.checked);
  const totalXp = selected.reduce((s, m) => s + (m.quest._rpg?.xp || 0), 0);
  const totalGold = selected.reduce((s, m) => s + (m.quest._rpg?.gold || 0), 0);
  const combat = state.rpgWorld ? computeHeroCombatStats(state.rpgWorld, state.level) : { atk: 15 };
  const estDmg = selected.reduce(
    (s, m) => s + Math.max(10, Math.round((m.quest._rpg?.xp || 20) * 0.65 + combat.atk * 0.9)),
    0
  );

  summaryEl.textContent = selected.length
    ? `已揀選 ${selected.length} 項完成 · 預計獲得 +${totalXp} XP · +${totalGold}G · 地下城傷害約 -${estDmg} HP`
    : "請至少勾選 1 項要結算嘅任務";

  if (submitBtn) {
    submitBtn.disabled = selected.length === 0;
  }

  listEl.innerHTML = pendingMatchedTasks
    .map(
      (item, idx) => `
      <label class="match-item-row">
        <input type="checkbox" class="match-item-check" data-match-idx="${idx}" ${item.checked ? "checked" : ""} />
        <div class="match-item-body">
          <div class="match-item-title">${escapeHtml(item.quest.content)}</div>
          <div class="match-item-reason">${icon("sparkles")}識別依據：${escapeHtml(item.reason)}</div>
          <div class="match-item-rewards">
            <span class="stat-pill stat-${item.quest._rpg?.stat || "INT"}">${item.quest._rpg?.stat || "INT"}</span>
            <span class="rew-xp">+${item.quest._rpg?.xp || 20} XP</span>
            <span class="rew-gold">+${item.quest._rpg?.gold || 10}G</span>
          </div>
        </div>
      </label>`
    )
    .join("");
}

function openMatchConfirmModal(matches) {
  pendingMatchedTasks = matches.map((m) => ({ ...m, checked: true }));
  renderMatchConfirmModal();
  $("matchConfirmModal")?.classList.add("open");
}

function closeMatchConfirmModal() {
  pendingMatchedTasks = [];
  $("matchConfirmModal")?.classList.remove("open");
}

async function handleConfirmMatchedTasks() {
  const chosen = pendingMatchedTasks.filter((m) => m.checked);
  if (!chosen.length) {
    closeMatchConfirmModal();
    return;
  }

  const submitBtn = $("matchConfirmSubmitBtn");
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = "結算並同步 Todoist 中...";
  }

  let doneCount = 0;
  let totalXp = 0;
  let totalGold = 0;
  let totalDmg = 0;
  let anyLevelUp = false;
  let defeatedBoss = "";

  for (const item of chosen) {
    const res = await handleCompleteTask(item.quest.id, { silent: true, skipSave: true });
    if (res) {
      doneCount += 1;
      totalXp += res.awardedXp;
      totalGold += res.finalGold + (res.bossResult?.bonusGold || 0);
      totalDmg += res.bossResult?.damage || 0;
      if (res.leveledUp) anyLevelUp = true;
      if (res.bossResult?.defeated) defeatedBoss = res.bossResult.defeatedName;
    }
  }

  if (submitBtn) {
    submitBtn.disabled = false;
    submitBtn.textContent = "確認結算並領取獎勵";
  }
  closeMatchConfirmModal();

  if (doneCount > 0) {
    await saveState();
    const extras = [
      defeatedBoss ? `討伐「${defeatedBoss}」成功!` : totalDmg ? `魔物 -${totalDmg} HP` : "",
      anyLevelUp ? `LEVEL UP -> LV.${state.level}!` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    showToast(
      `QUEST CLEAR! 結算 ${doneCount} 項任務 · +${totalXp} XP · +${totalGold}G${extras ? ` · ${extras}` : ""}`,
      "gold"
    );
  } else {
    showToast("未能同步關閉任務，請查看診斷紀錄", "err");
  }
}

async function handleSendCommander() {
  if (commanderSending) return;
  const input = $("aiInput");
  const text = input?.value.trim();
  if (!text) return;

  const replyBox = $("aiReplyBox");
  const actionsBox = $("commanderActions");
  const btn = $("geminiSendBtn");

  replyBox.style.display = "block";
  replyBox.className = "ai-reply-box";
  actionsBox.innerHTML = "";

  if (!hasGeminiConfigured()) {
    replyBox.textContent = "未設定 Gemini API Key，已先將呢句收錄到戰報日誌 (+15 XP)。";
    input.value = "";
    grantRewards({
      xp: 15,
      gold: 8,
      staminaCost: 0,
      logText: text,
      logKind: "note",
      attackBoss: false,
    });
    return;
  }

  commanderSending = true;
  btn.disabled = true;
  replyBox.textContent = "指揮官讀取長期記憶、比對待辦清單並分析戰況中...";

  try {
    const organized = getOrganizedQuests();
    const res = await sendCommanderMessage(text, {
      config,
      tasks: organized.all,
      state,
      liveIntel,
    });

    replyBox.textContent = res.reply;
    input.value = "";

    // Resolve AI-matched completed tasks and pop the confirmation modal!
    const resolvedMatches = (res.matchedDone || [])
      .map((m) => {
        const quest = organized.all.find((t) => String(t.id) === String(m.id));
        return quest ? { quest, reason: m.reason } : null;
      })
      .filter(Boolean);

    let actionHtml = "";
    if (resolvedMatches.length) {
      actionHtml += `
        <button type="button" class="btn btn-gold" style="margin-top:8px;" data-action="reopen-match-modal">
          ${icon("check")}<span>確認結算 AI 識別嘅 ${resolvedMatches.length} 項已完成任務</span>
        </button>`;
    }
    if (res.fantastical) {
      actionHtml += `
        <a class="btn btn-fantastical" href="${buildFantasticalUrl(res.fantastical)}">
          ${icon("calendar")}<span>一鍵加入 Fantastical：${escapeHtml(res.fantastical)}</span>
        </a>`;
    }
    if (res.todoistWorkItems?.length) {
      for (const wi of res.todoistWorkItems) {
        const srcBadge = wi.source ? ` (${escapeHtml(wi.source)})` : "";
        actionHtml += `
          <button type="button" class="btn btn-primary" style="margin-top:8px;" data-action="quick-add-work" data-content="${escapeHtml(wi.content)}" data-source="${escapeHtml(wi.source || "工作")}">
            ${icon("briefcase")}<span>加入工作專區 (#work)${srcBadge}：${escapeHtml(wi.content)}</span>
          </button>`;
      }
    }
    if (res.todoistAdd) {
      actionHtml += `
        <button type="button" class="btn btn-secondary" style="margin-top:8px;" data-action="quick-add-todoist" data-content="${escapeHtml(res.todoistAdd)}">
          ${icon("plus")}<span>一鍵新增個人任務：${escapeHtml(res.todoistAdd)}</span>
        </button>`;
    }
    if (res.memoryNote) {
      actionHtml += `
        <button type="button" class="btn btn-gold" style="margin-top:8px;" data-action="save-memory-note" data-note="${escapeHtml(res.memoryNote)}">
          ${icon("sparkles")}<span>記落長期記憶：${escapeHtml(res.memoryNote)}</span>
        </button>`;
    }
    actionsBox.innerHTML = actionHtml;

    grantRewards({
      xp: 10,
      gold: 5,
      staminaCost: 0,
      logText: text,
      logKind: "commander",
      attackBoss: false,
    });

    if (resolvedMatches.length) {
      openMatchConfirmModal(resolvedMatches);
    }
  } catch (err) {
    replyBox.className = "ai-reply-box err";
    replyBox.textContent = `Gemini 回應失敗：${err.message}`;
    showErrorBanner("Gemini 指揮官連線錯誤", err.message);
  } finally {
    commanderSending = false;
    btn.disabled = false;
  }
}

// ==========================================
// PWA In-App Refresh, Version Check & Pull-to-Refresh (No Force-Quit Needed!)
// ==========================================
function getCurrentBuildId() {
  return document.querySelector('meta[name="ql-build"]')?.getAttribute("content")?.trim() || "";
}

function getShortVersionTag(buildId) {
  const m = String(buildId || "").match(/(v\d+[a-z0-9-]*)$/i);
  return m ? m[1] : buildId || "v?";
}

async function checkForNewAppVersion({ notifyIfLatest = false } = {}) {
  try {
    const currentBuild = getCurrentBuildId();
    const resp = await fetch(`./index.html?ql_chk=${Date.now()}`, { cache: "no-store" });
    if (!resp.ok) return false;
    const html = await resp.text();
    const match = html.match(/<meta\s+name="ql-build"\s+content="([^"]+)"/i);
    const remoteBuild = match ? match[1].trim() : "";
    if (remoteBuild && currentBuild && remoteBuild !== currentBuild) {
      const banner = $("appUpdateBanner");
      if (banner) {
        const span = banner.querySelector("span");
        if (span) {
          span.textContent = `發現新版 ${getShortVersionTag(remoteBuild)}（現正使用 ${getShortVersionTag(currentBuild)}）！唔使 Quit App 直接更新：`;
        }
        banner.classList.add("visible");
      }
      showToast(`發現新版 QuestLog (${getShortVersionTag(remoteBuild)})！點頂部「立即套用新版」`, "gold");
      return true;
    }
    if (notifyIfLatest) showToast(`目前已經係最新版本 (${currentBuild || "latest"})`);
    return false;
  } catch {
    return false;
  }
}

function handleHardReloadApp() {
  const url = new URL(window.location.href);
  url.searchParams.set("ql_v", String(Date.now()));
  window.location.replace(url.toString());
}

async function handleFullRefresh({ showFeedback = true } = {}) {
  if (fullRefreshing) return;
  fullRefreshing = true;
  renderAll();
  try {
    const jobs = [
      runTodoistSync({ notify: false, triggerAi: true }),
      refreshLiveIntel({ force: true, notify: false }),
      checkForNewAppVersion({ notifyIfLatest: false }),
    ];
    const { user } = getFirebaseStatus();
    if (user) {
      jobs.push(
        loadMainStateFromCloud().then((cloud) => {
          if (cloud?.exists && cloud.data) {
            state = normalizeState(cloud.data);
            persistLocalState(state);
          }
        })
      );
    }
    await Promise.allSettled(jobs);
    renderAll();
    if (showFeedback) {
      showToast("已重新整理 Todoist、即時情報同雲端存檔！");
    }
  } finally {
    fullRefreshing = false;
    renderAll();
  }
}

function bindPullToRefresh() {
  const indicator = $("ptrIndicator");
  if (!indicator) return;
  let startY = 0;
  let pulling = false;
  let readyToTrigger = false;

  window.addEventListener(
    "touchstart",
    (e) => {
      if (window.scrollY > 2 || fullRefreshing) return;
      if (document.querySelector(".modal-backdrop.open")) return;
      if (e.touches.length !== 1) return;
      startY = e.touches[0].clientY;
      pulling = true;
      readyToTrigger = false;
    },
    { passive: true }
  );

  window.addEventListener(
    "touchmove",
    (e) => {
      if (!pulling) return;
      const dy = e.touches[0].clientY - startY;
      if (dy < 16 || window.scrollY > 2) {
        indicator.classList.remove("visible", "ready");
        readyToTrigger = false;
        return;
      }
      indicator.classList.add("visible");
      if (dy >= 76) {
        readyToTrigger = true;
        indicator.classList.add("ready");
        indicator.textContent = "放手立即重整 QuestLog！";
      } else {
        readyToTrigger = false;
        indicator.classList.remove("ready");
        indicator.textContent = "下拉同步最新內容...";
      }
    },
    { passive: true }
  );

  const endPull = () => {
    if (!pulling) return;
    pulling = false;
    indicator.classList.remove("visible", "ready");
    if (readyToTrigger) {
      readyToTrigger = false;
      handleFullRefresh({ showFeedback: true });
    }
  };

  window.addEventListener("touchend", endPull, { passive: true });
  window.addEventListener("touchcancel", endPull, { passive: true });
}

function closeAllSwipedQuests(exceptWrap = null) {
  document.querySelectorAll(".quest-swipe-wrap.is-swiped").forEach((el) => {
    if (el !== exceptWrap) {
      el.classList.remove("is-swiped");
      const card = el.querySelector(".quest-card");
      if (card) card.style.transform = "";
    }
  });
}

function bindQuestSwipeGestures() {
  const SWIPE_WIDTH = 186;
  const SNAP_THRESHOLD = 52;
  let activeWrap = null;
  let activeCard = null;
  let startX = 0;
  let startY = 0;
  let startOffset = 0;
  let currentOffset = 0;
  let gestureMode = "none"; // "none" | "horizontal" | "vertical"
  let isMouseDrag = false;
  let suppressNextClick = false;

  const beginSwipe = (targetEl, clientX, clientY, fromMouse = false) => {
    const wrap = targetEl?.closest?.(".quest-swipe-wrap");
    if (!wrap) {
      closeAllSwipedQuests();
      return false;
    }
    if (targetEl.closest(".quest-swipe-action")) return false;
    const card = wrap.querySelector(".quest-card");
    if (!card) return false;

    closeAllSwipedQuests(wrap);
    activeWrap = wrap;
    activeCard = card;
    startX = clientX;
    startY = clientY;
    startOffset = wrap.classList.contains("is-swiped") ? -SWIPE_WIDTH : 0;
    currentOffset = startOffset;
    gestureMode = "none";
    isMouseDrag = fromMouse;
    return true;
  };

  const moveSwipe = (clientX, clientY, evt) => {
    if (!activeWrap || !activeCard) return;
    const dx = clientX - startX;
    const dy = clientY - startY;

    if (gestureMode === "none") {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.1) {
        gestureMode = "vertical";
        activeWrap = null;
        activeCard = null;
        return;
      }
      gestureMode = "horizontal";
      activeWrap.classList.add("is-dragging");
    }

    if (gestureMode === "horizontal") {
      if (evt?.cancelable) evt.preventDefault();
      let next = startOffset + dx;
      if (next > 0) next = 0;
      if (next < -SWIPE_WIDTH - 14) next = -SWIPE_WIDTH - 14;
      currentOffset = next;
      activeCard.style.transform = `translateX(${Math.round(next)}px)`;
    }
  };

  const finishSwipe = () => {
    if (!activeWrap || !activeCard) return;
    const wrap = activeWrap;
    const card = activeCard;
    const wasHorizontal = gestureMode === "horizontal";

    wrap.classList.remove("is-dragging");
    card.style.transform = "";

    if (wasHorizontal) {
      suppressNextClick = true;
      setTimeout(() => {
        suppressNextClick = false;
      }, 260);

      if (currentOffset <= -SNAP_THRESHOLD) {
        wrap.classList.add("is-swiped");
      } else {
        wrap.classList.remove("is-swiped");
      }
    }

    activeWrap = null;
    activeCard = null;
    gestureMode = "none";
    isMouseDrag = false;
  };

  // Touch events (iPhone / iPad Safari PWA)
  document.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length !== 1) return;
      beginSwipe(e.target, e.touches[0].clientX, e.touches[0].clientY, false);
    },
    { passive: true }
  );

  document.addEventListener(
    "touchmove",
    (e) => {
      if (!activeWrap || isMouseDrag || e.touches.length !== 1) return;
      moveSwipe(e.touches[0].clientX, e.touches[0].clientY, e);
    },
    { passive: false }
  );

  document.addEventListener("touchend", finishSwipe, { passive: true });
  document.addEventListener("touchcancel", finishSwipe, { passive: true });

  // Mouse horizontal drag (MacBook trackpad / desktop browser)
  document.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    if (e.target.closest("button, a, input, textarea, select")) return;
    beginSwipe(e.target, e.clientX, e.clientY, true);
  });

  document.addEventListener("mousemove", (e) => {
    if (!activeWrap || !isMouseDrag) return;
    moveSwipe(e.clientX, e.clientY, e);
  });

  document.addEventListener("mouseup", () => {
    if (isMouseDrag) finishSwipe();
  });

  // Intercept click right after a swipe or when tapping an open swiped card body (close instead of toggling complete!)
  document.addEventListener(
    "click",
    (e) => {
      if (suppressNextClick) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.target.closest(".quest-swipe-action")) return;
      const openWrap = e.target.closest(".quest-swipe-wrap.is-swiped");
      if (openWrap) {
        e.preventDefault();
        e.stopPropagation();
        openWrap.classList.remove("is-swiped");
        return;
      }
      closeAllSwipedQuests();
    },
    true
  );
}

function bindAntiZoomGuard() {
  // Block iOS Safari two-finger pinch-to-zoom gestures that break mobile PWA layout
  const blockGesture = (e) => {
    if (e.cancelable) e.preventDefault();
  };
  document.addEventListener("gesturestart", blockGesture, { passive: false });
  document.addEventListener("gesturechange", blockGesture, { passive: false });
  document.addEventListener("gestureend", blockGesture, { passive: false });

  document.addEventListener(
    "touchmove",
    (e) => {
      if (e.touches && e.touches.length > 1 && e.cancelable) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  // Guard rapid double-tap zoom on blank/text surfaces without blocking buttons or inputs
  let lastTouchEndAt = 0;
  document.addEventListener(
    "touchend",
    (e) => {
      const now = Date.now();
      const interactive = e.target?.closest?.("button, a, input, textarea, select, label, summary");
      if (!interactive && now - lastTouchEndAt <= 280 && e.cancelable) {
        e.preventDefault();
      }
      lastTouchEndAt = now;
    },
    { passive: false }
  );
}

// ==========================================
// Settings, Memory Codex, Schedule & Encrypted Vault
// ==========================================
function populateSettingsForm() {
  $("cfgFirebase").value = config.firebase || "";
  $("cfgTodoist").value = config.todoist || "";
  $("cfgGemini").value = config.gemini || "";
  $("cfgGeminiModel").value = config.geminiModel || DEFAULT_GEMINI_MODEL;
  $("cfgMaxStamina").value = String(state.maxStamina || 6);
  if ($("cfgOverdueGraceDays")) $("cfgOverdueGraceDays").value = String(getOverdueGraceDays());
  $("cfgAutoAi").checked = config.autoAiReview !== false;
  if ($("cfgAutoSyncGmail")) $("cfgAutoSyncGmail").checked = config.autoSyncStarredGmail !== false;
  if ($("cfgAutoCloudConfigSync")) $("cfgAutoCloudConfigSync").checked = config.autoCloudConfigSync !== false;
  $("cfgExcludeShared").checked = config.excludeSharedProjects !== false;
  $("cfgExcludedProjects").value = config.excludedProjects ?? "EMTMENA, MENA, Team Setup Guide";
  if ($("cfgBridgeUrl")) $("cfgBridgeUrl").value = config.bridgeUrl || "";
  if ($("cfgBridgeToken")) $("cfgBridgeToken").value = config.bridgeToken || "";
  $("cfgTodoistProxy").value = config.todoistProxyUrl || "";
  $("cfgGeminiProxy").value = config.geminiProxyUrl || "";

  const sched = state.aiSchedule || {};
  $("schedEnabled").checked = sched.enabled !== false;
  $("schedAutoRun").checked = Boolean(sched.autoRun);
  $("schedPreCommuteEnabled").checked = sched.preCommuteEnabled !== false;
  $("schedPreCommuteTime").value = sched.preCommuteTime || "18:30";
  $("schedDailyEnabled").checked = sched.dailyDebriefEnabled !== false;
  $("schedDailyTime").value = sched.dailyDebriefTime || "21:30";
  $("schedWeeklyEnabled").checked = sched.weeklyEnabled !== false;
  $("schedWeeklyTime").value = sched.weeklyTime || "20:30";

  const bp = normalizeBodyProfile(state.bodyProfile);
  if ($("cfgBodyAge")) $("cfgBodyAge").value = String(bp.age);
  if ($("cfgBodyHeight")) $("cfgBodyHeight").value = String(bp.heightCm);
  if ($("cfgBodyWeight")) $("cfgBodyWeight").value = String(bp.weightKg);
  if ($("cfgBodyActivity")) $("cfgBodyActivity").value = bp.activityLevel;
  if ($("cfgStepGoal")) $("cfgStepGoal").value = String(bp.dailyStepGoal);
  if ($("cfgExerciseGoal")) $("cfgExerciseGoal").value = String(bp.dailyExerciseMinGoal);
  if ($("cfgSleepGoal")) $("cfgSleepGoal").value = String(bp.dailySleepHoursGoal);
  if ($("cfgWaterGoal")) $("cfgWaterGoal").value = String(bp.dailyWaterMlGoal);
  if ($("cfgCaffeineCap")) $("cfgCaffeineCap").value = String(bp.maxCaffeineCups);
  if ($("cfgHealthAutoXp")) $("cfgHealthAutoXp").checked = bp.healthAutoXp !== false;
}

async function syncConfigToCloudIfAllowed() {
  const { user } = getFirebaseStatus();
  if (!user || config.autoCloudConfigSync === false) return false;
  if (!hasAnyConfigSecrets(config)) return false;
  return saveCloudConfig(config);
}

// ==========================================
// Apple Health, Drink Volume Submenu, Manual Sleep & Body Profile Handlers
// ==========================================
function ensureTodayHealthDay(dateKey = getHKDateStr()) {
  if (!state.healthHistory || typeof state.healthHistory !== "object") {
    state.healthHistory = {};
  }
  if (!state.healthHistory[dateKey]) {
    state.healthHistory[dateKey] = createEmptyHealthDay(dateKey);
  }
  return state.healthHistory[dateKey];
}

function openDrinkModal(drinkType = "water") {
  const validType = DRINK_TYPES[drinkType] ? drinkType : "water";
  uiState.activeDrinkType = validType;
  renderDrinkSubmenuModal({
    titleEl: $("drinkModalTitle"),
    subtitleEl: $("drinkModalSub"),
    presetsEl: $("drinkPresetGrid"),
    customInputEl: $("drinkCustomMl"),
    drinkType: validType,
  });
  $("drinkModal")?.classList.add("open");
}

function closeDrinkModal() {
  $("drinkModal")?.classList.remove("open");
}

async function handleLogDrink(drinkType, ml, presetDesc = "") {
  const todayHK = getHKDateStr();
  const day = ensureTodayHealthDay(todayHK);
  if (!Array.isArray(day.drinks)) day.drinks = [];

  const entry = createDrinkEntry({ type: drinkType, ml, presetDesc });
  day.drinks.push(entry);
  day.drinks = day.drinks.slice(-40);
  day.updatedAt = new Date().toISOString();

  const xpRes = applyTodayHealthXpIfAny();
  closeDrinkModal();
  await saveState();

  const def = DRINK_TYPES[entry.type] || DRINK_TYPES.water;
  const netStr = entry.netMl >= 0 ? `+${entry.netMl}ml 淨水` : `${entry.netMl}ml 淨水`;
  if (xpRes.count > 0) {
    showToast(
      xpRes.leveledUp
        ? `LEVEL UP! 記錄 ${def.shortLabel} ${entry.ml}ml 並達標 +${xpRes.totalXp} XP，晉升 LVL ${state.level}`
        : `已記錄 ${def.shortLabel} ${entry.ml}ml (${netStr}) · 觸發健康達標 +${xpRes.totalXp} XP`,
      "gold"
    );
  } else {
    showToast(`已記錄 ${def.shortLabel} ${entry.ml}ml（${netStr}）`, entry.type === "alcohol" ? "err" : "ok");
  }
}

async function handleUndoLastDrink() {
  const todayHK = getHKDateStr();
  const day = state.healthHistory?.[todayHK];
  if (!day || !Array.isArray(day.drinks) || !day.drinks.length) {
    showToast("今日未有飲品紀錄可撤銷");
    return;
  }
  const removed = day.drinks.pop();
  day.updatedAt = new Date().toISOString();
  await saveState();
  const def = DRINK_TYPES[removed?.type] || DRINK_TYPES.water;
  showToast(`已撤銷上一筆：${def.shortLabel} ${removed?.ml || 0}ml`);
}

function updateSleepDurationPreview() {
  const bed = $("sleepBedtime")?.value || "01:30";
  const wake = $("sleepWaketime")?.value || "09:30";
  const hrs = calculateSleepDurationHours(bed, wake);
  const el = $("sleepDurationPreview");
  if (el) {
    el.textContent = hrs ? `預計睡眠時長：${hrs.toFixed(1)} 小時（${bed} → ${wake}）` : "請選擇有效的入睡與起床時間";
  }
}

function openSleepModal() {
  const todayHK = getHKDateStr();
  const todayRec = state.healthHistory?.[todayHK] || null;
  if ($("sleepLogDate")) $("sleepLogDate").value = todayHK;
  if ($("sleepBedtime")) $("sleepBedtime").value = todayRec?.sleepStart && /^\d{2}:\d{2}$/.test(todayRec.sleepStart) ? todayRec.sleepStart : "01:30";
  if ($("sleepWaketime")) $("sleepWaketime").value = todayRec?.sleepEnd && /^\d{2}:\d{2}$/.test(todayRec.sleepEnd) ? todayRec.sleepEnd : "09:30";
  if ($("sleepQuality")) $("sleepQuality").value = todayRec?.sleepQuality || "ok";
  updateSleepDurationPreview();
  $("sleepModal")?.classList.add("open");
}

function closeSleepModal() {
  $("sleepModal")?.classList.remove("open");
}

async function handleSaveManualSleep() {
  const dateKey = ($("sleepLogDate")?.value || getHKDateStr()).trim();
  const bed = ($("sleepBedtime")?.value || "").trim();
  const wake = ($("sleepWaketime")?.value || "").trim();
  const quality = $("sleepQuality")?.value || "ok";

  const hrs = calculateSleepDurationHours(bed, wake);
  if (!hrs) {
    showToast("請選擇正確的入睡與起床時間", "err");
    return;
  }

  const day = ensureTodayHealthDay(dateKey);
  day.sleepHours = hrs;
  day.sleepStart = bed;
  day.sleepEnd = wake;
  day.sleepSource = "manual";
  day.sleepQuality = ["good", "ok", "poor"].includes(quality) ? quality : "ok";
  day.updatedAt = new Date().toISOString();

  if (dateKey === getHKDateStr()) {
    state.dismissedSleepPromptDate = "";
  }

  const xpRes = dateKey === getHKDateStr() ? applyTodayHealthXpIfAny() : { count: 0, totalXp: 0, leveledUp: false };
  closeSleepModal();
  await saveState();

  showToast(
    xpRes.count > 0
      ? `已補填 ${dateKey} 睡眠 ${hrs.toFixed(1)} 小時 · 睡眠達標 +${xpRes.totalXp} XP`
      : `已記錄 ${dateKey} 睡眠 ${hrs.toFixed(1)} 小時（${bed}–${wake}）`,
    "gold"
  );
}

function handleAutoCalcWater() {
  const weight = Number($("cfgBodyWeight")?.value) || 72;
  const activity = $("cfgBodyActivity")?.value || "moderate";
  const rec = computeRecommendedWaterMl(weight, activity);
  if ($("cfgWaterGoal")) $("cfgWaterGoal").value = String(rec);
  showToast(`按 ${weight}kg 建議每日淨補水：${rec} ml`, "gold");
}

async function handleSaveBodyProfile() {
  state.bodyProfile = normalizeBodyProfile({
    age: Number($("cfgBodyAge")?.value),
    heightCm: Number($("cfgBodyHeight")?.value),
    weightKg: Number($("cfgBodyWeight")?.value),
    activityLevel: $("cfgBodyActivity")?.value,
    dailyStepGoal: Number($("cfgStepGoal")?.value),
    dailyExerciseMinGoal: Number($("cfgExerciseGoal")?.value),
    dailySleepHoursGoal: Number($("cfgSleepGoal")?.value),
    dailyWaterMlGoal: Number($("cfgWaterGoal")?.value),
    maxCaffeineCups: Number($("cfgCaffeineCap")?.value),
    healthAutoXp: $("cfgHealthAutoXp") ? $("cfgHealthAutoXp").checked : true,
  });
  populateSettingsForm();
  await saveState();
  showToast("身體基準設定與健康 XP 目標已儲存", "gold");
}

async function handleSaveGameplayPrefs() {
  config.autoAiReview = $("cfgAutoAi").checked;
  if ($("cfgAutoSyncGmail")) config.autoSyncStarredGmail = $("cfgAutoSyncGmail").checked;
  if ($("cfgOverdueGraceDays")) {
    config.overdueGraceDays = Math.max(0, Math.min(60, Number($("cfgOverdueGraceDays").value) || DEFAULT_OVERDUE_CLEANUP_DAYS));
  }
  config.updatedAt = new Date().toISOString();
  persistLocalConfig(config);
  await syncConfigToCloudIfAllowed();

  const nextMax = Math.max(3, Math.min(12, Number($("cfgMaxStamina").value) || 6));
  if (nextMax !== state.maxStamina) {
    state.maxStamina = nextMax;
    state.stamina = Math.min(state.stamina, nextMax);
    await saveState();
  } else {
    renderAll();
  }
  showToast("日常與遊戲化設定已儲存", "gold");
}

async function handleSaveSettings() {
  config.firebase = $("cfgFirebase").value.trim();
  config.todoist = $("cfgTodoist").value.trim();
  config.gemini = $("cfgGemini").value.trim();
  config.geminiModel = $("cfgGeminiModel").value || DEFAULT_GEMINI_MODEL;
  config.autoAiReview = $("cfgAutoAi").checked;
  if ($("cfgAutoSyncGmail")) config.autoSyncStarredGmail = $("cfgAutoSyncGmail").checked;
  if ($("cfgAutoCloudConfigSync")) config.autoCloudConfigSync = $("cfgAutoCloudConfigSync").checked;
  if ($("cfgOverdueGraceDays")) {
    config.overdueGraceDays = Math.max(0, Math.min(60, Number($("cfgOverdueGraceDays").value) || DEFAULT_OVERDUE_CLEANUP_DAYS));
  }
  config.excludeSharedProjects = $("cfgExcludeShared").checked;
  config.excludedProjects = $("cfgExcludedProjects").value.trim() || "EMTMENA, MENA, Team Setup Guide";
  if ($("cfgBridgeUrl")) config.bridgeUrl = $("cfgBridgeUrl").value.trim().replace(/\/+$/, "");
  if ($("cfgBridgeToken")) config.bridgeToken = $("cfgBridgeToken").value.trim();
  config.todoistProxyUrl = $("cfgTodoistProxy").value.trim();
  config.geminiProxyUrl = $("cfgGeminiProxy").value.trim();
  config.updatedAt = new Date().toISOString();
  persistLocalConfig(config);

  const nextMax = Math.max(3, Math.min(12, Number($("cfgMaxStamina").value) || 6));
  if (nextMax !== state.maxStamina) {
    state.maxStamina = nextMax;
    state.stamina = Math.min(state.stamina, nextMax);
    await saveState();
  }

  // Automatically lock backend config drawer after saving to prevent accidental edits
  uiState.backendUnlocked = false;
  clearErrorBanner();
  renderAll();
  showToast("底層設定已儲存並重新鎖定，同步中...");

  try {
    await initFirebaseFlow();
    await syncConfigToCloudIfAllowed();
  } catch (err) {
    showErrorBanner("Firebase 設定錯誤", err.message);
  }
  await runTodoistSync({ notify: false, triggerAi: true });
  if (hasBridgeConfigured(config)) {
    await refreshBridgeSync({ force: true, notify: false });
  }
  await checkScheduledAiOverview();
}

async function handleSaveMemoryCodex() {
  state.memoryProfile = {
    ...(state.memoryProfile || {}),
    routines: $("memRoutines").value.trim(),
    habitsAndGoals: $("memHabits").value.trim(),
    preferences: $("memPreferences").value.trim(),
    recentFocus: $("memFocus").value.trim(),
  };
  await saveState();
  showToast("結構化長期記憶庫已更新", "gold");
}

async function handleSaveAiSchedule() {
  state.aiSchedule = {
    ...(state.aiSchedule || {}),
    enabled: $("schedEnabled").checked,
    autoRun: $("schedAutoRun").checked,
    preCommuteEnabled: $("schedPreCommuteEnabled").checked,
    preCommuteTime: $("schedPreCommuteTime").value || "18:30",
    dailyDebriefEnabled: $("schedDailyEnabled").checked,
    dailyDebriefTime: $("schedDailyTime").value || "21:30",
    weeklyEnabled: $("schedWeeklyEnabled").checked,
    weeklyTime: $("schedWeeklyTime").value || "20:30",
  };
  await saveState();
  showToast("Gemini AI 定時覆盤排程已儲存");
  await checkScheduledAiOverview();
}

async function handleVaultEncryptUpload() {
  const pass = $("vaultPassphrase").value.trim();
  if (!pass || pass.length < 4) {
    showToast("請輸入至少 4 位保險庫密碼", "err");
    return;
  }
  try {
    const envelope = await encryptSecrets(
      {
        todoist: $("cfgTodoist").value.trim() || config.todoist || "",
        gemini: $("cfgGemini").value.trim() || config.gemini || "",
        geminiModel: $("cfgGeminiModel").value || config.geminiModel || DEFAULT_GEMINI_MODEL,
        bridgeUrl: ($("cfgBridgeUrl")?.value || config.bridgeUrl || "").trim().replace(/\/+$/, ""),
        bridgeToken: ($("cfgBridgeToken")?.value || config.bridgeToken || "").trim(),
        autoSyncStarredGmail: $("cfgAutoSyncGmail") ? $("cfgAutoSyncGmail").checked : config.autoSyncStarredGmail !== false,
        todoistProxyUrl: $("cfgTodoistProxy").value.trim() || "",
        geminiProxyUrl: $("cfgGeminiProxy").value.trim() || "",
      },
      pass
    );
    await saveVaultEnvelopeToCloud(envelope);
    $("vaultPassphrase").value = "";
    showToast("API Keys 與橋接密鑰已加密同步至個人雲端保險庫", "gold");
  } catch (err) {
    showErrorBanner("保險庫加密上傳失敗", err.message);
    showToast(err.message, "err");
  }
}

async function handleVaultUnlockSync() {
  const pass = $("vaultPassphrase").value.trim();
  if (!pass) {
    showToast("請輸入保險庫密碼以解鎖", "err");
    return;
  }
  try {
    const envelope = await loadVaultEnvelopeFromCloud();
    if (!envelope) {
      showToast("雲端尚未建立保險庫，請先加密上傳", "err");
      return;
    }
    const secrets = await decryptSecrets(envelope, pass);
    config = {
      ...config,
      todoist: secrets.todoist || config.todoist || "",
      gemini: secrets.gemini || config.gemini || "",
      geminiModel: secrets.geminiModel || config.geminiModel || DEFAULT_GEMINI_MODEL,
      bridgeUrl: secrets.bridgeUrl || config.bridgeUrl || "",
      bridgeToken: secrets.bridgeToken || config.bridgeToken || "",
      autoSyncStarredGmail: secrets.autoSyncStarredGmail !== false,
      todoistProxyUrl: secrets.todoistProxyUrl || "",
      geminiProxyUrl: secrets.geminiProxyUrl || "",
    };
    persistLocalConfig(config);
    populateSettingsForm();
    $("vaultPassphrase").value = "";
    setServiceHealth("vault", "ok", "已解鎖並同步至本機");
    recordDiag({
      source: "Vault · Unlock",
      ok: true,
      summary: "成功解密並載入個人 API Keys 與橋接設定",
    });
    $("cloudVaultPromptBanner")?.classList.remove("visible");
    showToast("已從雲端保險庫解鎖並同步 Keys", "gold");
    await runTodoistSync({ notify: false, triggerAi: true });
    if (hasBridgeConfigured(config)) {
      await refreshBridgeSync({ force: true, notify: false });
    }
    await checkScheduledAiOverview();
  } catch (err) {
    showErrorBanner("保險庫解鎖失敗", err.message);
    showToast(err.message, "err");
  }
}

function openSyncBundleModal(mode = "export") {
  const modal = $("syncBundleModal");
  const isImport = mode === "import";
  if ($("syncModalTitle")) {
    $("syncModalTitle").textContent = isImport
      ? "一鍵還原全部設定（同步碼／備份檔）"
      : "匯出加密同步碼（換 Icon / 換機備份）";
  }
  if ($("syncImportSection")) $("syncImportSection").style.display = isImport ? "block" : "none";
  if ($("syncExportSection")) $("syncExportSection").style.display = isImport ? "none" : "block";
  if ($("syncBundleOutput")) {
    $("syncBundleOutput").style.display = "none";
    $("syncBundleOutput").value = "";
  }
  if ($("syncBundlePass")) $("syncBundlePass").value = "";
  modal?.classList.add("open");
}

function closeSyncBundleModal() {
  $("syncBundleModal")?.classList.remove("open");
  if ($("syncBundlePass")) $("syncBundlePass").value = "";
}

async function handleExportSyncBundle({ download = false } = {}) {
  const pass = $("syncBundlePass")?.value || "";
  if (pass.length < 4) {
    showToast("請輸入至少 4 位加密密碼", "err");
    return;
  }
  const bundleData = {
    firebase: (config.firebase || "").trim(),
    todoist: (config.todoist || "").trim(),
    gemini: (config.gemini || "").trim(),
    geminiModel: config.geminiModel || DEFAULT_GEMINI_MODEL,
    bridgeUrl: (config.bridgeUrl || "").trim(),
    bridgeToken: (config.bridgeToken || "").trim(),
    autoSyncStarredGmail: config.autoSyncStarredGmail !== false,
    excludeSharedProjects: config.excludeSharedProjects !== false,
    excludedProjects: config.excludedProjects ?? "EMTMENA, MENA, Team Setup Guide",
    autoAiReview: config.autoAiReview !== false,
    todoistProxyUrl: (config.todoistProxyUrl || "").trim(),
    geminiProxyUrl: (config.geminiProxyUrl || "").trim(),
    maxStamina: state.maxStamina || 6,
  };
  if (!bundleData.firebase && !bundleData.todoist && !bundleData.gemini && !bundleData.bridgeUrl) {
    showToast("目前尚未設定任何 Firebase / API Key / 橋接可匯出", "err");
    return;
  }

  try {
    const code = await encodeSyncBundle(bundleData, pass);
    const outEl = $("syncBundleOutput");
    if (outEl) {
      outEl.value = code;
      outEl.style.display = "block";
    }
    if (download) {
      const blob = new Blob([code], { type: "text/plain;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `questlog-backup-${getHKDateStr()}.qlsync.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      showToast("已下載加密備份檔！可存到 iCloud Drive 隨時還原", "gold");
    } else {
      try {
        await navigator.clipboard.writeText(code);
        showToast("已複製加密同步碼！貼落 Apple 備忘錄即可安心換 Icon", "gold");
      } catch {
        showToast("已產生加密同步碼，請長按下方文字框複製", "gold");
      }
    }
  } catch (err) {
    showToast(err.message, "err");
  }
}

async function handleImportSyncBundle() {
  const pass = $("syncBundlePass")?.value || "";
  const rawCode = $("syncBundleInput")?.value.trim() || "";
  if (!rawCode) {
    showToast("請先貼上 QLKEY1:... 同步碼或匯入備份檔", "err");
    return;
  }
  if (!pass) {
    showToast("請輸入解密密碼", "err");
    return;
  }
  try {
    const restored = await decodeSyncBundle(rawCode, pass);
    config = {
      ...config,
      firebase: restored.firebase || config.firebase || "",
      todoist: restored.todoist || config.todoist || "",
      gemini: restored.gemini || config.gemini || "",
      geminiModel: restored.geminiModel || config.geminiModel || DEFAULT_GEMINI_MODEL,
      bridgeUrl: restored.bridgeUrl || config.bridgeUrl || "",
      bridgeToken: restored.bridgeToken || config.bridgeToken || "",
      autoSyncStarredGmail: restored.autoSyncStarredGmail !== false,
      excludeSharedProjects: restored.excludeSharedProjects !== false,
      excludedProjects: restored.excludedProjects ?? "EMTMENA, MENA, Team Setup Guide",
      autoAiReview: restored.autoAiReview !== false,
      todoistProxyUrl: restored.todoistProxyUrl || "",
      geminiProxyUrl: restored.geminiProxyUrl || "",
    };
    persistLocalConfig(config);
    if (restored.maxStamina) {
      state.maxStamina = Math.max(3, Math.min(12, Number(restored.maxStamina) || 6));
      persistLocalState(state);
    }

    uiState.backendUnlocked = false;
    populateSettingsForm();
    closeSyncBundleModal();
    $("cloudVaultPromptBanner")?.classList.remove("visible");
    if ($("syncBundleInput")) $("syncBundleInput").value = "";
    renderAll();

    showToast("已成功還原全部設定（Firebase + Todoist + Gemini + 日曆橋接）！正在重新連線...", "gold");
    recordDiag({
      source: "Sync Bundle",
      ok: true,
      summary: "透過加密同步碼一鍵還原所有連線設定",
    });

    try {
      await initFirebaseFlow();
    } catch (err) {
      showErrorBanner("Firebase 初始化失敗", err.message);
    }
    await runTodoistSync({ notify: false, triggerAi: true });
    if (hasBridgeConfigured(config)) {
      await refreshBridgeSync({ force: true, notify: false });
    }
    await checkScheduledAiOverview();
  } catch (err) {
    showToast(err.message, "err");
  }
}

async function initFirebaseFlow() {
  await initFirebaseService(config.firebase, async (user) => {
    updateAuthUI();
    if (user) {
      try {
        const [res, cloudCfg] = await Promise.all([
          loadMainStateFromCloud(),
          loadCloudConfig(),
        ]);

        if (res?.exists && res.data) {
          state = normalizeState(res.data);
          persistLocalState(state);
          if (state.bridgeCache && !liveIntel.bridge) {
            liveIntel.bridge = compileBridgeSnapshot(state.bridgeCache);
          }
        } else {
          await saveMainStateToCloud(state);
        }

        // Auto-restore or auto-backup private API & Bridge config under users/{uid}/questlog/config
        let restoredFromCloud = false;
        if (config.autoCloudConfigSync !== false) {
          if (cloudCfg && hasAnyConfigSecrets(cloudCfg)) {
            const { merged, restoredCount, needsCloudPush } = mergeConfigsNonDestructive(config, cloudCfg);
            config = merged;
            persistLocalConfig(config);
            if (restoredCount > 0) {
              restoredFromCloud = true;
            }
            if (needsCloudPush && hasAnyConfigSecrets(config)) {
              saveCloudConfig(config).catch(() => {});
            }
          } else if (hasAnyConfigSecrets(config)) {
            saveCloudConfig(config).catch(() => {});
          }
        }

        populateSettingsForm();
        renderAll();

        if (restoredFromCloud) {
          $("cloudVaultPromptBanner")?.classList.remove("visible");
          showToast("已從你嘅 Google 私人雲端自動還原全部 API 與橋接設定！", "gold");
          await runTodoistSync({ notify: false, triggerAi: true });
          if (hasBridgeConfigured(config)) {
            await refreshBridgeSync({ force: true, notify: false });
          }
        } else if (!hasTodoistConfigured() || !hasGeminiConfigured()) {
          // Fallback: check legacy passphrase-encrypted Cloud Vault
          try {
            const vaultEnv = await loadVaultEnvelopeFromCloud();
            if (vaultEnv?.ciphertext) {
              $("cloudVaultPromptBanner")?.classList.add("visible");
            }
          } catch {
            // Non-blocking
          }
        } else {
          $("cloudVaultPromptBanner")?.classList.remove("visible");
        }

        await checkScheduledAiOverview();
      } catch (err) {
        setSyncChip("讀取錯誤", "err");
        showErrorBanner("Firestore 存檔讀取失敗", err.message);
      }
    } else {
      $("cloudVaultPromptBanner")?.classList.remove("visible");
      renderAll();
    }
  });
}

// ==========================================
// Category Modal Controls
// ==========================================
function openCategoryModal() {
  renderCategoryModalList($("categoryRulesList"), state.categoryRules || []);
  $("categoryModal")?.classList.add("open");
}

function closeCategoryModal() {
  $("categoryModal")?.classList.remove("open");
}

function handleAddCategoryRule(e) {
  e.preventDefault();
  const name = $("newCatName").value.trim();
  const iconId = $("newCatIcon").value || "folder";
  const kwRaw = $("newCatKeywords").value.trim();
  if (!name) {
    showToast("請輸入分類名稱", "err");
    return;
  }
  const keywords = kwRaw
    .split(/[,，、\s]+/)
    .map((k) => k.trim())
    .filter(Boolean);

  state.categoryRules.push({
    id: `cat-${Date.now().toString(36)}`,
    name,
    icon: iconId,
    keywords,
  });
  $("newCatName").value = "";
  $("newCatKeywords").value = "";
  saveState();
  showToast(`已新增分類「${name}」`);
}

// ==========================================
// Global Event Delegation
// ==========================================
const GUARDED_SUBMIT_ACTIONS = new Set([
  "complete-task",
  "send-commander",
  "log-quick",
  "quick-habit",
  "accept-bounty",
  "equip-inv",
  "salvage-inv",
  "reforge-slot",
  "buy-shop",
  "select-familiar",
  "confirm-matched-tasks",
  "quick-add-todoist",
  "quick-add-work",
  "quick-add-work-input",
  "import-starred-email",
  "swipe-delete-task",
  "swipe-delay-task",
  "log-drink-preset",
  "log-drink-custom",
  "save-manual-sleep",
]);

function bindEvents() {
  document.addEventListener("click", async (e) => {
    const target = e.target.closest("[data-action], [data-tab]");
    if (!target) return;

    if (target.dataset.tab) {
      switchTab(target.dataset.tab);
      return;
    }

    const action = target.dataset.action;

    // Prevent accidental double-tap submits on iOS PWA launch or rapid duplicate taps
    if (GUARDED_SUBMIT_ACTIONS.has(action)) {
      const now = Date.now();
      if (now - BOOT_TIMESTAMP < 600) return;
      const tapKey = `${action}:${target.dataset.id || target.dataset.bountyId || target.dataset.gearId || target.dataset.habitId || target.dataset.slot || ""}`;
      if (tapKey === lastTapActionKey && now - lastTapActionAt < 420) return;
      lastTapActionKey = tapKey;
      lastTapActionAt = now;
    }

    if (action !== "delete-task" && uiState.confirmDeleteId) {
      uiState.confirmDeleteId = null;
    }

    if (action === "auth-toggle") {
      try {
        const authRes = await toggleGoogleAuth();
        if (authRes?.cancelled) {
          showToast("已取消 Google 登入視窗", "gold");
        } else if (authRes?.signedIn) {
          clearErrorBanner();
          showToast(`Google 登入成功：${authRes.user?.email || "已同步"}`);
        } else if (authRes?.signedIn === false) {
          showToast("已登出 Google 帳號");
        }
      } catch (err) {
        showErrorBanner("登入操作失敗", err.message);
        showToast(err.message, "err");
        if (!getFirebaseStatus().initialized) switchTab("settings");
      }
    } else if (action === "dismiss-error") {
      clearErrorBanner();
    } else if (action === "dismiss-schedule-banner") {
      pendingDueSlot = null;
      renderScheduleBanner();
    } else if (action === "run-ai-overview") {
      await runAiOverview(null, { switchToLog: true });
    } else if (action === "switch-subpage") {
      switchSubpage(target.dataset.group, target.dataset.subpage);
      window.scrollTo(0, 0);
    } else if (action === "goto-settings") {
      switchTab("settings", { subpage: "connect" });
    } else if (action === "goto-stats") {
      switchTab("stats", { subpage: "attrs" });
    } else if (action === "recover-stamina") {
      if (state.stamina < state.maxStamina) {
        state.stamina += 1;
        await saveState();
        showToast(`短休回復成功 · 行動力 ${state.stamina}/${state.maxStamina}`);
      }
    } else if (action === "sync-todoist") {
      await runTodoistSync({ notify: true, triggerAi: true });
    } else if (action === "ai-review-tasks") {
      await runAiTaskReview({ silentIfAllCached: false, force: false });
    } else if (action === "switch-subtab") {
      uiState.activeSubtab = target.dataset.subtab;
      uiState.tagFilter = "ALL";
      renderAll();
    } else if (action === "filter-stat") {
      uiState.statFilter = target.dataset.stat;
      document.querySelectorAll('[data-action="filter-stat"]').forEach((c) => {
        c.classList.toggle("active", c.dataset.stat === uiState.statFilter);
      });
      renderAll();
    } else if (action === "filter-type") {
      uiState.typeFilter = uiState.typeFilter === target.dataset.type ? "ALL" : target.dataset.type;
      document.querySelectorAll('[data-action="filter-type"]').forEach((c) => {
        c.classList.toggle("active", c.dataset.type === uiState.typeFilter);
      });
      renderAll();
    } else if (action === "filter-tag") {
      uiState.tagFilter = target.dataset.tag || "ALL";
      renderAll();
    } else if (action === "reset-filters") {
      uiState.searchQuery = "";
      uiState.statFilter = "ALL";
      uiState.typeFilter = "ALL";
      uiState.tagFilter = "ALL";
      if ($("questSearch")) $("questSearch").value = "";
      document.querySelectorAll('[data-action="filter-stat"]').forEach((c) => {
        c.classList.toggle("active", c.dataset.stat === "ALL");
      });
      document.querySelectorAll('[data-action="filter-type"]').forEach((c) => {
        c.classList.remove("active");
      });
      renderAll();
    } else if (action === "clear-search") {
      uiState.searchQuery = "";
      if ($("questSearch")) $("questSearch").value = "";
      renderAll();
    } else if (action === "toggle-group") {
      const gid = target.dataset.groupId;
      const expanded = target.getAttribute("aria-expanded") === "true";
      uiState.groupOpenState[gid] = !expanded;
      renderAll();
    } else if (action === "expand-group-all") {
      uiState.groupExpandAll[target.dataset.groupId] = true;
      renderAll();
    } else if (action === "toggle-bounty-panel") {
      const expanded = target.getAttribute("aria-expanded") === "true";
      uiState.bountyExpanded = !expanded;
      renderAll();
    } else if (action === "accept-bounty") {
      await handleAcceptBounty(target.dataset.bountyId);
    } else if (action === "dismiss-bounty") {
      const bid = target.dataset.bountyId;
      if (bid) {
        state.bountyState.dismissedIds = [
          ...(state.bountyState.dismissedIds || []),
          bid,
        ];
        await saveState();
        showToast("已換走該張懸賞");
      }
    } else if (action === "reroll-bounties") {
      state.bountyState.rerollCount = (state.bountyState.rerollCount || 0) + 1;
      state.bountyState.aiBounties = [];
      state.bountyState.dismissedIds = [];
      uiState.bountyExpanded = true;
      await saveState();
      showToast("公會委託板已重新抽牌！");
    } else if (action === "ai-bounties") {
      await handleGenerateAiBounties();
    } else if (action === "scan-field-area") {
      await handleScanFieldArea();
    } else if (action === "complete-task") {
      await handleCompleteTask(target.dataset.id);
    } else if (action === "delete-task") {
      await handleDeleteTask(target.dataset.id);
    } else if (action === "swipe-delete-task") {
      await handleDeleteTask(target.dataset.id, { skipConfirm: true });
    } else if (action === "swipe-delay-task") {
      await handleDelayTask(target.dataset.id, Number(target.dataset.days) || 1);
    } else if (action === "goto-commander") {
      switchTab("home");
      setTimeout(() => {
        $("commanderPanel")?.scrollIntoView({ behavior: "smooth", block: "center" });
        $("aiInput")?.focus();
      }, 60);
    } else if (action === "goto-quests-subtab") {
      uiState.activeSubtab = target.dataset.subtab || "today";
      uiState.tagFilter = "ALL";
      switchTab("today");
      renderAll();
    } else if (action === "reschedule-today") {
      await handleRescheduleToday(target.dataset.id);
    } else if (action === "send-commander") {
      await handleSendCommander();
    } else if (action === "log-quick") {
      const txt = $("aiInput")?.value.trim();
      if (!txt) return;
      $("aiInput").value = "";
      grantRewards({
        xp: 15,
        gold: 8,
        staminaCost: 0,
        logText: txt,
        logKind: "note",
      });
      showToast("已記低戰報 +15 XP");
    } else if (action === "quick-add-todoist") {
      const content = target.dataset.content;
      if (!content) return;
      try {
        target.disabled = true;
        await createTodoistTask({ content, due_date: getHKDateStr() }, config);
        showToast(`已新增個人任務：${content}`);
        await runTodoistSync({ notify: false, triggerAi: true });
      } catch (err) {
        showErrorBanner("建立 Todoist 任務失敗", err.message);
        showToast("新增失敗", "err");
      } finally {
        target.disabled = false;
      }
    } else if (action === "quick-add-work") {
      const content = target.dataset.content;
      const source = target.dataset.source || "工作";
      if (!content) return;
      try {
        target.disabled = true;
        await createWorkTodoistTask(
          {
            content,
            description: `由 Gemini 指揮官提煉加入（來源：${source}）`,
            due_date: getHKDateStr(),
            source,
            workspace,
          },
          config
        );
        target.innerHTML = `${icon("check")}<span>已加入工作專區：${escapeHtml(content)}</span>`;
        showToast(`已加入「💼 工作跟進」(#work)：${content}`, "gold");
        await runTodoistSync({ notify: false, triggerAi: true });
      } catch (err) {
        target.disabled = false;
        showErrorBanner("建立工作任務失敗", err.message);
        showToast("新增工作任務失敗", "err");
      }
    } else if (action === "quick-add-work-input") {
      const inp = $("quickWorkInput");
      const content = inp?.value.trim() || "";
      if (!content) {
        showToast("請先輸入要跟進嘅工作事項", "err");
        return;
      }
      const source = /飛書|feishu|lark/i.test(content) ? "飛書" : /email|gmail|郵件/i.test(content) ? "Gmail" : "工作";
      try {
        target.disabled = true;
        await createWorkTodoistTask(
          {
            content,
            due_date: getHKDateStr(),
            source,
            workspace,
          },
          config
        );
        if (inp) inp.value = "";
        showToast(`已新增工作待辦 (#work)：${content}`, "gold");
        await runTodoistSync({ notify: false, triggerAi: true });
      } catch (err) {
        showErrorBanner("建立工作任務失敗", err.message);
        showToast("新增失敗", "err");
      } finally {
        target.disabled = false;
      }
    } else if (action === "import-starred-email") {
      const tid = target.dataset.threadId;
      const email = (liveIntel.bridge?.starredEmails || []).find((m) => String(m.threadId) === String(tid));
      if (!email) {
        showToast("找不到該封星標郵件資料", "err");
        return;
      }
      try {
        target.disabled = true;
        await createWorkTodoistTask(
          {
            content: `📧 ${email.subject}`.slice(0, 140),
            description: [
              email.from ? `寄件人：${email.from}` : "",
              email.snippet ? `摘要：${email.snippet}` : "",
              email.url ? `唯讀檢視：${email.url}` : "",
              `[gmail:${email.threadId}]`,
            ]
              .filter(Boolean)
              .join("\n"),
            due_date: getHKDateStr(),
            labels: ["work", "gmail"],
            source: "gmail",
            priority: 3,
            workspace,
          },
          config
        );
        const set = new Set(state.importedEmailIds || []);
        set.add(String(email.threadId));
        state.importedEmailIds = Array.from(set).slice(-120);
        await saveState();
        showToast(`已加入工作專區 (#work #gmail)：${email.subject}`, "gold");
        await runTodoistSync({ notify: false, triggerAi: false });
      } catch (err) {
        showErrorBanner("匯入星標郵件失敗", err.message);
        showToast("匯入失敗", "err");
      } finally {
        target.disabled = false;
      }
    } else if (action === "save-memory-note") {
      const note = target.dataset.note;
      if (appendMemoryInsight(note, "對話提煉")) {
        await saveState();
        target.disabled = true;
        showToast("已收錄入長期記憶庫！", "gold");
      } else {
        showToast("記憶庫已有相同紀錄");
      }
    } else if (action === "add-manual-insight") {
      const input = $("newInsightInput");
      const val = input?.value.trim();
      if (!val) return;
      if (appendMemoryInsight(val, "手動新增")) {
        input.value = "";
        await saveState();
        showToast("已加入個人規律記憶");
      }
    } else if (action === "delete-insight") {
      const id = target.dataset.insightId;
      state.memoryProfile.learnedInsights = (state.memoryProfile.learnedInsights || []).filter(
        (i) => i.id !== id
      );
      await saveState();
      showToast("已移除該條記憶洞察");
    } else if (action === "quick-habit") {
      const habit = getQuickHabitById(target.dataset.habitId);
      if (!habit) return;
      const { leveledUp, substatChanges } = grantRewards({
        xp: habit.xp,
        gold: habit.gold,
        stat: habit.stat,
        staminaCost: habit.staminaCost,
        statBoost: 2,
        logText: habit.logText,
        logKind: "habit",
        logTitle: habit.title,
        substatEvent: {
          kind: "habit",
          title: habit.title,
          description: habit.logText,
          questType: "daily",
        },
      });
      const subHint = substatChanges.length
        ? ` · ${substatChanges[0].label}+${substatChanges[0].delta}`
        : "";
      showToast(
        leveledUp
          ? `LEVEL UP! 晉升 LVL ${state.level}`
          : `${habit.title} +${habit.xp} XP (${habit.stat})${subHint}`,
        leveledUp ? "gold" : "ok"
      );
    } else if (action === "ai-dayone-summary") {
      await handleAiDayOneSummary();
    } else if (action === "refresh-dayone-local") {
      const todayStr = getHKDateStr();
      if (state.dayOneDrafts) delete state.dayOneDrafts[todayStr];
      const fresh = buildLocalNaturalDaySummary({ state, todayStr });
      if ($("dayOneDraft")) $("dayOneDraft").value = fresh.text;
      await saveState();
      showToast("已重整今日自然日總結");
    } else if (action === "send-dayone") {
      const text =
        $("dayOneDraft")?.value.trim() ||
        buildLocalNaturalDaySummary({ state, todayStr: getHKDateStr() }).text;
      openDayOneEntry(text);
    } else if (action === "copy-shortcut-prompt") {
      const tid = target.dataset.triggerId;
      const spec = getShortcutTriggerSpecs(state.aiSchedule, config).find((s) => s.id === tid);
      if (!spec?.aiPrompt) return;
      try {
        await navigator.clipboard.writeText(spec.aiPrompt);
        showToast("已複製靜默背景 AI 捷徑指令（唔會再彈 Safari）！", "gold");
      } catch {
        showToast("未能自動複製，請長按指令方框手動複製", "err");
      }
    } else if (action === "copy-all-shortcut-prompts") {
      const masterPrompt = getAllShortcutsMasterPrompt(state.aiSchedule, config);
      try {
        await navigator.clipboard.writeText(masterPrompt);
        showToast("已複製全部 3 個靜默背景自動化總指令（唔會再彈 Safari）！", "gold");
      } catch {
        showToast("未能自動複製，請檢查剪貼簿權限", "err");
      }
    } else if (action === "test-shortcut-trigger") {
      const tid = target.dataset.triggerId;
      if (tid === "gym_done") {
        grantRewards({
          xp: 65,
          gold: 32,
          stat: "STR",
          staminaCost: 2,
          statBoost: 2,
          logText: "捷徑試跑：完成 Gym 訓練",
          logKind: "habit",
          logTitle: "完成 Gym 訓練",
          substatEvent: { kind: "habit", title: "完成 Gym 訓練", stat: "STR" },
        });
        showToast("已試跑 Gym 入數！+65 XP · STR", "gold");
      } else if (tid === "dog_done") {
        grantRewards({
          xp: 45,
          gold: 22,
          stat: "CHA",
          staminaCost: 1,
          statBoost: 2,
          logText: "捷徑試跑：探狗散步",
          logKind: "habit",
          logTitle: "探狗散步",
          substatEvent: { kind: "habit", title: "探狗散步", stat: "CHA" },
        });
        showToast("已試跑探狗入數！+45 XP · CHA", "gold");
      } else if (tid === "ai_briefing") {
        await runAiOverview(
          { id: "shortcut_briefing", runKey: getHKDateStr(), title: "Shortcut 定時 AI 戰況覆盤" },
          { switchToLog: true }
        );
      } else {
        grantRewards({
          xp: 35,
          gold: 18,
          stat: "VIT",
          staminaCost: 1,
          logText: "捷徑試跑：洗衫整理",
          logKind: "habit",
          logTitle: "洗衫整理",
          substatEvent: { kind: "habit", title: "洗衫整理", stat: "VIT" },
        });
        showToast("已試跑自訂入數！+35 XP · VIT", "gold");
      }
    } else if (action === "save-settings") {
      await handleSaveSettings();
    } else if (action === "save-memory-codex") {
      await handleSaveMemoryCodex();
    } else if (action === "save-ai-schedule") {
      await handleSaveAiSchedule();
    } else if (action === "vault-upload") {
      await handleVaultEncryptUpload();
    } else if (action === "vault-unlock") {
      await handleVaultUnlockSync();
    } else if (action === "clear-local-keys") {
      config.todoist = "";
      config.gemini = "";
      config.todoistProxyUrl = "";
      config.geminiProxyUrl = "";
      persistLocalConfig(config);
      populateSettingsForm();
      workspace = buildDemoWorkspace();
      setServiceHealth("todoist", "idle", "已清除本機 Key");
      setServiceHealth("gemini", "idle", "已清除本機 Key");
      renderAll();
      showToast("已清除此裝置嘅 API Keys");
    } else if (action === "test-todoist") {
      try {
        const res = await testTodoistConnection({
          todoist: $("cfgTodoist").value.trim() || config.todoist,
          todoistProxyUrl: $("cfgTodoistProxy").value.trim() || config.todoistProxyUrl,
          excludeSharedProjects: $("cfgExcludeShared").checked,
          excludedProjects: $("cfgExcludedProjects").value.trim(),
        });
        showToast(`Todoist v1 正常 (${res.count} 個人專案 · 保護 ${res.excluded} 共享 · ${res.ms}ms)`);
      } catch (err) {
        showErrorBanner("Todoist 測試失敗", err.message);
        showToast("Todoist 連線失敗", "err");
      }
    } else if (action === "test-gemini") {
      try {
        const res = await testGeminiConnection({
          gemini: $("cfgGemini").value.trim() || config.gemini,
          geminiModel: $("cfgGeminiModel").value || config.geminiModel,
          geminiProxyUrl: $("cfgGeminiProxy").value.trim() || config.geminiProxyUrl,
        });
        showToast(`Gemini 正常 (${res.model} · ${res.ms}ms)`);
      } catch (err) {
        showErrorBanner("Gemini 測試失敗", err.message);
        showToast("Gemini 連線失敗", "err");
      }
    } else if (action === "test-bridge") {
      try {
        const res = await testBridgeConnection({
          bridgeUrl: ($("cfgBridgeUrl")?.value || config.bridgeUrl || "").trim(),
          bridgeToken: ($("cfgBridgeToken")?.value || config.bridgeToken || "").trim(),
        });
        showToast(`橋接正常 (${res.ms}ms · 今日 ${res.todayCount} 行程 · ${res.emailCount} 星標郵件)`, "gold");
      } catch (err) {
        showErrorBanner("日曆／星標橋接測試失敗", err.message);
        showToast("橋接測試失敗", "err");
      }
    } else if (action === "copy-diag") {
      try {
        await navigator.clipboard.writeText(buildDiagnosticReportText());
        showToast("已複製脫敏診斷報告");
      } catch {
        showToast("瀏覽器唔允許剪貼簿存取", "err");
      }
    } else if (action === "clear-diag") {
      clearDiagnostics();
      showToast("已清空診斷紀錄");
    } else if (action === "open-category-modal") {
      openCategoryModal();
    } else if (action === "close-category-modal") {
      closeCategoryModal();
    } else if (action === "refresh-intel") {
      await refreshLiveIntel({ force: true, notify: true });
    } else if (action === "toggle-mufc-drawer") {
      uiState.mufcExpanded = !uiState.mufcExpanded;
      renderTopIntelBar();
    } else if (action === "toggle-calendar-drawer") {
      uiState.calendarExpanded = !uiState.calendarExpanded;
      renderTopIntelBar();
    } else if (action === "goto-bridge-setup") {
      switchTab("settings", { subpage: "sync" });
      setTimeout(() => {
        $("bridgeWizardPanel")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    } else if (action === "sync-bridge") {
      await refreshBridgeSync({ force: true, notify: true });
    } else if (action === "copy-worker-code") {
      try {
        const resp = await fetch(`./cloudflare-worker/worker.js?v=${Date.now()}`, { cache: "no-store" });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const code = await resp.text();
        await navigator.clipboard.writeText(code);
        showToast("已複製 Cloudflare Worker 程式碼！直接貼去 Cloudflare Deploy 即可", "gold");
      } catch (err) {
        showToast(`複製 Worker 碼失敗：${err.message}`, "err");
      }
    } else if (action === "copy-work-gas") {
      const url = ($("cfgBridgeUrl")?.value || config.bridgeUrl || "").trim();
      const tok = ($("cfgBridgeToken")?.value || config.bridgeToken || "").trim();
      const script = buildWorkAppsScriptCode(url, tok);
      try {
        await navigator.clipboard.writeText(script);
        showToast(
          url && tok
            ? "已複製 100% 唯讀工作 Google Apps Script（已自動填好你嘅網址與密鑰）！"
            : "已複製 100% 唯讀 Google Apps Script（請記得填入你嘅 Worker 網址同密鑰）",
          "gold"
        );
      } catch {
        showToast("瀏覽器唔允許剪貼簿存取", "err");
      }
    } else if (action === "copy-icloud-cal-prompt") {
      const url = ($("cfgBridgeUrl")?.value || config.bridgeUrl || "").trim();
      const tok = ($("cfgBridgeToken")?.value || config.bridgeToken || "").trim();
      const prompt = buildICloudCalendarShortcutPrompt(url, tok);
      try {
        await navigator.clipboard.writeText(prompt);
        showToast(
          url && tok
            ? "已複製 iCloud 多日曆 Apple 捷徑 AI 指令（已代入網址與密鑰）！"
            : "已複製 iCloud 多日曆捷徑指令（先填好 Worker 網址再複製會自動代入）",
          "gold"
        );
      } catch {
        showToast("瀏覽器唔允許剪貼簿存取", "err");
      }
    } else if (action === "delete-category-rule") {
      const rid = target.dataset.ruleId;
      state.categoryRules = state.categoryRules.filter((r) => r.id !== rid);
      await saveState();
      showToast("已移除分類規則");
    } else if (action === "toggle-filters") {
      uiState.filtersOpen = !uiState.filtersOpen;
      renderAll();
    } else if (action === "toggle-evening-focus") {
      uiState.eveningFocus = !uiState.eveningFocus;
      renderAll();
      showToast(uiState.eveningFocus ? "已開啟收工極簡模式（集中最優先 2 項）" : "已返回完整任務檢視");
    } else if (action === "full-refresh") {
      await handleFullRefresh({ showFeedback: true });
    } else if (action === "hard-reload-app") {
      handleHardReloadApp();
    } else if (action === "auth-redirect") {
      try {
        await toggleGoogleAuth({ preferRedirect: true });
      } catch (err) {
        showErrorBanner("跳轉登入失敗", err.message);
        showToast(err.message, "err");
      }
    } else if (action === "switch-rpg-tab") {
      uiState.activeRpgTab = target.dataset.rpgTab || "dungeon";
      renderAll();
    } else if (action === "equip-inv") {
      const res = equipInventoryItem(state, target.dataset.uid);
      if (res.ok) {
        await saveState();
        showToast(res.message, "gold");
      } else {
        showToast(res.message, "err");
      }
    } else if (action === "salvage-inv") {
      const res = salvageInventoryItem(state, target.dataset.uid);
      if (res.ok) {
        await saveState();
        showToast(res.message);
      } else {
        showToast(res.message, "err");
      }
    } else if (action === "reforge-slot") {
      const res = reforgeEquippedSlot(state, target.dataset.slot);
      if (res.ok) {
        await saveState();
        showToast(res.message, "gold");
      } else {
        showToast(res.message, "err");
      }
    } else if (action === "buy-shop") {
      const res = buyShopItem(state, target.dataset.shopId);
      if (res.ok) {
        await saveState();
        showToast(res.message, "gold");
      } else {
        showToast(res.message, "err");
      }
    } else if (action === "select-familiar") {
      const res = setActiveFamiliar(state, target.dataset.familiarId);
      if (res.ok) {
        await saveState();
        showToast(res.message, "gold");
      } else {
        showToast(res.message, "err");
      }
    } else if (action === "toggle-backend-lock") {
      uiState.backendUnlocked = !uiState.backendUnlocked;
      renderBackendSummary();
    } else if (action === "open-cloud-vault-unlock") {
      uiState.backendUnlocked = true;
      switchTab("settings", { subpage: "connect" });
      renderAll();
      setTimeout(() => $("vaultPassphrase")?.focus(), 120);
      showToast("請輸入保險庫密碼再按「從雲端解鎖」", "gold");
    } else if (action === "open-sync-modal") {
      openSyncBundleModal(target.dataset.mode || "export");
    } else if (action === "close-sync-modal") {
      closeSyncBundleModal();
    } else if (action === "run-export-sync") {
      await handleExportSyncBundle({ download: false });
    } else if (action === "download-export-sync") {
      await handleExportSyncBundle({ download: true });
    } else if (action === "run-import-sync") {
      await handleImportSyncBundle();
    } else if (action === "goto-places-settings") {
      switchTab("settings", { subpage: "sync" });
      setTimeout(() => {
        $("savedPlacesPanel")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    } else if (action === "set-place-gps") {
      await handleSetSavedPlaceGps(target.dataset.placeKey);
    } else if (action === "clear-place") {
      await handleClearSavedPlace(target.dataset.placeKey);
    } else if (action === "save-gameplay-prefs") {
      await handleSaveGameplayPrefs();
    } else if (action === "close-match-modal") {
      closeMatchConfirmModal();
    } else if (action === "reopen-match-modal") {
      if (pendingMatchedTasks.length) {
        renderMatchConfirmModal();
        $("matchConfirmModal")?.classList.add("open");
      } else {
        showToast("已結算或暫無待確認配對");
      }
    } else if (action === "confirm-matched-tasks") {
      await handleConfirmMatchedTasks();
    } else if (action === "goto-health-dashboard") {
      switchTab("stats", { subpage: "health" });
    } else if (action === "goto-body-profile") {
      switchTab("settings", { subpage: "sync" });
      setTimeout(() => {
        $("bodyProfilePanel")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    } else if (action === "open-drink-modal") {
      openDrinkModal(target.dataset.drinkType || "water");
    } else if (action === "close-drink-modal") {
      closeDrinkModal();
    } else if (action === "log-drink-preset") {
      await handleLogDrink(
        target.dataset.drinkType || uiState.activeDrinkType || "water",
        Number(target.dataset.ml) || 250,
        target.dataset.desc || ""
      );
    } else if (action === "log-drink-custom") {
      const ml = Number($("drinkCustomMl")?.value);
      if (!Number.isFinite(ml) || ml < 20 || ml > 2000) {
        showToast("請輸入 20–2000 ml 之間嘅分量", "err");
        return;
      }
      await handleLogDrink(uiState.activeDrinkType || "water", ml, `自訂 ${ml}ml`);
    } else if (action === "undo-last-drink") {
      await handleUndoLastDrink();
    } else if (action === "open-sleep-modal") {
      openSleepModal();
    } else if (action === "close-sleep-modal") {
      closeSleepModal();
    } else if (action === "save-manual-sleep") {
      await handleSaveManualSleep();
    } else if (action === "dismiss-sleep-prompt") {
      state.dismissedSleepPromptDate = getHKDateStr();
      await saveState();
      showToast("今日暫不提醒補填睡眠，隨時可喺身體數據頁手動補填");
    } else if (action === "set-health-range") {
      uiState.healthRangeDays = Number(target.dataset.range) === 30 ? 30 : 7;
      renderAll();
    } else if (action === "set-health-metric") {
      uiState.healthChartMetric = target.dataset.metric || "sleep";
      renderAll();
    } else if (action === "auto-calc-water") {
      handleAutoCalcWater();
    } else if (action === "save-body-profile") {
      await handleSaveBodyProfile();
    } else if (action === "copy-apple-health-prompt") {
      const url = ($("cfgBridgeUrl")?.value || config.bridgeUrl || "").trim();
      const tok = ($("cfgBridgeToken")?.value || config.bridgeToken || "").trim();
      const prompt = buildAppleHealthShortcutPrompt(url, tok);
      try {
        await navigator.clipboard.writeText(prompt);
        showToast(
          url && tok
            ? "已複製 Apple Health 捷徑 AI 指令（已自動代入網址與密鑰）！"
            : "已複製 Apple Health 捷徑指令（先填好 Worker 網址再複製會自動代入）",
          "gold"
        );
      } catch {
        showToast("瀏覽器唔允許剪貼簿存取", "err");
      }
    }
  });

  $("questSearch")?.addEventListener("input", (e) => {
    uiState.searchQuery = e.target.value;
    const clearBtn = $("searchClearBtn");
    if (clearBtn) clearBtn.style.display = uiState.searchQuery ? "grid" : "none";
    renderAll();
  });

  $("sleepBedtime")?.addEventListener("input", updateSleepDurationPreview);
  $("sleepWaketime")?.addEventListener("input", updateSleepDurationPreview);

  document.addEventListener("change", async (e) => {
    if (e.target && e.target.id === "manualZoneSelect") {
      await handleSelectManualZone(e.target.value);
    } else if (e.target && e.target.dataset?.placeRadius) {
      const pk = e.target.dataset.placeRadius;
      const rad = Math.max(100, Math.min(800, Number(e.target.value) || 250));
      if (state.savedPlaces?.[pk]) {
        state.savedPlaces[pk].radiusM = rad;
        await saveState();
        showToast(`已更新【${state.savedPlaces[pk].name}】識別半徑為 ${rad}m`);
      }
    } else if (e.target && e.target.id === "syncFileInput") {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        if ($("syncBundleInput")) $("syncBundleInput").value = text.trim();
        showToast(`已載入「${file.name}」，請輸入密碼按還原`, "gold");
      } catch {
        showToast("未能讀取該檔案", "err");
      }
      e.target.value = "";
    } else if (e.target && e.target.classList?.contains("match-item-check")) {
      const idx = Number(e.target.dataset.matchIdx);
      if (!Number.isNaN(idx) && pendingMatchedTasks[idx]) {
        pendingMatchedTasks[idx].checked = e.target.checked;
        renderMatchConfirmModal();
      }
    }
  });

  $("addCategoryForm")?.addEventListener("submit", handleAddCategoryRule);

  $("categoryModal")?.addEventListener("click", (e) => {
    if (e.target === $("categoryModal")) closeCategoryModal();
  });

  $("matchConfirmModal")?.addEventListener("click", (e) => {
    if (e.target === $("matchConfirmModal")) closeMatchConfirmModal();
  });

  $("syncBundleModal")?.addEventListener("click", (e) => {
    if (e.target === $("syncBundleModal")) closeSyncBundleModal();
  });

  $("drinkModal")?.addEventListener("click", (e) => {
    if (e.target === $("drinkModal")) closeDrinkModal();
  });

  $("sleepModal")?.addEventListener("click", (e) => {
    if (e.target === $("sleepModal")) closeSleepModal();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      refreshLiveIntel({ force: false, notify: false });
      checkScheduledAiOverview();
      checkForNewAppVersion({ notifyIfLatest: false });
    }
  });

  // Desktop RPG hotbar keyboard shortcuts (1-5 when not typing)
  document.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.metaKey || e.ctrlKey || e.altKey) {
      return;
    }
    const tabByKey = { "1": "home", "2": "today", "3": "stats", "4": "log", "5": "settings" };
    if (tabByKey[e.key]) {
      switchTab(tabByKey[e.key]);
    }
  });
}

function mountStaticChromeIcons() {
  const buildId = getCurrentBuildId();
  if ($("appVersionBadge") && buildId) {
    $("appVersionBadge").textContent = getShortVersionTag(buildId);
    $("appVersionBadge").title = `目前版本：${buildId}`;
  }
  if ($("settingsVersionLabel") && buildId) {
    $("settingsVersionLabel").textContent = `目前版本：${buildId}`;
  }
  $("brandMark").innerHTML = `<img src="./assets/icons/apple-touch-icon-180.png?v=2" alt="QuestLog HD-2D RPG icon" />`;
  if ($("topCommanderBtn")) $("topCommanderBtn").innerHTML = `${icon("bot")}<span>AI</span>`;
  $("topRefreshBtn").innerHTML = icon("refresh");
  $("errorBannerIcon").innerHTML = icon("alert");
  $("aiScheduleIcon").innerHTML = icon("bot");
  $("searchIconSlot").innerHTML = icon("search");
  $("searchClearBtn").innerHTML = icon("x");
  $("syncTodoistBtn").innerHTML = `${icon("refresh")}<span>同步</span>`;
  $("commanderTitleIcon").innerHTML = icon("terminal");
  $("geminiSendBtn").innerHTML = `${icon("send")}<span>發送給指揮官</span>`;
  $("dayOneBtn").innerHTML = `${icon("journal")}<span>一鍵送去 Day One</span>`;
  $("modalCloseBtn").innerHTML = icon("x");
  $("matchModalCloseBtn").innerHTML = icon("x");
  $("syncModalCloseBtn").innerHTML = icon("x");
  if ($("drinkModalCloseBtn")) $("drinkModalCloseBtn").innerHTML = icon("x");
  if ($("sleepModalCloseBtn")) $("sleepModalCloseBtn").innerHTML = icon("x");

  if ($("tabIconHome")) $("tabIconHome").innerHTML = icon("compass");
  $("tabIconToday").innerHTML = icon("sword");
  $("tabIconStats").innerHTML = icon("shield");
  $("tabIconLog").innerHTML = icon("journal");
  $("tabIconSettings").innerHTML = icon("sliders");

  const modelSelect = $("cfgGeminiModel");
  if (modelSelect) {
    modelSelect.innerHTML = GEMINI_MODEL_OPTIONS.map(
      (m) => `<option value="${m.id}">${escapeHtml(m.label)}</option>`
    ).join("");
  }
  renderCategoryIconSelect($("newCatIcon"));
  renderShortcutsSetupCards($("shortcutsSetupList"), state.aiSchedule, config);
}

async function bootstrap() {
  requestPersistentStorage();

  // On-device resilience: if localStorage was cleared by iOS WebKit, auto-recover from IndexedDB backup
  if (!hasAnyConfigSecrets(config)) {
    try {
      const idbCfg = await loadConfigFromIdb();
      if (idbCfg && hasAnyConfigSecrets(idbCfg)) {
        config = { ...config, ...idbCfg };
        persistLocalConfig(config);
        recordDiag({
          source: "Local Recovery",
          ok: true,
          summary: "已從本機 IndexedDB 備份自動還原 API 與橋接設定",
        });
      }
    } catch {
      // Non-blocking
    }
  } else {
    // Ensure existing localStorage config is mirrored into IndexedDB backup
    persistLocalConfig(config);
  }

  mountStaticChromeIcons();
  bindEvents();
  bindPullToRefresh();
  bindQuestSwipeGestures();
  bindAntiZoomGuard();

  subscribeDiagnostics(({ entries, health }) => {
    renderDiagnosticsPanel({
      healthGridEl: $("healthGrid"),
      diagListEl: $("diagList"),
      entries,
      health,
    });
  });

  let triggerBriefingFromDeepLink = false;
  processDeepLinkOnce({
    onReward: ({ title, xp, gold, stat, staminaCost, toast }) => {
      grantRewards({
        xp,
        gold,
        stat,
        staminaCost,
        statBoost: 2,
        logText: title,
        logKind: "habit",
        logTitle: title,
        substatEvent: { kind: "habit", title, stat },
      });
      showToast(toast, "gold");
      recordDiag({
        source: "Deep Link",
        ok: true,
        summary: `${title} (+${xp} XP · ${stat})`,
      });
    },
    onAiBriefing: () => {
      triggerBriefingFromDeepLink = true;
    },
  });

  populateSettingsForm();
  updateAuthUI();
  renderDiagnosticsPanel({
    healthGridEl: $("healthGrid"),
    diagListEl: $("diagList"),
    entries: getDiagnostics(),
    health: getHealthSnapshot(),
  });
  renderAll();

  // Load HK Weather + Manchester United live fixtures & check GitHub Pages version in background
  refreshLiveIntel({ force: false, notify: false });
  checkForNewAppVersion({ notifyIfLatest: false });

  try {
    await initFirebaseFlow();
  } catch (err) {
    showErrorBanner("Firebase 初始化失敗", err.message);
  }

  await runTodoistSync({ notify: false, triggerAi: true });

  if (triggerBriefingFromDeepLink) {
    if (hasGeminiConfigured()) {
      await runAiOverview(
        { id: "shortcut_briefing", runKey: getHKDateStr(), title: "Shortcut 定時 AI 戰況覆盤" },
        { switchToLog: true }
      );
    } else {
      showErrorBanner(
        "偵測到 Safari 分頁獨立存檔",
        "Apple 捷徑用「打開 URL」會彈出普通 Safari（同主畫面 Web App 資料分開）。請按右上角「登入」自動還原你嘅 Google 雲端設定，或去「系統 → Apple 捷徑」改用最新嘅「靜默背景入隊」捷徑（以後唔再彈 Safari）！"
      );
    }
  } else {
    await checkScheduledAiOverview();
  }
}

bootstrap();
