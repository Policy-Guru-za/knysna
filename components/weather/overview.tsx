import { useId } from "react";
import { dayMs, clock, dayLabel, start, localMinute, localDate, minute } from "@/lib/time";
import { condition, degrees, percent, speed, compass, value } from "@/lib/weather/format";
import type { Day, Hour, Weather } from "@/lib/weather/types";
import { currentWindow, nextTurn, turnLabel, type TideDay } from "@/lib/tides/types";
import { Icon, Sky } from "./icons";

export type Focus = (date: string, time: number, jump?: boolean) => void;

function rainMessage(hours: Hour[], now: number, wet: boolean) {
  const soon = hours.filter((h) => h.time >= now && h.time < now + 12 * 60 * minute);
  const change = soon.find((h) =>
    wet
      ? h.chance !== null && h.chance < 30 && h.rain === 0
      : (h.chance !== null && h.chance >= 40) || (h.rain !== null && h.rain >= 0.2),
  );
  if (!change) {
    if (wet) return null;
    if (
      soon.length >= 6 &&
      soon.slice(0, 6).every((h) => h.chance !== null && h.chance < 30 && h.rain === 0)
    )
      return "Little rain expected over the next six hours.";
    return null;
  }
  const when =
    clock(localMinute(change.time)) + (localDate(change.time) === localDate(now) ? "" : " tomorrow");
  return (wet ? "Rain may ease around " : "Rain possible from ") + when + ".";
}

type Props = {
  data: Weather | null;
  tides: TideDay[];
  now: number;
  failed: boolean;
  saved: boolean;
  retry: () => void;
  focus: Focus;
  active: string;
  cursor: number;
  tideError: boolean;
};

export function Conditions({
  data,
  tides,
  now,
  failed,
  saved,
  retry,
  focus,
  active,
  cursor,
  tideError,
}: Props) {
  const today = localDate(now);
  const day = data?.days.find((d) => d.date === today);
  const current = data?.current && now - data.current.time < 60 * minute ? data.current : null;
  const hours = data?.hours.filter((h) => h.time + 60 * minute > now).slice(0, 24) ?? [];
  const activeTurn = currentWindow(tides, now);
  const next = activeTurn ?? nextTurn(tides, now);
  const when = next ? Date.parse(next.window?.start ?? next.isoTime) : now;
  const minutesLeft = Math.max(0, Math.ceil((when - now) / minute));
  const wait = [
    Math.floor(minutesLeft / 60) ? Math.floor(minutesLeft / 60) + "h" : "",
    minutesLeft % 60 ? (minutesLeft % 60) + "m" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const rain = current
    ? rainMessage(hours, now, (current.rain ?? 0) > 0 || (current.code ?? 0) >= 51)
    : null;
  return (
    <section className="conditions" id="conditions" aria-label="Current conditions">
      {saved && (
        <p className="notice" role="status">
          Saved forecast from {clock(localMinute(data!.meta.fetched))} SAST.{" "}
          <button onClick={retry}>Retry</button>
        </p>
      )}
      {current ? (
        <>
          <div className="now-line">
            <h2>{degrees(current.temperature)}</h2>
            <div>
              <p className="description">{condition(current.code, current.daylight !== false)}</p>
              <p>
                Feels like {degrees(current.feels)}{" "}
                {day && (
                  <>
                    {" "}
                    · H {degrees(day.max)} &nbsp; L {degrees(day.min)}
                  </>
                )}
              </p>
            </div>
            <Sky code={current.code} day={current.daylight !== false} size={48} />
          </div>
          <div className="summary">
            <p>
              <Icon name="rain" />
              <span>
                {rain ??
                  (hours.length && hours[0].time <= now
                    ? "Rain this hour " + percent(hours[0].chance)
                    : "Hourly rain forecast unavailable")}
              </span>
            </p>
            <p>
              <Icon name="wind" />
              <span>
                {compass(current.direction)} {speed(current.wind)} · Gusts {speed(current.gust)}
              </span>
            </p>
          </div>
        </>
      ) : (
        <div className="notice" role="status">
          {data || failed ? (
            <>
              Current weather unavailable. <button onClick={retry}>Retry</button>
            </>
          ) : (
            "Loading the forecast…"
          )}
        </div>
      )}
      <div className="summary">
        {next ? (
          <a
            href="#tides"
            onClick={() =>
              activeTurn ? focus(today, localMinute(now)) : focus(localDate(when), localMinute(when))
            }
          >
            <Icon name="tides" />
            <span>
              {activeTurn?.window ? (
                <>
                  Near {next.kind} water until {activeTurn.window.end.slice(11, 16)} (est.)
                </>
              ) : (
                <>
                  Est. {next.kind} tide {turnLabel(next, today)}
                  {localDate(when) === today ? "" : " tomorrow"} · in {wait}
                </>
              )}
            </span>
            <Icon name="next" size={16} />
          </a>
        ) : (
          <p>
            <Icon name="tides" />
            Tide estimates unavailable. <button onClick={retry}>Retry</button>
          </p>
        )}
      </div>
      {tideError && next && (
        <p className="notice">
          Using the previous tide table. <button onClick={retry}>Retry</button>
        </p>
      )}
      {(data || tides.length > 0) && (
        <details className="facts">
          <summary>
            {data ? "Weather details" : "Tide details"}
            {data && <span>Updated {clock(localMinute(data.meta.fetched))} SAST</span>}
            <Icon name="down" size={16} />
          </summary>
          {data && (
            <dl className="facts-grid">
              {[
                ["As of", current ? clock(localMinute(current.time)) : "–"],
                ["Humidity", percent(current?.humidity)],
                ["UV index", value(hours[0]?.uv, "", 1)],
                ["Cloud cover", percent(current?.cloud)],
                ["Pressure", value(current?.pressure, " hPa")],
                [
                  "Visibility",
                  hours[0]?.visibility != null ? value(hours[0].visibility / 1000, " km", 1) : "–",
                ],
              ].map(([name, v]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          )}
          <label className="row chart-time">
            Tide chart time · {dayLabel(active)}
            <input
              type="time"
              aria-controls="tides"
              value={clock(cursor)}
              onChange={(e) => {
                const at = e.currentTarget.valueAsNumber / minute;
                if (Number.isFinite(at)) focus(active, at);
              }}
            />
          </label>
        </details>
      )}
      <div id="hourly">
        <h3 className="eyebrow">Coming hours</h3>
        {hours.length ? (
          <div className="hours">
            {hours.map((h, i) => {
              const date = localDate(h.time);
              const m = localMinute(h.time);
              const label =
                i === 0 && h.time <= now ? "Now" : m === 0 ? dayLabel(date).split(" ")[0] : clock(m);
              return (
                <button
                  key={h.time}
                  aria-pressed={date === active && Math.floor(cursor / 60) === m / 60}
                  onClick={() => focus(date, label === "Now" ? localMinute(now) : m, true)}
                >
                  <span>{label}</span>
                  <Sky code={h.code} day={h.daylight !== false} />
                  <strong>{degrees(h.temperature)}</strong>
                  <span>
                    {percent(h.chance)}
                    <span className="sr">
                      {" "}
                      chance of rain, {condition(h.code, h.daylight !== false)}, {dayLabel(date)} at{" "}
                      {clock(m)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p>
            {data || failed ? (
              <>
                Hourly forecast unavailable. <button onClick={retry}>Retry</button>
              </>
            ) : (
              "Loading hours…"
            )}
          </p>
        )}
      </div>
    </section>
  );
}

export function ForecastList({
  days,
  today,
  active,
  choose,
}: {
  days: Day[];
  today: string;
  active: string;
  choose: (date: string) => void;
}) {
  const headingId = useId();
  const visible = days.filter((d) => start(d.date) < start(today) + 5 * dayMs);
  const values = visible.flatMap((d) => [d.min, d.max]).filter((v) => v !== null);
  const min = Math.min(...values);
  const range = Math.max(1, Math.max(...values) - min);
  return (
    <section className="outlook" aria-labelledby={headingId}>
      <div className="row">
        <h2 id={headingId}>Five days</h2>
        <a className="inline" href="#forecast">
          Compare <Icon name="arrow" size={16} />
        </a>
      </div>
      {visible.map((d) => (
        <button key={d.date} onClick={() => choose(d.date)} aria-pressed={d.date === active}>
          <span>
            {d.date === today
              ? "Today"
              : dayLabel(d.date).replace(",", "").split(" ").slice(0, 2).join(" ")}
          </span>
          <Sky code={d.code} />
          <span>{percent(d.chance)}</span>
          <span>{degrees(d.min)}</span>
          <span className="track">
            {d.min !== null && d.max !== null && (
              <i
                style={{
                  left: (100 * (d.min - min)) / range + "%",
                  width: (100 * (d.max - d.min)) / range + "%",
                }}
              />
            )}
          </span>
          <strong>{degrees(d.max)}</strong>
        </button>
      ))}
      <p className="hint">Peak rain chance · Low and high in °C</p>
    </section>
  );
}
