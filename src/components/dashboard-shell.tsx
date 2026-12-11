"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { api } from "../../convex/_generated/api";
import { Activity, ArrowDownRight, Building2, CalendarRange, Tags, BriefcaseBusiness, CalendarDays, CircleDollarSign, ClipboardList, Clock3, FileText, FileUp, Info, LayoutDashboard, LogOut, Search, Settings, Settings2, TrendingUp, UserCog, Users, Wallet, X } from "lucide-react";
import { AppFooter, NbLogo } from "@/components/brand";

type Tone = "green" | "blue" | "orange" | "purple";
type Icon = typeof Users;
type NavItem = { name: string; icon: Icon; href: string; tone: Tone };
type Group = { id: string; label: string; icon: Icon; items: NavItem[]; direct?: string };

const groups: Group[] = [
  // Dashboard langsung terbuka dengan satu klik (tanpa panel menu).
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, direct: "/", items: [
    { name: "Dashboard", icon: LayoutDashboard, href: "/", tone: "blue" },
  ] },
  { id: "ringkasan", label: "Payroll", icon: Wallet, items: [
    { name: "Rekap Payroll", icon: Wallet, href: "/payroll", tone: "green" },
    { name: "Slip Gaji", icon: FileText, href: "/payslips", tone: "green" },
    { name: "Impor Data", icon: FileUp, href: "/import", tone: "orange" },
  ] },
  { id: "master", label: "Data Master", icon: Users, items: [
    { name: "Data Karyawan", icon: Users, href: "/master/employees", tone: "blue" },
    { name: "Data Jabatan", icon: BriefcaseBusiness, href: "/master/positions", tone: "blue" },
    { name: "Data Bagian", icon: Building2, href: "/master/departments", tone: "blue" },
    { name: "Kode Absensi", icon: Tags, href: "/master/attendance-codes", tone: "purple" },
    { name: "Aturan Status", icon: Settings2, href: "/master/statuses", tone: "orange" },
    { name: "Riwayat Pajak Sebelumnya", icon: FileText, href: "/master/tax-history", tone: "orange" },
    { name: "Kalender Hari Libur", icon: CalendarDays, href: "/master/holidays", tone: "purple" },
  ] },
  { id: "transaksi", label: "Transaksi", icon: ClipboardList, items: [
    { name: "Jadwal Sif", icon: CalendarRange, href: "/schedule", tone: "purple" },
    { name: "Cuti & Absensi Bulanan", icon: CalendarRange, href: "/leave", tone: "purple" },
    { name: "Input Absensi", icon: CalendarDays, href: "/transactions/attendance", tone: "green" },
    { name: "Insentif & Bonus", icon: TrendingUp, href: "/transactions/incentives", tone: "green" },
    { name: "Input Lembur", icon: Clock3, href: "/transactions/overtime", tone: "green" },
    { name: "Input Potongan", icon: ArrowDownRight, href: "/transactions/deductions", tone: "green" },
    { name: "Input BPJS", icon: Activity, href: "/transactions/bpjs", tone: "green" },
  ] },
  { id: "sistem", label: "Sistem", icon: Settings, items: [
    { name: "Profil Perusahaan", icon: BriefcaseBusiness, href: "/settings/company", tone: "blue" },
    { name: "Aturan PPh 21", icon: CircleDollarSign, href: "/settings/tax", tone: "orange" },
    { name: "Pengguna", icon: UserCog, href: "/settings/users", tone: "purple" },
    { name: "Tentang Aplikasi", icon: Info, href: "/settings/about", tone: "purple" },
  ] },
];
const allItems = groups.flatMap((g) => g.items);
const ROLE_LABEL: Record<string, string> = { owner: "Owner", hrd: "HRD", finance: "Finance", viewer: "Viewer" };

export function DashboardShell({ children, active = "Dashboard" }: { children: React.ReactNode; active?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const { signOut } = useAuthActions();
  const workspace = useQuery(api.companies.current, {});
  const [openId, setOpenId] = useState<string | null>(null);
  const [navigating, setNavigating] = useState(false);
  const [prevPath, setPrevPath] = useState(pathname);
  const [term, setTerm] = useState("");

  // Reset panel & progress bar setelah halaman berpindah (juga untuk tombol back/forward).
  if (prevPath !== pathname) { setPrevPath(pathname); setNavigating(false); setOpenId(null); }

  useEffect(() => {
    if (!openId) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpenId(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openId]);

  const companyName: string = workspace?.company.name ?? "HaRDcore";
  const role = ROLE_LABEL[workspace?.role ?? "viewer"] ?? "Viewer";
  const initials = companyName.split(/\s+/).slice(0, 2).map((part: string) => part[0]).join("").toUpperCase();
  const activeGroup = groups.find((g) => g.items.some((i) => i.name === active))?.id;
  const openGroup = groups.find((g) => g.id === openId);
  const matches = useMemo(() => {
    const q = term.trim().toLowerCase();
    return q ? allItems.filter((i) => i.name.toLowerCase().includes(q)).slice(0, 6) : [];
  }, [term]);

  const go = (href: string) => { setTerm(""); setOpenId(null); if (href !== pathname) { setNavigating(true); router.push(href); } };
  async function logout() { await signOut(); router.replace("/login"); }

  return (
    <div className="app-shell">
      {navigating && <div className="route-progress" aria-hidden="true" />}

      <header className="topbar">
        <Link href="/" className="top-brand" aria-label="HaRDcore - beranda">
          <span className="brand-mark">H</span>
          <span className="top-brand-name">HaRDcore</span>
        </Link>
        <div className="top-search">
          <Search size={15} />
          <input value={term} onChange={(e) => setTerm(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && matches[0]) go(matches[0].href); if (e.key === "Escape") setTerm(""); }} placeholder="Cari menu…" aria-label="Cari menu" />
          {matches.length > 0 && (
            <ul className="search-results">
              {matches.map((m) => <li key={m.name}><button onClick={() => go(m.href)}><m.icon size={15} />{m.name}</button></li>)}
            </ul>
          )}
        </div>
        <div className="top-actions">
          <div className="top-user"><b>{companyName}</b><small>{role}</small></div>
          <div className="avatar">{initials}</div>
        </div>
      </header>

      <div className="app-body">
        <nav className="rail" aria-label="Navigasi utama">
          {groups.map((g) => (
            <button key={g.id} type="button" className={`rail-btn ${activeGroup === g.id ? "active" : ""} ${openId === g.id ? "open" : ""}`} data-tip={g.label} aria-label={g.label} aria-expanded={openId === g.id} onClick={() => (g.direct ? go(g.direct) : setOpenId(openId === g.id ? null : g.id))}>
              <g.icon size={22} strokeWidth={1.8} />
            </button>
          ))}
          <div className="rail-spacer" />
          <button type="button" className="rail-btn rail-logout" data-tip="Keluar" aria-label="Keluar" onClick={logout}><LogOut size={20} strokeWidth={1.8} /></button>
          <div className="rail-credit" data-tip="Dikembangkan oleh NB Projects"><NbLogo size={30} /></div>
        </nav>

        <main className="main-area">
          <div className="tabstrip"><span className="page-tab">{active}</span></div>
          <div key={pathname} className="page-body page-enter">{children}</div>
          <AppFooter />
        </main>
      </div>

      {openGroup && (
        <>
          <div className="flyout-scrim" onClick={() => setOpenId(null)} />
          <section className="flyout" role="dialog" aria-label={`Menu ${openGroup.label}`}>
            <div className="flyout-head">
              <h2>{openGroup.label}</h2>
              <button type="button" className="icon-button flyout-close" aria-label="Tutup menu" onClick={() => setOpenId(null)}><X size={16} /></button>
            </div>
            <div className="flyout-line" />
            <div className="tile-grid">
              {openGroup.items.map(({ name, icon: Icon, href, tone }, i) => (
                <Link key={name} href={href} prefetch className={`tile tone-${tone} ${active === name ? "current" : ""}`} style={{ animationDelay: `${i * 28}ms` }} onClick={() => { if (href !== pathname) setNavigating(true); setOpenId(null); }} aria-current={active === name ? "page" : undefined}>
                  <Icon size={36} strokeWidth={1.5} />
                  <span>{name}</span>
                </Link>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
