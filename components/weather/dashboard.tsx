"use client";

import { Pressure } from "./pressure";
import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { clock, dayLabel, localDate, localMinute } from "@/lib/time";
import type { TideResponse } from "@/lib/tides/types";
import { useForecast } from "./use-forecast";
import { Icon } from "./icons";
import { Conditions, ForecastList, type Focus } from "./overview";
import { Timeline } from "./timeline";
import { Comparison } from "./comparison";

function standalone() {
  return (
    matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

// A Home Screen icon may store a section fragment, or resume a suspended page
// without navigating. Keep ordinary browser deep links and history untouched.
function useHomeScreenLaunch() {
  useLayoutEffect(() => {
    if (!standalone()) return;
    const previous = history.scrollRestoration;
    history.scrollRestoration = "manual";
    function reset() {
      if (location.hash) history.replaceState(history.state, "", location.pathname + location.search);
      document.querySelector<HTMLElement>("main :focus")?.blur();
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
    function resume() {
      if (document.visibilityState === "visible") reset();
    }
    reset();
    window.addEventListener("pageshow", reset);
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.removeEventListener("pageshow", reset);
      document.removeEventListener("visibilitychange", resume);
      history.scrollRestoration = previous;
    };
  }, []);
}

function showChart() {
  const el = document.getElementById("tides");
  el?.focus({ preventScroll: true });
  el?.scrollIntoView({ block: "start" });
}

const links = [
  ["now", "Now", "now"],
  ["hourly", "Hours", "hours"],
  ["tides", "Tides", "tides"],
  ["forecast", "Days", "days"],
] as const;

function Masthead({ now }: { now: number }) {
  const full = useRef<HTMLDialogElement>(null);
  return (
    <header id="now">
      <Image src="/knysna-hero.jpg" alt="" fill preload unoptimized />
      <div className="wrap">
        <div>
          <h1>Knysna</h1>
          <p>
            {dayLabel(localDate(now), true)} · {clock(localMinute(now))} SAST
          </p>
        </div>
        <nav aria-label="Forecast">
          {links.map(([id, title, icon]) => (
            <a key={id} href={"#" + id}>
              <Icon name={icon} />
              {title}
            </a>
          ))}
        </nav>
        <button
          className="expand"
          aria-label="View full photograph"
          onClick={() => full.current?.showModal()}
        >
          <Icon name="expand" />
        </button>
      </div>
      <dialog
        ref={full}
        aria-label="Knysna Lagoon"
        onClick={(e) => {
          if (e.target === e.currentTarget) full.current?.close();
        }}
      >
        <Image
          src="/knysna-hero.jpg"
          alt="Aerial view of Knysna Lagoon at sunset"
          width={2000}
          height={750}
          unoptimized
        />
        <button aria-label="Close photograph" onClick={() => full.current?.close()}>
          <Icon name="close" />
        </button>
      </dialog>
    </header>
  );
}

function Sources() {
  return (
    <footer>
      <p>All times SAST · Temperatures in °C · Forecasts for Knysna, Western Cape</p>
      <p>
        Weather data by <a href="https://open-meteo.com/">Open-Meteo</a>. Pressure is modelled at sea
        level. Rain and gusts are shown for the hour starting at the selected time. Check local warnings
        separately.
      </p>
      <p>
        Tides adapted from <a href="https://doi.org/10.17882/109129">TICON-4</a>, Hart-Davis, Dettmering
        &amp; Seitz (2025), using 37 components from the Knysna gauge near Thesen Jetty. The app has no
        live readings or timing correction for the Heads. Weather and tide data under{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.
      </p>
    </footer>
  );
}

type Selection = { date: string; at: number };
export function Dashboard({
  initialTime,
  initialTides,
}: {
  initialTime: number;
  initialTides: TideResponse | null;
}) {
  useHomeScreenLaunch();
  const feed = useForecast(initialTime, initialTides);
  const { now, data, today, tides, failed, retry } = feed;
  const [selected, setSelected] = useState<Selection>();
  const [pair, setPair] = useState<string[]>([]);
  const days = data?.days.filter((d) => d.date >= today) ?? [];
  const active = selected && selected.date >= today ? selected.date : today;
  const day = days.find((d) => d.date === active);
  const tide = tides.find((t) => t.isoDate === active);
  const cursor = selected?.date === active ? selected.at : localMinute(now);
  const hours = data?.hours.filter((h) => localDate(h.time) === active) ?? [];
  const hasPair =
    pair.length === 2 && pair[0] !== pair[1] && pair.every((date) => days.some((d) => d.date === date));
  const first = hasPair ? days.find((d) => d.date === pair[0]) : days[0];
  const second = hasPair ? days.find((d) => d.date === pair[1]) : days[1];
  const focus: Focus = (date, at, jump = false) => {
    setSelected(jump && date === today && at === localMinute(now) ? undefined : { date, at });
    if (jump) showChart();
  };
  const choose = (a: string, b: string) => {
    const url = new URL(location.href);
    url.searchParams.set("base", a);
    url.searchParams.set("day", b);
    url.hash = "forecast";
    window.history.pushState(null, "", url);
    setPair([a, b]);
  };
  useEffect(() => {
    function read() {
      const url = new URL(location.href);
      const a = url.searchParams.get("base"),
        b = url.searchParams.get("day");
      setPair(a || b ? [a ?? "", b ?? ""] : []);
    }
    queueMicrotask(read);
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);
  const loaded = !!data;
  useEffect(() => {
    if (!loaded || !location.hash || standalone()) return;
    const anchor = location.hash.slice(1);
    if (["forecast", "tides", "hourly"].includes(anchor))
      document.getElementById(anchor)?.scrollIntoView();
    // Restore a deep link once the asynchronously loaded content has its height.
  }, [loaded]);

  return (
    <>
      <a className="skip" href="#conditions">
        Skip to weather
      </a>
      <Masthead now={now} />
      <main className="wrap">
        <div className="overview">
          <Conditions {...feed} cursor={cursor} active={active} focus={focus} />
          {days.length ? (
            <ForecastList
              days={days}
              today={today}
              active={active}
              choose={(d) => focus(d, d === today ? localMinute(now) : 720, true)}
            />
          ) : (
            <div className="placeholder">
              {data || failed ? (
                <>
                  Daily forecast unavailable. <button onClick={retry}>Retry</button>
                </>
              ) : (
                "Loading the daily forecast…"
              )}
            </div>
          )}
        </div>
        <Timeline
          date={active}
          tide={tide}
          day={day}
          hours={hours}
          cursor={cursor}
          select={(m) => focus(active, Math.min(1439, Math.max(0, m)))}
        />
        {data && <Pressure weather={data} now={now} saved={feed.saved} />}
        <section id="forecast" className="segment" aria-label="Compare days">
          {first && second ? (
            <Comparison
              {...{ first, second, choose, today, tides, days }}
              expired={!!pair.length && !hasPair}
              open={(d) => focus(d, d === today ? localMinute(now) : 720, true)}
            />
          ) : (
            <>
              <h2>Compare days</h2>
              <p className="notice">
                Waiting for two forecast days. <button onClick={retry}>Retry</button>
              </p>
            </>
          )}
        </section>
        <Sources />
      </main>
    </>
  );
}
