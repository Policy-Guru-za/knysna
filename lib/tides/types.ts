export type TideEvent = {
  kind: "high" | "low";
  isoTime: string;
  timeLabel: string;
  minutes: number;
  heightM: number;
};

export type TideDay = {
  isoDate: string;
  events: TideEvent[];
  rangeM: number;
  levels: number[]; // Every ten minutes including the following midnight
};

export type TideResponse = {
  meta: {
    locationName: string;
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
