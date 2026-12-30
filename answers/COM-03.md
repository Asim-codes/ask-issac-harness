---
id: COM-03
sources:
  - cotton-pricing-weekly.xlsx
weights:
  - none
---

We hold 156 weekly cotton prices, from 7 Jan 2024 to 27 Dec 2026, plus 5 futures contracts out to December 2027. No week is missing, and none repeats the week before, so there is no sign of filled-forward data.

| | Observed | Futures |
| --- | --- | --- |
| Price | US Cotton #2, front-month contract | US Cotton #2, Mar, May, Jul, Oct and Dec 2027 |
| Source | Investing.com | Investing.com |
| Market | United States (ICE) | United States (ICE) |
| Unit in the file | yuan/mt | US cents/lb |
| Basis | Weekly close | Latest quote |
| Latest date | 27 Dec 2026 | 30 Dec 2026 |

**Watch for**
- **No spot price:** the observed series is itself a futures price.
- **Different units:** the two sets must be converted before they are compared. The futures column is labelled USD/lb, but the values are cents.
- **One fixed exchange rate:** all 156 weeks use 0.1475 USD per yuan, so currency moves are not reflected.
- **Not held:** prices before 2024, and cotton prices for other origins or grades.
