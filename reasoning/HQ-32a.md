---
id: HQ-32a
sources:
  - 01_Baseline_FY2026.xlsx
  - 02_Supplier_Matrix.xlsx
  - supplier_3_raw_data.csv
  - supplier_2_weights.csv
weights:
  - supplier-score
---

## Question

Which categories got better or worse on supplier performance since FY25 Q2?

## Reasoning

- Each supplier's score is weighted by its FOB in the category.
- FY25Q2 is weighted by FY2025 SS orders and FY26Q4 by FY2026 FW orders. Pairing quarters to seasons this way is my assumption.
- It also compares a spring season with a fall one, so some of the change is seasonal product mix.
- The score is recalculated without Price and Lead Time in both quarters, so it will not match the published overall score.
- The main driver is the supplier with the largest effect in the direction of the category's change.

## Data used

- `supplier_3_raw_data.csv`: FY25Q2 and FY26Q4 metric values.
- `supplier_2_weights.csv`: metric, dimension and facility weights.
- `01_Baseline_FY2026.xlsx`: FY2025 SS and FY2026 FW FOB by supplier and category.
- `02_Supplier_Matrix.xlsx`: facility to supplier link.
