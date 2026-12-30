---
id: BL-01b
sources:
  - 01_Baseline_FY2026.xlsx
weights:
  - cogs-rates
---

Question: What's our DDP for FY2026 FW by sourcing country?

S · Baseline · Lookup · Sourcing Mgr · Single-module · Verdict: Answer · Bank: Answer

DDP here is COGS. FY2026 FW by sourcing country.

| Country | COGS | FOB | Duty | Tariff | Logistics |
| --- | --- | --- | --- | --- | --- |
| Bangladesh | $5,476,445.34 | $3,958,353.93 | $540,626.64 | $395,835.39 | $195,689.87 |
| Pakistan | $4,029,489.70 | $2,832,136.39 | $458,109.86 | $283,213.64 | $179,896.52 |
| China | $3,770,747.36 | $2,610,417.00 | $174,897.94 | $652,604.25 | $78,312.51 |
| Vietnam | $3,183,969.74 | $2,243,728.01 | $398,160.07 | $224,372.80 | $98,945.38 |
| Cambodia | $2,643,867.45 | $1,885,026.65 | $313,947.87 | $188,502.66 | $72,600.16 |
| Turkey | $2,320,703.70 | $1,752,167.63 | $167,462.55 | $175,216.76 | $55,020.42 |
| India | $1,511,921.10 | $1,061,521.54 | $178,401.53 | $106,152.15 | $62,347.53 |
| Mexico | $1,055,303.48 | $948,587.53 | $0.00 | $0.00 | $14,228.67 |

Total COGS $23,992,447.88.

**How this was worked out**

- 01_Baseline_FY2026.xlsx, cogs-breakdown, Season = FY2026 FW, grouped by Supplier (manufacturing) COO.
- Duty = duty rate × FOB. Tariff = tariff rate × FOB.
- Commission = 8.5% × FOB. Loading = 1.25% × FOB.
- COGS = FOB + logistics + duty + tariff + commission + loading, extended by Quantity.
