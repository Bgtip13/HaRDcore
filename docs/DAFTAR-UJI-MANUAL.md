# Daftar uji manual UI/UX (setelah `npm install`, `npx convex codegen`, `npm run check`)

Jalankan `npm run dev` dan `npx convex dev`, masuk sebagai owner, lalu uji berurutan. Centang tiap butir.

## 1. Kerangka (semua halaman)
- [ ] Buka 4–5 menu berbeda: tiap halaman menjadi tab; tab aktif berwarna aksen; tombol X dan klik tengah menutup tab.
- [ ] Tutup tab yang sedang aktif: berpindah ke tab di sebelahnya. Muat ulang browser: tab tetap ada. Tab ke-11 membuang tab non-aktif tertua.
- [ ] Tekan `/` lalu ketik "karyawan": hasil muncul; panah dan Enter membuka halaman. `Ctrl+K` juga berfungsi. Esc menutup.
- [ ] Menu pengguna (kanan atas): Tentang aplikasi, Keluar.
- [ ] Layar sempit (<900 px): rail menjadi bilah bawah dengan label; tabel tetap bisa digulir.
- [ ] Pindah halaman dengan tombol Back/Forward browser: bilah progres berhenti, panel menu tertutup.

## 2. Pola daftar + formulir (ulangi di tiap halaman master/transaksi)
Karyawan, Jabatan, Bagian, Kode Absensi, Aturan Status, Hari Libur, Riwayat Pajak, Insentif, Potongan, Lembur, BPJS, Pengguna.
- [ ] Tombol + membuka sub-tab "Data Baru"; tombol daftar berubah hijau.
- [ ] Simpan dengan kolom wajib kosong: pesan merah muncul di bilah atas formulir.
- [ ] Ubah satu isian lalu klik tombol daftar: muncul konfirmasi "belum disimpan"; titik oranye muncul di tab.
- [ ] `Ctrl+S` menyimpan. "Simpan & baru" mengosongkan formulir (kecuali nilai yang sengaja dipertahankan).
- [ ] Klik baris membuka formulir ubah; ikon tempat sampah meminta konfirmasi.
- [ ] Klik header kolom: sortir naik/turun/netral. Filter chip dan pencarian bekerja bersama. "Hapus filter" muncul saat filter aktif.
- [ ] Ekspor CSV terbuka benar di Excel (huruf Indonesia tidak rusak, sel berawalan `=`/`+` tidak jadi rumus).
- [ ] Data >100 baris: tombol "Tampilkan lagi" dan "Semua" muncul.

## 3. Pemeriksaan khusus
- [ ] **Aturan PPh 21**: halaman memuat angka versi aktif (bukan angka bawaan). Ubah satu angka, simpan: angka lain tidak berubah. Cek versi di database.
- [ ] **Hari libur**: buka libur dengan status "Ikuti default libur", simpan tanpa mengubah status: tetap "Ikuti default".
- [ ] **Profil perusahaan**: unggah logo saat ada isian belum disimpan: isian tidak hilang.
- [ ] **Input BPJS**: pilih karyawan: nominal terisi otomatis dan masih bisa diubah.
- [ ] **Input Absensi**: "Tandai belum terisi = Hadir" pada banyak karyawan: satu notifikasi ringkasan; pada periode terkunci, jumlah gagal dilaporkan benar.
- [ ] **Slip Gaji**: filter status kirim (Belum dikirim/Antrean/Terkirim/Gagal) cocok dengan data.
- [ ] **Rekap Payroll**: hitung periode baru; ajukan review → setujui → kunci (tiap langkah meminta konfirmasi). "Buat slip gaji" hanya aktif setelah terkunci.
- [ ] **Detail Payroll**: gulir ke samping: NIP dan nama tetap terlihat.

## 4. Cetak
- [ ] Detail Slip Gaji → Cetak/PDF: hanya dokumen slip yang tercetak (tanpa tab, rail, toolbar). Header tabel slip tidak berwarna slate.
- [ ] Detail Payroll → Cetak/PDF: toolbar tidak tercetak.

## 5. Kinerja (perusahaan dengan data banyak)
- [ ] Input Absensi, Insentif, Lembur, Potongan untuk satu bulan terbuka cepat.
- [ ] "Buat slip gaji" untuk periode besar selesai tanpa galat batas waktu.
- [ ] Daftar karyawan >1.000 baris: tidak ada galat "too many documents read".

## 6. Jadwal per bagian (fitur baru)
- [ ] Jadwal → tab "Jadwal per bagian": satu baris per bagian; kode per hari cocok dengan tab "Pola rotasi" (hari libur dan Minggu berwarna). Filter Pola/PT-Area dan pencarian bekerja.
- [ ] Klik sel → pilih kode: sel menjadi biru. Pilih "Otomatis": kembali normal. Pilih kode yang sama dengan otomatis: tidak ada tanda biru.
- [ ] Tanggal di periode payroll terkunci: sel abu-abu dan tidak bisa diklik.
- [ ] Klik nama bagian: panel Pengecualian muncul. Tambah pengecualian (karyawan, tanggal, kode): muncul di daftar; jumlah pengecualian tampil di bawah nama bagian. Hapus: hilang.
- [ ] Pengecualian dengan kode yang sama dengan jadwal bagian: tidak tersimpan (daftar tidak bertambah).
- [ ] Ekspor Excel → buka: lembar Jadwal/Pengecualian/Kode/Petunjuk ada; NIP berawalan 0 tidak kehilangan 0; kode bagian benar.
- [ ] Ubah beberapa sel bagian dan tambah satu baris di Pengecualian, simpan, Impor Excel: ringkasan sesuai; pilih Terapkan; sel biru dan pengecualian muncul. Impor berkas yang sama lagi: "Tidak ada perubahan".
- [ ] Impor dengan kode bagian salah, NIP salah, kode salah (mis. ZZ), dan tanggal terkunci: dilaporkan di kotak catatan, sel lain tetap diterapkan.
- [ ] "-" di sel jadwal mengembalikan ke otomatis; "-" di kolom Kode lembar Pengecualian menghapus pengecualian. Berkas bukan hasil ekspor ditolak dengan pesan jelas.
- [ ] Cuti & Absensi Bulanan → "Isi absensi massal" untuk bagian yang diubah: absensi terbentuk sesuai jadwal efektif (perubahan bagian dan pengecualian karyawan). Absensi yang sudah ada tidak berubah.
- [ ] Reset bagian terpilih: perubahan bagian dan pengecualian karyawannya hilang; bagian lain tidak terpengaruh.
- [ ] Mengubah/mengimpor sebagai peran viewer atau finance: ditolak.
- [ ] Dengan data besar (ratusan bagian, ribuan karyawan): tab terbuka cepat dan tidak ada galat batas baca data.
