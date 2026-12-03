"use client";
import { FormEvent, useState } from "react";
import { LockKeyhole, Mail, Building2, ArrowRight, Eye, EyeOff } from "lucide-react";
import { useAuthActions } from "@convex-dev/auth/react";

export function LoginPanel(){
  const { signIn } = useAuthActions();
  const [mode,setMode]=useState<"signIn"|"signUp">("signIn");
  const [email,setEmail]=useState("");const [password,setPassword]=useState("");const [company,setCompany]=useState("");
  const [show,setShow]=useState(false);const [busy,setBusy]=useState(false);const [error,setError]=useState("");
  async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError("");try{const inviteToken=new URLSearchParams(window.location.search).get("invite");if(mode==="signUp")sessionStorage.setItem("hardcore-company-name",company);await signIn("password",{email,password,flow:mode});if(inviteToken)window.location.href=`/accept-invite?token=${encodeURIComponent(inviteToken)}`;else if(mode==="signUp")window.location.href="/setup-company";else window.location.href="/";}catch(err){setError(err instanceof Error?err.message:"Tidak dapat memproses autentikasi. Periksa konfigurasi Convex.");}finally{setBusy(false);}}
  return <section className="login-card"><div className="brand login-brand"><div className="brand-mark">H</div><div className="brand-name">HaRDcore</div></div><div className="eyebrow">{mode==="signIn"?"Akses workspace":"Pengaturan awal"}</div><h1>{mode==="signIn"?"Masuk ke HaRDcore":"Buat akun owner"}</h1><p className="subtitle" style={{marginBottom:25}}>{mode==="signIn"?"Kelola karyawan, kehadiran, dan payroll perusahaan.":"Daftarkan akun pemilik untuk memulai workspace perusahaan."}</p>
    {!process.env.NEXT_PUBLIC_CONVEX_URL&&<div className="auth-error">Konfigurasi NEXT_PUBLIC_CONVEX_URL belum diisi. Hubungkan deployment Convex sebelum autentikasi digunakan.</div>}<form onSubmit={submit}>{mode==="signUp"&&<div style={{marginBottom:16}}><label className="field-label">Nama perusahaan</label><div className="login-field"><Building2 size={15}/><input value={company} onChange={e=>setCompany(e.target.value)} placeholder="PT Nama Perusahaan" required/></div></div>}
      <div style={{marginBottom:16}}><label className="field-label">Email</label><div className="login-field"><Mail size={15}/><input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="nama@perusahaan.com" required autoComplete="email"/></div></div>
      <div style={{marginBottom:18}}><label className="field-label">Password</label><div className="login-field"><LockKeyhole size={15}/><input type={show?"text":"password"} value={password} onChange={e=>setPassword(e.target.value)} placeholder="Minimal 8 karakter" required minLength={8} autoComplete={mode==="signIn"?"current-password":"new-password"}/><button type="button" className="show-password" onClick={()=>setShow(!show)} aria-label="Tampilkan password">{show?<EyeOff size={15}/>:<Eye size={15}/>}</button></div></div>
      {error&&<div className="auth-error" role="alert">{error}</div>}
      <button className="primary-button" style={{width:"100%"}} disabled={busy}>{busy?"Memproses...":mode==="signIn"?"Masuk":"Buat akun owner"}<ArrowRight size={15}/></button>
    </form><button className="auth-switch" onClick={()=>{setMode(mode==="signIn"?"signUp":"signIn");setError("");}}>{mode==="signIn"?"Pertama kali menggunakan HaRDcore? Buat akun owner":"Sudah memiliki akun? Masuk"}</button>
    
  </section>;
}
