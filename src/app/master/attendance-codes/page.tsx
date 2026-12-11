"use client";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { AlertTriangle, Edit3, Plus, Sparkles, Trash2, X } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { CATEGORY_LABEL, PATTERNS, type CodeCategory, type DeductionRule, type ShiftPattern } from "../../../../convex/shiftEngine";
import { askConfirm, notify } from "@/lib/dialog";
import { TableSkeleton } from "@/components/skeleton";

const DEDUCTION_LABEL: Record<DeductionRule, string> = { none: "Tidak dipotong", alpha: "Potongan alfa", sickWithoutNote: "Potongan sakit tanpa surat", permission: "Potongan izin" };
const blank = () => ({ code: "", name: "", category: "leave" as CodeCategory, deduction: "none" as DeductionRule, deductsLeave: false, femaleOnly: false, needsConfirmation: false, pattern: "" as "" | ShiftPattern, isActive: true, sortOrder: 500 });

export default function AttendanceCodesPage() {
  const rows = useQuery(api.shifts.listCodes, {});
  const seed = useMutation(api.shifts.seedDefaultCodes);
  const save = useMutation(api.shifts.saveCode);
  const del = useMutation(api.shifts.deleteCode);
  const [form, setForm] = useState(blank());
  const [editId, setEditId] = useState<any>();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");

  function edit(r: any) { setForm({ code: r.code, name: r.name, category: r.category, deduction: r.deduction, deductsLeave: r.deductsLeave, femaleOnly: r.femaleOnly, needsConfirmation: r.needsConfirmation ?? false, pattern: r.pattern ?? "", isActive: r.isActive, sortOrder: r.sortOrder }); setEditId(r._id); setError(""); setOpen(true); }
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError("");
    try { await save({ ...form, id: editId, pattern: form.pattern || undefined, sortOrder: Number(form.sortOrder) || 0 }); setOpen(false); }
    catch (err) { setError(err instanceof Error ? err.message : "Gagal menyimpan"); }
  }
  async function seedDefaults() {
    try { const n = await seed({}); notify(n ? `${n} kode bawaan dipasang.` : "Semua kode bawaan sudah ada.", "success"); }
    catch (err) { notify(err instanceof Error ? err.message : "Gagal memasang kode"); }
  }

  return (
    <main className="content">
      <div className="page-heading">
        <div><div className="eyebrow">MASTER DATA</div><h1>Kode Absensi</h1><p className="subtitle">Kode dari papan kode pabrik dan pengaruhnya ke payroll serta saldo cuti.</p></div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="ghost-button" onClick={seedDefaults}><Sparkles size={15} /> Pasang kode bawaan</button>
          <button className="primary-button" onClick={() => { setForm(blank()); setEditId(undefined); setError(""); setOpen(true); }}><Plus size={15} /> Tambah kode</button>
        </div>
      </div>
      <section className="panel">
        <div className="table-wrap">
          <table>
            <thead><tr><th>KODE</th><th>KETERANGAN</th><th>KATEGORI</th><th>PAYROLL</th><th>POTONG SALDO CUTI</th><th>KHUSUS</th><th>AKTIF</th><th>AKSI</th></tr></thead>
            <tbody>{(rows ?? []).map((r: any) => (
              <tr key={r._id}>
                <td><b className="code-chip">{r.code}</b></td>
                <td>{r.name} {r.needsConfirmation && <span className="status issue" title="Arti/aturan kode ini belum dikonfirmasi"><AlertTriangle size={11} /> cek</span>}</td>
                <td>{CATEGORY_LABEL[r.category as CodeCategory]}</td>
                <td>{DEDUCTION_LABEL[r.deduction as DeductionRule]}</td>
                <td>{r.deductsLeave ? "Ya" : "—"}</td>
                <td>{[r.femaleOnly && "Perempuan", r.pattern && PATTERNS[r.pattern as ShiftPattern].label].filter(Boolean).join(" · ") || "—"}</td>
                <td><span className={`status ${r.isActive ? "sent" : "issue"}`}>{r.isActive ? "Aktif" : "Nonaktif"}</span></td>
                <td><button className="table-action" onClick={() => edit(r)}><Edit3 size={13} /></button> <button className="table-action danger" onClick={async () => { if (await askConfirm(`Hapus kode ${r.code}?`)) try { await del({ id: r._id }); } catch (err) { notify(err instanceof Error ? err.message : "Gagal menghapus"); } }}><Trash2 size={13} /></button></td>
              </tr>))}
            </tbody>
          </table>
          {rows === undefined && <TableSkeleton rows={8} cols={7} />}
          {rows?.length === 0 && <div className="empty-state">Belum ada kode. Klik “Pasang kode bawaan” untuk memasang kode dari papan (F, E, M, A, B, C, X, G, Z, CH, O, T, N, …).</div>}
        </div>
      </section>
      {open && (
        <div className="modal-backdrop"><form className="modal-card" onSubmit={submit}>
          <div className="modal-head"><b>{editId ? "Ubah kode" : "Tambah kode"}</b><button type="button" onClick={() => setOpen(false)}><X size={16} /></button></div>
          <div className="form-grid">
            <label>Kode<input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} maxLength={4} required /></label>
            <label>Keterangan<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
            <label>Kategori<select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as CodeCategory })}>{(Object.keys(CATEGORY_LABEL) as CodeCategory[]).map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}</select></label>
            <label>Aturan potongan<select value={form.deduction} onChange={(e) => setForm({ ...form, deduction: e.target.value as DeductionRule })}>{(Object.keys(DEDUCTION_LABEL) as DeductionRule[]).map((d) => <option key={d} value={d}>{DEDUCTION_LABEL[d]}</option>)}</select></label>
            <label>Khusus pola sif<select value={form.pattern} onChange={(e) => setForm({ ...form, pattern: e.target.value as any })}><option value="">Semua pola</option>{(Object.keys(PATTERNS) as ShiftPattern[]).map((p) => <option key={p} value={p}>{PATTERNS[p].label}</option>)}</select></label>
            <label>Urutan tampil<input type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })} /></label>
            <label className="check-label"><input type="checkbox" checked={form.deductsLeave} onChange={(e) => setForm({ ...form, deductsLeave: e.target.checked })} /> Memotong saldo cuti tahunan</label>
            <label className="check-label"><input type="checkbox" checked={form.femaleOnly} onChange={(e) => setForm({ ...form, femaleOnly: e.target.checked })} /> Hanya untuk perempuan</label>
            <label className="check-label"><input type="checkbox" checked={form.needsConfirmation} onChange={(e) => setForm({ ...form, needsConfirmation: e.target.checked })} /> Tandai perlu dikonfirmasi</label>
            <label className="check-label"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Kode aktif</label>
          </div>
          {error && <div className="auth-error">{error}</div>}
          <button className="primary-button">Simpan kode</button>
        </form></div>
      )}
    </main>
  );
}
