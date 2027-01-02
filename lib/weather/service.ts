import { localDate, minute, zone } from "../time";
import { normalize } from "./normalize";
import type { Weather } from "./types";

const common =
  "temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,relative_humidity_2m,cloud_cover,pressure_msl,is_day";
const daily =
  "temperature_2m_min,temperature_2m_max,weather_code,sunrise,sunset,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max,uv_index_max";
let saved: Weather | undefined;
let pending: Promise<Weather> | undefined;

async function load() {
  const key = process.env.OPEN_METEO_API_KEY;
  const url = new URL("https://" + (key ? "customer-api" : "api") + ".open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: "-34.03629",
    longitude: "23.05145",
    timezone: zone,
    past_days: "4", // 72 h plus three earlier hours even at local midnight
    forecast_days: "11", // one extra midnight for the last 23:00 interval
    current: common,
    hourly: common + ",precipitation_probability,uv_index,visibility",
    daily,
    ...(key ? { apikey: key } : {}),
  }).toString();
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(5500) });
  if (!response.ok) {
    // Provider URLs can contain credentials. Only log the HTTP status.
    console.warn("Knysna weather provider", response.status);
    throw new Error("Weather provider unavailable");
  }
  const data = normalize(await response.json(), Date.now());
  saved = data;
  return data;
}

export function complete(data: Weather) {
  return Boolean(data.current && data.days.length >= 5 && data.hours.length >= 120);
}

export async function getKnysnaWeather() {
  const now = Date.now();
  if (
    saved &&
    localDate(now) === localDate(saved.meta.fetched) &&
    now - saved.meta.fetched < (complete(saved) ? 10 : 1) * minute
  )
    return saved;
  pending ??= load().finally(() => {
    pending = undefined;
  });
  return pending;
}

export function clearWeatherCache() {
  saved = undefined;
}
