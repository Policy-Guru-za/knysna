import type { Value } from "./types";

export function condition(code: Value, light = true) {
  if (code === null) return "Conditions unavailable";
  if (code === 0) return light ? "Sunny" : "Clear sky";
  if (code === 1) return light ? "Mostly sunny" : "Mainly clear";
  if (code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Fog";
  if (code < 60) return code === 51 ? "Light drizzle" : "Drizzle";
  if (code < 70) return code === 61 ? "Light rain" : code === 65 ? "Heavy rain" : "Rain";
  if (code < 80) return "Snow";
  if (code < 90) return code === 80 ? "Light showers" : "Showers";
  return "Thunderstorms";
}
export function value(n: Value | undefined, unit = "", decimals = 0) {
  return n == null || !Number.isFinite(n) ? "–" : n.toFixed(decimals) + unit;
}
export const degrees = (n?: Value) => value(n, "°");
export const percent = (n?: Value) => value(n, "%");
export const speed = (n?: Value) => value(n, " km/h");

export function compass(angle: Value) {
  return angle === null
    ? ""
    : "N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW".split(" ")[Math.round(angle / 22.5) % 16];
}
