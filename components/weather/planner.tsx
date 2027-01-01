import { useState } from "react";
import { clock, dayLabel, localDate } from "@/lib/time";
import { activities, plan, type Activity, type Window } from "@/lib/weather/planner";
import { degrees, percent, speed, value } from "@/lib/weather/format";
import type { Day, Hour } from "@/lib/weather/types";
import { Icon } from "./icons";

type Props = {
  day: Day;
  hours: Hour[];
  now: number;
  days: Day[];
  change: (date: string) => void;
  inspect: (from: number, until: number) => void;
};

function suggestion(w: Window) {
  return (
    <>
      {clock(w.from)}–{clock(w.until)}
    </>
  );
}
export function Planner({ day, hours, now, days, change, inspect }: Props) {
  const [activity, setActivity] = useState<Activity>("walk");
  const [duration, setDuration] = useState(2);
  const options = plan(day, hours, now, activity, duration);
  const best = options[0];
  const other = best && options.find((w) => w.fits && (w.until <= best.from || w.from >= best.until));
  const pref = activities[activity];
  const next =
    !best?.fits &&
    days.find((d) => d.date > day.date && plan(d, hours, now, activity, duration)[0]?.fits);
  return (
    <div className="planner">
      <div>
        <h2 id="plan-title">Time outside</h2>
        <div role="group" aria-label="Activity" className="choice">
          {(Object.keys(activities) as Activity[]).map((a) => (
            <button key={a} aria-pressed={a === activity} onClick={() => setActivity(a)}>
              {activities[a].label}
            </button>
          ))}
        </div>
        <div className="selectors">
          <label>
            Day
            <select value={day.date} onChange={(e) => change(e.target.value)}>
              {days.map((d) => (
                <option key={d.date} value={d.date}>
                  {d.date === localDate(now) ? "Today" : dayLabel(d.date)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Duration
            <select value={duration} onChange={(e) => setDuration(+e.target.value)}>
              {[1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {n} hour{n !== 1 ? "s" : ""}
                </option>
              ))}
            </select>
          </label>
        </div>
        <details>
          <summary>
            How times are chosen <Icon name="down" size={16} />
          </summary>
          <p>
            We check every full hour in daylight{activity === "lunch" ? " between 11:00 and 16:00" : ""}
            . Each hour needs a rain chance of 35% or less and gusts up to {pref.gust} km/h. We allow up
            to 0.5 mm over the outing. We skip missing hours and forecast thunderstorms.
          </p>
          <p>
            We favour less rain, lighter gusts and temperatures near 15–26°C. These are comfort
            preferences for Knysna. Check local warnings separately.
          </p>
        </details>
      </div>
      <div className="plan-answer" aria-live="polite">
        <p className="eyebrow">
          {pref.place} · {dayLabel(day.date)}
        </p>
        {best?.fits ? (
          <>
            <button className="pick" onClick={() => inspect(best.from, best.until)}>
              {suggestion(best)} <Icon name="arrow" size={26} />
            </button>
            <p>
              Up to {percent(best.chance)} chance of rain each hour and gusts to {speed(best.gust)}.
              Expect{" "}
              {degrees(best.low) === degrees(best.high)
                ? "around " + degrees(best.low)
                : degrees(best.low) + " to " + degrees(best.high)}
              .
            </p>
            {other ? (
              <button className="alternative" onClick={() => inspect(other.from, other.until)}>
                Also {suggestion(other)} · {percent(other.chance)} rain · {speed(other.gust)} gusts{" "}
                <Icon name="next" size={16} />
              </button>
            ) : null}
          </>
        ) : (
          <>
            <h3>No matching time</h3>
            {best ? (
              <p>
                Closest is {suggestion(best)}.{" "}
                {best.gust > pref.gust && <>Gusts reach {speed(best.gust)}. </>}
                {best.chance > 35 && <>Rain chance reaches {percent(best.chance)}. </>}
                {best.rain > 0.5 && <>Expect {value(best.rain, " mm", 1)} of rain.</>}
              </p>
            ) : (
              <p>No complete {duration}-hour daylight window is available with these forecasts.</p>
            )}
            {next && (
              <button className="alternative" onClick={() => change(next.date)}>
                Try {dayLabel(next.date)} <Icon name="arrow" size={16} />
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
