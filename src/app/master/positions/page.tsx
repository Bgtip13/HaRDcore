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
const MONEY = [
  ["baseSalary", "Gaji Pokok"], ["dailyWage", "Gaji Harian"],
  ["positionAllowance", "Tunjangan Jabatan"], ["tenureAllowance", "Tunjangan Masa Kerja"], ["functionalAllowance", "Tunjangan Fungsional"],
  ["mealAllowance", "Tunjangan Konsumsi"], ["transportAllowance", "Tunjangan Transportasi"], ["communicationAllowance", "Tunjangan Komunikasi"],
] as const;
type MoneyKey = (typeof MONEY)[number][0];
type Position = { _id: string; code: string; name: string } & Record<MoneyKey, number>;
type Form = { code: string; name: string } & Record<MoneyKey, number>;
const blank = (): Form => ({ code: "", name: "", baseSalary: 0, dailyWage: 0, positionAllowance: 0, tenureAllowance: 0, functionalAllowance: 0, mealAllowance: 0, transportAllowance: 0, communicationAllowance: 0 });
const rupiah = new Intl.NumberFormat("id-ID");

export default function PositionsPage() {
  const [search, setSearch] = useState("");
  const rows = useQuery(api.masters.listPositions, { search }) as Position[] | undefined;
  const save = useMutation(api.masters.savePosition);
  const del = useMutation(api.masters.deletePosition);

  const [mode, setMode] = useState<"list" | "form">("list");
  const [form, setForm] = useState<Form>(blank());
  const [initial, setInitial] = useState<Form>(blank());
  const [editId, setEditId] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dirty = mode === "form" && JSON.stringify(form) !== JSON.stringify(initial);

  const columns: Column<Position>[] = [
    { key: "code", header: "Kode", value: (r) => r.code, width: 100 },
    { key: "name", header: "Nama Jabatan", value: (r) => r.name, render: (r) => <b className="cell-strong">{r.name}</b> },
    ...MONEY.map(([k, label]): Column<Position> => ({ key: k, header: label, align: "right", value: (r) => r[k], render: (r) => rupiah.format(r[k]) })),
    { key: "act", header: "", sortable: false, noExport: true, width: 84, render: (r) => (
      <span className="row-actions" onClick={(e) => e.stopPropagation()}>
        <button className="table-action" aria-label={`Ubah ${r.name}`} onClick={() => edit(r)}><Edit3 size={13} /></button>
        <button className="table-action danger" aria-label={`Hapus ${r.name}`} onClick={() => remove(r)}><Trash2 size={13} /></button>
      </span>) },
  ];

  function open(f: Form, id?: string) { setForm(f); setInitial(f); setEditId(id); setError(""); setMode("form"); }
  function edit(r: Position) { open({ code: r.code, name: r.name, ...(Object.fromEntries(MONEY.map(([k]) => [k, r[k]])) as Record<MoneyKey, number>) }, r._id); }
  async function leave() {
    if (dirty && !(await askConfirm("Perubahan belum disimpan. Tutup formulir tanpa menyimpan?", { confirmLabel: "Tutup", danger: false }))) return;
    setMode("list");
  }
  async function remove(r: Position) {
    if (!(await askConfirm(`Hapus jabatan ${r.name}?`))) return;
    try { await del({ id: r._id as any }); notify("Jabatan dihapus.", "success"); } catch (e) { notify(e instanceof Error ? e.message : "Gagal menghapus"); }
  }
  async function submit(andNew: boolean) {
    if (!form.code.trim() || !form.name.trim()) { setError("Kode dan nama jabatan wajib diisi."); return; }
    setSaving(true); setError("");
    try {
      await save({ ...form, id: editId } as any);
      notify("Jabatan tersimpan.", "success");
      if (andNew) open(blank()); else setMode("list");
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal menyimpan"); }
    finally { setSaving(false); }
  }
  const num = (k: MoneyKey) => (
    <FormRow key={k} label={MONEY.find((m) => m[0] === k)![1]}>
      <input className="finput num" type="number" min="0" inputMode="numeric" value={form[k]} onChange={(e) => setForm({ ...form, [k]: Math.max(0, Number(e.target.value) || 0) })} />
    </FormRow>
  );

  return (
    <main className="content flush">
      <SubTabs mode={mode} onList={leave} formLabel={editId ? "Ubah Jabatan" : "Data Baru"} dirty={dirty} />
      {mode === "list" ? (
        <>
          <ListToolbar onAdd={() => open(blank())} addLabel="Jabatan baru" search={search} onSearch={setSearch} searchPlaceholder="Cari kode atau nama jabatan" count={rows?.length} onExport={rows ? () => exportCsv("jabatan.csv", columns, rows) : undefined} />
          <DataTable columns={columns} rows={rows} onRowClick={edit} emptyText={search ? "Tidak ada jabatan yang cocok." : "Belum ada data jabatan."} />
        </>
      ) : (
        <form className="record-form" onSubmit={(e) => { e.preventDefault(); void submit(false); }} noValidate>
          <FormActions onSave={() => void submit(false)} onSaveNew={editId ? undefined : () => void submit(true)} onCancel={leave} saving={saving} error={error} dirty={dirty} />
          <FormSection title="Identitas">
            <FormRow label="Kode jabatan" required><input className="finput" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} autoFocus /></FormRow>
            <FormRow label="Nama jabatan" required><input className="finput" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></FormRow>
          </FormSection>
          <FormSection title="Gaji">{num("baseSalary")}{num("dailyWage")}</FormSection>
          <FormSection title="Tunjangan">{num("positionAllowance")}{num("tenureAllowance")}{num("functionalAllowance")}{num("mealAllowance")}{num("transportAllowance")}{num("communicationAllowance")}</FormSection>
        </form>
      )}
    </main>
  );
}
