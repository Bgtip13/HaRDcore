"use client";
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Info, Trash2 } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { askConfirm, notify } from "@/lib/dialog";
import { Combobox } from "@/components/ui/combobox";
import { DataTable, exportCsv, type Column } from "@/components/ui/data-table";
import { FormActions, FormRow, FormSection } from "@/components/ui/form-parts";
import { FilterBar, FilterChip, ListToolbar, SubTabs } from "@/components/ui/list-parts";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Rec = { _id: string; taxYear: number; employerName: string; annualGross: number; annualDeductible: number; incomeTaxWithheld: number; note?: string; employee?: { nip: string; fullName: string } | null };
const money = (v: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(v);
const currentYear = new Date().getFullYear();
const blank = () => ({ employeeId: "", taxYear: String(currentYear), employerName: "", annualGross: "", annualDeductible: "", incomeTaxWithheld: "", note: "" });
type Form = ReturnType<typeof blank>;

export default function PriorTaxHistoryPage() {
  const employees = useQuery(api.masters.listEmployees, {}) as { _id: string; nip: string; fullName: string }[] | undefined;
  const records = useQuery(api.taxHistory.list, {}) as Rec[] | undefined;
  const add = useMutation(api.taxHistory.add);
  const remove = useMutation(api.taxHistory.remove);

  const [mode, setMode] = useState<"list" | "form">("list");
  const [search, setSearch] = useState("");
  const [fYear, setFYear] = useState("");
  const [form, setForm] = useState<Form>(blank());
  const [initial, setInitial] = useState<Form>(blank());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dirty = mode === "form" && JSON.stringify(form) !== JSON.stringify(initial);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const years = useMemo(() => [...new Set((records ?? []).map((r) => String(r.taxYear)))].sort().reverse(), [records]);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records?.filter((r) => (!fYear || String(r.taxYear) === fYear) && (!q || r.employee?.fullName.toLowerCase().includes(q) || r.employee?.nip.toLowerCase().includes(q) || r.employerName.toLowerCase().includes(q)));
  }, [records, search, fYear]);

  const columns: Column<Rec>[] = [
    { key: "nip", header: "NIP", value: (r) => r.employee?.nip, width: 110 },
    { key: "emp", header: "Karyawan", value: (r) => r.employee?.fullName, render: (r) => <b className="cell-strong">{r.employee?.fullName ?? "—"}</b> },
    { key: "year", header: "Tahun", value: (r) => r.taxYear, align: "center", width: 80 },
    { key: "employer", header: "Perusahaan Sebelumnya", value: (r) => r.employerName },
    { key: "gross", header: "Bruto", align: "right", value: (r) => r.annualGross, render: (r) => money(r.annualGross) },
    { key: "ded", header: "Pengurang", align: "right", value: (r) => r.annualDeductible, render: (r) => money(r.annualDeductible) },
    { key: "tax", header: "PPh 21 Dipotong", align: "right", value: (r) => r.incomeTaxWithheld, render: (r) => <b>{money(r.incomeTaxWithheld)}</b> },
    { key: "note", header: "Catatan", value: (r) => r.note },
    { key: "act", header: "", sortable: false, noExport: true, width: 56, render: (r) => <button className="table-action danger" aria-label="Hapus riwayat" onClick={() => del(r)}><Trash2 size={13} /></button> },
  ];

  function open(f: Form) { setForm(f); setInitial(f); setError(""); setMode("form"); }
  async function leave() {
    if (dirty && !(await askConfirm("Perubahan belum disimpan. Tutup formulir tanpa menyimpan?", { confirmLabel: "Tutup", danger: false }))) return;
    setMode("list");
  }
  async function del(r: Rec) {
    if (!(await askConfirm(`Hapus riwayat pajak ${r.employee?.fullName ?? ""} tahun ${r.taxYear}?`))) return;
    try { await remove({ id: r._id as any }); notify("Riwayat pajak dihapus.", "success"); } catch (e) { notify(e instanceof Error ? e.message : "Gagal menghapus"); }
  }
  async function submit(andNew: boolean) {
    if (!form.employeeId) { setError("Pilih karyawan terlebih dahulu."); return; }
    const year = Number(form.taxYear);
    if (!(year >= 2000 && year <= 2100)) { setError("Tahun pajak harus antara 2000 dan 2100."); return; }
    if (!form.employerName.trim()) { setError("Nama perusahaan sebelumnya wajib diisi."); return; }
    if ([form.annualGross, form.annualDeductible, form.incomeTaxWithheld].some((v) => v === "" || Number(v) < 0)) { setError("Bruto, pengurang, dan PPh 21 dipotong wajib diisi (tidak negatif)."); return; }
    setSaving(true); setError("");
    try {
      await add({ employeeId: form.employeeId as any, taxYear: year, employerName: form.employerName, annualGross: Number(form.annualGross), annualDeductible: Number(form.annualDeductible), incomeTaxWithheld: Number(form.incomeTaxWithheld), note: form.note || undefined });
      notify("Riwayat pajak tersimpan.", "success");
      if (andNew) open({ ...blank(), taxYear: form.taxYear }); else setMode("list");
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal menyimpan riwayat"); }
    finally { setSaving(false); }
  }

  const empOptions = employees?.map((x) => ({ value: x._id, label: x.fullName, code: x.nip }));

  return (
    <main className="content flush">
      <SubTabs mode={mode} onList={leave} formLabel="Data Baru" dirty={dirty} />
      {mode === "list" ? (
        <>
          <FilterBar active={!!fYear} onReset={() => setFYear("")}>
            <FilterChip label="Tahun" value={fYear} onChange={setFYear} options={[{ value: "", label: "Semua" }, ...years.map((y) => ({ value: y, label: y }))]} />
            <span className="filter-hint">Data dari bukti potong 1721-A1 perusahaan sebelumnya, digabung saat rekonsiliasi akhir tahun atau masa pajak terakhir.</span>
          </FilterBar>
          <ListToolbar onAdd={() => open(blank())} addLabel="Riwayat baru" search={search} onSearch={setSearch} searchPlaceholder="Cari karyawan atau perusahaan" count={rows?.length} onExport={rows ? () => exportCsv("riwayat-pajak.csv", columns, rows) : undefined} />
          <DataTable columns={columns} rows={rows} emptyText={fYear || search ? "Tidak ada riwayat yang cocok." : "Belum ada riwayat pajak sebelumnya."} />
        </>
      ) : (
        <form className="record-form" onSubmit={(e) => { e.preventDefault(); void submit(false); }} noValidate>
          <FormActions onSave={() => void submit(false)} onSaveNew={() => void submit(true)} onCancel={leave} saving={saving} error={error} dirty={dirty} />
          <FormSection title="Karyawan">
            <FormRow label="Karyawan" required><Combobox value={form.employeeId} onChange={(v) => set("employeeId", v)} options={empOptions} placeholder="Cari/Pilih karyawan…" /></FormRow>
            <FormRow label="Tahun pajak" required><input className="finput num" type="number" min="2000" max="2100" value={form.taxYear} onChange={(e) => set("taxYear", e.target.value)} /></FormRow>
            <FormRow label="Perusahaan sebelumnya" required><input className="finput" value={form.employerName} onChange={(e) => set("employerName", e.target.value)} /></FormRow>
            <FormRow label="Catatan / no. bukti potong"><input className="finput" value={form.note} onChange={(e) => set("note", e.target.value)} /></FormRow>
          </FormSection>
          <FormSection title="Angka dari 1721-A1 (Rp)">
            <FormRow label="Penghasilan bruto setahun" required><input className="finput num" type="number" min="0" step="1" value={form.annualGross} onChange={(e) => set("annualGross", e.target.value)} /></FormRow>
            <FormRow label="Total pengurang" required><input className="finput num" type="number" min="0" step="1" value={form.annualDeductible} onChange={(e) => set("annualDeductible", e.target.value)} /></FormRow>
            <FormRow label="PPh 21 telah dipotong" required><input className="finput num" type="number" min="0" step="1" value={form.incomeTaxWithheld} onChange={(e) => set("incomeTaxWithheld", e.target.value)} /></FormRow>
          </FormSection>
          <p className="form-note"><Info size={15} /> Gunakan angka dari bukti potong resmi. Jangan memasukkan PTKP sebagai pengurang; sistem menerapkan PTKP pada rekonsiliasi gabungan. Data yang telah dipakai payroll terkunci tidak dapat dihapus.</p>
        </form>
      )}
    </main>
  );
}
