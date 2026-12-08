import type { CSSProperties } from "react";

/** Blok placeholder dengan efek shimmer, dipakai selama data Convex masih dimuat. */
export function Skeleton({ w = "100%", h = 14, r = 8, style }: { w?: number | string; h?: number | string; r?: number; style?: CSSProperties }) {
  return <span className="skeleton" aria-hidden="true" style={{ display: "block", width: w, height: h, borderRadius: r, ...style }} />;
}

export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="table-skeleton" aria-busy="true" aria-label="Memuat data">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="table-skeleton-row" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }).map((__, j) => <Skeleton key={j} h={14} w={j === 0 ? "70%" : "100%"} />)}
        </div>
      ))}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <main className="content" aria-busy="true" aria-label="Memuat halaman">
      <div className="page-heading"><div style={{ display: "grid", gap: 10, width: "min(420px, 80%)" }}><Skeleton h={12} w={90} /><Skeleton h={28} w="60%" /><Skeleton h={14} /></div></div>
      <div className="metrics">{[0, 1, 2, 3].map((i) => <div key={i} className="metric-card" style={{ display: "grid", gap: 12 }}><Skeleton h={12} w="50%" /><Skeleton h={26} w="70%" /><Skeleton h={10} w="40%" /></div>)}</div>
      <section className="panel"><TableSkeleton rows={6} cols={5} /></section>
    </main>
  );
}
