"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { DataTable, exportCsv, type Column } from "@/components/ui/data-table";
import { FilterBar, FilterChip, ListToolbar } from "@/components/ui/list-parts";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Slip = { _id: string; recipientEmail?: string; deliveryStatus: string; period?: { periodKey: string } | null; item?: { netPay: number; employeeSnapshot: { nip: string; fullName: string } } | null };
const money = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
const DELIVERY: Record<string, { label: string; tone: string }> = { not_sent: { label: "Belum dikirim", tone: "warn" }, queued: { label: "Antrean", tone: "info" }, sent: { label: "Terkirim", tone: "ok" }, failed: { label: "Gagal", tone: "off" } };
const delivery = (s: string) => DELIVERY[s] ?? { label: s, tone: "warn" };

export default function PayslipsPage() {
  const router = useRouter();
  const all = useQuery(api.payslips.list, {}) as Slip[] | undefined;
  const [search, setSearch] = useState("");
  const [fPeriod, setFPeriod] = useState("");
  const [fStatus, setFStatus] = useState("");

  const periods = useMemo(() => [...new Set((all ?? []).map((p) => p.period?.periodKey).filter(Boolean) as string[])].sort().reverse(), [all]);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all?.filter((p) => (!fPeriod || p.period?.periodKey === fPeriod) && (!fStatus || p.deliveryStatus === fStatus)
      && (!q || p.item?.employeeSnapshot.fullName.toLowerCase().includes(q) || p.item?.employeeSnapshot.nip.toLowerCase().includes(q)));
  }, [all, search, fPeriod, fStatus]);
  const filtersOn = !!(fPeriod || fStatus);

  const columns: Column<Slip>[] = [
    { key: "period", header: "Periode", value: (p) => p.period?.periodKey, render: (p) => <Link href={`/payslips/${p._id}`} className="cell-link" onClick={(e) => e.stopPropagation()}>{p.period?.periodKey ?? "—"}</Link>, width: 120 },
    { key: "nip", header: "NIP", value: (p) => p.item?.employeeSnapshot.nip, width: 110 },
    { key: "name", header: "Karyawan", value: (p) => p.item?.employeeSnapshot.fullName, render: (p) => <b className="cell-strong">{p.item?.employeeSnapshot.fullName ?? "—"}</b> },
    { key: "mail", header: "Email Tujuan", value: (p) => p.recipientEmail ?? "Belum diatur", render: (p) => p.recipientEmail ?? <span className="muted-text">Belum diatur</span> },
    { key: "net", header: "THP", align: "right", value: (p) => p.item?.netPay ?? 0, render: (p) => <b>{money(p.item?.netPay ?? 0)}</b> },
    { key: "status", header: "Status Kirim", value: (p) => delivery(p.deliveryStatus).label, render: (p) => <span className={`status-text ${delivery(p.deliveryStatus).tone}`}>{delivery(p.deliveryStatus).label}</span> },
  ];

  return (
    <main className="content flush">
      <FilterBar active={filtersOn} onReset={() => { setFPeriod(""); setFStatus(""); }}>
        <FilterChip label="Periode" value={fPeriod} onChange={setFPeriod} options={[{ value: "", label: "Semua" }, ...periods.map((p) => ({ value: p, label: p }))]} />
        <FilterChip label="Status kirim" value={fStatus} onChange={setFStatus} options={[{ value: "", label: "Semua" }, ...Object.entries(DELIVERY).map(([value, d]) => ({ value, label: d.label }))]} />
      </FilterBar>
      <ListToolbar search={search} onSearch={setSearch} searchPlaceholder="Cari NIP atau nama karyawan" count={rows?.length} onExport={rows ? () => exportCsv("slip-gaji.csv", columns, rows) : undefined} />
      <DataTable columns={columns} rows={rows} onRowClick={(p) => router.push(`/payslips/${p._id}`)} emptyText={filtersOn || search ? "Tidak ada slip yang cocok." : "Belum ada slip. Kunci payroll lalu buat slip dari halaman detail periode."} />
    </main>
  );
}
