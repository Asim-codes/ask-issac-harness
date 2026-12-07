# Ontology log — bands, KPIs, and where a walk stops

This note is for someone who did not build the harness. It explains how types in `ontology_med.json` become bands on the page, what changed when KPIs became their own band, and how a question about cost, lead time, capacity, quality, or continuity is forced to name a measure.

---

## 1. What lives in the file vs what the page invents

Each type in `ontology_med.json` has a `group` and often a `groups` list (for example `kpi` and `cost_kpi`). Those tags are real data.

The five-then-six coloured bands on the page are **not** fields on those types. The page function `layerOfEntity` in `harness.js` reads the groups and sorts each type into a band. If you rename a band, you change the page. If you add a type with `groups: ["kpi", "quality_kpi"]`, it lands in KPIs automatically.

The file’s own `ontology_stack_6_layers` (L1 Taxonomy Registry through L6 Agent Orchestration) is a different list: the platform architecture. It is not the bands you see on the canvas.

The word “spine” still appears in older notes inside the JSON (tier spine, spine_map). That means the T4→T0 chain. It is no longer the name of a band.

---

## 2. How groups become bands (now)

| Band on the page | Label | Groups from the file that land here |
| --- | --- | --- |
| disruption | Disruption | `acute_disruption` |
| suppliers | Suppliers | `supplier` |
| tiers | Tiers | `supplychain`, `organization` |
| material | Material and product | `material`, `product` |
| cost | Cost | leftovers that are drivers or parameters (`cost_driver`, `cost_parameter`) |
| kpi | KPIs | anything whose groups include `kpi` |

Order matters. A type that carries `kpi` is assigned to KPIs before Cost is considered. That is why DDP and ProductLeadTime left the old Cost / Spine bands.

### What each band holds

- **Disruption** — Sudden events C1–C10 and their parent class AcuteDisruption. They only leave this band on `impacts` (“changes”) links.
- **Suppliers** — Who does the work at each tier (CommoditySupplier through GarmentSupplier, plus the fibre suppliers).
- **Tiers** — T4 → T3 → T2 → T1 → T0 and Market. This is the apparel tier chain and the destination market. Market is a place goods go, not a measure.
- **Material and product** — Commodity → Yarn → Fabric → Garment, and the merch tree SKU → Style → ProductType → ProductCategory.
- **Cost** — Drivers and parameters only (Oil, Wages, Utilities, Brent, …). They still feed the rollup; those links now leave Cost and arrive in KPIs.
- **KPIs** — Every measure. Cost rollup, lead time, capacity, quality, continuity.

### What “Spine” was

Spine mixed two ideas: the tier chain **and** three operational measures (ProductLeadTime, ShippingLeadTime, UsableCapacity). The cost measures lived in Cost. That made “where does a walk end?” ambiguous: Market looked like a stop, and lead-time measures looked like part of the chain rather than the scoreboard. Spine was renamed **Tiers**, and every `kpi` type moved into **KPIs**.

---

## 3. The measures in the KPI band

| Type | Kind | Role |
| --- | --- | --- |
| CommodityCost → YarnCost → FabricCost → FOB → DDP | cost KPI | Cost rollup. Leaf for “what happens to cost” is **DDP**. |
| Logistics, Tariffs, Duties | cost KPI | Add into DDP. |
| ProductLeadTime, ShippingLeadTime | lead-time KPI | Leaves for delay questions. T1 maps to product lead time; Logistics maps to shipping lead time. |
| UsableCapacity | capacity KPI | Share of capacity still usable. T1 maps to it. |
| Quality | quality KPI | Whether fibre / garment passes inspection. **New.** |
| SupplyContinuity | continuity KPI | Whether supply to the brand keeps flowing. **New.** |

---

## 4. Quality and continuity — why they were added

Edges already carried the tags `quality` and `continuity`, and the router was allowed to pick those concerns. There was nowhere for a walk to **stop**:

- One edge was tagged `quality` (NaturalHazard → CottonFibre). Reaching cotton fibre is not “the quality measure moved.”
- Continuity edges landed on suppliers, tiers, or Market. The file even said insolvency “stays a concern, not a KPI.”

### Quality

- Type: `Quality` (`kpi`, `quality_kpi`).
- Meaning: share of fibre and finished garments that pass inspection and are accepted.
- **Garment → Quality** (`maps_to`): the finished good is what is accepted or rejected.
- **NaturalHazard → Quality** (`impacts`, concern `quality`): flood or drought damages stock so less passes.
- The existing NaturalHazard → CottonFibre edge (cost + quality) stays, so the fibre path is still there.

### SupplyContinuity

- Type: `SupplyContinuity` (`kpi`, `continuity_kpi`).
- Meaning: whether supply to the brand keeps flowing (suppliers still trading, orders not cancelled).
- **T0 → SupplyContinuity** (`maps_to`): the brand is who loses the supply.
- Impacts tagged `continuity` from FinancialShock, CyberOutage, HealthOutbreak, and IndustrialIncident.
- **UsableCapacity** stays the capacity reading of those same events. Continuity answers “does the order still happen?” Capacity answers “how much of the line is still usable?”

### Concepts

`concept_registry` now has four concepts: lead time, cost decomposition, quality, and continuity. The lead-time concept was extended so it includes ProductLeadTime, ShippingLeadTime, Logistics, and the `maps_to` edges that reach those measures. Before, it only listed the tier hops.

---

## 5. Exit rule — a concern question must name a measure

Entry stays open. A port strike, an oil move, and “where does yarn cost sit?” start in different places.

For questions whose route lists a **concern** (`cost`, `lead_time`, `capacity`, `quality`, `continuity`):

1. Every **target** must be a KPI type. Market, a tier, or a supplier named as a target is dropped, and the chat says so.
2. If the model names no KPI target, the harness fills the leaf for that concern:
   - cost → DDP
   - lead_time → ProductLeadTime, ShippingLeadTime
   - capacity → UsableCapacity
   - quality → Quality
   - continuity → SupplyContinuity
3. If a target sits on the cost rollup and `part_of` was missing from the forward verbs, `part_of` is added. That is the hop the rollup needs.

Questions with **no** concern (who supplies this, where does yarn cost sit) may still have an empty target list. The yarn-cost demo is that case: it explores around YarnCost rather than insisting on DDP.

The cyclone demo used to target Market as well as the lead-time measures. Market is no longer a target there. Market remains on the tier band as the destination of goods.

---

## 6. What was left alone

- The tier chain T4→T0→Market and its `supplies_to` links.
- The cost rollup CommodityCost→…→DDP and the drivers/parameters that feed it.
- UsableCapacity as the capacity measure (not replaced by SupplyContinuity).
- Disruption, Suppliers, and Material bands and their internal layout.
- Existing improvements flagged in the Improvements tab (maps_to overload, multi-parent rollups, Brent/WTI typing, and so on). Those are still listed there; this change does not clear them.

---

## 7. Files touched

| File | What changed |
| --- | --- |
| `ontology_med.json` | Added Quality and SupplyContinuity; edges into them; concept_registry for quality and continuity; lead-time concept extended. |
| `harness.js` | Bands: Tiers + KPIs; Cost is drivers/parameters only; exit rule and leaf defaults in `validateRoute` / `routePrompt`; demos and layer clusters updated. |
| `ONTOLOGY_LOG.md` | This log. |

A backup of the pre-KPI JSON may exist as `ontology_med.before_kpi.json` from an earlier edit. The live file is `ontology_med.json`.
