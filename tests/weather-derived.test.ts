import { expect, it } from "vitest";
import { forecast } from "./fixtures/weather";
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
it("never bridges a gap in an upstream series", () => {
  const data = forecast();
  data.hourly.time.splice(1, 1);
  expect(normalize(data, now).hours[0].time).toBe(now + 2 * 60 * minute);
});
