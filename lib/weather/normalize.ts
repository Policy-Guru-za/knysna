import { localDate, localMinute, minute, start, zone } from "../time";
import type { Conditions, Day, Hour, Value, Weather } from "./types";

type Row = Record<string, unknown>;
function valid(n: unknown, min = -Infinity, max = Infinity): Value {
  return typeof n === "number" && Number.isFinite(n) && n >= min && n <= max ? n : null;
}
function timestamp(s: unknown) {
  return typeof s === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s)
    ? Date.parse(s + ":00+02:00")
    : NaN;
}

function read(series: Row, key: string, i: number) {
  return Array.isArray(series[key]) ? series[key][i] : undefined;
}

function conditions(row: Row, i?: number): Conditions {
  const at = (key: string, interval = false) =>
    i === undefined ? row[key] : read(row, key, i + Number(interval));
  const code = valid(at("weather_code"), 0, 99);
  const nextCode = valid(at("weather_code", true), 0, 99);
  const day = at("is_day");
  return {
    temperature: valid(at("temperature_2m")),
    feels: valid(at("apparent_temperature")),
    code: nextCode !== null && nextCode >= 51 ? nextCode : code !== null && code < 51 ? code : nextCode,
    wind: valid(at("wind_speed_10m"), 0),
    direction: valid(at("wind_direction_10m"), 0, 360),
    gust: valid(at("wind_gusts_10m", true), 0),
    rain: valid(at("precipitation", true), 0),
    humidity: valid(at("relative_humidity_2m"), 0, 100),
    pressure: valid(at("pressure_msl"), 0),
    cloud: valid(at("cloud_cover"), 0, 100),
    daylight: day === 1 ? true : day === 0 ? false : null,
  };
}

function hours(row: Row, now: number): Hour[] {
  if (!Array.isArray(row.time)) return [];
  const first = start(localDate(now));
  const result: Hour[] = [];
  // Interval totals, gust maxima and probabilities END at the given timestamp.
  // Convert to the hour starting at time. Never join across a missing hour.
  for (let i = 0; i < row.time.length - 1; i++) {
    const time = timestamp(row.time[i]);
    if (
      !(time >= first && time < first + 10 * 1440 * minute) ||
      timestamp(row.time[i + 1]) - time !== 60 * minute ||
      time <= (result.at(-1)?.time ?? 0)
    )
      continue;
    const values = conditions(row, i);
    const chance = valid(read(row, "precipitation_probability", i + 1), 0, 100);
    if ([values.temperature, values.wind, values.rain, chance].every((v) => v === null)) continue;
    result.push({
      ...values,
      time,
      chance,
      uv: valid(read(row, "uv_index", i), 0),
      visibility: valid(read(row, "visibility", i), 0),
    });
  }
  return result;
}

function days(row: Row, now: number): Day[] {
  if (!Array.isArray(row.time)) return [];
  const result: Day[] = [];
  const first = start(localDate(now));
  for (const [i, date] of row.time.entries()) {
    if (
      typeof date !== "string" ||
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      !(start(date) >= first && start(date) < first + 10 * 1440 * minute) ||
      date <= (result.at(-1)?.date ?? "")
    )
      continue;
    const at = (key: string) => read(row, key, i);
    function event(key: string) {
      const time = timestamp(at(key));
      return Number.isFinite(time) && localDate(time) === date ? localMinute(time) : null;
    }
    const min = valid(at("temperature_2m_min")),
      max = valid(at("temperature_2m_max"));
    if (min === null && max === null && event("sunrise") === null) continue;
    result.push({
      date,
      min,
      max,
      code: valid(at("weather_code"), 0, 99),
      sunrise: event("sunrise"),
      sunset: event("sunset"),
      rain: valid(at("precipitation_sum"), 0),
      chance: valid(at("precipitation_probability_max"), 0, 100),
      wind: valid(at("wind_speed_10m_max"), 0),
      gust: valid(at("wind_gusts_10m_max"), 0),
      uv: valid(at("uv_index_max"), 0),
    });
  }
  return result;
}

export function normalize(
  data: { utc_offset_seconds?: number; current?: Row; daily?: Row; hourly?: Row },
  now: number,
): Weather {
  if (data.utc_offset_seconds !== 7200) throw new Error("Unexpected time zone");
  const time = timestamp(data.current?.time);
  const current =
    data.current &&
    time <= now + 5 * minute &&
    time >= now - 60 * minute &&
    valid(data.current.temperature_2m) !== null
      ? { time, ...conditions(data.current) }
      : null;
  const forecast = hours(data.hourly ?? {}, now);
  const outlook = days(data.daily ?? {}, now);
  if (!current && !outlook.length && !forecast.some((h) => h.time + 60 * minute > now))
    throw new Error("No current data");
  return {
    meta: { source: "Open-Meteo", timeZone: zone, fetched: now },
    current,
    hours: forecast,
    days: outlook,
  };
}
