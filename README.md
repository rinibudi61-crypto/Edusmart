# EDUSMART – Sistem Informasi Manajemen Sekolah

Aplikasi web Sistem Informasi Manajemen Sekolah berbasis React, TypeScript, Tailwind CSS, Recharts, dan Firebase (Firestore & Google Authentication) berbahasa Indonesia dengan kontrol akses berbasis peran (10 role RBAC).

## Modul Utama
1. **Login & RBAC (10 Role)**: Super Admin, Admin Sekolah, Kepala Sekolah, Wakil Kepala Sekolah, Guru, Wali Kelas, Bendahara, Staff Tata Usaha, Siswa, dan Orang Tua / Wali Murid.
2. **Dashboard Utama**: Statistik KPI real-time, grafik distribusi siswa, komposisi kehadiran, arus kas/tunggakan, pengumuman, dan kalender kegiatan.
3. **Manajemen Data Siswa**: Biodata lengkap, pencarian/filter, import CSV, export Excel/CSV, cetak Kartu Pelajar & Biodata PDF, kenaikan kelas, mutasi, dan kelulusan.
4. **Manajemen Guru & Pegawai**: Direktori guru/tendik, beban mengajar, rekap kehadiran, penggajian & cetak slip gaji PDF, serta pengajuan & persetujuan cuti.
5. **Kelas, Akademik & Jadwal Anti-Bentrok**: Tahun ajaran, hari libur, rombel, mata pelajaran, validasi bentrok jadwal guru/kelas/ruangan, dan pembagian kelas otomatis dengan persetujuan admin.
6. **Absensi Digital**: Absensi harian/mapel, terminal scan QR Code & RFID, upload lampiran surat izin, notifikasi orang tua, dan export laporan.
7. **E-Learning & CBT**: Materi PDF/Video/Dokumen, pengumpulan tugas, bank soal objektif, kuis/ujian online dengan penilaian otomatis & pembahasan.
8. **Nilai & Rapor PDF**: Pengaturan bobot nilai otomatis, predikat, leger nilai, validasi bertingkat (Wali Kelas -> Kepala Sekolah), dan cetak rapor PDF.
9. **Keuangan Sekolah**: Tagihan SPP otomatis, pembayaran penuh/cicilan, kas masuk/keluar, tunggakan, opsi Payment Gateway, dan cetak kwitansi PDF.
10. **Perpustakaan & Inventaris**: Katalog buku, peminjaman/pengembalian dengan denda keterlambatan otomatis, kartu anggota, aset inventaris, dan riwayat pemeliharaan.
11. **PPDB Online & Ekstrakurikuler**: Formulir pendaftaran otomatis, seleksi, konversi calon siswa menjadi siswa aktif, serta pembinaan ekstrakurikuler & prestasi.
12. **Komunikasi, Pusat Laporan & Portal Orang Tua**: Pengumuman multikanal, 12 jenis laporan siap cetak PDF/Excel, serta Portal Orang Tua yang terisolasi pada data anak tertaut.
13. **Pengaturan, Audit Log & Backup**: Konfigurasi identitas sekolah, matriks izin modul 10 role, audit log keamanan, serta backup & validasi pemulihan JSON.

## Instalasi & Menjalankan Lokal
```bash
npm install
npm run dev
```

Aplikasi berjalan pada `http://localhost:3000`.

## Konfigurasi Environment & Database
- Salin `.env.example` bila membutuhkan variabel tambahan untuk integrasi backend lanjutan.
- Konfigurasi proyek Firebase tersimpan pada `firebase-applet-config.json`.
- Skema koleksi didefinisikan pada `firebase-blueprint.json` dan aturan keamanan produksi berada pada `firestore.rules`.

## Verifikasi & Build Produksi
```bash
npm run lint
npm run build
```

Untuk memeriksa keamanan aturan Firestore menggunakan ESLint:
```bash
npx eslint firestore.rules
```
