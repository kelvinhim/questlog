/**
 * Live Manchester United (MUFC, ESPN Team ID 360) Fixtures & Matchday Service.
 * Uses CORS-enabled ESPN public soccer schedule endpoints across Premier League,
 * FA Cup, Carabao Cup, and UEFA Champions League / Europa League.
 * All kick-off times are formatted in Hong Kong Time (Asia/Hong_Kong).
 */

import { diffDaysYYYYMMDD, getHKDateStr, HK_TZ } from "../utils/date.js";
import { apiRequest, recordDiag, setServiceHealth } from "./diagnostics.js";

const MUFC_ID = "360";
const CACHE_KEY = "ql_mufc_v1";
const CACHE_TTL_MS = 15 * 60 * 1000;

const COMPETITIONS = [
  { code: "eng.1", label: "英超" },
  { code: "uefa.champions", label: "歐聯" },
  { code: "eng.fa", label: "足總盃" },
  { code: "eng.league_cup", label: "聯賽盃" },
  { code: "uefa.europa", label: "歐霸" },
];

const TEAM_ZH_MAP = {
  "Arsenal": "阿仙奴",
  "Aston Villa": "維拉",
  "AFC Bournemouth": "般尼茅夫",
  "Bournemouth": "般尼茅夫",
  "Brentford": "賓福特",
  "Brighton & Hove Albion": "白禮頓",
  "Brighton": "白禮頓",
  "Burnley": "般尼",
  "Chelsea": "車路士",
  "Crystal Palace": "水晶宮",
  "Everton": "愛華頓",
  "Fulham": "富咸",
  "Ipswich Town": "葉士域治",
  "Leeds United": "列斯聯",
  "Leicester City": "李斯特城",
  "Liverpool": "利物浦",
  "Manchester City": "曼城",
  "Man City": "曼城",
  "Newcastle United": "紐卡素",
  "Newcastle": "紐卡素",
  "Nottingham Forest": "諾定咸森林",
  "Nottm Forest": "森林",
  "Southampton": "修咸頓",
  "Sunderland": "新特蘭",
  "Tottenham Hotspur": "熱刺",
  "Tottenham": "熱刺",
  "West Ham United": "韋斯咸",
  "West Ham": "韋斯咸",
  "Wolverhampton Wanderers": "狼隊",
  "Wolves": "狼隊",
  "Bayern Munich": "拜仁慕尼黑",
  "Villarreal": "維拉利爾",
  "RB Leipzig": "RB萊比錫",
  "Real Madrid": "皇馬",
  "Barcelona": "巴塞隆拿",
  "Paris Saint-Germain": "PSG",
  "Inter Milan": "國米",
  "AC Milan": "AC米蘭",
  "Juventus": "祖雲達斯",
  "Borussia Dortmund": "多蒙特",
  "Atletico Madrid": "馬體會",
};

function localizeTeam(name) {
  if (!name) return "對手";
  return TEAM_ZH_MAP[name] || name;
}

function formatHKMatchTime(isoDate) {
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return { dateStr: "", display: "待定", timeOnly: "" };
  const dateStr = getHKDateStr(dt);
  const parts = new Intl.DateTimeFormat("zh-HK", {
    timeZone: HK_TZ,
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(dt);
  const m = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return {
    dateStr,
    timeOnly: `${m.hour}:${m.minute}`,
    display: `${m.month}/${m.day} (${m.weekday}) ${m.hour}:${m.minute} HKT`,
  };
}

function parseEvent(ev, compLabel) {
  const comp = ev.competitions?.[0];
  const competitors = comp?.competitors || [];
  const mufc = competitors.find((c) => String(c.team?.id) === MUFC_ID);
  const opp = competitors.find((c) => String(c.team?.id) !== MUFC_ID);
  if (!mufc || !opp) return null;

  const statusType = comp?.status?.type || {};
  const state = statusType.state || "pre"; // pre | in | post
  const isHome = mufc.homeAway === "home";
  const oppRaw = opp.team?.shortDisplayName || opp.team?.displayName || opp.team?.abbreviation;
  const oppName = localizeTeam(oppRaw);
  const hk = formatHKMatchTime(ev.date);

  const mufcScore = mufc.score?.displayValue ?? (typeof mufc.score === "object" ? mufc.score?.value : mufc.score);
  const oppScore = opp.score?.displayValue ?? (typeof opp.score === "object" ? opp.score?.value : opp.score);

  let outcome = null;
  if (state === "post" && mufcScore != null && oppScore != null) {
    const ms = Number(mufcScore);
    const os = Number(oppScore);
    if (!Number.isNaN(ms) && !Number.isNaN(os)) {
      outcome = ms > os ? "W" : ms < os ? "L" : "D";
    }
  }

  return {
    id: String(ev.id),
    timestamp: new Date(ev.date).getTime(),
    isoDate: ev.date,
    hkDateStr: hk.dateStr,
    hkDisplay: hk.display,
    hkTimeOnly: hk.timeOnly,
    competition: compLabel,
    isHome,
    venueTag: isHome ? "主" : "客",
    opponent: oppName,
    opponentEn: oppRaw,
    state,
    statusDetail: statusType.shortDetail || "",
    mufcScore: mufcScore != null ? String(mufcScore) : null,
    oppScore: oppScore != null ? String(oppScore) : null,
    outcome,
  };
}

function readCache() {
  try {
    const raw = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "null");
    if (raw && Date.now() - raw.fetchedAt < CACHE_TTL_MS) return raw.data;
  } catch {
    // ignore
  }
  return null;
}

function writeCache(data) {
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify({ fetchedAt: Date.now(), data }));
  } catch {
    // ignore
  }
}

export async function fetchManUtdIntel({ force = false } = {}) {
  if (!force) {
    const cached = readCache();
    if (cached) return cached;
  }

  const t0 = performance.now();
  const requests = [
    // Upcoming fixtures across competitions
    ...COMPETITIONS.map((c) =>
      apiRequest({
        service: "MUFC ESPN",
        operation: `${c.code} upcoming`,
        url: `https://site.api.espn.com/apis/site/v2/sports/soccer/${c.code}/teams/${MUFC_ID}/schedule?fixture=true`,
        timeoutMs: 10000,
      })
        .then((r) => ({ comp: c.label, events: r.data?.events || [] }))
        .catch(() => ({ comp: c.label, events: [] }))
    ),
    // Recent Premier League & Champions League results
    ...["eng.1", "uefa.champions"].map((code) => {
      const label = COMPETITIONS.find((x) => x.code === code)?.label || "英超";
      return apiRequest({
        service: "MUFC ESPN",
        operation: `${code} recent`,
        url: `https://site.api.espn.com/apis/site/v2/sports/soccer/${code}/teams/${MUFC_ID}/schedule`,
        timeoutMs: 10000,
      })
        .then((r) => ({ comp: label, events: r.data?.events || [] }))
        .catch(() => ({ comp: label, events: [] }));
    }),
  ];

  const settled = await Promise.all(requests);
  const byId = new Map();
  for (const pack of settled) {
    for (const ev of pack.events) {
      const parsed = parseEvent(ev, pack.comp);
      if (parsed && !byId.has(parsed.id)) {
        byId.set(parsed.id, parsed);
      }
    }
  }

  const allMatches = Array.from(byId.values()).sort((a, b) => a.timestamp - b.timestamp);
  const now = Date.now();
  const todayHK = getHKDateStr();

  const liveMatch = allMatches.find((m) => m.state === "in") || null;
  const upcoming = allMatches.filter((m) => m.state === "pre" && m.timestamp >= now - 3 * 3600000);
  const completed = allMatches.filter((m) => m.state === "post");

  const nextMatch = upcoming[0] || null;
  const lastMatch = completed[completed.length - 1] || null;

  let isSoon = false;
  let relativeTag = "";
  if (liveMatch) {
    isSoon = true;
    relativeTag = `LIVE ${liveMatch.statusDetail || ""}`.trim();
  } else if (nextMatch) {
    const hoursAway = (nextMatch.timestamp - now) / 3600000;
    const dayDiff = diffDaysYYYYMMDD(nextMatch.hkDateStr, todayHK);
    if (hoursAway <= 24) {
      isSoon = true;
      relativeTag = dayDiff === 0 ? "今日開波" : "今晚深夜";
    } else if (dayDiff === 1) {
      relativeTag = "聽日開波";
    } else if (dayDiff > 1) {
      relativeTag = `${dayDiff} 日後`;
    }
  }

  const intel = {
    liveMatch,
    nextMatch,
    upcoming: upcoming.slice(0, 4),
    lastMatch,
    isSoon,
    relativeTag,
    updatedAt: new Date().toISOString(),
  };

  const ms = Math.round(performance.now() - t0);
  if (allMatches.length > 0) {
    writeCache(intel);
    recordDiag({
      source: "MUFC · Fixtures",
      ok: true,
      statusCode: 200,
      ms,
      summary: nextMatch
        ? `下場 ${nextMatch.competition} vs ${nextMatch.opponent} (${nextMatch.hkDisplay})`
        : `已讀取 ${allMatches.length} 場曼聯賽事`,
    });
    setServiceHealth("mufc", "ok", nextMatch ? `vs ${nextMatch.opponent}` : "已同步");
  } else {
    setServiceHealth("mufc", "warn", "暫無賽程資料");
  }

  return intel;
}

export function buildManUtdPromptContext(mufc) {
  if (!mufc) return "";
  const lines = ["【曼聯 (Manchester United) 比賽情報】"];
  if (mufc.liveMatch) {
    const m = mufc.liveMatch;
    lines.push(`- 正在直播：曼聯 ${m.mufcScore}-${m.oppScore} ${m.opponent} (${m.competition} ${m.statusDetail})`);
  } else if (mufc.nextMatch) {
    const m = mufc.nextMatch;
    lines.push(
      `- 下一場：${m.hkDisplay}（${m.relativeTag || ""}）· ${m.competition} 曼聯 (${m.venueTag}) vs ${m.opponent}`
    );
  }
  if (mufc.upcoming?.length > 1) {
    const m2 = mufc.upcoming[1];
    lines.push(`- 再下一場：${m2.hkDisplay} · ${m2.competition} vs ${m2.opponent} (${m2.venueTag})`);
  }
  if (mufc.lastMatch) {
    const lm = mufc.lastMatch;
    lines.push(`- 上場戰果：曼聯 ${lm.mufcScore}-${lm.oppScore} ${lm.opponent} (${lm.outcome || ""})`);
  }
  return lines.join("\n");
}
