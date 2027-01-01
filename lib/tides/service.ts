import { clock, dayMs, localDate, localMinute, minute, start, zone } from "../time";
import { height } from "./model";
import {
  currentWindow,
  level,
  nextTurn,
  type TideDay,
  type TideEvent,
  type TideResponse,
} from "./types";

const mm = (m: number) => Math.round(m * 1000);
const rounded = (m: number) => mm(m) / 1000;
const stamp = (ms: number) => localDate(ms) + "T" + clock(localMinute(ms)) + ":00+02:00";
const step = 10;
const perDay = 1440 / step;
const days = 10;
const flatTolerance = 0.01;
let table: TideDay[] = [];

type Turn = {
  kind: TideEvent["kind"];
  at: number; // Minutes from the start of the padded series
  metres: number;
  merged?: boolean;
};

function turningPoints(samples: number[], origin: number) {
  const turns: Turn[] = [];
  for (let i = 1; i < samples.length - 1; i++) {
    const before = samples[i - 1],
      here = samples[i],
      after = samples[i + 1];
    if (!((here > before && here >= after) || (here < before && here <= after))) continue;
    // Vertex of the parabola through the three samples, rounded to the minute.
    const fraction = (0.5 * (before - after)) / (before - 2 * here + after);
    const at = Math.round((i + fraction) * step);
    const turn: Turn = {
      at,
      kind: here > before ? "high" : "low",
      metres: height(origin + at * minute),
    };
    const a = turns.at(-2),
      b = turns.at(-1);
    // Reduce a short ripple to one extremum. If both round to the same
    // millimetre, use the first occurrence and show the whole plateau.
    if (
      a &&
      b &&
      a.kind === turn.kind &&
      turn.at - a.at <= 180 &&
      Math.max(Math.abs(a.metres - b.metres), Math.abs(turn.metres - b.metres)) <= flatTolerance
    ) {
      const keepFirst =
        turn.kind === "high" ? mm(a.metres) >= mm(turn.metres) : mm(a.metres) <= mm(turn.metres);
      turns.splice(-2, 2, { ...(keepFirst ? a : turn), merged: true });
    } else {
      turns.push(turn);
    }
  }
  return turns;
}

function nearLevel(samples: number[], origin: number, previous: Turn, turn: Turn, next: Turn) {
  // Mean adjacent movement below 50 cm, using the published millimetre precision.
  // A display rule for flat water, not an estimate of timing error or currents.
  const rise = Math.abs(mm(turn.metres) - mm(previous.metres));
  const fall = Math.abs(mm(turn.metres) - mm(next.metres));
  if (!turn.merged && rise + fall >= 1000) return;
  const within = (i: number) => Math.abs(samples[i] - turn.metres) <= flatTolerance;
  let left = Math.round(turn.at / step),
    right = left;
  if (!within(left)) return;
  while ((left - 1) * step > previous.at && within(left - 1)) left--;
  while ((right + 1) * step < next.at && within(right + 1)) right++;
  if (left === right) return;
  return { start: stamp(origin + left * step * minute), end: stamp(origin + right * step * minute) };
}

function predict(midnight: number): TideDay[] {
  // Pad both ends so the result for a date is stable as the forecast rolls forward.
  const origin = midnight - dayMs;
  const samples = Array.from({ length: (days + 2) * perDay + 1 }, (_, i) =>
    height(origin + i * step * minute),
  );
  const turns = turningPoints(samples, origin);
  const all = turns.slice(1, -1).map((turn, i): TideEvent => {
    const ms = origin + turn.at * minute;
    const minutes = localMinute(ms);
    const window = nearLevel(samples, origin, turns[i], turn, turns[i + 2]);
    return {
      kind: turn.kind,
      isoTime: stamp(ms),
      timeLabel: clock(minutes),
      minutes,
      heightM: rounded(turn.metres),
      ...(window && { window }),
    };
  });
  return Array.from({ length: days }, (_, i) => {
    const from = midnight + i * dayMs;
    const isoDate = localDate(from);
    const events = all.filter((e) => e.isoTime.startsWith(isoDate));
    const overlapping = all.filter(
      (e) =>
        e.window &&
        !e.isoTime.startsWith(isoDate) &&
        Date.parse(e.window.start) < from + dayMs &&
        Date.parse(e.window.end) > from,
    );
    if (!events.some((e) => e.kind === "high") || !events.some((e) => e.kind === "low")) {
      throw new Error("Incomplete tide table");
    }
    const heights = events.map((e) => e.heightM);
    return {
      isoDate,
      events,
      overlapping,
      rangeM: rounded(Math.max(...heights) - Math.min(...heights)),
      levels: samples.slice((i + 1) * perDay, (i + 2) * perDay + 1).map(rounded),
    };
  });
}

export function getKnysnaTides(now = Date.now()): TideResponse {
  const date = localDate(now);
  if (table[0]?.isoDate !== date) table = predict(start(date));
  const next = nextTurn(table, now);
  if (!next) throw new Error("No upcoming turn");
  return {
    meta: {
      locationName: "Knysna Heads",
      referenceStation: "Thesen Jetty · Knysna 186a",
      localAdjustmentMinutes: null,
      timeZone: zone,
      activeDate: date,
      generatedAt: new Date(now).toISOString(),
      chartDatumMeters: null,
      source: "TICON-4 · Knysna 186a",
      sourceUrl: "https://doi.org/10.17882/109129",
      note: "Estimate from a nearby lagoon gauge. Timing at the Heads may differ. Modelled heights relative to mean level. Do not use for navigation.",
    },
    days: table,
    derived: {
      nextTurn: { ...next, countdownMinutes: Math.ceil((Date.parse(next.isoTime) - now) / minute) },
      activeWindow: currentWindow(table, now) ?? null,
      currentHeightM: rounded(level(table[0], localMinute(now))),
      phase: next.kind === "high" ? "rising" : "falling",
    },
  };
}
