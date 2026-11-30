/**
 * Minimal RFC 4180 CSV reader: quoted fields, escaped quotes (""), newlines
 * inside quotes, CRLF/LF, and a leading BOM. The delimiter is detected from
 * the header line because Excel in Spanish saves with ";" instead of ",".
 *
 * Kept in-house on purpose: ~50 lines, no dependency, fully unit-tested.
 */

export type Delimiter = "," | ";" | "\t";

export function detectDelimiter(text: string): Delimiter {
  const firstLine = text.replace(/^﻿/, "").split(/\r?\n/, 1)[0] ?? "";
  const counts: Record<Delimiter, number> = { ",": 0, ";": 0, "\t": 0 };
  let quoted = false;
  for (const ch of firstLine) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && ch in counts) counts[ch as Delimiter]++;
  }
  return (
    (Object.entries(counts).sort((a, b) => b[1] - a[1])[0]![0] as Delimiter) ??
    ","
  );
}

export function parseCsv(
  input: string,
  delimiter: Delimiter = detectDelimiter(input),
): string[][] {
  const text = input.replace(/^﻿/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"' && field === "") {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  // Drop fully empty lines (common at the end of files saved by Excel).
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

/**
 * Bytes -> text. UTF-8 first; if that produces replacement characters the
 * file was most likely saved by Excel as Windows-1252 (ANSI).
 */
export function decodeCsv(bytes: ArrayBuffer): string {
  const utf8 = new TextDecoder("utf-8").decode(bytes);
  if (!utf8.includes("�")) return utf8;
  return new TextDecoder("windows-1252").decode(bytes);
}

export function toCsv(rows: string[][], delimiter: Delimiter = ","): string {
  const escape = (value: string) =>
    /["\r\n]/.test(value) || value.includes(delimiter)
      ? `"${value.replace(/"/g, '""')}"`
      : value;
  return rows.map((r) => r.map(escape).join(delimiter)).join("\r\n");
}
