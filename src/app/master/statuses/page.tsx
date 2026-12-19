"use client";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Edit3, Trash2 } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { askConfirm, notify } from "@/lib/dialog";
import { DataTable, exportCsv, type Column } from "@/components/ui/data-table";
import { FormActions, FormRow, FormSection } from "@/components/ui/form-parts";
import { ListToolbar, SubTabs } from "@/components/ui/list-parts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const COMPONENTS = [
  ["baseSalary", "Gaji Pokok"], ["dailyWage", "Gaji Harian"], ["positionAllowance", "Tunjangan Jabatan"], ["tenureAllowance", "Tunjangan Masa Kerja"],
  ["functionalAllowance", "Tunjangan Fungsional"], ["mealAllowance", "Tunjangan Konsumsi"], ["transportAllowance", "Tunjangan Transportasi"], ["communicationAllowance", "Tunjangan Komunikasi"],
] as const;
type Status = { _id: string; name: string; isActive: boolean; components: Record<string, boolean> };
const blank = () => ({ name: "", isActive: true, components: Object.fromEntries(COMPONENTS.map(([k]) => [k, true])) as Record<string, boolean> });
type Form = ReturnType<typeof blank>;

export default function StatusesPage() {
  const [search, setSearch] = useState("");
  const rows = useQuery(api.masters.listStatuses, { search }) as Status[] | undefined;
  const save = useMutation(api.masters.saveStatus);
  const del = useMutation(api.masters.deleteStatus);

  const [mode, setMode] = useState<"list" | "form">("list");
  const [form, setForm] = useState<Form>(blank());
  const [initial, setInitial] = useState<Form>(blank());
  const [editId, setEditId] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dirty = mode === "form" && JSON.stringify(form) !== JSON.stringify(initial);
  const setAll = (v: boolean) => setForm((f) => ({ ...f, components: Object.fromEntries(COMPONENTS.map(([k]) => [k, v])) }));

  const columns: Column<Status>[] = [
    { key: "name", header: "Nama Status", value: (r) => r.name, render: (r) => <b className="cell-strong">{r.name}</b> },
    ...COMPONENTS.map(([k, label]): Column<Status> => ({ key: k, header: label, align: "center", value: (r) => (r.components[k] ? "Ya" : "Tidak"), render: (r) => (r.components[k] ? <span className="status-text ok">✓</span> : <span className="muted-text">—</span>) })),
    { key: "active", header: "Aktif", value: (r) => (r.isActive ? "Aktif" : "Nonaktif"), render: (r) => <span className={`status-text ${r.isActive ? "ok" : "off"}`}>{r.isActive ? "Aktif" : "Nonaktif"}</span> },
    { key: "act", header: "", sortable: false, noExport: true, width: 84, render: (r) => (
      <span className="row-actions" onClick={(e) => e.stopPropagation()}>
        <button className="table-action" aria-label={`Ubah ${r.name}`} onClick={() => edit(r)}><Edit3 size={13} /></button>
        <button className="table-action danger" aria-label={`Hapus ${r.name}`} onClick={() => remove(r)}><Trash2 size={13} /></button>
      </span>) },
  ];

  function open(f: Form, id?: string) { setForm(f); setInitial(f); setEditId(id); setError(""); setMode("form"); }
  function edit(r: Status) { open({ name: r.name, isActive: r.isActive, components: { ...blank().components, ...r.components } }, r._id); }
  async function leave() {
    if (dirty && !(await askConfirm("Perubahan belum disimpan. Tutup formulir tanpa menyimpan?", { confirmLabel: "Tutup", danger: false }))) return;
    setMode("list");
  }
  async function remove(r: Status) {
    if (!(await askConfirm(`Hapus status ${r.name}?`))) return;
    try { await del({ id: r._id as any }); notify("Status dihapus.", "success"); } catch (e) { notify(e instanceof Error ? e.message : "Gagal menghapus"); }
  }
  async function submit(andNew: boolean) {
    if (!form.name.trim()) { setError("Nama status wajib diisi."); return; }
    setSaving(true); setError("");
    try {
      await save({ ...form, id: editId } as any);
      notify("Aturan status tersimpan.", "success");
      if (andNew) open(blank()); else setMode("list");
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal menyimpan"); }
    finally { setSaving(false); }
  }
  const chosen = COMPONENTS.filter(([k]) => form.components[k]).length;

  return (
    <main className="content flush">
      <SubTabs mode={mode} onList={leave} formLabel={editId ? "Ubah Status" : "Data Baru"} dirty={dirty} />
      {mode === "list" ? (
        <>
          <p className="form-note" style={{ marginTop: 0, marginBottom: 12 }}>Atur komponen penghasilan yang berlaku untuk setiap status kepegawaian.</p>
          <ListToolbar onAdd={() => open(blank())} addLabel="Status baru" search={search} onSearch={setSearch} searchPlaceholder="Cari status kepegawaian" count={rows?.length} onExport={rows ? () => exportCsv("aturan-status.csv", columns, rows) : undefined} />
          <DataTable columns={columns} rows={rows} onRowClick={edit} emptyText={search ? "Tidak ada status yang cocok." : "Belum ada aturan status."} />
        </>
      ) : (
        <form className="record-form" onSubmit={(e) => { e.preventDefault(); void submit(false); }} noValidate>
          <FormActions onSave={() => void submit(false)} onSaveNew={editId ? undefined : () => void submit(true)} onCancel={leave} saving={saving} error={error} dirty={dirty} />
          <FormSection title="Status">
            <FormRow label="Nama status" required><input className="finput" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></FormRow>
            <FormRow label="Status aktif"><input type="checkbox" className="fcheck" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /></FormRow>
          </FormSection>
          <FormSection title={`Komponen penghasilan (${chosen}/${COMPONENTS.length})`}>
            {COMPONENTS.map(([k, label]) => (
              <FormRow key={k} label={label}><input type="checkbox" className="fcheck" checked={!!form.components[k]} onChange={(e) => setForm({ ...form, components: { ...form.components, [k]: e.target.checked } })} /></FormRow>
            ))}
            <div className="frow full"><span /><span className="quick-links"><button type="button" className="filter-reset" onClick={() => setAll(true)}>Pilih semua</button><button type="button" className="filter-reset" onClick={() => setAll(false)}>Kosongkan</button></span></div>
          </FormSection>
        </form>
      )}
    </main>
  );
}
