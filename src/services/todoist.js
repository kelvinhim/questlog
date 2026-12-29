/**
 * Todoist Unified API v1 Service (https://api.todoist.com/api/v1/*).
 * Never calls deprecated /rest/v2/ endpoints.
 * Supports cursor pagination, projects/sections/labels metadata, close, reschedule, delete & optional proxy URL.
 */

import { apiRequest, recordDiag, setServiceHealth } from "./diagnostics.js";
import { getHKDateStr } from "../utils/date.js";

const DEFAULT_BASE_URL = "https://api.todoist.com/api/v1";
const MAX_PAGES = 8;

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

/** Fetches all pages of a Todoist v1 paginated list endpoint */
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
 * Loads tasks + projects + sections + labels in parallel for rich RPG structuring.
 */
export async function syncTodoistWorkspace(config) {
  const token = (config?.todoist || "").trim();
  const hasProxy = Boolean((config?.todoistProxyUrl || "").trim());
  if (!token && !hasProxy) {
    setServiceHealth("todoist", "idle", "未填 Token（使用示範任務）");
    return null;
  }

  try {
    const [tasksRes, projectsRes, sectionsRes, labelsRes] = await Promise.all([
      fetchPaginated("/tasks", "Fetch Tasks", config),
      fetchPaginated("/projects", "Fetch Projects", config).catch(() => ({ items: [], ms: 0 })),
      fetchPaginated("/sections", "Fetch Sections", config).catch(() => ({ items: [], ms: 0 })),
      fetchPaginated("/labels", "Fetch Labels", config).catch(() => ({ items: [], ms: 0 })),
    ]);

    const projectsMap = Object.fromEntries(projectsRes.items.map((p) => [String(p.id), p]));
    const sectionsMap = Object.fromEntries(sectionsRes.items.map((s) => [String(s.id), s]));

    recordDiag({
      source: "Todoist v1 · Sync",
      ok: true,
      statusCode: 200,
      ms: tasksRes.ms,
      summary: `已同步 ${tasksRes.items.length} 項任務 · ${projectsRes.items.length} 專案 · ${sectionsRes.items.length} 分區 · ${labelsRes.items.length} 標籤`,
    });
    setServiceHealth("todoist", "ok", `${tasksRes.items.length} 項任務 · ${tasksRes.ms}ms`);

    return {
      tasks: tasksRes.items,
      projects: projectsRes.items,
      projectsMap,
      sections: sectionsRes.items,
      sectionsMap,
      labels: labelsRes.items,
    };
  } catch (err) {
    setServiceHealth("todoist", "err", err.message);
    throw err;
  }
}

export async function closeTodoistTask(taskId, config) {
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
    summary: `任務 #${String(taskId).slice(-6)} 已標記完成`,
  });
  return res;
}

export async function deleteTodoistTaskRemote(taskId, config) {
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
    summary: `任務 #${String(taskId).slice(-6)} 已永久刪除`,
  });
  return res;
}

export async function rescheduleTodoistTaskToToday(taskId, config) {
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
    summary: `任務已改期至今日 (${todayStr})`,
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
    summary: `已建立任務：${payload.content}`,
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
  recordDiag({
    source: "Todoist v1 · Test",
    ok: true,
    statusCode: res.status,
    ms: res.ms,
    summary: `連線正常，讀取到 ${list.length} 個專案`,
  });
  setServiceHealth("todoist", "ok", `測試成功 · ${res.ms}ms`);
  return { count: list.length, ms: res.ms };
}
