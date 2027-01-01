import { minute, start } from "../time";
import type { Day, Hour } from "./types";

export const activities = {
  walk: { label: "Walk", place: "Thesen Island", gust: 38, earliest: 0, latest: 24 },
  heads: { label: "The Heads", place: "Eastern Head viewpoint", gust: 32, earliest: 0, latest: 24 },
  lunch: { label: "Lunch", place: "Knysna Waterfront", gust: 30, earliest: 11, latest: 16 },
};
export type Activity = keyof typeof activities;

export type Window = {
  from: number;
  until: number;
  gust: number;
  rain: number;
  chance: number;
  wind: number;
  high: number;
  low: number;
  fits: boolean;
  score: number;
};

export function plan(day: Day, hours: Hour[], now: number, activity: Activity, duration: number) {
  const pref = activities[activity];
  const slots: Window[] = [];
  if (day.sunrise === null || day.sunset === null || ![1, 2, 3].includes(duration)) return slots;
  const midnight = start(day.date);
  const readings = new Map(hours.map((h) => [h.time, h]));
  const first = Math.max(Math.ceil(day.sunrise / 60), pref.earliest);
  const end = Math.min(day.sunset / 60, pref.latest);
  for (let i = first; i + duration <= end; i++) {
    if (midnight + i * 60 * minute < now) continue;
    const span = Array.from({ length: duration }, (_, j) =>
      readings.get(midnight + (i + j) * 60 * minute),
    );
    if (
      !span.every(
        (h): h is Hour =>
          !!h && [h.gust, h.wind, h.temperature, h.rain, h.chance, h.code].every(Number.isFinite),
      )
    )
      continue;
    const gust = Math.max(...span.map((h) => h.gust!));
    const wind = Math.max(...span.map((h) => h.wind!));
    const chance = Math.max(...span.map((h) => h.chance!));
    const rain = span.reduce((n, h) => n + h.rain!, 0);
    const high = Math.max(...span.map((h) => h.temperature!));
    const low = Math.min(...span.map((h) => h.temperature!));
    if (span.some((h) => h.code! >= 95)) continue;
    const fits = gust <= pref.gust && chance <= 35 && rain <= 0.5;
    const discomfort = Math.max(high - 26, 15 - low, 0);
    const score = chance + gust * (activity === "heads" ? 1.5 : 1) + rain * 30 + discomfort * 3;
    slots.push({
      from: i * 60,
      until: (i + duration) * 60,
      gust,
      wind,
      high,
      low,
      chance,
      rain,
      fits,
      score,
    });
  }
  return slots.sort((a, b) => Number(b.fits) - Number(a.fits) || a.score - b.score || a.from - b.from);
}
