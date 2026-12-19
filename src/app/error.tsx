"use client";
import { TriangleAlert } from "lucide-react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const known: Record<string, string> = {
    FORBIDDEN: "Peran Anda tidak memiliki akses ke halaman ini.",
    NO_COMPANY_MEMBERSHIP: "Akun Anda belum terhubung ke perusahaan mana pun.",
    AMBIGUOUS_COMPANY_MEMBERSHIP: "Akun Anda terdaftar di lebih dari satu perusahaan pada instalasi ini. Hubungi administrator.",
    COMPANY_INACTIVE: "Perusahaan ini sedang dinonaktifkan.",
  };
  const msg = Object.entries(known).find(([k]) => error.message.includes(k))?.[1] ?? "Terjadi kesalahan saat memuat halaman.";
  return (
    <main className="content">
      <section className="panel state-card">
        <TriangleAlert size={34} />
        <h1>Halaman tidak dapat dimuat</h1>
        <p className="subtitle">{msg}</p>
        <button className="primary-button" onClick={reset}>Coba lagi</button>
      </section>
    </main>
  );
}
