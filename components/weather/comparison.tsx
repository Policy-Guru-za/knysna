import { useState, type ReactNode } from "react";
import { clock, dayLabel } from "@/lib/time";
import { turnLabel, turnsOn, type TideDay } from "@/lib/tides/types";
import type { Day, Value } from "@/lib/weather/types";
import { condition, degrees, percent, speed, value } from "@/lib/weather/format";
import { Icon, Sky } from "./icons";
import { ForecastList } from "./overview";

type Props = {
  days: Day[];
  tides: TideDay[];
  first: Day;
  second: Day;
  today: string;
  choose: (a: string, b: string) => void;
  open: (day: string) => void;
  expired: boolean;
};
function Scale({ from, to, min, max }: { from: Value; to: Value; min: number; max: number }) {
  return (
    <span className="track">
      {from !== null && to !== null && (
        <i
          style={{
            left: (100 * (from - min)) / (max - min) + "%",
            width: (100 * (to - from)) / (max - min) + "%",
          }}
        />
      )}
    </span>
  );
}

export function Comparison({ days, tides, first, second, today, choose, open, expired }: Props) {
  const [status, setStatus] = useState("");
  const low = Math.min(...days.map((d) => d.min ?? Infinity));
  const high = Math.max(low + 1, ...days.map((d) => d.max ?? -Infinity));
  const maxWind = Math.max(1, ...days.map((d) => d.wind ?? 0));
  const delta =
    first.wind != null && second.wind != null ? Math.round(second.wind) - Math.round(first.wind) : null;
  const summary =
    delta === null
      ? "Peak wind unavailable"
      : delta === 0
        ? "Same peak wind both days"
        : "Peak wind is " +
          Math.abs(delta) +
          " km/h " +
          (delta > 0 ? "higher" : "lower") +
          " on " +
          dayLabel(second.date);
  async function copy() {
    try {
      const link = new URL(location.href);
      link.searchParams.set("base", first.date);
      link.searchParams.set("day", second.date);
      link.hash = "forecast";
      if (location.href !== link.href) window.history.replaceState(null, "", link);
      await navigator.clipboard.writeText(link.href);
      setStatus("Link copied");
    } catch {
      setStatus("Use Share in your browser");
    }
    window.setTimeout(() => setStatus(""), 3500);
  }
  const select = (date: string) => choose(date === first.date ? second.date : first.date, date);
  const pair = [first, second];
  const pairTides = pair.map((day) => tides.find((t) => t.isoDate === day.date));
  const time = (v: Value) => (v === null ? "–" : clock(v));
  function metric(label: string, reading: (day: Day, tide?: TideDay) => ReactNode) {
    return (
      <tr>
        {pair.map((day, i) => (
          <td key={i}>
            <dl>
              <dt>{label}</dt>
              <dd>{reading(day, pairTides[i])}</dd>
            </dl>
          </td>
        ))}
      </tr>
    );
  }
  return (
    <div className="compare">
      <ForecastList days={days} today={today} active={second.date} choose={select} />
      <div>
        <div className="row">
          <h2 id="compare-title">Compare days</h2>
          <button className="inline" onClick={copy}>
            Copy link <Icon name="link" size={16} />
          </button>
        </div>
        <div role="status">{status}</div>
        {expired && (
          <p className="notice">
            That comparison is outside the available forecast. Showing the next available days.
          </p>
        )}
        <p className="difference">{summary}</p>
        <table className="columns" aria-labelledby="compare-title">
          <thead>
            <tr>
              <td>
                <label htmlFor="reference-day">Reference</label>
              </td>
              <td>
                <label htmlFor="compare-day">Compare with</label>
              </td>
            </tr>
            <tr>
              {pair.map((d, i) => (
                <th scope="col" key={i}>
                  <select
                    id={i ? "compare-day" : "reference-day"}
                    value={d.date}
                    onChange={(e) =>
                      i
                        ? select(e.target.value)
                        : choose(
                            e.target.value,
                            e.target.value === second.date ? first.date : second.date,
                          )
                    }
                  >
                    {days.map((opt) => (
                      <option key={opt.date} value={opt.date}>
                        {dayLabel(opt.date)}
                      </option>
                    ))}
                  </select>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              {pair.map((d, i) => (
                <td key={i}>
                  <p className="sky">
                    <Sky code={d.code} />
                    {condition(d.code)}
                  </p>
                </td>
              ))}
            </tr>
            {metric("Low to high", (d) => (
              <>
                {degrees(d.min)} – {degrees(d.max)}
                <Scale from={d.min} to={d.max} min={low} max={high} />
              </>
            ))}
            {metric("Peak wind", (d) => (
              <>
                {speed(d.wind)}
                <Scale from={0} to={d.wind} min={0} max={maxWind} />
              </>
            ))}
            {metric("Gusts", (d) => speed(d.gust))}
            {metric("Peak rain chance", (d) => percent(d.chance))}
            {metric("Total rain", (d) => value(d.rain, " mm", 1))}
            {metric("Daylight", (d) => (
              <>
                {time(d.sunrise)} – {time(d.sunset)}
              </>
            ))}
            {metric("Est. highs at the Heads", (d, tide) =>
              tide
                ? turnsOn(tide)
                    .filter((e) => e.kind === "high")
                    .map((e) => (
                      <span className="high-time" key={e.isoTime}>
                        {turnLabel(e, d.date)}
                        {e.window && e.window.end.slice(0, 10) > d.date ? " overnight" : ""}
                      </span>
                    ))
                : "Unavailable",
            )}
            {metric("Est. tide range", (_, tide) => value(tide?.rangeM, " m", 2))}
            <tr>
              {pair.map((d, i) => (
                <td key={i}>
                  <button
                    className="inline"
                    onClick={() => open(d.date)}
                    aria-label={"View tides for " + dayLabel(d.date)}
                  >
                    View tides <Icon name="arrow" size={16} />
                  </button>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
