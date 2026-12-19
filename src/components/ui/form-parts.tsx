"use client";
import { useEffect, type ReactNode } from "react";
import { Check, Save, X } from "lucide-react";

/** Baris formulir label-kiri; tanda * merah untuk wajib diisi (pola Accurate). */
export function FormRow({ label, required, hint, children, full }: { label: string; required?: boolean; hint?: string; children: ReactNode; full?: boolean }) {
  return (
    <label className={`frow ${full ? "full" : ""}`}>
      <span className="frow-label">{label}{required && <em aria-hidden="true"> *</em>}</span>
      <span className="frow-control">{children}{hint && <small>{hint}</small>}</span>
    </label>
  );
}

export function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return <section className="fsection"><h3>{title}</h3><div className="fsection-grid">{children}</div></section>;
}

/** Bilah aksi formulir. Ctrl/Cmd+S menyimpan, sesuai kebiasaan aplikasi akuntansi. */
export function FormActions({ onSave, onSaveNew, onCancel, saving, error, saveLabel = "Simpan", dirty, cancelLabel = "Batal" }: { onSave: () => void; onSaveNew?: () => void; onCancel?: () => void; saving?: boolean; error?: string; saveLabel?: string; dirty?: boolean; cancelLabel?: string }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); if (!saving) onSave(); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onSave, saving]);
  // Peringatkan browser bila halaman ditutup/dimuat ulang saat ada perubahan yang belum disimpan.
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);
  return (
    <div className="form-actions">
      <button type="button" className="save-btn" disabled={saving} onClick={onSave}><Save size={17} />{saving ? "Menyimpan…" : saveLabel}<kbd>Ctrl+S</kbd></button>
      {onSaveNew && <button type="button" className="ghost-button" disabled={saving} onClick={onSaveNew}><Check size={15} /> Simpan & baru</button>}
      {onCancel && <button type="button" className="ghost-button" onClick={onCancel}><X size={15} /> {cancelLabel}</button>}
      {dirty && <span className="unsaved-hint"><i className="dirty-dot" /> Belum disimpan</span>}
      {error && <div className="form-error" role="alert">{error}</div>}
    </div>
  );
}
