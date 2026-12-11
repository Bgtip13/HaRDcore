# Jadwal Sif & Kode Absensi (v13)

## Yang ditambahkan
- **Data Bagian** (`/master/departments`): kode bagian 6 digit, PT/area, pola sif (4G3S, 3G3S, 2G2S, Day), dan grup A–D. Bisa diimpor langsung dari sheet `MASTER_KARYAWAN` (kolom NRP, KODE BAGIAN, NAMA BAGIAN). Karyawan ditautkan berdasarkan NIP = NRP. Opsional: jenis kelamin diisi dari digit ke-3 NRP (0 = L, selain itu P), sama dengan rumus Excel.
- **Kode Absensi** (`/master/attendance-codes`): katalog kode papan (F E M, A B C, P, X, G, V, S, Z, J, CH, R, O, I, T, N, D, H, W, Y). Tiap kode punya kategori, aturan potongan payroll, potong saldo cuti, dan khusus perempuan.
- **Jadwal Sif** (`/schedule`): jadwal bulanan per pola, berbentuk sama dengan jadwal cetak, plus kode terjadwal per bagian.
- **Kalender Hari Libur**: setiap libur bisa diberi kode (Z, S, J, G). Bila kosong: Z, atau S bila jatuh hari Sabtu.
- **Absensi** menerima field `code` (opsional). Status lama diturunkan otomatis dari kategori kode, jadi payroll tetap jalan. Potongan payroll mengikuti aturan potongan kode.

## Aturan rotasi (`convex/shiftEngine.ts`)
| Pola | Aturan | Acuan |
|---|---|---|
| 4 Grup 3 Sif | Siklus 12 hari: 3 siang, libur, 3 pagi, libur, 3 malam, libur | 1 Okt 2026: posisi A=0, B=9, C=6, D=3 |
| 3 Grup 3 Sif | Ganti tiap Senin, urutan pagi → malam → siang | Minggu 28 Sep 2026: A pagi, B siang, C malam |
| 2 Grup 2 Sif | Ganti tiap Senin, A/B tukar pagi-siang | Minggu 28 Sep 2026: B pagi, A siang |
| Day | Senin–Sabtu masuk (kode P), Minggu X | — |

Pola bagian dideteksi dari jumlah grup per nama dasar (4 grup → 4G3S, 3 → 3G3S, 2 → 2G2S, DAY/tanpa grup → Day) dan bisa dikoreksi manual. Unit test `tests/shift-engine.test.mjs` mencocokkan hasil dengan jadwal cetak Okt–Des 2026.

## Asumsi yang perlu dikonfirmasi (ditandai "cek" di Kode Absensi)
- **P** = kode masuk day shift.
- **V (20%)**: arti & aturan payroll belum jelas; sementara tidak memotong.
- **D (Cuti DTP)**: sementara tidak memotong dan tidak mengurangi saldo cuti.
- **G (cuti bersama)** dan **N (cuti tahunan)** memotong saldo cuti.
- Pola 3G3S & 2G2S dianggap masuk setiap hari termasuk Minggu (jadwal cetak tidak punya baris libur).

## Langkah setelah deploy
1. `npx convex dev` (schema baru otomatis ter-push).
2. Kode Absensi → **Pasang kode bawaan**.
3. Data Bagian → **Impor dari Excel** → pilih file absensi bulanan.
4. Kalender Hari Libur → beri kode J untuk HUT, G untuk cuti bersama.
5. Jadwal Sif → cocokkan dengan jadwal cetak.
