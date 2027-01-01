import { afterEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/tides/knysna/route";
import { start, minute } from "@/lib/time";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("serves five days offline, recalculates each countdown and rolls over in SAST", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  vi.useFakeTimers();
  const today = start("2027-01-01");
  vi.setSystemTime(today + (23 * 60 + 44) * minute);
  const response = await GET();
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  const data = await response.json();
  expect(data.days).toHaveLength(5);
  expect(data.meta.chartDatumMeters).toBeNull();
  expect(data.derived.nextTurn.countdownMinutes).toBe(1);
  vi.advanceTimersByTime(minute);
  expect((await (await GET()).json()).derived.nextTurn.isoTime).toMatch(/^2027-01-02/);
  vi.advanceTimersByTime(15 * minute);
  expect((await (await GET()).json()).meta.activeDate).toBe("2027-01-02");
  expect(fetch).not.toHaveBeenCalled();
});
