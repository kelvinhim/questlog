/**
 * Lightweight Gemini AI Service:
 * 1. Dynamic RPG Task Review (XP / Gold / Rank S-D / Quest Type / Quest Line / Dynamic Category)
 * 2. Tactical Commander Chat (Fantastical / Todoist Add / Memory Note extraction)
 * 3. Scheduled Overview & Evolving Memory Distillation
 * 4. Natural-Day Day One Journal Reflection Synthesizer
 * 5. Guild Bounty Board AI Fresh / Serendipity Quest Generator
 */

import { buildHealthPromptContext } from "../domain/healthEngine.js";
import { compileMemoryContext, computeStatStatus } from "../domain/state.js";
import { getHKDateStr, getHKDateTimeStr } from "../utils/date.js";
import { buildCalendarPromptContext } from "./bridgeSync.js";
import { apiRequest, recordDiag, setServiceHealth } from "./diagnostics.js";
import { getHKCalendarContext } from "./hkCalendar.js";
import { buildManUtdPromptContext } from "./manUtd.js";
import { buildWeatherPromptContext } from "./weather.js";

function buildLiveIntelContext(liveIntel = {}, state = null) {
  const cal = liveIntel.calendar || getHKCalendarContext();
  return [
    cal.promptContext,
    buildCalendarPromptContext(liveIntel.bridge),
    state ? buildHealthPromptContext(state.healthHistory, state.bodyProfile) : "",
    buildWeatherPromptContext(liveIntel.weather),
    buildManUtdPromptContext(liveIntel.mufc),
  ]
    .filter(Boolean)
    .join("\n\n");
}

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_MODEL_OPTIONS = [
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite (極速推薦·最穩定)" },
  { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash (均衡聰明·穩定推薦)" },
  { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash-Lite (低延遲)" },
  { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash-Lite (舊版相容)" },
  { id: "gemini-helium", label: "Gemini Helium (深度推理·較慢，逾時自動降級)" },
];

const FALLBACK_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash-lite",
];

const RETRYABLE_FALLBACK_STATUSES = new Set([0, 404, 429, 500, 502, 503, 504]);

export function isReasoningGeminiModel(model) {
  return /helium|neon|carbon|pro|thinking/i.test(String(model || ""));
}

export function getGeminiTimeoutMs(model, operation = "") {
  const isReasoning = isReasoningGeminiModel(model);
  if (operation === "Connection Test") {
    return isReasoning ? 40000 : 20000;
  }
  if (isReasoning) {
    return operation === "AI Task Review" || operation === "AI Bounties" ? 55000 : 65000;
  }
  return 32000;
}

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
    const timeoutMs = getGeminiTimeoutMs(model, operation);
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
        timeoutMs,
      });

      const cand = res.data?.candidates?.[0];
      const text = cand?.content?.parts?.map((p) => p.text || "").join("") || "";
      if (!text) {
        const reason = cand?.finishReason || "empty_candidates";
        const emptyErr = new Error(`模型未回傳文字內容 (finishReason=${reason})`);
        emptyErr.isEmptyCandidate = true;
        throw emptyErr;
      }

      const fallbackNote = model !== preferred ? ` (由 ${preferred} 降級)` : "";
      setServiceHealth("gemini", "ok", `${model}${fallbackNote} · ${res.ms}ms`);
      return { text, model, ms: res.ms, status: res.status, fallbackFrom: model !== preferred ? preferred : null };
    } catch (err) {
      lastErr = err;
      const canFallback =
        i < candidates.length - 1 &&
        (RETRYABLE_FALLBACK_STATUSES.has(err.status) || err.isEmptyCandidate === true);
      if (canFallback) {
        const nextModel = candidates[i + 1];
        recordDiag({
          source: "Gemini AI · Fallback",
          ok: true,
          statusCode: err.status ?? null,
          ms: err.ms ?? null,
          summary: `${model} 逾時／繁忙或無回應，自動切換 ${nextModel} 重試...`,
        });
        continue;
      }
      setServiceHealth("gemini", "err", err.message);
      throw err;
    }
  }

  throw lastErr || new Error("Gemini 呼叫失敗");
}

function parseJsonSafe(rawText) {
  const cleanJson = rawText.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
  return JSON.parse(cleanJson);
}

export async function reviewTasksWithAI(tasks, { config, state, existingCategories }) {
  if (!tasks.length) return {};

  const compactTasks = tasks.slice(0, 25).map((t) => ({
    id: String(t.id),
    title: t.content,
    description: (t.description || "").slice(0, 260),
    project: t._projectName || "",
    section: t._sectionName || "",
    labels: t.labels || [],
    priority: t.priority || 1,
    due: t._dueDate || null,
    recurring: Boolean(t.due?.is_recurring),
  }));

  const categoryHints = (existingCategories || []).map((c) => c.name).join("、");
  const memoryBlock = compileMemoryContext(state);

  const systemPrompt = [
    "你係 QuestLog 嘅 8-Bit RPG 任務評核官。",
    "請根據用戶嘅長期記憶檔案同每個任務嘅 title、description、project、labels、priority (4最高/1最低) 同 due，估算動態 RPG 數值。",
    "回傳純 JSON Object，格式為 {\"reviews\": [ ... ]}，每項包含：",
    "- id (string): 原任務 id",
    "- rank (string): \"S\" | \"A\" | \"B\" | \"C\" | \"D\"",
    "- xp (integer): 10 至 140，按實際難度、時間同精力動態拉開差距",
    "- gold (integer): 5 至 75",
    "- staminaCost (integer): 0, 1, 或 2",
    "- stat (string): \"STR\" | \"INT\" | \"VIT\" | \"CHA\"",
    "- questType (string): \"main\" | \"side\" | \"daily\"",
    "- questLine (string|null): 相關任務嘅 RPG 任務鏈名稱，無關聯填 null",
    `- category (string|null): 清單／待看／待買／靈感類項目填寫動態分類名（可參考：${categoryHints}，或按內容自創）；即時行動任務填 null`,
    "- reason (string): 14 字內簡短廣東話評級理由",
  ].join("\n");

  const userPrompt = `${memoryBlock}\n\n待評核任務：\n${JSON.stringify(compactTasks)}`;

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
    parsed = parseJsonSafe(res.text);
  } catch (err) {
    recordDiag({
      source: "Gemini AI · Parse",
      ok: false,
      ms: res.ms,
      summary: `AI 評級 JSON 解析失敗：${err.message}`,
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
      reason: item.reason ? String(item.reason).trim().slice(0, 50) : "AI 動態評級",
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
 * Generates a warm, cohesive, natural-day Day One journal summary from today's HKT activities
 * (NOT verbatim quotes!).
 */
export async function synthesizeDayOneWithAI({ state, todayLogs, todayStr, config, liveIntel }) {
  const memoryBlock = compileMemoryContext(state);
  const intelBlock = buildLiveIntelContext(liveIntel, state);
  const logLines = todayLogs.length
    ? todayLogs.map((l) => `- [${l.time}] (${l.kind || "log"}${l.stat ? `/${l.stat}` : ""}) ${l.text}`).join("\n")
    : "（今日未有完成特定委託或輸入語音紀錄）";

  const prompt = [
    "請為用戶撰寫一篇可以直接存檔入 Day One 嘅每日總結日記（香港書面語帶少許自然口語感、第一人稱「我」、真誠克制、唔好浮誇）。",
    "嚴格規則：",
    "1. 絕對唔好逐句照抄用戶講過嘅原句做清單，要將全日發生的事、完成過嘅任務（或冇做任務嘅休整狀態）同碎片想法融合成自然流暢嘅總結段落。",
    "2. 控制喺 120–220 字左右，可分 2–3 小段，最後附一句簡短嘅明日溫和展望（可自然呼應聽日係咪放假／天氣／曼聯賽事）。",
    `日期：${todayStr}（香港時間）`,
    `角色狀態：LVL ${state.level}，剩餘行動力 ${state.stamina}/${state.maxStamina}`,
    `\n${intelBlock}`,
    `\n用戶長期背景：\n${memoryBlock}`,
    `\n今日自然日內的所有活動與碎片紀錄：\n${logLines}`,
  ].join("\n");

  const res = await callGenerateContent(
    {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.55 },
    },
    config,
    "Day One Summary"
  );

  recordDiag({
    source: "Gemini AI · Day One",
    ok: true,
    statusCode: res.status,
    ms: res.ms,
    summary: `已整理 ${todayStr} 自然日 Day One 日記摘要 (${res.model})`,
  });

  return res.text.trim();
}

/**
 * Generates 3 fresh / serendipity RPG Guild Bounty suggestions tailored to the user's memory,
 * HK calendar/holidays, weather, Man Utd fixtures, and decayed stats.
 */
export async function generateAiBounties({ state, collectionTasks = [], config, liveIntel, fieldZone = null }) {
  const memoryBlock = compileMemoryContext(state);
  const intelBlock = buildLiveIntelContext(liveIntel, state);
  const statLines = Object.entries(state.stats || {})
    .map(([k, s]) => {
      const info = computeStatStatus(s);
      return `${k}: 有效值 ${info.effectiveValue} (${info.isDecayed ? `已衰減 ${info.overdueDays}日` : `餘 ${info.remainDays}日`})`;
    })
    .join("；");

  const activeZone = fieldZone || state?.bountyState?.fieldZone || null;
  let zoneHint = "";
  if (activeZone?.isSavedPlace) {
    if (activeZone.placeKey === "home") {
      zoneHint = "用戶目前身處【屋企】：切勿推薦室外探索任務！請全部設計適合喺屋企即刻做到嘅微任務（護肩伸展、執檯／摺衫、備餐、閱讀 5 頁、輕鬆減壓）。";
    } else if (activeZone.placeKey === "parents") {
      zoneHint = "用戶目前身處【爸媽屋企】：切勿推薦室外旅遊探索！請推薦適合喺爸媽屋企做嘅微任務（帶狗狗散步、陪爸媽傾計、順手幫屋企處理小事）。";
    } else if (activeZone.placeKey === "office") {
      zoneHint = "用戶目前身處【公司返工】：切勿推薦室外探索或居家家務！請推薦適合返工空檔 3–5 分鐘做到嘅微任務（飲水護頸、清數碼雜訊、規劃今晚放工路線）。";
    }
  } else if (activeZone) {
    zoneHint = `用戶目前正身處室外探索區域：${activeZone.name}（${activeZone.district || ""}），第 4 張奇遇任務可加入貼合該區氛圍嘅室外或室內探索小委託。`;
  }

  const systemPrompt = [
    "你係 QuestLog 公會委託板嘅微任務發布官（用自然香港廣東話）。",
    "重點原則：用戶收工返到屋企體力有限，絕對唔好推薦高門檻大任務（例如「睇晒成套戲」、「睇晒成本書」、「做大掃除」）。",
    "經濟平衡規則：微任務 XP 必須保持輕量（3–5 分鐘 5–8 XP；10–15 分鐘 10–15 XP），絕對唔可以大過主線任務！",
    "必須設計 4 張「3 至 15 分鐘內即刻可以做到、零阻力、易達成」嘅零散微任務，同時參考今日香港工作日／公眾假期、天氣（落雨避免戶外）同曼聯賽程：",
    "- 第 1–2 張：3–5 分鐘極速微任務（0 AP，xp 5–8，gold 2–4，例如清 15 張截圖、伸展肩頸、整理銀包、Send 句問候、睇 3 分鐘預告／精華）。",
    "- 第 3 張：10 分鐘輕量行動（xp 10–15，gold 5–8，針對用戶目前最需補充嘅主屬性，貼合現時體力）。",
    "- 第 4 張：輕鬆有趣嘅 5–15 分鐘「奇遇小任務」（xp 6–14，完全唔關公事都冇問題，例如搵間新餐廳 Bookmark、聽首新歌、學個冷知識；如有當前身處區域可結合該區特色）。",
    "回傳純 JSON Object：{\"bounties\": [ { \"title\": \"20字內超具體微行動\", \"description\": \"32字內輕鬆說明\", \"stat\": \"STR|INT|VIT|CHA\", \"rank\": \"C|D\", \"xp\": 5-15, \"gold\": 2-8, \"staminaCost\": 0|1, \"durationMin\": 3|5|10|15, \"tag\": \"4字標籤如5分鐘清障\" } ] }",
  ].join("\n");

  const userPrompt = [
    intelBlock,
    zoneHint,
    `剩餘行動力：${state.stamina}/${state.maxStamina}`,
    `屬性現況：${statLines}`,
    `現有無期限清單數量：${collectionTasks.length}`,
    `\n用戶長期記憶：\n${memoryBlock}`,
  ]
    .filter(Boolean)
    .join("\n");

  const res = await callGenerateContent(
    {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.85,
        responseMimeType: "application/json",
      },
    },
    config,
    "AI Bounties"
  );

  let parsed;
  try {
    parsed = parseJsonSafe(res.text);
  } catch (err) {
    throw new Error(`AI 委託建議解析失敗：${err.message}`);
  }

  const list = Array.isArray(parsed) ? parsed : (parsed?.bounties || []);
  const results = list.slice(0, 4).map((b, idx) => {
    const dur = Math.max(2, Math.min(20, Math.round(Number(b.durationMin) || 5)));
    const defaultXp = dur <= 5 ? 6 : 12;
    const xp = Math.max(5, Math.min(15, Math.round(Number(b.xp) || defaultXp)));
    return {
      id: `ai-bounty-${Date.now().toString(36)}-${idx}`,
      kind: "fresh",
      isMicro: true,
      title: String(b.title || "5 分鐘公會小任務").slice(0, 50),
      description: String(b.description || "").slice(0, 100),
      stat: ["STR", "INT", "VIT", "CHA"].includes(b.stat) ? b.stat : "CHA",
      rank: xp >= 11 ? "C" : "D",
      xp,
      gold: Math.max(2, Math.min(8, Math.round(Number(b.gold) || Math.round(xp * 0.5)))),
      staminaCost: Math.max(0, Math.min(1, Math.round(Number(b.staminaCost) ?? (dur >= 12 ? 1 : 0)))),
      durationMin: dur,
      badge: `AI 微委託 · ${String(b.tag || (idx === 3 ? "奇遇小任務" : "極速完成")).slice(0, 10)}`,
    };
  });

  recordDiag({
    source: "Gemini AI · Bounties",
    ok: true,
    statusCode: res.status,
    ms: res.ms,
    summary: `已生成 ${results.length} 張全新公會委託建議 (${res.model})`,
  });

  return results;
}

export async function runScheduledOverviewAndMemoryReview({ slot, state, organized, config, liveIntel }) {
  const memoryBlock = compileMemoryContext(state);
  const intelBlock = buildLiveIntelContext(liveIntel, state);
  const statLines = Object.entries(state.stats || {})
    .map(([k, s]) => {
      const info = computeStatStatus(s);
      return `${k}: 有效值 ${info.effectiveValue}/100（基準 ${info.baseValue}，${info.isDecayed ? `已衰減 ${info.overdueDays} 日` : `保鮮剩 ${info.remainDays} 日`}）`;
    })
    .join("；");

  const recentLogs = (state.logs || [])
    .slice(0, 20)
    .map((l) => `[${l.time}] ${l.text}`)
    .join("\n");

  const todaySummary = (organized?.buckets?.today || [])
    .slice(0, 10)
    .map((t) => `- [${t._rpg.rank}/${t._rpg.stat}] ${t.content}`)
    .join("\n");

  const overdueSummary = (organized?.buckets?.overdue || [])
    .slice(0, 10)
    .map((t) => `- (過期 ${t._dueDate}) ${t.content}`)
    .join("\n");

  const slotTitle = slot?.title || "即時 AI 戰況覆盤與記憶整理";

  const systemPrompt = [
    "你係用戶專屬嘅 8-Bit RPG 戰術參謀同記憶整理師（用自然精簡香港廣東話）。",
    "任務：結合今日香港日期／星期幾／公眾假期連假、香港天氣、曼聯賽程、長期記憶檔案、近期日常紀錄同四大屬性衰減，做一次精準貼地嘅覆盤與行程安排建議，並提煉值得長期記住嘅新個人規律。",
    "回傳純 JSON Object：",
    "{",
    "  \"headline\": \"12字內精簡標題\",",
    "  \"summary\": \"2-3 句客觀點評目前進度、體力節奏同屬性盲點\",",
    "  \"recommendations\": [\"具體可執行建議 1（配合工作日／公眾假期／天氣／曼聯比賽）\", \"建議 2\", \"建議 3\"],",
    "  \"cleanupSuggestions\": [\"如發現過期或低價值任務，提出清理／改期建議（最多 2 條）\"],",
    "  \"recentFocusUpdate\": \"一句更新近期焦點（如無需改動填 null）\",",
    "  \"newInsights\": [\"從近期行為歸納出嘅新個人規律（每條 25 字內，切勿重複，最多 2 條）\"]",
    "}",
  ].join("\n");

  const userPrompt = [
    `覆盤類型：${slotTitle}（香港時間 ${getHKDateTimeStr()}）`,
    intelBlock,
    `角色狀態：LVL ${state.level}，今日剩餘行動力 ${state.stamina}/${state.maxStamina}，金幣 ${state.gold}`,
    `屬性狀態：${statLines}`,
    `\n=== 現有長期記憶 ===\n${memoryBlock}`,
    `\n=== 最近 20 條日常輸入與完成紀錄 ===\n${recentLogs || "（暫無紀錄）"}`,
    `\n=== 今日剩餘委託 ===\n${todaySummary || "（全部完成）"}`,
    `\n=== 過期未處理任務 ===\n${overdueSummary || "（無過期任務）"}`,
  ].join("\n");

  const res = await callGenerateContent(
    {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.35,
        responseMimeType: "application/json",
      },
    },
    config,
    "AI Overview"
  );

  let parsed;
  try {
    parsed = parseJsonSafe(res.text);
  } catch (err) {
    recordDiag({
      source: "Gemini AI · Overview Parse",
      ok: false,
      ms: res.ms,
      summary: `覆盤 JSON 解析失敗：${err.message}`,
      detail: res.text.slice(0, 240),
    });
    throw new Error("AI 戰報覆盤格式異常，請重試。");
  }

  const briefing = {
    id: `br-${Date.now().toString(36)}`,
    slotId: slot?.id || "manual",
    slotTitle,
    date: getHKDateStr(),
    time: getHKDateTimeStr(),
    model: res.model,
    headline: String(parsed.headline || slotTitle).slice(0, 40),
    summary: String(parsed.summary || "").trim(),
    recommendations: Array.isArray(parsed.recommendations)
      ? parsed.recommendations.map((x) => String(x).trim()).filter(Boolean).slice(0, 4)
      : [],
    cleanupSuggestions: Array.isArray(parsed.cleanupSuggestions)
      ? parsed.cleanupSuggestions.map((x) => String(x).trim()).filter(Boolean).slice(0, 3)
      : [],
    recentFocusUpdate: parsed.recentFocusUpdate ? String(parsed.recentFocusUpdate).trim() : null,
    newInsights: Array.isArray(parsed.newInsights)
      ? parsed.newInsights.map((x) => String(x).trim()).filter(Boolean).slice(0, 3)
      : [],
  };

  recordDiag({
    source: "Gemini AI · Overview",
    ok: true,
    statusCode: res.status,
    ms: res.ms,
    summary: `完成「${slotTitle}」並提煉 ${briefing.newInsights.length} 條記憶洞察`,
  });

  return briefing;
}

export async function sendCommanderMessage(inputText, { config, tasks, state, liveIntel }) {
  const memoryBlock = compileMemoryContext(state);
  const intelBlock = buildLiveIntelContext(liveIntel, state);

  // Include active task IDs so Gemini can recognize spoken updates matching pending tasks
  const activeTasks = (tasks || []).slice(0, 45);
  const validIds = new Set(activeTasks.map((t) => String(t.id)));
  const taskSummary = activeTasks
    .map(
      (t) =>
        `- ID:${t.id} | [${t._bucket || "task"}/${t._rpg?.stat || "INT"}] ${t.content}${t._projectName ? ` (${t._projectName})` : ""}${t._dueDate ? ` · ${t._dueDate}` : ""}`
    )
    .join("\n");

  const prompt = [
    "你係用戶嘅個人 8-Bit RPG 生活指揮官（用自然香港廣東話、精簡直接、熟悉用戶作息同偏好）。",
    "安排行程同建議時，必須考慮今日香港日期、星期幾、即將來臨嘅香港公眾假期／連假、今日天氣，以及用戶作為曼聯球迷嘅比賽日節奏。",
    `角色狀態：LVL ${state.level}，今日剩餘行動力 ${state.stamina}/${state.maxStamina}。`,
    `\n${intelBlock}`,
    `\n${memoryBlock}`,
    `\n=== 目前待辦個人任務清單（含 ID） ===\n${taskSummary || "（暫無）"}`,
    `\n用戶剛才講：「${inputText}」`,
    "回覆指引：",
    "1. 結合即時香港日曆／用戶真實行事曆／假期／天氣／曼聯賽程同你對用戶嘅認識，簡短有力回應（3–5 句內）。",
    "2. **自動識別已完成任務**：如果用戶語音／文字講咗佢「已經做完／搞掂／買咗／覆咗／去完」某件事，而且同上方待辦清單入面任何一項或多項吻合，每吻合一項就另起一行輸出：[MATCH_DONE:該任務的ID|10字內識別理由]。只可以填上方清單真實存在嘅 ID；唔確定或用戶只係話「遲啲做」就唔好輸出。",
    "3. 如用戶提到明確日期/時間要加行程，另起一行輸出：[FANTASTICAL:自然語言日程描述]",
    "4. **工作跟進事項（飛書／公司／客／工作 Email）**：如果用戶講到需要跟進嘅工作事項（例如喺飛書見到、老闆／同事／客戶交代、要覆工作電郵或準備會議文件），每一項另起一行輸出：[TODOIST_WORK:精簡工作任務標題|來源如飛書或Gmail或工作]。QuestLog 會自動加 #work（及 #feishu / #gmail）標籤放入個人 Todoist 嘅獨立工作分區（唔會碰共享 EMTMENA）。",
    "5. 如用戶想新增非工作嘅個人生活待辦去 Todoist，另起一行輸出：[TODOIST_ADD:任務標題]",
    "6. 如用戶透露咗值得長期記住嘅新習慣、身體狀況、作息變化或個人偏好，另起一行輸出：[MEMORY_NOTE:25字內精簡記憶條目]",
  ].join("\n");

  const res = await callGenerateContent(
    {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.35 },
    },
    config,
    "Commander"
  );

  const matchedDone = [];
  const seenMatchIds = new Set();
  const matchRegex = /\[MATCH_DONE:([^|\]]+)(?:\|([^\]]+))?\]/g;
  let m;
  while ((m = matchRegex.exec(res.text)) !== null) {
    const rawId = String(m[1] || "").trim();
    const reason = String(m[2] || "根據你剛才嘅匯報識別").trim().slice(0, 40);
    if (rawId && validIds.has(rawId) && !seenMatchIds.has(rawId)) {
      seenMatchIds.add(rawId);
      matchedDone.push({ id: rawId, reason });
    }
  }

  const todoistWorkItems = [];
  const workRegex = /\[TODOIST_WORK:([^|\]]+)(?:\|([^\]]+))?\]/g;
  let wm;
  while ((wm = workRegex.exec(res.text)) !== null) {
    const content = String(wm[1] || "").trim().slice(0, 120);
    const source = String(wm[2] || "工作").trim().slice(0, 20);
    if (content) {
      todoistWorkItems.push({ content, source });
    }
  }

  const fantasticalMatch = res.text.match(/\[FANTASTICAL:(.+?)\]/);
  const todoistAddMatch = res.text.match(/\[TODOIST_ADD:(.+?)\]/);
  const memoryNoteMatch = res.text.match(/\[MEMORY_NOTE:(.+?)\]/);
  const cleanReply = res.text
    .replace(/\[MATCH_DONE:[^\]]+\]/g, "")
    .replace(/\[TODOIST_WORK:[^\]]+\]/g, "")
    .replace(/\[FANTASTICAL:.+?\]/g, "")
    .replace(/\[TODOIST_ADD:.+?\]/g, "")
    .replace(/\[MEMORY_NOTE:.+?\]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  recordDiag({
    source: "Gemini AI · Commander",
    ok: true,
    statusCode: res.status,
    ms: res.ms,
    summary: `回應完成 (${res.model}${matchedDone.length ? ` · 識別 ${matchedDone.length} 項完成任務` : ""}${todoistWorkItems.length ? ` · 提煉 ${todoistWorkItems.length} 項工作待辦` : ""})`,
  });

  return {
    reply: cleanReply,
    matchedDone,
    todoistWorkItems,
    fantastical: fantasticalMatch ? fantasticalMatch[1].trim() : null,
    todoistAdd: todoistAddMatch ? todoistAddMatch[1].trim() : null,
    memoryNote: memoryNoteMatch ? memoryNoteMatch[1].trim() : null,
    model: res.model,
    ms: res.ms,
  };
}

export async function testGeminiConnection(config) {
  const res = await callGenerateContent(
    {
      contents: [{ parts: [{ text: "請只回覆 OK" }] }],
      generationConfig: { maxOutputTokens: 256 },
    },
    config,
    "Connection Test"
  );
  recordDiag({
    source: "Gemini AI · Test",
    ok: true,
    statusCode: res.status,
    ms: res.ms,
    summary: `連線正常 (${res.model}${res.fallbackFrom ? ` · 已由 ${res.fallbackFrom} 自動降級` : ""})`,
  });
  return { model: res.model, ms: res.ms, fallbackFrom: res.fallbackFrom || null };
}
