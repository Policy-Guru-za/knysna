import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/weather/knysna/route";
import { clearWeatherCache } from "@/lib/weather/service";
import { forecast } from "./fixtures/weather";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-01-01T10:00:00+02:00"));
  clearWeatherCache();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("coalesces concurrent loads, caches successful fields and retries a partial result", async () => {
  const fetch = vi.fn(async () => Response.json({ ...forecast(), daily: undefined }));
  vi.stubGlobal("fetch", fetch);
  const [r] = await Promise.all([GET(), GET()]);
  expect(await r.json()).toMatchObject({ current: { temperature: 21.3 }, days: [] });
  await GET();
  expect(fetch).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(61000);
  await GET();
  expect(fetch).toHaveBeenCalledTimes(2);
});
it("keeps forecast days and hours when current fails", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ ...forecast(), current: null }));
  const data = await (await GET()).json();
  expect(data.days).toHaveLength(1);
  expect(data.current).toBeNull();
  expect(data.hours).toHaveLength(10);
});
it("rejects stale forecasts and never exposes secrets when recovery fails", async () => {
  vi.setSystemTime(new Date("2027-01-02T10:00:00+02:00"));
  vi.stubEnv("OPEN_METEO_API_KEY", "secret-for-test");
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json(forecast()))
    .mockRejectedValueOnce(Error("secret-for-test"));
  vi.stubGlobal("fetch", fetch);
  expect((await GET()).status).toBe(503);
  const r = await GET();
  expect(r.status).toBe(503);
  expect(await r.text()).not.toContain("secret-for-test");
  expect(r.headers.get("Cache-Control")).toContain("no-store");
});
