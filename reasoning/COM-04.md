---
id: COM-04
sources:
  - cotton-pricing-weekly.xlsx
  - crude-oil-pricing-weekly.xlsx
  - polyester-pta-price-weekly.xlsx
  - polyester-MEG-price-weekly.xlsx
  - 08_FOB_CMT_The_Harness_Co.xlsx
weights:
  - none
---

## Question

Which raw materials have moved the most?

## Reasoning

- Ranks observed prices only. Futures are left out.
- 52 weeks is my choice, because the question names no period. The 13-week column shows that the ranking depends on it.
- Cotton and crude are weekly closes. PTA and MEG are weekly averages, which are slightly smoother.
- Nylon and elastane appear in our fabric compositions but have no price file.

## Calculation

| Rank | Material | Unit | 28 Dec 2025 | 27 Dec 2026 | 52 weeks | Last 13 weeks |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | MEG | yuan/mt | 3,614 | 5,534 | +53.1% | -20.6% |
| 2 | Crude oil (WTI) | USD/bbl | 56.87 | 80.59 | +41.7% | -11.8% |
| 3 | Cotton | yuan/mt | 9,639 | 13,181 | +36.7% | +6.6% |
| 4 | PTA | yuan/mt | 5,016 | 6,272 | +25.0% | -11.0% |

- Change = price on 27 Dec 2026 / price at the start - 1. The 13-week start is 27 Sep 2026.
- 13-week start prices: MEG 6,970, Crude oil (WTI) 91.39, Cotton 12,362, PTA 7,045.
- Lowest MEG week: 28 Dec 2025, 3,614 yuan/mt.

## Data used

- `cotton-pricing-weekly.xlsx`, actuals: 156 weekly closes, 7 Jan 2024 to 27 Dec 2026. US Cotton #2 front-month futures from Investing.com, converted to yuan/mt.
- `crude-oil-pricing-weekly.xlsx`, actuals: 155 weekly closes, WTI spot, USD/bbl, Investing.com. The week ending 25 Aug 2024 is missing.
- `polyester-pta-price-weekly.xlsx`, actuals: 154 weekly averages, China domestic PTA spot, yuan/mt, CCFGroup. The weeks ending 18 Feb 2024 and 22 Feb 2026 are missing (Chinese New Year).
- `polyester-MEG-price-weekly.xlsx`, actuals: 154 weekly averages, China domestic MEG spot, yuan/mt, CCFGroup. The weeks ending 18 Feb 2024 and 22 Feb 2026 are missing (Chinese New Year).
- `08_FOB_CMT_The_Harness_Co.xlsx`: fabric compositions, to see which fibres we use.
