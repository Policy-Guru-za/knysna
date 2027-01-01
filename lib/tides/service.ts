import { clock, dayMs, localDate, localMinute, minute, start, zone } from "../time";
import { height } from "./model";
import { level, nextTurn, type TideDay, type TideEvent, type TideResponse } from "./types";

const rounded = (value: number) => Math.round(value * 1000) / 1000;
const step = 10;
let table: TideDay[] = [];

function predictDay(midnight: number): TideDay {
  // Include samples on both sides to detect a turn close to midnight.
  const samples = Array.from({ length: 147 }, (_, i) => height(midnight + (i - 1) * step * minute));
  const events: TideEvent[] = [];
  for (let i = 1; i < samples.length - 1; i++) {
    const before = samples[i - 1],
      here = samples[i],
      after = samples[i + 1];
    if (!((here > before && here >= after) || (here < before && here <= after))) continue;
    // Vertex of the parabola through the three samples, rounded to the minute.
    const fraction = (0.5 * (before - after)) / (before - 2 * here + after);
    const minutes = Math.round((i - 1 + fraction) * step);
    if (minutes < 0 || minutes >= 1440) continue;
    const ms = midnight + minutes * minute;
    events.push({
      kind: here > before ? "high" : "low",
      isoTime: localDate(midnight) + "T" + clock(minutes) + ":00+02:00",
      timeLabel: clock(minutes),
      minutes,
      heightM: rounded(height(ms)),
    });
  }
  if (!events.some((e) => e.kind === "high") || !events.some((e) => e.kind === "low")) {
    throw new Error("Incomplete tide table");
  }
  const heights = events.map((e) => e.heightM);
  return {
    isoDate: localDate(midnight),
    events,
    rangeM: rounded(Math.max(...heights) - Math.min(...heights)),
    levels: samples.slice(1, -1).map(rounded),
  };
}

export function getKnysnaTides(now = Date.now()): TideResponse {
  const date = localDate(now);
  if (table[0]?.isoDate !== date) {
    const midnight = start(date);
    table = Array.from({ length: 5 }, (_, i) => predictDay(midnight + i * dayMs));
  }
  const next = nextTurn(table, now);
  if (!next) throw new Error("No upcoming turn");
  return {
    meta: {
      locationName: "Knysna Lagoon",
      timeZone: zone,
      activeDate: date,
      generatedAt: new Date(now).toISOString(),
      chartDatumMeters: null,
      source: "TICON-4 · Knysna 186a",
      sourceUrl: "https://doi.org/10.17882/109129",
      note: "Modelled heights relative to mean level. These are estimates for planning only. Do not use for navigation.",
    },
    days: table,
    derived: {
      nextTurn: { ...next, countdownMinutes: Math.ceil((Date.parse(next.isoTime) - now) / minute) },
      currentHeightM: rounded(level(table[0], localMinute(now))),
      phase: next.kind === "high" ? "rising" : "falling",
    },
  };
}
