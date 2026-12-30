---
id: CRI-07
sources:
  - country_risk_3_raw_data.csv
  - country_risk_2_weights.csv
weights:
  - country-risk
---

## Question

What's really driving the China risk score?

## Reasoning

- Adjusted = [50 + (base - 50) x 0.8^n] x lead/lag. n is 0 for 2026 data and 1 for 2024 data.
- Conflict and Trade policy are Lead metrics and are multiplied by 0.8.
- With Climate missing, Geopolitical and Economic count 50% each, so each of the eight metrics is 12.5% of the CRI.
- Data age raises the score because several low 2024 values are pulled up towards 50.

## Data used

- `country_risk_3_raw_data.csv`: China's raw values, and all listed countries for the percentile scaling.
- `country_risk_2_weights.csv`: weights, lead/lag and freshness settings.
