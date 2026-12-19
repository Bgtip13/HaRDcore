"use client";
import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { FilterBar, FilterChip } from "@/components/ui/list-parts";
import { ScheduleEditor } from "@/components/schedule-editor";
import { wibMonthKey } from "@/lib/wib";
import { api } from "../../../convex/_generated/api";
import { PATTERNS, SLOT_HOURS, SLOT_LABEL, holidayCode, monthDays, rosterFor, scheduledCode, weekday, type ShiftPattern } from "../../../convex/shiftEngine";

const ROTATING: ShiftPattern[] = ["4G3S", "3G3S", "2G2S"];
const DOW = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const pad = (n: number) => String(n).padStart(2, "0");
const thisMonth = () => wibMonthKey();

export default function SchedulePage() {
  const [month, setMonth] = useState(thisMonth);
  const [tab, setTab] = useState<"editor" | "rotasi">("editor");
  const [deptId, setDeptId] = useState("");
  const holidays = useQuery(api.holidays.list, { month });
  const departments = useQuery(api.shifts.listDepartments, {});
  const days = useMemo(() => monthDays(month), [month]);
  const holidayOf = useMemo(() => new Map(((holidays as any[]) ?? []).filter((h) => h.isWorkingDayOverride !== true).map((h) => [h.dateKey, h])), [holidays]);
  const dept = departments?.rows.find((d: any) => d._id === deptId);
  const monthLabel = new Date(`${month}-01T00:00:00`).toLocaleDateString("id-ID", { month: "long", year: "numeric" });

  const head = (
    <thead><tr><th className="sticky-col">WAKTU</th>{days.map((d) => {
      const h = holidayOf.get(d); const sun = weekday(d) === 0;
      return <th key={d} className={h ? "is-holiday" : sun ? "is-sunday" : ""} title={h ? `${h.name} (${holidayCode(h)})` : undefined}><div>{Number(d.slice(8))}</div><small>{DOW[weekday(d)]}</small></th>;
    })}</tr></thead>
  );

  return (
    <main className="content flush">
      <FilterBar>
        <label className="month-picker" title="Bulan"><span className="mp-label">Bulan:</span><input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Bulan" /></label>
        <span className="filter-hint">Dihitung otomatis dari pola rotasi. Cocokkan dengan jadwal cetak sebelum dipakai untuk absensi.</span>
      </FilterBar>

      <div className="att-tabs" role="tablist">
        <button role="tab" aria-selected={tab === "editor"} className={tab === "editor" ? "on" : ""} onClick={() => setTab("editor")}>Jadwal per bagian (edit &amp; Excel)</button>
        <button role="tab" aria-selected={tab === "rotasi"} className={tab === "rotasi" ? "on" : ""} onClick={() => setTab("rotasi")}>Pola rotasi</button>
      </div>

      {tab === "editor" ? <ScheduleEditor month={month} /> : (<>

      {ROTATING.map((p) => (
        <section className="panel schedule-panel" key={p}>
          <div className="panel-heading"><div><div className="panel-title">Jadwal Kerja {PATTERNS[p].label} — {monthLabel}</div><div className="panel-caption">{PATTERNS[p].note}</div></div></div>
          <div className="table-wrap">
            <table className="shift-grid">{head}
              <tbody>{PATTERNS[p].slots.map((slot) => (
                <tr key={slot}><th className="sticky-col">{SLOT_LABEL[slot].toUpperCase()}{SLOT_HOURS[slot] && <small>{SLOT_HOURS[slot]}</small>}</th>
                  {days.map((d) => <td key={d} className={holidayOf.has(d) ? "is-holiday" : weekday(d) === 0 ? "is-sunday" : ""}>{(rosterFor(p, d)[slot] ?? []).join("")}</td>)}
                </tr>))}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      <section className="panel schedule-panel">
        <div className="panel-heading"><div><div className="panel-title">Kode absensi terjadwal per bagian</div><div className="panel-caption">Kode yang otomatis berlaku bila karyawan masuk sesuai jadwal. Pengecualian (cuti, sakit, mangkir) diinput terpisah.</div></div></div>
        <FilterBar>
          <FilterChip label="Bagian" value={deptId} onChange={setDeptId} options={[{ value: "", label: "Pilih bagian…" }, ...(departments?.rows.filter((d: any) => d.isActive).map((d: any) => ({ value: d._id as string, label: `${d.code} · ${d.name} (${PATTERNS[d.pattern as ShiftPattern].label}${d.group ? ` grup ${d.group}` : ""})` })) ?? [])]} />
          {dept && <span className="filter-hint">{dept.employeeCount} karyawan aktif</span>}
        </FilterBar>
        {dept ? (
          <div className="table-wrap"><table className="shift-grid">{head}<tbody><tr><th className="sticky-col">KODE</th>
            {days.map((d) => { const c = scheduledCode(dept.pattern, dept.group, d, holidayOf.get(d)); return <td key={d} className={`code-${c === "X" ? "off" : holidayOf.has(d) ? "holiday" : "work"}`}>{c}</td>; })}
          </tr></tbody></table></div>
        ) : <div className="empty-state">{departments?.rows.length === 0 ? "Belum ada bagian. Impor dulu di Data Bagian." : "Pilih bagian untuk melihat kode per tanggal."}</div>}
      </section>
      </>)}
    </main>
  );
}
