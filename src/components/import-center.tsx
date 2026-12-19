"use client";

import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, RefreshCw, UploadCloud } from "lucide-react";

type ImportKind = "Karyawan" | "Jabatan" | "Aturan Status" | "Absensi" | "Insentif" | "Lembur" | "Potongan" | "BPJS" | "Hari Libur";
type ParsedRow = Record<string, unknown>;
const SHEETS: ImportKind[] = ["Karyawan","Jabatan","Aturan Status","Absensi","Insentif","Lembur","Potongan","BPJS","Hari Libur"];
const REQUIRED: Record<ImportKind,string[]> = {
  "Karyawan":["NIP","Nama Karyawan","Tanggal Masuk","Status PPh21","Aktif"],
  "Jabatan":["Kode Jabatan","Nama Jabatan"],
  "Aturan Status":["Nama Status"],
  "Absensi":["NIP","Tanggal","Status Kehadiran"],
  "Insentif":["NIP","Tanggal","Keterangan Project/Target"],
  "Lembur":["NIP","Tanggal","Jam","Tarif per Jam"],
  "Potongan":["NIP","Tanggal","Kategori","Nominal"],
  "BPJS":["NIP","BPJS Kesehatan","BPJS TK"],
  "Hari Libur":["Tanggal","Nama Hari Libur"]
};
const TEMPLATE = "/templates/hardcore-template-impor.xlsx";

export function ImportCenter() {
  const [kind,setKind] = useState<ImportKind>("Karyawan");
  const [rows,setRows] = useState<ParsedRow[]>([]);
  const [fileName,setFileName] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [sheetName,setSheetName] = useState("");
  const [saving,setSaving] = useState(false);
  const [importResult,setImportResult] = useState<{total:number;imported:number;skipped:number;failed:number;results:{row:number;status:string;message:string}[]} | null>(null);
  const importRows = useMutation(api.imports.importRows);
  const headers = useMemo(()=>rows.length ? Object.keys(rows[0]) : [],[rows]);
  const missing = REQUIRED[kind].filter(h=>!headers.includes(h));
  const rowIssues = rows.map((row,index)=>{
    const issues:string[]=[];
    for(const key of REQUIRED[kind]) if(row[key]===undefined || String(row[key]).trim()==="") issues.push(`${key} wajib diisi`);
    if(kind==="Karyawan" && row["NIP"] && !/^[A-Za-z0-9._/-]{2,40}$/.test(String(row["NIP"]).trim())) issues.push("Format NIP tidak valid");
    if(kind==="Karyawan" && row["Status PPh21"] && !/^(TK|K)\/[0-3]$/.test(String(row["Status PPh21"]).trim())) issues.push("Status PPh21 harus TK/0–TK/3 atau K/0–K/3");
    if(kind==="Hari Libur" && row["Tanggal"] && !/^\d{4}-\d{2}-\d{2}$/.test(String(row["Tanggal"]).trim())) issues.push("Tanggal harus YYYY-MM-DD");
    if(["Gaji Pokok","Gaji Harian","Tunjangan Jabatan","Tunjangan Masa Kerja","Tunjangan Fungsional","Tunjangan Konsumsi","Tunjangan Transportasi","Tunjangan Komunikasi","Nilai","Komisi","Nominal","BPJS Kesehatan","BPJS TK","Tarif per Jam"].some(k=>k in row)) {
      for(const [key,value] of Object.entries(row)) if(/Gaji|Tunjangan|Nilai|Komisi|Nominal|BPJS|Tarif per Jam/.test(key) && value!=="" && value!==undefined && (!Number.isFinite(Number(value)) || Number(value)<0)) issues.push(`${key} harus berupa angka ≥ 0`);
    }
    return {index:index+2,issues};
  });
  const invalidCount = rowIssues.filter(x=>x.issues.length).length;

  async function onFile(file?:File) {
    setError(""); setRows([]); setFileName(""); setSheetName("");
    if(!file) return;
    if(!/\.(xlsx|xls)$/i.test(file.name)) { setError("Pilih file Excel .xlsx atau .xls."); return; }
    setBusy(true);
    try {
      const data = await file.arrayBuffer();
      const book = XLSX.read(data,{type:"array",cellDates:true});
      const chosen = book.SheetNames.find(s=>s===kind) ?? book.SheetNames[0];
      if(!chosen) throw new Error("Workbook tidak memiliki worksheet.");
      const json = XLSX.utils.sheet_to_json<ParsedRow>(book.Sheets[chosen],{defval:"",raw:false});
      if(!json.length) throw new Error("Tidak ada baris data. Pastikan baris pertama berisi header.");
      setRows(json); setFileName(file.name); setSheetName(chosen);
    } catch(e) { setError(e instanceof Error?e.message:"File tidak dapat dibaca."); }
    finally { setBusy(false); }
  }
  function reset(){setRows([]);setFileName("");setError("");setSheetName("");setImportResult(null);}
  async function submitImport(){
    if(missing.length || invalidCount || !rows.length) return;
    setSaving(true); setError(""); setImportResult(null);
    try {
      const all:{row:number;status:string;message:string}[]=[];
      for(let start=0;start<rows.length;start+=200){
        const response=await importRows({kind,rows:rows.slice(start,start+200)});
        all.push(...response.results.map((r: { row: number; status: string; message: string }) => ({ ...r, row: r.row + start })));
      }
      setImportResult({total:all.length,imported:all.filter(x=>x.status==="imported").length,skipped:all.filter(x=>x.status==="skipped").length,failed:all.filter(x=>x.status==="failed").length,results:all});
    } catch(e) { setError(e instanceof Error?e.message:"Impor gagal diproses."); }
    finally { setSaving(false); }
  }
  return <div className="import-page">
    <div className="import-heading">
      <div><div className="eyebrow">DATA MIGRATION</div><h1>Impor Data Excel</h1><p className="subtitle">Migrasikan master data dan transaksi ke HaRDcore dengan template standar.</p></div>
      <a className="import-template" href={TEMPLATE} download><Download size={15}/> Unduh template Excel</a>
    </div>
    <section className="import-panel">
      <div className="import-section-title">1. Pilih jenis data</div>
      <div className="import-kind-grid">{SHEETS.map(s=><button key={s} className={`import-kind ${kind===s?"selected":""}`} onClick={()=>{setKind(s);reset();}}>{s}</button>)}</div>
      <div className="import-note"><AlertCircle size={16}/><span>Urutan migrasi yang disarankan: Jabatan → Aturan Status → Karyawan → BPJS → transaksi. Data transaksi membutuhkan NIP yang sudah terdaftar.</span></div>
    </section>
    <section className="import-panel">
      <div className="import-section-title">2. Unggah file Excel</div>
      <label className="drop-zone">
        <input type="file" accept=".xlsx,.xls" hidden onChange={e=>onFile(e.target.files?.[0])}/>
        <UploadCloud size={27}/><b>{busy?"Membaca file...":"Pilih file Excel"}</b><span>Format .xlsx atau .xls · Header harus sesuai template</span>
        <em>{fileName || "Klik untuk memilih file"}</em>
      </label>
      {error&&<div className="import-error"><AlertCircle size={15}/>{error}</div>}
      {rows.length>0&&<div className="import-file-info"><FileSpreadsheet size={17}/><span><b>{fileName}</b><small>Worksheet: {sheetName} · {rows.length} baris ditemukan</small></span><button onClick={reset} aria-label="Reset"><RefreshCw size={15}/></button></div>}
    </section>
    {rows.length>0&&<section className="import-panel">
      <div className="import-preview-head"><div><div className="import-section-title">3. Preview & validasi</div><p className="subtitle">Periksa struktur dan isi data sebelum proses impor.</p></div><div className="import-counts"><span className="valid-count"><CheckCircle2 size={14}/>{rows.length-invalidCount} valid secara format</span><span className="invalid-count"><AlertCircle size={14}/>{invalidCount} perlu diperbaiki</span></div></div>
      {missing.length>0&&<div className="import-error">Header wajib tidak ditemukan: {missing.join(", ")}. Gunakan template HaRDcore.</div>}
      <div className="import-table-wrap"><table className="import-table"><thead><tr><th>BARIS</th>{headers.slice(0,8).map(h=><th key={h}>{h}</th>)}<th>VALIDASI</th></tr></thead><tbody>{rows.slice(0,50).map((row,i)=>{const issue=rowIssues[i];return <tr key={i}><td>{i+2}</td>{headers.slice(0,8).map(h=><td key={h}>{String(row[h]??"")}</td>)}<td>{issue.issues.length?<span className="import-bad">{issue.issues.join("; ")}</span>:<span className="import-good">Format OK</span>}</td></tr>})}</tbody></table></div>
      {rows.length>50&&<p className="subtitle">Menampilkan 50 dari {rows.length} baris. Validasi format dilakukan untuk seluruh baris.</p>}
      <div className="import-footer"><span>Data duplikat tidak ditimpa. Baris yang gagal dilaporkan tanpa menghentikan baris lainnya.</span><button onClick={submitImport} disabled={saving || !!missing.length || !!invalidCount} className="import-submit">{saving?"Mengimpor...":`Impor ${rows.length} baris`}</button></div>
      {importResult&&<div className="import-result"><b>Hasil impor: {importResult.imported} berhasil · {importResult.skipped} dilewati · {importResult.failed} gagal</b><div className="import-result-list">{importResult.results.filter(x=>x.status!=="imported").map(x=><div key={x.row}>Baris {x.row}: {x.status} — {x.message}</div>)}</div></div>}
    </section>}
  </div>;
}
