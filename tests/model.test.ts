import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { height } from "@/lib/tides/model";
import { getKnysnaTides } from "@/lib/tides/service";
import { dayMs, minute, start } from "@/lib/time";

it("matches UTide's independent direct reconstruction, including neap tide", () => {
  const d = start("2027-01-01");
  [0.09406236, -0.04023733, -0.18777074, -0.29649852, -0.32922633].forEach((v, i) =>
    expect(height(d + 60 * minute * i)).toBeCloseTo(v, 6),
  );
  expect(getKnysnaTides(d).days[0].events.map((e) => e.timeLabel)).toEqual([
    "03:54",
    "10:54",
    "17:52",
    "23:45",
  ]);
});

it("checks turn times against the archived April sample without assuming its datum", () => {
  const html = readFileSync("tests/fixtures/satides-knysna.html", "utf8");
  const turns = [...html.matchAll(/@(\d\d):(\d\d)/g)].map((m) => +m[1] * 60 + +m[2]);
  expect(turns).toHaveLength(12);
  getKnysnaTides(start("2026-04-02"))
    .days.slice(0, 3)
    .forEach((day, i) => {
      const expected = turns.slice(i * 4, i * 4 + 4).sort((a, b) => a - b);
      expect(day.events).toHaveLength(4);
      day.events.forEach((e, j) => expect(Math.abs(e.minutes - expected[j])).toBeLessThanOrEqual(5));
    });
});

it("keeps the timeline continuous across midnight over two lunar cycles", () => {
  for (let n = 0; n < 60; n += 5) {
    const result = getKnysnaTides(start("2026-12-28") + n * dayMs);
    const events = result.days.flatMap((d) => d.events);
    result.days.forEach((d, i) => {
      expect(d.levels.length).toBe(145);
      if (i) expect(d.levels[0]).toBe(result.days[i - 1].levels[144]);
    });
    events.slice(1).forEach((e, i) => {
      expect(e.kind).not.toBe(events[i].kind);
      expect(Date.parse(e.isoTime) - Date.parse(events[i].isoTime)).toBeLessThan(9 * 60 * minute);
    });
  }
});

it("groups a tiny low-high-low reversal into one low and keeps the underlying curve", () => {
  const day = getKnysnaTides(start("2026-09-20")).days[0];
  expect(day.events.map((e) => e.kind)).toEqual(["low", "high", "low"]);
  expect(day.events[0]).toMatchObject({
    timeLabel: "04:25",
    heightM: -0.106,
    window: { start: "2026-09-20T03:10:00+02:00", end: "2026-09-20T06:30:00+02:00" },
  });
  for (const [i, v] of day.levels.entries()) {
    expect(v).toBeCloseTo(height(start(day.isoDate) + i * 10 * minute), 3);
  }
});

it("keeps the same flat intervals on the first and last dates of a rolling forecast", () => {
  const date = start("2027-01-01");
  const days = getKnysnaTides(date).days;
  expect(days[0]).toEqual(getKnysnaTides(date - 9 * dayMs).days[9]);
  expect(days[1]).toEqual(getKnysnaTides(date + dayMs).days[0]);
  expect(days[0].events.filter((e) => e.window)).toHaveLength(1);
  const high = days[0].events[3];
  expect(high.window).toEqual({ start: "2027-01-01T23:20:00+02:00", end: "2027-01-02T00:10:00+02:00" });
  expect(days[1].overlapping).toEqual([high]);
  expect(days[1].events).not.toContainEqual(high);
  const peak = height(Date.parse(high.isoTime));
  for (let i = 1390; i <= 1460; i += 10) {
    expect(Math.abs(height(date + i * minute) - peak) <= 0.01).toBe(i >= 1400 && i <= 1450);
  }
});
