"use client";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { ImagePlus } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { notify } from "@/lib/dialog";
import { FormActions, FormRow, FormSection } from "@/components/ui/form-parts";

/* eslint-disable @typescript-eslint/no-explicit-any, @next/next/no-img-element */
const blank = () => ({ name: "", legalName: "", address: "", city: "", hrdName: "", hrdTitle: "", officeType: "Kantor pusat", workDaysPerMonth: "25", cutoffStart: "1", cutoffEnd: "30", payday: "1", alpha: "0", sickWithoutNote: "0", permission: "0" });
type Form = ReturnType<typeof blank>;
const fromCompany = (c: any): Form => ({ name: c.name, legalName: c.legalName ?? "", address: c.address ?? "", city: c.city ?? "", hrdName: c.hrdName ?? "", hrdTitle: c.hrdTitle ?? "", officeType: c.officeType ?? "Kantor pusat", workDaysPerMonth: String(c.workDaysPerMonth), cutoffStart: String(c.cutoffStart), cutoffEnd: String(c.cutoffEnd), payday: String(c.payday), alpha: String(c.deductionRules.alpha), sickWithoutNote: String(c.deductionRules.sickWithoutNote), permission: String(c.deductionRules.permission) });
const inRange = (v: string, lo: number, hi: number) => { const n = Number(v); return v !== "" && Number.isInteger(n) && n >= lo && n <= hi; };

export default function CompanySettings() {
  const current = useQuery(api.companies.current, {}) as any;
  const save = useMutation(api.companySettings.updateProfile);
  const createLogoUpload = useMutation(api.companySettings.generateLogoUploadUrl);
  const saveLogo = useMutation(api.companySettings.setCompanyLogo);

  const [form, setForm] = useState<Form>(blank());
  const [initial, setInitial] = useState<Form>(blank());
  const initialRef = useRef<Form>(blank());
  const [saving, setSaving] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [error, setError] = useState("");
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  // Muat data server; jangan menimpa isian yang sedang diedit (mis. saat logo selesai diunggah).
  useEffect(() => {
    if (!current?.company) return;
    const next = fromCompany(current.company);
    setForm((f) => (JSON.stringify(f) === JSON.stringify(initialRef.current) ? next : f));
    initialRef.current = next; setInitial(next);
  }, [current]);

  async function uploadLogo(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { notify("Pilih file gambar untuk logo."); return; }
    if (file.size > 5 * 1024 * 1024) { notify("Ukuran logo maksimal 5 MB."); return; }
    setLogoBusy(true);
    try {
      const url = await createLogoUpload({});
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": file.type }, body: file });
      if (!res.ok) throw new Error("Upload logo gagal");
      const { storageId } = await res.json();
      await saveLogo({ storageId });
      notify("Logo perusahaan diperbarui.", "success");
    } catch (e) { notify(e instanceof Error ? e.message : "Upload logo gagal"); }
    finally { setLogoBusy(false); }
  }

  async function submit() {
    if (!form.name.trim()) { setError("Nama perusahaan wajib diisi."); return; }
    if (!inRange(form.workDaysPerMonth, 1, 31)) { setError("Hari kerja per bulan harus 1–31."); return; }
    for (const [k, label] of [["cutoffStart", "Cut off mulai"], ["cutoffEnd", "Cut off akhir"], ["payday", "Tanggal penggajian"]] as const) if (!inRange(form[k], 1, 31)) { setError(`${label} harus tanggal 1–31.`); return; }
    for (const [k, label] of [["alpha", "Potongan alfa"], ["sickWithoutNote", "Potongan sakit tanpa surat"], ["permission", "Potongan izin"]] as const) if (form[k] === "" || Number(form[k]) < 0) { setError(`${label} tidak boleh kosong atau negatif.`); return; }
    setSaving(true); setError("");
    try {
      await save({ ...form, workDaysPerMonth: Number(form.workDaysPerMonth), cutoffStart: Number(form.cutoffStart), cutoffEnd: Number(form.cutoffEnd), payday: Number(form.payday), alpha: Number(form.alpha), sickWithoutNote: Number(form.sickWithoutNote), permission: Number(form.permission) } as any);
      initialRef.current = form; setInitial(form);
      notify("Profil perusahaan disimpan.", "success");
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal menyimpan"); }
    finally { setSaving(false); }
  }

  return (
    <main className="content flush">
      <div className="settings-title">Profil Perusahaan <small>Identitas perusahaan dan parameter periode payroll.</small></div>
      <form className="record-form standalone" onSubmit={(e) => { e.preventDefault(); void submit(); }} noValidate>
        <FormActions onSave={() => void submit()} saving={saving} error={error} dirty={dirty} saveLabel="Simpan profil" />
        <FormSection title="Logo">
          <div className="frow full">
            <span className="frow-label">Logo perusahaan</span>
            <span className="logo-box">
              {current?.logoUrl ? <img src={current.logoUrl} alt="Logo perusahaan" /> : <span className="logo-empty"><ImagePlus size={22} /></span>}
              <span className="frow-control">
                <input className="finput file" type="file" accept="image/*" onChange={(e) => { void uploadLogo(e.target.files?.[0]); e.target.value = ""; }} disabled={logoBusy} aria-label="Pilih logo" />
                <small>{logoBusy ? "Mengunggah…" : "PNG, JPG, atau WebP · maksimal 5 MB. Logo langsung tersimpan setelah diunggah."}</small>
              </span>
            </span>
          </div>
        </FormSection>
        <FormSection title="Identitas">
          <FormRow label="Nama perusahaan" required><input className="finput" value={form.name} onChange={(e) => set("name", e.target.value)} autoFocus /></FormRow>
          <FormRow label="Nama legal"><input className="finput" value={form.legalName} onChange={(e) => set("legalName", e.target.value)} /></FormRow>
          <FormRow label="Kota"><input className="finput" value={form.city} onChange={(e) => set("city", e.target.value)} /></FormRow>
          <FormRow label="Tipe kantor"><input className="finput" value={form.officeType} onChange={(e) => set("officeType", e.target.value)} /></FormRow>
          <FormRow label="Alamat" full><textarea className="finput area" rows={3} value={form.address} onChange={(e) => set("address", e.target.value)} /></FormRow>
          <FormRow label="Nama HRD"><input className="finput" value={form.hrdName} onChange={(e) => set("hrdName", e.target.value)} /></FormRow>
          <FormRow label="Jabatan HRD"><input className="finput" value={form.hrdTitle} onChange={(e) => set("hrdTitle", e.target.value)} /></FormRow>
        </FormSection>
        <FormSection title="Periode payroll">
          <FormRow label="Hari kerja / bulan"><input className="finput num" type="number" min="1" max="31" value={form.workDaysPerMonth} onChange={(e) => set("workDaysPerMonth", e.target.value)} /></FormRow>
          <FormRow label="Tanggal penggajian"><input className="finput num" type="number" min="1" max="31" value={form.payday} onChange={(e) => set("payday", e.target.value)} /></FormRow>
          <FormRow label="Cut off mulai" hint="Tanggal pertama periode"><input className="finput num" type="number" min="1" max="31" value={form.cutoffStart} onChange={(e) => set("cutoffStart", e.target.value)} /></FormRow>
          <FormRow label="Cut off akhir" hint="Tanggal terakhir periode"><input className="finput num" type="number" min="1" max="31" value={form.cutoffEnd} onChange={(e) => set("cutoffEnd", e.target.value)} /></FormRow>
        </FormSection>
        <FormSection title="Potongan absensi per kejadian (Rp)">
          <FormRow label="Alfa"><input className="finput num" type="number" min="0" value={form.alpha} onChange={(e) => set("alpha", e.target.value)} /></FormRow>
          <FormRow label="Sakit tanpa surat dokter"><input className="finput num" type="number" min="0" value={form.sickWithoutNote} onChange={(e) => set("sickWithoutNote", e.target.value)} /></FormRow>
          <FormRow label="Izin"><input className="finput num" type="number" min="0" value={form.permission} onChange={(e) => set("permission", e.target.value)} /></FormRow>
        </FormSection>
      </form>
    </main>
  );
}
