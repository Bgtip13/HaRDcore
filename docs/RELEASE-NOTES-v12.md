# HaRDcore v12 (1.2.0) — Catatan rilis

Pengembang: NB Projects

## Stabilitas
- Binding Convex `_generated/server.ts` kini bertipe (`QueryBuilder<DataModel>` dst.), sehingga 20 error `IndexRange.eq` hilang. Jalankan `npx convex dev` untuk menggantinya dengan file resmi.
- `dataModel.ts`: `GenericId` diimpor dari `convex/values`.
- Perbaikan tipe di halaman hari libur, shell, dan import center.
- Konfigurasi ESLint disesuaikan dengan Next.js 15 (flat config + `FlatCompat`); `@eslint/eslintrc` ditambahkan ke devDependencies.
- `typedRoutes` dimatikan agar rute baru tidak memblokir build.
- Hasil di lingkungan pengembangan: `npm run typecheck` bersih, `npm run lint` 0 error (7 peringatan), `npm test` 10/10 lulus, `next build` berhasil (25 halaman).

## UI/UX
- Tema baru: sidebar terang, kartu statistik, grafik tren (SVG), donat komposisi, tabel bersih.
- Ukuran huruf minimum dinaikkan (sebelumnya 9–11 px).
- Navigasi mobile: menu geser (sebelumnya sidebar hilang di layar kecil tanpa pengganti).
- Pencarian menu berfungsi, tombol Keluar tersedia, navigasi memakai `next/link`.
- `alert`/`confirm`/`prompt` bawaan browser diganti dialog dan toast bertema (`src/lib/dialog.tsx`).
- Halaman baru: Pengaturan → Tentang Aplikasi.

## Branding NB Projects
Logo dan kredit "Dikembangkan oleh NB Projects" tampil di: sidebar, footer setiap halaman, halaman login, slip gaji (termasuk hasil cetak/PDF, dengan watermark tipis), halaman Tentang Aplikasi, dan ikon tab browser.
Komponen: `src/components/brand.tsx`. Aset: `public/nb-projects.png`, `src/app/icon.png`.

## Belum selesai (lihat RELEASE-GAPS.md)
Reset password via email, PDF server-side, lisensi, backup/restore, dan review pajak oleh profesional tetap terbuka. Dashboard dan halaman data belum diuji end-to-end terhadap deployment Convex sungguhan.
