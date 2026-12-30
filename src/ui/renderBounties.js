/**
 * Renders the 8-Bit RPG Guild Bounty Board (公會委託板建議).
 * Shows in-app suggestions ONLY — never creates or modifies Todoist tasks until the user
 * clicks Confirm ("接取今日做" or "接取並寫入 Todoist").
 */

import { HK_ZONES, SAVED_PLACE_DEFS } from "../services/fieldExplorer.js";
import { escapeHtml } from "../utils/date.js";
import { icon } from "./icons.js";

/**
 * Always-visible 1-tap Location Context & Outdoor Scan bar right on the Quest Board
 * (so users never have to hunt inside a collapsed Bounty Board to scan their location!).
 */
export function renderQuestLocationBar({
  container,
  activeFieldZone = null,
  isScanningField = false,
  savedPlaces = {},
}) {
  if (!container) return;

  const configuredCount = SAVED_PLACE_DEFS.filter(
    (d) => typeof savedPlaces?.[d.key]?.lat === "number"
  ).length;

  let statusHtml = "";
  if (activeFieldZone?.isSavedPlace) {
    statusHtml = `<span class="qloc-status place">${icon(activeFieldZone.icon || "home")}<strong>${escapeHtml(activeFieldZone.name)}模式</strong> · 已略過室外探索，改出專屬委託</span>`;
  } else if (activeFieldZone) {
    statusHtml = `<span class="qloc-status field">${icon("pin")}<strong>室外探索：${escapeHtml(activeFieldZone.name)}</strong> · 已刷出區域奇遇</span>`;
  } else {
    statusHtml = `<span class="qloc-status idle">${icon("compass")}未掃描位置 · 已設定 ${configuredCount}/3 常用地點</span>`;
  }

  container.innerHTML = `
    <div class="quest-location-strip">
      <div class="qloc-info">${statusHtml}</div>
      <div class="qloc-actions">
        <button type="button" class="btn-micro field-scan-btn" data-action="scan-field-area" ${isScanningField ? "disabled" : ""}>
          ${icon(isScanningField ? "refresh" : "pin", isScanningField ? "spin" : "")}
          <span>${isScanningField ? "掃描中..." : "位置掃描"}</span>
        </button>
        <button type="button" class="btn-micro" data-action="goto-places-settings" title="設定屋企、爸媽屋企與公司位置">
          ${icon("sliders")}<span>地點</span>
        </button>
      </div>
    </div>
  `;
}

export function renderBountyBoard({
  container,
  bounties = [],
  todayCount = 0,
  isExpanded = true,
  isGeneratingAi = false,
  acceptingId = null,
  dailyMicroXp = 0,
  dailyMicroXpCap = 45,
  activeFieldZone = null,
  isScanningField = false,
}) {
  if (!container) return;

  const isLightDay = todayCount <= 3;
  const microCapped = dailyMicroXp >= dailyMicroXpCap;
  const headerSubtitle = activeFieldZone?.isSavedPlace
    ? `偵測到你喺【${activeFieldZone.name}】· 已自動過濾室外探索，只推薦適合當地做嘅微委託`
    : isLightDay
      ? `今日委託較鬆動（${todayCount} 項）· 3–15 分鐘零散微委託（+5–15 XP）`
      : `今日已有 ${todayCount} 項任務 · 順手揀張微委託或掃描位置刷專屬任務`;

  const zoneOptionsHtml = [
    `<option value="">手動切換場景／香港地區...</option>`,
    `<optgroup label="常用個人地點（唔出室外探索）">`,
    ...SAVED_PLACE_DEFS.map(
      (p) =>
        `<option value="place:${p.key}" ${activeFieldZone?.isSavedPlace && activeFieldZone.placeKey === p.key ? "selected" : ""}>${escapeHtml(p.name)}專屬模式</option>`
    ),
    `</optgroup>`,
    `<optgroup label="香港室外探索區域">`,
    ...HK_ZONES.map(
      (z) =>
        `<option value="${escapeHtml(z.id)}" ${!activeFieldZone?.isSavedPlace && activeFieldZone?.id === z.id ? "selected" : ""}>${escapeHtml(z.name)}（${escapeHtml(z.district)}）</option>`
    ),
    `</optgroup>`,
  ].join("");

  const activeZoneBannerHtml = activeFieldZone
    ? activeFieldZone.isSavedPlace
      ? `
      <div class="field-zone-banner place-mode">
        <span class="field-zone-pill">${icon(activeFieldZone.icon || "home")}<span>${escapeHtml(activeFieldZone.name)}專屬模式</span></span>
        <span class="field-zone-hint">${activeFieldZone.viaGps ? "GPS 自動識別（免室外探索）" : "手動切換場景"} · 已刷出適合當地嘅委託</span>
      </div>`
      : `
      <div class="field-zone-banner">
        <span class="field-zone-pill">${icon("pin")}<span>${escapeHtml(activeFieldZone.name)}${activeFieldZone.district ? ` · ${escapeHtml(activeFieldZone.district)}` : ""}</span></span>
        <span class="field-zone-hint">${activeFieldZone.viaGps ? "GPS 實地掃描" : "手動切換地區"} · 已刷出該區現場探索委託</span>
      </div>`
    : "";

  const cardsHtml = bounties.length
    ? bounties
        .map((b) => {
          const isBacklog = b.kind === "backlog";
          const isField = Boolean(b.isFieldQuest);
          const isPlace = Boolean(b.placeKey);
          const isBusy = acceptingId === b.id;
          const btnLabel = isBusy
            ? "同步中..."
            : isBacklog
              ? "接取今日做"
              : "接取並寫入 Todoist";
          const durText = b.durationMin ? `${b.durationMin}分鐘` : "輕量";
          const cardClass = isField ? "kind-field" : isPlace ? "kind-place" : isBacklog ? "kind-backlog" : "kind-fresh";
          const tagClass = isField ? "field" : isPlace ? "place" : isBacklog ? "backlog" : "fresh";
          const tagIcon = isField ? "pin" : isPlace ? "home" : isBacklog ? "layers" : "sparkles";

          return `
            <article class="bounty-card ${cardClass}">
              <div class="bounty-top">
                <div class="quest-top-line" style="margin-bottom:0;">
                  <span class="rank-badge rank-${b.rank}">RANK ${b.rank}</span>
                  <span class="stat-pill stat-${b.stat}">${b.stat}</span>
                  <span class="bounty-time-pill">${icon("clock")}${escapeHtml(durText)}</span>
                  <span class="bounty-origin-tag ${tagClass}">
                    ${icon(tagIcon)}${escapeHtml(b.badge)}
                  </span>
                </div>
                <div class="quest-rewards">
                  <span class="rew-xp">+${b.xp} XP</span>
                  <span class="rew-gold">+${b.gold}G</span>
                </div>
              </div>

              <div class="quest-title" style="margin-top:6px;">${escapeHtml(b.title)}</div>
              ${b.description ? `<div class="quest-desc">${escapeHtml(b.description)}</div>` : ""}

              <div class="bounty-actions">
                <button type="button" class="btn ${isField || isPlace || isBacklog ? "btn-primary" : "btn-gold"} btn-sm" data-action="accept-bounty" data-bounty-id="${escapeHtml(b.id)}" ${isBusy ? "disabled" : ""}>
                  ${icon(isBusy ? "refresh" : "plus", isBusy ? "spin" : "")}<span>${btnLabel}</span>
                </button>
                <button type="button" class="btn btn-secondary btn-sm" data-action="dismiss-bounty" data-bounty-id="${escapeHtml(b.id)}" ${isBusy ? "disabled" : ""}>
                  ${icon("x")}<span>換一張</span>
                </button>
              </div>
            </article>`;
        })
        .join("")
    : `
      <div class="empty-state">
        ${icon("compass")}
        <div>今日微委託已全部睇完！按「重抽」、「AI 靈感」或「位置掃描」刷新新委託。</div>
      </div>`;

  container.innerHTML = `
    <section class="panel bounty-panel ${isLightDay ? "highlight" : ""}" aria-label="公會委託板建議">
      <div class="panel-head" style="margin-bottom:${isExpanded ? "10px" : "0"}; border-bottom:${isExpanded ? "2px solid var(--bg-surface-3)" : "none"}; padding-bottom:${isExpanded ? "8px" : "0"};">
        <button type="button" class="bounty-head-toggle" data-action="toggle-bounty-panel" aria-expanded="${isExpanded ? "true" : "false"}">
          <span class="panel-title">${icon("compass")}公會委託板（未接單唔會寫入 Todoist）</span>
          <span class="chevron">${icon("chevronDown")}</span>
        </button>
      </div>

      ${
        isExpanded
          ? `
        <div class="bounty-subrow">
          <div class="bounty-meta-col">
            <span class="collections-hint">${escapeHtml(headerSubtitle)}</span>
            <span class="micro-cap-pill ${microCapped ? "capped" : ""}">
              ${icon("bolt")}<span>今日微委託 XP 上限：${dailyMicroXp} / ${dailyMicroXpCap}${microCapped ? "（已滿 · 主線/探索不受限）" : ""}</span>
            </span>
          </div>
          <div style="display:flex; gap:6px; flex-shrink:0;">
            <button type="button" class="btn-micro" data-action="reroll-bounties">
              ${icon("refresh")}<span>重抽</span>
            </button>
            <button type="button" class="btn-micro" style="color:var(--gold-bright);" data-action="ai-bounties" ${isGeneratingAi ? "disabled" : ""}>
              ${icon(isGeneratingAi ? "refresh" : "sparkles", isGeneratingAi ? "spin" : "")}<span>${isGeneratingAi ? "生成中" : "AI 靈感"}</span>
            </button>
          </div>
        </div>

        <div class="field-explorer-bar">
          <button type="button" class="btn-micro field-scan-btn" data-action="scan-field-area" ${isScanningField ? "disabled" : ""}>
            ${icon(isScanningField ? "refresh" : "pin", isScanningField ? "spin" : "")}
            <span>${isScanningField ? "掃描位置中..." : "掃描目前位置"}</span>
          </button>
          <select id="manualZoneSelect" class="field-zone-select" aria-label="手動切換場景或香港探索區域">
            ${zoneOptionsHtml}
          </select>
        </div>
        ${activeZoneBannerHtml}

        <div class="bounty-list">${cardsHtml}</div>`
          : ""
      }
    </section>
  `;
}
