"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Download, Plus, RotateCcw, Search, Trash2, Upload, X } from "lucide-react";
import { api } from "../../convex/_generated/api";
import { askConfirm, notify } from "@/lib/dialog";
import { downloadScheduleWorkbook, readScheduleFile } from "@/lib/schedule-excel";
import type { ParsedDeptRow, ParsedException } from "@/lib/schedule-grid";
import { weekday } from "../../convex/shiftEngine";
import { Combobox } from "@/components/ui/combobox";
import { FilterBar, FilterChip } from "@/components/ui/list-parts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const DOW = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
type Code = { code: string; name: string; category: string };
type Pick = { departmentId: string; dateKey: string; rect: DOMRect };
const S: any = api;

const effective = (row: any, i: number, dateKey: string): string => row.overrides[dateKey] ?? row.defaults[i] ?? "";
const lastDay = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();

/** Jadwal per BAGIAN (satu baris = satu bagian) + pengecualian karyawan tertentu + ekspor/impor Excel. */
export function ScheduleEditor({ month }: { month: string }) {
  const data = useQuery(S.schedule.grid, { month }) as any;
  const applyDept = useMutation(S.schedule.applyDeptCells);
  const applyEmp = useMutation(S.schedule.applyEmployeeCells);
  const importDept = useMutation(S.schedule.importDeptGrid);
  const importExc = useMutation(S.schedule.importExceptions);
  const resetMonth = useMutation(S.schedule.resetMonth);
  const [search, setSearch] = useState("");
  const [fPattern, setFPattern] = useState("");
  const [fPlant, setFPlant] = useState("");
  const [selected, setSelected] = useState("");
  const [pick, setPick] = useState<Pick | null>(null);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setPick(null); }, [month]);
  const holidayByDate = useMemo(() => new Map<string, string>((data?.holidays ?? []).map((h: any) => [h.dateKey, h.name])), [data]);
  const lockedSet = useMemo(() => new Set<string>(data?.lockedDays ?? []), [data]);
  const patterns: string[] = useMemo(() => [...new Set<string>((data?.rows ?? []).map((r: any) => r.pattern))].sort(), [data]);
  const plants: string[] = useMemo(() => [...new Set<string>((data?.rows ?? []).map((r: any) => r.plant).filter(Boolean))].sort(), [data]);
  const rows: any[] | undefined = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data?.rows.filter((r: any) => (!fPattern || r.pattern === fPattern) && (!fPlant || r.plant === fPlant) && (!q || r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q)));
  }, [data, search, fPattern, fPlant]);
  const sel = data?.rows.find((r: any) => r.departmentId === selected);
  const changedCells = (data?.rows ?? []).reduce((n: number, r: any) => n + Object.keys(r.overrides).length, 0);

  async function applyOne(code: string | null) {
    if (!pick) return;
    setBusy(true);
    try {
      const r: any = await applyDept({ cells: [{ departmentId: pick.departmentId, dateKey: pick.dateKey, code }] });
      if (r.errors?.length) notify(r.errors[0]);
      setPick(null);
    } catch (e) { notify(e instanceof Error ? e.message : "Gagal menyimpan jadwal"); }
    finally { setBusy(false); }
  }

  function exportXlsx() {
    if (!data) return;
    downloadScheduleWorkbook({
      filename: `Jadwal-${month}.xlsx`, days: data.days, codes: data.codes,
      rows: data.rows.map((r: any) => ({ code: r.code, name: r.name, plant: r.plant, pattern: r.pattern, group: r.group, employeeCount: r.employeeCount, codes: data.days.map((d: string, i: number) => effective(r, i, d)) })),
      exceptions: data.exceptions.map((x: any) => ({ nip: x.nip, fullName: x.fullName, dateKey: x.dateKey, code: x.code })),
    });
  }

  async function runDept(rowsIn: ParsedDeptRow[], dryRun: boolean) {
    const maxCells = Math.max(1, ...rowsIn.map((r) => r.cells.length));
    const size = Math.max(1, Math.min(150, Math.floor(3000 / maxCells)));
    const sum = { set: 0, cleared: 0, unchanged: 0, errorCount: 0, errors: [] as string[], matched: 0, unknown: [] as string[], unknownCount: 0 };
    for (let i = 0; i < rowsIn.length; i += size) {
      const r: any = await importDept({ dryRun, rows: rowsIn.slice(i, i + size) });
      sum.set += r.set; sum.cleared += r.cleared; sum.unchanged += r.unchanged; sum.errorCount += r.errorCount; sum.matched += r.matched; sum.unknownCount += r.unknownCount;
      sum.errors.push(...r.errors); sum.unknown.push(...r.unknownKeys);
    }
    return sum;
  }
  async function runExc(rowsIn: ParsedException[], dryRun: boolean) {
    const sum = { set: 0, cleared: 0, unchanged: 0, errorCount: 0, errors: [] as string[], unknown: [] as string[], unknownCount: 0, inactiveCount: 0 };
    for (let i = 0; i < rowsIn.length; i += 500) {
      const r: any = await importExc({ dryRun, rows: rowsIn.slice(i, i + 500) });
      sum.set += r.set; sum.cleared += r.cleared; sum.unchanged += r.unchanged; sum.errorCount += r.errorCount; sum.unknownCount += r.unknownCount; sum.inactiveCount += r.inactiveCount;
      sum.errors.push(...r.errors); sum.unknown.push(...r.unknownNips);
    }
    return sum;
  }

  async function onFile(file: File) {
    setBusy(true); setLog([]);
    try {
      const parsed = await readScheduleFile(file);
      const lines = [...parsed.depts.problems, ...(parsed.exceptions?.problems ?? [])];
      const dRows = parsed.depts.rows, eRows = parsed.exceptions?.rows ?? [];
      if (!dRows.length && !eRows.length) { setLog(lines.length ? lines : ["Tidak ada baris data yang terbaca."]); return; }
      const d = dRows.length ? await runDept(dRows, true) : null;
      const e = eRows.length ? await runExc(eRows, true) : null;
      if (d?.unknownCount) lines.push(`${d.unknownCount} kode bagian tidak dikenal (contoh: ${d.unknown.slice(0, 8).join(", ")}).`);
      if (e?.unknownCount) lines.push(`${e.unknownCount} NIP pengecualian tidak dikenal (contoh: ${e.unknown.slice(0, 8).join(", ")}).`);
      if (e?.inactiveCount) lines.push(`${e.inactiveCount} karyawan nonaktif dilewati.`);
      const errs = [...(d?.errors ?? []), ...(e?.errors ?? [])], errTotal = (d?.errorCount ?? 0) + (e?.errorCount ?? 0);
      if (errTotal) lines.push(`${errTotal} sel bermasalah:`, ...errs.slice(0, 15).map((x) => `  • ${x}`));
      const total = (d?.set ?? 0) + (d?.cleared ?? 0) + (e?.set ?? 0) + (e?.cleared ?? 0);
      if (total === 0) { notify("Tidak ada perubahan pada berkas ini."); setLog(lines); return; }
      const ok = await askConfirm(
        `Bagian: ${d?.matched ?? 0} dikenali, ${d?.set ?? 0} sel diubah, ${d?.cleared ?? 0} dikembalikan ke otomatis. Pengecualian karyawan: ${e?.set ?? 0} ditambah/diubah, ${e?.cleared ?? 0} dihapus.${errTotal ? ` ${errTotal} sel bermasalah akan dilewati.` : ""} Terapkan?`,
        { confirmLabel: "Terapkan", danger: false });
      if (!ok) { setLog(lines); return; }
      const rd = dRows.length ? await runDept(dRows, false) : null; // bagian dulu, agar pengecualian dibandingkan dengan jadwal bagian terbaru
      const re = eRows.length ? await runExc(eRows, false) : null;
      notify(`Jadwal diimpor: ${(rd?.set ?? 0) + (re?.set ?? 0)} diubah, ${(rd?.cleared ?? 0) + (re?.cleared ?? 0)} dikembalikan/dihapus.`, "success");
      setLog(lines);
    } catch (err) { notify(err instanceof Error ? err.message : "Gagal mengimpor berkas"); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  async function reset() {
    if (!sel) return;
    if (!(await askConfirm(`Hapus semua perubahan manual bagian ${sel.name} pada ${month} (termasuk pengecualian karyawannya) dan kembali ke jadwal otomatis? Absensi yang sudah terisi tidak berubah.`, { confirmLabel: "Reset", danger: true }))) return;
    setBusy(true);
    try { const r: any = await resetMonth({ month, departmentId: sel.departmentId }); notify(`${r.deleted} perubahan dihapus${r.skippedLocked ? `, ${r.skippedLocked} dilewati (periode terkunci)` : ""}.`, "success"); }
    catch (err) { notify(err instanceof Error ? err.message : "Gagal mereset"); }
    finally { setBusy(false); }
  }

  const pickRow = pick && data ? data.rows.find((r: any) => r.departmentId === pick.departmentId) : undefined;
  const filtersOn = !!(fPattern || fPlant);

  return (
    <>
      <FilterBar active={filtersOn} onReset={() => { setFPattern(""); setFPlant(""); }}>
        <FilterChip label="Pola" value={fPattern} onChange={setFPattern} options={[{ value: "", label: "Semua" }, ...patterns.map((p) => ({ value: p, label: p }))]} />
        {plants.length > 0 && <FilterChip label="PT/Area" value={fPlant} onChange={setFPlant} options={[{ value: "", label: "Semua" }, ...plants.map((p) => ({ value: p, label: p }))]} />}
        {data && <span className="filter-hint">{rows?.length ?? 0} dari {data.rows.length} bagian · {changedCells} sel diubah manual · {data.exceptions.length} pengecualian karyawan</span>}
      </FilterBar>

      <div className="list-bar">
        <div className="list-bar-left">
          <button type="button" className="tool-btn wide" disabled={!data || busy} onClick={exportXlsx}><Download size={16} /><span>Ekspor Excel</span></button>
          <button type="button" className="save-btn" disabled={busy} onClick={() => fileRef.current?.click()}><Upload size={16} />{busy ? "Memproses…" : "Impor Excel"}</button>
          <button type="button" className="tool-btn wide" disabled={!sel || busy} onClick={reset} title={sel ? undefined : "Klik nama bagian di tabel untuk memilihnya"}><RotateCcw size={16} /><span>Reset bagian terpilih</span></button>
        </div>
        <div className="list-bar-right">
          <div className="search-box dense">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari kode atau nama bagian" aria-label="Cari bagian" />
            {search && <button type="button" aria-label="Hapus pencarian" onClick={() => setSearch("")}><X size={14} /></button>}
            <Search size={16} />
          </div>
        </div>
      </div>
      <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); }} />
      {log.length > 0 && <pre className="import-note" style={{ whiteSpace: "pre-wrap", marginBottom: 10 }}>{log.join("\n")}</pre>}

      <div className="sc-legend">
        <span><i className="sc-key" /> Otomatis dari pola</span><span><i className="sc-key ov" /> Diubah manual</span><span><i className="sc-key lock" /> Periode terkunci</span>
        <span className="filter-hint">Klik sel untuk mengubah jadwal satu bagian pada satu tanggal. Dipakai oleh “Isi absensi massal”; absensi yang sudah ada tidak berubah. Klik nama bagian untuk pengecualian karyawan.</span>
      </div>

      <section className="panel schedule-panel">
        {!data ? <div className="empty-state">Memuat jadwal…</div>
          : data.rows.length === 0 ? <div className="empty-state">Belum ada bagian yang berisi karyawan. Atur di Data Bagian dan Data Karyawan.</div>
          : rows && rows.length === 0 ? <div className="empty-state">Tidak ada bagian yang cocok.</div> : (
            <div className="table-wrap sc-scroll">
              <table className="shift-grid sched-edit">
                <thead><tr><th className="sticky-col sc-emp">BAGIAN</th>{data.days.map((d: string) => {
                  const h = holidayByDate.get(d); const sun = weekday(d) === 0;
                  return <th key={d} className={h ? "is-holiday" : sun ? "is-sunday" : ""} title={h}><div>{Number(d.slice(8))}</div><small>{DOW[weekday(d)]}</small></th>;
                })}</tr></thead>
                <tbody>
                  {rows!.map((r: any) => (
                    <tr key={r.departmentId} className={selected === r.departmentId ? "sc-row-sel" : ""}>
                      <th className="sticky-col sc-emp">
                        <button type="button" className="sc-dept" onClick={() => setSelected(selected === r.departmentId ? "" : r.departmentId)} aria-pressed={selected === r.departmentId}>
                          <b>{r.name}</b>
                          <small>{r.code} · {r.pattern}{r.group ? ` ${r.group}` : ""} · {r.employeeCount} karyawan{r.exceptionCount ? <> · <em>{r.exceptionCount} pengecualian</em></> : null}</small>
                        </button>
                      </th>
                      {data.days.map((d: string, i: number) => {
                        const ov = r.overrides[d]; const locked = lockedSet.has(d); const code = effective(r, i, d);
                        const on = pick?.departmentId === r.departmentId && pick?.dateKey === d;
                        return (
                          <td key={d} className={holidayByDate.has(d) ? "is-holiday" : weekday(d) === 0 ? "is-sunday" : ""}>
                            <button type="button" disabled={locked || busy} aria-label={`${r.name} tanggal ${d}: ${code || "kosong"}${ov ? " (diubah manual)" : ""}`}
                              className={`sc-cell ${ov ? "ov" : ""} ${locked ? "lock" : ""} ${on ? "sel" : ""}`}
                              onClick={(e) => setPick({ departmentId: r.departmentId, dateKey: d, rect: e.currentTarget.getBoundingClientRect() })}>{code}</button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </section>

      {sel && data && <ExceptionsPanel month={month} dept={sel} exceptions={data.exceptions.filter((x: any) => x.departmentId === sel.departmentId)} codes={data.codes} lockedSet={lockedSet} onApply={applyEmp} />}
      {pick && data && <CodePicker pick={pick} title={pickRow?.name ?? ""} subtitle={`${pickRow?.employeeCount ?? 0} karyawan`} codes={data.codes} busy={busy} onClose={() => setPick(null)} onApply={applyOne} />}
    </>
  );
}

/** Pengecualian untuk karyawan tertentu pada bagian terpilih (daftar ringkas, bukan grid per karyawan). */
function ExceptionsPanel({ month, dept, exceptions, codes, lockedSet, onApply }: { month: string; dept: any; exceptions: any[]; codes: Code[]; lockedSet: Set<string>; onApply: (a: { cells: any[] }) => Promise<any> }) {
  const employees = useQuery(S.schedule.employeesOfDepartment, { departmentId: dept.departmentId }) as { _id: string; nip: string; fullName: string }[] | undefined;
  const [emp, setEmp] = useState("");
  const [date, setDate] = useState(`${month}-01`);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { setEmp(""); setError(""); setDate(`${month}-01`); }, [dept.departmentId, month]);

  async function run(cells: any[], okText?: string) {
    setBusy(true); setError("");
    try {
      const r = await onApply({ cells });
      if (r.errors?.length) setError(r.errors[0]);
      else if (okText) notify(okText, "success");
      return !r.errors?.length;
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal menyimpan"); return false; }
    finally { setBusy(false); }
  }
  async function add() {
    if (!emp) { setError("Pilih karyawan."); return; }
    if (!date.startsWith(month)) { setError(`Tanggal harus pada bulan ${month}.`); return; }
    if (lockedSet.has(date)) { setError("Tanggal itu berada di periode payroll terkunci."); return; }
    if (!code) { setError("Pilih kode jadwal."); return; }
    if (await run([{ employeeId: emp, dateKey: date, code }], "Pengecualian tersimpan.")) setEmp("");
  }

  return (
    <section className="panel schedule-panel sc-exc">
      <div className="sc-exc-head"><b>Pengecualian karyawan — {dept.name}</b><small>Untuk karyawan yang jadwalnya berbeda dari jadwal bagian pada tanggal tertentu. Menang atas jadwal bagian.</small></div>
      <div className="sc-exc-add">
        <div className="sc-exc-emp"><Combobox value={emp} onChange={setEmp} options={employees?.map((e) => ({ value: e._id, label: e.fullName, code: e.nip }))} placeholder="Cari/Pilih karyawan…" /></div>
        <input className="finput" type="date" min={`${month}-01`} max={`${month}-${lastDay(month)}`} value={date} onChange={(e) => setDate(e.target.value)} aria-label="Tanggal" />
        <select className="finput" value={code} onChange={(e) => setCode(e.target.value)} aria-label="Kode"><option value="">Kode…</option>{codes.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}</select>
        <button type="button" className="save-btn" disabled={busy} onClick={add}><Plus size={16} /> Tambah</button>
      </div>
      {error && <div className="form-error" role="alert">{error}</div>}
      {exceptions.length === 0 ? <div className="empty-state" style={{ padding: 16 }}>Belum ada pengecualian karyawan pada bulan ini.</div> : (
        <table className="dt sc-exc-table">
          <thead><tr><th>NIP</th><th>Nama</th><th>Tanggal</th><th>Jadwal bagian</th><th>Kode karyawan</th><th /></tr></thead>
          <tbody>{exceptions.map((x) => (
            <tr key={`${x.employeeId}|${x.dateKey}`}>
              <td>{x.nip}</td><td><b className="cell-strong">{x.fullName}</b></td><td>{x.dateKey}</td><td>{x.defaultCode ?? "—"}</td><td><span className="code-chip">{x.code}</span></td>
              <td><button type="button" className="table-action danger" aria-label={`Hapus pengecualian ${x.fullName} ${x.dateKey}`} disabled={busy || lockedSet.has(x.dateKey)} onClick={() => run([{ employeeId: x.employeeId, dateKey: x.dateKey, code: null }])}><Trash2 size={13} /></button></td>
            </tr>))}</tbody>
        </table>
      )}
    </section>
  );
}

function CodePicker({ pick, title, subtitle, codes, busy, onClose, onApply }: { pick: Pick; title: string; subtitle: string; codes: Code[]; busy: boolean; onClose: () => void; onApply: (code: string | null) => void }) {
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const list = useMemo(() => { const s = q.trim().toLowerCase(); return s ? codes.filter((c) => c.code.toLowerCase().includes(s) || c.name.toLowerCase().includes(s)) : codes; }, [codes, q]);
  const W = 300, H = 360;
  const left = Math.max(8, Math.min(pick.rect.left, window.innerWidth - W - 8));
  const below = pick.rect.bottom + H + 12 < window.innerHeight;
  const top = below ? pick.rect.bottom + 6 : Math.max(8, pick.rect.top - H - 6);

  useEffect(() => {
    const down = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("mousedown", down); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [onClose]);

  function enter() {
    const exact = codes.find((c) => c.code.toLowerCase() === q.trim().toLowerCase());
    const target = exact ?? (list.length === 1 ? list[0] : undefined);
    if (target) onApply(target.code);
  }

  return (
    <div className="sc-pop" ref={box} style={{ left, top, width: W, maxHeight: H }} role="dialog" aria-label="Pilih kode jadwal">
      <div className="sc-pop-head"><b>{title}</b><small>{pick.dateKey} · {subtitle}</small></div>
      <div className="sc-pop-warn">Berlaku untuk semua karyawan bagian ini. Absensi yang sudah terisi tidak berubah.</div>
      <input className="finput" autoFocus placeholder="Ketik kode atau nama, Enter untuk memilih" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); enter(); } }} aria-label="Cari kode" />
      <ul className="sc-pop-list">
        <li><button type="button" disabled={busy} onClick={() => onApply(null)}><b>↺</b><span>Otomatis (kembali ke pola)</span></button></li>
        {list.map((c) => <li key={c.code}><button type="button" disabled={busy} onClick={() => onApply(c.code)}><b>{c.code}</b><span>{c.name}</span></button></li>)}
        {list.length === 0 && <li className="sc-pop-empty">Tidak ada kode yang cocok</li>}
      </ul>
    </div>
  );
}
