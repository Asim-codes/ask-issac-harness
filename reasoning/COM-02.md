---
id: COM-02
sources:
  - cotton-pricing-weekly.xlsx
  - crude-oil-pricing-weekly.xlsx
  - polyester-pta-price-weekly.xlsx
  - polyester-MEG-price-weekly.xlsx
weights:
  - none
---

## Question

How does cotton compare to its 3 year average?

## Reasoning

- The 3-year average is the simple average of every weekly price held.
- The move is called broad because all four materials are above their own averages.
- Cotton and crude are weekly closes. PTA and MEG are weekly averages.
- PTA and MEG are polyester feedstocks, not polyester prices.

## Calculation

| Material | Unit | Latest | 3-year average | Difference |
| --- | --- | --- | --- | --- |
| Cotton | yuan/mt | 13,181 | 10,977 | +20.1% |
| MEG | yuan/mt | 5,534 | 4,689 | +18.0% |
| PTA | yuan/mt | 6,272 | 5,516 | +13.7% |
| Crude oil (WTI) | USD/bbl | 80.59 | 74.99 | +7.5% |

- Cotton: 13,181 / 10,977 - 1 = 20.1%.

## Data used

- `cotton-pricing-weekly.xlsx`, actuals: 156 weekly closes, 7 Jan 2024 to 27 Dec 2026. US Cotton #2 front-month futures from Investing.com, converted to yuan/mt.
- `crude-oil-pricing-weekly.xlsx`, actuals: 155 weekly closes, WTI spot, USD/bbl, Investing.com. The week ending 25 Aug 2024 is missing.
- `polyester-pta-price-weekly.xlsx`, actuals: 154 weekly averages, China domestic PTA spot, yuan/mt, CCFGroup. The weeks ending 18 Feb 2024 and 22 Feb 2026 are missing (Chinese New Year).
- `polyester-MEG-price-weekly.xlsx`, actuals: 154 weekly averages, China domestic MEG spot, yuan/mt, CCFGroup. The weeks ending 18 Feb 2024 and 22 Feb 2026 are missing (Chinese New Year).
