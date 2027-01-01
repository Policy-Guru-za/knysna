import { expect, test } from "@playwright/test";
import { dayMs, localDate, minute, start } from "../../lib/time";
import { getKnysnaTides } from "../../lib/tides/service";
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
  await expect(page.locator(".columns")).toBeVisible();
  const turn = page.locator(".turns button").nth(1);
  await turn.click();
  await expect(turn).toHaveAttribute("aria-pressed", "true");
  const time = await page.locator(".time-controls strong").innerText();
  await page.getByRole("slider").press("ArrowRight");
  await expect(page.locator(".time-controls strong")).not.toHaveText(time);
  await page.getByRole("slider").press("Home");
  await expect(turn).toHaveAttribute("aria-pressed", "false");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test("keeps the day and reset controls in Tides, including on the last day", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".columns")).toBeVisible();
  await expect(page.locator("nav a")).toHaveText(["Now", "Hours", "Tides", "Days"]);
  await expect(page.locator("#plan, #landmarks")).toHaveCount(0);
  const section = page.locator("#tides");
  const day = section.getByRole("combobox", { name: "Forecast day" });
  const reset = section.getByRole("button", { name: "Back to now" });
  const today = await day.inputValue();
  await expect(day.locator("option")).toHaveCount(10);
  await day.selectOption({ index: 9 });
  await expect(section.locator(".turns button").first()).toBeVisible();
  await expect(section.locator(".time-controls strong")).toHaveText("12:00");
  await section.getByRole("button", { name: "Next hour" }).click();
  await expect(section.locator(".time-controls strong")).toHaveText("13:00");
  await reset.click();
  await expect(day).toHaveValue(today);
  const clock = (await page.locator("header p").innerText()).match(/(\d{2}:\d{2}) SAST/);
  await expect(section.locator(".time-controls strong")).toHaveText(clock![1]);
});

test("restores a shared comparison and opens the selected tide day", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Compare with" }).selectOption({ index: 2 });
  const chosen = await page.getByRole("combobox", { name: "Compare with" }).inputValue();
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Compare with" })).toHaveValue(chosen);
  await page
    .getByRole("button", { name: /View tides for/ })
    .last()
    .click();
  await expect(page.getByRole("combobox", { name: "Forecast day" })).toHaveValue(chosen);
  await expect(page.locator("#tides")).toBeFocused();
});

test("a weather outage preserves the local tide chart", async ({ page }) => {
  await page.route("**/api/weather/knysna", (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto("/");
  await expect(page.getByText("Current weather unavailable.", { exact: false })).toBeVisible();
  await expect(page.locator(".turns button").first()).toBeVisible();
});

test("follows a broad high across SAST midnight, then shows the next turn", async ({ page }) => {
  const first = start("2027-01-01");
  await page.clock.install({ time: first + 1395 * minute });
  await page.route("**/api/weather/knysna", (route) => route.fulfill({ status: 503, json: {} }));
  await page.route("**/api/tides/knysna", async (route) => {
    const now = await page.evaluate(() => Date.now());
    await route.fulfill({ json: getKnysnaTides(now) });
  });
  await page.goto("/");
  const summary = page.locator('.summary a[href="#tides"]');
  await expect(summary).toContainText("23:20–00:10");
  await summary.click();
  await expect(page.locator(".turns [aria-pressed=true]")).toContainText("overnight");
  await page.getByRole("button", { name: "Back to now" }).click();
  await page.clock.fastForward(35 * minute);
  await expect(summary).toContainText("Near high water until 00:10");
  await page.clock.fastForward(15 * minute);
  await expect(page.getByRole("combobox", { name: "Forecast day" })).toHaveValue("2027-01-02");
  await expect(page.locator(".turns button").first()).toContainText("Until 00:10");
  await expect(summary).toContainText("Near high water until 00:10");
  await page.clock.fastForward(10 * minute);
  await expect(summary).toContainText("low tide 05:26");
});
