import { expect, it } from "vitest";
import { forecast } from "./fixtures/weather";
import { plan } from "@/lib/weather/planner";
import { normalize } from "@/lib/weather/normalize";
import { minute } from "@/lib/time";

const now = Date.parse("2027-01-01T10:00:00+02:00");
const {
  days: [day],
  hours,
} = normalize(forecast(), now);

it("aligns the interval end to the hour starting, with no invented readings", () => {
  expect(hours[0]).toMatchObject({
    chance: 15,
    wind: 14,
    gust: 24,
    temperature: 20,
    humidity: null,
    cloud: null,
  });
  expect(day).toMatchObject({ sunrise: 315, sunset: 1162, max: 22, min: 17 });
});
it("checks every hour, excludes expired, incomplete and post-sunset walks", () => {
  const spans = plan(day, hours, now, "walk", 2);
  expect(spans[0].fits).toBe(true);
  expect(spans.find((a) => a.from === 600)).toMatchObject({ fits: false, gust: 45 });
  expect(spans.find((a) => a.from === 720)?.fits).toBe(false);
  expect(spans.every((a) => a.until <= day.sunset!)).toBe(true);
  expect(plan(day, hours, now + minute, "walk", 1).some((a) => a.from === 600)).toBe(false);
  expect(plan(day, [hours[0], hours[2]], now, "walk", 2)).toEqual([]);
  expect(plan(day, [{ ...hours[0], chance: null }], now, "walk", 1)).toEqual([]);
  expect(plan(day, [{ ...hours[0], code: 95 }], now, "walk", 1)).toEqual([]);
  expect(plan({ ...day, sunset: null }, hours, now, "walk", 1)).toEqual([]);
});
it("honours lunch hours and different gust preferences", () => {
  const spans = plan(day, hours, now, "lunch", 1);
  expect(spans.length).toBe(5);
  expect(spans.every((a) => a.from >= 660 && a.until <= 960)).toBe(true);
  expect(plan(day, [{ ...hours[0], gust: 35 }], now, "heads", 1)[0].fits).toBe(false);
});
it("never bridges a gap in an upstream series", () => {
  const data = forecast();
  data.hourly.time.splice(1, 1);
  expect(normalize(data, now).hours[0].time).toBe(now + 2 * 60 * minute);
});
