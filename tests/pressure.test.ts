import { afterEach, it, expect, vi } from "vitest";
import { normalize } from "../lib/weather/normalize";
import { pressureSeries, outlook, HOUR } from "../lib/weather/pressure";
import { interpret } from "../lib/weather/pressure-analysis";

const end = Date.parse("2027-01-02T00:00+02:00");
const iso = (t: number) => new Date(t + 2 * HOUR).toISOString().slice(0, 16);
function fixture() {
  const time = Array.from({ length: 120 }, (_, i) => iso(end + (i - 80) * HOUR));
  return {
    utc_offset_seconds: 7200,
    hourly: {
      time,
      pressure_msl: time.map((_, i) => 1020 - (i - 80) * 0.5),
      temperature_2m: time.map(() => 20),
      precipitation_probability: time.map(() => 0),
      precipitation: time.map(() => 0),
      wind_speed_10m: time.map(() => 15),
      wind_gusts_10m: time.map(() => 18),
    },
  };
}
afterEach(() => {
  vi.unstubAllGlobals();
});
it("preserves 72 hours across SAST midnight including the oldest tendency", () => {
  const raw = fixture();
  raw.hourly.precipitation[9] = 1.3;
  raw.hourly.wind_gusts_10m[9] = 49;
  const data = normalize(raw, end);
  expect(data.hours[0].time).toBe(end);
  const series = pressureSeries(data, end);
  expect(series).toHaveLength(73);
  expect(series[0]).toMatchObject({ pressure: 1056, gust: 49, rain: 1.3, change: -1.5 });
  expect(series[72].time).toBe(end);
});
it("keeps gaps, including the interval before a missing hour", () => {
  const raw = fixture();
  raw.hourly.time[79] = "";
  const series = pressureSeries(normalize(raw, end), end);
  expect(series[71].pressure).toBeNull();
  expect(series[70].rain).toBeNull();
  expect(series[72].pressure).toBe(1020);
});
it("does not interpret missing probabilities as dry, or issue a partial outlook", () => {
  const weather = normalize(fixture(), end);
  weather.hours[3].chance = null;
  expect(outlook(weather, end)).toBeNull();
  expect(outlook({ ...weather, hours: weather.hours.slice(0, 10) }, end)).toBeNull();
});
it("keeps quiet days quiet and shows the rain chance if expected volume is zero", () => {
  const data = normalize(fixture(), end);
  expect(outlook(data, end)?.strip).toBeNull();
  data.hours[4].chance = 61;
  expect(outlook(data, end)?.strip).toEqual({
    unit: "%",
    name: "Rain chance",
    values: [0, 0, 61, 0, 0, 0],
  });
});
it("uses rain totals despite rising pressure and peak gusts despite falling pressure", () => {
  const data = normalize(fixture(), end);
  data.hours[1].gust = 47.5;
  expect(outlook(data, end)?.strip?.values[0]).toBe(48);
  expect(outlook(data, end)?.title).toContain("Dry");
  data.hours[0].pressure = 1024;
  data.hours[0].rain = 0.9;
  data.hours[1].rain = 1.7;
  expect(outlook(data, end)?.strip?.values[0]).toBe(2.6);
  expect(outlook(data, end)?.title).toContain("Rain");
});
it("renders the selected facts and discards invented AI copy and indices", async () => {
  const model = outlook(normalize(fixture(), end), end)!;
  const mock = vi.fn();
  vi.stubGlobal("fetch", mock);
  for (const content of ['{"pressure":1,"weather":0}', '{"pressure":5,"weather":0}', "Storm ahead"])
    mock.mockResolvedValueOnce(Response.json({ choices: [{ message: { content } }] }));
  expect(await interpret(model, "test")).toContain("in six hours");
  expect(JSON.parse(mock.mock.calls[0][1].body)).toMatchObject({
    model: "openai/gpt-6.3-astra",
    reasoning_effort: "medium",
  });
  await expect(interpret(model, "test")).rejects.toThrow();
  await expect(interpret(model, "test")).rejects.toThrow();
});
it("has a different analysis key on a changed forecast, including crossing midnight", () => {
  const data = normalize(fixture(), end);
  const a = outlook(data, end)!;
  data.hours[5].cloud = 12;
  expect(outlook(data, end)?.key).not.toBe(a.key);
  expect(outlook(data, end + 23 * HOUR)?.fallback).toContain("tomorrow");
});
