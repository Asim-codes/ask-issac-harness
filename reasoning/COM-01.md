---
id: COM-01
sources:
  - cotton-pricing-weekly.xlsx
weights:
  - none
---

## Question

What's happening with cotton prices?

## Reasoning

- Shows the observed move only. It makes no judgement on how serious the move is.
- Periods of 4, 13 and 52 weeks are my choice, because the question names none.
- The file uses one fixed exchange rate for every week, so the % changes are the same in yuan and US cents.

## Calculation

| Period | From (week ending) | Price then | Price now | Change |
| --- | --- | --- | --- | --- |
| 4 weeks | 29 Nov 2026 | 12,591 | 13,181 | +4.7% |
| 13 weeks | 27 Sep 2026 | 12,362 | 13,181 | +6.6% |
| 52 weeks | 28 Dec 2025 | 9,639 | 13,181 | +36.7% |

- Latest week: 13,181 / 13,724 - 1 = -4.0%, a fall of 4.0%. 13,724 is the highest 2026 value in the file.
- Range: lowest 9,126 on 8 Feb 2026, highest 14,284 on 3 Mar 2024.
- cents/lb = yuan/mt x 0.1475 / 22.0462, reversing the conversion in the price file: 13,181 yuan/mt = 88.19.

## Data used

- `cotton-pricing-weekly.xlsx`, actuals: 156 weekly closes, 7 Jan 2024 to 27 Dec 2026. US Cotton #2 front-month futures from Investing.com, converted to yuan/mt.
