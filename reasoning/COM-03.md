---
id: COM-03
sources:
  - cotton-pricing-weekly.xlsx
weights:
  - none
---

## Question

What cotton price data do we have?

## Reasoning

- Checked every Sunday from the first date to the last. All 156 are present.
- A filled-forward week would normally repeat the previous value. No cotton week does.
- The latest observed week ended 3 days before the futures quotes, so the series is not stale.

## Calculation

- Weeks from 7 Jan 2024 to 27 Dec 2026: 156 expected, 156 held, 0 missing, 0 repeats.
- Futures: 5 contracts (Mar, May, Jul, Oct, Dec 2027), quoted 30 Dec 2026.
- Exchange rate in cell D2: 0.1475.

## Data used

- `cotton-pricing-weekly.xlsx`, actuals: 156 weekly closes, 7 Jan 2024 to 27 Dec 2026. US Cotton #2 front-month futures from Investing.com, converted to yuan/mt.
- `cotton-pricing-weekly.xlsx`, projected: 5 US Cotton #2 contracts in US cents/lb, quoted 30 Dec 2026.
- `commodities/commodities.md`: source, unit and basis of each series.
