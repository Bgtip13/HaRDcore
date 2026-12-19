# Penyempurnaan UI/UX ala Accurate Online

## Yang berubah
- `src/lib/nav.ts` — sumber tunggal menu (sebelumnya daftar halaman ditulis ganda di shell dan providers).
- `src/components/workspace-tabs.tsx` — tab kerja multi-halaman yang bisa ditutup (klik tengah juga menutup), tersimpan per sesi.
- `src/components/dashboard-shell.tsx` — menu pengguna (Tentang/Keluar), ikon bantuan, pencarian menu dengan panah/Enter, pintasan `/` dan `Ctrl+K`, tautan "Lewati ke konten", tidak ada lagi `<main>` bersarang.
- `src/components/ui/` — `DataTable` (header slate menempel, sortir, tampil bertahap, ekspor CSV), `ListToolbar` (tombol +, ekspor, cari, jumlah data), `FilterChip/FilterBar`, `SubTabs` (ikon daftar + tab Data Baru), `FormRow/FormSection/FormActions` (label kiri, tanda * merah, Ctrl+S, simpan & baru), `Combobox` (Cari/Pilih… dengan kode dan keterangan).
- `src/app/master/employees/page.tsx` — halaman acuan: modal diganti sub-tab daftar/formulir, filter, penanda perubahan belum tersimpan.
- `src/app/error.tsx`, `src/app/not-found.tsx` — penanganan error dan 404.
- `globals.css` — blok "Accurate Online v2" di akhir file; header tabel di semua halaman lama otomatis mengikuti gaya slate.

## Halaman yang sudah dimigrasi
Data Karyawan, Data Jabatan, Data Bagian, serta Insentif & Bonus, Input Potongan (komponen `TransactionRegister`: pilih karyawan dengan pencarian, filter periode, total di bawah tabel, Simpan & baru mempertahankan tanggal).

Rekap Payroll (tombol + membuka formulir "Hitung Payroll", aksi status memakai konfirmasi) dan Input Lembur (tampilan detail/rekap harian/rekap per karyawan sebagai filter, total bulan menempel di bawah).

Input BPJS (nominal otomatis saat karyawan dipilih), Slip Gaji (filter periode dan status kirim), Pengguna (undangan lewat formulir, aktif/nonaktif dengan konfirmasi).

Aturan Status, Kode Absensi, Kalender Hari Libur, Riwayat Pajak Sebelumnya, Cuti & Absensi Bulanan (empat tab), Jadwal Sif (filter bulan/bagian), Detail Payroll (kolom NIP/Nama menempel, konfirmasi refund), Detail Slip Gaji, Input Absensi (tab harian/riwayat, riwayat memakai DataTable), Profil Perusahaan, Aturan PPh 21 (halaman pengaturan: formulir tunggal dengan bilah simpan, penanda belum disimpan, dan peringatan sebelum menutup tab).

## Belum dimigrasi
Tentang Aplikasi (sudah rapi, hanya gaya). Paginasi sungguhan di Convex.

## Cara memigrasi halaman lain
Salin pola `master/employees/page.tsx`: `SubTabs` → `FilterBar` → `ListToolbar` → `DataTable`, lalu formulir dengan `FormSection/FormRow`.

## Belum diverifikasi
Perubahan ini belum dijalankan (`npm install`, `convex codegen`, `npm run build` belum bisa dijalankan di lingkungan penyusun). Jalankan `npm run check` dan uji manual sebelum dipakai.

## Perbaikan performa query Convex (tanpa mengubah hasil)
- `transactions.ts`: `listIncentives`, `listOvertime`, `listDeductions`, `listAttendance` memakai rentang indeks (`by_company_date`) alih-alih membaca seluruh tabel perusahaan lalu `.filter()`.
- Join karyawan/jabatan/status/bagian diambil sekali per id unik (`listEmployees`, daftar transaksi, BPJS), bukan sekali per baris.
- `payslips.generateForPeriod` tidak lagi memindai seluruh tabel slip untuk setiap item (O(n²) menjadi O(n)).
- Belum dilakukan: paginasi sesungguhnya untuk `listAttendance` dan `listEmployees` pada perusahaan sangat besar.

## Pengujian otomatis
`npm test` kini menjalankan 37 tes (14 baru di `tests/payroll.test.mjs`): PPh 21 progresif (PTKP, tanggungan, lapisan tarif, pembulatan PKP), potongan absensi, dan rentang periode payroll (cut-off lintas bulan/tahun, Februari kabisat, masukan tidak valid). Belum ada tes untuk `convex/payroll.ts` (perhitungan penuh per karyawan dan isolasi antar-perusahaan), karena butuh lingkungan Convex.

## Pustaka `xlsx` (kerentanan prototype pollution / ReDoS pada 0.18.5)
Versi npm 0.18.5 sudah tidak dirilis ulang; perbaikan ada di build SheetJS 0.20.x yang didistribusikan lewat CDN mereka. `package.json` sengaja tidak saya ubah karena ada `package-lock.json` (mengubah satu tanpa yang lain membuat `npm ci` gagal). Jalankan di mesin Anda:

    npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz

lalu `npm run check`, `npm test`, dan uji impor Excel (Data Bagian, Lembur, Pusat Impor) serta ekspor Excel (Detail Payroll). API yang dipakai (`read`, `utils.sheet_to_json`, `utils.json_to_sheet`, `writeFile`) tidak berubah. Periksa versi terbaru di https://cdn.sheetjs.com sebelum memasang.

## Dialog dan notifikasi (`src/lib/dialog.tsx`)
- Konfirmasi dan input: Esc membatalkan, Tab berputar di dalam kartu (tidak lari ke halaman di belakang), fokus kembali ke tombol pemicu, halaman di belakang tidak ikut bergulir, ada `aria-describedby`/`aria-labelledby`. Penutupan ganda (Esc lalu klik) tidak lagi menyebabkan unmount dua kali.
- Notifikasi bertumpuk rapi di satu wadah (sebelumnya saling menimpa di posisi yang sama); galat memakai `role="alert"`.

## Zona waktu (WIB) di sisi klien
- **Bug nyata (diperbaiki):** formulir Data Karyawan membaca tanggal masuk/keluar/akhir kontrak dengan `toISOString().slice(0, 10)`. Tanggal disimpan sebagai tengah malam WIB (= 17:00 UTC hari sebelumnya), sehingga formulir menampilkan tanggal SEHARI SEBELUMNYA, dan menyimpan ulang memundurkan tanggal satu hari lagi. Diverifikasi: `2026-12-15` tersimpan lalu terbaca `2026-12-14`. Periksa data karyawan yang pernah diubah lewat formulir lama.
- **"Hari ini" dan "bulan ini" versi UTC (diperbaiki):** pada pukul 00:00–06:59 WIB nilai bawaan tanggal/bulan di Hari Libur, Lembur, Insentif/Potongan, dan Cuti masih kemarin (dan bulan lalu pada tanggal 1). Relevan untuk sif malam.
- Semua konversi kini lewat `src/lib/wib.ts` (`wibDateKey`, `wibMonthKey`, `wibStartOfDay`, `wibEndOfDay`) dengan 5 tes di `tests/wib.test.mjs`.
- **Belum diubah:** sisi server (`convex/payroll.ts`, `leave.ts`, `overtime.ts`, `imports.ts`, `taxHistory.ts`) masih menulis offset +7 jam sendiri-sendiri. Hasilnya konsisten WIB, jadi tidak salah, tetapi zona waktu per perusahaan (WITA/WIT) memerlukan kolom baru di skema perusahaan dan penggantian semua titik itu sekaligus. Sebaiknya dikerjakan bersama pengujian dengan data nyata.

## Tinjau ulang kode sendiri
- **Ekspor CSV:** versi pertama memberi apostrof pada semua sel berawalan `-`, termasuk ANGKA negatif (mis. refund PPh 21 −1.500.000 menjadi teks `'-1500000` di Excel). Kini hanya TEKS yang dinetralkan; logika dipindah ke `src/lib/csv.ts` dan diuji (`tests/csv.test.mjs`).
- **Kolom pilih (Combobox):** daftar tetap terbuka bila fokus pindah lewat Tab. Kini menutup saat fokus keluar.
- **Peringatan keluar halaman:** semua formulir daftar/transaksi sekarang memicu peringatan browser bila ada perubahan belum disimpan (sebelumnya hanya halaman pengaturan).
- Pengecekan tipe seluruh `src/`: tidak ada galat sintaks atau nama tak dikenal; sisanya hanya noise karena `node_modules` belum terpasang.
- `npm test`: 47 tes lulus.

## Jadwal per bagian: edit manual + ekspor/impor Excel (fitur baru)
**Konsep.** Karena karyawan sangat banyak, jadwal diedit **per bagian** (satu baris = satu bagian, bukan satu karyawan). Jadwal otomatis tetap dihitung dari pola rotasi + kalender libur; perubahan manual disimpan di tabel baru `scheduleOverrides` dan hanya selisih terhadap jadwal otomatis yang disimpan. Ada dua tingkat:
1. **Bagian** (alur utama): berlaku untuk semua karyawan bagian itu.
2. **Pengecualian karyawan** (tambahan, biasanya sedikit): satu orang pada satu tanggal berbeda dari bagiannya. Menang atas jadwal bagian dan dibandingkan dengan jadwal efektif bagian, bukan pola mentah.

Jadwal efektif karyawan = pengecualian karyawan → perubahan bagian → jadwal otomatis. "Isi absensi massal" (Cuti & Absensi Bulanan) memakai jadwal efektif; perubahan manual mengalahkan aturan libur diumumkan. Absensi yang sudah terisi tidak berubah.

**Di aplikasi** (Jadwal → tab *Jadwal per bagian*, tab awal): filter Pola dan PT/Area, cari bagian; klik sel → pilih kode (ketik untuk mencari, Enter memilih) atau "Otomatis" untuk kembali ke pola. Klik nama bagian → panel *Pengecualian karyawan* (pilih karyawan, tanggal, kode; daftar pengecualian dengan tombol hapus) dan tombol *Reset bagian terpilih*. Sel biru = diubah manual, abu-abu = periode payroll terkunci.

**Excel.** *Ekspor Excel* menghasilkan satu berkas: lembar `Jadwal` (Kode Bagian, Nama, PT/Area, Pola, Grup, Karyawan, lalu kolom tanggal `2026-12-01`…; isi sel = kode efektif), `Pengecualian` (NIP, Nama, Tanggal, Kode), `Kode` (daftar kode sah), `Petunjuk`. Edit lalu *Impor Excel*: aplikasi menjalankan simulasi dan menampilkan ringkasan (sel bagian diubah/dikembalikan, pengecualian ditambah/dihapus, kode bagian/NIP tidak dikenal, sel bermasalah) sebelum menerapkan; bagian diterapkan lebih dulu, baru pengecualian. Aturan: sel kosong = tidak diubah; `-`, `AUTO`, `OTOMATIS` = kembali ke otomatis (pada Pengecualian: menghapus pengecualian; menghapus *baris* tidak menghapus apa pun); sel yang sama dengan jadwal otomatis tidak disimpan, sehingga mengimpor ulang berkas tanpa edit tidak mengubah apa pun. Catatan: pada simulasi, pengecualian dihitung terhadap jadwal bagian sebelum impor; angka pengecualian pada ringkasan bisa sedikit berbeda dari hasil akhir bila berkas yang sama juga mengubah jadwal bagian.

**Pengaman.** Hanya owner/HRD; kode harus ada dan aktif di katalog; periode payroll terkunci ditolak; karyawan nonaktif/NIP/kode bagian asing dilaporkan; berkas maks. 5 MB; jejak audit (`schedule.edited`, `schedule.exception`, `schedule.imported`, `schedule.reset`). Menghapus karyawan atau bagian ikut membersihkan perubahan jadwalnya.

**Skala.** Tabel jadwal memuat satu baris per bagian; query tidak membaca absensi. Satu perubahan bagian = satu baris data (bukan satu per karyawan). Ekspor menyertakan seluruh bagian aktif berkaryawan.

**Berkas baru:** `convex/schedule.ts`, `convex/scheduleLogic.ts`, `src/lib/schedule-grid.ts`, `src/lib/schedule-excel.ts`, `src/components/schedule-editor.tsx`; skema: tabel `scheduleOverrides` (indeks `by_company_date`, `by_department_date`, `by_employee_date`). **Tes:** `tests/schedule-logic.test.mjs` (12) dan `tests/schedule-server.test.mjs` (9, terhadap basis data tiruan di memori). Jalankan `npx convex dev`/`codegen` agar tabel baru dan `api.schedule` terdaftar.
