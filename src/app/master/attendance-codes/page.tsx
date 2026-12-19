"use client";
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { AlertTriangle, Edit3, Sparkles, Trash2 } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { CATEGORY_LABEL, PATTERNS, type CodeCategory, type DeductionRule, type ShiftPattern } from "../../../../convex/shiftEngine";
import { askConfirm, notify } from "@/lib/dialog";
import { DataTable, exportCsv, type Column } from "@/components/ui/data-table";
import { FormActions, FormRow, FormSection } from "@/components/ui/form-parts";
import { FilterBar, FilterChip, ListToolbar, SubTabs } from "@/components/ui/list-parts";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Code = { _id: string; code: string; name: string; category: CodeCategory; deduction: DeductionRule; deductsLeave: boolean; femaleOnly: boolean; needsConfirmation?: boolean; pattern?: ShiftPattern; isActive: boolean; sortOrder: number };
const DEDUCTION_LABEL: Record<DeductionRule, string> = { none: "Tidak dipotong", alpha: "Potongan alfa", sickWithoutNote: "Potongan sakit tanpa surat", permission: "Potongan izin" };
const blank = () => ({ code: "", name: "", category: "leave" as CodeCategory, deduction: "none" as DeductionRule, deductsLeave: false, femaleOnly: false, needsConfirmation: false, pattern: "" as "" | ShiftPattern, isActive: true, sortOrder: 500 });
type Form = ReturnType<typeof blank>;

export default function AttendanceCodesPage() {
  const all = useQuery(api.shifts.listCodes, {}) as Code[] | undefined;
  const seed = useMutation(api.shifts.seedDefaultCodes);
  const save = useMutation(api.shifts.saveCode);
  const del = useMutation(api.shifts.deleteCode);

  const [mode, setMode] = useState<"list" | "form">("list");
  const [search, setSearch] = useState("");
  const [fCat, setFCat] = useState("");
  const [fActive, setFActive] = useState("");
  const [form, setForm] = useState<Form>(blank());
  const [initial, setInitial] = useState<Form>(blank());
  const [editId, setEditId] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dirty = mode === "form" && JSON.stringify(form) !== JSON.stringify(initial);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all?.filter((r) => (!fCat || r.category === fCat) && (!fActive || (fActive === "1") === r.isActive) && (!q || r.code.toLowerCase().includes(q) || r.name.toLowerCase().includes(q)));
  }, [all, search, fCat, fActive]);
  const filtersOn = !!(fCat || fActive);

  const columns: Column<Code>[] = [
    { key: "code", header: "Kode", value: (r) => r.code, render: (r) => <b className="code-chip">{r.code}</b>, width: 90 },
    { key: "name", header: "Keterangan", value: (r) => r.name, render: (r) => <>{r.name} {r.needsConfirmation && <span className="status-text off" title="Arti/aturan kode ini belum dikonfirmasi"><AlertTriangle size={11} style={{ verticalAlign: -1 }} /> cek</span>}</> },
    { key: "cat", header: "Kategori", value: (r) => CATEGORY_LABEL[r.category] },
    { key: "ded", header: "Payroll", value: (r) => DEDUCTION_LABEL[r.deduction] },
    { key: "leave", header: "Potong Saldo Cuti", align: "center", value: (r) => (r.deductsLeave ? "Ya" : "Tidak"), render: (r) => (r.deductsLeave ? "Ya" : "—") },
    { key: "special", header: "Khusus", value: (r) => [r.femaleOnly && "Perempuan", r.pattern && PATTERNS[r.pattern].label].filter(Boolean).join(" · "), render: (r) => [r.femaleOnly && "Perempuan", r.pattern && PATTERNS[r.pattern].label].filter(Boolean).join(" · ") || "—" },
    { key: "active", header: "Aktif", value: (r) => (r.isActive ? "Aktif" : "Nonaktif"), render: (r) => <span className={`status-text ${r.isActive ? "ok" : "off"}`}>{r.isActive ? "Aktif" : "Nonaktif"}</span> },
    { key: "act", header: "", sortable: false, noExport: true, width: 84, render: (r) => (
      <span className="row-actions" onClick={(e) => e.stopPropagation()}>
        <button className="table-action" aria-label={`Ubah ${r.code}`} onClick={() => edit(r)}><Edit3 size={13} /></button>
        <button className="table-action danger" aria-label={`Hapus ${r.code}`} onClick={() => remove(r)}><Trash2 size={13} /></button>
      </span>) },
  ];

  function open(f: Form, id?: string) { setForm(f); setInitial(f); setEditId(id); setError(""); setMode("form"); }
  function edit(r: Code) { open({ code: r.code, name: r.name, category: r.category, deduction: r.deduction, deductsLeave: r.deductsLeave, femaleOnly: r.femaleOnly, needsConfirmation: r.needsConfirmation ?? false, pattern: r.pattern ?? "", isActive: r.isActive, sortOrder: r.sortOrder }, r._id); }
  async function leave() {
    if (dirty && !(await askConfirm("Perubahan belum disimpan. Tutup formulir tanpa menyimpan?", { confirmLabel: "Tutup", danger: false }))) return;
    setMode("list");
  }
  async function remove(r: Code) {
    if (!(await askConfirm(`Hapus kode ${r.code}?`))) return;
    try { await del({ id: r._id as any }); notify("Kode dihapus.", "success"); } catch (e) { notify(e instanceof Error ? e.message : "Gagal menghapus"); }
  }
  async function seedDefaults() {
    try { const n = await seed({}); notify(n ? `${n} kode bawaan dipasang.` : "Semua kode bawaan sudah ada.", "success"); }
    catch (e) { notify(e instanceof Error ? e.message : "Gagal memasang kode"); }
  }
  async function submit(andNew: boolean) {
    if (!form.code.trim() || !form.name.trim()) { setError("Kode dan keterangan wajib diisi."); return; }
    setSaving(true); setError("");
    try {
      await save({ ...form, id: editId as any, pattern: form.pattern || undefined, sortOrder: Number(form.sortOrder) || 0 } as any);
      notify("Kode tersimpan.", "success");
      if (andNew) open(blank()); else setMode("list");
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal menyimpan"); }
    finally { setSaving(false); }
  }
  const check = (k: "deductsLeave" | "femaleOnly" | "needsConfirmation" | "isActive", label: string) => (
    <FormRow label={label}><input type="checkbox" className="fcheck" checked={form[k]} onChange={(e) => set(k, e.target.checked)} /></FormRow>
  );

  return (
    <main className="content flush">
      <SubTabs mode={mode} onList={leave} formLabel={editId ? "Ubah Kode" : "Data Baru"} dirty={dirty} />
      {mode === "list" ? (
        <>
          <FilterBar active={filtersOn} onReset={() => { setFCat(""); setFActive(""); }}>
            <FilterChip label="Kategori" value={fCat} onChange={setFCat} options={[{ value: "", label: "Semua" }, ...(Object.keys(CATEGORY_LABEL) as CodeCategory[]).map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))]} />
            <FilterChip label="Status" value={fActive} onChange={setFActive} options={[{ value: "", label: "Semua" }, { value: "1", label: "Aktif" }, { value: "0", label: "Nonaktif" }]} />
            <span className="filter-hint">Kode dari papan kode pabrik dan pengaruhnya ke payroll serta saldo cuti.</span>
          </FilterBar>
          <ListToolbar onAdd={() => open(blank())} addLabel="Kode baru" search={search} onSearch={setSearch} searchPlaceholder="Cari kode atau keterangan" count={rows?.length} onExport={rows ? () => exportCsv("kode-absensi.csv", columns, rows) : undefined}
            extra={<button type="button" className="tool-btn wide" onClick={seedDefaults}><Sparkles size={16} /><span>Pasang kode bawaan</span></button>} />
          <DataTable columns={columns} rows={rows} onRowClick={edit} emptyText={filtersOn || search ? "Tidak ada kode yang cocok." : "Belum ada kode. Klik “Pasang kode bawaan” untuk memasang kode dari papan (F, E, M, A, B, C, X, G, Z, CH, O, T, N, …)."} />
        </>
      ) : (
        <form className="record-form" onSubmit={(e) => { e.preventDefault(); void submit(false); }} noValidate>
          <FormActions onSave={() => void submit(false)} onSaveNew={editId ? undefined : () => void submit(true)} onCancel={leave} saving={saving} error={error} dirty={dirty} />
          <FormSection title="Kode">
            <FormRow label="Kode" required hint="Maksimal 4 karakter"><input className="finput" value={form.code} onChange={(e) => set("code", e.target.value.toUpperCase())} maxLength={4} autoFocus /></FormRow>
            <FormRow label="Keterangan" required><input className="finput" value={form.name} onChange={(e) => set("name", e.target.value)} /></FormRow>
            <FormRow label="Kategori"><select className="finput" value={form.category} onChange={(e) => set("category", e.target.value as CodeCategory)}>{(Object.keys(CATEGORY_LABEL) as CodeCategory[]).map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}</select></FormRow>
            <FormRow label="Urutan tampil"><input className="finput num" type="number" value={form.sortOrder} onChange={(e) => set("sortOrder", Number(e.target.value))} /></FormRow>
          </FormSection>
          <FormSection title="Pengaruh ke payroll">
            <FormRow label="Aturan potongan"><select className="finput" value={form.deduction} onChange={(e) => set("deduction", e.target.value as DeductionRule)}>{(Object.keys(DEDUCTION_LABEL) as DeductionRule[]).map((d) => <option key={d} value={d}>{DEDUCTION_LABEL[d]}</option>)}</select></FormRow>
            <FormRow label="Khusus pola sif"><select className="finput" value={form.pattern} onChange={(e) => set("pattern", e.target.value as "" | ShiftPattern)}><option value="">Semua pola</option>{(Object.keys(PATTERNS) as ShiftPattern[]).map((p) => <option key={p} value={p}>{PATTERNS[p].label}</option>)}</select></FormRow>
            {check("deductsLeave", "Memotong saldo cuti tahunan")}
            {check("femaleOnly", "Hanya untuk perempuan")}
            {check("needsConfirmation", "Tandai perlu dikonfirmasi")}
            {check("isActive", "Kode aktif")}
          </FormSection>
        </form>
      )}
    </main>
  );
}
