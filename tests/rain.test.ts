import { expect, it } from "vitest";
import { minute, start } from "@/lib/time";
import { rainMessage } from "@/lib/weather/rain";

const midnight = start("2027-01-02");
const at = (h: number) => midnight + h * 60 * minute;
function dry() {
  return Array.from({ length: 48 }, (_, i) => ({
    time: at(i),
    chance: 0 as number | null,
    rain: 0 as number | null,
  }));
}
it("uses the entire dry SAST day, even if tomorrow has rain", () => {
  const hours = dry();
  hours[24].chance = 80;
  for (const h of [0, 12.5, 23.99])
    expect(rainMessage(hours, at(h), false)).toBe("No rain expected today.");
  expect(rainMessage(hours, at(24), false)).not.toBe("No rain expected today.");
});
it("never implies a dry day from gaps, unknowns, current rain, or traces", () => {
  const hours = dry();
  expect(rainMessage(hours, at(12), true)).not.toContain("No rain");
  expect(rainMessage(hours.slice(1), at(12), false)).toBe("No rain expected in the next six hours.");
  hours[16].chance = null;
  expect(rainMessage(hours, at(12), false)).toBeNull();
  hours[16].chance = 0;
  hours[16].rain = 0.1;
  expect(rainMessage(hours, at(12), false)).toBeNull();
  hours[16].rain = null;
  expect(rainMessage(hours, at(12), false)).toBeNull();
});
it("distinguishes small chances, the current hour and a later wet spell", () => {
  const hours = dry();
  hours[12].chance = 8;
  expect(rainMessage(hours, at(12.5), false)).toBe("Up to 8% chance of rain in the next six hours.");
  hours[18].chance = 20;
  expect(rainMessage(hours, at(12.5), false)).toContain("20%");
  hours[20].chance = 60;
  expect(rainMessage(hours, at(12.5), false)).toBe("Rain possible from 20:00.");
  expect(rainMessage(hours, at(20.5), true)).toBe("Rain may ease around 21:00.");
});
