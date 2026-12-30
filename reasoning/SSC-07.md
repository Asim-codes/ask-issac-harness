---
id: SSC-07
sources:
  - supplier_3_raw_data.csv
  - supplier_2_weights.csv
  - 02_Supplier_Matrix.xlsx
weights:
  - supplier-score
---

## Question

Why did Supplier X's score drop? (Phnom Penh Garment Co, FY26Q2 to FY26Q4)

## Reasoning

- The question names no supplier. Phnom Penh had the largest drop from FY26Q2 to FY26Q4.
- Effect = metric change x its weight in the dimension x the dimension weight. The effects add up to the full drop.
- FY26Q2 is used as the start because Price and Lead Time have no FY25 values.

## Data used

- `supplier_3_raw_data.csv`: FY26Q2 and FY26Q4 metric values, converted to 0-100.
- `supplier_2_weights.csv`: metric, dimension and facility weights.
- `02_Supplier_Matrix.xlsx`: facility list.
