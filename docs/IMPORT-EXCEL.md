# Referensi Header Impor HaRDcore

Gunakan file Excel template sebagai sumber utama. Nama header berikut harus dipertahankan.

## Karyawan

| NIP | Nama Karyawan | Email | Kode Jabatan | Kode Bagian | Tanggal Lahir | Grade | Jenis Kontrak | Akhir Kontrak | Kejadian Kepegawaian | No BPJS Ketenagakerjaan | No BPJS Kesehatan | Jenis Kelamin | Status Kepegawaian | Status PPh21 | Profil PPh21 | Tanggal Masuk | Tanggal Keluar | Nama Bank | Nomor Rekening | Aktif |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| KRY001 | Andi Pratama | andi@contoh.co.id | STF001 | 100100 | 1995-04-17 | 80 | PKWT | 2027-01-05 | Normal | 12345678901 | 0001234567890 | L | Tetap | TK/0 | Pegawai tetap bulanan | 2025-01-06 |  | BCA | 1234567890 | YA |

Kolom wajib: NIP, Nama Karyawan, Tanggal Masuk, Status PPh21, Aktif. Profil PPh21 opsional; pilihan: `Pegawai tetap bulanan` (default), `Pegawai tidak tetap bulanan`, atau `Pegawai tidak tetap harian`.
Kode Jabatan harus sudah tersedia pada Master Jabatan. Kode Bagian dan Status Kepegawaian juga harus sudah dibuat. Format tanggal YYYY-MM-DD atau DD/MM/YYYY.

## Jabatan

| Kode Jabatan | Nama Jabatan | Gaji Pokok | Gaji Harian | Tunjangan Jabatan | Tunjangan Masa Kerja | Tunjangan Fungsional | Tunjangan Konsumsi | Tunjangan Transportasi | Tunjangan Komunikasi |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| STF001 | Staff Administrasi | 4500000 | 0 | 300000 | 100000 | 0 | 250000 | 200000 | 100000 |

Kolom wajib: Kode Jabatan, Nama Jabatan.
Nominal menggunakan angka rupiah tanpa simbol Rp atau pemisah ribuan. Kode Jabatan harus unik.

## Aturan Status

| Nama Status | Gaji Pokok | Gaji Harian | Tunjangan Jabatan | Tunjangan Masa Kerja | Tunjangan Fungsional | Tunjangan Konsumsi | Tunjangan Transportasi | Tunjangan Komunikasi | Aktif |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Tetap | YA | TIDAK | YA | YA | TIDAK | YA | YA | YA | YA |

Kolom wajib: Nama Status.
Kolom komponen diisi YA atau TIDAK. Contoh status: Tetap, Kontrak, Probation, Harian.

## Absensi

| NIP | Tanggal | Status Kehadiran | Keterangan |
| --- | --- | --- | --- |
| KRY001 | 2026-12-01 | Hadir |  |

Kolom wajib: NIP, Tanggal, Status Kehadiran.
Status Kehadiran: Hadir, Alfa, Sakit, Izin, Libur, Cuti. Satu baris untuk satu karyawan per tanggal.

## Insentif

| NIP | Tanggal | Keterangan Project/Target | Nilai | Komisi |
| --- | --- | --- | --- | --- |
| KRY001 | 2026-12-05 | Pencapaian target penjualan | 500000 | 250000 |

Kolom wajib: NIP, Tanggal, Keterangan Project/Target.
Nilai dan Komisi menggunakan angka rupiah. Total insentif dihitung otomatis dari Nilai + Komisi.

## Lembur

| NIP | Tanggal | Keterangan | Jam | Tarif per Jam |
| --- | --- | --- | --- | --- |
| KRY001 | 2026-12-06 | Lembur akhir pekan | 3 | 25000 |

Kolom wajib: NIP, Tanggal, Jam, Tarif per Jam.
Jam dapat berupa desimal, misalnya 1.5. Total lembur dihitung otomatis.

## Potongan

| NIP | Tanggal | Kategori | Keterangan | Nominal |
| --- | --- | --- | --- | --- |
| KRY001 | 2026-12-10 | Kasbon | Angsuran kasbon | 200000 |

Kolom wajib: NIP, Tanggal, Kategori, Nominal.
Nominal menggunakan angka rupiah positif. Kategori contoh: Kasbon, Denda, Lainnya.

## BPJS

| NIP | BPJS Kesehatan | BPJS TK | Keterangan | Tanggal Berlaku |
| --- | --- | --- | --- | --- |
| KRY001 | 45000 | 90000 | Terdaftar lengkap | 2026-12-01 |

Kolom wajib: NIP, BPJS Kesehatan, BPJS TK.
Nominal adalah patokan potongan per periode sesuai kebijakan perusahaan. Karyawan yang tidak tercantum tidak dipotong BPJS.


## Hari Libur

| Tanggal | Nama Hari Libur | Sumber |
| --- | --- | --- |
| 2026-12-25 | Hari Raya Natal | SKB 3 Menteri |

Kolom wajib: Tanggal dan Nama Hari Libur. Gunakan tanggal YYYY-MM-DD. Impor melewati tanggal yang sudah ada dan tidak menimpa perubahan manual. Pastikan daftar yang diimpor telah diverifikasi terhadap SKB pemerintah tahun terkait.
