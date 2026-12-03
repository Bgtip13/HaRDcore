"use client";
import Link from "next/link";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { api } from "../../convex/_generated/api";
import { Activity, ArrowDownRight, BriefcaseBusiness, CalendarDays, CircleDollarSign, Clock3, FileText, FileUp, Info, LayoutDashboard, LogOut, Menu, Search, Settings2, TrendingUp, UserCog, Users, Wallet, X } from "lucide-react";
import { AppFooter, NbCredit } from "@/components/brand";

type NavItem = { name: string; icon: typeof Users; href: string };
const groups: { label: string; items: NavItem[] }[] = [
  { label: "Ringkasan", items: [
    { name: "Dashboard", icon: LayoutDashboard, href: "/" },
    { name: "Rekap Payroll", icon: Wallet, href: "/payroll" },
    { name: "Slip Gaji", icon: FileText, href: "/payslips" },
    { name: "Impor Data", icon: FileUp, href: "/import" },
  ] },
  { label: "Data Master", items: [
    { name: "Data Karyawan", icon: Users, href: "/master/employees" },
    { name: "Data Jabatan", icon: BriefcaseBusiness, href: "/master/positions" },
    { name: "Aturan Status", icon: Settings2, href: "/master/statuses" },
    { name: "Riwayat Pajak Sebelumnya", icon: FileText, href: "/master/tax-history" },
    { name: "Kalender Hari Libur", icon: CalendarDays, href: "/master/holidays" },
  ] },
  { label: "Transaksi", items: [
    { name: "Input Absensi", icon: CalendarDays, href: "/transactions/attendance" },
    { name: "Insentif & Bonus", icon: TrendingUp, href: "/transactions/incentives" },
    { name: "Input Lembur", icon: Clock3, href: "/transactions/overtime" },
    { name: "Input Potongan", icon: ArrowDownRight, href: "/transactions/deductions" },
    { name: "Input BPJS", icon: Activity, href: "/transactions/bpjs" },
  ] },
  { label: "Sistem", items: [
    { name: "Profil Perusahaan", icon: BriefcaseBusiness, href: "/settings/company" },
    { name: "Aturan PPh 21", icon: CircleDollarSign, href: "/settings/tax" },
    { name: "Pengguna", icon: UserCog, href: "/settings/users" },
    { name: "Tentang Aplikasi", icon: Info, href: "/settings/about" },
  ] },
];
const allItems = groups.flatMap((g) => g.items);
const ROLE_LABEL: Record<string, string> = { owner: "Owner", hrd: "HRD", finance: "Finance", viewer: "Viewer" };

export function DashboardShell({ children, active = "Dashboard" }: { children: React.ReactNode; active?: string }) {
  const router = useRouter();
  const { signOut } = useAuthActions();
  const workspace = useQuery(api.companies.current, {});
  const [menuOpen, setMenuOpen] = useState(false);
  const [term, setTerm] = useState("");
  const companyName: string = workspace?.company.name ?? "HaRDcore";
  const role = ROLE_LABEL[workspace?.role ?? "viewer"] ?? "Viewer";
  const initials = companyName.split(/\s+/).slice(0, 2).map((part: string) => part[0]).join("").toUpperCase();
  const matches = useMemo(() => {
    const q = term.trim().toLowerCase();
    return q ? allItems.filter((i) => i.name.toLowerCase().includes(q)).slice(0, 6) : [];
  }, [term]);
  const go = (href: string) => { setTerm(""); setMenuOpen(false); router.push(href); };
  async function logout() { await signOut(); router.replace("/login"); }

  return (
    <div className="app-shell">
      <div className={`sidebar-scrim ${menuOpen ? "show" : ""}`} onClick={() => setMenuOpen(false)} />
      <aside className={`sidebar ${menuOpen ? "open" : ""}`}>
        <div className="brand">
          <div className="brand-mark">H</div>
          <div className="brand-name">HaRDcore</div>
          <button className="icon-button sidebar-close" aria-label="Tutup menu" onClick={() => setMenuOpen(false)}><X size={16} /></button>
        </div>
        <nav className="nav-scroll" aria-label="Navigasi utama">
          {groups.map((g) => (
            <div key={g.label} className="nav-group">
              <div className="nav-group-label">{g.label}</div>
              {g.items.map(({ name, icon: Icon, href }) => (
                <Link key={name} className={`nav-link ${active === name ? "active" : ""}`} href={href} onClick={() => setMenuOpen(false)} aria-current={active === name ? "page" : undefined}>
                  <Icon size={17} />{name}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="profile-chip">
            <div className="avatar">{initials}</div>
            <div className="profile-text"><div className="profile-name">{companyName}</div><div className="profile-role">{role}</div></div>
          </div>
          <button className="logout-button" onClick={logout}><LogOut size={15} /> Keluar</button>
          <NbCredit variant="sidebar" />
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <button className="icon-button menu-toggle" aria-label="Buka menu" onClick={() => setMenuOpen(true)}><Menu size={18} /></button>
          <div className="crumb">Beranda <span>/</span><b>{active}</b></div>
          <div className="top-search">
            <Search size={15} />
            <input value={term} onChange={(e) => setTerm(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && matches[0]) go(matches[0].href); if (e.key === "Escape") setTerm(""); }} placeholder="Cari menu…" aria-label="Cari menu" />
            {matches.length > 0 && (
              <ul className="search-results">
                {matches.map((m) => <li key={m.name}><button onClick={() => go(m.href)}><m.icon size={15} />{m.name}</button></li>)}
              </ul>
            )}
          </div>
          <div className="top-actions"><span className="top-company">{companyName}</span><div className="avatar">{initials}</div></div>
        </header>
        <div className="page-body">{children}</div>
        <AppFooter />
      </main>
    </div>
  );
}
