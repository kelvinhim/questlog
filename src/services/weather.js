/**
 * Live Hong Kong Weather Service.
 * Primary: Official Hong Kong Observatory (HKO) Open Data API (CORS-enabled `rhrread` + `flw`).
 * Fallback: Open-Meteo Hong Kong (22.3193, 114.1694) if HKO is temporarily unavailable.
 */

import { apiRequest, recordDiag, setServiceHealth } from "./diagnostics.js";

const CACHE_KEY = "ql_hk_weather_v1";
const CACHE_TTL_MS = 20 * 60 * 1000;

const HKO_RHRREAD_URL =
  "https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=rhrread&lang=tc";
const HKO_FLW_URL =
  "https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=flw&lang=tc";
const OPEN_METEO_URL =
  "https://api.open-meteo.com/v1/forecast?latitude=22.3193&longitude=114.1694&current=temperature_2m,relative_humidity_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FHong_Kong&forecast_days=1";

function mapHkoIconCode(code) {
  const n = Number(code) || 52;
  if ([50, 51, 70, 71, 72, 73, 74, 75, 90].includes(n)) {
    return { icon: "sun", label: "天晴" };
  }
  if ([52, 76].includes(n)) {
    return { icon: "cloudSun", label: "短暫陽光" };
  }
  if ([60, 61, 77, 80, 81, 82, 83, 84, 85, 91, 92, 93].includes(n)) {
    return { icon: "cloud", label: n >= 92 ? "天氣寒冷" : "多雲" };
  }
  if ([53, 54, 62, 63, 64].includes(n)) {
    return { icon: "rain", label: "有驟雨" };
  }
  if (n === 65) {
    return { icon: "storm", label: "雷暴" };
  }
  return { icon: "cloudSun", label: "多雲" };
}

function mapWmoCode(code) {
  const n = Number(code) || 0;
  if (n <= 1) return { icon: "sun", label: "天晴" };
  if (n === 2) return { icon: "cloudSun", label: "部分有陽光" };
  if (n === 3 || n === 45 || n === 48) return { icon: "cloud", label: "多雲" };
  if (n >= 95) return { icon: "storm", label: "雷暴" };
  return { icon: "rain", label: "有雨" };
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

export async function fetchHKWeather({ force = false } = {}) {
  if (!force) {
    const cached = readCache();
    if (cached) return cached;
  }

  // Primary: Hong Kong Observatory Open Data API
  try {
    const [curRes, flwRes] = await Promise.all([
      apiRequest({
        service: "HKO Weather",
        operation: "Current",
        url: HKO_RHRREAD_URL,
        timeoutMs: 9000,
      }),
      apiRequest({
        service: "HKO Weather",
        operation: "Forecast",
        url: HKO_FLW_URL,
        timeoutMs: 9000,
      }).catch(() => null),
    ]);

    const cur = curRes.data || {};
    const flw = flwRes?.data || {};
    const tempEntry =
      cur.temperature?.data?.find((d) => d.place === "香港天文台") ||
      cur.temperature?.data?.[0];
    const humidityEntry = cur.humidity?.data?.[0];
    const iconCode = Array.isArray(cur.icon) ? cur.icon[0] : cur.icon;
    const mapped = mapHkoIconCode(iconCode);
    const warnings = Array.isArray(cur.warningMessage)
      ? cur.warningMessage.filter(Boolean)
      : cur.warningMessage
        ? [String(cur.warningMessage)]
        : [];
    const forecastRaw = String(flw.forecastDesc || "").trim();
    const shortForecast = forecastRaw
      ? forecastRaw.split("。").slice(0, 2).join("。")
      : mapped.label;

    const weather = {
      source: "香港天文台",
      temp: tempEntry?.value ?? null,
      humidity: humidityEntry?.value ?? null,
      icon: mapped.icon,
      condition: mapped.label,
      forecast: shortForecast,
      warning: warnings[0] || null,
      rainRisk: /雨|雷|驟/.test(`${mapped.label} ${shortForecast}`),
      updatedAt: new Date().toISOString(),
    };

    writeCache(weather);
    recordDiag({
      source: "HKO Weather",
      ok: true,
      statusCode: 200,
      ms: curRes.ms,
      summary: `香港 ${weather.temp}°C · 濕度 ${weather.humidity}% · ${weather.condition}`,
    });
    setServiceHealth("weather", "ok", `${weather.temp}°C · ${weather.condition}`);
    return weather;
  } catch {
    // Fallback: Open-Meteo Hong Kong
    try {
      const omRes = await apiRequest({
        service: "Open-Meteo HK",
        operation: "Fallback",
        url: OPEN_METEO_URL,
        timeoutMs: 9000,
      });
      const cur = omRes.data?.current || {};
      const daily = omRes.data?.daily || {};
      const mapped = mapWmoCode(cur.weather_code);
      const rainProb = daily.precipitation_probability_max?.[0] ?? 0;

      const weather = {
        source: "Open-Meteo",
        temp: cur.temperature_2m != null ? Math.round(cur.temperature_2m) : null,
        humidity: cur.relative_humidity_2m != null ? Math.round(cur.relative_humidity_2m) : null,
        icon: mapped.icon,
        condition: mapped.label,
        forecast:
          daily.temperature_2m_min?.[0] != null
            ? `${Math.round(daily.temperature_2m_min[0])}–${Math.round(daily.temperature_2m_max[0])}°C · 降雨機率 ${rainProb}%`
            : mapped.label,
        warning: null,
        rainRisk: rainProb >= 50 || mapped.icon === "rain" || mapped.icon === "storm",
        updatedAt: new Date().toISOString(),
      };

      writeCache(weather);
      setServiceHealth("weather", "ok", `${weather.temp}°C (備援)`);
      return weather;
    } catch (err) {
      setServiceHealth("weather", "err", err.message);
      throw err;
    }
  }
}

export function buildWeatherPromptContext(weather) {
  if (!weather) return "";
  const parts = [
    `【今日香港天氣（${weather.source}）】`,
    `- 現時氣溫 ${weather.temp ?? "?"}°C，相對濕度 ${weather.humidity ?? "?"}%，天氣：${weather.condition}`,
    weather.forecast ? `- 預報：${weather.forecast}` : "",
    weather.warning ? `- 天氣警告：${weather.warning}` : "",
  ].filter(Boolean);
  return parts.join("\n");
}
