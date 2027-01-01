import { expect, test } from "@playwright/test";
import { dayMs, localDate, start } from "../../lib/time";
import { normalize } from "../../lib/weather/normalize";
import { forecast } from "../fixtures/weather";

test.beforeEach(async ({ page }) => {
  const now = Date.now();
  const first = start(localDate(now));
  const days = [0, 1, 2].map((i) => localDate(first + dayMs * i));
  const fixture = forecast();
  const data = days.map((date) =>
    normalize(
      JSON.parse(JSON.stringify(fixture).replaceAll("2027-01-01", date)),
      start(date) + 36000000,
    ),
  );
  await page.route("**/api/weather/knysna", (route) =>
    route.fulfill({
      json: {
        meta: { ...data[0].meta, fetched: now },
        current: { ...data[0].current, time: now },
        days: data.flatMap((d) => d.days),
        hours: data.flatMap((d) => d.hours),
      },
    }),
  );
});

test("selects a turn and navigates the shared chart with a keyboard", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Knysna", exact: true })).toBeVisible();
  const turn = page.locator(".turns button").nth(1);
  await turn.click();
  const time = await turn.locator("strong").innerText();
  await expect(page.locator(".time-controls strong")).toHaveText(time);
  await page.getByRole("slider").press("ArrowRight");
  await expect(page.locator(".time-controls strong")).not.toHaveText(time);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test("opens the planned hours and restores a shared comparison", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Day", exact: true }).selectOption({ index: 1 });
  await page.locator(".pick").click();
  await expect(page.locator(".selected-window")).toContainText("Outing highlighted");
  await page.getByRole("combobox", { name: "Compare with" }).selectOption({ index: 2 });
  const chosen = await page.getByRole("combobox", { name: "Compare with" }).inputValue();
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Compare with" })).toHaveValue(chosen);
});

test("a weather outage preserves the local tide chart", async ({ page }) => {
  await page.route("**/api/weather/knysna", (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto("/");
  await expect(page.getByText("Current weather unavailable.", { exact: false })).toBeVisible();
  await expect(page.locator(".turns button").first()).toBeVisible();
});
