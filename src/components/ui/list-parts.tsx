"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Download, List, Plus, RefreshCw, Search, X } from "lucide-react";

/** Strip sub-tab: tombol daftar + tab "Data Baru"/"Ubah" seperti di Accurate. */
export function SubTabs({ mode, onList, formLabel, dirty }: { mode: "list" | "form"; onList: () => void; formLabel: string; dirty?: boolean }) {
  return (
    <div className="subtabs">
      <button type="button" className={`subtab-list ${mode === "list" ? "" : "back"}`} onClick={onList} aria-label="Kembali ke daftar" title="Daftar"><List size={18} /></button>
      {mode === "form" && <span className="subtab-form">{formLabel}{dirty && <i className="dirty-dot" title="Belum disimpan" />}<button type="button" onClick={onList} aria-label="Tutup formulir"><X size={13} strokeWidth={2.4} /></button></span>}
    </div>
  );
}

/** Chip filter "Label: Nilai ⌄" yang memakai <select> asli di bawahnya (aksesibel, keyboard friendly). */
export function FilterChip({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) {
  const current = options.find((o) => o.value === value)?.label ?? options[0]?.label ?? "";
  return (
    <label className={`filter-chip ${value ? "set" : ""}`}>
      <span>{label}: {current}</span>
      <ChevronDown size={13} />
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function FilterBar({ children, onReset, active }: { children: ReactNode; onReset?: () => void; active?: boolean }) {
  return <div className="filter-bar">{children}{active && onReset && <button type="button" className="filter-reset" onClick={onReset}><X size={12} /> Hapus filter</button>}</div>;
}

/** Toolbar daftar: tombol + (biru), muat ulang, ekspor, pencarian, dan jumlah data. */
export function ListToolbar({ onAdd, addLabel = "Data baru", canAdd = true, onRefresh, onExport, search, onSearch, searchPlaceholder = "Ketik dan tekan Enter", count, extra }: {
  onAdd?: () => void; addLabel?: string; canAdd?: boolean; onRefresh?: () => void; onExport?: () => void;
  search: string; onSearch: (v: string) => void; searchPlaceholder?: string; count?: number; extra?: ReactNode;
}) {
  const [draft, setDraft] = useState(search);
  const [spin, setSpin] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => { setDraft(search); }, [search]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const change = (v: string) => { setDraft(v); clearTimeout(timer.current); timer.current = setTimeout(() => onSearch(v), 250); };

  return (
    <div className="list-bar">
      <div className="list-bar-left">
        {onAdd && canAdd && <button type="button" className="add-btn" onClick={onAdd} title={addLabel} aria-label={addLabel}><Plus size={20} strokeWidth={2.6} /></button>}
        {onRefresh && <button type="button" className="tool-btn" title="Muat ulang" aria-label="Muat ulang" onClick={() => { setSpin(true); onRefresh(); setTimeout(() => setSpin(false), 600); }}><RefreshCw size={16} className={spin ? "spin-once" : ""} /></button>}
        {onExport && <button type="button" className="tool-btn wide" title="Ekspor ke CSV" onClick={onExport}><Download size={16} /><span>Ekspor</span></button>}
        {extra}
      </div>
      <div className="list-bar-right">
        <div className="search-box dense">
          <input value={draft} onChange={(e) => change(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { clearTimeout(timer.current); onSearch(draft); } }} placeholder={searchPlaceholder} aria-label="Cari" />
          {draft && <button type="button" aria-label="Bersihkan pencarian" onClick={() => { setDraft(""); onSearch(""); }}><X size={14} /></button>}
          <Search size={16} />
        </div>
        {count !== undefined && <span className="count-pill" title="Jumlah data">{count.toLocaleString("id-ID")}</span>}
      </div>
    </div>
  );
}
