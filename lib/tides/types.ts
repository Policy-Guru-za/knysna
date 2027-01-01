import { dayMs, localDate, minute, start } from "../time";

export type TideEvent = {
  kind: "high" | "low";
  isoTime: string;
  timeLabel: string;
  minutes: number;
  heightM: number;
  // First and last ten-minute samples within 1 cm, in SAST.
  window?: { start: string; end: string };
};

export type TideDay = {
  isoDate: string;
  events: TideEvent[];
  // Neighbouring turns whose windows cross into this date.
  overlapping: TideEvent[];
  rangeM: number;
  levels: number[]; // Every ten minutes including the following midnight
};

export type TideResponse = {
  meta: {
    locationName: string;
    referenceStation: string;
    localAdjustmentMinutes: number | null;
    timeZone: string;
    activeDate: string;
    generatedAt: string;
    source: string;
    sourceUrl: string;
    note: string;
    chartDatumMeters: null;
  };
  days: TideDay[];
  derived: {
    nextTurn: TideEvent & { countdownMinutes: number };
    activeWindow: TideEvent | null;
    currentHeightM: number;
    phase: "rising" | "falling";
  };
};

export function level(day: TideDay, minutes: number) {
  const i = Math.floor(minutes / 10);
  const a = day.levels[i];
  return a + (((day.levels[i + 1] ?? a) - a) * (minutes % 10)) / 10;
}

export function nextTurn(days: TideDay[], ms: number) {
  return days.flatMap((day) => day.events).find((e) => Date.parse(e.isoTime) > ms);
}

export function turnsOn(day: TideDay) {
  return [...day.events, ...(day.overlapping ?? [])].sort((a, b) => a.isoTime.localeCompare(b.isoTime));
}

export function currentWindow(days: TideDay[], ms: number) {
  const day = days.find((d) => d.isoDate === localDate(ms));
  return (
    day &&
    turnsOn(day).find(
      ({ window }) => window && Date.parse(window.start) <= ms && ms < Date.parse(window.end),
    )
  );
}

// A cross-midnight window has one physical turn, but appears on both daily plots.
export function plotWindow(day: TideDay, event: TideEvent) {
  if (!event.window) return;
  const midnight = start(day.isoDate);
  return {
    from: Math.max(0, Date.parse(event.window.start) - midnight) / minute,
    to: Math.min(dayMs, Date.parse(event.window.end) - midnight) / minute,
  };
}

export function turnLabel(event: TideEvent, date: string) {
  const { window } = event;
  if (!window) return event.timeLabel;
  const end = window.end.slice(11, 16);
  if (window.start.slice(0, 10) < date) return "Until " + end;
  return window.start.slice(11, 16) + "–" + end;
}
