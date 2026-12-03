# HaRDcore — Panduan Uji Coba Lokal

Paket ini berisi seluruh source code aplikasi yang tersedia pada rilis v11, konfigurasi proyek, dokumentasi, dan template Excel impor. Folder `node_modules` tidak disertakan karena ukurannya besar, spesifik OS, dan harus dipasang sesuai komputer pengguna.

## Persyaratan
- Node.js 20.9 atau lebih baru (disarankan Node.js 22 LTS)
- npm
- Akun Convex

## 1. Siapkan project
Buka terminal pada folder `HaRDcore`, lalu jalankan:

```bash
npm install
```

## 2. Hubungkan Convex
Salin `.env.example` menjadi `.env.local`, lalu isi nilai deployment Convex. Jangan pernah mengunggah `.env.local` atau secret ke GitHub/chat.

```bash
npx convex dev
```

Ikuti proses login dan pembuatan development deployment. Pastikan `NEXT_PUBLIC_CONVEX_URL` dan `CONVEX_SITE_URL` terisi sesuai URL yang ditampilkan Convex. Konfigurasikan Convex Auth secrets sesuai dokumentasi resmi Convex Auth.

## 3. Jalankan aplikasi
Buka terminal kedua pada folder `HaRDcore`:

```bash
npm run dev
```

Buka `http://localhost:3000`.

## 4. Pemeriksaan lokal
```bash
npm test
npm run typecheck
npm run lint
npm run build
```

`npm test` menggunakan Node.js dengan dukungan `--experimental-strip-types`. Jika Node.js terlalu lama, perbarui Node.js terlebih dahulu.

## Isi paket
- `src/` — halaman, komponen, dan logika aplikasi Next.js
- `convex/` — schema, query, mutation, dan backend Convex
- `tests/` — unit test mesin pajak
- `public/templates/` — template impor Excel
- `docs/` — arsitektur, impor, catatan rilis, dan daftar gap produksi
- `.env.example` — contoh nama environment variable tanpa secret

## Status
Ini adalah paket source code lengkap yang tersedia pada rilis v11, bukan binary installer dan bukan paket production-ready. `node_modules`, kredensial, deployment Convex, email provider, dan data pelanggan memang tidak disertakan. Lakukan uji coba menggunakan data dummy terlebih dahulu. Jangan masukkan data payroll nyata sebelum seluruh test, security review, serta validasi PPh 21/BPJS selesai.

---
Dikembangkan oleh NB Projects · v1.2.0
