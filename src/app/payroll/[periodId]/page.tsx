"use client";
import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import * as XLSX from "xlsx";
import { Download, FileText, Printer } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { askConfirm, askInput, notify } from "@/lib/dialog";
import { DataTable, type Column } from "@/components/ui/data-table";
import { ListToolbar } from "@/components/ui/list-parts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const money = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
const REFUND: Record<string, string> = { pending: "Menunggu persetujuan", approved: "Disetujui", paid: "Sudah dibayar" };
const PERIOD_STATUS: Record<string, { label: string; tone: string }> = { draft: { label: "Draft", tone: "warn" }, review: { label: "Review", tone: "info" }, approved: { label: "Disetujui", tone: "info" }, locked: { label: "Terkunci", tone: "ok" }, cancelled: { label: "Dibatalkan", tone: "off" } };

export default function PayrollDetail() {
  const params = useParams();
  const periodId = String(params.periodId);
  const items = useQuery(api.payroll.getPeriodItems, { periodId: periodId as any }) as any[] | undefined;
  const periods = useQuery(api.payroll.listPeriods, {}) as any[] | undefined;
  const period = periods?.find((p) => p._id === periodId);
  const generate = useMutation(api.payslips.generateForPeriod);
  const updateTax = useMutation(api.payroll.updateManualTax);
  const updateRefund = useMutation(api.payroll.updateTaxRefundStatus);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items?.filter((x) => !q || x.employeeSnapshot.fullName.toLowerCase().includes(q) || x.employeeSnapshot.nip.toLowerCase().includes(q));
  }, [items, search]);

  function exportExcel() {
    if (!items) return;
    const data = items.map((x) => ({ NIP: x.employeeSnapshot.nip, Karyawan: x.employeeSnapshot.fullName, Status: x.employeeSnapshot.status, "Gaji Pokok": x.earnings.baseSalary, Tunjangan: x.earnings.allowances, Insentif: x.earnings.incentives, Lembur: x.earnings.overtime, Pendapatan: x.earnings.gross, "Potongan Absensi": x.deductions.attendance, "BPJS Kesehatan": x.deductions.bpjsHealth, "BPJS TK": x.deductions.bpjsEmployment, "Potongan Lain": x.deductions.other, PPh21: x.deductions.incomeTax, "Total Potongan": x.deductions.total, THP: x.netPay }));
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(data), "Rekap Payroll");
    XLSX.writeFile(book, `HaRDcore-Payroll-${period?.periodKey ?? periodId}.xlsx`);
  }
  async function editTax(item: any) {
    const raw = await askInput(`Masukkan PPh 21 untuk ${item.employeeSnapshot.fullName}`, String(item.deductions.incomeTax));
    if (raw === null) return;
    const amount = Number(raw.replace(/[^\d.-]/g, ""));
    if (raw.trim() === "" || !Number.isFinite(amount) || amount < 0) { notify("Nominal PPh 21 tidak valid"); return; }
    try { await updateTax({ itemId: item._id, incomeTax: Math.round(amount) }); notify("PPh 21 diperbarui.", "success"); } catch (e) { notify(e instanceof Error ? e.message : "Gagal memperbarui pajak"); }
  }
  async function moveRefund(item: any) {
    const next = item.taxRefundStatus === "approved" ? "paid" : "approved";
    if (!(await askConfirm(next === "paid" ? `Tandai refund PPh 21 ${item.employeeSnapshot.fullName} sebagai sudah dibayar?` : `Setujui refund PPh 21 ${item.employeeSnapshot.fullName}?`, { confirmLabel: next === "paid" ? "Tandai dibayar" : "Setujui", danger: false }))) return;
    try { await updateRefund({ itemId: item._id, status: next }); notify("Status refund diperbarui.", "success"); } catch (e) { notify(e instanceof Error ? e.message : "Gagal memperbarui status refund"); }
  }
  async function createSlips() {
    setBusy(true);
    try { const r = await generate({ periodId: periodId as any }); notify(`${r.created} slip baru dibuat dari ${r.total} karyawan.`, "success"); }
    catch (e) { notify(e instanceof Error ? e.message : "Gagal membuat slip"); }
    finally { setBusy(false); }
  }

  const num = (key: string, header: string, get: (x: any) => number, bold = false): Column<any> => ({ key, header, align: "right", value: get, render: (x) => (bold ? <b>{money(get(x))}</b> : money(get(x))) });
  const columns: Column<any>[] = [
    { key: "nip", header: "NIP", value: (x) => x.employeeSnapshot.nip, width: 100, sticky: true },
    { key: "name", header: "Karyawan", value: (x) => x.employeeSnapshot.fullName, render: (x) => <b className="cell-strong">{x.employeeSnapshot.fullName}</b>, width: 200, sticky: true },
    num("base", "Gapok / Upah", (x) => x.earnings.baseSalary),
    num("allow", "Tunjangan", (x) => x.earnings.allowances),
    num("inc", "Insentif", (x) => x.earnings.incentives),
    num("ot", "Lembur", (x) => x.earnings.overtime),
    num("gross", "Pendapatan", (x) => x.earnings.gross, true),
    num("att", "Pot. Absensi", (x) => x.deductions.attendance),
    num("kes", "BPJS Kes", (x) => x.deductions.bpjsHealth),
    num("tk", "BPJS TK", (x) => x.deductions.bpjsEmployment),
    num("other", "Pot. Lain", (x) => x.deductions.other),
    num("tax", "PPh 21", (x) => x.deductions.incomeTax),
    num("ded", "Total Pot.", (x) => x.deductions.total, true),
    num("net", "THP", (x) => x.netPay, true),
    { key: "act", header: "Aksi Pajak / Refund", sortable: false, noExport: true, render: (x) => (
      <div className="payroll-actions">
        {x.deductions.incomeTax < 0 && <span className="refund-note">Refund: {REFUND[x.taxRefundStatus ?? "pending"] ?? x.taxRefundStatus}</span>}
        {!x.taxCalculation && <button className="table-action" onClick={() => editTax(x)}>Ubah PPh21</button>}
        {x.deductions.incomeTax < 0 && x.taxRefundStatus !== "paid" && <button className="table-action" onClick={() => moveRefund(x)}>{x.taxRefundStatus === "approved" ? "Tandai dibayar" : "Setujui refund"}</button>}
      </div>) },
  ];
  const st = period ? PERIOD_STATUS[period.status] : undefined;
  const canSlip = period?.status === "locked";

  return (
    <main className="content flush">
      <div className="settings-title no-print">Detail Payroll {period?.periodKey ?? ""} {st && <span className={`status-text ${st.tone}`} style={{ fontSize: 14 }}>{st.label}</span>}<small>Snapshot perhitungan saat periode dibuat.</small></div>
      <div className="metrics">
        <section className="metric-card"><div className="metric-top">Total Pendapatan</div><div className="metric-value">{period ? money(period.totals.gross) : "—"}</div></section>
        <section className="metric-card"><div className="metric-top">Total Potongan</div><div className="metric-value">{period ? money(period.totals.deductions) : "—"}</div></section>
        <section className="metric-card"><div className="metric-top">Gaji Bersih</div><div className="metric-value">{period ? money(period.totals.net) : "—"}</div></section>
        <section className="metric-card"><div className="metric-top">Karyawan</div><div className="metric-value">{period?.totals.employees ?? "—"}</div></section>
      </div>
      <div className="no-print">
        <ListToolbar search={search} onSearch={setSearch} searchPlaceholder="Cari NIP atau nama karyawan" count={rows?.length}
          extra={<>
            <button type="button" className="tool-btn wide" disabled={!items?.length} onClick={exportExcel}><Download size={16} /><span>Excel</span></button>
            <button type="button" className="tool-btn wide" onClick={() => window.print()}><Printer size={16} /><span>Cetak / PDF</span></button>
            <button type="button" className="save-btn" disabled={busy || !canSlip} onClick={createSlips} title={canSlip ? undefined : "Kunci periode payroll terlebih dahulu"}><FileText size={16} />{busy ? "Membuat…" : "Buat slip gaji"}</button>
          </>} />
        {period && !canSlip && <p className="filter-hint" style={{ margin: "-4px 0 10px" }}>Slip gaji hanya dapat dibuat setelah periode dikunci.</p>}
      </div>
      <DataTable columns={columns} rows={rows} rowKey={(x: any) => String(x._id)} loadingCols={8} emptyText={search ? "Tidak ada karyawan yang cocok." : "Belum ada rincian payroll."} />
    </main>
  );
}
