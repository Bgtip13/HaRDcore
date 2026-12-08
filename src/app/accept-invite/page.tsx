"use client";
import { useEffect, useState, type FormEvent } from "react";
import { useConvexAuth, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";

function friendlyError(err: unknown) {
  const raw = err instanceof Error ? err.message : "";
  if (raw.includes("UNAUTHENTICATED")) return "Sesi login tidak ditemukan. Silakan masuk atau buat akun dengan email yang menerima undangan terlebih dahulu.";
  // Pesan Convex berformat "[CONVEX M(...)] ... Uncaught Error: <pesan> at handler"; ambil pesan intinya.
  const m = raw.match(/Uncaught Error:\s*(.+?)(?:\s+at handler|\s+Called by client|$)/s);
  return (m?.[1] ?? raw) || "Undangan gagal diterima";
}

export default function AcceptInvite() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const accept = useMutation(api.users.acceptInvite);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => { setToken(new URLSearchParams(location.search).get("token") ?? ""); }, []);

  const loginHref = `/login?invite=${encodeURIComponent(token.trim())}`;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!isAuthenticated) { location.href = loginHref; return; } // belum login: arahkan masuk dulu, token ikut terbawa
    setBusy(true); setMessage("");
    try { await accept({ token: token.trim() }); location.href = "/"; }
    catch (err) { setMessage(friendlyError(err)); }
    finally { setBusy(false); }
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="eyebrow">WORKSPACE INVITATION</div>
        <h1>Gabung perusahaan</h1>
        <p className="subtitle" style={{ marginBottom: 20 }}>
          {isAuthenticated ? "Anda sudah masuk. Periksa token undangan di bawah, lalu terima undangan." : "Masuk atau buat akun menggunakan email yang menerima undangan, lalu undangan dapat diterima."}
        </p>
        <form onSubmit={submit}>
          <label className="field-label">Token undangan</label>
          <input className="login-input" value={token} onChange={(e) => setToken(e.target.value)} required placeholder="Tempel token undangan" />
          <div style={{ height: 16 }} />
          {message && <div className="auth-error">{message}</div>}
          <button className="primary-button" style={{ width: "100%" }} disabled={busy || isLoading}>
            {isLoading ? <><span className="spinner" />Memeriksa sesi…</> : busy ? "Memproses..." : isAuthenticated ? "Terima undangan" : "Lanjut: masuk / buat akun"}
          </button>
        </form>
        {!isAuthenticated && !isLoading && <a className="auth-switch" href={loginHref}>Sudah punya akun? Masuk di sini</a>}
      </section>
    </main>
  );
}
