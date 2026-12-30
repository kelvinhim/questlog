/**
 * Renders the 8-Bit Top Tactical Intel Bar right below the header:
 * - Row 1: Today's HKT Date, Weekday, Workday/Weekend/HK Public Holiday status,
 *          Next Holiday countdown, and live Hong Kong Observatory Weather.
 * - Row 2: Live Manchester United (MUFC) Matchday Ticker (live score / next HKT kickoff / last result)
 *          with expandable 3-match upcoming fixtures drawer.
 */

import { escapeHtml } from "../utils/date.js";
import { icon } from "./icons.js";

export function renderTopIntel({
  container,
  calendar,
  weather,
  weatherLoading = false,
  mufc,
  mufcLoading = false,
  mufcExpanded = false,
  bridgeIntel = null,
  bridgeLoading = false,
  bridgeConfigured = false,
  calendarExpanded = false,
}) {
  if (!container || !calendar) return;

  const dayBadgeClass =
    calendar.dayType === "holiday"
      ? "intel-badge holiday"
      : calendar.dayType === "weekend"
        ? "intel-badge weekend"
        : "intel-badge workday";

  let holidaySub = "";
  if (calendar.tomorrowNote) {
    holidaySub = calendar.tomorrowNote;
  } else if (calendar.nextHoliday) {
    const nh = calendar.nextHoliday;
    holidaySub = `下個假期：${nh.shortDate} ${nh.name} (${nh.daysUntil}日後${nh.isLongWeekend ? `·${nh.breakSpan}日連假` : ""})`;
  }

  // Weather Block
  let weatherHtml = "";
  if (weatherLoading && !weather) {
    weatherHtml = `<span class="intel-weather-loading">${icon("refresh", "spin")}香港天氣</span>`;
  } else if (weather) {
    weatherHtml = `
      <div class="intel-weather-main" title="${escapeHtml(`${weather.source}：${weather.forecast || weather.condition}`)}">
        <span class="intel-weather-icon ${weather.icon}">${icon(weather.icon)}</span>
        <span class="intel-temp">${weather.temp ?? "--"}°C</span>
        <span class="intel-cond">${escapeHtml(weather.condition)}</span>
        ${weather.humidity != null ? `<span class="intel-hum">${weather.humidity}%</span>` : ""}
      </div>
      <button type="button" class="intel-refresh-btn" data-action="refresh-intel" aria-label="更新天氣、日曆與曼聯賽程" title="更新天氣、日曆與賽程">
        ${icon("refresh", weatherLoading || mufcLoading || bridgeLoading ? "spin" : "")}
      </button>
    `;
  } else {
    weatherHtml = `
      <button type="button" class="btn-micro" data-action="refresh-intel">
        ${icon("cloudSun")}載入天氣
      </button>
    `;
  }

  // Weather forecast/warning slim subline
  const weatherSubline = weather?.warning
    ? `<div class="intel-warning-line">${icon("alert")}<span>${escapeHtml(weather.warning)}</span></div>`
    : weather?.forecast
      ? `<div class="intel-forecast-line">${escapeHtml(weather.forecast)}</div>`
      : "";

  // Multi-Calendar Important Events Ticker (iCloud Personal/Friends/Family + Work Google Calendar)
  // Always shows the nearest 2 upcoming events (separate from MUFC below!)
  let calEventsHtml = "";
  const allCalEvents = bridgeIntel?.events || [];
  const upcomingNonPast = allCalEvents.filter((e) => !e.isPast);
  const previewEvents = (upcomingNonPast.length ? upcomingNonPast : allCalEvents).slice(0, 2);
  const todayCount = bridgeIntel?.todayEvents?.length || 0;
  const remainingToday = bridgeIntel?.todayRemaining?.length || 0;

  if (bridgeLoading && !bridgeIntel) {
    calEventsHtml = `
      <div class="cal-strip">
        <span class="cal-crest">${icon("calendar")}<span>行程</span></span>
        <span class="mufc-text">正在同步多組 iCloud 與工作日曆...</span>
      </div>`;
  } else if (previewEvents.length) {
    const firstEv = previewEvents[0];
    const isUrgent =
      firstEv.isLive || (firstEv.diffDays === 0 && !firstEv.allDay && firstEv.minsUntil >= 0 && firstEv.minsUntil <= 90);
    const countChip =
      remainingToday > 2
        ? `<span class="cal-count-chip">今日餘 ${remainingToday} 項</span>`
        : todayCount > 0 && remainingToday === 0
          ? `<span class="cal-count-chip">今日已完結</span>`
          : allCalEvents.length > 2
            ? `<span class="cal-count-chip">未來共 ${allCalEvents.length} 項</span>`
            : "";

    const previewLinesHtml = previewEvents
      .map((ev) => {
        const timeLabel = ev.diffDays === 0 ? ev.startTime : `${ev.relativeLabel} ${ev.startTime}`;
        const locPart = ev.location ? ` · @${ev.location}` : "";
        return `
          <div class="cal-preview-row ${ev.isLive ? "is-live" : ""}">
            <span class="cal-preview-time mono">${escapeHtml(timeLabel)}</span>
            <span class="cal-cat-pill ${ev.tag?.colorClass || "cal-personal"}">${escapeHtml(ev.tag?.label || ev.calendar)}</span>
            <span class="cal-preview-title">${escapeHtml(`${ev.title}${locPart}`)}</span>
          </div>`;
      })
      .join("");

    const drawerRows = allCalEvents
      .slice(0, 12)
      .map((item) => {
        const dayPrefix = item.diffDays === 0 ? "今日" : item.relativeLabel;
        return `
          <div class="cal-event-row ${item.isPast ? "is-past" : ""} ${item.isLive ? "is-live" : ""}">
            <span class="cal-row-time mono">${escapeHtml(`${dayPrefix} ${item.startTime}`)}</span>
            <span class="cal-cat-pill ${item.tag?.colorClass || "cal-personal"}">${escapeHtml(item.tag?.label || item.calendar)}</span>
            <span class="cal-row-title">${escapeHtml(item.title)}${item.location ? ` <small style="color:var(--text-tertiary);">@${escapeHtml(item.location)}</small>` : ""}</span>
          </div>`;
      })
      .join("");

    const drawerHtml = calendarExpanded
      ? `
        <div class="mufc-drawer">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
            <div class="mufc-drawer-title">未來 3 日完整整合行程（iCloud ＋ 工作日曆）</div>
            <button type="button" class="btn-micro" data-action="sync-bridge">${icon("refresh", bridgeLoading ? "spin" : "")}立即同步</button>
          </div>
          ${drawerRows || `<div style="font-size:11.5px; color:var(--text-tertiary);">未來 3 日暫無已登記行程。</div>`}
        </div>`
      : "";

    calEventsHtml = `
      <div class="cal-strip ${isUrgent ? "is-soon" : ""}">
        <button type="button" class="mufc-toggle" data-action="toggle-calendar-drawer" aria-expanded="${calendarExpanded ? "true" : "false"}">
          <div class="mufc-top-row">
            <span class="cal-crest">${icon("calendar")}<span>行程</span></span>
            <span class="mufc-tag ${firstEv.isLive ? "live" : isUrgent ? "soon" : ""}">${escapeHtml(firstEv.relativeLabel || "行程")}</span>
            ${countChip}
            <span class="chevron" style="margin-left:auto;">${icon("chevronDown")}</span>
          </div>
          <div class="cal-preview-list">${previewLinesHtml}</div>
        </button>
        ${drawerHtml}
      </div>`;
  } else if (bridgeConfigured) {
    calEventsHtml = `
      <div class="cal-strip">
        <div class="mufc-top-row">
          <span class="cal-crest">${icon("calendar")}<span>行程</span></span>
          <span class="mufc-text" style="margin-left:0; flex:1;">今日及未來 3 日暫無已同步重要行程</span>
          <button type="button" class="btn-micro" data-action="sync-bridge">${icon("refresh", bridgeLoading ? "spin" : "")}同步</button>
        </div>
      </div>`;
  } else {
    calEventsHtml = `
      <div class="cal-strip is-setup">
        <div class="mufc-top-row">
          <span class="cal-crest">${icon("calendar")}<span>行程</span></span>
          <span class="mufc-text" style="margin-left:0; flex:1;">整合多組 iCloud ＋ 工作日曆與星標郵件</span>
          <button type="button" class="btn-micro" style="color:var(--gold-bright);" data-action="goto-bridge-setup">設定橋接</button>
        </div>
      </div>`;
  }

  // Manchester United Matchday Ticker
  let mufcHtml = "";
  if (mufcLoading && !mufc) {
    mufcHtml = `
      <div class="mufc-strip">
        <span class="mufc-crest">${icon("ball")}<span>MUFC</span></span>
        <span class="mufc-text">正在同步曼聯賽程...</span>
      </div>`;
  } else if (mufc && (mufc.liveMatch || mufc.nextMatch || mufc.lastMatch)) {
    const live = mufc.liveMatch;
    const next = mufc.nextMatch;
    const last = mufc.lastMatch;

    let mainLine = "";
    let statusChip = "";
    if (live) {
      statusChip = `<span class="mufc-tag live">LIVE ${escapeHtml(live.statusDetail)}</span>`;
      mainLine = `曼聯 ${escapeHtml(live.mufcScore ?? "0")}-${escapeHtml(live.oppScore ?? "0")} ${escapeHtml(live.opponent)} · ${escapeHtml(live.competition)}`;
    } else if (next) {
      statusChip = `<span class="mufc-tag ${mufc.isSoon ? "soon" : ""}">${escapeHtml(mufc.relativeTag || next.competition)}</span>`;
      mainLine = `${escapeHtml(next.hkDisplay)} · vs ${escapeHtml(next.opponent)} (${next.venueTag}/${escapeHtml(next.competition)})`;
    } else if (last) {
      statusChip = `<span class="mufc-tag">賽季休戰</span>`;
      mainLine = `上仗：曼聯 ${escapeHtml(last.mufcScore)}-${escapeHtml(last.oppScore)} ${escapeHtml(last.opponent)}`;
    }

    const lastBadge = last
      ? `<span class="mufc-last outcome-${last.outcome || "D"}">上仗 ${last.mufcScore}-${last.oppScore} ${escapeHtml(last.opponent)} (${last.outcome || ""})</span>`
      : "";

    const drawerHtml =
      mufcExpanded && mufc.upcoming?.length
        ? `
          <div class="mufc-drawer">
            <div class="mufc-drawer-title">未來曼聯賽程（香港時間）</div>
            ${mufc.upcoming
              .slice(0, 4)
              .map(
                (f) => `
              <div class="mufc-fixture-row">
                <span class="mono" style="color:var(--text-secondary);">${escapeHtml(f.hkDisplay)}</span>
                <span style="font-weight:700;">vs ${escapeHtml(f.opponent)} (${f.venueTag})</span>
                <span class="mufc-comp-pill">${escapeHtml(f.competition)}</span>
              </div>`
              )
              .join("")}
          </div>`
        : "";

    mufcHtml = `
      <div class="mufc-strip ${mufc.isSoon ? "is-soon" : ""}">
        <button type="button" class="mufc-toggle" data-action="toggle-mufc-drawer" aria-expanded="${mufcExpanded ? "true" : "false"}">
          <div class="mufc-top-row">
            <span class="mufc-crest">${icon("ball")}<span>MUFC</span></span>
            ${statusChip}
            ${lastBadge}
            <span class="chevron" style="margin-left:auto;">${icon("chevronDown")}</span>
          </div>
          <div class="mufc-match-line">${mainLine}</div>
        </button>
        ${drawerHtml}
      </div>`;
  }

  container.innerHTML = `
    <div class="intel-box">
      <div class="intel-row">
        <div class="intel-date-col">
          <div class="intel-date-line">
            <span class="intel-date-num">${escapeHtml(calendar.displayDate)}</span>
            <span class="intel-weekday">${escapeHtml(calendar.weekdayFull)}</span>
            <span class="${dayBadgeClass}">${escapeHtml(calendar.dayTypeLabel)}</span>
          </div>
        </div>
        <div class="intel-weather-col">${weatherHtml}</div>
      </div>
      ${holidaySub ? `<div class="intel-holiday-sub">${escapeHtml(holidaySub)}</div>` : ""}
      ${weatherSubline}
      ${calEventsHtml}
      ${mufcHtml}
    </div>
  `;
}
