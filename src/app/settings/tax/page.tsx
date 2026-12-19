"use client";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { ExternalLink, Info, Plus, Trash2 } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { askConfirm, notify } from "@/lib/dialog";
import { FormActions, FormRow, FormSection } from "@/components/ui/form-parts";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Bracket = { limit: number; ratePercent: number };
const DEFAULT_BRACKETS: Bracket[] = [{ limit: 60000000, ratePercent: 5 }, { limit: 250000000, ratePercent: 15 }, { limit: 500000000, ratePercent: 25 }, { limit: 5000000000, ratePercent: 30 }, { limit: 1000000000000, ratePercent: 35 }];
const blank = () => ({ mode: "automatic" as "automatic" | "manual", jobExpensePercent: "5", jobExpenseCapMonthly: "500000", ptkpSelfYearly: "54000000", ptkpMarriedAdditionalYearly: "4500000", ptkpDependentYearly: "4500000", maxDependents: "3", brackets: DEFAULT_BRACKETS, terBandsJson: '{"A":[],"B":[],"C":[]}' });
type Form = ReturnType<typeof blank>;
const fromConfig = (c: any): Form => ({ mode: c.mode, jobExpensePercent: String(c.jobExpensePercent), jobExpenseCapMonthly: String(c.jobExpenseCapMonthly), ptkpSelfYearly: String(c.ptkpSelfYearly), ptkpMarriedAdditionalYearly: String(c.ptkpMarriedAdditionalYearly), ptkpDependentYearly: String(c.ptkpDependentYearly), maxDependents: String(c.maxDependents), brackets: (c.brackets ?? DEFAULT_BRACKETS).map((b: Bracket) => ({ limit: b.limit, ratePercent: b.ratePercent })), terBandsJson: JSON.stringify(c.terBands ?? { A: [], B: [], C: [] }, null, 2) });

export default function TaxSettings() {
  const current = useQuery(api.masters.getTaxConfiguration, {}) as any;
  const save = useMutation(api.masters.saveTaxConfiguration);
  const [form, setForm] = useState<Form>(blank());
  const [initial, setInitial] = useState<Form>(blank());
  const initialRef = useRef<Form>(blank());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  // PERBAIKAN: formulir sebelumnya selalu menampilkan nilai bawaan, bukan konfigurasi aktif.
  // Menyimpan tanpa mengubah apa pun akan menimpa aturan aktif dengan angka bawaan.
  useEffect(() => {
    if (!current) return;
    const next = fromConfig(current);
    setForm((f) => (JSON.stringify(f) === JSON.stringify(initialRef.current) ? next : f));
    initialRef.current = next; setInitial(next);
  }, [current]);

  const setBracket = (i: number, patch: Partial<Bracket>) => set("brackets", form.brackets.map((b, j) => (j === i ? { ...b, ...patch } : b)));

  async function submit() {
    const nums = { jobExpensePercent: Number(form.jobExpensePercent), jobExpenseCapMonthly: Number(form.jobExpenseCapMonthly), ptkpSelfYearly: Number(form.ptkpSelfYearly), ptkpMarriedAdditionalYearly: Number(form.ptkpMarriedAdditionalYearly), ptkpDependentYearly: Number(form.ptkpDependentYearly), maxDependents: Number(form.maxDependents) };
    if (Object.values(nums).some((n) => !Number.isFinite(n) || n < 0)) { setError("Semua angka konfigurasi harus diisi dan tidak negatif."); return; }
    if (nums.jobExpensePercent > 100) { setError("Biaya jabatan tidak boleh lebih dari 100%."); return; }
    if (!form.brackets.length) { setError("Minimal satu lapisan PKP."); return; }
    for (let i = 0; i < form.brackets.length; i++) {
      const b = form.brackets[i];
      if (!(b.limit > 0) || !(b.ratePercent >= 0 && b.ratePercent <= 100)) { setError(`Lapisan ${i + 1}: batas harus positif dan tarif 0–100%.`); return; }
      if (i > 0 && b.limit <= form.brackets[i - 1].limit) { setError(`Lapisan ${i + 1}: batas harus lebih besar dari lapisan sebelumnya.`); return; }
    }
    let terBands: unknown;
    try { terBands = JSON.parse(form.terBandsJson); } catch { setError("JSON tabel TER tidak valid. Periksa tanda kurung, koma, dan tanda kutip."); return; }
    if (!(await askConfirm("Simpan sebagai versi aturan baru? Versi ini berlaku mulai sekarang untuk perhitungan payroll berikutnya.", { confirmLabel: "Simpan versi", danger: false }))) return;
    setBusy(true); setError("");
    try {
      await save({ mode: form.mode, ...nums, brackets: form.brackets, terBands, effectiveFrom: Date.now(), version: `manual-${new Date().toISOString().slice(0, 10)}` } as any);
      initialRef.current = form; setInitial(form);
      notify("Konfigurasi tersimpan sebagai versi baru. Periksa kembali sebelum menghitung payroll.", "success");
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal menyimpan"); }
    finally { setBusy(false); }
  }
  const num = (k: "jobExpensePercent" | "jobExpenseCapMonthly" | "ptkpSelfYearly" | "ptkpMarriedAdditionalYearly" | "ptkpDependentYearly" | "maxDependents", label: string, extra?: { step?: string; max?: string; hint?: string }) => (
    <FormRow label={label} hint={extra?.hint}><input className="finput num" type="number" min="0" max={extra?.max} step={extra?.step} value={form[k]} onChange={(e) => set(k, e.target.value)} /></FormRow>
  );

  return (
    <main className="content flush">
      <div className="settings-title">Aturan PPh 21 <small>{current ? `Versi aktif ${current.version} · berlaku ${new Date(current.effectiveFrom).toLocaleDateString("id-ID")}` : "Belum ada konfigurasi tersimpan"}</small></div>
      <form className="record-form standalone" onSubmit={(e) => { e.preventDefault(); void submit(); }} noValidate>
        <FormActions onSave={() => void submit()} saving={busy} error={error} dirty={dirty} saveLabel="Simpan versi aturan" />
        <p className="form-note"><Info size={15} /> <span>Versi aturan disimpan per tanggal efektif agar histori payroll tidak berubah. Mode otomatis memakai TER bulanan kategori A/B/C untuk masa selain masa pajak terakhir, lalu rekonsiliasi Pasal 17 pada Desember. Tabel resmi PP 58/2023 dipakai bila JSON dibiarkan kosong. <a href="https://www.pajak.go.id/id/peraturan/PJd4P0BdM8-58-tahun-2023" target="_blank" rel="noreferrer">Rujukan PP 58/2023 <ExternalLink size={11} style={{ verticalAlign: -1 }} /></a></span></p>
        <FormSection title="Mode perhitungan">
          <FormRow label="Mode" full><select className="finput" value={form.mode} onChange={(e) => set("mode", e.target.value as Form["mode"])}><option value="automatic">Otomatis — TER + rekonsiliasi tahunan</option><option value="manual">Manual — nominal pajak diinput saat payroll</option></select></FormRow>
        </FormSection>
        <FormSection title="Biaya jabatan & PTKP">
          {num("jobExpensePercent", "Biaya jabatan (%)", { step: "0.01", max: "100" })}
          {num("jobExpenseCapMonthly", "Batas biaya jabatan / bulan (Rp)")}
          {num("ptkpSelfYearly", "PTKP diri sendiri / tahun (Rp)")}
          {num("ptkpMarriedAdditionalYearly", "Tambahan PTKP kawin / tahun (Rp)")}
          {num("ptkpDependentYearly", "PTKP per tanggungan / tahun (Rp)")}
          {num("maxDependents", "Maksimum tanggungan", { max: "3" })}
        </FormSection>
        <FormSection title="Tabel TER bulanan kategori A, B, dan C">
          <FormRow label="JSON tabel TER" full hint="Setiap baris berisi maxGross dan ratePercent; gunakan null pada batas terakhir. Kosongkan ketiga array untuk memakai tabel resmi bawaan. Untuk mengganti, isi seluruh kategori A/B/C.">
            <textarea className="finput area mono" rows={10} value={form.terBandsJson} onChange={(e) => set("terBandsJson", e.target.value)} spellCheck={false} />
          </FormRow>
        </FormSection>
        <FormSection title="Lapisan PKP tahunan">
          <div className="frow full">
            <span className="frow-label">Lapisan</span>
            <div className="bracket-wrap">
              <table className="dt bracket-table">
                <thead><tr><th>No</th><th>Batas PKP (Rp)</th><th>Tarif (%)</th><th /></tr></thead>
                <tbody>
                  {form.brackets.map((b, i) => (
                    <tr key={i}>
                      <td style={{ width: 50, textAlign: "center" }}>{i + 1}</td>
                      <td><input className="finput num" type="number" min="0" value={b.limit} onChange={(e) => setBracket(i, { limit: Number(e.target.value) })} aria-label={`Batas lapisan ${i + 1}`} /></td>
                      <td><input className="finput num" type="number" min="0" max="100" step="0.01" value={b.ratePercent} onChange={(e) => setBracket(i, { ratePercent: Number(e.target.value) })} aria-label={`Tarif lapisan ${i + 1}`} /></td>
                      <td style={{ width: 56 }}><button type="button" className="table-action danger" aria-label={`Hapus lapisan ${i + 1}`} disabled={form.brackets.length <= 1} onClick={() => set("brackets", form.brackets.filter((_, j) => j !== i))}><Trash2 size={13} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="bracket-actions">
                <button type="button" className="tool-btn wide" onClick={() => { const last = form.brackets[form.brackets.length - 1]; set("brackets", [...form.brackets, { limit: (last?.limit ?? 0) * 2 || 1000000, ratePercent: last?.ratePercent ?? 0 }]); }}><Plus size={15} /><span>Tambah lapisan</span></button>
                <button type="button" className="filter-reset" onClick={() => set("brackets", DEFAULT_BRACKETS)}>Kembalikan ke bawaan</button>
              </div>
            </div>
          </div>
        </FormSection>
      </form>
    </main>
  );
}
