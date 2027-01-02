/**
 * QuestLog Health Telemetry, 4-Category Drink Volume Submenu,
 * Missing-Sleep Manual Prompt & 7d/30d Historical Health Dashboard Renderer.
 */

import {
  computeHistoricalHealthSeries,
  computeReadinessAndInsights,
  DAILY_HEALTH_XP_CAP,
  DRINK_TYPE_ORDER,
  DRINK_TYPES,
  evaluateHealthXpMilestones,
  needsManualSleepPrompt,
  normalizeBodyProfile,
} from "../domain/healthEngine.js";
import { escapeHtml, getHKDateStr } from "../utils/date.js";
import { icon } from "./icons.js";

const DRINK_ICONS = {
  water: "water",
  coffee: "coffee",
  sugary: "soda",
  alcohol: "beer",
};

function fmtSyncTime(iso) {
  if (!iso) return "未同步 Apple Health";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "已同步";
    return `同步於 ${new Intl.DateTimeFormat("zh-HK", {
      timeZone: "Asia/Hong_Kong",
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d)}`;
  } catch {
    return "已同步";
  }
}

function renderDrinkButtonsRow(hydration) {
  const counts = {
    water: hydration.waterMl > 0 ? `${hydration.waterMl}ml` : "點擊選量",
    coffee: hydration.coffeeCups > 0 ? `${hydration.coffeeCups} 杯` : "點擊選量",
    sugary: hydration.sugaryCups > 0 ? `${hydration.sugaryCups} 杯` : "點擊選量",
    alcohol: hydration.alcoholUnits > 0 ? `${hydration.alcoholUnits} 單位` : "點擊選量",
  };

  return `
    <div class="drink-quick-grid">
      ${DRINK_TYPE_ORDER.map((typeKey) => {
        const def = DRINK_TYPES[typeKey];
        return `
          <button type="button" class="drink-cat-btn drink-cat-${def.id}" data-action="open-drink-modal" data-drink-type="${def.id}">
            <span class="drink-cat-top">
              ${icon(DRINK_ICONS[def.id])}
              <span>${escapeHtml(def.shortLabel)}</span>
            </span>
            <span class="drink-cat-sub">${escapeHtml(counts[def.id])}</span>
          </button>`;
      }).join("")}
    </div>`;
}

/**
 * Renders the compact Body Readiness + Missing-Sleep Banner + 4-Category Drink Quick Panel on Home (`總覽`).
 */
export function renderHomeHealthCard({
  container,
  state,
  todayLogsCount = 0,
  healthUpdatedAt = null,
  bridgeConfigured = false,
}) {
  if (!container) return;
  const todayHK = getHKDateStr();
  const profile = normalizeBodyProfile(state.bodyProfile);
  const readiness = computeReadinessAndInsights(state.healthHistory || {}, profile, todayHK);
  const today = readiness.today;
  const hyd = readiness.hydration;
  const showSleepPrompt = needsManualSleepPrompt(today, {
    hasActivityToday: todayLogsCount > 0,
    dismissedDate: state.dismissedSleepPromptDate || "",
    todayHK,
  });

  const sleepPct = today.sleepHours ? Math.min(100, Math.round((today.sleepHours / profile.dailySleepHoursGoal) * 100)) : 0;
  const stepsPct = today.steps ? Math.min(100, Math.round((today.steps / profile.dailyStepGoal) * 100)) : 0;
  const exPct = today.exerciseMinutes ? Math.min(100, Math.round((today.exerciseMinutes / profile.dailyExerciseMinGoal) * 100)) : 0;

  const sleepPromptHtml = showSleepPrompt
    ? `
      <div class="sleep-missing-banner">
        <div class="sleep-missing-text">
          <strong>${icon("moon")}昨晚未有睡眠紀錄</strong>
          <span>忘記戴 Apple Watch 或手機未記錄？補填返等系統準確計算今日電量同建議：</span>
        </div>
        <div class="sleep-missing-actions">
          <button type="button" class="btn btn-gold btn-sm" data-action="open-sleep-modal">補填睡眠時間</button>
          <button type="button" class="btn-micro" data-action="dismiss-sleep-prompt">今日略過</button>
        </div>
      </div>`
    : "";

  const topInsight = readiness.insights[0] || "";

  container.innerHTML = `
    <div class="panel-head" style="margin-bottom:8px;">
      <h3 class="panel-title">
        ${icon("activity")}<span>身體電量 & 補水</span>
        <span class="readiness-pill" style="--r-color:${readiness.tier.color};">
          ${readiness.score} · ${escapeHtml(readiness.tier.label)}
        </span>
      </h3>
      <div style="display:flex; gap:5px; align-items:center;">
        ${
          bridgeConfigured
            ? `<button type="button" class="btn-micro" data-action="sync-bridge" title="同步 Apple Health 與日曆">${icon("refresh")}</button>`
            : ""
        }
        <button type="button" class="btn-micro" data-action="goto-health-dashboard">歷史圖表 →</button>
      </div>
    </div>

    ${sleepPromptHtml}

    <div class="health-mini-grid">
      <button type="button" class="health-mini-tile" data-action="open-sleep-modal" title="點擊補填或修改睡眠時間">
        <div class="health-mini-top"><span>睡眠</span><span>${today.sleepHours !== null ? `${today.sleepHours.toFixed(1)}h` : "未記錄"}</span></div>
        <div class="health-mini-bar"><span style="width:${sleepPct}%; background:${sleepPct >= 90 ? "var(--ok)" : "var(--gold-bright)"};"></span></div>
        <div class="health-mini-sub">${today.sleepStart && today.sleepEnd ? `${escapeHtml(today.sleepStart)}–${escapeHtml(today.sleepEnd)}` : `目標 ${profile.dailySleepHoursGoal}h · 點擊補填`}</div>
      </button>

      <div class="health-mini-tile">
        <div class="health-mini-top"><span>步數</span><span>${today.steps !== null ? today.steps.toLocaleString() : "—"}</span></div>
        <div class="health-mini-bar"><span style="width:${stepsPct}%; background:var(--accent);"></span></div>
        <div class="health-mini-sub">目標 ${profile.dailyStepGoal.toLocaleString()}</div>
      </div>

      <div class="health-mini-tile">
        <div class="health-mini-top"><span>運動</span><span>${today.exerciseMinutes !== null ? `${today.exerciseMinutes}m` : "—"}</span></div>
        <div class="health-mini-bar"><span style="width:${exPct}%; background:#38e296;"></span></div>
        <div class="health-mini-sub">${today.activeKcal ? `${today.activeKcal} kcal` : `目標 ${profile.dailyExerciseMinGoal}m`}</div>
      </div>

      <button type="button" class="health-mini-tile" data-action="open-drink-modal" data-drink-type="water">
        <div class="health-mini-top"><span>淨補水</span><span>${hyd.netWaterMl}ml</span></div>
        <div class="health-mini-bar"><span style="width:${hyd.pct}%; background:#38d9ff;"></span></div>
        <div class="health-mini-sub">${hyd.pct}% / ${hyd.goalMl}ml</div>
      </button>
    </div>

    <div class="drink-section-head">
      <span>快速記錄飲品（點類別揀 ml 分量）</span>
      ${
        hyd.count > 0
          ? `<button type="button" class="btn-micro" data-action="undo-last-drink">撤銷上一杯</button>`
          : `<span class="field-hint">${escapeHtml(fmtSyncTime(healthUpdatedAt || today.updatedAt))}</span>`
      }
    </div>
    ${renderDrinkButtonsRow(hyd)}

    ${
      topInsight
        ? `<div class="health-insight-inline">${icon("sparkles")}<span>${escapeHtml(topInsight)}</span></div>`
        : ""
    }
  `;
}

/**
 * Renders the full Offline→Online Body Telemetry, Hydration Log, and 7d/30d Historical Dashboard
 * inside `角色 -> 身體數據` (`page-stats` subpage `health`).
 */
export function renderHealthDashboardPage({
  container,
  state,
  uiState,
  healthUpdatedAt = null,
  bridgeConfigured = false,
}) {
  if (!container) return;
  const todayHK = getHKDateStr();
  const profile = normalizeBodyProfile(state.bodyProfile);
  const readiness = computeReadinessAndInsights(state.healthHistory || {}, profile, todayHK);
  const today = readiness.today;
  const hyd = readiness.hydration;
  const xpState = evaluateHealthXpMilestones(today, profile, state.healthXpAwarded || {}, todayHK);

  const rangeDays = uiState.healthRangeDays === 30 ? 30 : 7;
  const metricKey = uiState.healthChartMetric || "sleep";
  const hist = computeHistoricalHealthSeries(state.healthHistory || {}, profile, rangeDays);

  const metricDefs = {
    sleep: {
      label: "睡眠",
      unit: "h",
      goal: profile.dailySleepHoursGoal,
      maxFloor: 10,
      color: "#a78bfa",
      getVal: (d) => d.sleepHours,
      fmt: (v) => (v > 0 ? `${v.toFixed(1)}h` : "—"),
      avgText: hist.averages.sleepHours ? `平均 ${hist.averages.sleepHours.toFixed(1)} 小時 · 有紀錄 ${hist.averages.daysWithSleep}/${rangeDays} 日` : "暫未有睡眠紀錄",
    },
    steps: {
      label: "步數",
      unit: "步",
      goal: profile.dailyStepGoal,
      maxFloor: profile.dailyStepGoal * 1.25,
      color: "#38d9ff",
      getVal: (d) => d.steps,
      fmt: (v) => (v > 0 ? (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v)) : "—"),
      avgText: hist.averages.steps ? `平均 ${Math.round(hist.averages.steps).toLocaleString()} 步 · 達標 ${hist.averages.daysStepGoalMet}/${rangeDays} 日` : "暫未有步數紀錄",
    },
    exercise: {
      label: "運動",
      unit: "分",
      goal: profile.dailyExerciseMinGoal,
      maxFloor: Math.max(60, profile.dailyExerciseMinGoal * 1.5),
      color: "#38e296",
      getVal: (d) => d.exerciseMinutes,
      fmt: (v) => (v > 0 ? `${v}m` : "—"),
      avgText: hist.averages.exerciseMinutes ? `平均 ${Math.round(hist.averages.exerciseMinutes)} 分鐘` : "暫未有運動紀錄",
    },
    water: {
      label: "淨補水",
      unit: "ml",
      goal: profile.dailyWaterMlGoal,
      maxFloor: profile.dailyWaterMlGoal * 1.2,
      color: "#38d9ff",
      getVal: (d) => d.netWaterMl,
      fmt: (v) => (v > 0 ? `${(v / 1000).toFixed(1)}L` : "—"),
      avgText: hist.averages.netWaterMl ? `平均 ${Math.round(hist.averages.netWaterMl)} ml · 達標 ${hist.averages.daysWaterGoalMet}/${rangeDays} 日` : "暫未有補水紀錄",
    },
    drinks: {
      label: "飲品分佈",
      unit: "",
      goal: 0,
      maxFloor: 4,
      color: "#ff9f43",
      getVal: (d) => d.coffeeCups + d.sugaryCups + d.alcoholUnits,
      fmt: (v) => (v > 0 ? `${Math.round(v * 10) / 10}` : "0"),
      avgText: `${rangeDays}日累計：咖啡 ${hist.averages.totalCoffeeCups} 杯 · 有糖 ${hist.averages.totalSugaryCups} 杯 · 酒精 ${hist.averages.totalAlcoholUnits} 單位`,
    },
  };

  const activeMetric = metricDefs[metricKey] || metricDefs.sleep;
  const maxVal = Math.max(
    activeMetric.maxFloor,
    activeMetric.goal ? activeMetric.goal * 1.15 : 0,
    ...hist.series.map((d) => activeMetric.getVal(d) || 0)
  );
  const goalLinePct = activeMetric.goal > 0 ? Math.min(95, Math.round((activeMetric.goal / maxVal) * 100)) : 0;

  const barsHtml = hist.series
    .map((d, idx) => {
      const val = activeMetric.getVal(d) || 0;
      const pct = val > 0 ? Math.max(6, Math.min(100, Math.round((val / maxVal) * 100))) : 0;
      const metGoal = activeMetric.goal > 0 && val >= activeMetric.goal;
      const barColor =
        metricKey === "drinks"
          ? d.alcoholUnits > 0
            ? "#ff5e78"
            : d.sugaryCups > 0
              ? "#ff9f43"
              : "#d49559"
          : metGoal
            ? "#38e296"
            : activeMetric.color;
      const showLabel = rangeDays === 7 || idx === 0 || idx === hist.series.length - 1 || idx % 5 === 0;
      const labelText = rangeDays === 7 ? (d.isToday ? "今日" : `週${d.weekdayShort}`) : `${d.dayNum}`;
      const tooltip = `${d.dateStr}: ${activeMetric.fmt(val)}${metricKey === "drinks" ? ` (啡${d.coffeeCups}/糖${d.sugaryCups}/酒${d.alcoholUnits})` : ""}`;

      return `
        <div class="health-bar-col ${d.isToday ? "is-today" : ""}" title="${escapeHtml(tooltip)}">
          ${rangeDays === 7 ? `<span class="health-bar-val">${escapeHtml(activeMetric.fmt(val))}</span>` : ""}
          <div class="health-bar-track">
            <div class="health-bar-fill" style="height:${pct}%; background:${barColor};"></div>
          </div>
          <span class="health-bar-label">${showLabel ? escapeHtml(labelText) : ""}</span>
        </div>`;
    })
    .join("");

  const telemetryCells = [
    {
      label: "睡眠時長",
      val: today.sleepHours !== null ? `${today.sleepHours.toFixed(1)} h` : "未記錄",
      sub:
        today.sleepStart && today.sleepEnd
          ? `${today.sleepStart}–${today.sleepEnd}${today.sleepSource === "manual" ? " · 手填" : ""}`
          : `目標 ${profile.dailySleepHoursGoal}h`,
    },
    {
      label: "今日步數",
      val: today.steps !== null ? today.steps.toLocaleString() : "—",
      sub: `目標 ${profile.dailyStepGoal.toLocaleString()}`,
    },
    {
      label: "運動分鐘",
      val: today.exerciseMinutes !== null ? `${today.exerciseMinutes} 分` : "—",
      sub: `目標 ${profile.dailyExerciseMinGoal} 分`,
    },
    {
      label: "活動能量",
      val: today.activeKcal !== null ? `${today.activeKcal} kcal` : "—",
      sub: today.standHours !== null ? `站立 ${today.standHours} 小時` : "Apple Health",
    },
    {
      label: "靜息心率",
      val: today.restingHr !== null ? `${today.restingHr} bpm` : "—",
      sub: readiness.baselines.restingHr ? `7日均 ${readiness.baselines.restingHr} bpm` : "恢復指標",
    },
    {
      label: "HRV (SDNN)",
      val: today.hrvMs !== null ? `${today.hrvMs} ms` : "—",
      sub: readiness.baselines.hrvMs ? `7日均 ${readiness.baselines.hrvMs} ms` : "自律神經恢復",
    },
    {
      label: "體重 / 目標",
      val: `${today.bodyWeightKg ?? profile.weightKg} kg`,
      sub: `${profile.heightCm}cm · ${profile.age}歲`,
    },
    {
      label: "正念 / VO2",
      val:
        today.vo2Max !== null
          ? `VO2 ${today.vo2Max}`
          : today.mindfulMinutes !== null
            ? `${today.mindfulMinutes}m 正念`
            : "—",
      sub: today.mindfulMinutes ? `正念 ${today.mindfulMinutes} 分` : "額外指標",
    },
  ];

  const workoutsHtml =
    Array.isArray(today.workouts) && today.workouts.length
      ? `
        <div class="health-workouts-row">
          ${today.workouts
            .map(
              (w) =>
                `<span class="health-workout-chip">${icon("dumbbell")}<span>${escapeHtml(w.type)}${w.durationMin ? ` ${w.durationMin}m` : ""}${w.kcal ? ` · ${w.kcal}kcal` : ""}</span></span>`
            )
            .join("")}
        </div>`
      : "";

  const drinkLogHtml = hyd.drinks.length
    ? `
      <div class="drink-log-list">
        ${hyd.drinks
          .slice()
          .reverse()
          .slice(0, 12)
          .map((d) => {
            const def = DRINK_TYPES[d.type] || DRINK_TYPES.water;
            const netSign = d.netMl >= 0 ? `+${d.netMl}ml` : `${d.netMl}ml`;
            return `
              <div class="drink-log-pill">
                <span class="drink-log-dot" style="background:${def.color};"></span>
                <span class="drink-log-time">${escapeHtml(d.time || "")}</span>
                <strong>${escapeHtml(def.shortLabel)} ${d.ml}ml</strong>
                <span class="drink-log-net">${escapeHtml(netSign)}</span>
              </div>`;
          })
          .join("")}
      </div>`
    : `<div class="field-hint" style="margin-top:8px;">今日未有飲品紀錄，撳上面 4 個類別按鈕揀 ml 分量即入數！</div>`;

  container.innerHTML = `
    <!-- 1. Today Readiness & Apple Health Telemetry -->
    <section class="panel" style="box-shadow:var(--px-frame-cyan);">
      <div class="panel-head">
        <h2 class="panel-title">${icon("activity")}今日身體電量與遙測</h2>
        <span class="readiness-pill" style="--r-color:${readiness.tier.color};">
          ${readiness.score}/100 · ${escapeHtml(readiness.tier.label)}
        </span>
      </div>

      <div class="health-sync-meta">
        <span>${escapeHtml(fmtSyncTime(healthUpdatedAt || today.updatedAt))}</span>
        <span>今日健康自動獎勵：<strong>${xpState.earnedTodayXp} / ${DAILY_HEALTH_XP_CAP} XP</strong></span>
      </div>

      <div class="health-telemetry-grid">
        ${telemetryCells
          .map(
            (c) => `
            <div class="health-metric-box">
              <div class="health-metric-label">${escapeHtml(c.label)}</div>
              <div class="health-metric-val">${escapeHtml(c.val)}</div>
              <div class="health-metric-sub">${escapeHtml(c.sub)}</div>
            </div>`
          )
          .join("")}
      </div>

      ${workoutsHtml}

      <div class="health-insights-box">
        <div class="health-insights-title">${icon("sparkles")}個人化身體洞察</div>
        ${readiness.insights.map((ins) => `<div class="health-insight-row">• ${escapeHtml(ins)}</div>`).join("")}
      </div>

      <div class="btn-row" style="margin-top:10px;">
        <button type="button" class="btn btn-gold btn-sm" data-action="open-sleep-modal">
          ${icon("moon")}<span>${today.sleepHours ? "修改今日睡眠" : "手動補填睡眠"}</span>
        </button>
        ${
          bridgeConfigured
            ? `<button type="button" class="btn btn-secondary btn-sm" data-action="sync-bridge">${icon("refresh")}<span>同步 Apple Health</span></button>`
            : `<button type="button" class="btn btn-secondary btn-sm" data-action="goto-bridge-setup">設定 Apple Health 捷徑</button>`
        }
        <button type="button" class="btn btn-secondary btn-sm" data-action="goto-body-profile">身體基準設定</button>
      </div>
    </section>

    <!-- 2. 4-Category Hydration & Drink Tracker -->
    <section class="panel">
      <div class="panel-head">
        <h2 class="panel-title">${icon("water")}今日飲水與飲品追蹤</h2>
        <span class="field-hint">${hyd.netWaterMl} / ${hyd.goalMl} ml (${hyd.pct}%)</span>
      </div>
      <div class="hydration-progress-bar">
        <div class="hydration-progress-fill" style="width:${hyd.pct}%;"></div>
      </div>
      <div class="hydration-breakdown-row">
        <span>清水 <strong>${hyd.waterMl}ml</strong></span>
        <span>咖啡 <strong>${hyd.coffeeCups}杯</strong></span>
        <span>有糖 <strong>${hyd.sugaryCups}杯</strong></span>
        <span>酒精 <strong>${hyd.alcoholUnits}單位</strong></span>
      </div>
      ${renderDrinkButtonsRow(hyd)}
      <div class="drink-section-head" style="margin-top:10px;">
        <span>今日飲品紀錄 (${hyd.count})</span>
        ${hyd.count > 0 ? `<button type="button" class="btn-micro" data-action="undo-last-drink">撤銷上一杯</button>` : ""}
      </div>
      ${drinkLogHtml}
    </section>

    <!-- 3. 7-Day / 30-Day Historical Health Dashboard -->
    <section class="panel" style="box-shadow:var(--px-frame-gold);">
      <div class="panel-head">
        <h2 class="panel-title">${icon("layers")}歷史生活健康儀表板</h2>
        <div class="health-range-switch">
          <button type="button" class="btn-micro ${rangeDays === 7 ? "active" : ""}" data-action="set-health-range" data-range="7">7 日</button>
          <button type="button" class="btn-micro ${rangeDays === 30 ? "active" : ""}" data-action="set-health-range" data-range="30">30 日</button>
        </div>
      </div>

      <div class="chip-scroll" style="margin-bottom:10px;">
        ${Object.entries(metricDefs)
          .map(
            ([k, def]) => `
            <button type="button" class="filter-chip ${metricKey === k ? "active" : ""}" data-action="set-health-metric" data-metric="${k}">
              ${escapeHtml(def.label)}
            </button>`
          )
          .join("")}
      </div>

      <div class="health-chart-summary">${escapeHtml(activeMetric.avgText)}</div>

      <div class="health-chart-wrap ${rangeDays === 30 ? "is-30d" : ""}">
        ${
          goalLinePct > 0
            ? `<div class="health-goal-line" style="bottom:${goalLinePct}%;"><span>目標 ${activeMetric.fmt(activeMetric.goal)}</span></div>`
            : ""
        }
        <div class="health-bars-grid">${barsHtml}</div>
      </div>
    </section>
  `;
}

/**
 * Renders the Volume Submenu inside `#drinkModal` for the chosen drink category.
 */
export function renderDrinkSubmenuModal({ titleEl, subtitleEl, presetsEl, customInputEl, drinkType }) {
  const def = DRINK_TYPES[drinkType] || DRINK_TYPES.water;
  if (titleEl) {
    titleEl.innerHTML = `${icon(DRINK_ICONS[def.id])}<span>${escapeHtml(def.label)} · 揀選分量</span>`;
  }
  if (subtitleEl) {
    subtitleEl.textContent = `${def.sublabel} — 撳一個常見分量即刻入數，或者喺下方自訂 ml：`;
  }
  if (customInputEl) {
    customInputEl.value = String(def.defaultCustomMl);
  }
  if (presetsEl) {
    presetsEl.innerHTML = def.presets
      .map((p) => {
        let impact = "";
        if (def.id === "alcohol") {
          impact = `${p.netMl}ml 淨補水 · ${p.units} 單位`;
        } else if (def.id === "coffee") {
          impact = `+${Math.round(p.ml * def.multiplier)}ml 淨補水 · ${p.units} 杯啡`;
        } else if (def.id === "sugary") {
          impact = `+${Math.round(p.ml * def.multiplier)}ml 淨補水 · 含糖`;
        } else {
          impact = `+${p.ml}ml 淨補水`;
        }
        return `
          <button
            type="button"
            class="drink-preset-btn"
            style="--drink-accent:${def.color};"
            data-action="log-drink-preset"
            data-drink-type="${def.id}"
            data-ml="${p.ml}"
            data-desc="${escapeHtml(p.desc)}"
          >
            <span class="drink-preset-ml">${escapeHtml(p.label)}</span>
            <span class="drink-preset-desc">${escapeHtml(p.desc)}</span>
            <span class="drink-preset-impact">${escapeHtml(impact)}</span>
          </button>`;
      })
      .join("");
  }
}
