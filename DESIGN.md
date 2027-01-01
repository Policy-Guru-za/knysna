# Lagoon at a glance

A shoreline panorama leads into an ivory forecast with a dark tidal chart. Keep the photograph, Playfair Display for the masthead and headings and Inter for text and tabular figures. Use an original line icon set with currentColor and round ends. No card shadows or decoration unrelated to the forecast.

## Tokens
CSS custom properties in app/globals.css are the source for the following scales.

- Colours use paper #FAF7F2, ink #1B3A3F, lagoon #236C7C, muted #526667, line #D6D9CF, surface #EFEDE4, deep #102F35, water #72CECE, pale #DAECE8, sun #FFD285, white #FFFFFF and warm #91401F. Keep muted tones off photography. Put local type on a shaded part of the photograph.
- Type uses rem at 12, 13, 14, 16, 18, 20, 24, 32, 40, 56, 76 and 88 px equivalents. Space in 4, 8, 12, 16, 20, 24, 32, 40, 48 and 64 px steps. Max reading span 1184 px. Page gutter 16–48 px. Minimum target 44 px and corner radii 6 and 12 px.
- The small navigation sits above the safe area through 759 px. At 760 px the overview gets a second column, the chart a side readout and the comparison a forecast list. Increase space at 1050 px. All selections survive a size change.

## Components
Masthead, navigation, conditions, hourly strip, forecast list and range bars, tide timeline with a date and drag readout, comparison columns, weather disclosure and source notes. Use hairlines to group related readings. Use four navigation destinations. Distinguish broad turns on the curve with a band and an explicit time range. Limit colour emphasis to selected controls, time cursor, weather and visible focus. Use numbers as well as graphic scales. Use horizontal dragging on the graph. Keep high and low tides as readings. Retain the native range for keyboard and assistive technology. Respect reduced motion, keyboard and larger text. Use clear fallback messages in the space normally occupied by the affected data.
