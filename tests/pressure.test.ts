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
  expect(outlook(data, end)?.facts.dry).toBe(true);
  data.hours[0].pressure = 1024;
  data.hours[0].rain = 0.9;
  data.hours[1].rain = 1.7;
  expect(outlook(data, end)?.strip?.values[0]).toBe(2.6);
  expect(outlook(data, end)?.facts.dry).toBe(false);
});
function respond(answer: unknown, model = "gpt-6.3-astra") {
  const mock = vi.fn().mockResolvedValue(
    Response.json({
      model,
      choices: [{ finish_reason: "stop", message: { content: JSON.stringify(answer) } }],
    }),
  );
  vi.stubGlobal("fetch", mock);
  return mock;
}
it("uses Astra Medium and grounds the changing weather in the correct SAST interval", async () => {
  const data = normalize(fixture(), end);
  data.hours[26].gust = 53;
  const model = outlook(data, end + 23 * HOUR)!;
  const mock = respond({
    trend: "deteriorating",
    text: "Pressure is falling. It should stay dry, but gusts could reach [g3] around [t3].",
  });
  const result = await interpret(model, "test");
  expect(result.title).toBe("Conditions likely to deteriorate");
  expect(result.text).toContain("53 km/h around 02:00 tomorrow");
  expect(result.generatedAt).toBeGreaterThan(0);
  const request = JSON.parse(mock.mock.calls[0][1].body);
  expect(request).toMatchObject({ model: "gpt-6.3-astra", reasoning_effort: "medium", store: false });
  const facts = JSON.parse(request.messages[1].content);
  expect(facts.pastPressure).toHaveLength(12);
  expect(facts.hours[3].gust).toBe(53);
  expect(facts.choices).toBeUndefined();
});
it("allows a dry improvement as gusts ease under falling pressure", async () => {
  const data = normalize(fixture(), end);
  data.hours[0].gust = 55;
  respond({
    trend: "improving",
    text: "Pressure is falling but the wind should ease by [t2]. The afternoon looks dry.",
  });
  expect((await interpret(outlook(data, end)!, "test")).trend).toBe("improving");
});
it.each([
  ["deteriorating", "Falling pressure means stronger winds by [t2]."],
  ["improving", "Falling pressure means lighter winds by [t2]."],
  ["steady", "Pressure is falling. Rain arrives by [t2]."],
  ["steady", "Pressure is falling. Gusts will reach 85 km/h."],
  ["steady", "Pressure is falling. Gusts will reach [g3] at [t2]."],
  ["steady", "Pressure is falling. Dry by [t13]."],
  ["steady", "Pressure is falling. Safe to swim in light winds."],
  ["unknown", "Pressure is falling but it stays dry."],
])("rejects unsupported analysis %s %s", async (trend, text) => {
  respond({ trend, text });
  await expect(interpret(outlook(normalize(fixture(), end), end)!, "test")).rejects.toThrow();
});
it("rejects a different model and the old selection response", async () => {
  const model = outlook(normalize(fixture(), end), end)!;
  respond({ trend: "steady", text: "Pressure is falling but it stays dry." }, "other");
  await expect(interpret(model, "test")).rejects.toThrow("Unexpected model");
  respond({ pressure: 0, weather: 1 });
  await expect(interpret(model, "test")).rejects.toThrow();
});
it("has a different analysis key on a changed forecast, including crossing midnight", () => {
  const data = normalize(fixture(), end);
  const a = outlook(data, end)!;
  data.hours[5].cloud = 12;
  expect(outlook(data, end)?.key).not.toBe(a.key);
  expect(outlook(data, end + 23 * HOUR)?.facts.times[1]).toBe("00:00 tomorrow");
});
