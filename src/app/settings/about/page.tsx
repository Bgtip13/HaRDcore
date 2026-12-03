import { APP_NAME, APP_VERSION, NbLogo, VENDOR } from "@/components/brand";

export default function AboutPage() {
  return (
    <main className="content">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Sistem</div>
          <h1>Tentang Aplikasi</h1>
          <p className="subtitle">Informasi versi, pengembang, dan lisensi.</p>
        </div>
      </div>
      <section className="panel about-card">
        <NbLogo size={120} />
        <div className="about-body">
          <h2>{APP_NAME}</h2>
          <p>Aplikasi manajemen SDM dan payroll: data karyawan, absensi, lembur, BPJS, PPh 21, dan slip gaji.</p>
          <dl className="about-list">
            <div><dt>Versi</dt><dd>{APP_VERSION}</dd></div>
            <div><dt>Pengembang</dt><dd>{VENDOR}</dd></div>
            <div><dt>Hak cipta</dt><dd>© {new Date().getFullYear()} {VENDOR}. Seluruh hak dilindungi.</dd></div>
            <div><dt>Lisensi</dt><dd>Penggunaan terbatas sesuai perjanjian lisensi. Dilarang menggandakan atau mendistribusikan ulang tanpa izin tertulis.</dd></div>
          </dl>
        </div>
      </section>
    </main>
  );
}
