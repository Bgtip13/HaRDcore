"use client";
import { createRoot } from "react-dom/client";
import { useEffect, useId, useRef, useState } from "react";
import { CircleAlert, CircleCheck, X } from "lucide-react";

/**
 * Dialog imperatif bertema aplikasi sebagai pengganti confirm/prompt/alert bawaan browser.
 * Dipanggil dari event handler: `if (await askConfirm("Hapus data ini?")) { ... }`.
 */

function mount(render: (close: () => void) => React.ReactNode, parent: HTMLElement = document.body) {
  const host = document.createElement("div");
  parent.appendChild(host);
  const root = createRoot(host);
  let closed = false; // close() bisa terpanggil dua kali (mis. Esc lalu klik); jangan unmount dua kali
  const close = () => { if (closed) return; closed = true; root.unmount(); host.remove(); };
  root.render(render(close));
}

/** Wadah tunggal agar beberapa notifikasi bertumpuk rapi, bukan saling menimpa. */
function toastStack() {
  let el = document.getElementById("toast-stack");
  if (!el) { el = document.createElement("div"); el.id = "toast-stack"; el.className = "toast-stack"; document.body.appendChild(el); }
  return el;
}

/**
 * Perilaku modal yang benar: Esc membatalkan, Tab/Shift+Tab berputar di dalam kartu,
 * fokus kembali ke elemen pemicu setelah ditutup, dan halaman di belakang tidak ikut bergulir.
 */
function useModal(cancel: () => void) {
  const card = useRef<HTMLDivElement>(null);
  const cancelRef = useRef(cancel);
  cancelRef.current = cancel;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cancelRef.current(); return; }
      if (e.key !== "Tab" || !card.current) return;
      const focusable: HTMLElement[] = Array.from(card.current.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'));
      if (!focusable.length) { e.preventDefault(); return; }
      const first = focusable[0], last = focusable[focusable.length - 1], active = document.activeElement;
      if (!card.current.contains(active)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("keydown", onKey, true); document.body.style.overflow = overflow; opener?.focus?.(); };
  }, []);
  return card;
}

function ConfirmDialog({ message, confirmLabel, danger, done }: { message: string; confirmLabel: string; danger: boolean; done: (ok: boolean) => void }) {
  const card = useModal(() => done(false));
  const msgId = useId();
  return (
    <div className="modal-backdrop" role="alertdialog" aria-modal="true" aria-describedby={msgId} onClick={() => done(false)}>
      <div className="modal-card dialog-card" ref={card} onClick={(e) => e.stopPropagation()}>
        <div className="dialog-icon"><CircleAlert size={22} /></div>
        <p className="dialog-message" id={msgId}>{message}</p>
        <div className="dialog-actions">
          <button className="ghost-button" onClick={() => done(false)} autoFocus>Batal</button>
          <button className={`primary-button ${danger ? "danger-button" : ""}`} onClick={() => done(true)}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

export function askConfirm(message: string, options: { confirmLabel?: string; danger?: boolean } = {}): Promise<boolean> {
  const danger = options.danger ?? /hapus|batal|hapuskan/i.test(message);
  return new Promise((resolve) => {
    mount((close) => <ConfirmDialog message={message} confirmLabel={options.confirmLabel ?? (danger ? "Hapus" : "Lanjutkan")} danger={danger} done={(ok) => { close(); resolve(ok); }} />);
  });
}

function InputDialog({ message, initial, done }: { message: string; initial: string; done: (v: string | null) => void }) {
  const [value, setValue] = useState(initial);
  const card = useModal(() => done(null));
  const msgId = useId();
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby={msgId} onClick={() => done(null)}>
      <div className="modal-card dialog-card" ref={card} onClick={(e) => e.stopPropagation()}>
        <button className="dialog-x" aria-label="Tutup" onClick={() => done(null)}><X size={16} /></button>
        <p className="dialog-message" id={msgId}>{message}</p>
        <input className="login-input" value={value} autoFocus aria-labelledby={msgId} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") done(value); }} />
        <div className="dialog-actions">
          <button className="ghost-button" onClick={() => done(null)}>Batal</button>
          <button className="primary-button" onClick={() => done(value)}>Simpan</button>
        </div>
      </div>
    </div>
  );
}

export function askInput(message: string, initial = ""): Promise<string | null> {
  return new Promise((resolve) => {
    mount((close) => <InputDialog message={message} initial={initial} done={(v) => { close(); resolve(v); }} />);
  });
}

function Toast({ message, kind, close }: { message: string; kind: "error" | "success"; close: () => void }) {
  return (
    <div className={`toast toast-${kind}`} role={kind === "error" ? "alert" : "status"} onAnimationEnd={close}>
      {kind === "error" ? <CircleAlert size={17} /> : <CircleCheck size={17} />}<span>{message}</span>
    </div>
  );
}

/** Notifikasi singkat (menggantikan alert). */
export function notify(message: string, kind: "error" | "success" = "error") {
  mount((close) => <Toast message={message} kind={kind} close={close} />, toastStack());
}
