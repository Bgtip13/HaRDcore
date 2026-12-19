"use client";
import Link from "next/link";
import { useQuery } from "convex/react";
import { CalendarDays, FileText, RefreshCw, UserCheck, UserMinus, Users, Wallet } from "lucide-react";
import { api } from "../../convex/_generated/api";
import { Skeleton } from "@/components/skeleton";

const idr = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
const compact = (n: number) => (n >= 1e9 ? `${+(n / 1e9).toFixed(1)} M` : n >= 1e6 ? `${+(n / 1e6).toFixed(1)} jt` : n >= 1e3 ? `${Math.round(n / 1e3)} rb` : String(n));
const PALETTE = ["#2563eb", "#10b981", "#f59e0b", "#94a3b8", "#8b5cf6"];

type Period = { periodKey: string; net: number; deductions: number };
type Tone = "blue" | "green" | "amber";

function Metric({ title, value, foot, icon: Icon, tone = "blue", loading = false }: { title: string; value: string; foot: string; icon: typeof Users; tone?: Tone; loading?: boolean }) {
  return (
    <section className="metric-card">
      <div className="metric-top"><span>{title}</span><span className={`metric-icon ${tone}`}><Icon size={16} /></span></div>
      <div className="metric-value">{loading ? <Skeleton h={28} w="65%" /> : value}</div>
      <div className="metric-foot">{loading ? <Skeleton h={11} w="45%" /> : foot}</div>
    </section>
  );
}

function smoothPath(points: [number, number][]) {
  return points.reduce((d, [x, y], i, arr) => {
    if (i === 0) return `M${x},${y}`;
    const [px, py] = arr[i - 1];
    const cx = (px + x) / 2;
    return `${d} C${cx},${py} ${cx},${y} ${x},${y}`;
  }, "");
}

function TrendChart({ periods }: { periods: Period[] }) {
  const W = 640, H = 240, L = 54, R = 34, T = 14, B = 30;
  const max = Math.max(1, ...periods.map((p) => Math.max(p.net, p.deductions)));
  const step = Math.pow(10, Math.floor(Math.log10(max)));
  const top = Math.ceil(max / step) * step;
  const x = (i: number) => (periods.length === 1 ? (L + W - R) / 2 : L + (i * (W - L - R)) / (periods.length - 1));
  const y = (v: number) => T + (1 - v / top) * (H - T - B);
  const net: [number, number][] = periods.map((p, i) => [x(i), y(p.net)]);
  const ded: [number, number][] = periods.map((p, i) => [x(i), y(p.deductions)]);
  const area = `${smoothPath(net)} L${x(periods.length - 1)},${H - B} L${x(0)},${H - B} Z`;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * top);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="trend-chart" role="img" aria-label="Grafik tren payroll">
      <defs><linearGradient id="netFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2563eb" stopOpacity=".18" /><stop offset="1" stopColor="#2563eb" stopOpacity="0" /></linearGradient></defs>
      {ticks.map((t) => (
        <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid-line" /><text x={L - 8} y={y(t) + 4} textAnchor="end" className="axis-text">{compact(t)}</text></g>
      ))}
      {periods.length > 1 && <path d={area} fill="url(#netFill)" />}
      {periods.length > 1 && <path d={smoothPath(ded)} className="line-ded" />}
      {periods.length > 1 && <path d={smoothPath(net)} className="line-net" />}
      {periods.map((p, i) => (
        <g key={p.periodKey}>
          <circle cx={net[i][0]} cy={net[i][1]} r={4} className="dot-net"><title>{`${p.periodKey} · Gaji bersih ${idr(p.net)}`}</title></circle>
          <circle cx={ded[i][0]} cy={ded[i][1]} r={3.5} className="dot-ded"><title>{`${p.periodKey} · Potongan ${idr(p.deductions)}`}</title></circle>
          <text x={x(i)} y={H - 8} textAnchor="middle" className="axis-text">{p.periodKey}</text>
        </g>
      ))}
    </svg>
  );
}

function Donut({ parts, total }: { parts: { name: string; count: number }[]; total: number }) {
  const r = 52, c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg viewBox="0 0 140 140" className="donut-chart" role="img" aria-label="Komposisi karyawan">
      <circle cx="70" cy="70" r={r} fill="none" stroke="#eef1f6" strokeWidth="16" />
      {parts.map((p, i) => {
        const len = total ? (p.count / total) * c : 0;
        const el = <circle key={p.name} cx="70" cy="70" r={r} fill="none" stroke={PALETTE[i % PALETTE.length]} strokeWidth="16" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset} transform="rotate(-90 70 70)" />;
        offset += len;
        return el;
      })}
      <text x="70" y="68" textAnchor="middle" className="donut-total">{total}</text>
      <text x="70" y="86" textAnchor="middle" className="axis-text">Karyawan</text>
    </svg>
  );
}

export function Dashboard() {
  const data = useQuery(api.dashboard.summary, {});
  const totalSlips = (data?.slips.sent ?? 0) + (data?.slips.queued ?? 0) + (data?.slips.failed ?? 0);
  const periods: Period[] = data?.periods ?? [];
  const parts: { name: string; count: number }[] = data?.statusComposition ?? [];
  const loading = data === undefined;
  const absences = data ? data.attendance.alpha + data.attendance.sick + data.attendance.permission : 0;

  return (
    <main className="content flush">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Ringkasan payroll</div>
          <h1>Dashboard</h1>
          <p className="subtitle">Ringkasan payroll dan aktivitas karyawan perusahaan.</p>
        </div>
        <Link className="period-select" href="/payroll">{data?.latest?.periodKey ? `Periode ${data.latest.periodKey}` : "Belum ada periode"}</Link>
      </div>

      <div className="metrics">
        <Metric loading={loading} title="Karyawan aktif" value={data ? String(data.employeeCount) : "—"} foot="Dari data master karyawan" icon={Users} />
        <Metric loading={loading} title="Total gaji bersih (THP)" value={data?.latest ? idr(data.latest.totals.net) : "—"} foot={data?.latest ? `Periode ${data.latest.periodKey}` : "Belum dihitung"} icon={Wallet} tone="green" />
        <Metric loading={loading} title="Ketidakhadiran" value={data ? String(absences) : "—"} foot={data ? `${data.attendance.alpha} alfa · ${data.attendance.sick} sakit · ${data.attendance.permission} izin` : "Rekap absensi"} icon={CalendarDays} tone="amber" />
        <Metric loading={loading} title="Slip terkirim" value={data ? `${data.slips.sent}/${totalSlips}` : "—"} foot={data ? `${data.slips.failed} gagal · ${data.slips.queued} menunggu` : "Status distribusi slip"} icon={FileText} />
      </div>

      <div className="metrics">
        <Metric loading={loading} title="Karyawan PKWTT" value={data ? String(data.workforce.pkwtt) : "—"} foot="Karyawan tetap aktif" icon={UserCheck} tone="green" />
        <Metric loading={loading} title="Karyawan PKWT" value={data ? String(data.workforce.pkwt) : "—"} foot={data && data.workforce.unclassified ? `${data.workforce.unclassified} belum diisi jenis kontraknya` : "Kontrak waktu tertentu aktif"} icon={Users} />
        <Metric loading={loading} title="Kontrak habis (kontrak kembali)" value={data ? String(data.workforce.contractEnded) : "—"} foot="Perpanjangan kontrak" icon={RefreshCw} tone="amber" />
        <Metric loading={loading} title="Pensiun (kontrak baru)" value={data ? String(data.workforce.retired) : "—"} foot="Pensiun, kontrak baru" icon={UserMinus} tone="amber" />
      </div>

      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-heading">
            <div><div className="panel-title">Tren Payroll</div><div className="panel-caption">Gaji bersih dan potongan · 6 periode terakhir</div></div>
            <div className="legend"><span><i className="dot" />Gaji bersih</span><span><i className="dot gray" />Potongan</span></div>
          </div>
          {loading ? <Skeleton h={220} r={10} /> : periods.length ? <div className="chart-scroll"><TrendChart periods={periods} /></div> : <div className="empty-state">Grafik akan muncul setelah payroll pertama dihitung.</div>}
        </section>
        <section className="panel">
          <div className="panel-heading"><div><div className="panel-title">Komposisi Karyawan</div><div className="panel-caption">Berdasarkan status kepegawaian</div></div></div>
          {loading ? <Skeleton h={140} r={10} /> : parts.length && data ? (
            <div className="donut-wrap">
              <Donut parts={parts} total={data.employeeCount} />
              <ul className="donut-legend">
                {parts.map((x, i) => (
                  <li key={x.name}><span><i className="swatch" style={{ background: PALETTE[i % PALETTE.length] }} />{x.name}</span><b>{x.count} · {data.employeeCount ? Math.round((x.count / data.employeeCount) * 100) : 0}%</b></li>
                ))}
              </ul>
            </div>
          ) : <div className="empty-state">Tambahkan data karyawan dan status untuk melihat komposisi.</div>}
        </section>
      </div>

      <div className="bottom-grid">
        <section className="panel">
          <div className="panel-heading"><div><div className="panel-title">Distribusi Slip Gaji</div><div className="panel-caption">Status pengiriman seluruh periode</div></div><Link className="panel-link" href="/payslips">Lihat semua</Link></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Status</th><th>Jumlah</th><th>Keterangan</th></tr></thead>
              <tbody>
                <tr><td>Terkirim</td><td>{data?.slips.sent ?? 0}</td><td><span className="status sent">Berhasil</span></td></tr>
                <tr><td>Menunggu</td><td>{data?.slips.queued ?? 0}</td><td><span className="status pending">Pending</span></td></tr>
                <tr><td>Gagal</td><td>{data?.slips.failed ?? 0}</td><td><span className="status issue">Perlu tindakan</span></td></tr>
              </tbody>
            </table>
          </div>
        </section>
        <section className="panel">
          <div className="panel-heading"><div><div className="panel-title">Perlu Tindakan</div><div className="panel-caption">Validasi sebelum payroll dikunci</div></div></div>
          <div className="action-list">
            <div className="action-item"><i className="action-indicator" /><div><div className="action-title">Periksa data karyawan</div><div className="action-desc">Pastikan jabatan, status, rekening, dan status PPh 21 sudah benar.</div></div></div>
            <div className="action-item"><i className="action-indicator" /><div><div className="action-title">Lengkapi absensi</div><div className="action-desc">Periksa alfa, sakit, dan izin sebelum menghitung payroll.</div></div></div>
            <div className="action-item"><i className="action-indicator red" /><div><div className="action-title">{data?.latest ? `Periode ${data.latest.periodKey}: ${({ draft: "Draft", review: "Review", approved: "Disetujui", locked: "Terkunci", cancelled: "Dibatalkan" } as Record<string, string>)[data.latest.status] ?? data.latest.status}` : "Belum ada payroll"}</div><div className="action-desc">Tinjau hasil perhitungan dan kunci hanya setelah semua data terverifikasi.</div></div></div>
          </div>
        </section>
      </div>
    </main>
  );
}
