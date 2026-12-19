"use client";
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Edit3, Trash2 } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { askConfirm, notify } from "@/lib/dialog";
import { Combobox } from "@/components/ui/combobox";
import { DataTable, exportCsv, type Column } from "@/components/ui/data-table";
import { FormActions, FormRow, FormSection } from "@/components/ui/form-parts";
import { FilterBar, FilterChip, ListToolbar, SubTabs } from "@/components/ui/list-parts";
import { wibDateKey, wibStartOfDay } from "@/lib/wib";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Employee = { _id: string; nip: string; fullName: string; email?: string; isActive: boolean; joinDate: number; exitDate?: number; bankName?: string; bankAccount?: string; taxStatus: string; position?: { name: string } | null; department?: { name: string } | null; status?: { name: string } | null; [k: string]: any };

const TAX_STATUSES = ["TK/0", "TK/1", "TK/2", "TK/3", "K/0", "K/1", "K/2", "K/3"];
const dateKey = (ms?: number) => (ms ? wibDateKey(ms) : "");
const toMs = (key: string) => (key ? wibStartOfDay(key) : undefined);
const idDate = (ms?: number) => (ms ? new Date(ms).toLocaleDateString("id-ID") : "");

const blank = () => ({ nip: "", fullName: "", email: "", positionId: "", employmentStatusId: "", taxStatus: "TK/0", taxProfile: "permanent_monthly", joinDate: dateKey(Date.now()), exitDate: "", bankName: "", bankAccount: "", isActive: true, departmentId: "", gender: "", birthDateKey: "", grade: "", contractType: "", contractEndDate: "", contractEvent: "", bpjsTkNumber: "", bpjsKesNumber: "" });
type Form = ReturnType<typeof blank>;

export default function EmployeesPage() {
  const [mode, setMode] = useState<"list" | "form">("list");
  const [search, setSearch] = useState("");
  const [fActive, setFActive] = useState("");
  const [fDept, setFDept] = useState("");
  const [fStatus, setFStatus] = useState("");
  const rows = useQuery(api.masters.listEmployees, { search }) as Employee[] | undefined;
  const positions = useQuery(api.masters.listPositions, {}) as any[] | undefined;
  const statuses = useQuery(api.masters.listStatuses, {}) as any[] | undefined;
  const departments = useQuery(api.shifts.listDepartments, {}) as { rows: any[] } | undefined;
  const save = useMutation(api.masters.saveEmployee);
  const del = useMutation(api.masters.deleteEmployee);

  const [form, setForm] = useState<Form>(blank());
  const [initial, setInitial] = useState<Form>(blank());
  const [editId, setEditId] = useState<any>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dirty = mode === "form" && JSON.stringify(form) !== JSON.stringify(initial);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const filtered = useMemo(() => rows?.filter((r) =>
    (!fActive || (fActive === "1") === r.isActive) && (!fDept || r.departmentId === fDept) && (!fStatus || r.employmentStatusId === fStatus)), [rows, fActive, fDept, fStatus]);

  const columns: Column<Employee>[] = [
    { key: "nip", header: "NIP", value: (r) => r.nip, width: 110 },
    { key: "name", header: "Nama Karyawan", value: (r) => r.fullName, render: (r) => <b className="cell-strong">{r.fullName}</b> },
    { key: "email", header: "Email", value: (r) => r.email },
    { key: "position", header: "Jabatan", value: (r) => r.position?.name },
    { key: "dept", header: "Bagian", value: (r) => r.department?.name },
    { key: "status", header: "Status", value: (r) => r.status?.name },
    { key: "join", header: "Masuk", value: (r) => r.joinDate, render: (r) => idDate(r.joinDate) },
    { key: "exit", header: "Keluar", value: (r) => r.exitDate, render: (r) => idDate(r.exitDate) || "—" },
    { key: "bank", header: "Bank / Rekening", value: (r) => [r.bankName, r.bankAccount].filter(Boolean).join(" / ") },
    { key: "active", header: "Aktif", value: (r) => (r.isActive ? "Aktif" : "Nonaktif"), render: (r) => <span className={`status-text ${r.isActive ? "ok" : "off"}`}>{r.isActive ? "Aktif" : "Nonaktif"}</span> },
    { key: "act", header: "", sortable: false, noExport: true, width: 84, render: (r) => (
      <span className="row-actions" onClick={(e) => e.stopPropagation()}>
        <button className="table-action" aria-label={`Ubah ${r.fullName}`} onClick={() => edit(r)}><Edit3 size={13} /></button>
        <button className="table-action danger" aria-label={`Hapus ${r.fullName}`} onClick={() => remove(r)}><Trash2 size={13} /></button>
      </span>) },
  ];

  function open(f: Form, id?: string) { setForm(f); setInitial(f); setEditId(id); setError(""); setMode("form"); }
  function edit(r: Employee) {
    open({ ...blank(), nip: r.nip, fullName: r.fullName, email: r.email ?? "", positionId: r.positionId ?? "", employmentStatusId: r.employmentStatusId ?? "", taxStatus: r.taxStatus, taxProfile: r.taxProfile ?? "permanent_monthly", joinDate: dateKey(r.joinDate), exitDate: dateKey(r.exitDate), bankName: r.bankName ?? "", bankAccount: r.bankAccount ?? "", isActive: r.isActive, departmentId: r.departmentId ?? "", gender: r.gender ?? "", birthDateKey: r.birthDateKey ?? "", grade: r.grade === undefined ? "" : String(r.grade), contractType: r.contractType ?? "", contractEndDate: dateKey(r.contractEndDate), contractEvent: r.contractEvent ?? "", bpjsTkNumber: r.bpjsTkNumber ?? "", bpjsKesNumber: r.bpjsKesNumber ?? "" }, r._id);
  }
  async function leave() {
    if (dirty && !(await askConfirm("Perubahan belum disimpan. Tutup formulir tanpa menyimpan?", { confirmLabel: "Tutup", danger: false }))) return;
    setMode("list");
  }
  async function remove(r: Employee) {
    if (!(await askConfirm(`Hapus karyawan ${r.fullName}? Jika sudah memiliki payroll, nonaktifkan saja.`))) return;
    try { await del({ id: r._id as any }); notify("Karyawan dihapus.", "success"); } catch (e) { notify(e instanceof Error ? e.message : "Gagal menghapus"); }
  }
  async function submit(andNew: boolean) {
    if (!form.nip.trim() || !form.fullName.trim() || !form.joinDate) { setError("NIP, nama karyawan, dan tanggal masuk wajib diisi."); return; }
    setSaving(true); setError("");
    try {
      await save({ ...form, id: editId, positionId: form.positionId || undefined, employmentStatusId: form.employmentStatusId || undefined, departmentId: form.departmentId || undefined, gender: form.gender || undefined, birthDateKey: form.birthDateKey || undefined, grade: form.grade === "" ? undefined : Number(form.grade), contractType: form.contractType || undefined, contractEndDate: toMs(form.contractEndDate), contractEvent: form.contractEvent || undefined, bpjsTkNumber: form.bpjsTkNumber || undefined, bpjsKesNumber: form.bpjsKesNumber || undefined, joinDate: toMs(form.joinDate), exitDate: toMs(form.exitDate), email: form.email || undefined, bankName: form.bankName || undefined, bankAccount: form.bankAccount || undefined } as any);
      notify("Karyawan tersimpan.", "success");
      if (andNew) open(blank()); else setMode("list");
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal menyimpan"); }
    finally { setSaving(false); }
  }

  const deptOptions = (departments?.rows ?? []).map((x) => ({ value: x._id as string, label: x.name as string, code: x.code as string }));
  const posOptions = (positions ?? []).map((x) => ({ value: x._id as string, label: x.name as string, code: x.code as string }));
  const filtersOn = !!(fActive || fDept || fStatus);

  return (
    <main className="content flush">
      <SubTabs mode={mode} onList={leave} formLabel={editId ? "Ubah Karyawan" : "Data Baru"} dirty={dirty} />

      {mode === "list" ? (
        <>
          <FilterBar active={filtersOn} onReset={() => { setFActive(""); setFDept(""); setFStatus(""); }}>
            <FilterChip label="Status" value={fActive} onChange={setFActive} options={[{ value: "", label: "Semua" }, { value: "1", label: "Aktif" }, { value: "0", label: "Nonaktif" }]} />
            <FilterChip label="Bagian" value={fDept} onChange={setFDept} options={[{ value: "", label: "Semua" }, ...deptOptions.map((d) => ({ value: d.value, label: d.label }))]} />
            <FilterChip label="Kepegawaian" value={fStatus} onChange={setFStatus} options={[{ value: "", label: "Semua" }, ...(statuses ?? []).map((s) => ({ value: s._id as string, label: s.name as string }))]} />
          </FilterBar>
          <ListToolbar onAdd={() => open(blank())} addLabel="Karyawan baru" search={search} onSearch={setSearch} searchPlaceholder="Cari NIP, nama, atau email" count={filtered?.length}
            onExport={filtered ? () => exportCsv("karyawan.csv", columns, filtered) : undefined} />
          <DataTable columns={columns} rows={filtered} onRowClick={edit} emptyText={filtersOn || search ? "Tidak ada karyawan yang cocok dengan filter." : "Belum ada data karyawan."} />
        </>
      ) : (
        <form className="record-form" onSubmit={(e) => { e.preventDefault(); void submit(false); }} noValidate>
          <FormActions onSave={() => void submit(false)} onSaveNew={editId ? undefined : () => void submit(true)} onCancel={leave} saving={saving} error={error} dirty={dirty} />
          <FormSection title="Identitas">
            <FormRow label="NIP" required><input className="finput" value={form.nip} onChange={(e) => set("nip", e.target.value)} maxLength={40} autoFocus /></FormRow>
            <FormRow label="Nama karyawan" required><input className="finput" value={form.fullName} onChange={(e) => set("fullName", e.target.value)} maxLength={160} /></FormRow>
            <FormRow label="Email"><input className="finput" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} /></FormRow>
            <FormRow label="Jenis kelamin"><select className="finput" value={form.gender} onChange={(e) => set("gender", e.target.value)}><option value="">—</option><option value="L">Laki-laki</option><option value="P">Perempuan</option></select></FormRow>
            <FormRow label="Tanggal lahir"><input className="finput" type="date" value={form.birthDateKey} onChange={(e) => set("birthDateKey", e.target.value)} /></FormRow>
            <FormRow label="Karyawan aktif"><input type="checkbox" className="fcheck" checked={form.isActive} onChange={(e) => set("isActive", e.target.checked)} /></FormRow>
          </FormSection>
          <FormSection title="Kepegawaian">
            <FormRow label="Jabatan"><Combobox value={form.positionId} onChange={(v) => set("positionId", v)} options={positions ? posOptions : undefined} placeholder="Cari/Pilih jabatan…" /></FormRow>
            <FormRow label="Bagian"><Combobox value={form.departmentId} onChange={(v) => set("departmentId", v)} options={departments ? deptOptions : undefined} placeholder="Cari/Pilih bagian…" /></FormRow>
            <FormRow label="Status kepegawaian"><select className="finput" value={form.employmentStatusId} onChange={(e) => set("employmentStatusId", e.target.value)}><option value="">Pilih status</option>{statuses?.map((x) => <option key={x._id} value={x._id}>{x.name}</option>)}</select></FormRow>
            <FormRow label="Grade"><input className="finput" type="number" min="0" value={form.grade} onChange={(e) => set("grade", e.target.value)} placeholder="mis. 80" /></FormRow>
            <FormRow label="Jenis kontrak"><select className="finput" value={form.contractType} onChange={(e) => set("contractType", e.target.value)}><option value="">Belum diisi</option><option value="PKWTT">PKWTT (tetap)</option><option value="PKWT">PKWT (kontrak)</option></select></FormRow>
            <FormRow label="Akhir kontrak (PKWT)"><input className="finput" type="date" value={form.contractEndDate} onChange={(e) => set("contractEndDate", e.target.value)} /></FormRow>
            <FormRow label="Kejadian kepegawaian"><select className="finput" value={form.contractEvent} onChange={(e) => set("contractEvent", e.target.value)}><option value="">Normal</option><option value="kontrak_habis">Kontrak habis (kontrak kembali)</option><option value="pensiun">Pensiun (kontrak baru)</option></select></FormRow>
            <FormRow label="Tanggal masuk" required><input className="finput" type="date" value={form.joinDate} onChange={(e) => set("joinDate", e.target.value)} /></FormRow>
            <FormRow label="Tanggal keluar"><input className="finput" type="date" value={form.exitDate} onChange={(e) => set("exitDate", e.target.value)} /></FormRow>
          </FormSection>
          <FormSection title="Pajak & BPJS">
            <FormRow label="Status PPh 21"><select className="finput" value={form.taxStatus} onChange={(e) => set("taxStatus", e.target.value)}>{TAX_STATUSES.map((x) => <option key={x}>{x}</option>)}</select></FormRow>
            <FormRow label="Profil PPh 21"><select className="finput" value={form.taxProfile} onChange={(e) => set("taxProfile", e.target.value)}><option value="permanent_monthly">Pegawai tetap / kontrak bulanan</option><option value="non_permanent_monthly">Pegawai tidak tetap dibayar bulanan</option><option value="non_permanent_daily">Pegawai tidak tetap dibayar harian</option></select></FormRow>
            <FormRow label="No. BPJS Ketenagakerjaan"><input className="finput" inputMode="numeric" value={form.bpjsTkNumber} onChange={(e) => set("bpjsTkNumber", e.target.value)} /></FormRow>
            <FormRow label="No. BPJS Kesehatan"><input className="finput" inputMode="numeric" value={form.bpjsKesNumber} onChange={(e) => set("bpjsKesNumber", e.target.value)} /></FormRow>
          </FormSection>
          <FormSection title="Rekening bank">
            <FormRow label="Nama bank"><input className="finput" value={form.bankName} onChange={(e) => set("bankName", e.target.value)} /></FormRow>
            <FormRow label="Nomor rekening"><input className="finput" inputMode="numeric" value={form.bankAccount} onChange={(e) => set("bankAccount", e.target.value)} /></FormRow>
          </FormSection>
        </form>
      )}
    </main>
  );
}
