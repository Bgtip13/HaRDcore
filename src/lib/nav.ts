import { Activity, ArrowDownRight, Building2, CalendarRange, Tags, BriefcaseBusiness, CalendarDays, CircleDollarSign, ClipboardList, Clock3, FileText, FileUp, Info, LayoutDashboard, Settings, Settings2, TrendingUp, UserCog, Users, Wallet } from "lucide-react";

/**
 * Sumber tunggal struktur menu. Dipakai oleh rail/flyout, pencarian menu,
 * judul tab, dan AuthGate. Sebelumnya daftar nama halaman ditulis dua kali
 * (shell dan providers) sehingga mudah tidak sinkron.
 */
export type Tone = "green" | "blue" | "orange" | "purple";
export type Icon = typeof Users;
export type NavItem = { name: string; icon: Icon; href: string; tone: Tone };
export type NavGroup = { id: string; label: string; icon: Icon; items: NavItem[]; direct?: string };

export const NAV_GROUPS: NavGroup[] = [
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

export const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

/** Judul tab untuk sebuah path, termasuk rute dinamis. */
export function resolveLabel(pathname: string): string {
  const exact = ALL_NAV_ITEMS.find((i) => i.href === pathname);
  if (exact) return exact.name;
  if (pathname.startsWith("/payslips/")) return "Detail Slip Gaji";
  if (pathname.startsWith("/payroll/")) return "Detail Payroll";
  return "Workspace";
}

/** Grup menu yang memuat path tersebut (untuk menyorot ikon rail). */
export function groupOf(pathname: string): string | undefined {
  const label = pathname.startsWith("/payslips/") ? "Slip Gaji" : pathname.startsWith("/payroll/") ? "Rekap Payroll" : resolveLabel(pathname);
  return NAV_GROUPS.find((g) => g.items.some((i) => i.name === label))?.id;
}
