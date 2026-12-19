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
    return <DashboardShell>{children}</DashboardShell>;
  }
  return <main className="login-page"><div className="login-card"><div className="brand login-brand"><div className="brand-mark">H</div><div className="brand-name">HaRDcore</div></div><p className="subtitle"><span className="spinner"/>Memeriksa sesi akun...</p></div></main>;
}
export function Providers({children}:{children:ReactNode}) {
  const [client] = useState(() => new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL || "https://example.convex.cloud"));
  return <ConvexAuthProvider client={client}><AuthGate>{children}</AuthGate></ConvexAuthProvider>;
}
