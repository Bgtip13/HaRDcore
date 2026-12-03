# HaRDcore — HR & Payroll

Fondasi aplikasi HR/payroll komersial berbasis **Next.js + TypeScript + Convex**, dengan model deployment self-hosted per pelanggan.

## Arsitektur produk

- Satu instalasi pelanggan = satu deployment Next.js di Vercel + satu deployment Convex.
- Data payroll pelanggan berada di deployment Convex milik pelanggan.
- Model lisensi produk dirancang mendukung subscription dan lifetime; aktivasi lisensi belum diimplementasikan.
- Role workspace: owner, HRD, finance, viewer.
- Tenant scope diturunkan dari sesi autentikasi dan membership di server, bukan dari input browser.

## Teknologi

- Node.js 20.9+
- Next.js 15 App Router, React 19, TypeScript
- Convex database + server functions
- Convex Auth Password provider
- Tailwind CSS v4 + CSS komponen
- SheetJS (`xlsx`) untuk template dan impor/ekspor Excel

## Setup lokal

```bash
npm install
cp .env.example .env.local
npx convex dev
```

Setelah menjalankan Convex:

1. Salin deployment URL ke `NEXT_PUBLIC_CONVEX_URL`.
2. Salin Convex site URL ke `CONVEX_SITE_URL`.
3. Konfigurasikan secret Convex Auth sesuai dokumentasi Convex Auth pada deployment Convex (JWT private key dan JWKS).
4. Jalankan `npm run dev` di terminal kedua.
5. Buka `http://localhost:3000/login`, buat akun owner pertama, lalu buat workspace perusahaan.

Jalankan `npx convex codegen` setelah perubahan schema/function agar binding Convex selalu sesuai. File di `convex/_generated` hanya bootstrap untuk pengembangan; binding resmi dihasilkan oleh Convex CLI.

## Modul yang sudah memiliki fondasi implementasi

- Login dan pendaftaran akun owner melalui Convex Auth Password.
- Bootstrap workspace perusahaan dan default status kepegawaian.
- Membership, role, undangan anggota dengan token kedaluwarsa, dan aktivasi/nonaktivasi akun.
- Master profil perusahaan dan aturan potongan absensi.
- CRUD jabatan, status kepegawaian, dan karyawan.
- Input absensi, insentif, lembur, potongan, dan patokan BPJS melalui mutation Convex.
- Import Excel untuk 9 jenis data: Karyawan, Jabatan, Aturan Status, Absensi, Insentif, Lembur, Potongan, BPJS, dan Hari Libur. Ada preview, validasi, batching 200 baris, laporan sukses/skip/gagal, dan kebijakan tidak menimpa data duplikat.
- Perhitungan payroll draft, snapshot karyawan, riwayat periode, alur review/approve/lock, rekap Excel, cetak browser ke PDF, dan pembuatan record slip.
- Dashboard memakai query Convex, bukan angka contoh statis.
- Pengaturan PPh 21 dengan tabel TER bulanan resmi kategori A/B/C, TER harian pekerja tidak tetap harian, rekonsiliasi Pasal 17 pada masa pajak terakhir, riwayat 1721-A1 perusahaan sebelumnya, dan persetujuan pengembalian kelebihan potong.
- Profil pajak karyawan: pegawai tetap bulanan, pegawai tidak tetap dibayar bulanan, atau pegawai tidak tetap dibayar harian.
- Kalender hari libur dengan CRUD, impor Excel, sumber data, dan override hari kerja.
- Periode payroll mengikuti cut-off perusahaan, termasuk periode lintas bulan.

## Template impor Excel

File: `public/templates/hardcore-template-impor.xlsx`.

Worksheet: Petunjuk, Karyawan, Jabatan, Aturan Status, Absensi, Insentif, Lembur, Potongan, BPJS, Hari Libur.

Header merupakan kontrak impor. Jangan mengubah nama header. Import server menerima maksimum 200 baris per mutation; frontend membagi file besar menjadi beberapa batch. Data duplikat dilewati, tidak ditimpa. Lihat `docs/IMPORT-EXCEL.md`.

## Catatan penting payroll dan pajak

- Uang disimpan sebagai integer rupiah.
- Payroll item menyimpan snapshot identitas dan komponen hitung agar perubahan master tidak mengubah slip lama.
- Periode locked tidak dapat dihitung ulang; koreksi memerlukan adjustment/reversal flow yang belum dibuat.
- Mesin PPh 21 sudah memiliki TER bulanan A/B/C, TER harian untuk pekerja tidak tetap dibayar harian, rekonsiliasi Pasal 17 bagi pegawai tetap pada masa pajak terakhir, dan input riwayat 1721-A1 dari pemberi kerja sebelumnya. Profil upah borongan/mingguan/satuan, status kewajiban pajak subjektif yang mulai/berakhir di tengah tahun, serta pengujian kasus pajak lengkap masih perlu diselesaikan dan diverifikasi konsultan pajak. Jangan menganggap hasil pajak sebagai opini atau jaminan kepatuhan hukum.
- BPJS mengikuti parameter produk yang disepakati (Kesehatan 1% dengan basis maksimal Rp12 juta; BPJS TK 3% dari upah pokok). Verifikasi aturan batas upah dan kepesertaan terbaru sebelum digunakan secara komersial.
- Kalender hari libur dapat dikelola dan diimpor, tetapi sinkronisasi otomatis dari sumber pemerintah belum tersedia. PDF slip server-side yang disimpan aman, email massal, reset password via email, lisensi subscription/lifetime, backup/restore, dan security hardening masih memerlukan integrasi lanjutan.

## Keamanan dan audit

- Semua mutation sensitif memeriksa sesi dan membership.
- Akses master data dibatasi owner/HRD; payroll dapat diakses owner/HRD/finance; panel anggota hanya owner.
- Impor memvalidasi referensi NIP dan kode jabatan, tidak menimpa record duplikat, dan mencatat audit log.
- Penghapusan karyawan yang memiliki riwayat payroll ditolak; nonaktifkan karyawan sebagai gantinya.
- Jangan commit `.env.local`, secret, atau data payroll nyata.

## Deployment

1. Push repository ke GitHub.
2. Buat satu project Convex per instalasi pelanggan.
3. Deploy Convex dengan `npx convex deploy` dan set environment variables/secret di Convex.
4. Hubungkan repository ke Vercel.
5. Set `NEXT_PUBLIC_CONVEX_URL` dan konfigurasi deployment yang diperlukan di Vercel.
6. Deploy Next.js.
7. Konfigurasikan domain, email provider, dan aktivasi lisensi setelah modulnya tersedia.

## Kualitas rilis

Rilis saat ini masih merupakan kandidat fondasi operasional dan belum boleh dipasarkan sebagai payroll production-ready. Sebelum rilis komersial, wajib dilakukan dependency install, Convex codegen, typecheck/lint, pengujian integrasi dengan deployment Convex, fixture payroll, uji pajak TER dan rekonsiliasi, uji multi-user/tenant, serta security review. Instalasi dependensi pada lingkungan pembuatan artefak mengalami timeout sehingga build belum dapat diverifikasi di sini.

---
Dikembangkan oleh NB Projects · v1.2.0
