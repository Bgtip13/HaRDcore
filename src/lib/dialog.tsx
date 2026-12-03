"use client";
import { createRoot } from "react-dom/client";
import { useState } from "react";
import { CircleAlert, CircleCheck, X } from "lucide-react";

/**
 * Dialog imperatif bertema aplikasi sebagai pengganti confirm/prompt/alert bawaan browser.
 * Dipanggil dari event handler: `if (await askConfirm("Hapus data ini?")) { ... }`.
 */

function mount(render: (close: () => void) => React.ReactNode) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  const close = () => { root.unmount(); host.remove(); };
  root.render(render(close));
}

function ConfirmDialog({ message, confirmLabel, danger, done }: { message: string; confirmLabel: string; danger: boolean; done: (ok: boolean) => void }) {
  return (
    <div className="modal-backdrop" role="alertdialog" aria-modal="true" onClick={() => done(false)}>
      <div className="modal-card dialog-card" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-icon"><CircleAlert size={22} /></div>
        <p className="dialog-message">{message}</p>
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
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => done(null)}>
      <div className="modal-card dialog-card" onClick={(e) => e.stopPropagation()}>
        <button className="dialog-x" aria-label="Tutup" onClick={() => done(null)}><X size={16} /></button>
        <p className="dialog-message">{message}</p>
        <input className="login-input" value={value} autoFocus onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") done(value); if (e.key === "Escape") done(null); }} />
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
    <div className={`toast toast-${kind}`} role="status" onAnimationEnd={close}>
      {kind === "error" ? <CircleAlert size={17} /> : <CircleCheck size={17} />}<span>{message}</span>
    </div>
  );
}

/** Notifikasi singkat (menggantikan alert). */
export function notify(message: string, kind: "error" | "success" = "error") {
  mount((close) => <Toast message={message} kind={kind} close={close} />);
}
