import { clock, dayMs, localDate, localMinute, minute, start } from "../time";
import type { Hour } from "./types";

const hour = 60 * minute;
type RainHour = Pick<Hour, "time" | "chance" | "rain">;

export function rainMessage(hours: RainHour[], now: number, wet: boolean) {
  const today = localDate(now);
  const midnight = start(today);
  const day = hours.filter((h) => h.time >= midnight && h.time < midnight + dayMs);
  // A missing hour, missing probability or trace amount isn't a dry reading.
  if (
    !wet &&
    day.length === 24 &&
    day.every((h, i) => h.time === midnight + i * hour && h.chance === 0 && h.rain === 0)
  )
    return "No rain expected today.";

  const current = Math.floor(now / hour) * hour;
  const soon = hours.filter((h) => h.time >= current && h.time < now + 12 * hour);
  const change = soon.find(
    (h) =>
      h.time > now &&
      (wet
        ? h.chance !== null && h.chance < 30 && h.rain === 0
        : (h.chance !== null && h.chance >= 40) || (h.rain !== null && h.rain >= 0.2)),
  );
  if (change) {
    const when =
      clock(localMinute(change.time)) + (localDate(change.time) === today ? "" : " tomorrow");
    return (wet ? "Rain may ease around " : "Rain possible from ") + when + ".";
  }
  const next = soon.filter((h) => h.time < now + 6 * hour);
  if (
    wet ||
    next.length !== Math.ceil((now + 6 * hour - current) / hour) ||
    !next.every(
      (h, i) => h.time === current + i * hour && h.chance !== null && h.chance < 30 && h.rain === 0,
    )
  )
    return null;
  const peak = Math.max(...next.map((h) => h.chance!));
  return peak === 0
    ? "No rain expected in the next six hours."
    : "Up to " + peak + "% chance of rain in the next six hours.";
}
