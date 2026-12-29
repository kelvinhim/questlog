/**
 * Lightweight Gemini AI Service for:
 * 1. Dynamic RPG Task Review (XP / Gold / Rank S-D / Quest Type / Quest Line / Dynamic Category)
 * 2. Tactical Commander Chat (with Fantastical & Todoist action extraction)
 * 3. Connection Test with resilient model fallback (gemini-3.5-flash-lite -> 3.1-flash-lite -> 2.5-flash-lite)
 */

import { apiRequest, recordDiag, setServiceHealth } from "./diagnostics.js";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_MODEL_OPTIONS = [
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite (推薦·最輕量)" },
  { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash-Lite (低延遲)" },
  { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash-Lite (舊版相容)" },
  { id: "gemini-helium", label: "Gemini Helium (高階推理)" },
];

const FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash-lite",
];

function buildGenerateUrl(model, config) {
  const proxy = (config?.geminiProxyUrl || "").trim().replace(/\/+$/, "");
  const key = (config?.gemini || "").trim();
  if (proxy) {
    return `${proxy}/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  }
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
}

async function callGenerateContent(body, config, operation) {
  const key = (config?.gemini || "").trim();
  const proxy = (config?.geminiProxyUrl || "").trim();
  if (!key && !proxy) {
    throw new Error("未設定 Gemini API Key。");
  }

  const preferred = (config?.geminiModel || DEFAULT_GEMINI_MODEL).trim();
  const candidates = [preferred, ...FALLBACK_MODELS.filter((m) => m !== preferred)];

  let lastErr = null;
  for (let i = 0; i < candidates.length; i += 1) {
    const model = candidates[i];
    try {
      const res = await apiRequest({
        service: "Gemini AI",
        operation: `${operation} (${model})`,
        url: buildGenerateUrl(model, config),
        options: {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
        timeoutMs: 22000,
      });

      const cand = res.data?.candidates?.[0];
      const text = cand?.content?.parts?.map((p) => p.text || "").join("") || "";
      if (!text) {
        const reason = cand?.finishReason || "empty_candidates";
        throw new Error(`模型未回傳文字內容 (finishReason=${reason})`);
      }

      setServiceHealth("gemini", "ok", `${model} · ${res.ms}ms`);
      return { text, model, ms: res.ms, status: res.status };
    } catch (err) {
      lastErr = err;
      // Only auto-fallback when model ID returns 404
      if (err.status === 404 && i < candidates.length - 1) {
        continue;
      }
      setServiceHealth("gemini", "err", err.message);
      throw err;
    }
  }

  throw lastErr || new Error("Gemini 呼叫失敗");
}

/**
 * Batch-reviews tasks using a lightweight Gemini model to assign authentic RPG XP,
 * Gold, Rank, Stamina Cost, Quest Type (main/side/daily), Quest Line grouping,
 * and dynamic category (books/anime/drama/supermarket/home/etc.) based on title & description.
 */
export async function reviewTasksWithAI(tasks, { config, memory, existingCategories }) {
  if (!tasks.length) return {};

  const compactTasks = tasks.slice(0, 25).map((t) => ({
    id: String(t.id),
    title: t.content,
    description: (t.description || "").slice(0, 260),
    project: t._projectName || "",
    section: t._sectionName || "",
    labels: t.labels || [],
    priority: t.priority || 1, // Todoist API: 4=P1(urgent), 1=P4(normal)
    due: t._dueDate || null,
    recurring: Boolean(t.due?.is_recurring),
  }));

  const categoryHints = (existingCategories || []).map((c) => c.name).join("、");

  const systemPrompt = [
    "你係 QuestLog 嘅 RPG 任務評核官。用戶係香港上班族（平日早出晚歸，晚間體力有限）。",
    "請根據每個任務嘅 title、description、project、labels、priority (4最高/1最低) 同 due，估算動態 RPG 數值。",
    "回傳純 JSON Object，格式為 {\"reviews\": [ ... ]}，每項包含：",
    "- id (string): 原任務 id",
    "- rank (string): \"S\" | \"A\" | \"B\" | \"C\" | \"D\"（S=重大里程碑/高強度挑戰, A=高耗能/核心主線, B=中等任務, C=日常事務, D=輕量清單/微動作）",
    "- xp (integer): 10 至 140，必須按實際難度、時間同精力動態拉開差距，切勿全部同一分數",
    "- gold (integer): 5 至 75",
    "- staminaCost (integer): 0, 1, 或 2（極輕量採購/記錄可為 0；日常為 1；健身/深度工作/出門辦事為 2）",
    "- stat (string): \"STR\"(運動/體能) | \"INT\"(工作/學習/閱讀/研究) | \"VIT\"(家務/洗衫/煮飯/採購/健康整理) | \"CHA\"(探狗/家人/朋友/影劇放鬆)",
    "- questType (string): \"main\"(主線核心目標/高優項目) | \"side\"(支線探索/清單/社交) | \"daily\"(例行習慣/重複家務)",
    "- questLine (string|null): 將相關任務歸入同一條 RPG 任務鏈名稱（例如「體態重塑」「家居補給」「工作推進」「週末社交」），無明確關聯可為 null",
    `- category (string|null): 只有當任務屬於「清單／待看／待買／靈感」類非即時行動項先填寫動態分類名（可參考現有：${categoryHints}，或按內容自創如「動漫清單」「超市補貨」「旅行籌備」）；如屬即時/排期行動任務填 null`,
    "- reason (string): 12 字內簡短廣東話評級理由",
  ].join("\n");

  const userPrompt = `用戶背景記憶：${memory || "無"}\n\n待評核任務：\n${JSON.stringify(compactTasks)}`;

  const res = await callGenerateContent(
    {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json",
      },
    },
    config,
    "AI Task Review"
  );

  let parsed;
  try {
    const cleanJson = res.text.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
    parsed = JSON.parse(cleanJson);
  } catch (err) {
    recordDiag({
      source: "Gemini AI · Parse",
      ok: false,
      ms: res.ms,
      summary: `AI 回傳 JSON 解析失敗：${err.message}`,
      detail: res.text.slice(0, 240),
    });
    throw new Error("AI 評級回傳格式異常，請重試。");
  }

  const list = Array.isArray(parsed) ? parsed : (parsed?.reviews || []);
  const map = {};
  for (const item of list) {
    if (!item?.id) continue;
    const rank = ["S", "A", "B", "C", "D"].includes(item.rank) ? item.rank : "C";
    const stat = ["STR", "INT", "VIT", "CHA"].includes(item.stat) ? item.stat : "INT";
    const questType = ["main", "side", "daily"].includes(item.questType) ? item.questType : "side";
    map[String(item.id)] = {
      rank,
      xp: Math.max(10, Math.min(150, Math.round(Number(item.xp) || 25))),
      gold: Math.max(5, Math.min(80, Math.round(Number(item.gold) || 12))),
      staminaCost: Math.max(0, Math.min(2, Math.round(Number(item.staminaCost) ?? 1))),
      stat,
      questType,
      questLine: item.questLine ? String(item.questLine).trim() : null,
      category: item.category ? String(item.category).trim() : null,
      reason: item.reason ? String(item.reason).trim().slice(0, 48) : "AI 動態評級",
      model: res.model,
      reviewedAt: new Date().toISOString(),
    };
  }

  recordDiag({
    source: "Gemini AI · Review",
    ok: true,
    statusCode: res.status,
    ms: res.ms,
    summary: `完成 ${Object.keys(map).length} 項任務動態 XP 評級 (${res.model})`,
  });

  return map;
}

/**
 * Tactical Commander chat (supports Typeless voice dumps -> Fantastical / Todoist actions).
 */
export async function sendCommanderMessage(inputText, { config, memory, tasks, state }) {
  const taskSummary = tasks
    .slice(0, 20)
    .map((t) => `[${t._rpg?.rank || "C"}/${t._rpg?.stat || "INT"}] ${t.content}${t._dueDate ? ` (${t._dueDate})` : ""}`)
    .join("；");

  const prompt = [
    "你係用戶嘅個人 Tactical RPG 生活指揮官（用自然香港廣東話、精簡直接、重視晚間低能量護航）。",
    `角色狀態：LVL ${state.level}，今日剩餘行動力 ${state.stamina}/${state.maxStamina}。`,
    `長期記憶：${memory || "無"}`,
    `目前部分任務：${taskSummary || "暫無"}`,
    `用戶剛才講：「${inputText}」`,
    "回覆指引：",
    "1. 簡短有力回應（3–5 句內），如有需要給予優先順序建議或鼓勵。",
    "2. 如果用戶提到明確日期/時間要加行程，另起一行輸出：[FANTASTICAL:自然語言日程描述]",
    "3. 如果用戶明確想新增一個待辦任務去 Todoist，另起一行輸出：[TODOIST_ADD:任務標題]",
  ].join("\n");

  const res = await callGenerateContent(
    {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.5 },
    },
    config,
    "Commander"
  );

  const fantasticalMatch = res.text.match(/\[FANTASTICAL:(.+?)\]/);
  const todoistAddMatch = res.text.match(/\[TODOIST_ADD:(.+?)\]/);
  const cleanReply = res.text
    .replace(/\[FANTASTICAL:.+?\]/g, "")
    .replace(/\[TODOIST_ADD:.+?\]/g, "")
    .trim();

  recordDiag({
    source: "Gemini AI · Commander",
    ok: true,
    statusCode: res.status,
    ms: res.ms,
    summary: `回應完成 (${res.model})`,
  });

  return {
    reply: cleanReply,
    fantastical: fantasticalMatch ? fantasticalMatch[1].trim() : null,
    todoistAdd: todoistAddMatch ? todoistAddMatch[1].trim() : null,
    model: res.model,
    ms: res.ms,
  };
}

export async function testGeminiConnection(config) {
  const res = await callGenerateContent(
    {
      contents: [{ parts: [{ text: "請只回覆 OK" }] }],
      generationConfig: { maxOutputTokens: 16 },
    },
    config,
    "Connection Test"
  );
  recordDiag({
    source: "Gemini AI · Test",
    ok: true,
    statusCode: res.status,
    ms: res.ms,
    summary: `連線正常 (${res.model})`,
  });
  return { model: res.model, ms: res.ms };
}
