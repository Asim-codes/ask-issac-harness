---
id: COM-05
sources:
  - cotton-pricing-weekly.xlsx
weights:
  - none
---

## Question

Where are cotton futures heading?

## Reasoning

- Reads the direction from the contract prices only. No forecast is added.
- Contracts are compared with the March contract because all five were quoted on the same day.
- The observed series is also the front-month contract, so it should sit close to March. The gap may be a real 3-day fall or a difference in how the two were captured. The files cannot settle which.
- July to October also crosses from one harvest to the next, but the files do not say why prices are lower.

## Calculation

| Contract | US cents/lb | yuan/mt | Against March |
| --- | --- | --- | --- |
| Mar 2027 | 83.32 | 12,453 | - |
| May 2027 | 84.54 | 12,636 | +1.5% |
| Jul 2027 | 84.86 | 12,684 | +1.8% |
| Oct 2027 | 78.96 | 11,802 | -5.2% |
| Dec 2027 | 77.72 | 11,616 | -6.7% |

- yuan/mt = cents/lb x 22.0462 / 0.1475.
- March to July: 84.86 / 83.32 - 1 = 1.8%. March to December: 77.72 / 83.32 - 1 = -6.7%.
- Last weekly close: 13,181 yuan/mt = 88.19 cents/lb. March against it: -5.5%. December against it: -11.9%.

## Data used

- `cotton-pricing-weekly.xlsx`, actuals: 156 weekly closes, 7 Jan 2024 to 27 Dec 2026. US Cotton #2 front-month futures from Investing.com, converted to yuan/mt.
- `cotton-pricing-weekly.xlsx`, projected: 5 US Cotton #2 contracts in US cents/lb, quoted 30 Dec 2026.
