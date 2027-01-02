import { useEffect, useState } from "react";
import { localDate, minute } from "@/lib/time";
import type { TideResponse } from "@/lib/tides/types";
import type { Weather } from "@/lib/weather/types";

const storage = "knysna.forecast.v3";
function recent(data: Weather | null, now: number): data is Weather {
  return (
    !!data &&
    data.meta?.source === "Open-Meteo" &&
    now >= data.meta.fetched - 5 * minute &&
    now - data.meta.fetched < 120 * minute &&
    Array.isArray(data.hours) &&
    Array.isArray(data.days) &&
    data.hours.every((h) => Number.isFinite(h?.time)) &&
    data.days.every((d) => typeof d?.date === "string")
  );
}

export function useForecast(initialTime: number, initialTides: TideResponse | null) {
  const [now, setNow] = useState(initialTime);
  const [weather, setWeather] = useState<Weather | null>(null);
  const [tides, setTides] = useState(initialTides);
  const [failed, setFailed] = useState(false);
  const [tideError, setTideError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let stopped = false;
    let table = initialTides;
    let nextWeather = 0,
      nextTide = 0;
    let running = false,
      predicting = false;
    async function updateWeather() {
      running = true;
      try {
        const r = await fetch("/api/weather/knysna", {
          cache: "no-store",
          signal: AbortSignal.timeout(8500),
        });
        if (!r.ok) throw Error();
        const data: Weather = await r.json();
        if (!recent(data, Date.now())) throw Error();
        if (stopped) return;
        nextWeather =
          data.meta.fetched + (data.current && data.hours.length && data.days.length ? 12 : 2) * minute;
        setWeather(data);
        setFailed(false);
        try {
          localStorage.setItem(storage, JSON.stringify(data));
        } catch {
          /* Private browsing */
        }
      } catch {
        if (!stopped) setFailed(true);
        nextWeather = Date.now() + 2 * minute;
      } finally {
        running = false;
      }
    }
    async function updateTides() {
      predicting = true;
      try {
        const r = await fetch("/api/tides/knysna", {
          cache: "no-store",
          signal: AbortSignal.timeout(5000),
        });
        if (!r.ok) throw Error();
        const data: TideResponse = await r.json();
        if (data.meta.activeDate !== localDate(Date.now()) || !data.days[0]?.events.length)
          throw Error();
        if (stopped) return;
        table = data;
        setTides(data);
        setTideError(false);
      } catch {
        if (!stopped) setTideError(true);
        nextTide = Date.now() + 2 * minute;
      } finally {
        predicting = false;
      }
    }
    let date = localDate(initialTime);
    function tick() {
      if (document.hidden || stopped) return;
      const time = Date.now();
      setNow(time);
      if (date !== localDate(time)) {
        date = localDate(time);
        nextWeather = 0;
      }
      if (!running && time >= nextWeather) void updateWeather();
      if (!predicting && table?.meta.activeDate !== date && time >= nextTide) void updateTides();
    }
    function awake() {
      nextWeather = nextTide = 0;
      tick();
    }
    function start() {
      if (stopped) return;
      try {
        const data = JSON.parse(localStorage.getItem(storage) ?? "null");
        if (recent(data, Date.now())) setWeather(data);
      } catch {
        /* Storage is optional */
      }
      tick();
    }
    queueMicrotask(start);
    const id = window.setInterval(tick, 15000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("online", awake);
    window.addEventListener("pageshow", tick);
    return () => {
      stopped = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("online", awake);
      window.removeEventListener("pageshow", tick);
    };
  }, [initialTides, initialTime, refresh]);

  const data = recent(weather, now) ? weather : null;
  const saved = !!data && (failed || now - data.meta.fetched > 20 * minute);
  const today = localDate(now);
  return {
    now,
    data,
    saved,
    failed,
    today,
    tideError,
    tides: tides?.days.filter((d) => d.isoDate >= today) ?? [],
    retry: () => setRefresh((v) => v + 1),
  };
}
