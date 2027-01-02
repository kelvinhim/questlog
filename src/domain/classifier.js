/**
 * Smart Task Classifier, Stale Item Auditor, Dynamic Tag Filter & Flexible Category Organizer.
 * - Uses Asia/Hong_Kong local date (never UTC drift)
 * - Nests Todoist subtasks (`parent_id`) under parent quests
 * - Detects stale unscheduled tasks (>180 days old) for manual user deletion review
 * - Extracts interactive personal RPG tags/categories for quick 1-tap filtering
 */

import { daysSinceIsoHK, diffDaysYYYYMMDD, getHKDateStr, parseTodoistDueDate } from "../utils/date.js";
import { resolveTaskRPG } from "./scoring.js";

const COLLECTION_PROJECT_HINTS = /書|閱讀|影|劇|動漫|電影|買|購物|超市|家居|補貨|靈感|待定|清單|寫作|films|books|shopping|writing|someday|backlog|wishlist|reading|watch|grocer/i;
const STALE_THRESHOLD_DAYS = 180;

function resolveCollectionCategory(task, categoryRules) {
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

  if (task._projectName && !/^inbox$/i.test(task._projectName)) {
    return { name: task._projectName, icon: "folder", source: "project" };
  }

  if (task.labels?.length) {
    return { name: `#${task.labels[0]}`, icon: "tag", source: "label" };
  }

  return { name: "未分類清單", icon: "layers", source: "default" };
}

const WORK_LABEL_RE = /^(work|工作|gmail|feishu|飛書|office|公司|client|客戶)$/i;
const WORK_PROJECT_RE = /工作跟進|工作專區|work\s*follow|^work$/i;

export function isWorkQuest(quest) {
  const labels = quest.labels || [];
  if (labels.some((l) => WORK_LABEL_RE.test(String(l).trim()))) return true;
  if (WORK_PROJECT_RE.test(String(quest._projectName || "").trim())) return true;
  if (WORK_PROJECT_RE.test(String(quest._sectionName || "").trim())) return true;
  return false;
}

export const DEFAULT_OVERDUE_CLEANUP_DAYS = 7;

export function organizeQuests({
  rawTasks = [],
  projectsMap = {},
  sectionsMap = {},
  categoryRules = [],
  aiTaskCache = {},
  todayStr = getHKDateStr(),
  overdueGraceDays = DEFAULT_OVERDUE_CLEANUP_DAYS,
}) {
  const graceLimit = Math.max(0, Math.min(60, Number(overdueGraceDays ?? DEFAULT_OVERDUE_CLEANUP_DAYS)));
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

  const topLevelRaw = rawTasks.filter((t) => !t.parent_id || !byId.has(String(t.parent_id)));

  const enrichSingle = (t, isSubtask = false) => {
    const dueDate = parseTodoistDueDate(t.due);
    const diffDays = dueDate ? diffDaysYYYYMMDD(dueDate, todayStr) : null;
    const projectName = projectsMap[String(t.project_id)]?.name || t._projectName || "";
    const sectionName = sectionsMap[String(t.section_id)]?.name || t._sectionName || "";
    const rawSubs = isSubtask ? [] : (childrenMap.get(String(t.id)) || []);
    const createdIso = t.added_at || t.created_at || null;
    const ageDays = createdIso ? daysSinceIsoHK(createdIso) : 0;

    const draft = {
      ...t,
      _dueDate: dueDate,
      _diffDays: diffDays,
      _projectName: projectName,
      _sectionName: sectionName,
      _subtaskCount: rawSubs.length,
      _createdIso: createdIso,
      _ageDays: ageDays,
      _isStale: !dueDate && ageDays >= STALE_THRESHOLD_DAYS,
      _isGraceOverdue: false,
    };

    const rpg = resolveTaskRPG(draft, aiTaskCache);
    draft._rpg = rpg;
    draft._isWork = isWorkQuest(draft);
    draft._subtasks = rawSubs.map((child) => enrichSingle(child, true));
    return draft;
  };

  const enriched = topLevelRaw.map((t) => enrichSingle(t, false));

  const buckets = {
    today: [],
    work: [],
    upcoming: [],
    collections: [],
    overdue: [],
    stale: [],
  };

  for (const quest of enriched) {
    // Route all personal #work / 工作跟進 tasks into the dedicated separate Work Zone!
    if (quest._isWork) {
      quest._bucket = "work";
      buckets.work.push(quest);
      continue;
    }

    const labelsLower = (quest.labels || []).map((l) => String(l).toLowerCase());
    const hasTodayTag = labelsLower.some((l) => l === "today" || l === "今日" || l === "now");
    const isUrgentP1 = Number(quest.priority) === 4;
    const isCollectionProject = COLLECTION_PROJECT_HINTS.test(
      `${quest._projectName} ${quest._sectionName} ${labelsLower.join(" ")}`
    );

    if (quest._diffDays !== null && quest._diffDays < 0) {
      const daysLate = Math.abs(quest._diffDays);
      if (daysLate <= graceLimit) {
        // Slightly overdue: keep inside Today (Catch-Up group) instead of banishing to Pending Delete!
        quest._isGraceOverdue = true;
        quest._bucket = "today";
        buckets.today.push(quest);
      } else {
        quest._bucket = "overdue";
        buckets.overdue.push(quest);
      }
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
      if (quest._isStale) {
        buckets.stale.push(quest);
      }
    }
  }

  const rankWeight = { S: 5, A: 4, B: 3, C: 2, D: 1 };
  const sortByImportance = (a, b) =>
    (b.priority || 1) - (a.priority || 1) ||
    (rankWeight[b._rpg.rank] || 0) - (rankWeight[a._rpg.rank] || 0) ||
    b._rpg.xp - a._rpg.xp;

  buckets.today.sort((a, b) => {
    const typeScore = (q) =>
      q._isGraceOverdue ? 2.5 : q._rpg.questType === "main" ? 3 : q._rpg.questType === "daily" ? 2 : 1;
    return typeScore(b) - typeScore(a) || sortByImportance(a, b);
  });

  buckets.work.sort((a, b) => {
    const dueRank = (q) => {
      if (q._diffDays !== null && q._diffDays < 0) return 0;
      if (q._diffDays === 0) return 1;
      if (q._diffDays !== null && q._diffDays > 0) return 2;
      return 3;
    };
    return dueRank(a) - dueRank(b) || (a._diffDays ?? 999) - (b._diffDays ?? 999) || sortByImportance(a, b);
  });

  buckets.upcoming.sort(
    (a, b) => (a._diffDays ?? 999) - (b._diffDays ?? 999) || sortByImportance(a, b)
  );

  buckets.overdue.sort(
    (a, b) => (a._diffDays ?? 0) - (b._diffDays ?? 0) || sortByImportance(a, b)
  );

  buckets.collections.sort(sortByImportance);
  buckets.stale.sort((a, b) => b._ageDays - a._ageDays);

  return { all: enriched, buckets };
}

/**
 * Extracts interactive personal filter tags (dynamic collections, projects & custom Todoist labels) with live counts.
 */
export function extractFilterTags(quests = [], activeSubtab = "today") {
  const counts = new Map();
  const bump = (key) => {
    if (!key || /^inbox$/i.test(key)) return;
    counts.set(key, (counts.get(key) || 0) + 1);
  };

  for (const q of quests) {
    if (activeSubtab === "collections") {
      if (q._collection?.name) bump(q._collection.name);
    } else {
      if (q._projectName) bump(q._projectName);
      for (const lbl of q.labels || []) {
        if (!["STR", "INT", "VIT", "CHA", "main", "daily", "bounty"].includes(lbl)) {
          bump(`#${lbl}`);
        }
      }
    }
  }

  return Array.from(counts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);
}

export function filterQuests(quests, { query = "", stat = "ALL", questType = "ALL", tag = "ALL" }) {
  const q = query.trim().toLowerCase();
  return quests.filter((item) => {
    if (stat !== "ALL" && item._rpg.stat !== stat) return false;
    if (questType !== "ALL" && item._rpg.questType !== questType) return false;
    if (tag !== "ALL") {
      const cleanTag = tag.startsWith("#") ? tag.slice(1) : tag;
      const matchesTag =
        item._collection?.name === tag ||
        item._projectName === tag ||
        (item.labels || []).includes(cleanTag);
      if (!matchesTag) return false;
    }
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

export function buildTodayGroups(quests) {
  const mains = [];
  const catchups = [];
  const dailies = [];
  const fieldAndMicro = [];
  const sides = [];

  for (const q of quests) {
    if (q._isGraceOverdue) catchups.push(q);
    else if (q._rpg.questType === "main") mains.push(q);
    else if (q._rpg.questType === "daily") dailies.push(q);
    else if (q._rpg.isMicro || q._rpg.isFieldQuest) fieldAndMicro.push(q);
    else sides.push(q);
  }

  const groups = [];
  if (mains.length) {
    groups.push({
      id: "today-main",
      title: "主線任務 · Main Quests",
      subtitle: "今日最值得優先搞掂嘅核心項目",
      icon: "compass",
      variant: "main",
      defaultOpen: true,
      collapseLimit: 5,
      items: mains,
    });
  }

  if (catchups.length) {
    groups.push({
      id: "today-catchup",
      title: "近期未完 · Catch-Up",
      subtitle: "稍為遲咗幾日（緩衝期內唔會入待刪，可完成或左滑 +1/+2日）",
      icon: "clock",
      variant: "arc",
      defaultOpen: true,
      collapseLimit: 6,
      items: catchups,
    });
  }

  if (dailies.length) {
    groups.push({
      id: "today-daily",
      title: "日常習慣 · Daily Routine",
      subtitle: "維持體力、內務與屬性保鮮期",
      icon: "repeat",
      variant: "arc",
      defaultOpen: true,
      collapseLimit: 5,
      items: dailies,
    });
  }

  if (sides.length) {
    groups.push({
      id: "today-side",
      title: "支線委託 · Side Quests",
      subtitle: "視乎今晚體力順手推進",
      icon: "flag",
      variant: "side",
      defaultOpen: true,
      collapseLimit: 5,
      items: sides,
    });
  }

  if (fieldAndMicro.length) {
    groups.push({
      id: "today-micro",
      title: "微委託與探索 · Micro & Field",
      subtitle: "3–15 分鐘零阻力小任務／現場探索",
      icon: "sparkles",
      variant: "side",
      defaultOpen: true,
      collapseLimit: 5,
      items: fieldAndMicro,
    });
  }

  return groups;
}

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

const ACTIONABLE_CAT_RE = /超市|採購|家居|內務|work|home|shopping|reminder|待辦/i;

export function buildCollectionGroups(quests) {
  const map = new Map();
  for (const q of quests) {
    const cat = q._collection || { name: "未分類清單", icon: "layers" };
    if (!map.has(cat.name)) {
      const isActionable = ACTIONABLE_CAT_RE.test(cat.name);
      map.set(cat.name, {
        id: `col-${cat.name}`,
        title: cat.name,
        icon: cat.icon || "folder",
        isActionable,
        items: [],
      });
    }
    map.get(cat.name).items.push(q);
  }

  // Sort actionable life lists (Shopping / Home / Work) first, then Media / Reading / Ideas
  return Array.from(map.values())
    .sort((a, b) => Number(b.isActionable) - Number(a.isActionable) || b.items.length - a.items.length)
    .map((g, idx) => ({
      ...g,
      subtitle: `${g.isActionable ? "隨時可做清單" : "收藏／興趣清單"} · ${g.items.length} 項`,
      variant: g.isActionable ? "side" : "arc",
      defaultOpen: idx === 0,
      collapseLimit: 5,
    }));
}

export function buildWorkGroups(quests) {
  const urgent = [];
  const gmail = [];
  const feishu = [];
  const general = [];

  for (const q of quests) {
    const labelsLower = (q.labels || []).map((l) => String(l).toLowerCase());
    const isUrgent =
      (q._diffDays !== null && q._diffDays <= 0) || Number(q.priority) >= 3;
    const isGmail = labelsLower.includes("gmail") || /\[gmail:/i.test(q.description || "");
    const isFeishu = labelsLower.includes("feishu") || labelsLower.includes("飛書");

    if (isUrgent && !isGmail) {
      urgent.push(q);
    } else if (isGmail) {
      gmail.push(q);
    } else if (isFeishu) {
      feishu.push(q);
    } else {
      general.push(q);
    }
  }

  const groups = [];
  if (urgent.length) {
    groups.push({
      id: "work-urgent",
      title: "今日／急辦工作 · Work Priority",
      subtitle: "今日到期或高優先級工作項目（#work）",
      icon: "briefcase",
      variant: "main",
      defaultOpen: true,
      collapseLimit: 6,
      items: urgent,
    });
  }
  if (gmail.length) {
    groups.push({
      id: "work-gmail",
      title: "星標工作郵件自動同步 · #gmail",
      subtitle: "由工作 Gmail 星標 100% 唯讀同步入個人 Todoist",
      icon: "mail",
      variant: "arc",
      defaultOpen: true,
      collapseLimit: 6,
      items: gmail,
    });
  }
  if (feishu.length) {
    groups.push({
      id: "work-feishu",
      title: "飛書跟進事項 · #feishu",
      subtitle: "經 Gemini 指揮官／手動記錄嘅飛書工作任務",
      icon: "send",
      variant: "side",
      defaultOpen: true,
      collapseLimit: 6,
      items: feishu,
    });
  }
  if (general.length) {
    groups.push({
      id: "work-general",
      title: "其他工作跟進 · #work",
      subtitle: "個人 Todoist 內獨立工作分區任務",
      icon: "folder",
      variant: "side",
      defaultOpen: !urgent.length && !gmail.length,
      collapseLimit: 6,
      items: general,
    });
  }
  return groups;
}
