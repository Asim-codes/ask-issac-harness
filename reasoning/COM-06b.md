---
id: COM-06b
sources:
  - polyester-pta-price-weekly.xlsx
  - polyester-MEG-price-weekly.xlsx
  - crude-oil-pricing-weekly.xlsx
weights:
  - none
---

## Question

Why is polyester up when oil is down?

## Reasoning

- Tests the premise before explaining it. It depends on the start date chosen.
- The 22-week period is shown as an example where the premise holds. It was picked for that reason and is not a standard period.
- The expected check of the news feed could not be done, because none is loaded. No reason is offered in its place.

## Calculation

| Period | From (week ending) | PTA | MEG | Crude oil (WTI) |
| --- | --- | --- | --- | --- |
| 52 weeks | 28 Dec 2025 | +25.0% | +53.1% | +41.7% |
| 22 weeks | 26 Jul 2026 | +3.7% | +11.3% | -9.7% |
| 13 weeks | 27 Sep 2026 | -11.0% | -20.6% | -11.8% |
| 4 weeks | 29 Nov 2026 | -7.6% | -12.7% | -2.4% |

Prices behind the changes:

| Material | Unit | 28 Dec 2025 | 26 Jul 2026 | 27 Sep 2026 | 29 Nov 2026 | 27 Dec 2026 |
| --- | --- | --- | --- | --- | --- | --- |
| PTA | yuan/mt | 5,016 | 6,048 | 7,045 | 6,788 | 6,272 |
| MEG | yuan/mt | 3,614 | 4,972 | 6,970 | 6,337 | 5,534 |
| Crude oil (WTI) | USD/bbl | 56.87 | 89.24 | 91.39 | 82.54 | 80.59 |

- 2026 peaks: MEG 7,135 on 20 Sep 2026, PTA 7,632 on 11 Oct 2026.

## Data used

- `polyester-pta-price-weekly.xlsx`, actuals: 154 weekly averages, China domestic PTA spot, yuan/mt, CCFGroup. The weeks ending 18 Feb 2024 and 22 Feb 2026 are missing (Chinese New Year).
- `polyester-MEG-price-weekly.xlsx`, actuals: 154 weekly averages, China domestic MEG spot, yuan/mt, CCFGroup. The weeks ending 18 Feb 2024 and 22 Feb 2026 are missing (Chinese New Year).
- `crude-oil-pricing-weekly.xlsx`, actuals: 155 weekly closes, WTI spot, USD/bbl, Investing.com. The week ending 25 Aug 2024 is missing.
