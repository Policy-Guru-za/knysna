"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { clock, dayLabel, localDate, localMinute } from "@/lib/time";
import type { TideResponse } from "@/lib/tides/types";
import { useForecast } from "./use-forecast";
import { Icon } from "./icons";
import { Conditions, ForecastList, type Focus } from "./overview";
import { Timeline } from "./timeline";
import { Planner } from "./planner";
import { Comparison } from "./comparison";

function showChart() {
  const el = document.getElementById("tides");
  el?.focus({ preventScroll: true });
  el?.scrollIntoView({ block: "start" });
}

const links = [
  ["now", "Now", "now"],
  ["hourly", "Hours", "hours"],
  ["tides", "Tides", "tides"],
  ["plan", "Plan", "plan"],
  ["forecast", "Days", "days"],
] as const;
const places = [
  ["Knysna Waterfront", "Stop for lunch beside the marina.", "-34.0343,23.0478"],
  ["Thesen Island", "Follow the waterfront past the cafés.", "-34.0431,23.0397"],
  ["Eastern Head viewpoint", "Look across the lagoon entrance from the cliffs.", "-34.0634,23.0741"],
  ["Leisure Isle", "Take an evening walk along the shore.", "-34.0584,23.0556"],
  ["Brenton-on-Sea", "Watch the sunset from the beach.", "-34.0764,23.0228"],
];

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
    <>
      <details id="landmarks">
        <summary>
          Places to visit <Icon name="down" />
        </summary>
        {places.map(([title, text, location]) => (
          <a key={title} href={"https://www.google.com/maps/dir/?api=1&destination=" + location}>
            <div>
              <strong>{title}</strong>
              <p>{text}</p>
            </div>
            <Icon name="link" />
          </a>
        ))}
      </details>
      <footer>
        <p>All times SAST · Temperatures in °C · Forecasts for Knysna, Western Cape</p>
        <p>
          Weather data by <a href="https://open-meteo.com/">Open-Meteo</a>. Rain and gusts are shown for
          the hour starting at the selected time. Check local warnings separately.
        </p>
        <p>
          Local tide predictions adapted from <a href="https://doi.org/10.17882/109129">TICON-4</a>,
          Hart-Davis, Dettmering &amp; Seitz (2025), using 37 constituents from the Knysna gauge.
          Weather and tide data under{" "}
          <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.
        </p>
      </footer>
    </>
  );
}

type Selection = { date: string; at: number; interval?: [number, number] };
export function Dashboard({
  initialTime,
  initialTides,
}: {
  initialTime: number;
  initialTides: TideResponse | null;
}) {
  const feed = useForecast(initialTime, initialTides);
  const { now, data, today, tides, failed, saved, retry } = feed;
  const [selected, setSelected] = useState<Selection>();
  const [pair, setPair] = useState<string[]>([]);
  const days = data?.days.filter((d) => d.date >= today) ?? [];
  const active = selected && selected.date >= today ? selected.date : today;
  const day = days.find((d) => d.date === active);
  const tide = tides.find((t) => t.isoDate === active);
  const cursor = selected?.date === active ? selected.at : localMinute(now);
  const hours = data?.hours.filter((h) => localDate(h.time) === active) ?? [];
  const dates = [
    ...new Set([today, ...tides.map((d) => d.isoDate), ...days.map((d) => d.date)]),
  ].sort();
  const hasPair =
    pair.length === 2 && pair[0] !== pair[1] && pair.every((date) => days.some((d) => d.date === date));
  const first = hasPair ? days.find((d) => d.date === pair[0]) : days[0];
  const second = hasPair ? days.find((d) => d.date === pair[1]) : days[1];
  const focus: Focus = (date, at, jump = false) => {
    setSelected({ date, at });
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
    if (!loaded || !location.hash) return;
    const anchor = location.hash.slice(1);
    if (["forecast", "plan", "tides", "hourly", "landmarks"].includes(anchor))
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
        <div className="day-picker">
          <label>
            Forecast day{" "}
            <select
              value={active}
              onChange={(e) => focus(e.target.value, e.target.value === today ? localMinute(now) : 720)}
            >
              {dates.map((d) => (
                <option value={d} key={d}>
                  {d === today ? "Today" : dayLabel(d, true)}
                </option>
              ))}
            </select>
          </label>
          <button className="inline" onClick={() => setSelected(undefined)}>
            Back to now
          </button>
        </div>
        <Timeline
          date={active}
          tide={tide}
          day={day}
          hours={hours}
          cursor={cursor}
          now={active === today ? localMinute(now) : undefined}
          select={(m) => focus(active, Math.min(1439, Math.max(0, m)))}
          reset={() => setSelected(undefined)}
          interval={selected?.date === active ? selected.interval : undefined}
        />
        <section className="segment" id="plan" aria-label="Outing planner">
          {day && hours.length && !saved ? (
            <Planner
              day={day}
              hours={data!.hours}
              now={now}
              days={days}
              change={(d) => focus(d, d === today ? localMinute(now) : 720)}
              inspect={(from, until) => {
                setSelected({ date: active, at: from, interval: [from, until] });
                showChart();
              }}
            />
          ) : (
            <>
              <h2>Time outside</h2>
              <p className="notice">
                A fresh hourly and daily forecast is needed to suggest a time.{" "}
                <button onClick={retry}>Retry</button>
              </p>
            </>
          )}
        </section>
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
