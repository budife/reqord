# REQORD local browser checklist

Set REQORD_DATA_DIR to a fresh temporary directory before starting node serve.js. Use an isolated browser profile with test data at http://127.0.0.1:5501/index.html.

1. Open the main page with external network access disabled. Check that no login is needed and all application resources come from the local origin.
2. Add a work order, edit the team, note and deadline, then reload. Verify the saved values and activity history.
3. Open Kanban, Board and Summary in other tabs. Drag one Kanban card and verify the other tabs update. Confirm that unrelated Waiting Brief and 1st Draft cards retain their status.
4. Change priority in bulk, undo a single deletion and restore a backup in Settings.
5. Export JSON and XLSX. Cancel a replacement import, then confirm it with a trusted JSON backup. Restore the JSON and compare items and activity history.
6. Open login.html and verify it redirects locally. Check that the read-only Board offers no edit controls.
7. Start with a Preview item older than three days. Reopen the main page and check it moves to Done only once.

## IndexedDB dan tampilan

- Di profil sementara, siapkan pekerjaan, aktivitas dan backup di localStorage sebelum membuka versi baru. Pastikan ketiganya muncul di SQLite dan profil kedua setelah server dimulai ulang dan data lain tidak ikut disalin.
- Edit judul kartu Kanban dengan tanggal masuk tanpa jam. Periksa judul baru di List pada tab lain, muat ulang, dan pastikan tanggal tidak berubah. Salinan localStorage harus tetap berisi judul lama.
- Pastikan header desktop memakai ikon yang sama setelah refresh setiap halaman. Periksa nama requestor di setiap kartu dan judul dengan bobot 400.
- Isi satu status dengan lima kartu dan satu lagi dengan tujuh. Hanya daftar kedua yang perlu digulir. Cek ulang setelah lebar layar berubah.
- Edit dari ikon kartu, pilih saran judul dan requestor kedua setelah koma, lalu simpan. Periksa garis mengikuti prioritas saat nama berubah. Uji batal hapus, lalu hapus kartu contoh melalui konfirmasi dan muat ulang.

## Reqord.html mandiri

- Pada 320 × 568, bandingkan modal tambah List dan Kanban. Tambah lewat kolom Working dan periksa status, team serta riwayat. Cek Dashboard dan Settings dengan satu pekerjaan. Buka rincian Dashboard.
- Pastikan hanya ada tiga tombol transfer. Ekspor JSON, impor kembali, lalu bandingkan riwayat, subtask dan catatan. Periksa filter, warna prioritas dan header beku di Excel.

- Di profil uji dengan data contoh, unduh JSON lalu pilih Hapus semua. Cek input salah, pembatalan dan input HAPUS. Setelah konfirmasi dan refresh, cek kedua jumlah nol lalu impor ulang JSON.

- Verifikasi tenggat kemarin, hari ini, Done, dan Cancelled di Daftar, Kanban, Kalender dan Ringkasan. Coba judul identik saat mengedit di kedua formulir.
- Pasang filter yang tidak cocok, hapus semua data contoh atau impor JSON lalu cek pekerjaan terlihat. Periksa waktu unduhan di Pengaturan setelah refresh dan jumlah pekerjaan di A1 setiap lembar Excel.
