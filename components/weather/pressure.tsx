"use client";

import { useEffect, useRef, useState } from "react";
import { clock, localMinute } from "@/lib/time";
import {
  onHour,
  outlook,
  pressureSeries,
  stamp,
  tendency,
  titles,
  modelId,
  reasoning,
  type Series,
  type Strip,
} from "@/lib/weather/pressure";
import { value } from "@/lib/weather/format";
import type { Weather } from "@/lib/weather/types";
import styles from "./pressure.module.css";

function History({ series, saved }: { series: Series; saved: boolean }) {
  const [index, setIndex] = useState(72);
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; horizontal: boolean } | null>(null);
  useEffect(() => {
    if (!root.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting && !root.current?.contains(document.activeElement)) setIndex(72);
    });
    observer.observe(root.current);
    return () => observer.disconnect();
  }, []);
  const selected = series[index],
    inspect = index !== 72;
  const valid = series.flatMap((row) => (row.pressure === null ? [] : [row.pressure]));
  if (valid.length < 2) return <p className="notice">Pressure history unavailable.</p>;
  const min = Math.min(...valid),
    max = Math.max(...valid);
  const step =
    [1, 2, 4, 5, 10, 20, 50].find((n) => Math.ceil(max / n) - Math.floor(min / n) <= 6) ?? 100;
  const bottom = Math.floor(min / step) * step,
    top = Math.max(bottom + step * 3, Math.ceil(max / step) * step);
  const y = (v: number) => (100 * (top - v)) / (top - bottom);
  const x = (i: number) => (100 * i) / 72;
  const levels = Array.from({ length: 1 + (top - bottom) / step }, (_, i) => top - i * step);
  const paths: { line: string; from: number; count: number }[] = [];
  series.forEach(({ pressure }, i) => {
    if (pressure === null) return;
    if (!i || series[i - 1].pressure === null) paths.push({ line: "", from: x(i), count: 0 });
    const segment = paths[paths.length - 1];
    segment.line += (segment.count ? " L" : "M") + x(i) + " " + y(pressure);
    segment.count++;
  });
  const change = selected.change === null ? "" : tendency(selected.change) + " in 3 h";
  const accessible = [
    stamp(selected.time) + " SAST",
    selected.pressure === null ? "Pressure unavailable" : value(selected.pressure, " hPa", 1),
    change,
    "Gusts " + value(selected.gust, " km/h"),
    "Rain " + value(selected.rain, " mm", 1),
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <div className={styles.history} ref={root}>
      <div className={styles.info}>
        {inspect ? (
          <>
            <strong>{stamp(selected.time)}</strong>
            <span>{value(selected.pressure, " hPa", 1)}</span>
            <b>
              {selected.change === null
                ? "–"
                : (selected.change > 0 ? "+" : "") + selected.change.toFixed(1) + " in 3 h"}
            </b>
          </>
        ) : (
          <>
            <strong>Past 72 hours</strong>
            <span>hPa</span>
          </>
        )}
      </div>
      <div
        className={styles.plot}
        onPointerDown={(e) => {
          if (!e.isPrimary) {
            drag.current = null;
            return;
          }
          if (e.button !== 0) return;

          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, horizontal: false };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || e.pointerId !== d.id) return;
          if (!d.horizontal) {
            const dx = Math.abs(e.clientX - d.x),
              dy = Math.abs(e.clientY - d.y);
            if (Math.max(dx, dy) < 6) return;
            if (dy >= dx) {
              drag.current = null;
              return;
            }
            d.horizontal = true;
          }
          const r = e.currentTarget.getBoundingClientRect();
          setIndex(Math.max(0, Math.min(72, Math.round(((e.clientX - r.left) * 72) / r.width))));
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
      >
        <div className={styles.grid} aria-hidden="true">
          {levels.map((n) => (
            <span className={styles.tick} key={n} style={{ top: y(n) + "%" }}>
              {n}
            </span>
          ))}
          {series.map(({ time }, i) =>
            i > 0 && i < 72 && localMinute(time) === 0 ? (
              <i className={styles.midnight} key={time} style={{ left: x(i) + "%" }} />
            ) : null,
          )}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs>
              <linearGradient id="pressure-wash" x2="0" y2="1">
                <stop stopColor="var(--lagoon)" stopOpacity=".24" />
                <stop offset="1" stopColor="var(--lagoon)" stopOpacity=".015" />
              </linearGradient>
            </defs>
            {paths.map(({ line, from, count }, i) => {
              return (
                <g key={i}>
                  <path fill="url(#pressure-wash)" d={line + " V100 H" + from + " Z"} />
                  <path
                    fill="none"
                    stroke="var(--lagoon)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                    d={line}
                  />
                  {count === 1 && (
                    <path
                      stroke="var(--lagoon)"
                      strokeWidth="4"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                      d={line + " l0 0"}
                    />
                  )}
                </g>
              );
            })}
          </svg>
          <i className={styles.guide} style={{ left: x(index) + "%" }}>
            {selected.pressure !== null && <i style={{ top: y(selected.pressure) + "%" }} />}
          </i>
          {[0, 24, 48, 72].map((i) => (
            <span className={styles.date} key={i} style={{ left: x(i) + "%" }}>
              {i === 72
                ? saved
                  ? "Saved"
                  : clock(localMinute(series[72].time))
                : stamp(series[i].time).split(" ·")[0]}
            </span>
          ))}
        </div>
        <input
          type="range"
          aria-label="Pressure by hour"
          min="0"
          max="72"
          step="1"
          value={index}
          aria-valuetext={accessible}
          onChange={(e) => setIndex(Number(e.target.value))}
        />
      </div>
      <div className={styles.extrema}>
        {inspect ? (
          <>
            <span>
              Gusts <b>{value(selected.gust, " km/h")}</b>
            </span>
            <span>
              Rain <b>{value(selected.rain, " mm", 1)}</b>
            </span>
          </>
        ) : (
          <>
            <span>
              Low <b>{min.toFixed(1)}</b> hPa
            </span>
            <span>
              High <b>{max.toFixed(1)}</b> hPa
            </span>
          </>
        )}
      </div>
    </div>
  );
}

function Horizon({ strip, end }: { strip: Strip; end: number }) {
  const peak = Math.max(...strip.values);
  return (
    <div className={styles.horizon}>
      <div className={styles.info}>
        <strong>{strip.name} · next 12 hours</strong>
        <span>{strip.unit}</span>
      </div>
      <div className={styles.bars}>
        {strip.values.map((v, i) => {
          const start = (Math.floor(localMinute(end) / 60) + 2 * i) % 24;
          const label = (h: number) => String(h === 24 ? h : h % 24).padStart(2, "0");
          return (
            <div key={i} className={v === peak ? styles.peak : undefined}>
              <b>{v.toFixed(strip.unit === "mm" ? 1 : 0)}</b>
              <i
                style={{
                  height: v === 0 ? 0 : Math.max(2, (44 * v) / peak),
                  borderTopWidth: v ? 2 : 0,
                }}
              />
              <span>
                {label(start)}–{label(start + 2)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Unavailable() {
  return (
    <p className={styles.unavailable}>
      AI analysis of pressure conditions is currently unavailable. We’re working on this issue and we’ll
      have it resolved shortly.
    </p>
  );
}

function Interpretation({ version, fetched }: { version: string; fetched: number }) {
  const [analysis, setAnalysis] = useState<{
    title: string;
    text: string;
    generatedAt: number;
  } | null>();
  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      controller.abort();
      setAnalysis(null);
    }, 25000);
    fetch("/api/weather/outlook", { signal: controller.signal, cache: "no-store" })
      .then((r) => (r.status === 200 ? r.json() : null))
      .then((data) => {
        if (controller.signal.aborted) return;
        const valid =
          data?.key === version &&
          data.engine === modelId &&
          data.reasoning === reasoning &&
          Object.hasOwn(titles, data.trend) &&
          titles[data.trend as keyof typeof titles] === data.title &&
          typeof data.text === "string" &&
          data.text.trim() &&
          Number.isFinite(data.generatedAt);
        setAnalysis(valid ? data : null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setAnalysis(null);
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [version, fetched]);
  return (
    <div aria-live="polite" aria-atomic="true">
      {analysis === undefined ? (
        <p className={styles.unavailable}>Analysing pressure and the forecast…</p>
      ) : analysis === null ? (
        <Unavailable />
      ) : (
        <>
          <h3>{analysis.title}</h3>
          <p>{analysis.text}</p>
          <small className={styles.source}>
            AI analysis · {clock(localMinute(analysis.generatedAt))} SAST
          </small>
        </>
      )}
    </div>
  );
}

export function Pressure({ weather, now, saved }: { weather: Weather; now: number; saved: boolean }) {
  const end = onHour(saved ? weather.meta.fetched : now);
  const series = pressureSeries(weather, end);
  const point = series[72];
  const current = weather.current;
  const latest = current?.pressure != null && current.time >= end ? current : point;
  const model = saved ? null : outlook(weather, end, series);
  const change = point.change;
  return (
    <section id="pressure" className={"segment " + styles.section} aria-labelledby="pressure-title">
      <div className={styles.head}>
        <h2 id="pressure-title">Pressure</h2>
        <span>
          {saved ? "Saved · " : ""}
          {stamp(latest.time)} SAST
        </span>
      </div>
      <div className={styles.content}>
        <div className={styles.lead}>
          <div className={styles.current}>
            <div className={styles.big}>
              {value(latest.pressure, "", 1)}
              <span>hPa</span>
            </div>
            {change !== null && (
              <div className={styles.delta}>
                {change !== 0 && (
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d={change > 0 ? "M4 20 19 5M6 5h13v13" : "M4 4 19 19M6 19h13V6"}
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                      strokeWidth="2"
                    />
                  </svg>
                )}
                <div>
                  {tendency(change)} in 3 h
                  {latest.time !== end && <small>to {clock(localMinute(end))}</small>}
                </div>
              </div>
            )}
          </div>
          {model ? (
            <>
              <Interpretation key={model.key} version={model.key} fetched={weather.meta.fetched} />
              {model.strip && <Horizon strip={model.strip} end={end} />}
            </>
          ) : (
            <Unavailable />
          )}
        </div>
        <History series={series} saved={saved} key={end} />
      </div>
    </section>
  );
}
