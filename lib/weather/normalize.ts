import { dayMs, localDate, localMinute, minute, start, zone } from "../time";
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

// Do not turn a zero probability into a veto on measured/modelled rain,
// freezing precipitation, snow or thunderstorms.
function ordinaryRain(code: Value) {
  return code !== null && [51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code);
}

// Save only the pre-midnight data. Today's samples already live in hours.
function pressureHistory(row: Row, now: number) {
  const times = row.time;
  if (!Array.isArray(times)) return [];
  const end = start(localDate(now));
  const first = Math.floor(now / 3600000) * 3600000 - 75 * 3600000;
  return times.flatMap((stamp, i) => {
    const time = timestamp(stamp);
    if (!(time >= first && time < end)) return [];
    const { pressure, gust, rain } = conditions(row, i);
    const adjacent = timestamp(times[i + 1]) - time === 60 * minute;
    return [{ time, pressure, gust: adjacent ? gust : null, rain: adjacent ? rain : null }];
  });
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
    if (ordinaryRain(values.code) && chance === 0 && values.rain === 0) {
      values.code = valid(read(row, "weather_code", i), 0, 48);
    }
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

// Daily WMO codes describe the most severe event. Use the same local
// intervals as the chart, keeping significant weather even at night.
function dailyCode(hours: Hour[], fallback: Value, chance: Value, rain: Value) {
  // Probability concerns more than 0.1 mm. Keep a trace in the hourly
  // detail and total without labelling an otherwise dry day as rainy.
  const traceOnly = chance === 0 && rain !== null && rain <= 0.1;
  const wet = hours.flatMap(({ code }) =>
    code !== null && code >= 51 && !(traceOnly && ordinaryRain(code)) ? [code] : [],
  );
  const incomplete = hours.length !== 24 || hours.some((h) => h.code === null);
  if (incomplete && fallback !== null && !(traceOnly && ordinaryRain(fallback))) {
    if (fallback >= 51) wet.push(fallback);
    else if (!wet.length) return fallback;
  }
  if (wet.length) {
    // WMO numbers group event types, not intensities.
    const priority = [
      99, 96, 95, 67, 66, 57, 56, 86, 85, 77, 75, 73, 71, 82, 65, 81, 63, 80, 61, 55, 53, 51,
    ];
    return priority.find((code) => wet.includes(code)) ?? wet[0];
  }
  if (hours.length !== 24) return null;
  const sky = hours.filter((h) => h.code !== null && h.code < 51);
  const light = sky.filter((h) => h.daylight);
  const counts = new Map<number, number>();
  for (const h of light.length ? light : sky) {
    if (h.code !== null) counts.set(h.code, (counts.get(h.code) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? null;
}

function days(row: Row, now: number, forecast: Hour[]): Day[] {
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
    const midnight = start(date);
    const local = forecast.filter((h) => h.time >= midnight && h.time < midnight + dayMs);
    const chances = local.flatMap((h) => (h.chance === null ? [] : [h.chance]));
    const amounts = local.flatMap((h) => (h.rain === null ? [] : [h.rain]));
    const chance =
      chances.length === 24 ? Math.max(...chances) : valid(at("precipitation_probability_max"), 0, 100);
    const rain =
      amounts.length === 24
        ? Number(amounts.reduce((a, b) => a + b, 0).toFixed(2))
        : valid(at("precipitation_sum"), 0);
    result.push({
      date,
      min,
      max,
      code: dailyCode(local, valid(at("weather_code"), 0, 99), chance, rain),
      sunrise: event("sunrise"),
      sunset: event("sunset"),
      rain,
      chance,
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
  const outlook = days(data.daily ?? {}, now, forecast);
  if (current && ordinaryRain(current.code) && current.rain === 0) {
    const hour = forecast.find((h) => h.time <= time && time < h.time + 60 * minute);
    if (hour && hour.rain === 0 && hour.chance === 0 && hour.code !== null && hour.code < 51)
      current.code = hour.code;
  }
  if (!current && !outlook.length && !forecast.some((h) => h.time + 60 * minute > now))
    throw new Error("No current data");
  return {
    meta: { source: "Open-Meteo", timeZone: zone, fetched: now },
    current,
    history: pressureHistory(data.hourly ?? {}, now),
    hours: forecast,
    days: outlook,
  };
}
