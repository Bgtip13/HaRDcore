# Catatan rilis v14 — Absensi, Cuti, Lembur, BPJS, Dashboard

## Absensi & cuti
- Halaman baru **Cuti & Absensi Bulanan** (`/leave`): tombol isi massal per bagian dari jadwal sif (tanggal yang sudah terisi tidak ditimpa), rekap cuti haid, hari kerja, saldo cuti tahun.
- Cuti haid: perempuan usia < 50 th (butuh tanggal lahir), jatah 2/bulan; pemakaian kode CH mengurangi jatah.
- Kalender libur: centang **Libur diumumkan perusahaan**. Saat isi massal, grade 80 usia < 50 th dipotongkan CH → N (cuti tahun) → V (digaji 20%).
- Libur nasional, cuti bersama, ijin, HUT: dibayar (kode Z/S/G/J/I). N, R, CH, O, V dihitung hari kerja.
- Cuti tahun per semester (Jan–Jun, Jul–Des): 1 hari untuk tiap bulan dengan hari kerja > ambang (4G3S: 21, lainnya: 23; bisa diubah). Kredit idempotent per semester. Saldo = buku besar − pemakaian kode N/G.
- Data karyawan: tanggal lahir, grade, jenis kontrak, akhir kontrak, kejadian kepegawaian, no. BPJS TK, no. BPJS Kesehatan.

## Lembur
- Input jam saja (nominal 0 sementara), jenis rutin/emergency, rekap harian & bulanan, tampil digabung atau dipisah.
- Template Excel (NRP, TGL, KET, LAMA LEMBUR, JENIS), unggah, menu ubah/hapus, unduh data.
- `convex/leaveEngine.ts` memuat tarif PP 35/2021 (jam 1 = 1,5×, berikutnya 2×; hari libur 2×/3×/4×) dan diuji, tetapi belum dipakai payroll.

## Dashboard
- Ikon Dashboard di rail langsung membuka halaman (satu klik).
- Kartu baru: PKWTT, PKWT, Kontrak habis (kontrak kembali), Pensiun (kontrak baru).

## Perlu diverifikasi
- Belum dijalankan: `npx convex codegen`, build Next.js, uji dengan data nyata. 23 tes unit lulus (8 di antaranya baru); tsc dengan stub `_generated` bersih kecuali error lama di accept-invite.
- Import Excel karyawan belum memuat kolom baru (lahir, grade, kontrak, no. BPJS).
