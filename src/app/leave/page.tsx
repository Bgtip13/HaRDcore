"use client";
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { askConfirm, notify } from "@/lib/dialog";
import { TableSkeleton } from "@/components/skeleton";

const thisMonth = new Date().toISOString().slice(0, 7);
const errText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

export default function LeavePage() {
  const [month, setMonth] = useState(thisMonth);
  const summary = useQuery(api.leave.monthSummary, { month });
  const departments = useQuery(api.shifts.listDepartments, {});
  const employees = useQuery(api.masters.listEmployees, { activeOnly: true });
  const fillMonth = useMutation(api.leave.fillMonth);
  const [filling, setFilling] = useState(false);
  const [fillLog, setFillLog] = useState<string[]>([]);

  const [year, setYear] = useState(new Date().getFullYear());
  const [half, setHalf] = useState<1 | 2>(new Date().getMonth() < 6 ? 1 : 2);
  const preview = useQuery(api.leave.previewSemester, { year, half });
  const creditSemester = useMutation(api.leave.creditSemester);

  const adjustLeave = useMutation(api.leave.adjustLeave);
  const [adj, setAdj] = useState({ employeeId: "", days: 0, type: "opening", note: "" });

  const saveThresholds = useMutation(api.leave.saveThresholds);
  const [th, setTh] = useState({ g4G3S: 21, g3G3S: 23, g2G2S: 23, day: 23 });
  const t = summary?.thresholds;
  useEffect(() => { if (t) setTh({ g4G3S: t["4G3S"], g3G3S: t["3G3S"], g2G2S: t["2G2S"], day: t.DAY }); }, [t?.["4G3S"], t?.["3G3S"], t?.["2G2S"], t?.DAY]); // eslint-disable-line react-hooks/exhaustive-deps

  async function fillAll() {
    const rows = departments?.rows.filter((d: any) => d.isActive && d.employeeCount > 0) ?? [];
    if (!rows.length) { notify("Belum ada bagian aktif yang berisi karyawan. Tautkan karyawan ke bagian dulu."); return; }
    if (!await askConfirm(`Isi absensi ${month} untuk ${rows.length} bagian sesuai jadwal sif? Tanggal yang sudah punya absensi tidak diubah.`)) return;
    setFilling(true); setFillLog([]);
    const log: string[] = [];
    for (const d of rows) {
      try {
        const r: any = await fillMonth({ month, departmentId: d._id });
        log.push(`${d.code} ${d.name}: ${r.created} dibuat, ${r.skipped} sudah ada${r.compensated ? `, ${r.compensated} kompensasi libur diumumkan` : ""}${r.lockedDays ? `, ${r.lockedDays} hari terkunci` : ""}`);
        for (const w of r.warnings) log.push(`  ! ${w}`);
      } catch (e) { log.push(`${d.code} ${d.name}: GAGAL — ${errText(e, "error")}`); }
      setFillLog([...log]);
    }
    setFilling(false);
  }

  async function credit() {
    if (!await askConfirm(`Kreditkan cuti tahun semester ${half}/${year}? Karyawan yang sudah pernah dikreditkan untuk semester ini dilewati.`)) return;
    try { const r: any = await creditSemester({ year, half }); notify(`${r.credited} karyawan dikreditkan (${r.totalDays} hari), ${r.skipped} dilewati.`); }
    catch (e) { notify(errText(e, "Gagal mengkreditkan")); }
  }

  async function submitAdjust(e: React.FormEvent) {
    e.preventDefault();
    try { await adjustLeave({ employeeId: adj.employeeId as any, days: Number(adj.days), type: adj.type as any, note: adj.note || undefined }); setAdj({ ...adj, days: 0, note: "" }); notify("Saldo tersimpan."); }
    catch (err) { notify(errText(err, "Gagal menyimpan")); }
  }

  async function submitThresholds(e: React.FormEvent) {
    e.preventDefault();
    try { await saveThresholds(th); notify("Ambang tersimpan."); } catch (err) { notify(errText(err, "Gagal menyimpan")); }
  }

  const missing = summary?.rows.filter((r: any) => r.missingBirthDate).length ?? 0;

  return (
    <main className="content">
      <div className="page-heading">
        <div>
          <div className="eyebrow">TRANSAKSI</div>
          <h1>Cuti &amp; Absensi Bulanan</h1>
          <p className="subtitle">Isi absensi sebulan penuh per bagian dari jadwal sif, pantau jatah cuti haid, dan kreditkan cuti tahun per semester.</p>
        </div>
        <button className="primary-button" disabled={filling} onClick={fillAll}>{filling ? "Mengisi…" : "Isi absensi massal bulan ini"}</button>
      </div>

      <div className="import-note">
        Cuti haid: perempuan di bawah 50 tahun, 2 hari per bulan. Libur yang diumumkan perusahaan untuk grade 80 di bawah 50 tahun dipotongkan cuti haid, lalu cuti tahun, baru digaji 20% (kode V). Libur nasional, cuti bersama, ijin, dan libur HUT dibayar. Cuti tahun, cuti resmi, cuti haid, sakit resmi, dan diliburkan dihitung hari kerja.
        {missing > 0 && <> <b>{missing} karyawan belum punya tanggal lahir</b>, jadi aturan usia belum berlaku untuk mereka.</>}
      </div>

      {fillLog.length > 0 && <pre className="import-note" style={{ whiteSpace: "pre-wrap", marginTop: 12 }}>{fillLog.join("\n")}</pre>}

      <section className="panel" style={{ marginTop: 16 }}>
        <div className="list-toolbar">
          <div className="search-box">Rekap per karyawan</div>
          <label className="month-picker"><input type="month" value={month} onChange={(e) => setMonth(e.target.value || thisMonth)} /></label>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>NIP</th><th>NAMA</th><th>BAGIAN</th><th>USIA</th><th>GRADE</th><th>CUTI HAID (PAKAI/JATAH)</th><th>TERISI</th><th>HARI KERJA</th><th>CUTI TAHUN BULAN INI</th><th>SALDO CUTI TAHUN</th></tr></thead>
            <tbody>
              {summary?.rows.map((r: any) => (
                <tr key={r.employeeId}>
                  <td>{r.nip}</td><td>{r.fullName}</td><td>{r.departmentName ?? "—"}</td>
                  <td>{r.age ?? "—"}</td><td>{r.grade ?? "—"}</td>
                  <td>{r.menstrualEligible ? `${r.menstrualUsed}/${summary.menstrualQuota}` : "—"}</td>
                  <td>{r.filledDays}</td><td>{r.workDays}</td>
                  <td>{r.pattern ? (r.earnsLeave ? <span className="status sent">+1</span> : "0") : "—"}</td>
                  <td><b>{r.annualBalance}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
          {summary === undefined && <TableSkeleton rows={6} cols={10} />}
          {summary?.rows.length === 0 && <div className="empty-state">Belum ada karyawan aktif.</div>}
        </div>
      </section>

      <section className="panel" style={{ marginTop: 16 }}>
        <div className="list-toolbar">
          <div className="search-box">Perolehan cuti tahun per semester</div>
          <label className="month-picker"><input type="number" value={year} min={2020} max={2100} onChange={(e) => setYear(Number(e.target.value))} style={{ width: 90 }} /></label>
          <select value={half} onChange={(e) => setHalf(Number(e.target.value) as 1 | 2)}><option value={1}>Semester 1 (Jan–Jun)</option><option value={2}>Semester 2 (Jul–Des)</option></select>
          <button className="primary-button" onClick={credit}>Kreditkan semester ini</button>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>NIP</th><th>NAMA</th><th>POLA</th><th>HARI KERJA PER BULAN</th><th>CUTI DIPEROLEH</th><th>STATUS</th></tr></thead>
            <tbody>
              {preview?.rows.map((r: any) => (
                <tr key={r.employeeId}><td>{r.nip}</td><td>{r.fullName}</td><td>{r.pattern}</td><td>{r.monthly.join(" · ")}</td><td><b>{r.earned}</b></td><td>{r.alreadyCredited ? <span className="status sent">Sudah dikreditkan</span> : <span className="status pending">Belum</span>}</td></tr>
              ))}
            </tbody>
          </table>
          {preview === undefined && <TableSkeleton rows={4} cols={6} />}
        </div>
      </section>

      <section className="panel" style={{ marginTop: 16 }}>
        <div className="list-toolbar"><div className="search-box">Ambang hari kerja per bulan (dapat 1 hari cuti bila lebih dari)</div></div>
        <form onSubmit={submitThresholds} className="form-grid" style={{ padding: 16 }}>
          <label>4 grup 3 sif<input type="number" min={1} max={31} value={th.g4G3S} onChange={(e) => setTh({ ...th, g4G3S: Number(e.target.value) })} /></label>
          <label>3 grup 3 sif<input type="number" min={1} max={31} value={th.g3G3S} onChange={(e) => setTh({ ...th, g3G3S: Number(e.target.value) })} /></label>
          <label>2 grup 2 sif<input type="number" min={1} max={31} value={th.g2G2S} onChange={(e) => setTh({ ...th, g2G2S: Number(e.target.value) })} /></label>
          <label>Day shift<input type="number" min={1} max={31} value={th.day} onChange={(e) => setTh({ ...th, day: Number(e.target.value) })} /></label>
          <button className="primary-button">Simpan ambang</button>
        </form>
      </section>

      <section className="panel" style={{ marginTop: 16 }}>
        <div className="list-toolbar"><div className="search-box">Saldo awal / koreksi cuti tahun</div></div>
        <form onSubmit={submitAdjust} className="form-grid" style={{ padding: 16 }}>
          <label>Karyawan<select value={adj.employeeId} onChange={(e) => setAdj({ ...adj, employeeId: e.target.value })} required><option value="">Pilih karyawan</option>{employees?.map((x: any) => <option key={x._id} value={x._id}>{x.nip} — {x.fullName}</option>)}</select></label>
          <label>Jenis<select value={adj.type} onChange={(e) => setAdj({ ...adj, type: e.target.value })}><option value="opening">Saldo awal</option><option value="adjust">Koreksi</option></select></label>
          <label>Jumlah hari (boleh negatif untuk koreksi)<input type="number" step="0.5" value={adj.days} onChange={(e) => setAdj({ ...adj, days: Number(e.target.value) })} /></label>
          <label>Keterangan<input value={adj.note} onChange={(e) => setAdj({ ...adj, note: e.target.value })} /></label>
          <button className="primary-button">Simpan</button>
        </form>
      </section>
    </main>
  );
}
