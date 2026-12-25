# Reqord

Catat permintaan kerja, pantau progres di Kanban, dan lihat tenggat di Kalender. Reqord berjalan di browser tanpa akun atau instalasi. Untuk bekerja tanpa internet, cukup unduh satu file HTML.

**[Buka Reqord](https://budife.github.io/reqord/)** · **[Unduh Reqord.html](https://github.com/budife/reqord/raw/refs/heads/main/Reqord.html)** · [Catatan perubahan](docs/CHANGELOG.md)

## Mulai dalam tiga langkah

1. Buka Reqord lewat tautan di atas atau klik dua kali `Reqord.html` yang sudah diunduh.
2. Pilih **Pekerjaan → + Tambah**. Isi judul dan pemohon, lalu pilih prioritas dan status awal.
3. Pilih **Daftar** untuk mengubah beberapa pekerjaan sekaligus atau **Kanban** untuk memindahkan kartu antarstatus. Buka pekerjaan untuk mengatur tim, catatan, subtugas, dan tenggat.

> **Data tersimpan di browser.** Versi web dan file offline memakai ruang penyimpanan terpisah. Menyalin HTML saja tidak membawa pekerjaan. Untuk berpindah perangkat, browser, atau versi, gunakan [cadangan JSON](#cadangan-dan-pemindahan-data).

## Ruang kerja

| Menu | Kegunaan |
| --- | --- |
| **Ringkasan** | Periksa jumlah pekerjaan, prioritas, keterlambatan, tren bulanan, dan pemohon teratas dalam periode pilihan. |
| **Pekerjaan** | Cari judul atau pemohon. Filter dan urutan tetap berlaku saat beralih antara Daftar dan Kanban. |
| **Kalender** | Pilih tanggal untuk melihat agenda dan mengedit pekerjaan. Kalender menampilkan semua tenggat, terlepas dari filter Pekerjaan. |
| **Monitor** | Tinjau status dan tenggat dalam tampilan baca saja. Monitor menggunakan data lokal yang sama. |
| **Riwayat** | Telusuri aktivitas berdasarkan judul, pemohon, atau tindakan. Setiap halaman memuat 10 entri. |
| **Pengaturan** | Periksa ukuran data, unduh cadangan, pulihkan JSON, ekspor Excel, atau kosongkan ruang kerja. |

### Dari permintaan hingga selesai

Reqord mengenali delapan status. Pilih status yang sesuai dengan tahap pekerjaan.

| Tahap | Status |
| --- | --- |
| Masuk dan menunggu bahan | New Request · Waiting Brief / Working Files |
| Pengerjaan dan tinjauan | Working · 1st Draft · In Revision · Preview |
| Penutupan | Done · Cancelled |

- **Judul email** — Reqord membersihkan awalan seperti `RE:` dan `FW:`. Judul duplikat ditolak. Judul mirip memunculkan peringatan dan tetap bisa disimpan.
- **Tenggat** — Secara default, tenggat jatuh tiga hari kalender setelah tanggal masuk. Anda bisa mengubahnya di formulir edit.
- **Preview** — Setelah tiga hari di Preview, pekerjaan otomatis beralih ke Done saat aplikasi menjalankan pemeriksaan. Pemeriksaan dilakukan saat tampilan pekerjaan dibuka dan setiap 15 menit selama aktif.
- **Kanban** — Garis kiri kartu menunjukkan prioritas. Biru muda untuk Rendah, hijau untuk Normal, jingga untuk Tinggi, dan merah untuk Mendesak. Klik judul kolom untuk melipatnya. Di layar kecil, gunakan **Lompat ke status**.

## Cadangan dan pemindahan data

| Tujuan | Pilihan di Pengaturan | Hasil |
| --- | --- | --- |
| Menyimpan salinan lengkap | **Unduh semua** | JSON berisi seluruh pekerjaan dan riwayat aktivitas. |
| Memulihkan atau memindahkan data | **Impor JSON** | Setelah konfirmasi, isi cadangan menggantikan data tujuan. |
| Membuat laporan | **Ekspor Excel** | Berkas XLSX dengan delapan lembar per status, jumlah pekerjaan, filter, catatan, subtugas, dan warna prioritas. |

**Sebelum impor**, unduh salinan data tujuan jika masih dibutuhkan. Buka Reqord di perangkat tujuan, pilih **Impor JSON**, lalu pilih berkas dari perangkat asal. Periksa jumlah pekerjaan dan riwayat sebelum menghapus salinan lama. Excel hanya digunakan untuk laporan.

Reqord menyimpan data aktif dan hingga lima cadangan internal di IndexedDB. Menghapus data situs atau profil browser bisa menghapus semuanya. Simpan salinan JSON di tempat pribadi karena isinya tidak dienkripsi.

Pengingat muncul jika belum ada unduhan atau tujuh hari telah berlalu. Waktu unduhan menunjukkan kapan browser mulai mengunduh. Periksa berkas di perangkat untuk memastikan unduhan selesai. Angka perubahan menghitung transaksi penyimpanan sejak unduhan terakhir.

**Hapus semua** meminta Anda mengetik `HAPUS` dan mengonfirmasi. Tindakan ini mengosongkan pekerjaan dan riwayat aktif, termasuk yang tersembunyi oleh filter. Cadangan internal dan berkas unduhan tetap ada.

## Pengembangan

Sunting sumber di `web/`. Jalankan perintah berikut dari direktori utama untuk memperbarui `index.html` dan `Reqord.html`, lalu menjalankan pengujian.

```sh
node scripts/build-standalone.js
node --test
```

Lihat [daftar pemeriksaan browser](test/browser-e2e-checklist.md). Ekspor Excel menggunakan SheetJS Community Edition 0.18.5 yang disertakan secara lokal dengan [lisensi Apache 2.0](web/vendor/xlsx.LICENSE).

<details>
<summary>Mengakses data lama dari SQLite lokal</summary>

Mode ini opsional. Dengan Node.js 24, jalankan `node serve.js` dan buka [127.0.0.1:5501](http://127.0.0.1:5501/index.html). Jika sebelumnya memakai [localhost](http://localhost:5501/index.html), gunakan alamat tersebut dan profil browser semula.

Saat SQLite kosong, aplikasi menyalin data dari IndexedDB atau localStorage pada profil dan alamat tersebut. Profil lain tidak digabung otomatis. Di Windows, lokasi bawaan database adalah `%LOCALAPPDATA%\reqord\workspace.sqlite`. Atur `REQORD_DATA_DIR` sebelum menjalankan server untuk memilih folder lain.

Server lokal berjalan tanpa login. Siapa pun yang memiliki akses ke server dapat membaca dan mengedit ruang kerja yang sama. Jika muncul peringatan konflik antartab, unduh JSON sebelum memuat ulang.

</details>

---

Dibuat oleh [Budi Indra Ilham](https://www.linkedin.com/in/budife/).
