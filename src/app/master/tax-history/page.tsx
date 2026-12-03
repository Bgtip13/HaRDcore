"use client";
import { askConfirm } from "@/lib/dialog";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { Plus, Trash2 } from "lucide-react";

const money = (value: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
const currentYear = new Date().getFullYear();
export default function PriorTaxHistoryPage() {
  const employees = useQuery(api.masters.listEmployees, {});
  const records = useQuery(api.taxHistory.list, {});
  const add = useMutation(api.taxHistory.add);
  const remove = useMutation(api.taxHistory.remove);
  const [form, setForm] = useState({ employeeId: "", taxYear: String(currentYear), employerName: "", annualGross: "", annualDeductible: "", incomeTaxWithheld: "", note: "" });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      if (!form.employeeId) throw new Error("Pilih karyawan terlebih dahulu");
      await add({ employeeId: form.employeeId as any, taxYear: Number(form.taxYear), employerName: form.employerName, annualGross: Number(form.annualGross), annualDeductible: Number(form.annualDeductible), incomeTaxWithheld: Number(form.incomeTaxWithheld), note: form.note || undefined });
      setForm({ ...form, employerName: "", annualGross: "", annualDeductible: "", incomeTaxWithheld: "", note: "" });
      setMessage("Riwayat pajak perusahaan sebelumnya tersimpan.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Gagal menyimpan riwayat"); }
    finally { setBusy(false); }
  }
  return <main className="content">
    <div className="page-heading"><div><div className="eyebrow">MASTER DATA · PPH 21</div><h1>Riwayat Pajak Sebelumnya</h1><p className="subtitle">Masukkan data dari bukti potong 1721-A1 perusahaan sebelumnya untuk rekonsiliasi karyawan yang pindah kerja dalam tahun pajak yang sama.</p></div></div>
    <section className="panel"><div className="panel-heading"><div><div className="panel-title">Tambah riwayat 1721-A1</div><div className="panel-caption">Salin penghasilan bruto, pengurang yang tercantum pada 1721-A1, dan PPh 21 yang sudah dipotong.</div></div></div>
      <form className="tax-form" onSubmit={submit}><div className="tax-grid">
        <label>Karyawan<select value={form.employeeId} onChange={e=>setForm({...form,employeeId:e.target.value})} required><option value="">Pilih karyawan</option>{employees?.map((employee:any)=><option key={employee._id} value={employee._id}>{employee.nip} · {employee.fullName}</option>)}</select></label>
        <label>Tahun pajak<input type="number" min="2000" max="2100" value={form.taxYear} onChange={e=>setForm({...form,taxYear:e.target.value})} required/></label>
        <label>Nama perusahaan sebelumnya<input value={form.employerName} onChange={e=>setForm({...form,employerName:e.target.value})} required/></label>
        <label>Penghasilan bruto setahun (Rp)<input type="number" min="0" step="1" value={form.annualGross} onChange={e=>setForm({...form,annualGross:e.target.value})} required/></label>
        <label>Total pengurang pada 1721-A1 (Rp)<input type="number" min="0" step="1" value={form.annualDeductible} onChange={e=>setForm({...form,annualDeductible:e.target.value})} required/></label>
        <label>PPh 21 telah dipotong (Rp)<input type="number" min="0" step="1" value={form.incomeTaxWithheld} onChange={e=>setForm({...form,incomeTaxWithheld:e.target.value})} required/></label>
        <label>Catatan / nomor bukti potong<input value={form.note} onChange={e=>setForm({...form,note:e.target.value})}/></label>
      </div><div className="import-note">Gunakan angka dari bukti potong resmi. Jangan memasukkan PTKP sebagai pengurang di sini; sistem menerapkan PTKP pada rekonsiliasi gabungan. Data yang telah digunakan payroll terkunci tidak dapat diubah atau dihapus.</div><button className="primary-button" disabled={busy}><Plus size={15}/> {busy?"Menyimpan...":"Simpan riwayat pajak"}</button>{message&&<div className="import-note">{message}</div>}</form>
    </section>
    <section className="panel" style={{marginTop:16}}><div className="panel-heading"><div><div className="panel-title">Riwayat tersimpan</div><div className="panel-caption">Akan digabungkan saat rekonsiliasi akhir tahun atau masa pajak terakhir pegawai tetap.</div></div></div><div className="table-wrap"><table><thead><tr><th>KARYAWAN</th><th>TAHUN</th><th>PERUSAHAAN</th><th>BRUTO</th><th>PENGURANG</th><th>PPH 21 DIPOTONG</th><th>CATATAN</th><th>AKSI</th></tr></thead><tbody>{records?.map((record:any)=><tr key={record._id}><td>{record.employee?.nip} · {record.employee?.fullName}</td><td>{record.taxYear}</td><td>{record.employerName}</td><td>{money(record.annualGross)}</td><td>{money(record.annualDeductible)}</td><td>{money(record.incomeTaxWithheld)}</td><td>{record.note??"—"}</td><td><button className="table-action danger" onClick={async()=>{if(await askConfirm("Hapus riwayat pajak ini?"))try{await remove({id:record._id});}catch(error){setMessage(error instanceof Error?error.message:"Gagal menghapus");}}}><Trash2 size={14}/></button></td></tr>)}</tbody></table>{records?.length===0&&<div className="empty-state">Belum ada riwayat pajak sebelumnya.</div>}</div></section>
  </main>;
}
