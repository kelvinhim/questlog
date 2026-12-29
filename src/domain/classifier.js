/**
 * Smart Task Classifier & Flexible Dynamic Category Organizer.
 * - Uses Asia/Hong_Kong local date (never UTC drift)
 * - Nests Todoist subtasks (`parent_id`) under parent quests
 * - Dynamically categorizes non-scheduled lists (reading, anime, dramas, groceries, home supplies, custom projects)
 * - Groups active quests into RPG Main Quests, Quest Arcs, and Daily/Side Quests
 */

import { diffDaysYYYYMMDD, getHKDateStr, parseTodoistDueDate } from "../utils/date.js";
import { resolveTaskRPG } from "./scoring.js";

const COLLECTION_PROJECT_HINTS = /書|閱讀|影|劇|動漫|電影|買|購物|超市|家居|補貨|靈感|待定|清單|someday|backlog|wishlist|reading|watch|shopping|grocer/i;

/**
 * Matches a task against user-defined dynamic category rules or its Todoist project/section/AI category.
 */
function resolveCollectionCategory(task, categoryRules) {
  // 1. Prefer AI-assigned dynamic category if present
  if (task._rpg?.category) {
    const matchedRule = categoryRules.find(
      (r) => r.name.toLowerCase() === task._rpg.category.toLowerCase()
    );
    return {
      name: task._rpg.category,
      icon: matchedRule?.icon || "folder",
      source: "ai",
    };
  }

  // 2. Match against editable user category rules (prioritize task content/labels over broad project name)
  const primaryText = `${(task.labels || []).join(" ")} ${task.content || ""} ${task.description || ""}`.toLowerCase();
  const contextText = `${task._projectName || ""} ${task._sectionName || ""}`.toLowerCase();

  let bestRule = null;
  let bestScore = 0;
  for (const rule of categoryRules) {
    const kws = rule.keywords || [];
    let score = 0;
    for (const kw of kws) {
      if (!kw) continue;
      const needle = String(kw).toLowerCase();
      if (primaryText.includes(needle)) score += 3;
      else if (contextText.includes(needle)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestRule = rule;
    }
  }
  if (bestRule) {
    return { name: bestRule.name, icon: bestRule.icon || "folder", source: "rule" };
  }

  // 3. Fall back to non-Inbox Todoist Project name as a dynamic category!
  if (task._projectName && !/^inbox$/i.test(task._projectName)) {
    return { name: task._projectName, icon: "folder", source: "project" };
  }

  // 4. First Todoist label if available
  if (task.labels?.length) {
    return { name: `#${task.labels[0]}`, icon: "tag", source: "label" };
  }

  return { name: "未分類清單", icon: "layers", source: "default" };
}

/**
 * Enriches raw Todoist tasks into structured RPG Quest objects and partitions them into 4 buckets:
 * - today: Today's active missions
 * - upcoming: Future scheduled missions
 * - collections: Flexible dynamic category lists (unscheduled or list-like items)
 * - overdue: Past-due cleanup queue
 */
export function organizeQuests({
  rawTasks = [],
  projectsMap = {},
  sectionsMap = {},
  categoryRules = [],
  aiTaskCache = {},
  todayStr = getHKDateStr(),
}) {
  // Build parent -> subtasks index
  const byId = new Map();
  const childrenMap = new Map();
  for (const t of rawTasks) {
    byId.set(String(t.id), t);
  }
  for (const t of rawTasks) {
    if (t.parent_id && byId.has(String(t.parent_id))) {
      const pid = String(t.parent_id);
      if (!childrenMap.has(pid)) childrenMap.set(pid, []);
      childrenMap.get(pid).push(t);
    }
  }

  // Only top-level tasks (or orphans whose parent isn't active) become top-level cards
  const topLevelRaw = rawTasks.filter((t) => !t.parent_id || !byId.has(String(t.parent_id)));

  const enrichSingle = (t, isSubtask = false) => {
    const dueDate = parseTodoistDueDate(t.due);
    const diffDays = dueDate ? diffDaysYYYYMMDD(dueDate, todayStr) : null;
    const projectName = projectsMap[String(t.project_id)]?.name || t._projectName || "";
    const sectionName = sectionsMap[String(t.section_id)]?.name || t._sectionName || "";
    const rawSubs = isSubtask ? [] : (childrenMap.get(String(t.id)) || []);

    const draft = {
      ...t,
      _dueDate: dueDate,
      _diffDays: diffDays,
      _projectName: projectName,
      _sectionName: sectionName,
      _subtaskCount: rawSubs.length,
    };

    const rpg = resolveTaskRPG(draft, aiTaskCache);
    draft._rpg = rpg;
    draft._subtasks = rawSubs.map((child) => enrichSingle(child, true));
    return draft;
  };

  const enriched = topLevelRaw.map((t) => enrichSingle(t, false));

  const buckets = {
    today: [],
    upcoming: [],
    collections: [],
    overdue: [],
  };

  for (const quest of enriched) {
    const labelsLower = (quest.labels || []).map((l) => String(l).toLowerCase());
    const hasTodayTag = labelsLower.some((l) => l === "today" || l === "今日" || l === "now");
    const isUrgentP1 = Number(quest.priority) === 4;
    const isCollectionProject = COLLECTION_PROJECT_HINTS.test(
      `${quest._projectName} ${quest._sectionName} ${labelsLower.join(" ")}`
    );

    if (quest._diffDays !== null && quest._diffDays < 0) {
      quest._bucket = "overdue";
      buckets.overdue.push(quest);
    } else if (quest._diffDays === 0) {
      quest._bucket = "today";
      buckets.today.push(quest);
    } else if (quest._diffDays !== null && quest._diffDays > 0) {
      quest._bucket = "upcoming";
      buckets.upcoming.push(quest);
    } else if ((hasTodayTag || isUrgentP1) && !isCollectionProject && !quest._rpg.category) {
      quest._bucket = "today";
      buckets.today.push(quest);
    } else {
      quest._bucket = "collections";
      quest._collection = resolveCollectionCategory(quest, categoryRules);
      buckets.collections.push(quest);
    }
  }

  // Sort each bucket meaningfully
  const rankWeight = { S: 5, A: 4, B: 3, C: 2, D: 1 };
  const sortByImportance = (a, b) =>
    (b.priority || 1) - (a.priority || 1) ||
    (rankWeight[b._rpg.rank] || 0) - (rankWeight[a._rpg.rank] || 0) ||
    b._rpg.xp - a._rpg.xp;

  buckets.today.sort((a, b) => {
    const typeScore = (q) => (q._rpg.questType === "main" ? 3 : q._rpg.questType === "daily" ? 2 : 1);
    return typeScore(b) - typeScore(a) || sortByImportance(a, b);
  });

  buckets.upcoming.sort(
    (a, b) => (a._diffDays ?? 999) - (b._diffDays ?? 999) || sortByImportance(a, b)
  );

  buckets.overdue.sort(
    (a, b) => (a._diffDays ?? 0) - (b._diffDays ?? 0) || sortByImportance(a, b)
  );

  buckets.collections.sort(sortByImportance);

  return { all: enriched, buckets };
}

/**
 * Applies search query, stat filter, and questType filter.
 */
export function filterQuests(quests, { query = "", stat = "ALL", questType = "ALL" }) {
  const q = query.trim().toLowerCase();
  return quests.filter((item) => {
    if (stat !== "ALL" && item._rpg.stat !== stat) return false;
    if (questType !== "ALL" && item._rpg.questType !== questType) return false;
    if (q) {
      const hay = [
        item.content,
        item.description,
        item._projectName,
        item._sectionName,
        item._rpg.questLine,
        item._collection?.name,
        ...(item.labels || []),
        ...(item._subtasks || []).map((s) => s.content),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

/**
 * Groups Today's quests into authentic RPG Quest sections:
 * 1. 主線任務 (Main Quests)
 * 2. 任務鏈群組 (Quest Arcs with 2+ related side/daily quests)
 * 3. 日常委託與支線 (Standalone Daily & Side Quests)
 */
export function buildTodayGroups(quests) {
  const mains = [];
  const others = [];
  for (const q of quests) {
    if (q._rpg.questType === "main") mains.push(q);
    else others.push(q);
  }

  // Detect Quest Arcs among remaining quests (2+ items sharing same questLine)
  const arcMap = new Map();
  const standalone = [];
  for (const q of others) {
    const line = q._rpg.questLine;
    if (line) {
      if (!arcMap.has(line)) arcMap.set(line, []);
      arcMap.get(line).push(q);
    } else {
      standalone.push(q);
    }
  }

  const groups = [];
  if (mains.length) {
    groups.push({
      id: "today-main",
      title: "主線任務 · Main Quests",
      subtitle: "高優先級核心推進",
      icon: "compass",
      variant: "main",
      defaultOpen: true,
      collapseLimit: 5,
      items: mains,
    });
  }

  for (const [arcName, items] of arcMap.entries()) {
    if (items.length >= 2) {
      groups.push({
        id: `today-arc-${arcName}`,
        title: `任務鏈 · ${arcName}`,
        subtitle: `${items.length} 個關聯委託`,
        icon: "layers",
        variant: "arc",
        defaultOpen: true,
        collapseLimit: 5,
        items,
      });
    } else {
      standalone.push(...items);
    }
  }

  if (standalone.length) {
    groups.push({
      id: "today-side",
      title: "日常委託與支線",
      subtitle: "按晚間體力靈活完成",
      icon: "flag",
      variant: "side",
      defaultOpen: true,
      collapseLimit: 6,
      items: standalone,
    });
  }

  return groups;
}

/**
 * Groups Upcoming quests by time horizon.
 */
export function buildUpcomingGroups(quests) {
  const soon = [];
  const week = [];
  const later = [];
  for (const q of quests) {
    if (q._diffDays <= 3) soon.push(q);
    else if (q._diffDays <= 7) week.push(q);
    else later.push(q);
  }

  const groups = [];
  if (soon.length) {
    groups.push({
      id: "up-soon",
      title: "未來 3 日內",
      subtitle: "近期限期推進",
      icon: "clock",
      variant: "main",
      defaultOpen: true,
      collapseLimit: 5,
      items: soon,
    });
  }
  if (week.length) {
    groups.push({
      id: "up-week",
      title: "本週內 (4–7 日)",
      subtitle: "預先排程準備",
      icon: "calendar",
      variant: "side",
      defaultOpen: true,
      collapseLimit: 5,
      items: week,
    });
  }
  if (later.length) {
    groups.push({
      id: "up-later",
      title: "較遠限期 (7 日後)",
      subtitle: "中長期目標",
      icon: "compass",
      variant: "arc",
      defaultOpen: false,
      collapseLimit: 5,
      items: later,
    });
  }
  return groups;
}

/**
 * Groups Collections dynamically by category name (books, anime, drama, supermarket, home, custom projects...).
 */
export function buildCollectionGroups(quests) {
  const map = new Map();
  for (const q of quests) {
    const cat = q._collection || { name: "未分類清單", icon: "layers" };
    if (!map.has(cat.name)) {
      map.set(cat.name, {
        id: `col-${cat.name}`,
        title: cat.name,
        icon: cat.icon || "folder",
        items: [],
      });
    }
    map.get(cat.name).items.push(q);
  }

  return Array.from(map.values())
    .sort((a, b) => b.items.length - a.items.length)
    .map((g, idx) => ({
      ...g,
      subtitle: `${g.items.length} 項目`,
      variant: "arc",
      defaultOpen: idx < 2, // Open first 2 collections, keep rest compact
      collapseLimit: 5,
    }));
}
