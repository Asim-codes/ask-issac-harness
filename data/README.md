# Data behind the graph

The numbers live in `A_clean_base/` in this repository. There is no upload step. `data/mapping.json` says which sheet hangs on which ontology type, and which sheets are context (a reference table, not one type's rows). The server reads the columns named there; it does not guess them when a request comes in.

`GET /api/data/status` reports the clean base as present: `{ "has_pack": true, "path": "A_clean_base", "label": "A_clean_base" }`.

The Data switch and the Questions tab read these sheets. A question on that tab is answered twice: once with the ontology walk plus the rows for the types it reached, and once from the named sheets alone.

Path + data on the chat composer walks the schema, then reads the sheets mapped to the types that walk reached. The answer uses those rows. Path stays on the schema and does not read the workbooks.
