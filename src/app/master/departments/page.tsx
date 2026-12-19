"use client";
import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import * as XLSX from "xlsx";
import { Edit3, FileUp, Trash2 } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { PATTERNS, type ShiftPattern } from "../../../../convex/shiftEngine";
import { askConfirm, notify } from "@/lib/dialog";
import { DataTable, exportCsv, type Column } from "@/components/ui/data-table";
import { FormActions, FormRow, FormSection } from "@/components/ui/form-parts";
import { FilterBar, FilterChip, ListToolbar, SubTabs } from "@/components/ui/list-parts";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Dept = { _id: string; code: string; name: string; plant?: string; pattern: ShiftPattern; group?: string; employeeCount: number; isActive: boolean };
const PATTERN_KEYS = Object.keys(PATTERNS) as ShiftPattern[];
const blank = () => ({ code: "", name: "", plant: "", pattern: "DAY" as ShiftPattern, group: "", isActive: true });
type Form = ReturnType<typeof blank>;
const norm = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim().toUpperCase();

export default function DepartmentsPage() {
  const data = useQuery(api.shifts.listDepartments, {}) as { rows: Dept[]; unassigned: number } | undefined;
  const save = useMutation(api.shifts.saveDepartment);
  const del = useMutation(api.shifts.deleteDepartment);
  const importRows = useMutation(api.shifts.importDepartments);

  const [mode, setMode] = useState<"list" | "form">("list");
  const [search, setSearch] = useState("");
  const [fPattern, setFPattern] = useState("");
  const [fActive, setFActive] = useState("");
  const [form, setForm] = useState<Form>(blank());
  const [initial, setInitial] = useState<Form>(blank());
  const [editId, setEditId] = useState<string>();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [report, setReport] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const dirty = mode === "form" && JSON.stringify(form) !== JSON.stringify(initial);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data?.rows.filter((r) => (!fPattern || r.pattern === fPattern) && (!fActive || (fActive === "1") === r.isActive) && (!q || r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q) || (r.plant ?? "").toLowerCase().includes(q)));
  }, [data, search, fPattern, fActive]);

  const columns: Column<Dept>[] = [
    { key: "code", header: "Kode", value: (r) => r.code, width: 110 },
    { key: "name", header: "Nama Bagian", value: (r) => r.name, render: (r) => <b className="cell-strong">{r.name}</b> },
    { key: "plant", header: "PT / Area", value: (r) => r.plant },
    { key: "pattern", header: "Pola Sif", value: (r) => PATTERNS[r.pattern].label },
    { key: "group", header: "Grup", value: (r) => r.group, align: "center" },
    { key: "count", header: "Karyawan", value: (r) => r.employeeCount, align: "right" },
    { key: "active", header: "Aktif", value: (r) => (r.isActive ? "Aktif" : "Nonaktif"), render: (r) => <span className={`status-text ${r.isActive ? "ok" : "off"}`}>{r.isActive ? "Aktif" : "Nonaktif"}</span> },
    { key: "act", header: "", sortable: false, noExport: true, width: 84, render: (r) => (
      <span className="row-actions" onClick={(e) => e.stopPropagation()}>
        <button className="table-action" aria-label={`Ubah ${r.name}`} onClick={() => edit(r)}><Edit3 size={13} /></button>
        <button className="table-action danger" aria-label={`Hapus ${r.name}`} onClick={() => remove(r)}><Trash2 size={13} /></button>
      </span>) },
  ];

  function open(f: Form, id?: string) { setForm(f); setInitial(f); setEditId(id); setError(""); setMode("form"); }
  function edit(r: Dept) { open({ code: r.code, name: r.name, plant: r.plant ?? "", pattern: r.pattern, group: r.group ?? "", isActive: r.isActive }, r._id); }
  async function leave() {
    if (dirty && !(await askConfirm("Perubahan belum disimpan. Tutup formulir tanpa menyimpan?", { confirmLabel: "Tutup", danger: false }))) return;
    setMode("list");
  }
  async function remove(r: Dept) {
    if (!(await askConfirm(`Hapus bagian ${r.name}?`))) return;
    try { await del({ id: r._id as any }); notify("Bagian dihapus.", "success"); } catch (err) { notify(err instanceof Error ? err.message : "Gagal menghapus"); }
  }
  async function submit(andNew: boolean) {
    if (!form.code.trim() || !form.name.trim()) { setError("Kode dan nama bagian wajib diisi."); return; }
    setSaving(true); setError("");
    try {
      await save({ id: editId as any, code: form.code, name: form.name, plant: form.plant || undefined, pattern: form.pattern, group: form.pattern === "DAY" ? undefined : ((form.group || undefined) as any), isActive: form.isActive });
      notify("Bagian tersimpan.", "success");
      if (andNew) open(blank()); else setMode("list");
    } catch (err) { setError(err instanceof Error ? err.message : "Gagal menyimpan"); }
    finally { setSaving(false); }
  }

  // Membaca sheet MASTER_KARYAWAN (atau sheet pertama yang punya kolom KODE BAGIAN & NAMA BAGIAN).
  async function onFile(file: File) {
    setImporting(true); setReport("");
    try {
      const wb = XLSX.read(await file.arrayBuffer());
      let parsed: { nrp?: string; departmentCode: string; departmentName: string }[] = [];
      const names = [...wb.SheetNames].sort((a, b) => Number(norm(b).includes("MASTER")) - Number(norm(a).includes("MASTER")));
      for (const name of names) {
        const grid = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, blankrows: false });
        const h = grid.findIndex((r) => r.some((c) => norm(c) === "KODE BAGIAN") && r.some((c) => norm(c) === "NAMA BAGIAN"));
        if (h < 0) continue;
        const head = grid[h].map(norm);
        const iCode = head.indexOf("KODE BAGIAN"), iName = head.indexOf("NAMA BAGIAN");
        const iNrp = head.findIndex((c) => c === "NRP" || c === "NIP" || c === "NIK");
        parsed = grid.slice(h + 1).map((r) => ({ nrp: iNrp >= 0 && r[iNrp] != null ? String(r[iNrp]).trim() : undefined, departmentCode: String(r[iCode] ?? "").trim(), departmentName: String(r[iName] ?? "").trim() })).filter((r) => r.departmentCode && r.departmentName);
        break;
      }
      if (!parsed.length) throw new Error("Tidak menemukan kolom KODE BAGIAN dan NAMA BAGIAN di file ini.");
      const fillGender = await askConfirm("Isi jenis kelamin karyawan yang masih kosong dari digit ke-3 NRP (0 = laki-laki, selain itu perempuan), sesuai rumus di Excel absensi?", { confirmLabel: "Ya, isi otomatis", danger: false });
      const res = await importRows({ rows: parsed, fillGender });
      setReport(`${parsed.length} baris dibaca · ${res.created} bagian baru · ${res.updated} bagian diperbarui · ${res.linked} karyawan ditautkan` + (res.missingCount ? ` · ${res.missingCount} NRP belum ada di Data Karyawan (contoh: ${res.missingSample.join(", ")})` : ""));
    } catch (err) { notify(err instanceof Error ? err.message : "Gagal mengimpor"); }
    finally { setImporting(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  const groups = form.pattern === "DAY" ? [] : (PATTERNS[form.pattern].groups as string[]);
  const filtersOn = !!(fPattern || fActive);

  return (
    <main className="content flush">
      <SubTabs mode={mode} onList={leave} formLabel={editId ? "Ubah Bagian" : "Data Baru"} dirty={dirty} />
      {mode === "list" ? (
        <>
          <FilterBar active={filtersOn} onReset={() => { setFPattern(""); setFActive(""); }}>
            <FilterChip label="Pola sif" value={fPattern} onChange={setFPattern} options={[{ value: "", label: "Semua" }, ...PATTERN_KEYS.map((p) => ({ value: p, label: PATTERNS[p].label }))]} />
            <FilterChip label="Status" value={fActive} onChange={setFActive} options={[{ value: "", label: "Semua" }, { value: "1", label: "Aktif" }, { value: "0", label: "Nonaktif" }]} />
          </FilterBar>
          <ListToolbar onAdd={() => open(blank())} addLabel="Bagian baru" search={search} onSearch={setSearch} searchPlaceholder="Cari kode, nama bagian, atau PT" count={rows?.length}
            onExport={rows ? () => exportCsv("bagian.csv", columns, rows) : undefined}
            extra={<button type="button" className="tool-btn wide" disabled={importing} onClick={() => fileRef.current?.click()}><FileUp size={16} /><span>{importing ? "Mengimpor…" : "Impor Excel"}</span></button>} />
          <input ref={fileRef} type="file" accept=".xlsx,.xls" hidden onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
          {report && <div className="import-note" style={{ marginBottom: 10 }}>{report}</div>}
          {data && data.unassigned > 0 && <div className="import-note" style={{ marginBottom: 10 }}>{data.unassigned} karyawan aktif belum punya bagian. Impor sheet MASTER_KARYAWAN atau atur di Data Karyawan.</div>}
          <DataTable columns={columns} rows={rows} onRowClick={edit} emptyText={filtersOn || search ? "Tidak ada bagian yang cocok." : "Belum ada bagian. Klik “Impor Excel” lalu pilih file absensi yang berisi sheet MASTER_KARYAWAN."} />
        </>
      ) : (
        <form className="record-form" onSubmit={(e) => { e.preventDefault(); void submit(false); }} noValidate>
          <FormActions onSave={() => void submit(false)} onSaveNew={editId ? undefined : () => void submit(true)} onCancel={leave} saving={saving} error={error} dirty={dirty} />
          <FormSection title="Bagian">
            <FormRow label="Kode bagian" required><input className="finput" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="124010" autoFocus /></FormRow>
            <FormRow label="Nama bagian" required><input className="finput" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="SPINNING 2ND A" /></FormRow>
            <FormRow label="PT / area"><input className="finput" value={form.plant} onChange={(e) => setForm({ ...form, plant: e.target.value })} placeholder="PT 2" /></FormRow>
            <FormRow label="Bagian aktif"><input type="checkbox" className="fcheck" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /></FormRow>
          </FormSection>
          <FormSection title="Pola sif">
            <FormRow label="Pola sif" hint={PATTERNS[form.pattern].note}>
              <select className="finput" value={form.pattern} onChange={(e) => { const p = e.target.value as ShiftPattern; setForm({ ...form, pattern: p, group: p === "DAY" ? "" : (PATTERNS[p].groups as string[]).includes(form.group) ? form.group : "A" }); }}>{PATTERN_KEYS.map((p) => <option key={p} value={p}>{PATTERNS[p].label}</option>)}</select>
            </FormRow>
            {groups.length > 0 && <FormRow label="Grup"><select className="finput" value={form.group} onChange={(e) => setForm({ ...form, group: e.target.value })}>{groups.map((g) => <option key={g}>{g}</option>)}</select></FormRow>}
          </FormSection>
        </form>
      )}
    </main>
  );
}
