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
function summary(first: number, last: number) {
  const delta = tenth(last - first);
  return Math.abs(delta) < 0.5
    ? "held fairly steady"
    : (delta > 0 ? "risen " : "fallen ") + Math.abs(delta).toFixed(1) + " hPa";
}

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
    low = Math.min(...gust),
    high = gust.indexOf(peak);
  const wet = rain.indexOf(Math.max(...rain)),
    risk = Math.max(...chance);
  const total = tenth(rain.reduce((a, b) => a + b, 0));
  const dry =
    total === 0 &&
    risk === 0 &&
    !data.current?.rain &&
    !rows.some((h) => h.code !== null && h.code >= 51);
  const windy = peak >= 35 || peak - low >= 12;
  let strip: Strip | null = null;
  let title = "Little change in pressure";
  const weather: string[] = [];
  const pressure: string[] = [];
  const direction = now.change > 0 ? "rising" : "falling";
  const p = future.map((h) => h.pressure);
  const extreme = now.change > 0 ? Math.max(...p) : Math.min(...p);
  const turn = p.lastIndexOf(extreme);
  if (Math.abs(now.change) >= 0.5 && turn > 0 && turn < 12 && Math.abs(p[12] - extreme) >= 0.6) {
    pressure.push(
      "Pressure should start " +
        (now.change > 0 ? "falling" : "rising") +
        " again around " +
        when(turn) +
        ".",
    );
  } else if (Math.abs(p[6] - p[0]) >= 0.8) {
    pressure.push(
      "Pressure should " +
        (p[6] > p[0] ? "rise" : "fall") +
        " to " +
        p[6].toFixed(1) +
        " hPa by " +
        when(6) +
        ".",
    );
  } else {
    pressure.push("Pressure should be near " + p[6].toFixed(1) + " hPa at " + when(6) + ".");
  }
  if (now.change <= -0.5 && dry && windy)
    pressure.push("Pressure is falling, but the next 12 hours look dry.");
  if (now.change >= 0.5 && total >= 0.2)
    pressure.push("Rain is still forecast despite the rise in pressure.");
  if (earlier.pressure !== null)
    pressure.push("Pressure has " + summary(earlier.pressure, p[0]) + " in six hours.");
  if (yesterday.change !== null && Math.abs(now.change - yesterday.change) >= 1.5) {
    const previous =
      yesterday.change === 0
        ? "held steady"
        : (yesterday.change > 0 ? "rose " : "fell ") + Math.abs(yesterday.change).toFixed(1) + " hPa";
    pressure.push("Over the same three hours yesterday, pressure " + previous + ".");
  }
  if (Math.abs(now.change) >= 0.5) title = "Pressure is " + direction;
  const easing = peak - gust[5] >= 10 && high < 4;
  const increasing = peak - gust[0] >= 10 && high > 0;
  const moderate = gust.findIndex(
    (g, i) => i > high && g <= peak - 10 && gust.slice(i).every((v) => v <= peak - 10),
  );
  const windLine =
    easing && moderate > 0
      ? "Gusts should ease from " +
        peak +
        " to " +
        gust[moderate] +
        " km/h by " +
        when(moderate * 2) +
        "."
      : "Peak gusts of " +
        peak +
        " km/h are forecast between " +
        when(high * 2) +
        " and " +
        when(high * 2 + 2) +
        ".";
  const rainEvent = total >= 0.2 || (total > 0 && risk > 0);
  if (rainEvent) {
    strip = { name: "Rainfall", unit: "mm", values: rain };
    const start = rows.findIndex((v) => v.rain > 0);
    const last = rows.findLastIndex((v) => v.rain > 0);
    title =
      start > 0
        ? "Rain possible from " + when(start)
        : last < 11
          ? "Rain may ease by " + when(last + 1)
          : "Rain in the next 12 hours";
    weather.push("Around " + total.toFixed(1) + " mm is forecast by " + when(12) + ".");
    weather.push(
      "The wettest spell looks likely between " + when(2 * wet) + " and " + when(2 * wet + 2) + ".",
    );
  } else if (risk >= 30) {
    strip = { name: "Rain chance", unit: "%", values: chance };
    title = "Rain possible";
    const i = chance.indexOf(risk) * 2;
    weather.push(
      "The chance of rain peaks at " + risk + "% between " + when(i) + " and " + when(i + 2) + ".",
    );
  } else if (windy) {
    strip = { name: "Peak gusts", unit: "km/h", values: gust };
    title =
      (dry ? "Dry, with " : "") +
      (easing ? "lighter winds ahead" : increasing ? "winds picking up" : "gusty conditions");
    title = title[0].toUpperCase() + title.slice(1);
    weather.push(windLine);
  } else {
    if (dry) weather.push("No rain is expected in the next 12 hours.");
    else if (risk > 0) weather.push("The chance of rain stays at or below " + risk + "% for 12 hours.");
    else weather.push(windLine);
  }
  if (windy && strip?.unit !== "km/h") {
    if (peak >= 45) weather.unshift(windLine);
    else weather.push(windLine);
  }
  const facts = {
    end,
    change3: now.change,
    change6: earlier.pressure !== null ? tenth(p[0] - earlier.pressure) : null,
    yesterday: yesterday.change,
    pressure: p,
    gust,
    rain,
    chance,
    wind: rows.map((h) => h.wind),
    cloud: rows.map((h) => h.cloud),
    temperature: rows.map((h) => h.temperature),
    title,
    choices: { pressure, weather },
  };
  return { title, strip, facts, key: JSON.stringify(facts), fallback: pressure[0] + " " + weather[0] };
}
export type Outlook = NonNullable<ReturnType<typeof outlook>>;
