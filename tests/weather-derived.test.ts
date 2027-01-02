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

function completeDay() {
  const base = forecast();
  const time = Array.from({ length: 25 }, (_, i) =>
    i === 24 ? "2027-01-02T00:00" : "2027-01-01T" + String(i).padStart(2, "0") + ":00",
  );
  return {
    ...base,
    daily: {
      ...base.daily,
      weather_code: [51],
      precipitation_probability_max: [70],
      precipitation_sum: [1],
    },
    hourly: {
      time,
      temperature_2m: Array(25).fill(20),
      is_day: time.map((_, i) => Number(i >= 6 && i < 20)),
      weather_code: Array(25).fill(0),
      precipitation: Array(25).fill(0),
      precipitation_probability: Array(25).fill(0),
    },
  };
}
it("keeps an unsupported daily drizzle code and a single cloudy hour out of a dry day", () => {
  const d = completeDay();
  d.hourly.weather_code[9] = 3;
  d.hourly.weather_code[11] = 51;
  d.hourly.precipitation_probability[0] = 70;
  d.hourly.precipitation[0] = 1;
  const out = normalize(d, now);
  expect(out.days[0]).toMatchObject({ code: 0, chance: 0, rain: 0 });
  expect(out.hours[10].code).toBe(0);
  expect(out.hours[11].code).toBe(0);
});
it("includes the last hour, keeps genuine showers and rounds the accumulated amount", () => {
  const d = completeDay();
  d.hourly.weather_code[24] = 80;
  d.hourly.precipitation_probability[24] = 40;
  d.hourly.precipitation[24] = 0.2;
  d.hourly.precipitation[22] = 0.1;
  expect(normalize(d, now).days[0]).toMatchObject({ code: 80, chance: 40, rain: 0.3 });
});
it("does not discard a modelled amount or a thunderstorm at zero probability", () => {
  const d = completeDay();
  d.hourly.weather_code[12] = 51;
  d.hourly.precipitation[12] = 0.2;
  expect(normalize(d, now).days[0]).toMatchObject({ code: 51, rain: 0.2, chance: 0 });
  d.hourly.weather_code[1] = 95;
  expect(normalize(d, now).days[0].code).toBe(95);
});
it("uses provider fallbacks independently when measurements are missing", () => {
  const d = completeDay();
  d.hourly.precipitation_probability[7] = null;
  expect(normalize(d, now).days[0]).toMatchObject({ chance: 70, rain: 0 });
  d.hourly.time.pop();
  expect(normalize(d, now).days[0]).toMatchObject({ chance: 70, rain: 1, code: 51 });
});
it("only replaces a dry current drizzle label with a matching dry hour", () => {
  const d = completeDay();
  const current = { ...d.current, weather_code: 51, precipitation: 0 };
  expect(normalize({ ...d, current }, now).current?.code).toBe(0);
  current.precipitation = 0.1;
  expect(normalize({ ...d, current }, now).current?.code).toBe(51);
});

it("shows an isolated trace in the hourly detail and total without making it the daily headline", () => {
  const d = completeDay();
  d.hourly.weather_code[12] = 51;
  d.hourly.precipitation[12] = 0.1;
  const out = normalize(d, now);
  expect(out.days[0]).toMatchObject({ code: 0, rain: 0.1, chance: 0 });
  expect(out.hours[11]).toMatchObject({ code: 51, rain: 0.1, chance: 0 });
});
it("does not erase hourly hazards when the daily fallback describes a dry sky", () => {
  const d = completeDay();
  d.hourly.time.pop();
  d.daily.weather_code[0] = 1;
  d.hourly.weather_code[6] = 95;
  expect(normalize(d, now).days[0].code).toBe(95);
});
