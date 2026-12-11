"use client";
import { useState, useEffect, type ReactNode } from "react";
import { ConvexReactClient, useConvexAuth } from "convex/react";
import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { usePathname, useRouter } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";

function AuthGate({children}:{children:ReactNode}) {
  const {isLoading,isAuthenticated}=useConvexAuth();const pathname=usePathname();const router=useRouter();
  const publicRoute=pathname==="/login"||pathname==="/accept-invite"||pathname==="/setup-company";
  useEffect(()=>{if(!isLoading&&!isAuthenticated&&!publicRoute)router.replace("/login");},[isLoading,isAuthenticated,publicRoute,router]);
  if(publicRoute)return <>{children}</>;
  if(isAuthenticated){
    const labels:Record<string,string>={"/":"Dashboard","/import":"Impor Data","/settings/about":"Tentang Aplikasi","/payroll":"Rekap Payroll","/payslips":"Slip Gaji","/settings/users":"Pengguna","/settings/company":"Profil Perusahaan","/settings/tax":"Aturan PPh 21","/master/statuses":"Aturan Status","/master/positions":"Data Jabatan","/master/employees":"Data Karyawan","/master/tax-history":"Riwayat Pajak Sebelumnya","/master/holidays":"Kalender Hari Libur","/master/departments":"Data Bagian","/leave":"Cuti & Absensi Bulanan","/master/attendance-codes":"Kode Absensi","/schedule":"Jadwal Sif","/transactions/attendance":"Input Absensi","/transactions/incentives":"Insentif & Bonus","/transactions/overtime":"Input Lembur","/transactions/deductions":"Input Potongan","/transactions/bpjs":"Input BPJS"};
    const activeLabel = pathname.startsWith("/payslips/") ? "Slip Gaji" : labels[pathname]??"Workspace";
    return <DashboardShell active={activeLabel}>{children}</DashboardShell>;
  }
  return <main className="login-page"><div className="login-card"><div className="brand login-brand"><div className="brand-mark">H</div><div className="brand-name">HaRDcore</div></div><p className="subtitle"><span className="spinner"/>Memeriksa sesi akun...</p></div></main>;
}
export function Providers({children}:{children:ReactNode}) {
  const [client] = useState(() => new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL || "https://example.convex.cloud"));
  return <ConvexAuthProvider client={client}><AuthGate>{children}</AuthGate></ConvexAuthProvider>;
}
