"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { ArrowLeft, Printer } from "lucide-react";
import { NbCredit } from "@/components/brand";
const money = (value: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
export default function PayslipDetailPage() {
  const params = useParams();
  const id = String(params.id);
  const data = useQuery(api.payslips.getOne, { id: id as any });
  if (data === undefined) return <main className="content flush"><div className="empty-state">Memuat slip gaji...</div></main>;
  if (!data) return <main className="content flush"><section className="panel state-card"><h1>Slip gaji tidak ditemukan</h1><p className="subtitle">Slip mungkin sudah dihapus atau Anda tidak memiliki akses.</p><Link href="/payslips" className="primary-button" style={{ textDecoration: "none" }}>Kembali ke daftar slip</Link></section></main>;
  const { item, period, company } = data;
  const rows = [
    ["Gaji pokok / upah", item.earnings.baseSalary], ["Tunjangan", item.earnings.allowances], ["Insentif dan bonus", item.earnings.incentives], ["Lembur", item.earnings.overtime],
    ["Potongan absensi", -item.deductions.attendance], ["BPJS Kesehatan", -item.deductions.bpjsHealth], ["BPJS Ketenagakerjaan", -item.deductions.bpjsEmployment], ["Potongan lain", -item.deductions.other], [item.deductions.incomeTax < 0 ? "Pengembalian PPh 21" : "PPh 21", -item.deductions.incomeTax],
  ];
  return <main className="content flush">
    <div className="list-bar no-print"><div className="list-bar-left"><Link href="/payslips" className="tool-btn wide" style={{ textDecoration: "none" }}><ArrowLeft size={16} /><span>Daftar slip</span></Link></div><div className="list-bar-right"><span className="filter-hint">Periode {period?.periodKey ?? "—"} · {item.employeeSnapshot.nip}</span><button type="button" className="save-btn" onClick={() => window.print()}><Printer size={16} /> Cetak / Simpan PDF</button></div></div>
    <article className="panel payslip-document"><div className="payslip-header"><div className="payslip-company">{data.logoUrl&&<img src={data.logoUrl} alt="Logo perusahaan"/>}<div><div className="brand-name">{company?.name ?? "Perusahaan"}</div><div className="panel-caption">{company?.legalName ?? ""}</div><div className="panel-caption">{company?.address ?? ""}</div></div></div><div className="payslip-period"><b>SLIP GAJI</b><span>{period?.periodKey ?? "—"}</span></div></div><div className="divider-line"/><div className="payslip-employee"><div><small>NAMA KARYAWAN</small><b>{item.employeeSnapshot.fullName}</b></div><div><small>NIP</small><b>{item.employeeSnapshot.nip}</b></div><div><small>JABATAN</small><b>{item.employeeSnapshot.position}</b></div><div><small>STATUS</small><b>{item.employeeSnapshot.status}</b></div></div><div className="table-wrap"><table><thead><tr><th>KETERANGAN</th><th style={{textAlign:"right"}}>NOMINAL</th></tr></thead><tbody>{rows.map(([label, amount]:any)=><tr key={label}><td>{label}</td><td style={{textAlign:"right"}}>{money(amount)}</td></tr>)}</tbody><tfoot><tr><th>TAKE HOME PAY</th><th style={{textAlign:"right"}}>{money(item.netPay)}</th></tr></tfoot></table></div><div className="payslip-footer"><div><small>DITERBITKAN OLEH</small><b>{company?.hrdName ?? "HRD"}</b><span>{company?.hrdTitle ?? ""}</span></div><div><small>REKENING PENERIMA</small><b>{item.employeeSnapshot.bankName ?? "—"}</b><span>{item.employeeSnapshot.bankAccount ?? "—"}</span></div></div><div className="payslip-note"><span>Dokumen ini dibuat oleh HaRDcore. Simpan sebagai bukti penerimaan gaji.</span><NbCredit variant="inline"/></div></article>
  </main>;
}
