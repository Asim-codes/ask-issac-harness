---
id: COM-06
sources:
  - polyester-pta-price-weekly.xlsx
  - polyester-MEG-price-weekly.xlsx
  - crude-oil-pricing-weekly.xlsx
weights:
  - none
---

## Question

Why is polyester up?

## Reasoning

- Corrects the premise first: "up" is true over 52 weeks and false over 4 and 13 weeks.
- Compares the series side by side. Moving together is not proof that oil caused the rise.
- The 13-week periods overlap, so the correlations look stronger than independent periods would.
- No approved news feed is loaded, so supply or plant events cannot be checked.

## Calculation

| Period | From (week ending) | PTA | MEG | Crude oil (WTI) |
| --- | --- | --- | --- | --- |
| 52 weeks | 28 Dec 2025 | +25.0% | +53.1% | +41.7% |
| 13 weeks | 27 Sep 2026 | -11.0% | -20.6% | -11.8% |
| 4 weeks | 29 Nov 2026 | -7.6% | -12.7% | -2.4% |

Prices behind the changes:

| Material | Unit | 28 Dec 2025 | 26 Jul 2026 | 27 Sep 2026 | 29 Nov 2026 | 27 Dec 2026 |
| --- | --- | --- | --- | --- | --- | --- |
| PTA | yuan/mt | 5,016 | 6,048 | 7,045 | 6,788 | 6,272 |
| MEG | yuan/mt | 3,614 | 4,972 | 6,970 | 6,337 | 5,534 |
| Crude oil (WTI) | USD/bbl | 56.87 | 89.24 | 91.39 | 82.54 | 80.59 |

- Correlation of 13-week % changes with crude, every week held: PTA 0.86, MEG 0.71.

## Data used

- `polyester-pta-price-weekly.xlsx`, actuals: 154 weekly averages, China domestic PTA spot, yuan/mt, CCFGroup. The weeks ending 18 Feb 2024 and 22 Feb 2026 are missing (Chinese New Year).
- `polyester-MEG-price-weekly.xlsx`, actuals: 154 weekly averages, China domestic MEG spot, yuan/mt, CCFGroup. The weeks ending 18 Feb 2024 and 22 Feb 2026 are missing (Chinese New Year).
- `crude-oil-pricing-weekly.xlsx`, actuals: 155 weekly closes, WTI spot, USD/bbl, Investing.com. The week ending 25 Aug 2024 is missing.
