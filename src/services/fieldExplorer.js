/**
 * Privacy-First Outdoor Field Explorer & Hong Kong 18-District World Codex.
 *
 * Uses on-device browser Geolocation (ONLY on user tap) matched locally against
 * 24 iconic Hong Kong zones across all 18 districts (zero external geocode rate limits,
 * zero GPS coordinates ever sent to third-party servers!).
 * Unlocks Hong Kong Exploration Codex badges (+25 XP first-visit discovery bonus)
 * and spawns weather-aware local Field Encounter micro-quests!
 */

import { getHKDateStr } from "../utils/date.js";

export const HK_ZONES = [
  {
    id: "central",
    name: "中環／上環",
    district: "中西區",
    lat: 22.2819,
    lng: 114.155,
    vibe: "海濱與老街",
    outdoorQuests: [
      { title: "行去中環海濱吹風 10 分鐘影一張維港相", stat: "CHA", xp: 16, durationMin: 10 },
      { title: "喺上環斜路小街搵一間未飲過嘅特色咖啡店", stat: "CHA", xp: 15, durationMin: 12 },
    ],
    indoorQuests: [
      { title: "入大館或 PMQ 隨機睇一個免費小展覽 10 分鐘", stat: "INT", xp: 18, durationMin: 10 },
    ],
  },
  {
    id: "kennedy_town",
    name: "堅尼地城／西營盤",
    district: "中西區",
    lat: 22.2835,
    lng: 114.128,
    vibe: "日落海旁小區",
    outdoorQuests: [
      { title: "堅尼地城海旁散步 12 分鐘望下海放空", stat: "CHA", xp: 16, durationMin: 12 },
    ],
    indoorQuests: [
      { title: "喺西營盤發掘一間有質感嘅獨立小店／麵包店", stat: "CHA", xp: 15, durationMin: 10 },
    ],
  },
  {
    id: "wanchai_cwb",
    name: "灣仔／銅鑼灣",
    district: "灣仔區",
    lat: 22.279,
    lng: 114.181,
    vibe: "書香與繁華交界",
    outdoorQuests: [
      { title: "行入維園或灣仔海濱長廊快走 15 分鐘", stat: "STR", xp: 18, durationMin: 15 },
    ],
    indoorQuests: [
      { title: "去誠品／樓上書店用 10 分鐘翻一本未睇過嘅書", stat: "INT", xp: 18, durationMin: 10 },
      { title: "搵一間灣仔／大坑隱世小店 Bookmark 留週末", stat: "CHA", xp: 14, durationMin: 8 },
    ],
  },
  {
    id: "quarry_bay",
    name: "北角／鰂魚涌／太古",
    district: "東區",
    lat: 22.287,
    lng: 114.212,
    vibe: "東區海濱與市井",
    outdoorQuests: [
      { title: "鰂魚涌海濱花園快步散步 12 分鐘", stat: "STR", xp: 16, durationMin: 12 },
    ],
    indoorQuests: [
      { title: "順路去太古／北角街市或超市補一樣健康食材", stat: "VIT", xp: 15, durationMin: 10 },
    ],
  },
  {
    id: "southern",
    name: "香港仔／赤柱／南區",
    district: "南區",
    lat: 22.247,
    lng: 114.178,
    vibe: "海岸線探索",
    outdoorQuests: [
      { title: "海邊深呼吸散步 15 分鐘，影一張南區海景", stat: "CHA", xp: 20, durationMin: 15 },
    ],
    indoorQuests: [
      { title: "搵間海旁茶記／咖啡室寫 3 行今日感受", stat: "INT", xp: 15, durationMin: 10 },
    ],
  },
  {
    id: "tst_westk",
    name: "尖沙咀／西九文化區",
    district: "油尖旺區",
    lat: 22.299,
    lng: 114.167,
    vibe: "維港文化長廊",
    outdoorQuests: [
      { title: "西九或星光大道海邊慢步 15 分鐘聽住歌放空", stat: "CHA", xp: 18, durationMin: 15 },
    ],
    indoorQuests: [
      { title: "入 M+／K11 隨機逛 10 分鐘搵一個設計靈感", stat: "INT", xp: 18, durationMin: 10 },
    ],
  },
  {
    id: "mongkok",
    name: "旺角／油麻地／太子",
    district: "油尖旺區",
    lat: 22.3193,
    lng: 114.1694,
    vibe: "地道霓虹街區",
    outdoorQuests: [
      { title: "行轉花墟／波鞋街 10 分鐘，搵一樣令你開心嘅小物", stat: "CHA", xp: 16, durationMin: 10 },
    ],
    indoorQuests: [
      { title: "入樓上書店／唱片舖／運動用品店快逛 10 分鐘", stat: "INT", xp: 16, durationMin: 10 },
    ],
  },
  {
    id: "ssp",
    name: "深水埗／長沙灣",
    district: "深水埗區",
    lat: 22.331,
    lng: 114.159,
    vibe: "咖啡與數碼淘寶",
    outdoorQuests: [
      { title: "大南街一帶慢行 12 分鐘，影一張最有質感嘅街拍", stat: "CHA", xp: 18, durationMin: 12 },
    ],
    indoorQuests: [
      { title: "去鴨寮街／黃金順手睇下有冇實用桌面／充電小物", stat: "VIT", xp: 15, durationMin: 10 },
    ],
  },
  {
    id: "kowloon_city",
    name: "紅磡／九龍城／啟德",
    district: "九龍城區",
    lat: 22.319,
    lng: 114.192,
    vibe: "海濱跑道與美食",
    outdoorQuests: [
      { title: "紅磡海濱或啟德體育園外圍快步 15 分鐘", stat: "STR", xp: 18, durationMin: 15 },
    ],
    indoorQuests: [
      { title: "喺九龍城／黃埔發掘一間未食過嘅地道小店", stat: "CHA", xp: 16, durationMin: 10 },
    ],
  },
  {
    id: "wong_tai_sin",
    name: "九龍塘／樂富／黃大仙",
    district: "黃大仙區",
    lat: 22.341,
    lng: 114.194,
    vibe: "獅子山下綠意",
    outdoorQuests: [
      { title: "行轉九龍仔公園或南蓮園池 15 分鐘呼吸清新空氣", stat: "CHA", xp: 18, durationMin: 15 },
    ],
    indoorQuests: [
      { title: "順路整理 5 分鐘個人待辦清單＋飲杯熱飲", stat: "VIT", xp: 12, durationMin: 5 },
    ],
  },
  {
    id: "kwun_tong",
    name: "觀塘／九龍灣",
    district: "觀塘區",
    lat: 22.313,
    lng: 114.222,
    vibe: "工廈秘店與海濱",
    outdoorQuests: [
      { title: "去觀塘海濱長廊散步 12 分鐘避開返工壓迫感", stat: "CHA", xp: 16, durationMin: 12 },
    ],
    indoorQuests: [
      { title: "發掘一間觀塘／九龍灣工廈咖啡店或高蛋白外賣店", stat: "VIT", xp: 15, durationMin: 10 },
    ],
  },
  {
    id: "tko",
    name: "將軍澳／調景嶺",
    district: "西貢區",
    lat: 22.307,
    lng: 114.26,
    vibe: "跨灣海濱單車徑",
    outdoorQuests: [
      { title: "將軍澳海濱長廊／跨灣大橋吹海風快走 15 分鐘", stat: "STR", xp: 18, durationMin: 15 },
    ],
    indoorQuests: [
      { title: "順路入超市買齊 2–3 日份量生果或高蛋白補給", stat: "VIT", xp: 15, durationMin: 10 },
    ],
  },
  {
    id: "saikung",
    name: "西貢市中心／郊野",
    district: "西貢區",
    lat: 22.382,
    lng: 114.273,
    vibe: "香港後花園",
    outdoorQuests: [
      { title: "西貢海旁慢步 15 分鐘，影低最療癒嘅自然風景", stat: "CHA", xp: 20, durationMin: 15 },
    ],
    indoorQuests: [
      { title: "搵間西貢小店嘆杯咖啡／買件新鮮麵包獎勵自己", stat: "CHA", xp: 16, durationMin: 10 },
    ],
  },
  {
    id: "shatin",
    name: "沙田／大圍／馬鞍山",
    district: "沙田區",
    lat: 22.382,
    lng: 114.191,
    vibe: "城門河與單車徑",
    outdoorQuests: [
      { title: "沿城門河畔快走或慢跑 15 分鐘轉換心情", stat: "STR", xp: 18, durationMin: 15 },
    ],
    indoorQuests: [
      { title: "喺大圍小街／新城市搵一間未試過嘅特色店", stat: "CHA", xp: 15, durationMin: 10 },
    ],
  },
  {
    id: "taipo",
    name: "大埔／科學園",
    district: "大埔區",
    lat: 22.444,
    lng: 114.173,
    vibe: "吐露港海濱",
    outdoorQuests: [
      { title: "大埔海濱或白石角長廊散步 15 分鐘望吐露港", stat: "STR", xp: 18, durationMin: 15 },
    ],
    indoorQuests: [
      { title: "去大埔墟搵一樣地道小食／順路買新鮮水果", stat: "VIT", xp: 15, durationMin: 10 },
    ],
  },
  {
    id: "north",
    name: "粉嶺／上水",
    district: "北區",
    lat: 22.497,
    lng: 114.138,
    vibe: "新界北悠閒節奏",
    outdoorQuests: [
      { title: "喺附近公園慢行 12 分鐘伸展＋放空個腦", stat: "CHA", xp: 16, durationMin: 12 },
    ],
    indoorQuests: [
      { title: "順路補貨生活必需品或買份健康晚餐食材", stat: "VIT", xp: 15, durationMin: 10 },
    ],
  },
  {
    id: "tsuen_wan",
    name: "荃灣／葵青",
    district: "荃灣／葵青區",
    lat: 22.371,
    lng: 114.114,
    vibe: "天橋之城與海濱",
    outdoorQuests: [
      { title: "行轉荃灣海濱公園吹海風快步 15 分鐘", stat: "STR", xp: 18, durationMin: 15 },
    ],
    indoorQuests: [
      { title: "逛下南豐紗廠（The Mills）10 分鐘吸取文創靈感", stat: "INT", xp: 18, durationMin: 10 },
    ],
  },
  {
    id: "tuenmun_yuenlong",
    name: "屯門／元朗／天水圍",
    district: "元朗／屯門區",
    lat: 22.425,
    lng: 114.012,
    vibe: "西北美食與夕陽",
    outdoorQuests: [
      { title: "黃金海岸／濕地方向散步 15 分鐘睇天空變化", stat: "CHA", xp: 18, durationMin: 15 },
    ],
    indoorQuests: [
      { title: "發掘一間元朗／屯門人氣小店 Bookmark 留週末", stat: "CHA", xp: 15, durationMin: 8 },
    ],
  },
  {
    id: "tung_chung",
    name: "東涌／大嶼山／機場",
    district: "離島區",
    lat: 22.289,
    lng: 113.941,
    vibe: "出發與遠行感",
    outdoorQuests: [
      { title: "東涌海濱散步 12 分鐘望住飛機升降放空", stat: "CHA", xp: 18, durationMin: 12 },
    ],
    indoorQuests: [
      { title: "用 5 分鐘記低一個今年最想去嘅旅行地點靈感", stat: "INT", xp: 12, durationMin: 5 },
    ],
  },
];

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Resolves coordinates locally to nearest Hong Kong zone (or overseas explorer zone) */
export function resolveZoneFromCoords(lat, lng) {
  let nearest = HK_ZONES[0];
  let bestDist = Infinity;
  for (const z of HK_ZONES) {
    const dist = haversineKm(lat, lng, z.lat, z.lng);
    if (dist < bestDist) {
      bestDist = dist;
      nearest = z;
    }
  }

  if (bestDist > 38) {
    return {
      id: `overseas-${Math.round(lat * 10)}_${Math.round(lng * 10)}`,
      name: "海外探索區域",
      district: "異地冒險",
      vibe: "旅途奇遇",
      distanceKm: Math.round(bestDist),
      isOverseas: true,
      outdoorQuests: [
        { title: "喺附近未行過嘅街角散步 15 分鐘影一張旅途相", stat: "CHA", xp: 20, durationMin: 15 },
      ],
      indoorQuests: [
        { title: "搵一間當地人氣咖啡店／小店坐低寫 3 句感想", stat: "INT", xp: 16, durationMin: 10 },
      ],
    };
  }

  return {
    ...nearest,
    distanceKm: Number(bestDist.toFixed(1)),
    isOverseas: false,
  };
}

/** Requests live GPS coordinates from iPhone/Mac browser (only when user taps Scan!) */
export function requestCurrentLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("此瀏覽器不支援 GPS 定位功能。"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy || 0),
        });
      },
      (err) => {
        if (err.code === 1) {
          reject(new Error("定位權限被拒：請喺 Safari 設定允許 QuestLog 存取位置，或改用「手動揀區」。"));
        } else if (err.code === 3) {
          reject(new Error("GPS 定位逾時（室內訊號弱），可走到室外再掃描或手動揀區。"));
        } else {
          reject(new Error(`無法取得定位：${err.message || "請稍後重試"}`));
        }
      },
      { enableHighAccuracy: false, timeout: 9000, maximumAge: 180000 }
    );
  });
}

/**
 * Generates 2 weather-aware Field Encounter quests for the detected Hong Kong zone
 * (ONLY used when the user is genuinely exploring outdoors, NOT at home/parents/office).
 */
export function buildFieldEncounterBounties(zone, { weather = null } = {}) {
  if (!zone) return [];
  const isRaining = Boolean(weather?.rainRisk);
  const primaryList = isRaining ? zone.indoorQuests : zone.outdoorQuests;
  const secondaryList = isRaining ? zone.outdoorQuests : zone.indoorQuests;

  const combined = [...(primaryList || []), ...(secondaryList || [])].slice(0, 2);
  const todayStr = getHKDateStr();

  return combined.map((q, idx) => ({
    id: `field-${zone.id}-${todayStr}-${idx}`,
    kind: "fresh",
    isMicro: false, // Field exploration counts as real outdoor exploration (not throttled by home micro-cap)
    isFieldQuest: true,
    title: q.title,
    description: `${zone.name}（${zone.district} · ${zone.vibe}）現場區域委託${isRaining ? " · 已按雨天優先室內" : ""}`,
    stat: q.stat,
    rank: "C",
    xp: q.xp,
    gold: Math.round(q.xp * 0.5),
    staminaCost: 1,
    durationMin: q.durationMin || 12,
    badge: `探索奇遇 · ${zone.name}`,
  }));
}

// ==========================================
// Personal Saved Places (Home / Parents / Office)
// Prevents triggering "Outdoor Exploration" when at daily routine locations,
// and spawns tailored location-appropriate quests instead!
// ==========================================
export const SAVED_PLACE_DEFS = [
  {
    key: "home",
    name: "屋企",
    enName: "Home",
    icon: "home",
    hint: "喺屋企時唔會出室外探索，改為推薦居家內務、護肩伸展、閱讀或備餐微委託。",
    quests: [
      {
        title: "做 10 分鐘肩關節活動度＋胸椎伸展",
        desc: "喺屋企輕鬆拉鬆肩頸，保護訓練狀態又易入睡。",
        stat: "STR",
        xp: 12,
        durationMin: 10,
      },
      {
        title: "10 分鐘執好書檯／摺好一轉衫",
        desc: "趁喺屋企順手清走視覺雜亂，維持內務 VIT 保鮮期。",
        stat: "VIT",
        xp: 12,
        durationMin: 10,
      },
      {
        title: "將聽朝出門口要帶嘅裝備預先放喺玄關",
        desc: "水樽、耳機、鎖匙、運動衫擺齊，聽朝 0 阻力出門。",
        stat: "VIT",
        xp: 8,
        durationMin: 5,
      },
      {
        title: "臨瞓前讀 10 分鐘書（只需 4–5 頁即止）",
        desc: "喺屋企靜落嚟讀幾頁，輕鬆補滿 INT。",
        stat: "INT",
        xp: 12,
        durationMin: 10,
      },
    ],
  },
  {
    key: "parents",
    name: "爸媽屋企",
    enName: "Parents",
    icon: "users",
    hint: "喺爸媽屋企時唔會出室外探索，改為推薦探狗散步、陪屋企人傾計同生活照料委託。",
    quests: [
      {
        title: "帶狗狗落街散步 15 分鐘＋影張靚相",
        desc: "陪狗狗放電兼放空個腦，順便為 Day One 留素材。",
        stat: "CHA",
        xp: 15,
        durationMin: 15,
      },
      {
        title: "放低手機同爸媽輕鬆傾 10 分鐘近況",
        desc: "專心傾計食飯，提升人情溫度與 CHA 保鮮期。",
        stat: "CHA",
        xp: 12,
        durationMin: 10,
      },
      {
        title: "順手幫爸媽屋企睇下有冇日用品／電腦手機要幫手搞",
        desc: "5 分鐘解決一件小麻煩，貼心又零負擔。",
        stat: "VIT",
        xp: 10,
        durationMin: 5,
      },
    ],
  },
  {
    key: "office",
    name: "公司",
    enName: "Office",
    icon: "terminal",
    hint: "喺公司時唔會出室外探索，改為推薦返工空檔 3–5 分鐘護頸補水、清信箱同放工順路規劃。",
    quests: [
      {
        title: "起身裝一大杯水＋轉 3 分鐘肩頸放鬆",
        desc: "避免長坐僵硬，3 分鐘即刻提神兼保護肩關節。",
        stat: "STR",
        xp: 6,
        durationMin: 3,
      },
      {
        title: "用 5 分鐘清走 10 封個人無用推廣 Email／未讀雜訊",
        desc: "趁返工空檔順手減輕數碼雜訊，放工唔使再睇。",
        stat: "INT",
        xp: 8,
        durationMin: 5,
      },
      {
        title: "用 3 分鐘決定今晚收工去 Gym、買餸定直接返屋企休整",
        desc: "收工前定好今晚 1 件事，放工唔使再靠意志力諗。",
        stat: "VIT",
        xp: 6,
        durationMin: 3,
      },
    ],
  },
];

export function createDefaultSavedPlaces() {
  return {
    home: { name: "屋企", lat: null, lng: null, radiusM: 250, zoneLabel: "" },
    parents: { name: "爸媽屋企", lat: null, lng: null, radiusM: 250, zoneLabel: "" },
    office: { name: "公司", lat: null, lng: null, radiusM: 250, zoneLabel: "" },
  };
}

export function normalizeSavedPlaces(raw) {
  const base = createDefaultSavedPlaces();
  if (!raw || typeof raw !== "object") return base;
  const out = {};
  for (const def of SAVED_PLACE_DEFS) {
    const incoming = raw[def.key] || {};
    const lat = typeof incoming.lat === "number" && Number.isFinite(incoming.lat) ? incoming.lat : null;
    const lng = typeof incoming.lng === "number" && Number.isFinite(incoming.lng) ? incoming.lng : null;
    out[def.key] = {
      name: def.name,
      lat,
      lng,
      radiusM: Math.max(100, Math.min(800, Number(incoming.radiusM) || 250)),
      zoneLabel: String(incoming.zoneLabel || ""),
    };
  }
  return out;
}

/**
 * Checks if live GPS coordinates fall inside any configured Personal Saved Place
 * (Home / Parents' Home / Office). Returns the closest matching place or null.
 */
export function matchSavedPlace(lat, lng, savedPlaces = {}) {
  let best = null;
  let bestMeters = Infinity;

  for (const def of SAVED_PLACE_DEFS) {
    const cfg = savedPlaces?.[def.key];
    if (!cfg || typeof cfg.lat !== "number" || typeof cfg.lng !== "number") continue;
    const distMeters = Math.round(haversineKm(lat, lng, cfg.lat, cfg.lng) * 1000);
    const radiusM = Math.max(100, Math.min(800, Number(cfg.radiusM) || 250));
    if (distMeters <= radiusM && distMeters < bestMeters) {
      bestMeters = distMeters;
      best = {
        key: def.key,
        name: def.name,
        enName: def.enName,
        icon: def.icon,
        distanceM: distMeters,
        zoneLabel: cfg.zoneLabel || "",
      };
    }
  }
  return best;
}

/**
 * Builds 2–3 tailored micro-quests for a Personal Saved Place (Home / Parents / Office)
 * instead of outdoor exploration quests.
 */
export function buildPlaceContextBounties(placeKey, { weather = null, seedOffset = 0 } = {}) {
  const def = SAVED_PLACE_DEFS.find((p) => p.key === placeKey);
  if (!def) return [];
  const todayStr = getHKDateStr();
  const list = def.quests || [];
  const isRaining = Boolean(weather?.rainRisk);

  // If raining at parents' home, prioritize indoor family quests before dog walk
  const ordered =
    placeKey === "parents" && isRaining
      ? [...list.slice(1), list[0]]
      : list;

  const picked = [];
  for (let i = 0; i < Math.min(2, ordered.length); i += 1) {
    const q = ordered[(i + seedOffset) % ordered.length];
    picked.push({
      id: `place-${placeKey}-${todayStr}-${i}`,
      kind: "fresh",
      isMicro: true, // Home/Parents/Office routine micro-quests respect the daily micro-XP cap
      isFieldQuest: false,
      placeKey,
      title: q.title,
      description: q.desc,
      stat: q.stat,
      rank: q.xp >= 11 ? "C" : "D",
      xp: q.xp,
      gold: Math.max(3, Math.round(q.xp * 0.5)),
      staminaCost: q.durationMin >= 15 ? 1 : 0,
      durationMin: q.durationMin,
      badge: `${def.name}專屬 · ${q.durationMin}分鐘`,
    });
  }
  return picked;
}

