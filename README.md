# reqord

reqord adalah aplikasi work order tracker **manual** — pengguna menambah work order sendiri lewat tombol `+ Tambah`, lalu memantau statusnya di 8 panel status. Tanpa scan folder, jadi semua data benar-benar ter-track.

[Dibuat oleh Budi Indra Ilham](https://www.linkedin.com/in/budife/).

## Jalankan lokal (v0.7.0)

Buka [Reqord di GitHub Pages](https://budife.github.io/reqord/) tanpa server lokal. Data tersimpan di IndexedDB untuk profil dan alamat situs tersebut. Gunakan ekspor dan impor JSON untuk memindahkan data antara situs dan file offline.

Klik dua kali **Reqord.html** di folder utama. File ini sudah berisi seluruh aplikasi termasuk Excel. Tidak perlu instalasi, internet atau server.

Data aktif dan lima backup internal tersimpan di IndexedDB profil browser. Di Chrome atau Edge yang mendukungnya, buka Settings > Backup ke folder > Pilih folder. Setelah ada data, setiap sesi membuat satu JSON berisi pekerjaan dan aktivitas yang diperbarui selama tab terbuka. Jika pekerjaan dan riwayat sama-sama kosong, salinan terakhir dipertahankan. Folder diingat di IndexedDB. Jika izin masih berlaku, backup lanjut otomatis setelah refresh. Jika diminta, tekan Izinkan. Hentikan atau Lupakan menghapus pilihan folder tanpa menghapus file. Jika browser tidak bisa menyimpan pilihan, backup hanya aktif untuk sesi tersebut. Untuk berpindah profil atau perangkat, impor JSON lewat Settings. Jika sebelumnya memakai SQLite, ekspor JSON dari aplikasi lama terlebih dahulu. Menyalin HTML saja tidak membawa data.

Untuk pengembang, jalankan node scripts/build-standalone.js setelah mengubah sumber web/ untuk memperbarui index.html dan Reqord.html.

### Mode server opsional untuk akses SQLite lama

Hentikan Live Server jika aktif. Gunakan Node.js 24 dan jalankan perintah berikut dari folder proyek.

```powershell
node serve.js
```

Buka http://127.0.0.1:5501/index.html terlebih dahulu dari profil yang menyimpan data lama. Jika dahulu memakai localhost, gunakan http://localhost:5501/index.html. Saat SQLite masih kosong, aplikasi menyalin data dari IndexedDB atau localStorage pada profil dan alamat tersebut. Profil lain tidak digabung otomatis. Untuk alamat atau port berbeda, ekspor JSON dari versi lama sebelum pindah lalu impor melalui Settings.

Server lokal berjalan tanpa login. Semua pengguna yang dapat mengakses server di komputer ini dapat membaca dan mengedit ruang kerja yang sama. Membuka HTML langsung tetap menggunakan IndexedDB khusus profil.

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
- Deadline otomatis tiga hari kalender setelah tanggal request pada List dan Kanban. Deadline yang diubah manual tetap dipertahankan.
- Garis kiri kartu Kanban menunjukkan prioritas. Low biru muda, Normal hijau pastel, High jingga, dan Urgent merah lembut. Arahkan kursor ke kartu atau buka editor untuk membaca prioritas. Warna penanda nama tetap mengikuti requestor.
- Edit: tombol ✎ membuka modal Work order details (edit + catatan).

### 8 Panel Status

- Satu tabel per status: New Request, Waiting Brief, Working, 1st Draft, In Revision, Preview, Done, Cancelled. Approved masuk Done. Pekerjaan lama dengan status On Hold atau Daily muncul di New Request.
- Panel kosong otomatis tersembunyi; muncul saat ada isi.
- Dropdown status di tiap baris untuk pindah status.
- Show more: 20 item per halaman, tombol "Show more (N lagi)".
- Cari berdasarkan title atau requestor.
- Filter priority, sort, bulan, requestor.

### Menu utama

Dashboard, Work Orders, Calendar, Monitor, Riwayat dan Settings tersedia dalam satu halaman. Alamat halaman tetap sama saat berganti tab. Refresh, Kembali dan Maju mempertahankan tampilan sesuai riwayat browser.

- Work Orders membuka List secara default. Beralih ke Kanban mempertahankan pencarian, filter dan urutan selama sesi halaman.
- Calendar memakai deadline semua pekerjaan, terlepas dari filter Work Orders. Pilih tanggal untuk melihat agenda harian, lalu pilih pekerjaan untuk mengedit. Pekerjaan tanpa deadline tidak muncul di kalender.
- Settings memuat ekspor, impor, dan pemulihan backup.

- Riwayat aktivitas menampilkan 10 entri per halaman. Gunakan Sebelumnya dan Berikutnya untuk berpindah tanpa menghapus riwayat. Cari berdasarkan judul, aktivitas atau requestor.
- Data & backup menampilkan jumlah work order serta waktu backup otomatis terakhir. Tombol Pulihkan memerlukan konfirmasi.

### Penyimpanan dan pemulihan

- Halaman utama dan Kanban (board.html) dapat mengedit data. Monitor (public.html) hanya untuk membaca. Dashboard (summary.html) menampilkan statistik. Keempatnya mengikuti perubahan di tab lain pada origin yang sama. Hindari mengedit data yang sama bersamaan.
- Dalam mode server, aplikasi menyimpan pekerjaan, aktivitas dan backup di %LOCALAPPDATA%\reqord\workspace.sqlite pada Windows. Atur REQORD_DATA_DIR sebelum menjalankan server untuk memilih folder lain. Menghapus data browser tidak menghapus SQLite.
- Jika perubahan dari dua tab bertabrakan, aplikasi menghentikan penulisan di tab yang tertinggal dan menampilkan peringatan. Simpan salinan lewat Settings sebelum memuat ulang.
- Impor JSON dengan riwayat mengganti riwayat yang ada. Ekspor JSON sebelum mengganti data.
- Backup otomatis menyimpan hingga lima versi pekerjaan beserta riwayat aktivitas. Memulihkan backup lama tanpa riwayat mempertahankan riwayat saat ini. Ekspor JSON berkala ke perangkat lain untuk mengantisipasi kerusakan disk.
- Impor mengganti data setelah konfirmasi. Gunakan JSON untuk backup lengkap. Excel memuat kolom utama saja. File xlsx.full.min.js adalah SheetJS Community Edition 0.18.5 (lisensi Apache 2.0 di xlsx.LICENSE), dimuat hanya saat Excel dipakai. Impor hanya file tepercaya.
- Preview beralih ke Done setelah tiga hari. Pengecekan berjalan ketika halaman utama dibuka dan setiap 15 menit selama halaman itu aktif.
- Folder requests dan dua skrip migrasi lokal dikecualikan dari Git dan tidak dilayani oleh serve.js.

## Pengujian

Jalankan node --test test/*.test.js dari root proyek. Pemeriksaan browser manual tersedia di test/browser-e2e-checklist.md.
