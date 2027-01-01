import { useId, useRef } from "react";
import { clock, dayLabel, localMinute } from "@/lib/time";
import { level, plotWindow, turnLabel, turnsOn, type TideDay } from "@/lib/tides/types";
import { degrees, percent, speed, compass, value } from "@/lib/weather/format";
import type { Day, Hour } from "@/lib/weather/types";
import { Icon } from "./icons";

type Props = {
  date: string;
  tide?: TideDay;
  day?: Day;
  hours: Hour[];
  cursor: number;
  select: (time: number) => void;
  reset: () => void;
  dates: string[];
  today: string;
  changeDay: (date: string) => void;
};
function eventTime(n?: number | null) {
  return n == null ? "–" : clock(n);
}
function heightLabel(n: number) {
  return (n > 0 ? "+" : "") + value(n, " m", 2);
}

function Plot({ tide, day, hours, cursor, select, hour }: Props & { hour?: Hour }) {
  const key = useId();
  const drag = useRef<{ x: number; y: number } | null>(null);
  const x = (m: number) => (100 * m) / 1440 + "%";
  const points = tide?.levels.map((v, i) => i * 10 + "," + (60 - v * 45)).join(" ");
  const daylight = day?.sunrise != null && day.sunset != null;
  const move = (clientX: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    select(Math.round(((clientX - r.left) / r.width) * 1440));
  };
  const height = tide ? level(tide, cursor) : null;
  const tideText = height === null ? "–" : heightLabel(height);
  const rainText = percent(hour?.chance);
  const info = [
    clock(cursor),
    height === null ? "tide unavailable" : "estimated tide " + tideText,
    hour && degrees(hour.temperature),
    hour?.chance == null ? "rain chance unavailable" : "rain chance " + rainText,
    hour && "wind " + speed(hour.wind),
    hour && "gusts " + speed(hour.gust),
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <div className="time-controls">
      <div className="hour-steps">
        <button
          aria-label="−1 h, Previous hour"
          disabled={cursor === 0}
          onClick={() => select(cursor - 60)}
        >
          <Icon name="prev" size={16} /> −1 h
        </button>
        <span>Tap or drag the chart</span>
        <button
          aria-label="+1 h, Next hour"
          disabled={cursor === 1439}
          onClick={() => select(cursor + 60)}
        >
          +1 h <Icon name="next" size={16} />
        </button>
      </div>
      <div
        className="plot"
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          drag.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
          if (e.pointerType === "mouse") move(e.clientX, e.currentTarget);
        }}
        onPointerMove={(e) => {
          if (!e.isPrimary || !drag.current) return;
          const dx = Math.abs(e.clientX - drag.current.x),
            dy = Math.abs(e.clientY - drag.current.y);
          if (dy > dx && dy > 6) {
            drag.current = null;
            return;
          }
          if (dx > 5) move(e.clientX, e.currentTarget);
        }}
        onPointerUp={(e) => {
          if (e.isPrimary && drag.current) move(e.clientX, e.currentTarget);
          drag.current = null;
        }}
        onPointerCancel={() => (drag.current = null)}
      >
        <input
          aria-label="Time on the tide chart"
          aria-valuetext={info}
          type="range"
          min="0"
          max="1439"
          step="1"
          value={cursor}
          onChange={(e) => select(+e.target.value)}
          onKeyDown={(e) => {
            if (["ArrowLeft", "ArrowDown", "ArrowUp", "ArrowRight"].includes(e.key)) {
              e.preventDefault();
              select(cursor + (["ArrowDown", "ArrowLeft"].includes(e.key) ? -60 : 60));
            }
          }}
        />
        <dl
          className="chart-readout"
          aria-live="polite"
          aria-atomic="true"
          style={{ left: "clamp(0px, " + x(cursor) + " - var(--width) / 2, 100% - var(--width))" }}
        >
          <div>
            <dt>Time</dt>
            <dd>
              <strong>{clock(cursor)}</strong>
            </dd>
          </div>
          <div>
            <dt>Est. tide</dt>
            <dd>{tideText}</dd>
          </div>
          <div>
            <dt>Rain chance</dt>
            <dd>{rainText}</dd>
          </div>
        </dl>
        <div className="graph">
          <svg viewBox="0 0 1440 178" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id={key} x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="var(--water)" stopOpacity=".52" />
                <stop offset="1" stopColor="var(--water)" stopOpacity=".04" />
              </linearGradient>
            </defs>
            {daylight && (
              <rect
                x={day.sunrise!}
                width={day.sunset! - day.sunrise!}
                height={178}
                fill="var(--sun)"
                opacity=".10"
              />
            )}
            {tide &&
              turnsOn(tide).map((event) => {
                const range = plotWindow(tide, event);
                return (
                  range && (
                    <g
                      key={event.isoTime}
                      transform={"translate(" + range.from + " 0)"}
                      fill="var(--water)"
                    >
                      <rect width={range.to - range.from} height={120} opacity=".23" />
                      <rect width={range.to - range.from} height={3} />
                    </g>
                  )
                );
              })}
            {[360, 720, 1080].map((m) => (
              <path
                key={m}
                d={"M" + m + " 0v178"}
                stroke="var(--pale)"
                opacity=".28"
                strokeDasharray="2 5"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {[60, 120, 154].map((h) => (
              <path
                key={h}
                d={"M0 " + h + "h1440"}
                stroke="var(--pale)"
                opacity=".25"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {points && (
              <>
                <polygon fill={"url(#" + key + ")"} points={"0,120 " + points + " 1440,120"} />
                <polyline
                  points={points}
                  stroke="var(--water)"
                  strokeWidth="2.5"
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                />
              </>
            )}
            {hours.map(
              (h) =>
                h.chance != null && (
                  <rect
                    key={h.time}
                    x={localMinute(h.time) + 7}
                    y={154 - h.chance * 0.29}
                    width="46"
                    height={h.chance * 0.29}
                    fill={h === hour ? "var(--sun)" : "var(--pale)"}
                  />
                ),
            )}
          </svg>
          {tide?.events.map((e) => (
            <i
              key={e.isoTime}
              className="dot"
              style={{ left: x(e.minutes), top: 60 - e.heightM * 45 }}
            />
          ))}
          {!tide && <p className="missing">No tide estimates for this day</p>}
          <div className="arrows" aria-hidden="true">
            {hours
              .filter((h) => localMinute(h.time) % 180 === 60)
              .map((h) => (
                <span
                  key={h.time}
                  style={{
                    left: x(localMinute(h.time) + 30),
                    transform: "rotate(" + ((h.direction ?? 0) + 90) + "deg)",
                  }}
                >
                  {h.direction !== null && <Icon name="arrow" size={16} />}
                </span>
              ))}
          </div>
          <div className="cursor" style={{ left: x(cursor) }} aria-hidden="true">
            {height !== null && <i className="dot" style={{ top: 60 - height * 45 }} />}
          </div>
        </div>
      </div>
      <div className="axis" aria-hidden="true">
        {["00", "06", "12", "18", "24"].map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
      <p className="key">
        {[tide && "Tide in metres", hours.length > 0 && "Rain chance · Wind direction"]
          .filter(Boolean)
          .join(" · ")}
      </p>
    </div>
  );
}

export function Timeline(props: Props) {
  const { day, tide, cursor, hours, select, date, today, dates, changeDay } = props;
  const turns = tide ? turnsOn(tide) : [];
  const sun =
    day?.sunrise != null && day.sunset != null
      ? cursor >= day.sunrise && cursor < day.sunset
        ? "Daylight"
        : "Night"
      : null;
  const h = hours.find((h) => localMinute(h.time) === Math.floor(cursor / 60) * 60);
  return (
    <section id="tides" className="lagoon" aria-labelledby="chart-title" tabIndex={-1}>
      <div className="row tide-header">
        <div>
          <h2 id="chart-title">Tides at the Heads</h2>
          <p>Estimate from past lagoon gauge readings</p>
        </div>
        <div className="day-picker">
          <label>
            Forecast day
            <select value={date} onChange={(e) => changeDay(e.target.value)}>
              {dates.map((d) => (
                <option key={d} value={d}>
                  {d === today ? "Today" : dayLabel(d)}
                </option>
              ))}
            </select>
          </label>
          <button className="inline" onClick={props.reset}>
            <Icon name="hours" size={16} /> Back to now
          </button>
        </div>
      </div>
      <div className="timeline">
        <div className="chart">
          <Plot {...props} hour={h} />
          {day && (
            <div className="sunline">
              <span>Sunrise {eventTime(day.sunrise)}</span>
              {sun && <span>{sun}</span>}
              <span>Sunset {eventTime(day.sunset)}</span>
            </div>
          )}
        </div>
        <div className="readings">
          {h ? (
            <dl>
              <div>
                <dt>Air</dt>
                <dd>{degrees(h.temperature)}</dd>
              </div>
              <div>
                <dt>Rainfall</dt>
                <dd>{value(h.rain, " mm", 1)}</dd>
              </div>
              <div>
                <dt>Wind {compass(h.direction)}</dt>
                <dd>{speed(h.wind)}</dd>
              </div>
              <div>
                <dt>Gusts</dt>
                <dd>{speed(h.gust)}</dd>
              </div>
            </dl>
          ) : (
            <p className="no-hour">No weather data for this hour.</p>
          )}
        </div>
      </div>
      {tide && (
        <div className="turns">
          {turns.map((event) => {
            const range = plotWindow(tide, event);
            const time = range?.from ?? event.minutes;
            const selected = range ? cursor >= range.from && cursor <= range.to : cursor === time;
            const overnight = event.window && event.window.end.slice(0, 10) > date;
            return (
              <button
                key={event.isoTime}
                className={event.window ? "broad" : undefined}
                onClick={() => select(time)}
                aria-pressed={selected}
              >
                <span>
                  {event.kind === "high" ? "High" : "Low"}
                  {overnight && " · overnight"}
                </span>
                <strong>{turnLabel(event, date)}</strong>
                <span>{heightLabel(event.heightM)}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
