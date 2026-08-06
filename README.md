# Population growth, 1960–2023

An animated, fully self-contained HTML visualization of population growth for **China, India,
the United States, Indonesia and Brazil**.

**Live site:** https://yuchen814.github.io/population-growth-viz/

## What's in it

- A ranked horizontal bar chart covering **1960–2023**. On load the bars grow from zero with
  **staggered timing** (110 ms between bars) and an **ease-out curve**, and the figures count
  up in step with their own bar.
- A **play button and year scrubber**. Bars resize and re-rank smoothly as the timeline runs.
- A full **`prefers-reduced-motion`** fallback, plus an in-page "Reduce motion" toggle that
  works independently of the OS setting.
- An accessible data table listing all 64 years, with measured values highlighted.

Everything — markup, styles, script and data — lives in a single `index.html`. No network
requests, no dependencies, no build step required to view it.

## Data and its limits

The source file, `country-population-time-series.csv`, is a **5,000-row sample of a larger
dataset, not a complete time series**. For these five countries that leaves only 14–19 real
observations each between 1960 and 2023, rather than 64 — and **no country has a 2023 value**.

Rather than present a smooth invented curve, the chart distinguishes four kinds of value:

| Appearance | Meaning |
|---|---|
| Solid bar, no tag | **Measured** — reproduced exactly as it appears in the source file |
| Solid bar, `est.` tag | **Interpolated** linearly between two measured years |
| Hatched bar, `as of YYYY` tag | **Carried forward** from the last measured year |
| No bar, "no measurement before YYYY" | Before the country's first observation — nothing is invented |

Notes on the edges:

- China, India and Indonesia reach 2023 by interpolation only because the file also contains a
  real **2024** observation for each, which brackets the final years.
- The file stops at **2014** for the United States and **2020** for Brazil. Later years hold
  that last measured figure and are drawn hatched. They are *not* estimates of those countries'
  actual 2023 populations.
- Early years are left empty rather than back-filled: only the United States has a 1960
  observation, and all five countries are present from 1968 onward.

### Measured observations used (1960–2023)

| Country | Observations | First | Last (≤2023) |
|---|---:|---:|---:|
| China | 16 | 1968 | 2022 |
| India | 15 | 1962 | 2020 |
| United States | 16 | 1960 | 2014 |
| Indonesia | 18 | 1961 | 2016 |
| Brazil | 14 | 1964 | 2020 |

79 measured values in total; the remaining cells of the 1960–2023 grid are interpolated,
carried forward, or empty — and are labelled as such.

## Rebuilding

`index.html` is generated, so the embedded data cannot drift from the source file through
hand-editing:

```sh
python3 gen_data.py   # CSV -> data.json, tagging every year with its provenance
python3 build.py      # template.html + data.json -> index.html
node verify.js        # headless-Chrome checks
```

`verify.js` drives real Chrome and asserts, among other things, that all five countries render
with the exact expected figures, that bar lengths are proportional to their values, that the
entrance animation starts each bar ~110 ms after the previous one along a non-linear curve, and
that under `prefers-reduced-motion` the bars are already at final width on the first painted
frame and never change afterwards.
