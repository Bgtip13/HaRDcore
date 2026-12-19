"use client";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Edit3, Info, Trash2 } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { askConfirm, notify } from "@/lib/dialog";
import { DataTable, exportCsv, type Column } from "@/components/ui/data-table";
import { FormActions, FormRow, FormSection } from "@/components/ui/form-parts";
import { FilterBar, ListToolbar, SubTabs } from "@/components/ui/list-parts";
import { wibDateKey, wibMonthKey } from "@/lib/wib";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Holiday = { _id: string; dateKey: string; name: string; source: string; attendanceCode?: string; isAnnouncedOff?: boolean; isWorkingDayOverride?: boolean };
type Override = "default" | "holiday" | "working";
const monthNow = wibMonthKey();
const blank = () => ({ dateKey: wibDateKey(), name: "", source: "Manual", override: "default" as Override, attendanceCode: "", isAnnouncedOff: false });
type Form = ReturnType<typeof blank>;
const OVERRIDE_LABEL = (v?: boolean) => (v === true ? "Tetap masuk" : v === false ? "Libur" : "Default libur");
const autoCode = (dateKey: string) => (new Date(`${dateKey}T00:00:00Z`).getUTCDay() === 6 ? "S (otomatis)" : "Z (otomatis)");

export default function HolidaysPage() {
  const [month, setMonth] = useState(monthNow);
  const [search, setSearch] = useState("");
  const all = useQuery(api.holidays.list, { month }) as Holiday[] | undefined;
  const save = useMutation(api.holidays.save);
  const remove = useMutation(api.holidays.remove);

  const [mode, setMode] = useState<"list" | "form">("list");
  const [form, setForm] = useState<Form>(blank());
  const [initial, setInitial] = useState<Form>(blank());
  const [editId, setEditId] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dirty = mode === "form" && JSON.stringify(form) !== JSON.stringify(initial);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const q = search.trim().toLowerCase();
  const rows = all?.filter((r) => !q || r.name.toLowerCase().includes(q) || r.dateKey.includes(q));

  const columns: Column<Holiday>[] = [
    { key: "date", header: "Tanggal", value: (r) => r.dateKey, width: 120 },
    { key: "name", header: "Nama Hari Libur", value: (r) => r.name, render: (r) => <b className="cell-strong">{r.name}</b> },
    { key: "source", header: "Sumber", value: (r) => r.source },
    { key: "code", header: "Kode", value: (r) => r.attendanceCode ?? autoCode(r.dateKey) },
    { key: "kind", header: "Jenis", value: (r) => (r.isAnnouncedOff ? "Diliburkan perusahaan" : "Libur biasa (dibayar)") },
    { key: "wd", header: "Status Hari Kerja", value: (r) => OVERRIDE_LABEL(r.isWorkingDayOverride) },
    { key: "act", header: "", sortable: false, noExport: true, width: 84, render: (r) => (
      <span className="row-actions" onClick={(e) => e.stopPropagation()}>
        <button className="table-action" aria-label={`Ubah ${r.name}`} onClick={() => edit(r)}><Edit3 size={13} /></button>
        <button className="table-action danger" aria-label={`Hapus ${r.name}`} onClick={() => del(r)}><Trash2 size={13} /></button>
      </span>) },
  ];

  function open(f: Form, id?: string) { setForm(f); setInitial(f); setEditId(id); setError(""); setMode("form"); }
  // Catatan: status hari kerja yang kosong tetap "default" saat diubah (sebelumnya diam-diam menjadi "Tetap libur").
  function edit(r: Holiday) { open({ dateKey: r.dateKey, name: r.name, source: r.source, override: r.isWorkingDayOverride === true ? "working" : r.isWorkingDayOverride === false ? "holiday" : "default", attendanceCode: r.attendanceCode ?? "", isAnnouncedOff: r.isAnnouncedOff === true }, r._id); }
  async function leave() {
    if (dirty && !(await askConfirm("Perubahan belum disimpan. Tutup formulir tanpa menyimpan?", { confirmLabel: "Tutup", danger: false }))) return;
    setMode("list");
  }
  async function del(r: Holiday) {
    if (!(await askConfirm(`Hapus hari libur ${r.name} (${r.dateKey})?`))) return;
    try { await remove({ id: r._id as any }); notify("Hari libur dihapus.", "success"); } catch (e) { notify(e instanceof Error ? e.message : "Gagal menghapus"); }
  }
  async function submit(andNew: boolean) {
    if (!form.dateKey || !form.name.trim()) { setError("Tanggal dan nama hari libur wajib diisi."); return; }
    setSaving(true); setError("");
    try {
      await save({ dateKey: form.dateKey, name: form.name, source: form.source, isWorkingDayOverride: form.override === "default" ? undefined : form.override === "working", attendanceCode: form.attendanceCode || undefined, isAnnouncedOff: form.isAnnouncedOff || undefined, id: editId as any } as any);
      notify("Hari libur tersimpan.", "success");
      if (andNew) open({ ...blank(), source: form.source }); else setMode("list");
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal menyimpan"); }
    finally { setSaving(false); }
  }
  const monthLabel = new Date(`${month}-01T00:00:00`).toLocaleDateString("id-ID", { month: "long", year: "numeric" });

  return (
    <main className="content flush">
      <SubTabs mode={mode} onList={leave} formLabel={editId ? "Ubah Hari Libur" : "Data Baru"} dirty={dirty} />
      {mode === "list" ? (
        <>
          <FilterBar>
            <label className="month-picker" title="Bulan"><span className="mp-label">Bulan:</span><input type="month" value={month} onChange={(e) => setMonth(e.target.value || monthNow)} aria-label="Bulan" /></label>
            <span className="filter-hint">Libur nasional, cuti bersama, ijin, dan libur HUT dibayar. Perbarui manual dari SKB pemerintah.</span>
          </FilterBar>
          <ListToolbar onAdd={() => open(blank())} addLabel="Hari libur baru" search={search} onSearch={setSearch} searchPlaceholder="Cari nama atau tanggal" count={rows?.length} onExport={rows ? () => exportCsv(`hari-libur-${month}.csv`, columns, rows) : undefined} />
          <DataTable columns={columns} rows={rows} onRowClick={edit} emptyText={q ? "Tidak ada hari libur yang cocok." : `Belum ada hari libur pada ${monthLabel}. Tambahkan manual atau impor dari Excel.`} />
        </>
      ) : (
        <form className="record-form" onSubmit={(e) => { e.preventDefault(); void submit(false); }} noValidate>
          <FormActions onSave={() => void submit(false)} onSaveNew={editId ? undefined : () => void submit(true)} onCancel={leave} saving={saving} error={error} dirty={dirty} />
          <FormSection title="Hari libur">
            <FormRow label="Tanggal" required><input className="finput" type="date" value={form.dateKey} onChange={(e) => set("dateKey", e.target.value)} autoFocus /></FormRow>
            <FormRow label="Nama hari libur" required><input className="finput" value={form.name} onChange={(e) => set("name", e.target.value)} /></FormRow>
            <FormRow label="Sumber"><input className="finput" value={form.source} onChange={(e) => set("source", e.target.value)} placeholder="SKB 3 Menteri / Manual" /></FormRow>
            <FormRow label="Kode absensi"><select className="finput" value={form.attendanceCode} onChange={(e) => set("attendanceCode", e.target.value)}><option value="">Otomatis (Z, atau S bila hari Sabtu)</option><option value="Z">Z — Libur nasional</option><option value="S">S — Libur nasional hari Sabtu</option><option value="J">J — Libur HUT perusahaan</option><option value="G">G — Cuti bersama</option></select></FormRow>
            <FormRow label="Status hari kerja"><select className="finput" value={form.override} onChange={(e) => set("override", e.target.value as Override)}><option value="default">Ikuti default libur</option><option value="holiday">Tetap libur</option><option value="working">Tetap masuk kerja</option></select></FormRow>
            <FormRow label="Diliburkan perusahaan" full hint="Centang bila karyawan diliburkan dan perlu kompensasi cuti: grade 80 usia di bawah 50 th dipotongkan cuti haid dulu, lalu cuti tahun, baru digaji 20%."><input type="checkbox" className="fcheck" checked={form.isAnnouncedOff} onChange={(e) => set("isAnnouncedOff", e.target.checked)} /></FormRow>
          </FormSection>
          <p className="form-note"><Info size={15} /> Tanpa kode yang dipilih, sistem memakai Z untuk hari biasa dan S untuk hari Sabtu.</p>
        </form>
      )}
    </main>
  );
}
