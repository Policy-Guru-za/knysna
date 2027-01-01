import { afterEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/tides/knysna/route";
import { start, minute } from "@/lib/time";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("serves ten days offline, recalculates each countdown and rolls over in SAST", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  vi.useFakeTimers();
  const today = start("2027-01-01");
  vi.setSystemTime(today + (23 * 60 + 44) * minute);
  const response = await GET();
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  const data = await response.json();
  expect(data.days).toHaveLength(10);
  expect(data.meta.chartDatumMeters).toBeNull();
  expect(data.derived.nextTurn.countdownMinutes).toBe(1);
  vi.advanceTimersByTime(minute);
  expect((await (await GET()).json()).derived.nextTurn.isoTime).toMatch(/^2027-01-02/);
  vi.advanceTimersByTime(15 * minute);
  expect((await (await GET()).json()).meta.activeDate).toBe("2027-01-02");
  expect(fetch).not.toHaveBeenCalled();
});

it("keeps the estimate visible through an overnight window even after the peak", async () => {
  vi.useFakeTimers();
  const date = start("2027-01-01");
  for (const time of [1399, 1400, 1425, 1439, 1440, 1449, 1450]) {
    vi.setSystemTime(date + time * minute);
    const { meta, derived } = await (await GET()).json();
    expect(meta).toMatchObject({
      locationName: "Knysna Heads",
      localAdjustmentMinutes: null,
      referenceStation: "Thesen Jetty · Knysna 186a",
      timeZone: "Africa/Johannesburg",
    });
    if (time >= 1400 && time < 1450) {
      expect(derived.activeWindow).toMatchObject({ kind: "high", timeLabel: "23:45" });
    } else {
      expect(derived.activeWindow).toBeNull();
    }
    expect(derived.nextTurn.kind).toBe(time < 1425 ? "high" : "low");
  }
});
