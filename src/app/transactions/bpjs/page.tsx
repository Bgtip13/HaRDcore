"use client";
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Edit3, Info, Trash2 } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { askConfirm, notify } from "@/lib/dialog";
import { Combobox } from "@/components/ui/combobox";
import { DataTable, exportCsv, type Column } from "@/components/ui/data-table";
import { FormActions, FormRow, FormSection } from "@/components/ui/form-parts";
import { ListToolbar, SubTabs } from "@/components/ui/list-parts";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = { _id: string; employeeId: string; healthAmount: number; employmentAmount: number; note?: string; employee?: { nip: string; fullName: string; bpjsKesNumber?: string; bpjsTkNumber?: string } | null };
type Emp = { _id: string; nip: string; fullName: string; position?: { name: string; baseSalary?: number } | null };
const money = (n: number) => new Intl.NumberFormat("id-ID").format(n);
const blank = () => ({ employeeId: "", health: "0", tk: "0", note: "" });
type Form = ReturnType<typeof blank>;

export default function BpjsPage() {
  const rows = useQuery(api.transactions.listBpjs, {}) as Row[] | undefined;
  const employees = useQuery(api.masters.listEmployees, { activeOnly: true }) as Emp[] | undefined;
  const save = useMutation(api.transactions.saveBpjs);
  const del = useMutation(api.transactions.deleteBpjs);

  const [mode, setMode] = useState<"list" | "form">("list");
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<Form>(blank());
  const [initial, setInitial] = useState<Form>(blank());
  const [editId, setEditId] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dirty = mode === "form" && JSON.stringify(form) !== JSON.stringify(initial);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const base = employees?.find((x) => x._id === form.employeeId)?.position?.baseSalary ?? 0;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows?.filter((r) => !q || r.employee?.fullName.toLowerCase().includes(q) || r.employee?.nip.toLowerCase().includes(q));
  }, [rows, search]);

  const columns: Column<Row>[] = [
    { key: "nip", header: "NIP", value: (r) => r.employee?.nip, width: 110 },
    { key: "name", header: "Nama Karyawan", value: (r) => r.employee?.fullName, render: (r) => <b className="cell-strong">{r.employee?.fullName ?? "—"}</b> },
    { key: "kesno", header: "No. BPJS Kes", value: (r) => r.employee?.bpjsKesNumber },
    { key: "tkno", header: "No. BPJS TK", value: (r) => r.employee?.bpjsTkNumber },
    { key: "health", header: "BPJS Kesehatan", align: "right", value: (r) => r.healthAmount, render: (r) => money(r.healthAmount) },
    { key: "tk", header: "BPJS TK", align: "right", value: (r) => r.employmentAmount, render: (r) => money(r.employmentAmount) },
    { key: "total", header: "Total", align: "right", value: (r) => r.healthAmount + r.employmentAmount, render: (r) => <b>{money(r.healthAmount + r.employmentAmount)}</b> },
    { key: "note", header: "Keterangan", value: (r) => r.note },
    { key: "act", header: "", sortable: false, noExport: true, width: 84, render: (r) => (
      <span className="row-actions" onClick={(e) => e.stopPropagation()}>
        <button className="table-action" aria-label="Ubah" onClick={() => edit(r)}><Edit3 size={13} /></button>
        <button className="table-action danger" aria-label="Hapus" onClick={() => remove(r)}><Trash2 size={13} /></button>
      </span>) },
  ];

  function open(f: Form, id?: string) { setForm(f); setInitial(f); setEditId(id); setError(""); setMode("form"); }
  function edit(r: Row) { open({ employeeId: r.employeeId, health: String(r.healthAmount), tk: String(r.employmentAmount), note: r.note ?? "" }, r._id); }
  async function leave() {
    if (dirty && !(await askConfirm("Perubahan belum disimpan. Tutup formulir tanpa menyimpan?", { confirmLabel: "Tutup", danger: false }))) return;
    setMode("list");
  }
  async function remove(r: Row) {
    if (!(await askConfirm(`Hapus patokan BPJS ${r.employee?.fullName ?? ""}?`))) return;
    try { await del({ id: r._id as any }); notify("Patokan BPJS dihapus.", "success"); } catch (e) { notify(e instanceof Error ? e.message : "Gagal menghapus"); }
  }
  // Memilih karyawan mengisi saran nominal dari upah pokok jabatan; tetap bisa diubah manual.
  function choose(id: string) {
    const b = employees?.find((x) => x._id === id)?.position?.baseSalary ?? 0;
    setForm((f) => ({ ...f, employeeId: id, health: String(Math.round(Math.min(b, 12000000) * 0.01)), tk: String(Math.round(b * 0.03)) }));
  }
  async function submit(andNew: boolean) {
    if (!form.employeeId) { setError("Karyawan wajib dipilih."); return; }
    const health = Number(form.health), tk = Number(form.tk);
    if (!(health >= 0) || !(tk >= 0)) { setError("Nominal BPJS tidak boleh negatif."); return; }
    setSaving(true); setError("");
    try {
      await save({ id: editId as any, employeeId: form.employeeId as any, healthAmount: health, employmentAmount: tk, effectiveFrom: Date.now(), note: form.note });
      notify("Patokan BPJS tersimpan.", "success");
      if (andNew) open(blank()); else setMode("list");
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal menyimpan"); }
    finally { setSaving(false); }
  }

  const empOptions = employees?.map((x) => ({ value: x._id, label: x.fullName, code: x.nip, sub: x.position?.name }));
  const sumAll = filtered?.reduce((s, r) => s + r.healthAmount + r.employmentAmount, 0) ?? 0;

  return (
    <main className="content flush">
      <SubTabs mode={mode} onList={leave} formLabel={editId ? "Ubah BPJS" : "Data Baru"} dirty={dirty} />
      {mode === "list" ? (
        <>
          <p className="form-note" style={{ marginTop: 0, marginBottom: 12 }}><Info size={15} /> Patokan potongan BPJS per karyawan (cadangan perhitungan). Nomor BPJS TK dan Kesehatan diisi di Data Karyawan.</p>
          <ListToolbar onAdd={() => open(blank())} addLabel="BPJS baru" search={search} onSearch={setSearch} searchPlaceholder="Cari NIP atau nama karyawan" count={filtered?.length} onExport={filtered ? () => exportCsv("bpjs.csv", columns, filtered) : undefined} />
          <DataTable columns={columns} rows={filtered} onRowClick={edit} emptyText={search ? "Tidak ada data yang cocok." : "Belum ada patokan BPJS."}
            footer={filtered && filtered.length > 0 ? <div className="dt-total"><span>Total patokan potongan</span><b>Rp {money(sumAll)}</b></div> : undefined} />
        </>
      ) : (
        <form className="record-form" onSubmit={(e) => { e.preventDefault(); void submit(false); }} noValidate>
          <FormActions onSave={() => void submit(false)} onSaveNew={editId ? undefined : () => void submit(true)} onCancel={leave} saving={saving} error={error} dirty={dirty} />
          <FormSection title="Patokan BPJS">
            <FormRow label="Karyawan" required><Combobox value={form.employeeId} onChange={choose} options={empOptions} placeholder="Cari/Pilih karyawan…" clearable={!editId} /></FormRow>
            <FormRow label="Upah pokok (Rp)" hint="Dari jabatan karyawan"><input className="finput num" readOnly value={money(base)} tabIndex={-1} /></FormRow>
            <FormRow label="BPJS Kesehatan (1%)" hint="Basis maksimal Rp12.000.000"><input className="finput num" type="number" min="0" value={form.health} onChange={(e) => set("health", e.target.value)} /></FormRow>
            <FormRow label="BPJS TK (3%)" hint="JHT 2% + JP 1%"><input className="finput num" type="number" min="0" value={form.tk} onChange={(e) => set("tk", e.target.value)} /></FormRow>
            <FormRow label="Keterangan" full><input className="finput" value={form.note} onChange={(e) => set("note", e.target.value)} /></FormRow>
          </FormSection>
          <p className="form-note"><Info size={15} /> Memilih karyawan mengisi nominal otomatis dari parameter produk ini. Periksa batas upah dan ketentuan kepesertaan terbaru sebelum produksi.</p>
        </form>
      )}
    </main>
  );
}
