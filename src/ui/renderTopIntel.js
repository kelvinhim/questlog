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
    holidaySub = `距「${nh.name}」${nh.shortDate}(${nh.weekday}) 尚餘 ${nh.daysUntil}日${nh.isLongWeekend ? ` · ${nh.breakSpan}日連假` : ""}`;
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
      <button type="button" class="intel-refresh-btn" data-action="refresh-intel" aria-label="更新天氣與曼聯賽程" title="更新天氣與賽程">
        ${icon("refresh", weatherLoading || mufcLoading ? "spin" : "")}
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
          ${holidaySub ? `<div class="intel-holiday-sub">${escapeHtml(holidaySub)}</div>` : ""}
        </div>
        <div class="intel-weather-col">${weatherHtml}</div>
      </div>
      ${weatherSubline}
      ${mufcHtml}
    </div>
  `;
}
