"use client";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { CalendarCheck, Info } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { askConfirm, notify } from "@/lib/dialog";
import { Combobox } from "@/components/ui/combobox";
import { DataTable, exportCsv, type Column } from "@/components/ui/data-table";
import { FormActions, FormRow, FormSection } from "@/components/ui/form-parts";
import { FilterBar, FilterChip, ListToolbar } from "@/components/ui/list-parts";
import { wibMonthKey } from "@/lib/wib";

/* eslint-disable @typescript-eslint/no-explicit-any */
const thisMonth = wibMonthKey();
const errText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
type Tab = "recap" | "semester" | "thresholds" | "adjust";
const TABS: { key: Tab; label: string }[] = [{ key: "recap", label: "Rekap bulanan" }, { key: "semester", label: "Cuti tahun per semester" }, { key: "thresholds", label: "Ambang hari kerja" }, { key: "adjust", label: "Saldo awal / koreksi" }];

export default function LeavePage() {
  const [tab, setTab] = useState<Tab>("recap");
  const [month, setMonth] = useState(thisMonth);
  const summary = useQuery(api.leave.monthSummary, { month }) as any;
  const departments = useQuery(api.shifts.listDepartments, {}) as { rows: any[] } | undefined;
  const employees = useQuery(api.masters.listEmployees, { activeOnly: true }) as any[] | undefined;
  const fillMonth = useMutation(api.leave.fillMonth);
  const [filling, setFilling] = useState(false);
  const [fillLog, setFillLog] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [fDept, setFDept] = useState("");

  const [year, setYear] = useState(new Date().getFullYear());
  const [half, setHalf] = useState<"1" | "2">(new Date().getMonth() < 6 ? "1" : "2");
  const preview = useQuery(api.leave.previewSemester, { year, half: Number(half) as 1 | 2 }) as any;
  const creditSemester = useMutation(api.leave.creditSemester);

  const adjustLeave = useMutation(api.leave.adjustLeave);
  const [adj, setAdj] = useState({ employeeId: "", days: "0", type: "opening", note: "" });
  const [adjError, setAdjError] = useState("");
  const [adjBusy, setAdjBusy] = useState(false);

  const saveThresholds = useMutation(api.leave.saveThresholds);
  const [th, setTh] = useState({ g4G3S: "21", g3G3S: "23", g2G2S: "23", day: "23" });
  const [thError, setThError] = useState("");
  const [thBusy, setThBusy] = useState(false);
  const t = summary?.thresholds;
  useEffect(() => { if (t) setTh({ g4G3S: String(t["4G3S"]), g3G3S: String(t["3G3S"]), g2G2S: String(t["2G2S"]), day: String(t.DAY) }); }, [t?.["4G3S"], t?.["3G3S"], t?.["2G2S"], t?.DAY]); // eslint-disable-line react-hooks/exhaustive-deps

  async function fillAll() {
    const rows = departments?.rows.filter((d) => d.isActive && d.employeeCount > 0) ?? [];
    if (!rows.length) { notify("Belum ada bagian aktif yang berisi karyawan. Tautkan karyawan ke bagian dulu."); return; }
    if (!(await askConfirm(`Isi absensi ${month} untuk ${rows.length} bagian sesuai jadwal sif? Tanggal yang sudah punya absensi tidak diubah.`, { confirmLabel: "Isi absensi", danger: false }))) return;
    setFilling(true); setFillLog([]);
    const log: string[] = [];
    let failed = 0;
    for (const d of rows) {
      try {
        const r: any = await fillMonth({ month, departmentId: d._id });
        log.push(`${d.code} ${d.name}: ${r.created} dibuat, ${r.skipped} sudah ada${r.compensated ? `, ${r.compensated} kompensasi libur diumumkan` : ""}${r.lockedDays ? `, ${r.lockedDays} hari terkunci` : ""}`);
        for (const w of r.warnings) log.push(`  ! ${w}`);
      } catch (e) { failed++; log.push(`${d.code} ${d.name}: GAGAL — ${errText(e, "error")}`); }
      setFillLog([...log]);
    }
    setFilling(false);
    if (failed) notify(`${failed} dari ${rows.length} bagian gagal diisi. Lihat rincian di bawah.`); else notify(`Absensi ${month} terisi untuk ${rows.length} bagian.`, "success");
  }

  async function credit() {
    if (!(await askConfirm(`Kreditkan cuti tahun semester ${half}/${year}? Karyawan yang sudah pernah dikreditkan untuk semester ini dilewati.`, { confirmLabel: "Kreditkan", danger: false }))) return;
    try { const r: any = await creditSemester({ year, half: Number(half) as 1 | 2 }); notify(`${r.credited} karyawan dikreditkan (${r.totalDays} hari), ${r.skipped} dilewati.`, "success"); }
    catch (e) { notify(errText(e, "Gagal mengkreditkan")); }
  }

  async function submitAdjust() {
    const days = Number(adj.days);
    if (!adj.employeeId) { setAdjError("Pilih karyawan terlebih dahulu."); return; }
    if (!Number.isFinite(days) || days === 0) { setAdjError("Jumlah hari tidak boleh kosong atau nol."); return; }
    if (adj.type === "opening" && days < 0) { setAdjError("Saldo awal tidak boleh negatif. Gunakan jenis Koreksi untuk mengurangi."); return; }
    setAdjBusy(true); setAdjError("");
    try { await adjustLeave({ employeeId: adj.employeeId as any, days, type: adj.type as any, note: adj.note || undefined }); setAdj({ ...adj, days: "0", note: "" }); notify("Saldo cuti tersimpan.", "success"); }
    catch (e) { setAdjError(errText(e, "Gagal menyimpan")); }
    finally { setAdjBusy(false); }
  }

  async function submitThresholds() {
    const vals = { g4G3S: Number(th.g4G3S), g3G3S: Number(th.g3G3S), g2G2S: Number(th.g2G2S), day: Number(th.day) };
    if (Object.values(vals).some((n) => !Number.isInteger(n) || n < 1 || n > 31)) { setThError("Semua ambang harus bilangan bulat 1–31."); return; }
    setThBusy(true); setThError("");
    try { await saveThresholds(vals); notify("Ambang tersimpan.", "success"); } catch (e) { setThError(errText(e, "Gagal menyimpan")); }
    finally { setThBusy(false); }
  }

  const missing = summary?.rows.filter((r: any) => r.missingBirthDate).length ?? 0;
  const recapRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summary ? (summary.rows as any[]).filter((r) => (!fDept || r.departmentName === fDept) && (!q || r.fullName.toLowerCase().includes(q) || r.nip.toLowerCase().includes(q))) : undefined;
  }, [summary, search, fDept]);
  const deptNames = useMemo(() => [...new Set(((summary?.rows ?? []) as any[]).map((r) => r.departmentName).filter(Boolean))].sort() as string[], [summary]);

  const recapCols: Column<any>[] = [
    { key: "nip", header: "NIP", value: (r) => r.nip, width: 110 },
    { key: "name", header: "Nama", value: (r) => r.fullName, render: (r) => <b className="cell-strong">{r.fullName}</b> },
    { key: "dept", header: "Bagian", value: (r) => r.departmentName },
    { key: "age", header: "Usia", align: "right", value: (r) => r.age },
    { key: "grade", header: "Grade", align: "right", value: (r) => r.grade },
    { key: "mens", header: "Cuti Haid (pakai/jatah)", align: "center", value: (r) => (r.menstrualEligible ? `${r.menstrualUsed}/${summary?.menstrualQuota}` : ""), render: (r) => (r.menstrualEligible ? `${r.menstrualUsed}/${summary?.menstrualQuota}` : "—") },
    { key: "filled", header: "Terisi", align: "right", value: (r) => r.filledDays },
    { key: "work", header: "Hari Kerja", align: "right", value: (r) => r.workDays },
    { key: "earn", header: "Cuti Tahun Bulan Ini", align: "center", value: (r) => (r.pattern ? (r.earnsLeave ? "+1" : "0") : ""), render: (r) => (r.pattern ? (r.earnsLeave ? <span className="status-text ok">+1</span> : "0") : "—") },
    { key: "bal", header: "Saldo Cuti Tahun", align: "right", value: (r) => r.annualBalance, render: (r) => <b>{r.annualBalance}</b> },
  ];
  const semesterCols: Column<any>[] = [
    { key: "nip", header: "NIP", value: (r) => r.nip, width: 110 },
    { key: "name", header: "Nama", value: (r) => r.fullName, render: (r) => <b className="cell-strong">{r.fullName}</b> },
    { key: "pattern", header: "Pola", value: (r) => r.pattern },
    { key: "monthly", header: "Hari Kerja per Bulan", value: (r) => r.monthly.join(" · ") },
    { key: "earned", header: "Cuti Diperoleh", align: "right", value: (r) => r.earned, render: (r) => <b>{r.earned}</b> },
    { key: "status", header: "Status", value: (r) => (r.alreadyCredited ? "Sudah dikreditkan" : "Belum"), render: (r) => <span className={`status-text ${r.alreadyCredited ? "ok" : "warn"}`}>{r.alreadyCredited ? "Sudah dikreditkan" : "Belum"}</span> },
  ];
  const pendingCredit = (preview?.rows as any[] | undefined)?.filter((r) => !r.alreadyCredited).length ?? 0;
  const empOptions = employees?.map((x) => ({ value: x._id as string, label: x.fullName as string, code: x.nip as string, sub: x.position?.name as string | undefined }));
  const thField = (k: keyof typeof th, label: string) => <FormRow label={label}><input className="finput num" type="number" min={1} max={31} value={th[k]} onChange={(e) => setTh({ ...th, [k]: e.target.value })} /></FormRow>;

  return (
    <main className="content flush">
      <div className="att-tabs" role="tablist">
        {TABS.map((x) => <button key={x.key} role="tab" aria-selected={tab === x.key} className={tab === x.key ? "on" : ""} onClick={() => setTab(x.key)}>{x.label}</button>)}
      </div>

      {tab === "recap" && (
        <>
          <p className="form-note" style={{ marginTop: 0, marginBottom: 12 }}><Info size={15} /> <span>
            Cuti haid: perempuan di bawah 50 tahun, 2 hari per bulan. Libur yang diumumkan perusahaan untuk grade 80 di bawah 50 tahun dipotongkan cuti haid, lalu cuti tahun, baru digaji 20% (kode V). Libur nasional, cuti bersama, ijin, dan libur HUT dibayar. Cuti tahun, cuti resmi, cuti haid, sakit resmi, dan diliburkan dihitung hari kerja.
            {missing > 0 && <> <b>{missing} karyawan belum punya tanggal lahir</b>, jadi aturan usia belum berlaku untuk mereka.</>}
          </span></p>
          <FilterBar active={!!fDept} onReset={() => setFDept("")}>
            <label className="month-picker" title="Bulan"><span className="mp-label">Bulan:</span><input type="month" value={month} onChange={(e) => setMonth(e.target.value || thisMonth)} aria-label="Bulan" /></label>
            <FilterChip label="Bagian" value={fDept} onChange={setFDept} options={[{ value: "", label: "Semua" }, ...deptNames.map((n) => ({ value: n, label: n }))]} />
          </FilterBar>
          <ListToolbar search={search} onSearch={setSearch} searchPlaceholder="Cari NIP atau nama" count={recapRows?.length} onExport={recapRows ? () => exportCsv(`rekap-cuti-${month}.csv`, recapCols, recapRows) : undefined}
            extra={<button type="button" className="save-btn" disabled={filling} onClick={fillAll}><CalendarCheck size={16} />{filling ? "Mengisi…" : "Isi absensi massal bulan ini"}</button>} />
          {fillLog.length > 0 && <pre className="import-note" style={{ whiteSpace: "pre-wrap", marginBottom: 10 }}>{fillLog.join("\n")}</pre>}
          <DataTable columns={recapCols} rows={recapRows} rowKey={(r: any) => String(r.employeeId)} emptyText={search || fDept ? "Tidak ada karyawan yang cocok." : "Belum ada karyawan aktif."} />
        </>
      )}

      {tab === "semester" && (
        <>
          <FilterBar>
            <label className="month-picker" title="Tahun"><span className="mp-label">Tahun:</span><input type="number" value={year} min={2020} max={2100} onChange={(e) => setYear(Number(e.target.value) || year)} style={{ width: 80 }} aria-label="Tahun" /></label>
            <FilterChip label="Semester" value={half} onChange={(v) => setHalf(v as "1" | "2")} options={[{ value: "1", label: "1 (Jan–Jun)" }, { value: "2", label: "2 (Jul–Des)" }]} />
            <span className="filter-hint">{preview ? `${pendingCredit} dari ${preview.rows.length} karyawan belum dikreditkan` : ""}</span>
          </FilterBar>
          <div className="list-bar"><div className="list-bar-left"><button type="button" className="save-btn" onClick={credit} disabled={!preview || pendingCredit === 0}><CalendarCheck size={16} /> Kreditkan semester ini</button></div></div>
          <DataTable columns={semesterCols} rows={preview?.rows} rowKey={(r: any) => String(r.employeeId)} emptyText="Tidak ada karyawan untuk semester ini." />
        </>
      )}

      {tab === "thresholds" && (
        <form className="record-form standalone" onSubmit={(e) => { e.preventDefault(); void submitThresholds(); }} noValidate>
          <FormActions onSave={() => void submitThresholds()} saving={thBusy} error={thError} saveLabel="Simpan ambang" />
          <FormSection title="Ambang hari kerja per bulan">
            {thField("g4G3S", "4 grup 3 sif")}{thField("g3G3S", "3 grup 3 sif")}{thField("g2G2S", "2 grup 2 sif")}{thField("day", "Day shift")}
          </FormSection>
          <p className="form-note"><Info size={15} /> Karyawan mendapat 1 hari cuti tahun bila jumlah hari kerjanya dalam sebulan lebih dari ambang pola sifnya.</p>
        </form>
      )}

      {tab === "adjust" && (
        <form className="record-form standalone" onSubmit={(e) => { e.preventDefault(); void submitAdjust(); }} noValidate>
          <FormActions onSave={() => void submitAdjust()} saving={adjBusy} error={adjError} />
          <FormSection title="Saldo cuti tahun">
            <FormRow label="Karyawan" required><Combobox value={adj.employeeId} onChange={(v) => setAdj({ ...adj, employeeId: v })} options={empOptions} placeholder="Cari/Pilih karyawan…" /></FormRow>
            <FormRow label="Jenis"><select className="finput" value={adj.type} onChange={(e) => setAdj({ ...adj, type: e.target.value })}><option value="opening">Saldo awal</option><option value="adjust">Koreksi</option></select></FormRow>
            <FormRow label="Jumlah hari" required hint="Boleh negatif untuk koreksi"><input className="finput num" type="number" step="0.5" value={adj.days} onChange={(e) => setAdj({ ...adj, days: e.target.value })} /></FormRow>
            <FormRow label="Keterangan"><input className="finput" value={adj.note} onChange={(e) => setAdj({ ...adj, note: e.target.value })} /></FormRow>
          </FormSection>
        </form>
      )}
    </main>
  );
}
