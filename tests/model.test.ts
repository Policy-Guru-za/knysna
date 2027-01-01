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
