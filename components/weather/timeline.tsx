import { useId, useRef } from "react";
import { clock, dayLabel, localMinute } from "@/lib/time";
import { level, type TideDay } from "@/lib/tides/types";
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
  now?: number;
  interval?: [number, number];
};
function eventTime(n?: number | null) {
  return n == null ? "–" : clock(n);
}
function heightLabel(n: number) {
  return (n > 0 ? "+" : "") + value(n, " m", 2);
}

function Plot({ tide, day, hours, cursor, select, interval }: Props) {
  const key = useId();
  const drag = useRef<{ x: number; y: number } | null>(null);
  const x = (m: number) => (100 * m) / 1440 + "%";
  const points = tide?.levels.map((v, i) => i * 10 + "," + (60 - v * 45)).join(" ");
  const daylight = day?.sunrise != null && day.sunset != null;
  const move = (clientX: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    select(Math.max(0, Math.min(1439, Math.round(((clientX - r.left) / r.width) * 96) * 15)));
  };
  const hour = hours.find((h) => Math.floor(localMinute(h.time) / 60) === Math.floor(cursor / 60));
  const info = [
    clock(cursor),
    tide && heightLabel(level(tide, cursor)),
    hour && degrees(hour.temperature),
    hour && "rain " + percent(hour.chance),
    hour && "wind " + speed(hour.wind),
    hour && "gusts " + speed(hour.gust),
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <div>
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
          aria-label="Time on the lagoon timeline"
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
          {interval && (
            <rect
              x={interval[0]}
              width={interval[1] - interval[0]}
              height={178}
              fill="var(--sun)"
              opacity=".28"
            />
          )}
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
                  fill="var(--pale)"
                />
              ),
          )}
        </svg>
        {tide?.events.map((e) => (
          <i key={e.isoTime} className="dot" style={{ left: x(e.minutes), top: 60 - e.heightM * 45 }} />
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
          {tide && <i className="dot" style={{ top: 60 - level(tide, cursor) * 45 }} />}
        </div>
      </div>
      <div className="axis" aria-hidden="true">
        {["00", "06", "12", "18", "24"].map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
      <p className="key">Tide in metres · Rain chance · Wind direction</p>
    </div>
  );
}

export function Timeline(props: Props) {
  const { day, tide, cursor, hours, select, date, now, interval } = props;
  const h = hours.find((h) => localMinute(h.time) === Math.floor(cursor / 60) * 60);
  const sun =
    day?.sunrise != null && day.sunset != null
      ? cursor >= day.sunrise && cursor < day.sunset
        ? "Daylight"
        : "Night"
      : "";
  return (
    <section id="tides" className="lagoon" aria-labelledby="chart-title" tabIndex={-1}>
      <div className="row">
        <h2 id="chart-title">Lagoon timeline</h2>
        <span>{dayLabel(date)}</span>
      </div>
      <div className="timeline">
        <div className="readings">
          <div className="time-controls">
            <button
              aria-label="Previous hour"
              disabled={cursor === 0}
              onClick={() => select(cursor - 60)}
            >
              <Icon name="prev" />
            </button>
            <strong>{clock(cursor)}</strong>
            <button
              aria-label="Next hour"
              disabled={cursor === 1439}
              onClick={() => select(cursor + 60)}
            >
              <Icon name="next" />
            </button>
            <span>{sun}</span>
            {now != null && <button onClick={props.reset}>Now</button>}
          </div>
          <dl>
            <div>
              <dt>Est. tide</dt>
              <dd>{tide ? heightLabel(level(tide, cursor)) : "–"}</dd>
            </div>
            <div>
              <dt>Air</dt>
              <dd>{degrees(h?.temperature)}</dd>
            </div>
            <div>
              <dt>Rain</dt>
              <dd>{percent(h?.chance)}</dd>
            </div>
            <div>
              <dt>Rainfall</dt>
              <dd>{value(h?.rain, " mm", 1)}</dd>
            </div>
            <div>
              <dt>Wind {h && compass(h.direction)}</dt>
              <dd>{speed(h?.wind)}</dd>
            </div>
            <div>
              <dt>Gusts</dt>
              <dd>{speed(h?.gust)}</dd>
            </div>
          </dl>
        </div>
        <div className="chart">
          <Plot {...props} />
          <div className="sunline">
            <span>Sunrise {eventTime(day?.sunrise)}</span>
            <span>Sunset {eventTime(day?.sunset)}</span>
          </div>
        </div>
      </div>
      {interval && (
        <p className="selected-window">
          Outing highlighted from {clock(interval[0])} to {clock(interval[1])}
        </p>
      )}
      {tide && (
        <div className="turns">
          {tide.events.map((e) => (
            <button
              key={e.isoTime}
              onClick={() => select(e.minutes)}
              aria-pressed={cursor === e.minutes}
            >
              <span>{e.kind === "high" ? "High" : "Low"}</span>
              <strong>{e.timeLabel}</strong>
              <span>{heightLabel(e.heightM)}</span>
            </button>
          ))}
        </div>
      )}
      <p className="chart-note">
        Heights are relative to the lagoon’s mean level. Allow for timing differences of 30 minutes or
        more. Do not use for navigation.
      </p>
    </section>
  );
}
