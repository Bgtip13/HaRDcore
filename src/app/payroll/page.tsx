"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { Calculator, LockKeyhole } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { calculatePayrollPeriodRange } from "@/lib/payroll-period.mjs";
import { askConfirm, notify } from "@/lib/dialog";
import { DataTable, exportCsv, type Column } from "@/components/ui/data-table";
import { FormActions, FormRow, FormSection } from "@/components/ui/form-parts";
import { FilterBar, FilterChip, ListToolbar, SubTabs } from "@/components/ui/list-parts";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Status = "draft" | "review" | "approved" | "locked" | "cancelled";
type Period = { _id: string; periodKey: string; status: Status; totals: { employees: number; gross: number; deductions: number; net: number } };
const idr = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
const STATUS: Record<Status, { label: string; tone: string }> = {
  draft: { label: "Draft", tone: "warn" }, review: { label: "Review", tone: "info" }, approved: { label: "Disetujui", tone: "info" },
  locked: { label: "Terkunci", tone: "ok" }, cancelled: { label: "Dibatalkan", tone: "off" },
};
const monthNow = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const idDate = (d: Date) => d.toLocaleDateString("id-ID");

export default function PayrollPage() {
  const router = useRouter();
  const periods = useQuery(api.payroll.listPeriods, {}) as Period[] | undefined;
  const company = useQuery(api.companies.current, {});
  const calculate = useMutation(api.payroll.calculatePeriod);
  const change = useMutation(api.payroll.changePeriodStatus);

  const [mode, setMode] = useState<"list" | "form">("list");
  const [search, setSearch] = useState("");
  const [fStatus, setFStatus] = useState("");
  const [month, setMonth] = useState(monthNow());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const rows = useMemo(() => periods?.filter((p) => (!fStatus || p.status === fStatus) && (!search || p.periodKey.includes(search.trim()))), [periods, fStatus, search]);

  const range = useMemo(() => {
    if (!month || !company) return null;
    try { const r = calculatePayrollPeriodRange(month, company.company.cutoffStart ?? 1, company.company.cutoffEnd); return { start: new Date(r.startDate), end: new Date(r.endDate) }; } catch { return null; }
  }, [month, company]);

  async function move(p: Period, next: "review" | "approved" | "locked") {
    const text = next === "locked" ? `Kunci payroll ${p.periodKey}? Periode terkunci tidak dapat dihitung ulang.` : next === "approved" ? `Setujui payroll ${p.periodKey}?` : `Ajukan payroll ${p.periodKey} untuk review?`;
    if (!(await askConfirm(text, { confirmLabel: next === "locked" ? "Kunci" : "Lanjutkan", danger: false }))) return;
    try { await change({ periodId: p._id as any, status: next }); notify(`Status ${p.periodKey} menjadi ${STATUS[next].label}.`, "success"); } catch (e) { notify(e instanceof Error ? e.message : "Status gagal diperbarui"); }
  }
  async function run() {
    if (!range) { setError("Pilih bulan periode."); return; }
    setBusy(true); setError("");
    try {
      const r = await calculate({ periodKey: month, startDate: range.start.getTime(), endDate: range.end.getTime() });
      notify(`Payroll ${idDate(range.start)}–${idDate(range.end)} dihitung: ${r.totals.employees} karyawan · THP ${idr(r.totals.net)}.`, "success");
      setMode("list");
    } catch (e) { setError(e instanceof Error ? e.message : "Perhitungan gagal"); }
    finally { setBusy(false); }
  }

  const columns: Column<Period>[] = [
    { key: "period", header: "Periode", value: (p) => p.periodKey, render: (p) => <b className="cell-strong">{p.periodKey}</b>, width: 120 },
    { key: "emp", header: "Karyawan", align: "right", value: (p) => p.totals.employees },
    { key: "gross", header: "Pendapatan", align: "right", value: (p) => p.totals.gross, render: (p) => idr(p.totals.gross) },
    { key: "ded", header: "Potongan", align: "right", value: (p) => p.totals.deductions, render: (p) => idr(p.totals.deductions) },
    { key: "net", header: "THP", align: "right", value: (p) => p.totals.net, render: (p) => <b>{idr(p.totals.net)}</b> },
    { key: "status", header: "Status", value: (p) => STATUS[p.status]?.label ?? p.status, render: (p) => <span className={`status-text ${STATUS[p.status]?.tone ?? ""}`}>{STATUS[p.status]?.label ?? p.status}</span> },
    { key: "act", header: "", sortable: false, noExport: true, render: (p) => (
      <div className="payroll-actions" onClick={(e) => e.stopPropagation()}>
        <Link href={`/payroll/${p._id}`} className="table-action">Detail</Link>
        {p.status === "draft" && <button className="table-action" onClick={() => move(p, "review")}>Ajukan review</button>}
        {p.status === "review" && <button className="table-action" onClick={() => move(p, "approved")}>Setujui</button>}
        {p.status === "approved" && <button className="table-action" onClick={() => move(p, "locked")}><LockKeyhole size={12} /> Kunci</button>}
      </div>) },
  ];
  const sums = rows?.filter((p) => p.status !== "cancelled").reduce((a, p) => ({ gross: a.gross + p.totals.gross, ded: a.ded + p.totals.deductions, net: a.net + p.totals.net }), { gross: 0, ded: 0, net: 0 });

  return (
    <main className="content flush">
      <SubTabs mode={mode} onList={() => setMode("list")} formLabel="Hitung Payroll" />
      {mode === "list" ? (
        <>
          <FilterBar active={!!fStatus} onReset={() => setFStatus("")}>
            <FilterChip label="Status" value={fStatus} onChange={setFStatus} options={[{ value: "", label: "Semua" }, ...(Object.keys(STATUS) as Status[]).map((s) => ({ value: s, label: STATUS[s].label }))]} />
            <span className="filter-hint">Periode terkunci tidak dapat dihitung ulang.</span>
          </FilterBar>
          <ListToolbar onAdd={() => { setError(""); setMode("form"); }} addLabel="Hitung payroll baru" search={search} onSearch={setSearch} searchPlaceholder="Cari periode (mis. 2026-12)" count={rows?.length} onExport={rows ? () => exportCsv("rekap-payroll.csv", columns, rows) : undefined} />
          <DataTable columns={columns} rows={rows} onRowClick={(p) => router.push(`/payroll/${p._id}`)} emptyText={fStatus || search ? "Tidak ada periode yang cocok." : "Belum ada periode payroll. Klik tombol + untuk menghitung."}
            footer={sums && rows && rows.length > 0 ? <div className="dt-total"><span>Pendapatan {idr(sums.gross)} · Potongan {idr(sums.ded)} (tidak termasuk yang dibatalkan)</span><span>Total THP</span><b>{idr(sums.net)}</b></div> : undefined} />
        </>
      ) : (
        <form className="record-form" onSubmit={(e) => { e.preventDefault(); void run(); }} noValidate>
          <FormActions onSave={() => void run()} onCancel={() => setMode("list")} saving={busy} error={error} saveLabel="Hitung payroll" />
          <FormSection title="Periode">
            <FormRow label="Bulan periode" required hint={range ? `Rentang: ${idDate(range.start)} – ${idDate(range.end)}` : company ? "Pilih bulan periode" : "Memuat pengaturan cut-off…"}>
              <input className="finput" type="month" value={month} onChange={(e) => setMonth(e.target.value)} autoFocus />
            </FormRow>
          </FormSection>
          <p className="form-note"><Calculator size={15} /> Perhitungan mengikuti tanggal cut-off perusahaan dan mengambil master karyawan, absensi, insentif, lembur, potongan, serta patokan BPJS. Menghitung ulang periode yang masih draft akan menggantikan hasil sebelumnya.</p>
        </form>
      )}
    </main>
  );
}
