/**
 * QuestLog v2 · Tactical Dark RPG Life OS
 * Main application controller with clean event delegation, zero inline handlers,
 * dynamic AI RPG valuation, HK timezone accuracy, encrypted key vault, and full API diagnostics.
 */

import { organizeQuests } from "./domain/classifier.js";
import { buildDemoWorkspace } from "./domain/demoData.js";
import { buildTaskFingerprint } from "./domain/scoring.js";
import {
  getNextLevelXp,
  loadLocalConfig,
  loadLocalState,
  normalizeState,
  persistLocalConfig,
  persistLocalState,
} from "./domain/state.js";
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
  getFirebaseStatus,
  initFirebaseService,
  loadMainStateFromCloud,
  loadVaultEnvelopeFromCloud,
  saveMainStateToCloud,
  saveVaultEnvelopeToCloud,
  toggleGoogleAuth,
} from "./services/firebase.js";
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODEL_OPTIONS,
  reviewTasksWithAI,
  sendCommanderMessage,
  testGeminiConnection,
} from "./services/gemini.js";
import {
  buildFantasticalUrl,
  openDayOneEntry,
  processDeepLinkOnce,
} from "./services/integrations.js";
import {
  closeTodoistTask,
  createTodoistTask,
  deleteTodoistTaskRemote,
  rescheduleTodoistTaskToToday,
  syncTodoistWorkspace,
  testTodoistConnection,
} from "./services/todoist.js";
import { decryptSecrets, encryptSecrets } from "./services/vault.js";
import { icon } from "./ui/icons.js";
import { renderHud } from "./ui/renderHud.js";
import {
  renderCategoryIconSelect,
  renderCategoryModalList,
  renderDiagnosticsPanel,
  renderLogPage,
} from "./ui/renderLogAndSettings.js";
import { getQuickHabitById, renderStatsPage } from "./ui/renderStats.js";
import { renderQuestBoard } from "./ui/renderTasks.js";
import { escapeHtml, getHKDateStr, getHKDateTimeStr } from "./utils/date.js";

// Application State
let state = loadLocalState();
let config = loadLocalConfig();
let workspace = buildDemoWorkspace();
let todoistStatus = "ok"; // idle | loading | ok | err
let todoistError = "";
let aiReviewing = false;
let toastTimer = null;

const uiState = {
  activeTab: "today",
  activeSubtab: "today",
  searchQuery: "",
  statFilter: "ALL",
  typeFilter: "ALL",
  groupOpenState: {},
  groupExpandAll: {},
};

// DOM References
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
  }, 3200);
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

function getOrganizedQuests() {
  return organizeQuests({
    rawTasks: workspace.tasks || [],
    projectsMap: workspace.projectsMap || {},
    sectionsMap: workspace.sectionsMap || {},
    categoryRules: state.categoryRules || [],
    aiTaskCache: state.aiTaskCache || {},
    todayStr: getHKDateStr(),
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

function updateAuthUI() {
  const { initialized, user } = getFirebaseStatus();
  const authBtn = $("authBtn");
  const settingsAuthBtn = $("settingsAuthBtn");
  const accountInfo = $("accountInfo");
  const vaultHint = $("vaultStatusBox");

  if (user) {
    setSyncChip("雲端已同步", "ok");
    if (authBtn) authBtn.innerHTML = `${icon("unlock")}<span>登出</span>`;
    if (settingsAuthBtn) settingsAuthBtn.textContent = "登出 Google 帳號";
    if (accountInfo) {
      accountInfo.textContent = `已登入：${user.displayName || user.email}（UID: ${user.uid.slice(0, 8)}...）`;
    }
    if (vaultHint) {
      vaultHint.innerHTML =
        "<strong>個人加密保險庫已就緒</strong>：輸入自訂保險庫密碼即可將 Todoist / Gemini API Keys 喺本機以 AES-256-GCM 加密，同步至你專屬 Firestore，跨 MacBook／iPhone 免重複貼 Key，亦零明文寫入 GitHub。";
    }
  } else {
    setSyncChip(initialized ? "未登入" : "本機模式", initialized ? "warn" : "");
    if (authBtn) authBtn.innerHTML = `${icon("lock")}<span>Google 登入</span>`;
    if (settingsAuthBtn) settingsAuthBtn.textContent = "使用 Google 帳號登入";
    if (accountInfo) {
      accountInfo.textContent = initialized
        ? "已連接 Firebase，登入 Google 後即可跨裝置同步存檔同加密保險庫。"
        : "目前為本機模式（資料只儲喺此瀏覽器）。";
    }
    if (vaultHint) {
      vaultHint.innerHTML =
        "<strong>跨裝置加密保險庫</strong>：先設定 Firebase 並登入 Google，即可用 AES-256-GCM 加密同步 API Keys 到 MacBook 同 iPhone，無需部署 Cloudflare Worker。";
    }
  }
}

function renderAll() {
  // Ensure HK daily stamina reset stays fresh if tab stayed open past midnight
  const todayHK = getHKDateStr();
  if (state.lastStaminaResetDate !== todayHK) {
    state.stamina = state.maxStamina;
    state.lastStaminaResetDate = todayHK;
    persistLocalState(state);
  }

  const { user } = getFirebaseStatus();
  const organized = getOrganizedQuests();

  renderHud($("hudCard"), { state, user });
  renderQuestBoard({
    subtabsEl: $("questSubtabs"),
    boardEl: $("questBoard"),
    organized,
    uiState,
    todoistStatus,
    todoistError,
    isDemo: Boolean(workspace.isDemo),
  });
  renderStatsPage({
    statsListEl: $("statsList"),
    quickHabitsEl: $("quickHabitsGrid"),
    state,
  });
  renderLogPage({
    dayOnePreviewEl: $("dayOnePreview"),
    logListEl: $("logList"),
    overdueAuditEl: $("overdueAuditList"),
    state,
    overdueTasks: organized.buckets.overdue,
  });

  // Update AI review button state & demo badge
  const aiBtn = $("aiReviewBtn");
  if (aiBtn) {
    aiBtn.disabled = aiReviewing;
    aiBtn.innerHTML = aiReviewing
      ? `${icon("refresh", "spin")}<span>評級中...</span>`
      : `${icon("sparkles")}<span>AI 評級</span>`;
  }
  const demoTag = $("demoModeTag");
  if (demoTag) {
    demoTag.style.display = workspace.isDemo ? "inline-flex" : "none";
  }

  const memoryInput = $("memoryText");
  if (memoryInput && document.activeElement !== memoryInput) {
    memoryInput.value = state.memory || "";
  }

  renderCategoryModalList($("categoryRulesList"), state.categoryRules || []);
}

async function saveState() {
  persistLocalState(state);
  renderAll();
  const { user } = getFirebaseStatus();
  if (user) {
    try {
      await saveMainStateToCloud(state);
      setSyncChip("雲端已同步", "ok");
    } catch (err) {
      setSyncChip("同步失敗", "err");
      showErrorBanner("雲端存檔同步失敗", err.message);
    }
  }
}

function grantRewards({ xp = 25, gold = 12, stat = null, staminaCost = 1, statBoost = 1, logText = "" }) {
  if (logText) {
    state.logs.unshift({ time: getHKDateTimeStr(), text: logText });
    state.logs = state.logs.slice(0, 60);
  }

  state.xp += Math.max(0, Math.round(xp));
  state.gold += Math.max(0, Math.round(gold));

  const wasEmptyStamina = state.stamina <= 0;
  state.stamina = Math.max(0, state.stamina - Math.max(0, staminaCost));

  if (stat && state.stats[stat]) {
    state.stats[stat].value = Math.min(100, state.stats[stat].value + statBoost);
    state.stats[stat].lastDone = new Date().toISOString();
  }

  let leveledUp = false;
  while (state.xp >= getNextLevelXp(state.level)) {
    state.xp -= getNextLevelXp(state.level);
    state.level += 1;
    leveledUp = true;
  }

  saveState();
  return { leveledUp, wasEmptyStamina };
}

function switchTab(tabName) {
  uiState.activeTab = tabName;
  document.querySelectorAll(".page").forEach((p) => {
    p.classList.toggle("active", p.id === `page-${tabName}`);
  });
  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tabName);
  });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ==========================================
// Todoist Sync & Task Actions
// ==========================================
async function runTodoistSync({ notify = false, triggerAi = true } = {}) {
  const hasCreds = Boolean((config.todoist || "").trim() || (config.todoistProxyUrl || "").trim());
  if (!hasCreds) {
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
      if (notify) showToast(`已同步 ${synced.tasks.length} 項 Todoist 任務`);

      if (triggerAi && config.autoAiReview !== false && (config.gemini || config.geminiProxyUrl)) {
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

async function handleCompleteTask(taskId) {
  const quest = findQuestById(taskId);
  if (!quest) return;

  const cardEl = document.querySelector(`[data-quest-id="${CSS.escape(String(taskId))}"]`);
  if (cardEl) cardEl.classList.add("completing");

  try {
    await closeTodoistTask(taskId, config);
  } catch (err) {
    if (cardEl) cardEl.classList.remove("completing");
    showErrorBanner("完成任務同步失敗", err.message);
    showToast("未能同步完成狀態", "err");
    return;
  }

  workspace.tasks = workspace.tasks.filter((t) => String(t.id) !== String(taskId));
  const rpg = quest._rpg;
  const { leveledUp, wasEmptyStamina } = grantRewards({
    xp: rpg.xp,
    gold: rpg.gold,
    stat: rpg.stat,
    staminaCost: rpg.staminaCost,
    statBoost: rpg.rank === "S" || rpg.rank === "A" ? 2 : 1,
    logText: `完成 [${rpg.rank}/${rpg.stat}] ${quest.content} (+${rpg.xp} XP)`,
  });

  if (leveledUp) {
    showToast(`等級提升！晉升 LVL ${state.level}`, "gold");
  } else if (wasEmptyStamina) {
    showToast(`+${rpg.xp} XP · 低電量完成，記得早啲休整`, "gold");
  } else {
    showToast(`完成委託！+${rpg.xp} XP · +${rpg.gold}G (${rpg.stat})`);
  }
}

async function handleDeleteTask(taskId) {
  const quest = findQuestById(taskId);
  if (!quest) return;
  try {
    await deleteTodoistTaskRemote(taskId, config);
    workspace.tasks = workspace.tasks.filter((t) => String(t.id) !== String(taskId));
    renderAll();
    showToast("已移除過期任務");
  } catch (err) {
    showErrorBanner("刪除任務失敗", err.message);
    showToast("刪除失敗", "err");
  }
}

async function handleRescheduleToday(taskId) {
  const quest = findQuestById(taskId);
  if (!quest) return;
  try {
    await rescheduleTodoistTaskToToday(taskId, config);
    const todayStr = getHKDateStr();
    workspace.tasks = workspace.tasks.map((t) =>
      String(t.id) === String(taskId) ? { ...t, due: { ...(t.due || {}), date: todayStr } } : t
    );
    renderAll();
    showToast("已改期至今日作戰");
  } catch (err) {
    showErrorBanner("改期失敗", err.message);
    showToast("改期失敗", "err");
  }
}

// ==========================================
// Lightweight Gemini AI Task Review & Commander
// ==========================================
async function runAiTaskReview({ silentIfAllCached = false, force = false } = {}) {
  const hasGemini = Boolean((config.gemini || "").trim() || (config.geminiProxyUrl || "").trim());
  if (!hasGemini) {
    if (!silentIfAllCached) {
      showToast("請先喺「系統設定」填寫 Gemini API Key", "err");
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
    if (!silentIfAllCached) {
      showToast("所有任務均已有最新 AI 動態評級");
    }
    return;
  }

  aiReviewing = true;
  renderAll();

  try {
    const reviews = await reviewTasksWithAI(candidates, {
      config,
      memory: state.memory,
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

    // Prune stale cache entries not in active workspace (keep max 150)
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

async function handleSendCommander() {
  const input = $("aiInput");
  const text = input?.value.trim();
  if (!text) return;

  const replyBox = $("aiReplyBox");
  const actionsBox = $("commanderActions");
  const btn = $("geminiSendBtn");

  replyBox.style.display = "block";
  replyBox.className = "ai-reply-box";
  actionsBox.innerHTML = "";

  const hasGemini = Boolean((config.gemini || "").trim() || (config.geminiProxyUrl || "").trim());
  if (!hasGemini) {
    replyBox.textContent = "未設定 Gemini API Key，已先將呢句收錄到戰報日誌 (+15 XP)。";
    input.value = "";
    grantRewards({ xp: 15, gold: 8, staminaCost: 0, logText: text });
    return;
  }

  btn.disabled = true;
  replyBox.textContent = "指揮官分析戰況中...";

  try {
    const organized = getOrganizedQuests();
    const res = await sendCommanderMessage(text, {
      config,
      memory: state.memory,
      tasks: organized.all,
      state,
    });

    replyBox.textContent = res.reply;
    input.value = "";

    let actionHtml = "";
    if (res.fantastical) {
      actionHtml += `
        <a class="btn btn-fantastical" href="${buildFantasticalUrl(res.fantastical)}">
          ${icon("calendar")}<span>一鍵加入 Fantastical：${escapeHtml(res.fantastical)}</span>
        </a>`;
    }
    if (res.todoistAdd) {
      actionHtml += `
        <button type="button" class="btn btn-secondary" style="margin-top:8px;" data-action="quick-add-todoist" data-content="${escapeHtml(res.todoistAdd)}">
          ${icon("plus")}<span>一鍵新增至 Todoist：${escapeHtml(res.todoistAdd)}</span>
        </button>`;
    }
    actionsBox.innerHTML = actionHtml;

    grantRewards({ xp: 10, gold: 5, staminaCost: 0, logText: text });
  } catch (err) {
    replyBox.className = "ai-reply-box err";
    replyBox.textContent = `Gemini 回應失敗：${err.message}`;
    showErrorBanner("Gemini 指揮官連線錯誤", err.message);
  } finally {
    btn.disabled = false;
  }
}

// ==========================================
// Settings, Firebase & Encrypted Cloud Vault
// ==========================================
function populateSettingsForm() {
  $("cfgFirebase").value = config.firebase || "";
  $("cfgTodoist").value = config.todoist || "";
  $("cfgGemini").value = config.gemini || "";
  $("cfgGeminiModel").value = config.geminiModel || DEFAULT_GEMINI_MODEL;
  $("cfgMaxStamina").value = String(state.maxStamina || 6);
  $("cfgAutoAi").checked = config.autoAiReview !== false;
  $("cfgTodoistProxy").value = config.todoistProxyUrl || "";
  $("cfgGeminiProxy").value = config.geminiProxyUrl || "";
}

async function handleSaveSettings() {
  config.firebase = $("cfgFirebase").value.trim();
  config.todoist = $("cfgTodoist").value.trim();
  config.gemini = $("cfgGemini").value.trim();
  config.geminiModel = $("cfgGeminiModel").value || DEFAULT_GEMINI_MODEL;
  config.autoAiReview = $("cfgAutoAi").checked;
  config.todoistProxyUrl = $("cfgTodoistProxy").value.trim();
  config.geminiProxyUrl = $("cfgGeminiProxy").value.trim();
  persistLocalConfig(config);

  const nextMax = Math.max(3, Math.min(12, Number($("cfgMaxStamina").value) || 6));
  if (nextMax !== state.maxStamina) {
    state.maxStamina = nextMax;
    state.stamina = Math.min(state.stamina, nextMax);
    await saveState();
  }

  clearErrorBanner();
  showToast("設定已儲存，重新連線中...");

  try {
    await initFirebaseFlow();
  } catch (err) {
    showErrorBanner("Firebase 設定錯誤", err.message);
  }
  await runTodoistSync({ notify: false, triggerAi: true });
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
        todoistProxyUrl: $("cfgTodoistProxy").value.trim() || "",
        geminiProxyUrl: $("cfgGeminiProxy").value.trim() || "",
      },
      pass
    );
    await saveVaultEnvelopeToCloud(envelope);
    $("vaultPassphrase").value = "";
    showToast("API Keys 已加密同步至個人雲端保險庫", "gold");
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
      summary: "成功解密並載入個人 API Keys",
    });
    showToast("已從雲端保險庫解鎖並同步 Keys", "gold");
    await runTodoistSync({ notify: false, triggerAi: true });
  } catch (err) {
    showErrorBanner("保險庫解鎖失敗", err.message);
    showToast(err.message, "err");
  }
}

async function initFirebaseFlow() {
  await initFirebaseService(config.firebase, async (user) => {
    updateAuthUI();
    if (user) {
      try {
        const res = await loadMainStateFromCloud();
        if (res?.exists && res.data) {
          state = normalizeState(res.data);
          persistLocalState(state);
        } else {
          await saveMainStateToCloud(state);
        }
        populateSettingsForm();
        renderAll();
      } catch (err) {
        setSyncChip("讀取錯誤", "err");
        showErrorBanner("Firestore 存檔讀取失敗", err.message);
      }
    } else {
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
// Global Event Wiring (Clean Event Delegation)
// ==========================================
function bindEvents() {
  document.addEventListener("click", async (e) => {
    const target = e.target.closest("[data-action], [data-tab]");
    if (!target) return;

    // Bottom Navigation Tabs
    if (target.dataset.tab) {
      switchTab(target.dataset.tab);
      return;
    }

    const action = target.dataset.action;

    if (action === "auth-toggle") {
      try {
        await toggleGoogleAuth();
      } catch (err) {
        showErrorBanner("登入操作失敗", err.message);
        showToast(err.message, "err");
        if (!getFirebaseStatus().initialized) switchTab("settings");
      }
    } else if (action === "dismiss-error") {
      clearErrorBanner();
    } else if (action === "goto-settings") {
      switchTab("settings");
    } else if (action === "goto-stats") {
      switchTab("stats");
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
    } else if (action === "reset-filters") {
      uiState.searchQuery = "";
      uiState.statFilter = "ALL";
      uiState.typeFilter = "ALL";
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
    } else if (action === "complete-task") {
      await handleCompleteTask(target.dataset.id);
    } else if (action === "delete-task") {
      await handleDeleteTask(target.dataset.id);
    } else if (action === "reschedule-today") {
      await handleRescheduleToday(target.dataset.id);
    } else if (action === "send-commander") {
      await handleSendCommander();
    } else if (action === "log-quick") {
      const txt = $("aiInput")?.value.trim();
      if (!txt) return;
      $("aiInput").value = "";
      grantRewards({ xp: 15, gold: 8, staminaCost: 0, logText: txt });
      showToast("已記低戰報 +15 XP");
    } else if (action === "quick-add-todoist") {
      const content = target.dataset.content;
      if (!content) return;
      try {
        target.disabled = true;
        await createTodoistTask({ content, due_date: getHKDateStr() }, config);
        showToast(`已新增至 Todoist：${content}`);
        await runTodoistSync({ notify: false, triggerAi: true });
      } catch (err) {
        showErrorBanner("建立 Todoist 任務失敗", err.message);
        showToast("新增失敗", "err");
      } finally {
        target.disabled = false;
      }
    } else if (action === "quick-habit") {
      const habit = getQuickHabitById(target.dataset.habitId);
      if (!habit) return;
      const { leveledUp } = grantRewards({
        xp: habit.xp,
        gold: habit.gold,
        stat: habit.stat,
        staminaCost: habit.staminaCost,
        statBoost: 2,
        logText: habit.logText,
      });
      showToast(
        leveledUp ? `升級！晉升 LVL ${state.level}` : `${habit.title} +${habit.xp} XP (${habit.stat})`,
        leveledUp ? "gold" : "ok"
      );
    } else if (action === "send-dayone") {
      openDayOneEntry(state.logs);
    } else if (action === "save-settings") {
      await handleSaveSettings();
    } else if (action === "save-memory") {
      state.memory = $("memoryText").value.trim();
      await saveState();
      showToast("長期記憶已更新");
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
        });
        showToast(`Todoist v1 正常 (${res.count} 專案 · ${res.ms}ms)`);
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
    } else if (action === "delete-category-rule") {
      const rid = target.dataset.ruleId;
      state.categoryRules = state.categoryRules.filter((r) => r.id !== rid);
      await saveState();
      showToast("已移除分類規則");
    }
  });

  $("questSearch")?.addEventListener("input", (e) => {
    uiState.searchQuery = e.target.value;
    const clearBtn = $("searchClearBtn");
    if (clearBtn) clearBtn.style.display = uiState.searchQuery ? "grid" : "none";
    renderAll();
  });

  $("addCategoryForm")?.addEventListener("submit", handleAddCategoryRule);

  $("categoryModal")?.addEventListener("click", (e) => {
    if (e.target === $("categoryModal")) closeCategoryModal();
  });
}

// ==========================================
// Bootstrap Static SVG Icons & Init App
// ==========================================
function mountStaticChromeIcons() {
  $("brandMark").innerHTML = icon("logo");
  $("errorBannerIcon").innerHTML = icon("alert");
  $("searchIconSlot").innerHTML = icon("search");
  $("searchClearBtn").innerHTML = icon("x");
  $("syncTodoistBtn").innerHTML = `${icon("refresh")}<span>同步</span>`;
  $("commanderTitleIcon").innerHTML = icon("terminal");
  $("geminiSendBtn").innerHTML = `${icon("send")}<span>發送給指揮官</span>`;
  $("dayOneBtn").innerHTML = `${icon("journal")}<span>一鍵送去 Day One</span>`;
  $("modalCloseBtn").innerHTML = icon("x");

  // Bottom tabs
  $("tabIconToday").innerHTML = icon("sword");
  $("tabIconStats").innerHTML = icon("shield");
  $("tabIconLog").innerHTML = icon("journal");
  $("tabIconSettings").innerHTML = icon("sliders");

  // Populate Gemini model dropdown & Category icon dropdown
  const modelSelect = $("cfgGeminiModel");
  if (modelSelect) {
    modelSelect.innerHTML = GEMINI_MODEL_OPTIONS.map(
      (m) => `<option value="${m.id}">${escapeHtml(m.label)}</option>`
    ).join("");
  }
  renderCategoryIconSelect($("newCatIcon"));
}

async function bootstrap() {
  mountStaticChromeIcons();
  bindEvents();

  subscribeDiagnostics(({ entries, health }) => {
    renderDiagnosticsPanel({
      healthGridEl: $("healthGrid"),
      diagListEl: $("diagList"),
      entries,
      health,
    });
  });

  // Process Shortcuts / Bevel Deep Links safely once (prevents Safari reload double-credit)
  processDeepLinkOnce({
    onReward: ({ title, xp, gold, stat, staminaCost, toast }) => {
      grantRewards({ xp, gold, stat, staminaCost, statBoost: 2, logText: title });
      showToast(toast, "gold");
      recordDiag({
        source: "Deep Link",
        ok: true,
        summary: `${title} (+${xp} XP · ${stat})`,
      });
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

  try {
    await initFirebaseFlow();
  } catch (err) {
    showErrorBanner("Firebase 初始化失敗", err.message);
  }

  await runTodoistSync({ notify: false, triggerAi: true });
}

bootstrap();
