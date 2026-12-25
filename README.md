# reqord

reqord adalah aplikasi work order tracker **manual** — pengguna menambah work order sendiri lewat tombol `+ Tambah`, lalu memantau statusnya di 8 panel status. Tanpa scan folder, jadi semua data benar-benar ter-track.

[Dibuat oleh Budi Indra Ilham](https://www.linkedin.com/in/budife/).

## Jalankan lokal (v0.7.0)

Buka [Reqord di GitHub Pages](https://budife.github.io/reqord/) tanpa server lokal. Data tersimpan di IndexedDB untuk profil dan alamat situs tersebut. Gunakan ekspor dan impor JSON untuk memindahkan data antara situs dan file offline.

Klik dua kali **Reqord.html** di folder utama. File ini sudah berisi seluruh aplikasi termasuk Excel. Tidak perlu instalasi, internet atau server.

Data aktif dan hingga lima cadangan internal tersimpan di IndexedDB profil browser. Pilih Pengaturan > Unduh semua untuk menyimpan salinan JSON di luar browser. File berisi seluruh pekerjaan dan riwayat tanpa enkripsi. Simpan di tempat pribadi. Gunakan Impor JSON untuk berpindah perangkat. Menyalin HTML saja tidak membawa data.

Untuk pengembang, jalankan node scripts/build-standalone.js setelah mengubah sumber web/ untuk memperbarui index.html dan Reqord.html.

### Mode server opsional untuk akses SQLite lama

Hentikan Live Server jika aktif. Gunakan Node.js 24 dan jalankan perintah berikut dari folder proyek.

```powershell
node serve.js
```

Buka http://127.0.0.1:5501/index.html terlebih dahulu dari profil yang menyimpan data lama. Jika dahulu memakai localhost, gunakan http://localhost:5501/index.html. Saat SQLite masih kosong, aplikasi menyalin data dari IndexedDB atau localStorage pada profil dan alamat tersebut. Profil lain tidak digabung otomatis. Untuk alamat atau port berbeda, ekspor JSON dari versi lama sebelum pindah lalu impor melalui Pengaturan.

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
- Daftar, Kanban, dan Kalender memakai formulir edit yang sama. Perubahan tim, catatan, dan subtugas disimpan saat memilih Simpan perubahan.
- Deadline otomatis tiga hari kalender setelah tanggal request pada List dan Kanban. Deadline yang diubah manual tetap dipertahankan.
- Pilih Lanjut edit untuk mempertahankan isian saat menutup formulir. Posisi gulir diingat per tampilan selama sesi. Pengaturan menghitung transaksi penyimpanan sejak unduhan JSON terakhir dan ukuran JSON pekerjaan serta riwayat.
- Klik nama status untuk melipat atau membuka kolom Kanban. Pilihan disimpan di browser. Di layar kecil, pilih Lompat ke status untuk langsung menuju kolom tujuan.
- Garis kiri kartu Kanban menunjukkan prioritas. Low biru muda, Normal hijau pastel, High jingga, dan Urgent merah lembut. Arahkan kursor ke kartu atau buka editor untuk membaca prioritas. Warna penanda nama tetap mengikuti pemohon.
- Edit: tombol ✎ membuka modal Work order details (edit + catatan).

### 8 Panel Status

- Satu tabel per status: New Request, Waiting Brief, Working, 1st Draft, In Revision, Preview, Done, Cancelled. Approved masuk Done. Pekerjaan lama dengan status On Hold atau Daily muncul di New Request.
- Panel kosong otomatis tersembunyi; muncul saat ada isi.
- Dropdown status di tiap baris untuk pindah status.
- Show more: 20 item per halaman, tombol "Show more (N lagi)".
- Cari berdasarkan judul atau pemohon.
- Filter prioritas, urutan, bulan, pemohon.

### Menu utama

Ringkasan, Pekerjaan, Kalender, Monitor, Riwayat dan Pengaturan tersedia dalam satu halaman. Alamat halaman tetap sama saat berganti tab. Refresh, Kembali dan Maju mempertahankan tampilan sesuai riwayat browser.

- Pekerjaan membuka Daftar secara default. Beralih ke Kanban mempertahankan pencarian, filter dan urutan selama sesi halaman.
- Kalender memakai deadline semua pekerjaan, terlepas dari filter Pekerjaan. Pilih tanggal untuk melihat agenda harian, lalu pilih pekerjaan untuk mengedit. Pekerjaan tanpa deadline tidak muncul di kalender.
- Pengaturan mencatat waktu unduhan JSON dimulai di profil ini. Titik pengingat muncul jika data belum pernah diunduh atau sudah tujuh hari sejak unduhan terakhir. Periksa hasil unduhan di perangkat Anda.

- Riwayat aktivitas menampilkan 10 entri per halaman. Gunakan Sebelumnya dan Berikutnya untuk berpindah tanpa menghapus riwayat. Cari berdasarkan judul, aktivitas atau pemohon.
- Pengaturan menyediakan Unduh semua (JSON), Impor JSON, dan Ekspor Excel. Impor dan Hapus semua mereset pencarian dan filter. Hapus semua mengosongkan seluruh pekerjaan dan riwayat setelah mengetik HAPUS dan menekan tombol konfirmasi. Cadangan internal dan file unduhan tetap ada.

### Penyimpanan dan pemulihan

- Halaman utama dan Kanban (board.html) dapat mengedit data. Monitor (public.html) hanya untuk membaca. Ringkasan (summary.html) menampilkan statistik. Keempatnya mengikuti perubahan di tab lain pada origin yang sama. Hindari mengedit data yang sama bersamaan.
- Dalam mode server, aplikasi menyimpan pekerjaan, aktivitas dan backup di %LOCALAPPDATA%\reqord\workspace.sqlite pada Windows. Atur REQORD_DATA_DIR sebelum menjalankan server untuk memilih folder lain. Menghapus data browser tidak menghapus SQLite.
- Jika perubahan dari dua tab bertabrakan, aplikasi menghentikan penulisan di tab yang tertinggal dan menampilkan peringatan. Simpan salinan lewat Pengaturan sebelum memuat ulang.
- Impor JSON dengan riwayat mengganti riwayat yang ada. Ekspor JSON sebelum mengganti data.
- Backup otomatis menyimpan hingga lima versi pekerjaan beserta riwayat aktivitas. Jika data utama rusak, aplikasi mencoba membaca cadangan internal terbaru. Ekspor JSON berkala ke perangkat lain untuk mengantisipasi kerusakan disk.
- Impor mengganti data setelah konfirmasi. Gunakan JSON untuk backup lengkap. Excel menampilkan jumlah pekerjaan di judul kolom pertama setiap lembar. Delapan lembar status dilengkapi catatan, subtask, filter, dan warna prioritas. File xlsx.full.min.js adalah SheetJS Community Edition 0.18.5 (lisensi Apache 2.0 di xlsx.LICENSE), dimuat hanya saat Excel dipakai. Impor hanya file tepercaya.
- Preview beralih ke Done setelah tiga hari. Pengecekan berjalan ketika halaman utama dibuka dan setiap 15 menit selama halaman itu aktif.
- Folder requests dan dua skrip migrasi lokal dikecualikan dari Git dan tidak dilayani oleh serve.js.

## Pengujian

Jalankan node --test test/*.test.js dari root proyek. Pemeriksaan browser manual tersedia di test/browser-e2e-checklist.md.
