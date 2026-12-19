"use client";
import { useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { TableSkeleton } from "@/components/skeleton";
import { toCsv } from "@/lib/csv";

export type Column<T> = {
  key: string;
  header: string;
  /** Isi sel; bila kosong dipakai `value`. */
  render?: (row: T) => ReactNode;
  /** Nilai mentah untuk sortir dan ekspor CSV. */
  value?: (row: T) => string | number | boolean | null | undefined;
  align?: "left" | "right" | "center";
  width?: number | string;
  sortable?: boolean;
  /** Sembunyikan dari ekspor CSV (mis. kolom aksi). */
  noExport?: boolean;
  /** Kolom menempel di kiri saat scroll horizontal; wajib punya `width` numerik. */
  sticky?: boolean;
};
const stickyLeft = <T,>(cols: Column<T>[], i: number) => cols.slice(0, i).reduce((n, c) => n + (c.sticky && typeof c.width === "number" ? c.width : 0), 0);

type Sort = { key: string; dir: "asc" | "desc" } | null;
const STEP = 100;

const collator = new Intl.Collator("id", { numeric: true, sensitivity: "base" });
function compare(a: unknown, b: unknown) {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return collator.compare(String(a), String(b));
}

/**
 * Tabel data gaya Accurate: header slate yang menempel saat scroll, kolom bisa disortir,
 * baris padat, jumlah baris ditampilkan bertahap agar tabel besar tetap ringan.
 */
export function DataTable<T extends object>({ columns, rows, rowKey, onRowClick, emptyText = "Belum ada data.", loadingCols, footer }: {
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey?: (row: T, index: number) => string;
  onRowClick?: (row: T) => void;
  emptyText?: string;
  loadingCols?: number;
  footer?: ReactNode;
}) {
  const [sort, setSort] = useState<Sort>(null);
  const [limit, setLimit] = useState(STEP);

  const sorted = useMemo(() => {
    if (!rows) return rows;
    const col = columns.find((c) => c.key === sort?.key);
    if (!sort || !col) return rows;
    const get = col.value ?? (() => undefined);
    const factor = sort.dir === "asc" ? 1 : -1;
    return [...rows].sort((x, y) => factor * compare(get(x), get(y)));
  }, [rows, columns, sort]);

  function toggle(c: Column<T>) {
    if (c.sortable === false || !c.value) return;
    setSort((cur) => (!cur || cur.key !== c.key ? { key: c.key, dir: "asc" } : cur.dir === "asc" ? { key: c.key, dir: "desc" } : null));
  }

  const visible = sorted?.slice(0, limit);
  return (
    <div className="dt-wrap">
      <div className="dt-scroll">
        <table className="dt">
          <thead>
            <tr>
              {columns.map((c) => {
                const canSort = c.sortable !== false && !!c.value;
                const active = sort?.key === c.key;
                return (
                  <th key={c.key} className={c.sticky ? "stick" : undefined} style={{ width: c.width, minWidth: c.sticky ? c.width : undefined, textAlign: c.align, left: c.sticky ? stickyLeft(columns, columns.indexOf(c)) : undefined }} aria-sort={active ? (sort!.dir === "asc" ? "ascending" : "descending") : undefined}>
                    {canSort ? (
                      <button type="button" className="dt-sort" onClick={() => toggle(c)}>
                        <span>{c.header}</span>
                        {active ? (sort!.dir === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} />) : <ChevronsUpDown size={12} className="dt-sort-idle" />}
                      </button>
                    ) : c.header}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {visible?.map((row, i) => (
              <tr key={rowKey ? rowKey(row, i) : ((row as { _id?: string })._id ?? i)} className={onRowClick ? "dt-click" : undefined} onClick={onRowClick ? () => onRowClick(row) : undefined}>
                {columns.map((c, ci) => (
                  <td key={c.key} className={c.sticky ? "stick" : undefined} style={{ textAlign: c.align, left: c.sticky ? stickyLeft(columns, ci) : undefined, minWidth: c.sticky ? c.width : undefined }}>{c.render ? c.render(row) : (c.value?.(row) ?? "—")}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {rows === undefined && <div className="dt-state"><TableSkeleton rows={7} cols={loadingCols ?? Math.min(columns.length, 8)} /></div>}
        {rows?.length === 0 && <div className="empty-state">{emptyText}</div>}
      </div>
      {sorted && sorted.length > limit && (
        <div className="dt-more">
          Menampilkan {limit} dari {sorted.length}
          <button type="button" className="table-action" onClick={() => setLimit((n) => n + STEP)}>Tampilkan {Math.min(STEP, sorted.length - limit)} lagi</button>
          <button type="button" className="table-action" onClick={() => setLimit(sorted.length)}>Semua</button>
        </div>
      )}
      {footer}
    </div>
  );
}

/** Ekspor CSV (UTF-8 BOM agar terbuka benar di Excel) dari kolom yang terlihat. */
export function exportCsv<T>(filename: string, columns: Column<T>[], rows: T[]) {
  const blob = new Blob(["\uFEFF" + toCsv(columns, rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
