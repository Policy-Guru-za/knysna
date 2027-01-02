# Knysna Weather

A phone and tablet forecast for Knysna, Western Cape. Next.js App Router, TypeScript and React. Times in the interface use SAST, including when the device is elsewhere.

## Run and check

Use Node 22 or 24 and pnpm 10.14.0. Run `pnpm install --frozen-lockfile`, then `pnpm dev`. Verify with `pnpm test`, `pnpm typecheck`, `pnpm lint` and `pnpm build`. Run `pnpm test:e2e` in an isolated, non-administrator environment with sandboxed Chrome. The browser tests provide their own weather responses.

## Forecasts

- `/api/tides/knysna` computes ten local days without an external request. The server caches only the dated table and calculates the next event afresh. The page can render tides without weather. Each day has chronological events, a local range in metres and 145 level samples, ten minutes apart including the next midnight.
- `/api/weather/knysna` uses [Open-Meteo](https://open-meteo.com/en/docs) for the existing town coordinates. The free endpoint is for [non-commercial use](https://open-meteo.com/en/terms). For a paid account, configure OPEN_METEO_API_KEY as a server-only variable to use the customer endpoint. No credential is required for the personal site. No alert service is included.
- The weather response contains meta, current, history, hours and days. A time in milliseconds denotes a real instant. Rain, probability and gust values belong to the hour beginning at that instant. A missing value is null. Forecasts span up to ten days. Current and forecast sections tolerate missing fields independently. The weather response and tide day objects replace the previous Google and HTML scraper response shapes.
- Complete weather responses are cached for up to ten minutes. The client checks for updates on wake and periodically while visible. A saved forecast can be displayed for up to two hours with a timestamp.
- The comparison uses the query parameters base and day with local ISO dates. A shared comparison outside the available range is marked as expired.

## Tide provenance and limits

The local model adapts [TICON-4, Hart-Davis, Dettmering & Seitz (2025)](https://doi.org/10.17882/109129) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It uses Knysna station knysna-186a-zaf-uhslc_rq at 34.05° S, 23.045° E. The gauge record covers 1966–2016 with gaps. The model uses the 37 exact name matches between the table and UTide. Amplitudes are converted to metres. Astronomical arguments, nodal adjustments and compound terms are adapted from [UTide 0.4.0](https://github.com/wesleybowman/UTide) under its [MIT licence](lib/tides/UTIDE-LICENSE.txt).

To rebuild the station file use Python 3 with UTide 0.4.0, download the [original CSV](https://www.seanoe.org/data/00980/109129/data/122848.csv) outside the repository and run `python scripts/tides.py /path/to/122848.csv`. The script checks the input digest. Python and the original CSV are unnecessary at runtime.

The Heads is the only forecast target. The reference is a nearby gauge near Thesen Jetty, as documented in the [Knysna station catalogue](https://www.ioc-sealevelmonitoring.org/ssc/stationdetails.php?id=SSC-knys). There are no live readings or validated site-specific offsets at the entrance. The API exposes the reference station and leaves `localAdjustmentMinutes` null.

Each forecast includes a day of context on either side before extracting events. A short sequence of three alternating turns within three hours and a centimetre is treated as one turn. The more extreme low or high wins, with the first occurrence used for ties to the nearest millimetre. Merged turns and turns whose two adjacent movements average less than 50 cm get a `window` from the first through last contiguous ten-minute sample within 1 cm of the modelled peak or trough. This summarises near-level water on the curve. It gives no confidence interval and makes no prediction of slack water. The thresholds are display rules, with no adjustment to the underlying model.

The instant stays in its own day’s `events`. A crossing window is also in the neighbouring day’s `overlapping` array. Use only `events` for counting. The API’s `nextTurn` and `phase` follow instantaneous turns. The dashboard highlights `activeWindow` through the broad part of the turn, including after midnight.

These are astronomical estimates relative to the model mean. The source does not specify a chart datum. The times describe this station only and can differ from conditions elsewhere in the estuary. Wind, atmospheric pressure and rainfall can affect actual levels. Do not infer current speed, slack water, depth or swimming conditions. Do not use for navigation.

Weather data by [Open-Meteo](https://open-meteo.com/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), normalised to SAST and grouped into local hours and days.

## Pressure below Tides

The same Open-Meteo request includes four past calendar days. The graph uses the last 73 hourly sea-level pressure estimates, plus three earlier values for the oldest tendency. A newer current estimate has its own timestamp. Drag horizontally or use the keyboard to inspect an hour. The six two-hour intervals use peak gusts, rainfall sums or peak rain chance. Missing data remains missing.

The optional server-only variable `KNYSNA_OPENAI_API_KEY` enables `/api/weather/outlook`. It sends only fixed-location forecast facts to OpenAI using GPT-6.3 Astra at Medium reasoning effort. Astra interprets the pressure history and the next 12 hours of weather. It returns a verdict and a short explanation. Directional verdicts need supporting weather evidence. The server checks the response and inserts times and gusts from the hourly data. Successful analyses and their generation times are cached by forecast and SAST hour. The app shows “AI analysis” with the generation time only when the forecast still matches. If analysis is unavailable, invalid or outdated, the app shows a short availability notice and keeps the chart. No alternative model is called.
