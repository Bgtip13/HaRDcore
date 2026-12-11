"use client";
import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import * as XLSX from "xlsx";
import { Edit3, FileUp, Plus, Search, Trash2, X } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { PATTERNS, type ShiftPattern } from "../../../../convex/shiftEngine";
import { askConfirm, notify } from "@/lib/dialog";
import { TableSkeleton } from "@/components/skeleton";

const PATTERN_KEYS = Object.keys(PATTERNS) as ShiftPattern[];
const blank = () => ({ code: "", name: "", plant: "", pattern: "DAY" as ShiftPattern, group: "", isActive: true });
const norm = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim().toUpperCase();

export default function DepartmentsPage() {
  const data = useQuery(api.shifts.listDepartments, {});
  const save = useMutation(api.shifts.saveDepartment);
  const del = useMutation(api.shifts.deleteDepartment);
  const importRows = useMutation(api.shifts.importDepartments);
  const [search, setSearch] = useState("");
  const [patternFilter, setPatternFilter] = useState<"" | ShiftPattern>("");
  const [form, setForm] = useState(blank());
  const [editId, setEditId] = useState<any>();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [importing, setImporting] = useState(false);
  const [report, setReport] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.rows ?? []).filter((r: any) => (!patternFilter || r.pattern === patternFilter) && (!q || r.name.toLowerCase().includes(q) || r.code.includes(q) || (r.plant ?? "").toLowerCase().includes(q)));
  }, [data, search, patternFilter]);

  function edit(r: any) { setForm({ code: r.code, name: r.name, plant: r.plant ?? "", pattern: r.pattern, group: r.group ?? "", isActive: r.isActive }); setEditId(r._id); setError(""); setOpen(true); }
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError("");
    try { await save({ id: editId, code: form.code, name: form.name, plant: form.plant || undefined, pattern: form.pattern, group: form.pattern === "DAY" ? undefined : (form.group || undefined) as any, isActive: form.isActive }); setOpen(false); }
    catch (err) { setError(err instanceof Error ? err.message : "Gagal menyimpan"); }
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

  const groups = form.pattern === "DAY" ? [] : PATTERNS[form.pattern].groups;
  return (
    <main className="content">
      <div className="page-heading">
        <div><div className="eyebrow">MASTER DATA</div><h1>Data Bagian</h1><p className="subtitle">Kode bagian, pola sif, dan grup. Pola menentukan jadwal &amp; kode absensi otomatis tiap karyawan.</p></div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="ghost-button" disabled={importing} onClick={() => fileRef.current?.click()}><FileUp size={15} /> {importing ? "Mengimpor…" : "Impor dari Excel"}</button>
          <button className="primary-button" onClick={() => { setForm(blank()); setEditId(undefined); setError(""); setOpen(true); }}><Plus size={15} /> Tambah bagian</button>
          <input ref={fileRef} type="file" accept=".xlsx,.xls" hidden onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        </div>
      </div>
      <section className="panel">
        <div className="list-toolbar">
          <div className="search-box"><Search size={15} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari kode, nama bagian, atau PT" /></div>
          <select className="period-select" value={patternFilter} onChange={(e) => setPatternFilter(e.target.value as any)}>
            <option value="">Semua pola</option>
            {PATTERN_KEYS.map((p) => <option key={p} value={p}>{PATTERNS[p].label}</option>)}
          </select>
        </div>
        {report && <div className="import-note">{report}</div>}
        {data && data.unassigned > 0 && <div className="import-note">{data.unassigned} karyawan aktif belum punya bagian. Impor sheet MASTER_KARYAWAN atau atur di Data Karyawan.</div>}
        <div className="table-wrap">
          <table>
            <thead><tr><th>KODE</th><th>NAMA BAGIAN</th><th>PT / AREA</th><th>POLA SIF</th><th>GRUP</th><th>KARYAWAN</th><th>AKTIF</th><th>AKSI</th></tr></thead>
            <tbody>{rows.map((r: any) => (
              <tr key={r._id}>
                <td>{r.code}</td><td>{r.name}</td><td>{r.plant ?? "—"}</td><td>{PATTERNS[r.pattern as ShiftPattern].label}</td><td>{r.group ?? "—"}</td><td>{r.employeeCount}</td>
                <td><span className={`status ${r.isActive ? "sent" : "issue"}`}>{r.isActive ? "Aktif" : "Nonaktif"}</span></td>
                <td><button className="table-action" onClick={() => edit(r)}><Edit3 size={13} /></button> <button className="table-action danger" onClick={async () => { if (await askConfirm(`Hapus bagian ${r.name}?`)) try { await del({ id: r._id }); } catch (err) { notify(err instanceof Error ? err.message : "Gagal menghapus"); } }}><Trash2 size={13} /></button></td>
              </tr>))}
            </tbody>
          </table>
          {data === undefined && <TableSkeleton rows={6} cols={7} />}
          {data && rows.length === 0 && <div className="empty-state">Belum ada bagian. Klik “Impor dari Excel” lalu pilih file absensi yang berisi sheet MASTER_KARYAWAN.</div>}
        </div>
      </section>
      {open && (
        <div className="modal-backdrop"><form className="modal-card" onSubmit={submit}>
          <div className="modal-head"><b>{editId ? "Ubah bagian" : "Tambah bagian"}</b><button type="button" onClick={() => setOpen(false)}><X size={16} /></button></div>
          <div className="form-grid">
            <label>Kode bagian<input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="124010" required /></label>
            <label>Nama bagian<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="SPINNING 2ND A" required /></label>
            <label>PT / area<input value={form.plant} onChange={(e) => setForm({ ...form, plant: e.target.value })} placeholder="PT 2" /></label>
            <label>Pola sif<select value={form.pattern} onChange={(e) => { const p = e.target.value as ShiftPattern; setForm({ ...form, pattern: p, group: p === "DAY" ? "" : (PATTERNS[p].groups as string[]).includes(form.group) ? form.group : "A" }); }}>{PATTERN_KEYS.map((p) => <option key={p} value={p}>{PATTERNS[p].label}</option>)}</select></label>
            {groups.length > 0 && <label>Grup<select value={form.group} onChange={(e) => setForm({ ...form, group: e.target.value })}>{groups.map((g) => <option key={g}>{g}</option>)}</select></label>}
            <label className="check-label"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Bagian aktif</label>
          </div>
          <p className="subtitle" style={{ marginBottom: 14 }}>{PATTERNS[form.pattern].note}</p>
          {error && <div className="auth-error">{error}</div>}
          <button className="primary-button">Simpan bagian</button>
        </form></div>
      )}
    </main>
  );
}
