# Population growth, 1960–2023

An animated, fully self-contained HTML visualization of population growth for **China, India,
the United States, Indonesia and Brazil**.

**Live site:** https://yuchen814.github.io/population-growth-viz/

## What's in it

- A multi-series line chart covering 1960–2023, where each country's line draws in with
  staggered timing and eased motion.
- A bar panel showing each country's most recent *observed* population figure.
- A full `prefers-reduced-motion` fallback: the chart renders instantly and completely,
  with no transitions and no replay control.

Everything (markup, styles, script and data) lives in a single `index.html`. There are no
network requests, no build step and no dependencies.

## Data and its limits

The source file, `country-population-time-series.csv`, is a **5,000-row sample of a larger
dataset, not a complete time series**. For these five countries that leaves only 14–19 real
observations each between 1960 and 2023, rather than 64 — and **no country has a 2023 value**.

The visualization handles this as follows:

- Values between two real observations are **linearly interpolated**.
- No series is **extrapolated** beyond its last real observation. This is why the United States
  line ends at **2014** and Brazil at **2020** rather than running to 2023.
- China, India and Indonesia reach 2023 only because the file also contains a real **2024**
  observation for each, which brackets the final interpolated years.
- Filled dots on the chart mark real observations; the segments between them are estimates.
- Every figure in the bar panel is a real value from the file, labelled with the year it
  comes from — none are interpolated.

### Most recent observed figures (≤ 2023)

| Country | Year | Population |
|---|---:|---:|
| China | 2022 | 1,412,175,000 |
| India | 2020 | 1,402,617,695 |
| United States | 2014 | 319,257,560 |
| Indonesia | 2016 | 264,627,418 |
| Brazil | 2020 | 208,660,842 |
