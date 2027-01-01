// South Africa has a single fixed offset throughout the forecast horizon.
export const minute = 60_000;
export const dayMs = 1440 * minute;
export const zone = "Africa/Johannesburg";
export const start = (date: string) => Date.parse(date + "T00:00:00+02:00");
export const localDate = (ms: number) => new Date(ms + 120 * minute).toISOString().slice(0, 10);
export const localMinute = (ms: number) => Math.floor((ms - start(localDate(ms))) / minute);
export function clock(n: number) {
  return [Math.floor(n / 60), n % 60].map((v) => String(v).padStart(2, "0")).join(":");
}
export function dayLabel(date: string, long = false) {
  return new Intl.DateTimeFormat("en-ZA", {
    weekday: long ? "long" : "short",
    day: "numeric",
    month: "short",
    timeZone: zone,
  }).format(start(date));
}
