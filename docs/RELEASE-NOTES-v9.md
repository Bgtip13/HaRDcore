# HaRDcore v9 — Operational Foundation

Tanggal: 3 Desember 2026

## Perubahan v9

- Profil pajak karyawan: pegawai tetap bulanan, pegawai tidak tetap bulanan, dan pegawai tidak tetap dibayar harian.
- PPh 21 harian: 0% sampai Rp450.000/hari, 0,5% di atas Rp450.000 sampai Rp2.500.000/hari, dan Pasal 17 atas 50% bruto harian di atas Rp2.500.000.
- Rekonsiliasi PPh 21 pegawai tetap pada masa pajak terakhir memeriksa payroll sebelumnya; payroll terdahulu yang belum dikunci akan memblokir rekonsiliasi.
- Riwayat 1721-A1 dari perusahaan sebelumnya dapat dimasukkan manual dan digabungkan ke rekonsiliasi akhir.
- Refund PPh 21 negatif memiliki status pending, approved, dan paid dengan audit log.
- Periode payroll mengikuti cut-off perusahaan, termasuk rentang lintas bulan.
- Kalender hari libur: CRUD, Excel import, sumber, override hari kerja, dan petunjuk di input absensi.
- Slip gaji individual memiliki halaman cetak/Simpan PDF melalui browser; email tujuan diisi dari master karyawan.
- Upload logo perusahaan melalui Convex Storage; logo tampil pada slip cetak.
- Form insentif, lembur, dan potongan mendukung edit serta filter bulan; patokan BPJS dapat diubah. Perubahan transaksi penting dicatat dalam audit log.
- Validasi server ditingkatkan untuk nominal rupiah, timestamp, tanggal kalender, dan beberapa konfigurasi master.
- Workspace shell menampilkan nama perusahaan dan role aktif, bukan label contoh.

## Pemeriksaan yang dijalankan

- `npm test`: 10/10 lulus.
- Pemeriksaan parser TypeScript: 53 file TS/TSX, 0 kesalahan sintaks.
- Template Excel dapat dibuka; worksheet mencakup Karyawan, Jabatan, Aturan Status, Absensi, Insentif, Lembur, Potongan, BPJS, dan Hari Libur.
- ZIP diperiksa dengan `unzip -t`.

## Belum terverifikasi / belum selesai

- `npm install` mengalami timeout; dependency-backed typecheck, ESLint, Next.js build, Convex codegen, deployment, dan E2E belum dapat dinyatakan lulus.
- Password reset/change email, email slip massal, PDF server-side/storage, license activation/renewal, backup/restore, rate limiting, dan security review masih perlu integrasi.
- Weekly/unit/borongan non-monthly payroll, midyear tax-subject start/end, salary proration policy, adjustment/reversal locked payroll, and automated government holiday sync remain open.
- BPJS rates/caps and employer/employee contribution split require current legal review.
- Payroll/PPh 21 results require scenario UAT and review by a qualified Indonesian payroll/tax professional before commercial production.
