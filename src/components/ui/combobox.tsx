"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, Search, X } from "lucide-react";

export type ComboOption = { value: string; label: string; code?: string; sub?: string };

/**
 * Pilihan dengan pencarian (Cari/Pilih…) seperti kolom Pelanggan di Accurate:
 * kode di kanan, keterangan kecil di bawah nama, navigasi panah/Enter/Esc.
 */
export function Combobox({ value, onChange, options, placeholder = "Cari/Pilih…", clearable = true, required, disabled }: {
  value: string; onChange: (v: string) => void; options: ComboOption[] | undefined; placeholder?: string; clearable?: boolean; required?: boolean; disabled?: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hot, setHot] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const selected = options?.find((o) => o.value === value);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = options ?? [];
    return (s ? list.filter((o) => `${o.label} ${o.code ?? ""} ${o.sub ?? ""}`.toLowerCase().includes(s)) : list).slice(0, 50);
  }, [options, q]);

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (root.current && !root.current.contains(e.target as Node)) { setOpen(false); setQ(""); } };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  function pick(o: ComboOption) { onChange(o.value); setOpen(false); setQ(""); }

  return (
    <div className={`combo ${open ? "open" : ""}`} ref={root} onBlur={(e) => { if (!root.current?.contains(e.relatedTarget as Node | null)) { setOpen(false); setQ(""); } }}>
      <div className="combo-box">
        <input ref={input} role="combobox" aria-expanded={open} aria-controls={id} aria-autocomplete="list" disabled={disabled} required={required && !value}
          value={open ? q : selected?.label ?? ""} placeholder={placeholder}
          onFocus={() => { setOpen(true); setHot(0); }}
          onChange={(e) => { setQ(e.target.value); setOpen(true); setHot(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setHot((h) => Math.min(h + 1, shown.length - 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setHot((h) => Math.max(h - 1, 0)); }
            else if (e.key === "Enter" && open) { e.preventDefault(); if (shown[hot]) pick(shown[hot]); }
            else if (e.key === "Escape" && open) { e.stopPropagation(); setOpen(false); setQ(""); }
          }} />
        {clearable && value && !disabled ? <button type="button" aria-label="Kosongkan pilihan" onClick={() => { onChange(""); input.current?.focus(); }}><X size={14} /></button> : null}
        {open ? <Search size={15} className="combo-icon" /> : <ChevronDown size={15} className="combo-icon" />}
      </div>
      {open && (
        <ul className="combo-list" id={id} role="listbox">
          {shown.length === 0 && <li className="combo-empty">{options === undefined ? "Memuat…" : "Tidak ada hasil"}</li>}
          {shown.map((o, i) => (
            <li key={o.value} role="option" aria-selected={o.value === value} className={`${i === hot ? "hot" : ""} ${o.value === value ? "sel" : ""}`} onMouseEnter={() => setHot(i)} onMouseDown={(e) => { e.preventDefault(); pick(o); }}>
              <div className="combo-main"><span>{o.label}</span>{o.code && <code>{o.code}</code>}</div>
              {o.sub && <small>{o.sub}</small>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
