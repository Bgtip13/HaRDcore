"use client";
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Edit3, Trash2 } from "lucide-react";
import { api } from "../../convex/_generated/api";
import { askConfirm, notify } from "@/lib/dialog";
import { Combobox } from "@/components/ui/combobox";
import { DataTable, exportCsv, type Column } from "@/components/ui/data-table";
import { FormActions, FormRow, FormSection } from "@/components/ui/form-parts";
import { FilterBar, ListToolbar, SubTabs } from "@/components/ui/list-parts";
import { wibDateKey, wibEndOfDay, wibMonthKey, wibStartOfDay } from "@/lib/wib";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Kind = "incentives" | "overtime" | "deductions";
type Row = { _id: string; date: number; employeeId: string; employee?: { nip: string; fullName: string } | null; description?: string; value?: number; commission?: number; hours?: number; hourlyRate?: number; category?: string; amount?: number; total?: number };

const money = (n: number | undefined) => new Intl.NumberFormat("id-ID").format(n ?? 0);
const todayKey = () => wibDateKey();
const monthKey = () => wibMonthKey();
const blank = () => ({ employeeId: "", date: todayKey(), description: "", value: "0", commission: "0", hours: "1", hourlyRate: "0", category: "Kasbon", amount: "0" });
type Form = ReturnType<typeof blank>;
const LABEL: Record<Kind, string> = { incentives: "Insentif", overtime: "Lembur", deductions: "Potongan" };

export function TransactionRegister({ kind, title, description }: { kind: Kind; title: string; description: string }) {
  const [month, setMonth] = useState(monthKey());
  const selected = month || monthKey();
  const [year, mon] = selected.split("-").map(Number);
  const args = { from: wibStartOfDay(`${selected}-01`), to: wibEndOfDay(`${selected}-${String(new Date(year, mon, 0).getDate()).padStart(2, "0")}`) };

  const incentives = useQuery(api.transactions.listIncentives, kind === "incentives" ? args : "skip");
  const overtime = useQuery(api.transactions.listOvertime, kind === "overtime" ? args : "skip");
  const deductions = useQuery(api.transactions.listDeductions, kind === "deductions" ? args : "skip");
  const all = (kind === "incentives" ? incentives : kind === "overtime" ? overtime : deductions) as Row[] | undefined;
  const employees = useQuery(api.masters.listEmployees, { activeOnly: true }) as { _id: string; nip: string; fullName: string; position?: { name: string } | null }[] | undefined;
  const saveIncentive = useMutation(api.transactions.saveIncentive);
  const saveOvertime = useMutation(api.transactions.saveOvertime);
  const saveDeduction = useMutation(api.transactions.saveDeduction);
  const deleteIncentive = useMutation(api.transactions.deleteIncentive);
  const deleteOvertime = useMutation(api.transactions.deleteOvertime);
  const deleteDeduction = useMutation(api.transactions.deleteDeduction);

  const [mode, setMode] = useState<"list" | "form">("list");
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<Form>(blank());
  const [initial, setInitial] = useState<Form>(blank());
  const [editId, setEditId] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dirty = mode === "form" && JSON.stringify(form) !== JSON.stringify(initial);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all?.filter((r) => !q || r.employee?.fullName.toLowerCase().includes(q) || r.employee?.nip.toLowerCase().includes(q) || (r.description ?? "").toLowerCase().includes(q));
  }, [all, search]);
  const sum = rows?.reduce((s, r) => s + ((kind === "deductions" ? r.amount : r.total) ?? 0), 0) ?? 0;

  const base: Column<Row>[] = [
    { key: "date", header: "Tanggal", value: (r) => r.date, render: (r) => new Date(r.date).toLocaleDateString("id-ID"), width: 110 },
    { key: "nip", header: "NIP", value: (r) => r.employee?.nip, width: 110 },
    { key: "emp", header: "Karyawan", value: (r) => r.employee?.fullName, render: (r) => <b className="cell-strong">{r.employee?.fullName ?? "—"}</b> },
  ];
  const specific: Column<Row>[] = kind === "incentives" ? [
    { key: "desc", header: "Keterangan", value: (r) => r.description },
    { key: "value", header: "Nilai", align: "right", value: (r) => r.value, render: (r) => money(r.value) },
    { key: "comm", header: "Komisi", align: "right", value: (r) => r.commission, render: (r) => money(r.commission) },
    { key: "total", header: "Total", align: "right", value: (r) => r.total, render: (r) => <b>{money(r.total)}</b> },
  ] : kind === "overtime" ? [
    { key: "desc", header: "Keterangan", value: (r) => r.description },
    { key: "hours", header: "Jam", align: "right", value: (r) => r.hours },
    { key: "rate", header: "Tarif/Jam", align: "right", value: (r) => r.hourlyRate, render: (r) => money(r.hourlyRate) },
    { key: "total", header: "Total", align: "right", value: (r) => r.total, render: (r) => <b>{money(r.total)}</b> },
  ] : [
    { key: "cat", header: "Kategori", value: (r) => r.category },
    { key: "desc", header: "Keterangan", value: (r) => r.description },
    { key: "amount", header: "Nominal", align: "right", value: (r) => r.amount, render: (r) => <b>{money(r.amount)}</b> },
  ];
  const columns: Column<Row>[] = [...base, ...specific, { key: "act", header: "", sortable: false, noExport: true, width: 84, render: (r) => (
    <span className="row-actions" onClick={(e) => e.stopPropagation()}>
      <button className="table-action" aria-label="Ubah transaksi" onClick={() => edit(r)}><Edit3 size={13} /></button>
      <button className="table-action danger" aria-label="Hapus transaksi" onClick={() => remove(r._id)}><Trash2 size={13} /></button>
    </span>) }];

  function open(f: Form, id?: string) { setForm(f); setInitial(f); setEditId(id); setError(""); setMode("form"); }
  function edit(r: Row) {
    open({ employeeId: r.employeeId, date: wibDateKey(r.date), description: r.description ?? "", value: String(r.value ?? 0), commission: String(r.commission ?? 0), hours: String(r.hours ?? 1), hourlyRate: String(r.hourlyRate ?? 0), category: r.category ?? "Kasbon", amount: String(r.amount ?? 0) }, r._id);
  }
  async function leave() {
    if (dirty && !(await askConfirm("Perubahan belum disimpan. Tutup formulir tanpa menyimpan?", { confirmLabel: "Tutup", danger: false }))) return;
    setMode("list");
  }
  async function remove(id: string) {
    if (!(await askConfirm("Hapus transaksi ini?"))) return;
    try {
      if (kind === "incentives") await deleteIncentive({ id: id as any });
      else if (kind === "overtime") await deleteOvertime({ id: id as any });
      else await deleteDeduction({ id: id as any });
      notify("Transaksi dihapus.", "success");
    } catch (e) { notify(e instanceof Error ? e.message : "Gagal menghapus"); }
  }
  async function submit(andNew: boolean) {
    if (!form.employeeId) { setError("Karyawan wajib dipilih."); return; }
    if (!form.date) { setError("Tanggal wajib diisi."); return; }
    if (kind === "incentives" && !form.description.trim()) { setError("Keterangan project/target wajib diisi."); return; }
    if (kind === "deductions" && !form.category.trim()) { setError("Kategori wajib diisi."); return; }
    setSaving(true); setError("");
    const common = { id: editId as any, employeeId: form.employeeId as any, date: wibStartOfDay(form.date) };
    try {
      if (kind === "incentives") await saveIncentive({ ...common, description: form.description, value: Number(form.value), commission: Number(form.commission) });
      else if (kind === "overtime") await saveOvertime({ ...common, description: form.description, hours: Number(form.hours), hourlyRate: Number(form.hourlyRate) });
      else await saveDeduction({ ...common, category: form.category, description: form.description, amount: Number(form.amount) });
      notify("Transaksi tersimpan.", "success");
      // "Simpan & baru" mempertahankan tanggal agar input berurutan cepat.
      if (andNew) open({ ...blank(), date: form.date, category: form.category }); else setMode("list");
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal menyimpan"); }
    finally { setSaving(false); }
  }

  const empOptions = employees?.map((x) => ({ value: x._id, label: x.fullName, code: x.nip, sub: x.position?.name }));
  const monthLabel = new Date(year, mon - 1, 1).toLocaleDateString("id-ID", { month: "long", year: "numeric" });

  return (
    <main className="content flush">
      <SubTabs mode={mode} onList={leave} formLabel={editId ? `Ubah ${LABEL[kind]}` : "Data Baru"} dirty={dirty} />
      {mode === "list" ? (
        <>
          <FilterBar>
            <label className="month-picker" title="Periode"><span className="mp-label">Periode:</span><input type="month" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Periode" /></label>
            <span className="filter-hint">{description}</span>
          </FilterBar>
          <ListToolbar onAdd={() => open(blank())} addLabel={`${LABEL[kind]} baru`} search={search} onSearch={setSearch} searchPlaceholder="Cari NIP, nama, atau keterangan" count={rows?.length} onExport={rows ? () => exportCsv(`${LABEL[kind].toLowerCase()}-${selected}.csv`, columns, rows) : undefined} />
          <DataTable columns={columns} rows={rows} onRowClick={edit} emptyText={search ? "Tidak ada transaksi yang cocok." : `Belum ada ${LABEL[kind].toLowerCase()} pada ${monthLabel}.`}
            footer={rows && rows.length > 0 ? <div className="dt-total"><span>Total {LABEL[kind].toLowerCase()} · {monthLabel}</span><b>Rp {money(sum)}</b></div> : undefined} />
        </>
      ) : (
        <form className="record-form" onSubmit={(e) => { e.preventDefault(); void submit(false); }} noValidate>
          <FormActions onSave={() => void submit(false)} onSaveNew={editId ? undefined : () => void submit(true)} onCancel={leave} saving={saving} error={error} dirty={dirty} />
          <FormSection title={title}>
            <FormRow label="Karyawan" required><Combobox value={form.employeeId} onChange={(v) => set("employeeId", v)} options={empOptions} placeholder="Cari/Pilih karyawan…" clearable={!editId} /></FormRow>
            <FormRow label="Tanggal" required><input className="finput" type="date" value={form.date} onChange={(e) => set("date", e.target.value)} /></FormRow>
            {kind === "incentives" && <>
              <FormRow label="Project / target" required full><input className="finput" value={form.description} onChange={(e) => set("description", e.target.value)} /></FormRow>
              <FormRow label="Nilai"><input className="finput num" type="number" min="0" value={form.value} onChange={(e) => set("value", e.target.value)} /></FormRow>
              <FormRow label="Komisi"><input className="finput num" type="number" min="0" value={form.commission} onChange={(e) => set("commission", e.target.value)} /></FormRow>
            </>}
            {kind === "overtime" && <>
              <FormRow label="Keterangan" full><input className="finput" value={form.description} onChange={(e) => set("description", e.target.value)} /></FormRow>
              <FormRow label="Jam"><input className="finput num" type="number" min="0.1" step="0.1" value={form.hours} onChange={(e) => set("hours", e.target.value)} /></FormRow>
              <FormRow label="Tarif per jam"><input className="finput num" type="number" min="0" value={form.hourlyRate} onChange={(e) => set("hourlyRate", e.target.value)} /></FormRow>
            </>}
            {kind === "deductions" && <>
              <FormRow label="Kategori" required><input className="finput" list="kategori-potongan" value={form.category} onChange={(e) => set("category", e.target.value)} /><datalist id="kategori-potongan"><option value="Kasbon" /><option value="Denda" /><option value="Koperasi" /><option value="Lainnya" /></datalist></FormRow>
              <FormRow label="Nominal"><input className="finput num" type="number" min="0" value={form.amount} onChange={(e) => set("amount", e.target.value)} /></FormRow>
              <FormRow label="Keterangan" full><input className="finput" value={form.description} onChange={(e) => set("description", e.target.value)} /></FormRow>
            </>}
          </FormSection>
        </form>
      )}
    </main>
  );
}
