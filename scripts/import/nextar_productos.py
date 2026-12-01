#!/usr/bin/env python3
"""
Convert the product export of the store's previous system (NEX / Nextar,
"Productos.xls") into the CSV accepted by Panel -> Importar.

    python3 scripts/import/nextar_productos.py Productos.xls out.csv [--report out.md]
            [--hide-out-of-stock]

Requires xlrd (pip install xlrd). Reads the file, never modifies it. The
output keeps the NEX code as SKU, so running it again on a fresh export and
re-importing updates prices and stock instead of duplicating products.

Rules (see docs/IMPORT_NEXTAR.md for the reasoning):
  * Stock = "Disponible" (stock minus units already promised to NEX orders);
    negative values become 0.
  * Services and non-physical items are left out (EXCLUDED_CODES); products
    without a price are left out and listed so the store can price them.
  * Products that need a decision before selling online are imported
    unpublished (UNPUBLISHED_CODES).
  * Placeholder brands ("Genérico", "Made in China") are dropped.
  * Internal columns (supplier, location, commission, min/max stock) are not
    exported: they are not public information.
  * Products whose names collide once turned into a URL are the same item
    loaded twice in NEX (confirmed by the store owner): only the one with the
    highest code (the most recent) is kept, with its own price and stock; the
    others are left out and listed in the report.
"""

import argparse
import csv
import re
import sys
import unicodedata
from collections import Counter

import xlrd

EXCLUDED_CODES = {
    "010835": "Servicio (actualización de sistema), no es un producto",
    "010180": "Servicio (mano de obra), no es un producto",
    "010820": "Carga virtual de crédito, no es un producto con stock",
}
UNPUBLISHED_CODES = {
    "010113": "Líquido para cigarrillos electrónicos: solo se puede vender si el "
    "producto está registrado ante ANMAT (Disp. 2543/2026). Publicarlo a mano si lo está.",
}
PLACEHOLDER_BRANDS = {"generico", "made in china", "sin marca", ""}

HEADER = [
    "producto", "url", "categoria", "subcategoria", "marca", "descripcion",
    "sku", "precio", "stock", "publicado", "destacado",
]


def fold(text: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFD", text) if unicodedata.category(c) != "Mn"
    ).lower()


def slugify(text: str) -> str:
    """Same as src/features/catalog/admin/product-schema.ts#slugify."""
    s = re.sub(r"[^a-z0-9]+", "-", fold(text)).strip("-")
    return s[:120].rstrip("-")


def clean_name(text: str) -> str:
    text = re.sub(r"\s+", " ", str(text)).strip()
    # Stray leading punctuation from manual entry (e.g. "´Parlante").
    return re.sub(r"^[^\w¿¡(]+", "", text)


def clean_label(text) -> str:
    return re.sub(r"\s+", " ", str(text)).strip()


def code_order(product) -> tuple:
    """Higher NEX code = more recent entry. Numeric when possible."""
    code = product["code"]
    return (1, int(code), code) if code.isdigit() else (0, 0, code)


def number(value) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return 0.0


def code_text(cell) -> str:
    """NEX codes are text with leading zeros; guard against numeric cells."""
    if cell.ctype == xlrd.XL_CELL_NUMBER:
        value = cell.value
        return str(int(value)) if value == int(value) else str(value)
    return str(cell.value).strip()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("source")
    parser.add_argument("output")
    parser.add_argument("--report")
    parser.add_argument("--hide-out-of-stock", action="store_true")
    args = parser.parse_args()

    sheet = xlrd.open_workbook(args.source).sheet_by_index(0)
    header = [str(sheet.cell_value(0, c)).strip() for c in range(sheet.ncols)]
    col = {name: i for i, name in enumerate(header) if name}
    required = ["Nombre", "Código", "Precio", "Stock actual", "Disponible",
                "Categoría", "Subcategoría", "Marca", "Estado"]
    missing = [c for c in required if c not in col]
    if missing:
        print(f"Faltan columnas en el archivo: {', '.join(missing)}", file=sys.stderr)
        return 2

    products, excluded, unpublished, clamped, blank = [], [], [], [], 0
    for r in range(1, sheet.nrows):
        get = lambda name: sheet.cell_value(r, col[name])
        name = clean_name(get("Nombre"))
        code = code_text(sheet.cell(r, col["Código"]))
        if not name and not code:
            blank += 1
            continue
        price = number(get("Precio"))
        row = {"line": r + 1, "code": code, "name": name, "price": price}
        if code in EXCLUDED_CODES:
            excluded.append({**row, "reason": EXCLUDED_CODES[code]})
            continue
        if price <= 0:
            excluded.append({**row, "reason": "Sin precio en NEX: cargarle precio y volver a importar"})
            continue
        if price != int(price):
            excluded.append({**row, "reason": "Precio con centavos: revisar"})
            continue
        if clean_label(get("Estado")).lower() not in ("activo", ""):
            excluded.append({**row, "reason": f"Estado «{get('Estado')}» en NEX"})
            continue

        available = number(get("Disponible"))
        stock = max(0, int(available))
        if available < 0:
            clamped.append({**row, "stock": available})
        category = clean_label(get("Categoría"))
        subcategory = clean_label(get("Subcategoría")) if category else ""
        brand = clean_label(get("Marca"))
        if fold(brand) in PLACEHOLDER_BRANDS:
            brand = ""

        published = code not in UNPUBLISHED_CODES and not (args.hide_out_of_stock and stock == 0)
        if code in UNPUBLISHED_CODES:
            unpublished.append({**row, "reason": UNPUBLISHED_CODES[code]})
        products.append({
            **row, "category": category, "subcategory": subcategory,
            "brand": brand, "stock": stock, "published": published,
        })

    # Same URL = the same item loaded twice in NEX (owner confirmed). Keep the
    # highest code, which is the most recent entry, exactly as it is.
    groups = {}
    for p in products:
        groups.setdefault(slugify(p["name"]), []).append(p)
    merged, kept = [], []
    for base, group in groups.items():
        if len(group) > 1:
            group.sort(key=code_order, reverse=True)
            keep, drop = group[0], group[1:]
            kept.append({**keep, "dropped": drop})
            for d in drop:
                excluded.append({**d, "reason": f"Duplicado de {keep['code']} (se conserva el código más reciente)"})
            group = [keep]
        group[0]["url"] = ""  # the importer derives it from the name
        merged.extend(group)
    products = merged

    codes = Counter(p["code"] for p in products)
    duplicated_codes = [c for c, n in codes.items() if n > 1]
    if duplicated_codes:
        print(f"Códigos repetidos, corregir en NEX: {duplicated_codes}", file=sys.stderr)
        return 3

    with open(args.output, "w", newline="", encoding="utf-8-sig") as fh:
        writer = csv.writer(fh)
        writer.writerow(HEADER)
        for p in products:
            writer.writerow([
                p["name"], p["url"], p["category"], p["subcategory"], p["brand"], "",
                p["code"], str(int(p["price"])), str(p["stock"]),
                "si" if p["published"] else "no", "no",
            ])

    if args.report:
        write_report(args.report, products, excluded, unpublished, clamped, kept, blank)

    print(f"{len(products)} productos -> {args.output} "
          f"({sum(p['published'] for p in products)} publicados, {len(excluded)} excluidos)")
    return 0


def write_report(path, products, excluded, unpublished, clamped, kept, blank):
    cats = Counter(p["category"] or "(sin categoría)" for p in products)
    subs = {(p["category"], p["subcategory"]) for p in products if p["subcategory"]}
    money = lambda v: f"${v:,.0f}".replace(",", ".")
    lines = [
        "# Importación desde NEX: informe", "",
        f"- Productos a importar: **{len(products)}** "
        f"({sum(p['published'] for p in products)} publicados)",
        f"- Con stock: {sum(1 for p in products if p['stock'] > 0)} · "
        f"sin stock: {sum(1 for p in products if p['stock'] == 0)}",
        f"- Categorías: {len(cats)} · subcategorías: {len(subs)}",
        f"- Filas vacías ignoradas: {blank}", "",
        "## No se importan", "",
        "| Código | Producto | Precio | Motivo |", "|---|---|---|---|",
        *[f"| {e['code']} | {e['name']} | {money(e['price'])} | {e['reason']} |" for e in excluded],
        "", "## Se importan sin publicar", "",
        "| Código | Producto | Motivo |", "|---|---|---|",
        *[f"| {u['code']} | {u['name']} | {u['reason']} |" for u in unpublished],
        "", f"## Stock negativo en NEX (se importa como 0): {len(clamped)}", "",
        "| Código | Producto | Disponible en NEX |", "|---|---|---|",
        *[f"| {c['code']} | {c['name']} | {c['stock']:g} |" for c in clamped],
        "", "## Duplicados unificados (se conserva el código más alto)", "",
        "Se importa solo el código más reciente con su precio y stock. Revisar "
        "los marcados con ⚠: el descartado tenía más stock en NEX.", "",
        "| Se conserva | Producto | Precio | Stock | Se descarta (precio · stock) |",
        "|---|---|---|---|---|",
        *[f"| {k['code']} | {k['name']} | {money(k['price'])} | {k['stock']} | "
          + ", ".join(f"{d['code']} ({money(d['price'])} · {d['stock']})" for d in k["dropped"])
          + (" ⚠" if any(d["stock"] > k["stock"] for d in k["dropped"]) else "") + " |"
          for k in sorted(kept, key=lambda k: k["name"].lower())],
        "", "## Productos por categoría", "",
        "| Categoría | Productos |", "|---|---|",
        *[f"| {c} | {n} |" for c, n in cats.most_common()],
    ]
    with open(path, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")


if __name__ == "__main__":
    sys.exit(main())
