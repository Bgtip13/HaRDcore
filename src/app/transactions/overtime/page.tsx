"use client";
import { useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Download, Edit3, Plus, Trash2, Upload, X } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { askConfirm, notify } from "@/lib/dialog";
import { TableSkeleton } from "@/components/skeleton";
import { downloadOvertimeData, downloadOvertimeTemplate, parseOvertimeFile } from "@/lib/overtime-excel";

const thisMonth = new Date().toISOString().slice(0, 7);
const KIND_LABEL: Record<string, string> = { routine: "Rutin", emergency: "Emergency" };
const hrs = (n: number) => String(Math.round(n * 100) / 100);
const blank = () => ({ employeeId: "", dateKey: new Date().toISOString().slice(0, 10), description: "", hours: 1, kind: "routine" });

export default function OvertimePage() {
  const [month, setMonth] = useState(thisMonth);
  const [view, setView] = useState<"daily" | "monthly" | "detail">("detail");
  const [split, setSplit] = useState(true);
  const recap = useQuery(api.overtime.recap, { month });
  const employees = useQuery(api.masters.listEmployees, { activeOnly: true });
  const save = useMutation(api.transactions.saveOvertime);
  const remove = useMutation(api.transactions.deleteOvertime);
  const importRows = useMutation(api.overtime.importRows);
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<any>();
  const [form, setForm] = useState(blank());
  const [error, setError] = useState("");
  const [importLog, setImportLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError("");
    try {
      await save({ id: editId, employeeId: form.employeeId as any, date: new Date(`${form.dateKey}T00:00:00+07:00`).getTime(), description: form.description || undefined, hours: Number(form.hours), kind: form.kind as any });
      setOpen(false); setEditId(undefined); setForm(blank());
    } catch (err) { setError(err instanceof Error ? err.message : "Gagal menyimpan"); }
  }

  async function upload(file: File) {
    setBusy(true); setImportLog([]);
    try {
      const rows = await parseOvertimeFile(file);
      if (!rows.length) { setImportLog(["Tidak ada baris data yang terbaca. Pakai template dari tombol Unduh template."]); return; }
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

  const total = recap?.total;
  const combined = (r: { routine: number; emergency: number }) => hrs(r.routine + r.emergency);

  return (
    <main className="content">
      <div className="page-heading">
        <div>
          <div className="eyebrow">TRANSAKSI</div>
          <h1>Input Lembur</h1>
          <p className="subtitle">Catat jam lembur harian (rutin atau emergency). Untuk sementara hanya jam; nominal belum dihitung.</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="table-action" onClick={downloadOvertimeTemplate}><Download size={14} /> Unduh template</button>
          <button className="table-action" disabled={busy} onClick={() => fileRef.current?.click()}><Upload size={14} /> {busy ? "Mengunggah…" : "Unggah Excel"}</button>
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
          <button className="primary-button" onClick={() => { setForm(blank()); setEditId(undefined); setError(""); setOpen(true); }}><Plus size={15} /> Tambah manual</button>
        </div>
      </div>

      {importLog.length > 0 && <pre className="import-note" style={{ whiteSpace: "pre-wrap" }}>{importLog.join("\n")}</pre>}

      <div className="metrics" style={{ marginTop: 12 }}>
        <section className="metric-card"><div className="metric-top"><span>Rutin</span></div><div className="metric-value">{hrs(total?.routine ?? 0)} jam</div></section>
        <section className="metric-card"><div className="metric-top"><span>Emergency</span></div><div className="metric-value">{hrs(total?.emergency ?? 0)} jam</div></section>
        <section className="metric-card"><div className="metric-top"><span>Total bulan ini</span></div><div className="metric-value">{hrs((total?.routine ?? 0) + (total?.emergency ?? 0))} jam</div></section>
      </div>

      <section className="panel" style={{ marginTop: 16 }}>
        <div className="list-toolbar">
          <label className="month-picker"><input type="month" value={month} onChange={(e) => setMonth(e.target.value || thisMonth)} /></label>
          <select value={view} onChange={(e) => setView(e.target.value as any)}>
            <option value="detail">Detail (bisa diubah)</option><option value="daily">Rekap harian</option><option value="monthly">Rekap bulanan per karyawan</option>
          </select>
          <select value={split ? "split" : "combined"} onChange={(e) => setSplit(e.target.value === "split")}>
            <option value="split">Rutin &amp; emergency dipisah</option><option value="combined">Digabung</option>
          </select>
          <button className="table-action" disabled={!recap?.rows.length} onClick={() => recap && downloadOvertimeData(recap.rows, month)}><Download size={14} /> Unduh Excel</button>
        </div>
        <div className="table-wrap">
          {view === "detail" && (
            <table>
              <thead><tr><th>TANGGAL</th><th>NRP</th><th>NAMA</th><th>KET</th><th>JENIS</th><th>LAMA (JAM)</th><th>AKSI</th></tr></thead>
              <tbody>
                {recap?.rows.map((r: any) => (
                  <tr key={r._id}>
                    <td>{r.dateKey}</td><td>{r.nip}</td><td>{r.fullName}</td><td>{r.description || "—"}</td>
                    <td><span className={`status ${r.kind === "emergency" ? "issue" : "sent"}`}>{KIND_LABEL[r.kind]}</span></td><td>{hrs(r.hours)}</td>
                    <td>
                      <button className="table-action" onClick={() => { setEditId(r._id); setForm({ employeeId: r.employeeId, dateKey: r.dateKey, description: r.description, hours: r.hours, kind: r.kind }); setError(""); setOpen(true); }}><Edit3 size={13} /></button>{" "}
                      <button className="table-action danger" onClick={async () => { if (await askConfirm("Hapus data lembur ini?")) try { await remove({ id: r._id }); } catch (err) { notify(err instanceof Error ? err.message : "Gagal menghapus"); } }}><Trash2 size={13} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {view === "daily" && (
            <table>
              <thead><tr><th>TANGGAL</th>{split ? <><th>RUTIN (JAM)</th><th>EMERGENCY (JAM)</th></> : null}<th>TOTAL (JAM)</th></tr></thead>
              <tbody>{recap?.daily.map((d: any) => <tr key={d.dateKey}><td>{d.dateKey}</td>{split ? <><td>{hrs(d.routine)}</td><td>{hrs(d.emergency)}</td></> : null}<td><b>{combined(d)}</b></td></tr>)}</tbody>
            </table>
          )}
          {view === "monthly" && (
            <table>
              <thead><tr><th>NRP</th><th>NAMA</th>{split ? <><th>RUTIN (JAM)</th><th>EMERGENCY (JAM)</th></> : null}<th>TOTAL (JAM)</th></tr></thead>
              <tbody>{recap?.byEmployee.map((d: any) => <tr key={d.nip}><td>{d.nip}</td><td>{d.fullName}</td>{split ? <><td>{hrs(d.routine)}</td><td>{hrs(d.emergency)}</td></> : null}<td><b>{combined(d)}</b></td></tr>)}</tbody>
            </table>
          )}
          {recap === undefined && <TableSkeleton rows={6} cols={6} />}
          {recap?.rows.length === 0 && <div className="empty-state">Belum ada data lembur bulan ini.</div>}
        </div>
      </section>

      {open && (
        <div className="modal-backdrop">
          <form className="modal-card" onSubmit={submit}>
            <div className="modal-head"><b>{editId ? "Ubah" : "Tambah"} lembur</b><button type="button" onClick={() => setOpen(false)}><X size={16} /></button></div>
            <div className="form-grid">
              <label>Karyawan (NRP)<select value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })} required><option value="">Pilih karyawan</option>{employees?.map((x: any) => <option key={x._id} value={x._id}>{x.nip} — {x.fullName}</option>)}</select></label>
              <label>Tanggal<input type="date" value={form.dateKey} onChange={(e) => setForm({ ...form, dateKey: e.target.value })} required /></label>
              <label>Jenis<select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}><option value="routine">Rutin</option><option value="emergency">Emergency</option></select></label>
              <label>Lama lembur (jam)<input type="number" step="0.25" min="0.25" max="24" value={form.hours} onChange={(e) => setForm({ ...form, hours: Number(e.target.value) })} required /></label>
              <label>Keterangan<input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
            </div>
            {error && <div className="auth-error">{error}</div>}
            <button className="primary-button">Simpan</button>
          </form>
        </div>
      )}
    </main>
  );
}
