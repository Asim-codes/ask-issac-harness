"""Serve mapped workbook rows. Column names come from data/mapping.json."""

import json
import os
import re
import threading

from workbook import sheet_table

ROOT = os.path.dirname(os.path.abspath(__file__))
_lock = threading.Lock()
_tables = {}
_mapping = None
_questions = None
_questions_mtime = None

QUESTION_SHEETS = (
    ("Answerable", "answerable"),
    ("Answerable with proxy", "proxy"),
    ("Guardrail (no data needed)", "guardrail"),
)
XLSX_NAME = re.compile(r"([A-Za-z0-9][\w ._-]*\.xlsx)", re.I)


def mapping():
    global _mapping
    if _mapping is None:
        with open(os.path.join(ROOT, "data", "mapping.json")) as f:
            _mapping = json.load(f)
    return _mapping


def _entry(sheet_id):
    for entry in mapping()["sheets"]:
        if entry["id"] == sheet_id:
            return entry
    raise KeyError(sheet_id)


def _table(entry):
    key = (entry["file"], entry["sheet"], entry["header_row"])
    with _lock:
        cached = _tables.get(key)
    if cached:
        return cached
    path = os.path.join(ROOT, entry["file"])
    columns, rows = sheet_table(path, entry["sheet"], entry["header_row"])
    if columns != entry["columns"]:
        width = len(entry["columns"])
        rows = [(row + [""] * width)[:width] for row in rows]
        columns = entry["columns"]
    packed = (columns, rows)
    with _lock:
        _tables[key] = packed
    return packed


def _col(columns, name):
    try:
        return columns.index(name)
    except ValueError as e:
        raise KeyError(name) from e


def _tier_ids(filt, type_id):
    entry = _entry(filt["tier_sheet"])
    columns, rows = _table(entry)
    tier_at = _col(columns, filt["tier_column"])
    key_at = _col(columns, filt["tier_key"])
    wanted = {key for key, value in filt["tier_map"].items() if value == type_id}
    return {row[key_at] for row in rows if row[tier_at] in wanted and row[key_at]}


def _rows_for_type(entry, type_id):
    columns, rows = _table(entry)
    filt = entry.get("filter")
    if not filt:
        return rows
    tier_values = set((filt.get("map") or filt.get("tier_map") or {}).values())
    if type_id not in tier_values:
        return rows
    if filt.get("tier_sheet"):
        allowed = _tier_ids(filt, type_id)
        for hop in filt.get("via") or []:
            hop_entry = _entry(hop["sheet"])
            hop_columns, hop_rows = _table(hop_entry)
            link_at = _col(hop_columns, hop["link"])
            key_at = _col(hop_columns, hop["key"])
            allowed = {row[key_at] for row in hop_rows if row[link_at] in allowed and row[key_at]}
        at = _col(columns, filt["column"])
        return [row for row in rows if row[at] in allowed]
    wanted = {key for key, value in filt["map"].items() if value == type_id}
    at = _col(columns, filt["column"])
    return [row for row in rows if row[at] in wanted]


def _unique(rows):
    seen = set()
    out = []
    for row in rows:
        key = tuple(row)
        if key in seen:
            continue
        seen.add(key)
        out.append(row)
    return out


def _rows_for_types(entry, type_ids):
    if entry.get("kind") != "node":
        return None
    wanted = [type_id for type_id in type_ids if type_id in (entry.get("types") or [])]
    if not wanted:
        return None
    rows = []
    for type_id in wanted:
        rows.extend(_rows_for_type(entry, type_id))
    return _unique(rows)


def _num(value):
    if value is None:
        return None
    text = str(value).strip().replace(",", "").replace("%", "")
    if not text or text.lower() in ("nan", "none"):
        return None
    try:
        return float(text)
    except ValueError:
        return None


def _money(value):
    sign = "-" if value < 0 else ""
    return f"{sign}${abs(value):,.2f}"


def _units(value):
    return f"{value:,.0f}"


def _plain(value):
    number = _num(value)
    if number is None:
        return "" if value is None else str(value)
    return f"{number:.2f}"


def _at(columns, name):
    try:
        return columns.index(name)
    except ValueError:
        return None


def _cell_at(row, index):
    if index is None or index >= len(row):
        return ""
    return row[index]


def _supplier_names():
    facilities = _entry("facilities")
    suppliers = _entry("suppliers")
    facility_columns, facility_rows = _table(facilities)
    supplier_columns, supplier_rows = _table(suppliers)
    facility_id = _at(facility_columns, "ID")
    facility_supplier = _at(facility_columns, "Supplier ID")
    facility_name = _at(facility_columns, "Name")
    supplier_id = _at(supplier_columns, "ID")
    supplier_name = _at(supplier_columns, "Name")
    by_supplier = {
        _cell_at(row, supplier_id): _cell_at(row, supplier_name)
        for row in supplier_rows
    }
    return {
        _cell_at(row, facility_id): by_supplier.get(_cell_at(row, facility_supplier)) or _cell_at(row, facility_name)
        for row in facility_rows
    }


def _blank_cost():
    return {"rows": 0, "qty": 0.0, "fob": 0.0, "cogs": 0.0}


def _add_cost(bucket, qty, fob, cogs):
    bucket["rows"] += 1
    bucket["qty"] += qty
    bucket["fob"] += fob
    bucket["cogs"] += cogs


def _cost_line(label, bucket):
    return (
        f"{label}: FOB {_money(bucket['fob'])}, COGS {_money(bucket['cogs'])}, "
        f"units {_units(bucket['qty'])}, {bucket['rows']} lines"
    )


def _ranked(groups, limit=20):
    ordered = sorted(groups.items(), key=lambda item: item[1]["fob"], reverse=True)
    shown = ordered[:limit]
    lines = [_cost_line(name or "(blank)", bucket) for name, bucket in shown]
    if len(ordered) > limit:
        lines.append(f"{len(ordered) - limit} more groups are not listed.")
    return lines


def _cogs_summary(columns, rows):
    season_at = _at(columns, "Season")
    qty_at = _at(columns, "QTY")
    fob_at = _at(columns, "Total FOB")
    cogs_at = _at(columns, "Total COGS")
    country_at = _at(columns, "Supplier (manufacturing) COO")
    sub_at = _at(columns, "Product sub-category")
    facility_at = _at(columns, "Supplier Facility ID")
    names = _supplier_names()
    seasons = {}
    for row in rows:
        qty = _num(_cell_at(row, qty_at)) or 0.0
        fob = (_num(_cell_at(row, fob_at)) or 0.0) * qty
        cogs = (_num(_cell_at(row, cogs_at)) or 0.0) * qty
        season = _cell_at(row, season_at) or "(blank)"
        groups = seasons.setdefault(season, {"all": _blank_cost(), "country": {}, "supplier": {}, "sub": {}})
        _add_cost(groups["all"], qty, fob, cogs)
        for key, label in (
            ("country", _cell_at(row, country_at) or "(blank)"),
            ("supplier", names.get(_cell_at(row, facility_at)) or _cell_at(row, facility_at) or "(blank)"),
            ("sub", _cell_at(row, sub_at) or "(blank)"),
        ):
            bucket = groups[key].setdefault(label, _blank_cost())
            _add_cost(bucket, qty, fob, cogs)
    lines = [
        f"{len(rows)} rows. Cost columns are per unit. Extended amount = unit column × QTY. These figures cover every row.",
    ]
    for season in sorted(seasons):
        groups = seasons[season]
        lines.append(_cost_line(f"Season {season}", groups["all"]))
        lines.append("  By country:")
        lines.extend("  " + line for line in _ranked(groups["country"]))
        lines.append("  By supplier:")
        lines.extend("  " + line for line in _ranked(groups["supplier"]))
        lines.append("  By sub-category:")
        lines.extend("  " + line for line in _ranked(groups["sub"]))
    return "\n".join(lines)


def _split_summary(columns, rows):
    qty_at = _at(columns, "QTY")
    fields = [
        ("Total FOB per unit", "FOB"),
        ("COGS per unit", "COGS"),
        ("Logistics $/unit", "Logistics"),
        ("Duties $/unit", "Duties"),
        ("Tariffs $/unit", "Tariffs"),
        ("Commission $/unit", "Commission column"),
        ("SAP load $/unit", "SAP load column"),
    ]
    totals = {label: 0.0 for _name, label in fields}
    for row in rows:
        qty = _num(_cell_at(row, qty_at)) or 0.0
        for name, label in fields:
            totals[label] += (_num(_cell_at(row, _at(columns, name))) or 0.0) * qty
    fob = totals["FOB"]
    lines = [
        f"{len(rows)} rows. Per-unit columns are extended by QTY. These figures cover every row.",
        "Commission rule is 3% of extended FOB. SAP load rule is 1% of extended FOB.",
        f"FOB {_money(fob)}. COGS {_money(totals['COGS'])}. Logistics {_money(totals['Logistics'])}. "
        f"Duties {_money(totals['Duties'])}. Tariffs {_money(totals['Tariffs'])}.",
        f"Commission column {_money(totals['Commission column'])}; rule {_money(fob * 0.03)}. "
        f"SAP load column {_money(totals['SAP load column'])}; rule {_money(fob * 0.01)}.",
    ]
    return "\n".join(lines)


def _score_summary(columns, rows):
    note = f"{len(rows)} rows. Score columns are stored values. They are not multiplied by quantity."
    quarter_at = _at(columns, "Fiscal Qrtr and Year")
    if _at(columns, "Overall Score") is not None and _at(columns, "Supplier Name") is not None:
        lines = [note]
        scored = []
        for row in rows:
            scored.append((
                _cell_at(row, quarter_at),
                _cell_at(row, _at(columns, "Supplier Name")),
                _cell_at(row, _at(columns, "Supplier Tag")),
                _cell_at(row, _at(columns, "Overall Score")),
                _cell_at(row, _at(columns, "Performance bucket")),
                _cell_at(row, _at(columns, "Change vs previous quarter")),
            ))
        for quarter, name, tag, score, bucket, change in sorted(scored, key=lambda item: (item[0], item[1])):
            lines.append(f"{quarter} | {name} | {tag} | score {_plain(score)} | {bucket} | change {_plain(change)}")
        return "\n".join(lines)
    if _at(columns, "Score (0-10)") is not None:
        names = _supplier_names_by_id()
        score_at = _at(columns, "Score (0-10)")
        kpi_at = _at(columns, "KPI")
        supplier_at = _at(columns, "Supplier ID")
        grouped = {}
        for row in rows:
            quarter = _cell_at(row, quarter_at) or "(blank)"
            supplier = names.get(_cell_at(row, supplier_at)) or _cell_at(row, supplier_at) or "(blank)"
            kpi = _cell_at(row, kpi_at) or "(blank)"
            value = _num(_cell_at(row, score_at))
            cell = grouped.setdefault((quarter, supplier), {})
            bucket = cell.setdefault(kpi, [0.0, 0])
            if value is not None:
                bucket[0] += value
                bucket[1] += 1
        lines = [note, "Each score is the average of that supplier's facility scores for the KPI."]
        for quarter, supplier in sorted(grouped):
            parts = []
            for kpi, (total, count) in sorted(grouped[(quarter, supplier)].items()):
                if count:
                    parts.append(f"{kpi} {total / count:.2f}")
            lines.append(f"{quarter} | {supplier} | " + " | ".join(parts))
        return "\n".join(lines)
    if _at(columns, "Facility overall score") is not None:
        lines = [note]
        for row in rows:
            lines.append(
                f"{_cell_at(row, quarter_at)} | {_cell_at(row, _at(columns, 'Factory Names'))} | "
                f"{_cell_at(row, _at(columns, 'COO'))} | score {_plain(_cell_at(row, _at(columns, 'Facility overall score')))} | "
                f"weight {_plain(_cell_at(row, _at(columns, 'Facility weight')))}"
            )
        return "\n".join(lines)
    return note


def _supplier_names_by_id():
    columns, rows = _table(_entry("suppliers"))
    supplier_id = _at(columns, "ID")
    supplier_name = _at(columns, "Name")
    return {_cell_at(row, supplier_id): _cell_at(row, supplier_name) for row in rows}


def _generic_summary(columns, rows):
    lines = [f"{len(rows)} rows. These figures cover every row."]
    skip = ("%", "percent", "rate", "score", "per unit", "date", "year", "id", "weight")
    keep = ("qty", "quantity", "units", "capacity", "fob", "cogs")
    for index, name in enumerate(columns):
        if not name:
            continue
        lowered = name.lower()
        if any(hint in lowered for hint in skip):
            continue
        if not any(hint in lowered for hint in keep):
            continue
        total = 0.0
        seen = 0
        for row in rows:
            value = _num(_cell_at(row, index))
            if value is None:
                continue
            total += value
            seen += 1
        if seen:
            lines.append(f"Sum of {name}: {total:,.2f} across {seen} numeric rows.")
    if len(lines) == 1:
        lines.append("No amount column was summed. Scores, rates, and identifiers stay as stored on the sample lines.")
    return "\n".join(lines)


def _summary_text(entry, columns, rows):
    if entry["id"] == "cogs-breakdown":
        return _cogs_summary(columns, rows)
    if entry["id"] == "cost-split-detail":
        return _split_summary(columns, rows)
    if _at(columns, "Overall Score") is not None or _at(columns, "Score (0-10)") is not None or _at(columns, "Facility overall score") is not None:
        return _score_summary(columns, rows)
    return _generic_summary(columns, rows)


def _public(entry, rows, limit):
    shown = rows[:limit]
    return {
        "id": entry["id"],
        "kind": entry["kind"],
        "title": entry.get("title") or entry["sheet"],
        "file": entry["file"],
        "sheet": entry["sheet"],
        "types": entry.get("types") or [],
        "columns": entry["columns"],
        "note": entry.get("note") or "",
        "summary": _summary_text(entry, entry["columns"], rows),
        "rows": shown,
        "row_count": len(rows),
        "shown": len(shown),
    }


def _limit(value, default, cap):
    try:
        number = int(value)
    except (TypeError, ValueError):
        number = default
    return max(1, min(number, cap))


def node(type_id, limit=8):
    limit = _limit(limit, 8, 24)
    sheets = []
    for entry in mapping()["sheets"]:
        rows = _rows_for_types(entry, [type_id])
        if rows is None:
            continue
        sheets.append(_public(entry, rows, limit))
    return {"id": type_id, "sheets": sheets}


def context(limit=5):
    limit = _limit(limit, 5, 24)
    packs = mapping().get("packs") or {}
    grouped = {key: [] for key in packs}
    for entry in mapping()["sheets"]:
        if entry.get("kind") != "context":
            continue
        columns, rows = _table(entry)
        grouped.setdefault(entry.get("pack") or "other", []).append(_public(entry, rows, limit))
    ordered = []
    for key, title in packs.items():
        if grouped.get(key):
            ordered.append({"id": key, "title": title, "sheets": grouped[key]})
    for key, sheets in grouped.items():
        if key not in packs and sheets:
            ordered.append({"id": key, "title": key, "sheets": sheets})
    return {"packs": ordered}


def _basename(path):
    return os.path.basename(path)


def _file_match(entry, files, sheet_names, by_file):
    base = _basename(entry["file"])
    if base not in files and entry["file"] not in files:
        return False
    if not sheet_names:
        return True
    names = {name.casefold() for name in sheet_names}
    siblings = by_file.get(base, [])
    if any(other["sheet"].casefold() in names for other in siblings):
        return entry["sheet"].casefold() in names
    return True


def slice_rows(types=None, files=None, sheets=None, mode="data", limit=6, prefer=None):
    """Rows for a question. Ontology keeps type filters; data-only does not.

    prefer is the types the walk is aiming at. Sheets that hold those types
    are returned before the other matches, so a long walk still keeps its
    measures.
    """
    limit = _limit(limit, 6, 12)
    types = list(types or [])
    files = list(files or [])
    sheet_names = list(sheets or [])
    prefer = set(prefer or [])
    entries = mapping()["sheets"]
    by_file = {}
    for entry in entries:
        by_file.setdefault(_basename(entry["file"]), []).append(entry)

    picked = []
    seen = set()
    if mode == "ontology":
        for entry in entries:
            rows = _rows_for_types(entry, types)
            if rows is None:
                continue
            picked.append((entry, rows))
            seen.add((entry["file"], entry["sheet"], "node"))
        for entry in entries:
            if entry.get("kind") != "context":
                continue
            if not files or not _file_match(entry, files, sheet_names, by_file):
                continue
            _, rows = _table(entry)
            picked.append((entry, rows))
    else:
        for entry in entries:
            if not files or not _file_match(entry, files, sheet_names, by_file):
                continue
            key = (entry["file"], entry["sheet"])
            if key in seen:
                continue
            seen.add(key)
            _, rows = _table(entry)
            picked.append((entry, rows))

    names = {name.casefold() for name in sheet_names}

    def rank(item):
        entry, _rows = item
        named = entry["sheet"].casefold() in names
        covers = len(set(entry.get("types") or []) & prefer)
        return (0 if named else 1, 0 if covers else 1, -covers, 0 if entry.get("kind") == "context" else 1, entry["id"])

    picked.sort(key=rank)
    omitted = max(0, len(picked) - 10)
    public = [_public(entry, rows, limit) for entry, rows in picked[:10]]
    return {"sheets": public, "omitted": omitted}


def _parse_file_field(text):
    files = []
    for match in XLSX_NAME.finditer(text or ""):
        name = re.sub(r"\s+", " ", match.group(1)).strip()
        if name not in files:
            files.append(name)
    sheets = []
    for paren in re.findall(r"\(([^)]*)\)", text or ""):
        for part in re.split(r"[,;/]", paren):
            name = part.strip()
            lowered = name.lower()
            if not name or lowered.startswith("as ") or "folder" in lowered or " vs " in lowered:
                continue
            sheets.append(name)
    return files, sheets


def _cell(row, header, name):
    if name not in header:
        return ""
    index = header.index(name)
    return row[index] if index < len(row) else ""


def questions():
    global _questions, _questions_mtime
    path = os.path.join(ROOT, mapping().get("questions_file") or "Answerable_Questions.xlsx")
    mtime = os.path.getmtime(path)
    if _questions is not None and _questions_mtime == mtime:
        return _questions
    out = []
    for sheet_name, kind in QUESTION_SHEETS:
        _columns, rows = sheet_table(path, sheet_name, 1)
        if not rows:
            continue
        header = _columns
        for row in rows:
            qid = _cell(row, header, "Q-ID")
            human = _cell(row, header, "Human chat version") or _cell(row, header, "Canonical question")
            if not qid or not human:
                continue
            files_text = _cell(row, header, "Weave files / sheets to use")
            files, sheets = _parse_file_field(files_text)
            out.append({
                "id": qid,
                "kind": kind,
                "module": _cell(row, header, "Primary module"),
                "qtype": _cell(row, header, "Question type"),
                "human": human,
                "canonical": _cell(row, header, "Canonical question"),
                "files_text": files_text,
                "files": files,
                "sheets": sheets,
                "eval": _cell(row, header, "Eval type"),
                "expected": _cell(row, header, "Expected handling (what a good answer must do)"),
                "behavior": _cell(row, header, "Expected behaviour"),
            })
    _questions = {"questions": out}
    _questions_mtime = mtime
    return _questions
