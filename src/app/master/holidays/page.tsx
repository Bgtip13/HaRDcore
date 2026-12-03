"use client";
import { askConfirm } from "@/lib/dialog";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { CalendarDays, Plus, Trash2, Edit3, X } from "lucide-react";
const monthNow = new Date().toISOString().slice(0, 7);
const blank = () => ({ dateKey: new Date().toISOString().slice(0, 10), name: "", source: "Manual", isWorkingDayOverride: undefined as boolean | undefined });
export default function HolidaysPage() {
  const [month, setMonth] = useState(monthNow);
  const rows = useQuery(api.holidays.list, { month });
  const save = useMutation(api.holidays.save);
  const remove = useMutation(api.holidays.remove);
  const [form, setForm] = useState(blank());
  const [editId, setEditId] = useState<any>();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event: React.FormEvent) { event.preventDefault(); setMessage(""); try { await save({ ...form, id: editId }); setOpen(false); setEditId(undefined); setForm(blank()); } catch (error) { setMessage(error instanceof Error ? error.message : "Gagal menyimpan"); } }
  function edit(row: any) { setForm({ dateKey: row.dateKey, name: row.name, source: row.source, isWorkingDayOverride: row.isWorkingDayOverride ?? false }); setEditId(row._id); setOpen(true); }
  return <main className="content"><div className="page-heading"><div><div className="eyebrow">MASTER DATA</div><h1>Kalender Hari Libur</h1><p className="subtitle">Kelola hari libur nasional, cuti bersama, dan pengecualian hari kerja. Data dapat diperbarui manual dari SKB pemerintah.</p></div><button className="primary-button" onClick={() => { setForm(blank()); setEditId(undefined); setOpen(true); }}><Plus size={15}/> Tambah hari libur</button></div>
    <section className="panel"><div className="list-toolbar"><label className="month-picker"><CalendarDays size={14}/><input type="month" value={month} onChange={e => setMonth(e.target.value)}/></label></div><div className="table-wrap"><table><thead><tr><th>TANGGAL</th><th>NAMA HARI LIBUR</th><th>SUMBER</th><th>STATUS HARI KERJA</th><th>AKSI</th></tr></thead><tbody>{rows?.map((row:any)=><tr key={row._id}><td>{row.dateKey}</td><td>{row.name}</td><td>{row.source}</td><td>{row.isWorkingDayOverride===true?"Tetap masuk":row.isWorkingDayOverride===false?"Libur":"Default libur"}</td><td><button className="table-action" onClick={()=>edit(row)}><Edit3 size={13}/></button> <button className="table-action danger" onClick={async()=>{if(await askConfirm("Hapus hari libur ini?"))try{await remove({id:row._id});}catch(error){setMessage(error instanceof Error?error.message:"Gagal menghapus");}}}><Trash2 size={13}/></button></td></tr>)}</tbody></table>{rows?.length===0&&<div className="empty-state">Belum ada hari libur untuk bulan ini. Tambahkan manual atau impor dari Excel.</div>}</div>{message&&<div className="import-note">{message}</div>}</section>
    {open&&<div className="modal-backdrop"><form className="modal-card" onSubmit={submit}><div className="modal-head"><b>{editId?"Ubah hari libur":"Tambah hari libur"}</b><button type="button" onClick={()=>setOpen(false)}><X size={16}/></button></div><div className="form-grid"><label>Tanggal<input type="date" value={form.dateKey} onChange={e=>setForm({...form,dateKey:e.target.value})} required/></label><label>Nama hari libur<input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} required/></label><label>Sumber<input value={form.source} onChange={e=>setForm({...form,source:e.target.value})} placeholder="SKB 3 Menteri / Manual"/></label><label>Status hari kerja<select value={form.isWorkingDayOverride===true?"working":form.isWorkingDayOverride===false?"holiday":"default"} onChange={e=>setForm({...form,isWorkingDayOverride:e.target.value==="default"?undefined:e.target.value==="working"})}><option value="default">Ikuti default libur</option><option value="holiday">Tetap libur</option><option value="working">Tetap masuk kerja</option></select></label></div><button className="primary-button">Simpan hari libur</button></form></div>}
  </main>;
}
