/** Kolom minimal yang dibutuhkan untuk ekspor; `Column` di data-table memenuhi bentuk ini. */
export type CsvColumn<T> = { header: string; value?: (row: T) => string | number | boolean | null | undefined; noExport?: boolean };

const needsQuote = /[",;\r\n]/;
// Sel teks berawalan = + - @ (atau tab/CR) dianggap rumus oleh Excel → awali dengan apostrof (CSV/formula injection).
const formulaStart = /^[=+\-@\t\r]/;

export function csvCell(v: unknown): string {
  // Angka (termasuk negatif, mis. refund PPh 21) ditulis apa adanya; hanya TEKS yang dinetralkan.
  let s = v == null ? "" : String(v);
  if (typeof v === "string" && formulaStart.test(s)) s = `'${s}`;
  return needsQuote.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Isi CSV (tanpa BOM) dari kolom yang punya `value` dan tidak ditandai `noExport`. */
export function toCsv<T>(columns: CsvColumn<T>[], rows: T[]): string {
  const cols = columns.filter((c) => !c.noExport && c.value);
  const lines = [cols.map((c) => csvCell(c.header)).join(","), ...rows.map((r) => cols.map((c) => csvCell(c.value!(r))).join(","))];
  return lines.join("\r\n");
}
