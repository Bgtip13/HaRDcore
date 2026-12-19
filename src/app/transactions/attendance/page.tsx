"use client";
import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { CalendarDays, CheckCheck, ChevronLeft, ChevronRight, Eraser, Search, Trash2, X } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { askConfirm, notify } from "@/lib/dialog";
import { Skeleton } from "@/components/skeleton";
import { DataTable, exportCsv, type Column } from "@/components/ui/data-table";
import { FilterChip } from "@/components/ui/list-parts";

type Status = "present" | "alpha" | "sick" | "permission" | "leave" | "holiday";
const STATUSES: { key: Status; label: string }[] = [
  { key: "present", label: "Hadir" }, { key: "alpha", label: "Alfa" }, { key: "sick", label: "Sakit" },
  { key: "permission", label: "Izin" }, { key: "leave", label: "Cuti" }, { key: "holiday", label: "Libur" },
];
const LABEL = Object.fromEntries(STATUSES.map((s) => [s.key, s.label])) as Record<Status, string>;
type Filter = "all" | "none" | Status;

// Tanggal lokal (bukan UTC) supaya dini hari WIB tidak mundur sehari.
const pad = (n: number) => String(n).padStart(2, "0");
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (key: string) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d); };
const shiftDay = (key: string, delta: number) => { const d = parse(key); d.setDate(d.getDate() + delta); return keyOf(d); };
const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((x) => x[0]).join("").toUpperCase();

export default function AttendancePage() {
  const [tab, setTab] = useState<"daily" | "history">("daily");
  const [dateKey, setDateKey] = useState(() => keyOf(new Date()));
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [hStatus, setHStatus] = useState("");
  const [pending, setPending] = useState<Record<string, Status | null>>({});
  const inflight = useRef<Set<string>>(new Set());
  const month = dateKey.slice(0, 7);

  const records = useQuery(api.transactions.listAttendance, { month });
  const holidays = useQuery(api.holidays.list, { month });
  const employees = useQuery(api.masters.listEmployees, { activeOnly: true });
  const save = useMutation(api.transactions.saveAttendance);
  const del = useMutation(api.transactions.deleteAttendance);

  const dayRecords = useMemo(() => {
    const map = new Map<string, any>();
    for (const r of (records as any[] | undefined) ?? []) if (r.dateKey === dateKey) map.set(String(r.employeeId), r);
    return map;
  }, [records, dateKey]);
  const holiday = (holidays as any[] | undefined)?.find((h) => h.dateKey === dateKey && h.isWorkingDayOverride !== true);
  const loading = employees === undefined || records === undefined;

  const statusOf = (id: string): Status | undefined => {
    if (id in pending) return pending[id] ?? undefined;
    return dayRecords.get(id)?.status;
  };

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: 0, none: 0 };
    for (const e of (employees as any[] | undefined) ?? []) {
      const id = String(e._id);
      const st = id in pending ? pending[id] ?? undefined : dayRecords.get(id)?.status;
      c.all++;
      if (!st) c.none++; else c[st] = (c[st] ?? 0) + 1;
    }
    return c;
  }, [employees, dayRecords, pending]);

  const q = search.trim().toLowerCase();
  const list = useMemo(() => ((employees as any[] | undefined) ?? []).filter((e) => {
    if (q && !(e.fullName.toLowerCase().includes(q) || e.nip.toLowerCase().includes(q) || (e.position?.name ?? "").toLowerCase().includes(q))) return false;
    const id = String(e._id);
    const st = id in pending ? pending[id] ?? undefined : dayRecords.get(id)?.status;
    if (filter === "all") return true;
    if (filter === "none") return !st;
    return st === filter;
  }), [employees, q, filter, dayRecords, pending]);

  const clearPending = (id: string) => setPending((p) => { const n = { ...p }; delete n[id]; return n; });

  async function setStatus(emp: any, status: Status, note?: string, quiet = false): Promise<boolean> {
    const id = String(emp._id);
    if (inflight.current.has(id)) return false;
    inflight.current.add(id);
    const rec = dayRecords.get(id);
    setPending((p) => ({ ...p, [id]: status })); // tampil seketika (optimistic)
    try { await save({ id: rec?._id, employeeId: emp._id, dateKey, status, note: note ?? rec?.note }); return true; }
    catch (e) { if (!quiet) notify(e instanceof Error ? e.message : "Gagal menyimpan absensi"); return false; }
    finally { inflight.current.delete(id); clearPending(id); }
  }

  async function clearStatus(emp: any) {
    const id = String(emp._id);
    const rec = dayRecords.get(id);
    if (!rec || inflight.current.has(id)) return;
    inflight.current.add(id);
    setPending((p) => ({ ...p, [id]: null }));
    try { await del({ id: rec._id }); }
    catch (e) { notify(e instanceof Error ? e.message : "Gagal menghapus absensi"); }
    finally { inflight.current.delete(id); clearPending(id); }
  }

  async function markAllPresent() {
    const targets = list.filter((e) => !statusOf(String(e._id)));
    if (!targets.length) return notify("Semua karyawan pada daftar ini sudah terisi.", "success");
    if (!(await askConfirm(`Tandai ${targets.length} karyawan yang belum terisi sebagai Hadir pada ${parse(dateKey).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}?`, { confirmLabel: "Tandai hadir", danger: false }))) return;
    let failed = 0, next = 0;
    await Promise.all(Array.from({ length: Math.min(6, targets.length) }, async () => {
      while (next < targets.length) { const emp = targets[next++]; if (!(await setStatus(emp, "present", undefined, true))) failed++; }
    }));
    if (failed) notify(`${failed} dari ${targets.length} karyawan gagal disimpan. Coba lagi untuk sisanya.`);
    else notify(`${targets.length} karyawan ditandai hadir.`, "success");
  }

  const historyRows = useMemo(() => ((records as any[] | undefined) ?? [])
    .filter((r) => (!hStatus || r.status === hStatus) && (!q || r.employee?.fullName.toLowerCase().includes(q) || r.employee?.nip.toLowerCase().includes(q)))
    .sort((a, b) => (a.dateKey < b.dateKey ? 1 : a.dateKey > b.dateKey ? -1 : (a.employee?.fullName ?? "").localeCompare(b.employee?.fullName ?? ""))), [records, q, hStatus]);

  async function removeRecord(r: any) {
    if (!(await askConfirm("Hapus catatan absensi ini?"))) return;
    try { await del({ id: r._id }); } catch (e) { notify(e instanceof Error ? e.message : "Gagal menghapus"); }
  }
  const historyCols: Column<any>[] = [
    { key: "date", header: "Tanggal", value: (r) => r.dateKey, width: 120 },
    { key: "nip", header: "NIP", value: (r) => r.employee?.nip, width: 110 },
    { key: "name", header: "Karyawan", value: (r) => r.employee?.fullName, render: (r) => <b className="cell-strong">{r.employee?.fullName}</b> },
    { key: "status", header: "Status", value: (r) => LABEL[r.status as Status], render: (r) => <span className={`status-text ${r.status === "present" ? "ok" : r.status === "alpha" ? "off" : "info"}`}>{LABEL[r.status as Status]}</span> },
    { key: "note", header: "Keterangan", value: (r) => r.note },
    { key: "act", header: "", sortable: false, noExport: true, width: 56, render: (r) => <button className="table-action danger" aria-label="Hapus catatan" onClick={() => removeRecord(r)}><Trash2 size={13} /></button> },
  ];

  const chips: { key: Filter; label: string }[] = [{ key: "all", label: "Semua" }, { key: "none", label: "Belum diisi" }, ...STATUSES];

  return (
    <main className="content flush">
      <div className="att-tabs" role="tablist">
        <button role="tab" aria-selected={tab === "daily"} className={tab === "daily" ? "on" : ""} onClick={() => setTab("daily")}>Input harian</button>
        <button role="tab" aria-selected={tab === "history"} className={tab === "history" ? "on" : ""} onClick={() => setTab("history")}>Riwayat bulanan</button>
      </div>

      <section className="panel att-panel">
        <div className="att-toolbar">
          <div className="search-box dense">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama, NIP, atau jabatan" aria-label="Cari karyawan" />
            {search && <button type="button" aria-label="Hapus pencarian" onClick={() => setSearch("")}><X size={14} /></button>}
            <Search size={16} />
          </div>
          {tab === "daily" ? (
            <>
              <div className="date-nav">
                <button type="button" aria-label="Hari sebelumnya" onClick={() => setDateKey(shiftDay(dateKey, -1))}><ChevronLeft size={16} /></button>
                <input type="date" value={dateKey} onChange={(e) => e.target.value && setDateKey(e.target.value)} aria-label="Tanggal absensi" />
                <button type="button" aria-label="Hari berikutnya" onClick={() => setDateKey(shiftDay(dateKey, 1))}><ChevronRight size={16} /></button>
              </div>
              <button type="button" className="tool-btn wide" onClick={() => setDateKey(keyOf(new Date()))}>Hari ini</button>
              <button type="button" className="save-btn" onClick={markAllPresent} disabled={loading}><CheckCheck size={16} /> Tandai belum terisi = Hadir</button>
            </>
          ) : (
            <>
              <label className="month-picker" title="Bulan"><span className="mp-label">Bulan:</span><input type="month" value={month} onChange={(e) => e.target.value && setDateKey(`${e.target.value}-01`)} aria-label="Bulan" /></label>
              <FilterChip label="Status" value={hStatus} onChange={setHStatus} options={[{ value: "", label: "Semua" }, ...STATUSES.map((x) => ({ value: x.key, label: x.label }))]} />
              <button type="button" className="tool-btn wide" disabled={!historyRows.length} onClick={() => exportCsv(`absensi-${month}.csv`, historyCols, historyRows)}>Ekspor</button>
              <span className="count-pill" title="Jumlah catatan">{historyRows.length.toLocaleString("id-ID")}</span>
            </>
          )}
        </div>

        {tab === "daily" ? (
          <>
            <p className="att-date-label">{parse(dateKey).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
            {holiday && <div className="att-banner"><CalendarDays size={15} /> Hari libur: <b>{holiday.name}</b>. Gunakan status “Libur” bila karyawan tidak bekerja.</div>}
            <div className="att-chips">
              {chips.map((c) => (
                <button key={c.key} type="button" className={`att-chip ${filter === c.key ? "on" : ""}`} onClick={() => setFilter(filter === c.key && c.key !== "all" ? "all" : c.key)}>
                  {c.label} <b>{loading ? "–" : counts[c.key] ?? 0}</b>
                </button>
              ))}
            </div>

            {loading ? (
              <div className="att-list">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="att-row"><div className="att-emp"><Skeleton w={38} h={38} r={19} /><div style={{ display: "grid", gap: 7, flex: 1 }}><Skeleton h={13} w="55%" /><Skeleton h={10} w="35%" /></div></div><Skeleton h={30} w={300} r={15} /><Skeleton h={32} /></div>)}</div>
            ) : list.length === 0 ? (
              <div className="empty-state">{(employees as any[]).length === 0 ? "Belum ada karyawan aktif. Tambahkan melalui menu Data Karyawan." : "Tidak ada karyawan yang cocok dengan pencarian atau filter."}</div>
            ) : (
              <div className="att-list">
                {list.map((e) => {
                  const id = String(e._id);
                  const st = statusOf(id);
                  const rec = dayRecords.get(id);
                  return (
                    <div key={id} className="att-row">
                      <div className="att-emp">
                        <div className="avatar">{initials(e.fullName)}</div>
                        <div className="att-emp-text">
                          <div className="att-emp-name">{e.fullName}</div>
                          <div className="att-emp-sub">{e.nip}{e.position?.name ? ` · ${e.position.name}` : ""}</div>
                        </div>
                      </div>
                      <div className="att-seg" role="group" aria-label={`Status ${e.fullName}`}>
                        {STATUSES.map((s) => (
                          <button key={s.key} type="button" className={`att-opt ${s.key} ${st === s.key ? "on" : ""}`} aria-pressed={st === s.key} onClick={() => st !== s.key && setStatus(e, s.key)}>{s.label}</button>
                        ))}
                      </div>
                      <div className="att-right">
                        <input className="att-note" key={`${id}-${rec?.note ?? ""}`} defaultValue={rec?.note ?? ""} disabled={!st || !rec} placeholder={st ? "Keterangan (opsional)" : "Pilih status dulu"}
                          onKeyDown={(ev) => { if (ev.key === "Enter") (ev.target as HTMLInputElement).blur(); }}
                          onBlur={(ev) => { const v = ev.target.value.trim(); if (rec && v !== (rec.note ?? "")) setStatus(e, rec.status, v); }} />
                        <button type="button" className="att-clear" title="Kosongkan status" aria-label={`Kosongkan status ${e.fullName}`} disabled={!rec} onClick={() => clearStatus(e)} style={{ visibility: rec ? "visible" : "hidden" }}><Eraser size={15} /></button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {!loading && list.length > 0 && <p className="att-count" style={{ marginTop: 12 }}>Menampilkan {list.length} dari {counts.all} karyawan aktif</p>}
          </>
        ) : (
          <DataTable columns={historyCols} rows={records === undefined ? undefined : historyRows} rowKey={(r: any) => String(r._id)} emptyText="Belum ada catatan absensi pada bulan ini." />
        )}
      </section>
    </main>
  );
}
