"use client";
import { useEffect, useState, type FormEvent } from "react";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Building2 } from "lucide-react";
export default function SetupCompany(){
 const createCompany=useMutation(api.companies.createFirstCompany);
 const [name,setName]=useState("");useEffect(()=>{setName(sessionStorage.getItem("hardcore-company-name")??"");},[]);const [city,setCity]=useState("Boyolali");const [busy,setBusy]=useState(false);const [error,setError]=useState("");
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError("");try{await createCompany({name,city});sessionStorage.removeItem("hardcore-company-name");window.location.href="/";}catch(err){setError(err instanceof Error?err.message:"Tidak dapat membuat perusahaan");}finally{setBusy(false);}}
 return <main className="login-page"><section className="login-card"><div className="brand" style={{padding:0,marginBottom:30}}><div className="brand-mark">H</div><div><div className="brand-name" style={{color:"var(--navy)"}}>HaRDcore</div><div className="brand-sub" style={{color:"var(--muted)"}}>WORKSPACE SETUP</div></div></div><div className="eyebrow">LANGKAH TERAKHIR</div><h1>Siapkan perusahaan</h1><p className="subtitle" style={{marginBottom:24}}>Buat workspace pertama. Profil perusahaan dapat dilengkapi dan diubah nanti.</p><form onSubmit={submit}><label className="field-label">Nama perusahaan</label><div className="login-field" style={{marginBottom:15}}><Building2 size={15}/><input value={name} onChange={e=>setName(e.target.value)} placeholder="PT Nama Perusahaan" required minLength={2}/></div><label className="field-label">Kota</label><input className="login-input" value={city} onChange={e=>setCity(e.target.value)} placeholder="Kota"/><div style={{height:18}}/>{error&&<div className="auth-error">{error}</div>}<button className="primary-button" style={{width:"100%"}} disabled={busy}>{busy?"Membuat workspace...":"Buat workspace"}</button></form></section></main>
}
