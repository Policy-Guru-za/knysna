import { clock, localDate, localMinute, minute } from "../time";
import type { Weather, Hour, PressurePoint } from "./types";

export const HOUR = 60 * minute;
export const onHour = (ms: number) => Math.floor(ms / HOUR) * HOUR;
const tenth = (x: number) => Number(x.toFixed(1));
export const tendency = (n: number) =>
  n === 0 ? "Steady" : (n > 0 ? "Up " : "Down ") + Math.abs(n).toFixed(1) + " hPa";
export function stamp(time: number) {
  const date = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "Africa/Johannesburg",
  }).format(time);
  return date + " · " + clock(localMinute(time));
}

export function pressureSeries(data: Weather, end: number) {
  const lookup = new Map<number, PressurePoint>();
  for (const point of [...(Array.isArray(data.history) ? data.history : []), ...data.hours]) {
    if (point && Number.isFinite(point.time)) lookup.set(point.time, point);
  }
  const read = (t: number) => lookup.get(t)?.pressure ?? null;
  return Array.from({ length: 73 }, (_, i) => {
    const time = end + (i - 72) * HOUR;
    const point = lookup.get(time),
      pressure = read(time),
      before = read(time - 3 * HOUR);
    return {
      time,
      pressure,
      gust: point?.gust ?? null,
      rain: point?.rain ?? null,
      change: pressure === null || before === null ? null : tenth(pressure - before),
    };
  });
}
export type Series = ReturnType<typeof pressureSeries>;
type FullHour = Hour & Record<"pressure" | "rain" | "gust" | "chance", number>;
export type Strip = { name: string; unit: string; values: number[] };
export function outlook(data: Weather, end: number, series = pressureSeries(data, end)) {
  const future = data.hours.filter((h) => h.time >= end && h.time <= end + 12 * HOUR);
  if (
    future.length !== 13 ||
    !future.every(
      (h, i): h is FullHour =>
        h.time === end + i * HOUR &&
        h.pressure != null &&
        h.rain != null &&
        h.gust != null &&
        h.chance != null,
    )
  )
    return null;
  const now = series[72],
    earlier = series[66],
    yesterday = series[48];
  if (now.pressure === null || now.change === null) return null;
  const when = (i: number) =>
    clock(localMinute(end + i * HOUR)) +
    (localDate(end + i * HOUR) !== localDate(end) ? " tomorrow" : "");
  const rows = future.slice(0, 12);
  const pairs = Array.from({ length: 6 }, (_, i) => rows.slice(2 * i, 2 * i + 2));
  const gust = pairs.map(([a, b]) => Math.round(Math.max(a.gust, b.gust)));
  const rain = pairs.map(([a, b]) => tenth(a.rain + b.rain));
  const chance = pairs.map(([a, b]) => Math.round(Math.max(a.chance, b.chance)));
  const peak = Math.max(...gust),
    low = Math.min(...gust);
  const risk = Math.max(...chance);
  const total = tenth(rain.reduce((a, b) => a + b, 0));
  const dry =
    total === 0 &&
    risk === 0 &&
    !data.current?.rain &&
    !rows.some((h) => h.code !== null && h.code >= 51);
  const windy = peak >= 35 || peak - low >= 12;
  let strip: Strip | null = null;
  const p = future.map((h) => h.pressure);
  if (total >= 0.2 || (total > 0 && risk > 0)) {
    strip = { name: "Rainfall", unit: "mm", values: rain };
  } else if (risk >= 30) {
    strip = { name: "Rain chance", unit: "%", values: chance };
  } else if (windy) {
    strip = { name: "Peak gusts", unit: "km/h", values: gust };
  }

  // Timings and gusts refer to the hour starting at each label, just like Coming hours.
  const facts = {
    end,
    change3: now.change,
    change6: earlier.pressure !== null ? tenth(p[0] - earlier.pressure) : null,
    yesterday: yesterday.change,
    pastPressure: series.slice(-13, -1).map((h) => h.pressure),
    pressure: p,
    times: future.map((_, i) => when(i)),
    dry,
    hours: rows.map((h) => ({
      gust: Math.round(h.gust),
      rain: h.rain,
      chance: h.chance,
      wind: h.wind,
      direction: h.direction,
      cloud: h.cloud,
      temperature: h.temperature,
    })),
  };
  return { strip, facts, key: JSON.stringify(facts) };
}
export type Outlook = NonNullable<ReturnType<typeof outlook>>;

export const modelId = "gpt-6.3-astra";
export const reasoning = "medium";

export const titles = {
  improving: "Conditions likely to improve",
  deteriorating: "Conditions likely to deteriorate",
  steady: "Conditions likely to hold steady",
  unsettled: "Likely to stay unsettled",
  mixed: "Mixed outlook",
};
