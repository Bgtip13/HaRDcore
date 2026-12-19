import Link from "next/link";
import { SearchX } from "lucide-react";

export default function NotFound() {
  return (
    <main className="content">
      <section className="panel state-card">
        <SearchX size={34} />
        <h1>Halaman tidak ditemukan</h1>
        <p className="subtitle">Alamat yang Anda buka tidak tersedia atau sudah dipindahkan.</p>
        <Link href="/" className="primary-button" style={{ textDecoration: "none" }}>Kembali ke Dashboard</Link>
      </section>
    </main>
  );
}
