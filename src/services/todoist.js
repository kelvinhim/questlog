/**
 * Todoist Unified API v1 Service (https://api.todoist.com/api/v1/*).
 * Strict safety guard: automatically excludes and write-protects shared workspaces
 * and excluded projects (e.g. EMTMENA / MENA / Team Setup Guide) so QuestLog ONLY operates on personal projects.
 */

import { apiRequest, recordDiag, setServiceHealth } from "./diagnostics.js";
import { getHKDateStr } from "../utils/date.js";

const DEFAULT_BASE_URL = "https://api.todoist.com/api/v1";
const MAX_PAGES = 8;

// Runtime write-protection registry populated on sync
let protectedTaskIds = new Set();

function getBaseUrl(config) {
  const custom = (config?.todoistProxyUrl || "").trim().replace(/\/+$/, "");
  return custom || DEFAULT_BASE_URL;
}

function buildHeaders(config, includeJson = false) {
  const headers = { Accept: "application/json" };
  const token = (config?.todoist || "").trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (includeJson) {
    headers["Content-Type"] = "application/json";
  }
  return headers;
}

function parseExcludedProjectPatterns(config) {
  const raw =
    config?.excludedProjects !== undefined
      ? String(config.excludedProjects)
      : "EMTMENA, MENA, Team Setup Guide";
  const list = raw
    .split(/[,，\n]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  // Always protect EMTMENA by hard default
  if (!list.includes("emtmena")) list.push("emtmena");
  return list;
}

/** Identifies shared / workspace / excluded projects (including nested child projects) */
function computeExcludedProjectIds(projects, config) {
  const excludeShared = config?.excludeSharedProjects !== false;
  const patterns = parseExcludedProjectPatterns(config);
  const excludedIds = new Set();
  const excludedNames = [];

  for (const p of projects) {
    const nameLower = String(p.name || "").toLowerCase();
    const matchesName = patterns.some((pat) => nameLower.includes(pat));
    const isSharedOrWorkspace = excludeShared && (Boolean(p.is_shared) || Boolean(p.workspace_id));
    if (matchesName || isSharedOrWorkspace) {
      excludedIds.add(String(p.id));
      excludedNames.push(p.name);
    }
  }

  // Cascade to child sub-projects of any excluded project
  let changed = true;
  while (changed) {
    changed = false;
    for (const p of projects) {
      if (p.parent_id && excludedIds.has(String(p.parent_id)) && !excludedIds.has(String(p.id))) {
        excludedIds.add(String(p.id));
        excludedNames.push(p.name);
        changed = true;
      }
    }
  }

  return { excludedIds, excludedNames };
}

function assertNotProtected(taskId) {
  if (protectedTaskIds.has(String(taskId))) {
    throw new Error("安全保護攔截：此任務屬於已排除或共享專案（如 EMTMENA），QuestLog 禁止修改。");
  }
}

async function fetchPaginated(endpoint, operation, config) {
  const baseUrl = getBaseUrl(config);
  const all = [];
  let cursor = null;
  let totalMs = 0;
  let pageCount = 0;

  while (pageCount < MAX_PAGES) {
    const sep = endpoint.includes("?") ? "&" : "?";
    const url = cursor
      ? `${baseUrl}${endpoint}${sep}cursor=${encodeURIComponent(cursor)}`
      : `${baseUrl}${endpoint}`;
    const res = await apiRequest({
      service: "Todoist v1",
      operation: pageCount === 0 ? operation : `${operation} (p${pageCount + 1})`,
      url,
      options: { method: "GET", headers: buildHeaders(config) },
    });
    totalMs += res.ms;
    pageCount += 1;

    const payload = res.data;
    const chunk = Array.isArray(payload) ? payload : (payload?.results || []);
    all.push(...chunk);

    const nextCursor = !Array.isArray(payload) ? payload?.next_cursor : null;
    if (!nextCursor) break;
    cursor = nextCursor;
  }

  return { items: all, ms: totalMs, pages: pageCount };
}

/**
 * Loads personal tasks + projects + sections + labels, strictly filtering out EMTMENA & shared projects.
 */
export async function syncTodoistWorkspace(config) {
  const token = (config?.todoist || "").trim();
  const hasProxy = Boolean((config?.todoistProxyUrl || "").trim());
  if (!token && !hasProxy) {
    protectedTaskIds = new Set();
    setServiceHealth("todoist", "idle", "未填 Token（示範任務）");
    return null;
  }

  try {
    const [tasksRes, projectsRes, sectionsRes, labelsRes] = await Promise.all([
      fetchPaginated("/tasks", "Fetch Tasks", config),
      fetchPaginated("/projects", "Fetch Projects", config).catch(() => ({ items: [], ms: 0 })),
      fetchPaginated("/sections", "Fetch Sections", config).catch(() => ({ items: [], ms: 0 })),
      fetchPaginated("/labels", "Fetch Labels", config).catch(() => ({ items: [], ms: 0 })),
    ]);

    const { excludedIds, excludedNames } = computeExcludedProjectIds(projectsRes.items, config);

    const personalProjects = projectsRes.items.filter((p) => !excludedIds.has(String(p.id)));
    const personalSections = sectionsRes.items.filter((s) => !excludedIds.has(String(s.project_id)));

    const nextProtected = new Set();
    const personalTasks = [];
    for (const t of tasksRes.items) {
      if (excludedIds.has(String(t.project_id))) {
        nextProtected.add(String(t.id));
      } else {
        personalTasks.push(t);
      }
    }
    protectedTaskIds = nextProtected;

    const projectsMap = Object.fromEntries(personalProjects.map((p) => [String(p.id), p]));
    const sectionsMap = Object.fromEntries(personalSections.map((s) => [String(s.id), s]));

    const shieldNote = nextProtected.size
      ? `（已自動保護跳過 ${nextProtected.size} 項共享/排除任務）`
      : "";

    recordDiag({
      source: "Todoist v1 · Sync",
      ok: true,
      statusCode: 200,
      ms: tasksRes.ms,
      summary: `已同步 ${personalTasks.length} 項個人任務 · ${personalProjects.length} 個人專案${shieldNote}`,
    });
    setServiceHealth(
      "todoist",
      "ok",
      `${personalTasks.length} 個人任務 · 保護 ${nextProtected.size} 共享`
    );

    return {
      tasks: personalTasks,
      projects: personalProjects,
      projectsMap,
      sections: personalSections,
      sectionsMap,
      labels: labelsRes.items,
      protectedTaskCount: nextProtected.size,
      protectedProjectNames: excludedNames,
    };
  } catch (err) {
    setServiceHealth("todoist", "err", err.message);
    throw err;
  }
}

export async function closeTodoistTask(taskId, config) {
  assertNotProtected(taskId);
  const token = (config?.todoist || "").trim();
  const hasProxy = Boolean((config?.todoistProxyUrl || "").trim());
  if ((!token && !hasProxy) || String(taskId).startsWith("demo")) {
    return { demo: true };
  }

  const baseUrl = getBaseUrl(config);
  const res = await apiRequest({
    service: "Todoist v1",
    operation: "Close Task",
    url: `${baseUrl}/tasks/${encodeURIComponent(taskId)}/close`,
    options: { method: "POST", headers: buildHeaders(config) },
    expectJson: false,
  });

  recordDiag({
    source: "Todoist v1 · Close",
    ok: true,
    statusCode: res.status,
    ms: res.ms,
    summary: `個人任務 #${String(taskId).slice(-6)} 已完成`,
  });
  return res;
}

export async function deleteTodoistTaskRemote(taskId, config) {
  assertNotProtected(taskId);
  const token = (config?.todoist || "").trim();
  const hasProxy = Boolean((config?.todoistProxyUrl || "").trim());
  if ((!token && !hasProxy) || String(taskId).startsWith("demo")) {
    return { demo: true };
  }

  const baseUrl = getBaseUrl(config);
  const res = await apiRequest({
    service: "Todoist v1",
    operation: "Delete Task",
    url: `${baseUrl}/tasks/${encodeURIComponent(taskId)}`,
    options: { method: "DELETE", headers: buildHeaders(config) },
    expectJson: false,
  });

  recordDiag({
    source: "Todoist v1 · Delete",
    ok: true,
    statusCode: res.status,
    ms: res.ms,
    summary: `個人任務 #${String(taskId).slice(-6)} 已刪除`,
  });
  return res;
}

export async function rescheduleTodoistTaskToToday(taskId, config) {
  assertNotProtected(taskId);
  const token = (config?.todoist || "").trim();
  const hasProxy = Boolean((config?.todoistProxyUrl || "").trim());
  const todayStr = getHKDateStr();
  if ((!token && !hasProxy) || String(taskId).startsWith("demo")) {
    return { demo: true, due: { date: todayStr } };
  }

  const baseUrl = getBaseUrl(config);
  const res = await apiRequest({
    service: "Todoist v1",
    operation: "Reschedule Today",
    url: `${baseUrl}/tasks/${encodeURIComponent(taskId)}`,
    options: {
      method: "POST",
      headers: buildHeaders(config, true),
      body: JSON.stringify({ due_date: todayStr }),
    },
  });

  recordDiag({
    source: "Todoist v1 · Reschedule",
    ok: true,
    statusCode: res.status,
    ms: res.ms,
    summary: `個人任務已改期至今日 (${todayStr})`,
  });
  return res.data;
}

export async function createTodoistTask(payload, config) {
  const token = (config?.todoist || "").trim();
  const hasProxy = Boolean((config?.todoistProxyUrl || "").trim());
  if (!token && !hasProxy) {
    throw new Error("未設定 Todoist API Token，無法建立遠端任務。");
  }

  const baseUrl = getBaseUrl(config);
  const res = await apiRequest({
    service: "Todoist v1",
    operation: "Create Task",
    url: `${baseUrl}/tasks`,
    options: {
      method: "POST",
      headers: buildHeaders(config, true),
      body: JSON.stringify(payload),
    },
  });

  recordDiag({
    source: "Todoist v1 · Create",
    ok: true,
    statusCode: res.status,
    ms: res.ms,
    summary: `已建立個人任務：${payload.content}`,
  });
  return res.data;
}

export async function testTodoistConnection(config) {
  const token = (config?.todoist || "").trim();
  const hasProxy = Boolean((config?.todoistProxyUrl || "").trim());
  if (!token && !hasProxy) {
    throw new Error("請先輸入 Todoist API Token。");
  }
  const baseUrl = getBaseUrl(config);
  const res = await apiRequest({
    service: "Todoist v1",
    operation: "Connection Test",
    url: `${baseUrl}/projects`,
    options: { method: "GET", headers: buildHeaders(config) },
  });
  const list = Array.isArray(res.data) ? res.data : (res.data?.results || []);
  const { excludedIds } = computeExcludedProjectIds(list, config);
  const personalCount = list.length - excludedIds.size;

  recordDiag({
    source: "Todoist v1 · Test",
    ok: true,
    statusCode: res.status,
    ms: res.ms,
    summary: `連線正常：${personalCount} 個個人專案（自動排除 ${excludedIds.size} 個共享專案）`,
  });
  setServiceHealth("todoist", "ok", `測試成功 · ${res.ms}ms`);
  return { count: personalCount, excluded: excludedIds.size, ms: res.ms };
}
