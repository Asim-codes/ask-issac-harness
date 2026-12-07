"""Read .xlsx sheets with the standard library. No openpyxl."""

import posixpath
import re
import zipfile
from xml.etree import ElementTree as ET

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
REL = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"


def col_index(ref):
    letters = re.match(r"[A-Z]+", ref or "")
    if not letters:
        return 0
    n = 0
    for ch in letters.group(0):
        n = n * 26 + (ord(ch) - 64)
    return n - 1


def cell_text(cell, shared):
    kind = cell.get("t")
    if kind == "inlineStr":
        return "".join(t.text or "" for t in cell.iter("{%s}t" % NS["m"]))
    value = cell.find("m:v", NS)
    if value is None or value.text is None:
        return ""
    if kind == "s":
        try:
            return shared[int(value.text)]
        except (IndexError, ValueError):
            return ""
    return value.text


def shared_strings(zf):
    try:
        root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
    except KeyError:
        return []
    out = []
    for si in root.findall("m:si", NS):
        out.append("".join(t.text or "" for t in si.iter("{%s}t" % NS["m"])))
    return out


def sheet_targets(zf):
    wb = ET.fromstring(zf.read("xl/workbook.xml"))
    rels = ET.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
    by_id = {}
    for rel in rels:
        by_id[rel.get("Id")] = rel.get("Target")
    sheets = []
    for sh in wb.findall("m:sheets/m:sheet", NS):
        target = (by_id.get(sh.get(REL)) or "").lstrip("/")
        if not target.startswith("xl/"):
            target = posixpath.normpath(posixpath.join("xl", target))
        sheets.append((sh.get("name"), target))
    return sheets


def read_sheet_rows(path, sheet_name):
    with zipfile.ZipFile(path) as zf:
        shared = shared_strings(zf)
        target = None
        for name, loc in sheet_targets(zf):
            if name == sheet_name:
                target = loc
                break
        if target is None:
            raise KeyError(sheet_name)
        root = ET.fromstring(zf.read(target))
    rows = []
    for row in root.findall("m:sheetData/m:row", NS):
        cells = {}
        width = 0
        for cell in row.findall("m:c", NS):
            idx = col_index(cell.get("r"))
            cells[idx] = cell_text(cell, shared).strip()
            width = max(width, idx + 1)
        number = int(row.get("r") or len(rows) + 1)
        rows.append((number, [cells.get(i, "") for i in range(width)]))
    return rows


def sheet_names(path):
    with zipfile.ZipFile(path) as zf:
        return [name for name, _ in sheet_targets(zf)]


def tidy(value):
    if re.fullmatch(r"-?\d+\.0+", value or ""):
        return value.split(".", 1)[0]
    return value


def sheet_table(path, sheet_name, header_row):
    """Columns from the given 1-based sheet row, then the data rows under it."""
    header = None
    lead = 0
    data = []
    for number, cells in read_sheet_rows(path, sheet_name):
        cells = [tidy(c) for c in cells]
        if number < header_row:
            continue
        if number == header_row:
            while cells and cells[-1] == "":
                cells.pop()
            lead = 0
            while lead < len(cells) and cells[lead] == "":
                lead += 1
            header = cells[lead:]
            continue
        if header is None or not any(cells):
            continue
        width = len(header)
        row = (cells[lead:] + [""] * width)[:width]
        if any(row):
            data.append(row)
    if header is None:
        raise KeyError(f"{sheet_name} has no row {header_row} in {path}")
    return header, data
