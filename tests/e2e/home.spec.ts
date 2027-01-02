import { expect, test } from "@playwright/test";
import { dayMs, localDate, minute, start } from "../../lib/time";
import { getKnysnaTides } from "../../lib/tides/service";
import { normalize } from "../../lib/weather/normalize";
import { outlook } from "../../lib/weather/pressure";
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

test("only a horizontal drag changes the chart by pointer", async ({ page, hasTouch }) => {
  await page.goto("/");
  await expect(page.locator(".columns")).toBeVisible();
  const section = page.locator("#tides");
  const time = section.locator(".chart-readout strong");
  await expect(section.locator("button, select")).toHaveCount(0);
  await expect(section).not.toContainText("Tap or drag");
  await page.locator("#tides").getByRole("slider").press("Home");
  await expect(time).toHaveText("00:00");
  await section.locator(".turns li").nth(1).click();
  const graph = section.locator(".graph");
  await graph.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const box = (await graph.boundingBox())!;
  const y = box.y + box.height / 2;
  const x = (fraction: number) => box.x + box.width * fraction;
  if (hasTouch) {
    await page.touchscreen.tap(x(0.25), y);
    await expect(time).toHaveText("00:00");
    const client = await page.context().newCDPSession(page);
    await client.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: x(0.25), y }],
    });
    for (const fraction of [0.3, 0.4, 0.5]) {
      await client.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x(fraction), y }],
      });
    }
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await client.detach();
  } else {
    await page.mouse.click(x(0.25), y);
    await expect(time).toHaveText("00:00");
    await page.mouse.down();
    await page.mouse.move(x(0.5), y, { steps: 4 });
    await page.mouse.up();
  }
  await expect(time).toHaveText("12:00");
  await expect(section.locator(".chart-readout dd").last()).toHaveText("15%");
  await expect(section.locator(".chart-readout dd").nth(1)).toContainText(" m");
});

test("keeps keyboard and accessible time selection without a chart toolbar", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".columns")).toBeVisible();
  await expect(page.locator("nav a")).toHaveText(["Now", "Hours", "Tides", "Days"]);
  await expect(page.locator("#plan, #landmarks")).toHaveCount(0);
  const time = page.locator(".chart-readout strong");
  const slider = page.locator("#tides").getByRole("slider");
  await slider.press("Home");
  await slider.press("ArrowRight");
  await expect(time).toHaveText("01:00");
  await expect(slider).toHaveAttribute("aria-valuetext", /01:00, estimated tide/);
  await page.locator(".facts summary").click();
  await page.getByLabel(/Tide chart time/).fill("14:35");
  await expect(time).toHaveText("14:35");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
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
  await expect(page.locator("#tides time")).toHaveAttribute("datetime", chosen);
  await expect(page.locator(".chart-readout strong")).toHaveText("12:00");
  await expect(page.locator("#tides")).toBeFocused();
});

test("a weather outage preserves the local tide chart", async ({ page }) => {
  await page.route("**/api/weather/knysna", (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto("/");
  await expect(page.getByText("Current weather unavailable.", { exact: false })).toBeVisible();
  await expect(page.locator(".turns li").first()).toBeVisible();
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
  await expect(page.locator(".turns strong").last()).toHaveText("23:45");
  await expect(page.locator(".turns li[aria-current]")).toHaveCount(0);
  await page.clock.fastForward(35 * minute);
  await expect(summary).toContainText("Near high water until 00:10");
  await page.clock.fastForward(15 * minute);
  await expect(page.locator("#tides time")).toHaveAttribute("datetime", "2027-01-02");
  await expect(page.locator(".turns strong")).toHaveText(["05:26", "12:13", "19:01"]);
  await expect(page.locator(".turns li span:first-child")).toHaveText(["Low", "High", "Low"]);
  await expect(summary).toContainText("Near high water until 00:10");
  await page.clock.fastForward(10 * minute);
  await expect(summary).toContainText("low tide 05:26");
});

test("Home Screen launches and resumes at the top, with working in-app links", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
  await page.goto("/?base=2027-01-01#tides");
  await expect(page.locator(".columns")).toBeVisible();
  await expect(page).toHaveURL(/\/?\?base=2027-01-01$/);
  const scroll = () => page.evaluate(() => scrollY);
  expect(await scroll()).toBe(0);
  await expect(page.locator("#tides")).not.toBeFocused();
  await page.locator('nav a[href="#tides"]').click();
  await expect.poll(scroll).toBeGreaterThan(100);
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })),
  );
  await expect.poll(scroll).toBe(0);
  await expect(page.locator("#tides")).not.toBeFocused();
  await page.locator('nav a[href="#tides"]').click();
  await expect.poll(scroll).toBeGreaterThan(100);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect.poll(scroll).toBe(0);
  await expect(page.locator("#tides")).not.toBeFocused();
});
test("ordinary browser links can still open the tide chart", async ({ page }) => {
  await page.goto("/#tides");
  await expect(page.locator(".columns")).toBeVisible();
  await expect(page.locator("#tides")).toBeInViewport();
  await expect(page).toHaveURL(/#tides$/);
});

test("pressure keeps today's outlook during a drag and ignores a superseded AI response", async ({
  page,
  hasTouch,
}) => {
  const now = Date.now();
  const end = Math.floor(now / 3600000) * 3600000;
  const rows = Array.from({ length: 89 }, (_, i) => ({
    time: end + (i - 75) * 3600000,
    pressure: 1020 - (i - 75) * 0.3,
    temperature: 20,
    wind: 10,
    feels: 20,
    direction: 90,
    humidity: 65,
    cloud: 0,
    daylight: true,
    uv: 0,
    visibility: 10000,
    gust: 44,
    rain: 0,
    chance: 0,
    code: 0,
  }));
  const data = {
    meta: { source: "Open-Meteo" as const, timeZone: "Africa/Johannesburg", fetched: now },
    history: rows.slice(0, 75),
    hours: rows.slice(75),
    current: { ...rows[75], time: now },
    days: [],
  };
  await page.route("**/api/weather/knysna", (route) => route.fulfill({ json: data }));
  await page.route("**/api/weather/outlook", (route) =>
    route.fulfill({
      json: {
        key: "yesterday",
        engine: "gpt-6.3-astra",
        reasoning: "medium",
        trend: "mixed",
        title: "Mixed outlook",
        generatedAt: now,
        text: "Obsolete analysis",
      },
    }),
  );
  await page.goto("/");
  const section = page.locator("#pressure");
  await expect(section).toContainText("AI analysis of pressure conditions is currently unavailable.");
  const slider = section.getByRole("slider");
  await slider.press("Home");
  await expect(slider).toHaveAttribute("aria-valuetext", /1041.6 hPa/);
  await expect(section).toContainText("Peak gusts");
  await expect(section).not.toContainText("Obsolete analysis");
  await expect(section.locator("h3")).toHaveCount(0);
  await expect(section).toContainText("AI analysis of pressure conditions is currently unavailable.");
  await slider.press("End");
  await expect(section).toContainText("Past 72 hours");
  if (hasTouch) {
    await slider.evaluate((el) => el.scrollIntoView({ block: "center" }));
    const r = (await slider.boundingBox())!;
    const client = await page.context().newCDPSession(page);
    for (const dy of [0, 20, 40, 60]) {
      await client.send("Input.dispatchTouchEvent", {
        type: dy ? "touchMove" : "touchStart",
        touchPoints: [{ x: r.x + r.width / 3, y: r.y + r.height / 2 - dy }],
      });
    }
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await client.detach();
    await expect(slider).toHaveValue("72");
  }
  await page.route("**/api/weather/outlook", (route) => route.fulfill({ status: 204 }));
  await page.reload();
  await expect(section).toContainText(
    "We’re working on this issue and we’ll have it resolved shortly.",
  );
  await expect(section).not.toContainText("Forecast summary");
  const key = outlook(data, end)!.key;
  await page.route("**/api/weather/outlook", (route) =>
    route.fulfill({
      json: {
        key,
        engine: "gpt-6.3-astra",
        reasoning: "medium",
        trend: "unsettled",
        title: "Likely to stay unsettled",
        text: "Pressure continues to fall. Gusts stay strong even though it looks dry.",
        generatedAt: start(localDate(now)) + 10 * 3600000,
      },
    }),
  );
  await page.reload();
  await expect(section).toContainText("AI analysis · 10:00 SAST");
  await expect(section.locator("h3")).toHaveText("Likely to stay unsettled");
  await expect(section).toContainText("Gusts stay strong");
  await expect(section).not.toContainText("in 3 h");
  const bar = await section.getByText("Peak gusts · next 12 hours").locator("../..").locator("i").first().boundingBox();
  const plot = await slider.boundingBox();
  if (bar && plot && plot.x > bar.x + bar.width) {
    expect(Math.abs(bar.y + bar.height - plot.y - plot.height)).toBeLessThan(1);
  }
  await page.route("**/api/weather/knysna", (route) => route.abort());
  await page.reload();
  await expect(section).toContainText("Saved ·");
  await expect(section).toContainText("currently unavailable");
  await expect(section.locator("h3")).toHaveCount(0);
});
