"use client";
import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Download, Edit3, Trash2, Upload } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { askConfirm, notify } from "@/lib/dialog";
import { downloadOvertimeData, downloadOvertimeTemplate, parseOvertimeFile } from "@/lib/overtime-excel";
import { Combobox } from "@/components/ui/combobox";
import { DataTable, exportCsv, type Column } from "@/components/ui/data-table";
import { FormActions, FormRow, FormSection } from "@/components/ui/form-parts";
import { FilterBar, FilterChip, ListToolbar, SubTabs } from "@/components/ui/list-parts";
import { wibDateKey, wibMonthKey, wibStartOfDay } from "@/lib/wib";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Detail = { _id: string; dateKey: string; nip: string; fullName: string; employeeId: string; description?: string; kind: "routine" | "emergency"; hours: number };
type Sum = { routine: number; emergency: number };
const thisMonth = wibMonthKey();
const KIND_LABEL: Record<string, string> = { routine: "Rutin", emergency: "Emergency" };
const hrs = (n: number) => String(Math.round(n * 100) / 100);
const blank = () => ({ employeeId: "", dateKey: wibDateKey(), description: "", hours: "1", kind: "routine" });
type Form = ReturnType<typeof blank>;

export default function OvertimePage() {
  const [month, setMonth] = useState(thisMonth);
  const [view, setView] = useState<"detail" | "daily" | "monthly">("detail");
  const [split, setSplit] = useState(true);
  const [search, setSearch] = useState("");
  const [fKind, setFKind] = useState("");
  const recap = useQuery(api.overtime.recap, { month }) as { rows: Detail[]; daily: (Sum & { dateKey: string })[]; byEmployee: (Sum & { nip: string; fullName: string })[]; total: Sum } | undefined;
  const employees = useQuery(api.masters.listEmployees, { activeOnly: true }) as { _id: string; nip: string; fullName: string; position?: { name: string } | null }[] | undefined;
  const save = useMutation(api.transactions.saveOvertime);
  const remove = useMutation(api.transactions.deleteOvertime);
  const importRows = useMutation(api.overtime.importRows);
  const fileRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<"list" | "form">("list");
  const [editId, setEditId] = useState<string>();
  const [form, setForm] = useState<Form>(blank());
  const [initial, setInitial] = useState<Form>(blank());
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [importLog, setImportLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const dirty = mode === "form" && JSON.stringify(form) !== JSON.stringify(initial);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const q = search.trim().toLowerCase();
  const detail = useMemo(() => recap?.rows.filter((r) => (!fKind || r.kind === fKind) && (!q || r.fullName.toLowerCase().includes(q) || r.nip.toLowerCase().includes(q) || (r.description ?? "").toLowerCase().includes(q))), [recap, fKind, q]);
  const byEmp = useMemo(() => recap?.byEmployee.filter((r) => !q || r.fullName.toLowerCase().includes(q) || r.nip.toLowerCase().includes(q)), [recap, q]);
  const daily = recap?.daily;
  const combined = (r: Sum) => r.routine + r.emergency;

  const sumCols = (): Column<any>[] => split
    ? [{ key: "r", header: "Rutin (jam)", align: "right", value: (r) => r.routine, render: (r) => hrs(r.routine) }, { key: "e", header: "Emergency (jam)", align: "right", value: (r) => r.emergency, render: (r) => hrs(r.emergency) }, { key: "t", header: "Total (jam)", align: "right", value: combined, render: (r) => <b>{hrs(combined(r))}</b> }]
    : [{ key: "t", header: "Total (jam)", align: "right", value: combined, render: (r) => <b>{hrs(combined(r))}</b> }];

  const detailCols: Column<Detail>[] = [
    { key: "date", header: "Tanggal", value: (r) => r.dateKey, width: 110 },
    { key: "nip", header: "NRP", value: (r) => r.nip, width: 110 },
    { key: "name", header: "Nama", value: (r) => r.fullName, render: (r) => <b className="cell-strong">{r.fullName}</b> },
    { key: "desc", header: "Ket", value: (r) => r.description },
    { key: "kind", header: "Jenis", value: (r) => KIND_LABEL[r.kind], render: (r) => <span className={`status-text ${r.kind === "emergency" ? "off" : "ok"}`}>{KIND_LABEL[r.kind]}</span> },
    { key: "hours", header: "Lama (jam)", align: "right", value: (r) => r.hours, render: (r) => hrs(r.hours) },
    { key: "act", header: "", sortable: false, noExport: true, width: 84, render: (r) => (
      <span className="row-actions" onClick={(e) => e.stopPropagation()}>
        <button className="table-action" aria-label="Ubah" onClick={() => edit(r)}><Edit3 size={13} /></button>
        <button className="table-action danger" aria-label="Hapus" onClick={() => del(r)}><Trash2 size={13} /></button>
      </span>) },
  ];
  const dailyCols: Column<Sum & { dateKey: string }>[] = [{ key: "d", header: "Tanggal", value: (r) => r.dateKey }, ...sumCols()];
  const empCols: Column<Sum & { nip: string; fullName: string }>[] = [{ key: "n", header: "NRP", value: (r) => r.nip, width: 110 }, { key: "f", header: "Nama", value: (r) => r.fullName, render: (r) => <b className="cell-strong">{r.fullName}</b> }, ...sumCols()];

  function open(f: Form, id?: string) { setForm(f); setInitial(f); setEditId(id); setError(""); setMode("form"); }
  function edit(r: Detail) { open({ employeeId: r.employeeId, dateKey: r.dateKey, description: r.description ?? "", hours: String(r.hours), kind: r.kind }, r._id); }
  async function leave() {
    if (dirty && !(await askConfirm("Perubahan belum disimpan. Tutup formulir tanpa menyimpan?", { confirmLabel: "Tutup", danger: false }))) return;
    setMode("list");
  }
  async function del(r: Detail) {
    if (!(await askConfirm(`Hapus lembur ${r.fullName} tanggal ${r.dateKey}?`))) return;
    try { await remove({ id: r._id as any }); notify("Data lembur dihapus.", "success"); } catch (err) { notify(err instanceof Error ? err.message : "Gagal menghapus"); }
  }
  async function submit(andNew: boolean) {
    if (!form.employeeId) { setError("Karyawan wajib dipilih."); return; }
    const h = Number(form.hours);
    if (!form.dateKey || !(h >= 0.25 && h <= 24)) { setError("Tanggal wajib diisi dan lama lembur harus 0,25–24 jam."); return; }
    setSaving(true); setError("");
    try {
      await save({ id: editId as any, employeeId: form.employeeId as any, date: wibStartOfDay(form.dateKey), description: form.description || undefined, hours: h, kind: form.kind as any });
      notify("Lembur tersimpan.", "success");
      if (andNew) open({ ...blank(), dateKey: form.dateKey, kind: form.kind }); else setMode("list");
    } catch (err) { setError(err instanceof Error ? err.message : "Gagal menyimpan"); }
    finally { setSaving(false); }
  }
  async function upload(file: File) {
    setBusy(true); setImportLog([]);
    try {
      const rows = await parseOvertimeFile(file);
      if (!rows.length) { setImportLog(["Tidak ada baris data yang terbaca. Pakai template dari tombol Template."]); return; }
      let created = 0, skipped = 0, failed = 0; const log: string[] = [];
      for (let i = 0; i < rows.length; i += 200) {
        const r: any = await importRows({ rows: rows.slice(i, i + 200) });
        created += r.created; skipped += r.skipped; failed += r.failed;
        for (const x of r.results) if (!x.ok) log.push(`Baris ${i + x.row + 1}: ${x.message}`); // +1 untuk baris header
      }
      setImportLog([`${created} baris tersimpan, ${skipped} sudah ada (dilewati), ${failed} gagal.`, ...log]);
    } catch (err) { setImportLog([err instanceof Error ? err.message : "Gagal membaca file"]); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  const empOptions = employees?.map((x) => ({ value: x._id, label: x.fullName, code: x.nip, sub: x.position?.name }));
  const total = recap?.total;
  const count = view === "detail" ? detail?.length : view === "daily" ? daily?.length : byEmp?.length;
  const monthLabel = new Date(`${month}-01T00:00:00`).toLocaleDateString("id-ID", { month: "long", year: "numeric" });

  return (
    <main className="content flush">
      <SubTabs mode={mode} onList={leave} formLabel={editId ? "Ubah Lembur" : "Data Baru"} dirty={dirty} />
      {mode === "list" ? (
        <>
          <FilterBar active={!!fKind} onReset={() => setFKind("")}>
            <label className="month-picker" title="Periode"><span className="mp-label">Periode:</span><input type="month" value={month} onChange={(e) => setMonth(e.target.value || thisMonth)} aria-label="Periode" /></label>
            <FilterChip label="Tampilan" value={view} onChange={(v) => setView(v as typeof view)} options={[{ value: "detail", label: "Detail" }, { value: "daily", label: "Rekap harian" }, { value: "monthly", label: "Rekap per karyawan" }]} />
            {view === "detail" && <FilterChip label="Jenis" value={fKind} onChange={setFKind} options={[{ value: "", label: "Semua" }, { value: "routine", label: "Rutin" }, { value: "emergency", label: "Emergency" }]} />}
            {view !== "detail" && <FilterChip label="Kolom" value={split ? "split" : "combined"} onChange={(v) => setSplit(v === "split")} options={[{ value: "split", label: "Rutin & emergency dipisah" }, { value: "combined", label: "Digabung" }]} />}
          </FilterBar>
          <ListToolbar onAdd={() => open(blank())} addLabel="Lembur baru" search={search} onSearch={setSearch} searchPlaceholder="Cari NRP, nama, atau keterangan" count={count}
            onExport={view === "detail" && detail ? () => exportCsv(`lembur-${month}.csv`, detailCols, detail) : undefined}
            extra={<>
              <button type="button" className="tool-btn wide" onClick={downloadOvertimeTemplate}><Download size={16} /><span>Template</span></button>
              <button type="button" className="tool-btn wide" disabled={busy} onClick={() => fileRef.current?.click()}><Upload size={16} /><span>{busy ? "Mengunggah…" : "Unggah Excel"}</span></button>
              <button type="button" className="tool-btn wide" disabled={!recap?.rows.length} onClick={() => recap && downloadOvertimeData(recap.rows as any, month)}><Download size={16} /><span>Unduh Excel</span></button>
            </>} />
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
          {importLog.length > 0 && <pre className="import-note" style={{ whiteSpace: "pre-wrap", marginBottom: 10 }}>{importLog.join("\n")}</pre>}
          {view === "detail" && <DataTable columns={detailCols} rows={detail} onRowClick={edit} emptyText={q || fKind ? "Tidak ada data lembur yang cocok." : `Belum ada data lembur pada ${monthLabel}.`} />}
          {view === "daily" && <DataTable columns={dailyCols} rows={daily} rowKey={(r) => r.dateKey} emptyText={`Belum ada data lembur pada ${monthLabel}.`} />}
          {view === "monthly" && <DataTable columns={empCols} rows={byEmp} rowKey={(r) => r.nip} emptyText={q ? "Tidak ada karyawan yang cocok." : `Belum ada data lembur pada ${monthLabel}.`} />}
          {total && <div className="dt-total sticky-total"><span>{monthLabel}</span><span>Rutin {hrs(total.routine)} jam</span><span>Emergency {hrs(total.emergency)} jam</span><span>Total</span><b>{hrs(total.routine + total.emergency)} jam</b></div>}
        </>
      ) : (
        <form className="record-form" onSubmit={(e) => { e.preventDefault(); void submit(false); }} noValidate>
          <FormActions onSave={() => void submit(false)} onSaveNew={editId ? undefined : () => void submit(true)} onCancel={leave} saving={saving} error={error} dirty={dirty} />
          <FormSection title="Lembur">
            <FormRow label="Karyawan (NRP)" required><Combobox value={form.employeeId} onChange={(v) => set("employeeId", v)} options={empOptions} placeholder="Cari/Pilih karyawan…" clearable={!editId} /></FormRow>
            <FormRow label="Tanggal" required><input className="finput" type="date" value={form.dateKey} onChange={(e) => set("dateKey", e.target.value)} /></FormRow>
            <FormRow label="Jenis"><select className="finput" value={form.kind} onChange={(e) => set("kind", e.target.value)}><option value="routine">Rutin</option><option value="emergency">Emergency</option></select></FormRow>
            <FormRow label="Lama lembur (jam)" required><input className="finput num" type="number" step="0.25" min="0.25" max="24" value={form.hours} onChange={(e) => set("hours", e.target.value)} /></FormRow>
            <FormRow label="Keterangan" full><input className="finput" value={form.description} onChange={(e) => set("description", e.target.value)} /></FormRow>
          </FormSection>
          <p className="form-note">Untuk sementara hanya jam lembur yang dicatat; nominal belum dihitung.</p>
        </form>
      )}
    </main>
  );
}
