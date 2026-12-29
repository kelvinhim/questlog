/**
 * Realistic demo dataset shown only when no Todoist API Token is configured.
 * Showcases Main Quests, Quest Arcs with subtasks, Upcoming deadlines,
 * flexible dynamic collections (reading, anime, supermarket, home supplies), and Overdue cleanup.
 */

import { getHKDateStr } from "../utils/date.js";

function offsetDateStr(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return getHKDateStr(d);
}

export function buildDemoWorkspace() {
  const today = getHKDateStr();

  const projects = [
    { id: "p-work", name: "工作項目" },
    { id: "p-fit", name: "體態重塑" },
    { id: "p-life", name: "生活補給" },
    { id: "p-media", name: "影劇與閱讀" },
  ];

  const tasks = [
    {
      id: "demo-1",
      content: "完成 Q1 產品方案簡報初稿",
      description: "整理核心數據、風險對照同下週匯報重點，控制喺 12 頁內。",
      project_id: "p-work",
      priority: 4,
      labels: ["main", "INT"],
      due: { date: today },
    },
    {
      id: "demo-1-sub1",
      parent_id: "demo-1",
      content: "核對上月轉化率數字",
      project_id: "p-work",
      priority: 2,
      labels: ["INT"],
      due: { date: today },
    },
    {
      id: "demo-1-sub2",
      parent_id: "demo-1",
      content: "整理 3 個關鍵行動方案",
      project_id: "p-work",
      priority: 2,
      labels: ["INT"],
      due: { date: today },
    },
    {
      id: "demo-2",
      content: "收工去 Gym 操背 + 20 分鐘斜坡快走",
      description: "留意右肩熱身同肩胛控制，唔好硬谷大重量。",
      project_id: "p-fit",
      priority: 3,
      labels: ["STR"],
      due: { date: today },
    },
    {
      id: "demo-3",
      content: "洗衫＋執好聽日返工帶飯盒",
      description: "順手放埋明朝運動衫入袋。",
      project_id: "p-life",
      priority: 2,
      labels: ["VIT", "daily"],
      due: { date: today, is_recurring: true },
    },
    {
      id: "demo-4",
      content: "約父母週末返去探狗散步",
      description: "問下星期六下晝定星期日朝早方便。",
      project_id: "p-life",
      priority: 2,
      labels: ["CHA"],
      due: { date: offsetDateStr(2) },
    },
    {
      id: "demo-5",
      content: "預約牙醫半年例行洗牙",
      description: "揀放工 7:30pm 後或者星期六朝早時段。",
      project_id: "p-life",
      priority: 3,
      labels: ["VIT"],
      due: { date: offsetDateStr(5) },
    },
    {
      id: "demo-6",
      content: "讀《伊利亞德》Book VI（赫克托耳告別）",
      description: "臨瞓前睇 20 分鐘，唔好拎手機上床。",
      project_id: "p-media",
      priority: 1,
      labels: ["INT"],
    },
    {
      id: "demo-7",
      content: "追新一季《葬送的芙莉蓮》動畫",
      description: "週末放鬆時間睇 2 集。",
      project_id: "p-media",
      priority: 1,
      labels: ["CHA"],
    },
    {
      id: "demo-8",
      content: "超市買雞胸肉、雞蛋、低脂牛奶、藍莓",
      description: "放工經過順路買夠 4 日份量。",
      project_id: "p-life",
      priority: 1,
      labels: ["VIT"],
    },
    {
      id: "demo-9",
      content: "補貨洗衣液同廚房紙巾",
      description: "網購或者週末經過藥房入貨。",
      project_id: "p-life",
      priority: 1,
      labels: ["VIT"],
    },
    {
      id: "demo-10",
      content: "執拾書檯充電線同舊收據",
      description: "拖咗幾日，10 分鐘可以搞掂。",
      project_id: "p-life",
      priority: 2,
      labels: ["VIT"],
      due: { date: offsetDateStr(-4) },
    },
    {
      id: "demo-11",
      content: "覆舊同事聚會時間投票",
      project_id: "p-life",
      priority: 1,
      labels: ["CHA"],
      due: { date: offsetDateStr(-2) },
    },
  ];

  return {
    tasks,
    projects,
    projectsMap: Object.fromEntries(projects.map((p) => [p.id, p])),
    sections: [],
    sectionsMap: {},
    labels: [],
    isDemo: true,
  };
}
