# reqord

reqord adalah aplikasi work order tracker **manual** — pengguna menambah work order sendiri lewat tombol `+ Tambah`, lalu memantau statusnya di 10 panel status. Tanpa scan folder, jadi semua data benar-benar ter-track.

[Dibuat oleh Budi Indra Ilham](https://www.linkedin.com/in/budife/).

## Jalankan lokal (v0.7.0)

Hentikan Live Server jika aktif. Jalankan perintah berikut dari folder proyek dengan Node.js. Server hanya menyajikan aset aplikasi di perangkat ini. Jangan sajikan seluruh folder proyek melalui server umum.

```powershell
node serve.js
```

Buka http://127.0.0.1:5501/index.html. Jika sebelumnya menggunakan localhost atau alamat lain, tetap gunakan alamat dan port sebelumnya untuk mengakses data lama. Hindari membuka file HTML secara langsung. Tiap origin dan profil browser memiliki penyimpanan sendiri.

Aplikasi berjalan tanpa login, server database, atau CDN. Siapa pun dengan akses ke profil browser yang sama dapat mengedit data. Halaman login lama mengarah ke halaman utama.

## Struktur proyek

- web/ berisi halaman HTML, ikon dan catatan rilis. Server mempertahankan URL halaman lama.
- web/js/ berisi logika aplikasi dan utilitas workbook.
- web/css/ berisi stylesheet.
- web/vendor/ berisi SheetJS dan lisensinya.
- docs/ berisi dokumentasi, riwayat perubahan, dan catatan pengembangan.
- test/ berisi pengujian dan daftar pemeriksaan browser.
- requests/ dan scripts/ berada di luar folder web. Data lokal dan skrip migrasi pribadi tetap diabaikan Git.

## Fitur Utama

### Tambah Work Order (Manual)

- Tombol `+ Tambah` di intro → modal (Title + Requestor + Priority).
- Work order baru masuk ke panel `New Request` (status `new_request`).
- Deadline default = tanggal request + 3 hari, bisa diedit di modal detail.
- Edit: tombol ✎ membuka modal Work order details (edit + catatan).

### 10 Panel Status

- Satu tabel per status: New Request, Waiting Brief, Working, 1st Draft, In Revision, Preview, On Hold, Done, Daily, Cancelled. Approved masuk Done.
- Panel kosong otomatis tersembunyi; muncul saat ada isi.
- Dropdown status di tiap baris untuk pindah status.
- Show more: 20 item per halaman, tombol "Show more (N lagi)".
- Cari berdasarkan title atau requestor.
- Filter priority, sort, bulan, requestor.

### Menu utama

Work orders, Kanban, Board, Summary, Riwayat dan Data tersedia dalam satu halaman. Pilihan tab mengikuti URL dan tombol kembali browser. Pencarian tetap ada saat berpindah tab.

- Riwayat aktivitas menampilkan 30 entri per halaman. Cari berdasarkan judul, aktivitas atau requestor.
- Data & backup menampilkan jumlah work order serta waktu backup otomatis terakhir. Tombol Pulihkan memerlukan konfirmasi.

### Penyimpanan dan pemulihan

- Halaman utama dan Kanban (board.html) dapat mengedit data. Board (public.html) hanya untuk membaca. Summary (summary.html) menampilkan statistik. Keempatnya mengikuti perubahan di tab lain pada origin yang sama. Hindari mengedit data yang sama bersamaan.
- Work order berada di localStorage pada kunci reqord-request-work-orders. Riwayat memakai reqord-activities. Aplikasi tidak membaca data dari layanan cloud. Untuk pindah dari browser lama, ekspor JSON di sana dan impor di Menu > Data & backup pada browser tujuan.
- Backup otomatis menyimpan hingga lima versi work order dalam browser yang sama. Ekspor JSON berkala untuk menyimpan work order dan riwayat di luar browser. Menghapus data situs juga menghapus backup internal.
- Impor mengganti data setelah konfirmasi. Gunakan JSON untuk backup lengkap. Excel memuat kolom utama saja. File xlsx.full.min.js adalah SheetJS Community Edition 0.18.5 (lisensi Apache 2.0 di xlsx.LICENSE), dimuat hanya saat Excel dipakai. Impor hanya file tepercaya.
- Preview beralih ke Done setelah tiga hari. Pengecekan berjalan ketika halaman utama dibuka dan setiap 15 menit selama halaman itu aktif.
- Folder requests dan dua skrip migrasi lokal dikecualikan dari Git dan tidak dilayani oleh serve.js.

## Pengujian

Jalankan node --test test/*.test.js dari root proyek. Pemeriksaan browser manual tersedia di test/browser-e2e-checklist.md.
