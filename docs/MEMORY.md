# AI Memory

Label pemohon memakai warna identitas yang sama dengan Kanban melalui variabel CSS --person. Header desktop mengelompokkan judul dan pilihan tampilan.

Navigasi sampai lebar 800px berada di bawah. Sisakan ruang untuk tab, toast dan aksi massal.

## Navigasi formulir

Tutup dialog sebelum melepas panel. Saat draft berubah, pulihkan posisi riwayat sebelum meminta konfirmasi dan lanjutkan navigasi hanya setelah pengguna memilih Buang perubahan. Hitung selisih revisi penyimpanan sejak unduhan JSON.

## Navigasi Kanban dan validasi

Ukur ulang tinggi lima kartu saat membuka kolom sebelum menggulir ke status tujuan. Status lipatan disimpan per jalur halaman di localStorage. Ringkasan pemohon memasukkan pekerjaan dibatalkan. Validasi spasi pada pemohon dan subtugas memakai pesan di bawah kolom. Pengujian browser menggunakan profil sementara.

## Editor bersama dan filter

Panel Daftar menyediakan editDialog untuk Kanban dan Kalender. Simpan subtugas bersama pekerjaan. Gunakan setOrderStatus untuk membersihkan waktu selesai ketika status dibuka kembali dan editedDeadline untuk menjaga jam tenggat. Seleksi massal dibatasi ke hasil filter.

## Audit tampilan dan integritas data · Codex

orders.js berbagi aturan keterlambatan, validasi judul edit, reset filter, dan batas pengingat tujuh hari. app.js mencatat awal unduhan JSON di localStorage per profil dan mode, bukan hasil penulisan ke disk. Jumlah per lembar Excel ada di A1. Antarmuka memakai bahasa Indonesia dengan nama delapan status tetap. Uji Chrome mencakup reset, duplikat, tenggat, cadangan, dan lebar 320, 375, 768 dan 1366 piksel. Lihat test/order-views.test.js dan test/standalone.test.js.

## Hapus semua

Settings menampilkan jumlah pekerjaan dan aktivitas sebelum reset. app.js meminta HAPUS dan konfirmasi, membatalkan jika data berubah serta menyimpan cadangan internal dalam transaksi yang sama. Uji Chrome dengan data sementara mencakup batal, input salah, hapus, refresh dan impor ulang JSON.

## Excel per status

workOrderReport di app.js memisahkan delapan status mengikuti urutan Kanban. Waiting Brief menjadi nama sheet karena Excel melarang garis miring. Header dan filter tersedia walau sheet kosong.

## Settings dan ekspor

Settings hanya menawarkan unduh semua data aktif dan riwayat sebagai JSON, impor JSON serta laporan Excel. Backup folder, pemulihan manual internal dan impor Excel sudah dihapus. Penyimpanan otomatis dan rotasi cadangan internal tetap aktif. Uji Chrome offline membandingkan JSON sebelum dan setelah impor dan membaca kembali hasil XLSX.

## Kanban delapan kolom

Kanban memakai empat kolom per baris di desktop. Koreksi cakupan pengguna. On Hold dan Daily dihapus dari seluruh tampilan, formulir dan filter. Semua tampilan membaca pekerjaan dengan status lama sebagai New Request. Backup lama dan riwayat tetap utuh.

## Judul email dan duplikat

orders.js membersihkan awalan RE, FW dan Fwd bertumpuk di kolom judul List dan Kanban. Koreksi aturan tambah di app.js. Judul identik setelah normalisasi awalan email, kapitalisasi dan spasi diblokir di formulir dan saat submit. Saran judul mirip hanya memberi peringatan merah. Chrome menguji List dan Kanban.

## Kanban dan saran judul

Kartu baru menyimpan createdAt dalam milidetik. Kanban memakai tanggal permintaan untuk data lama dan urutan penambahan saat waktu sama. orders.js membandingkan judul lengkap dengan jarak edit maksimal 1 persen setelah normalisasi. Uji Chrome memeriksa urutan setelah refresh dan warna serta tipografi saran.

## Navigasi tanpa parameter

launch.js menyimpan tab di history.state dan membersihkan parameter view dari tautan web lama. Alamat utama yang dibagikan membuka Work Orders.

## 2026-12-26 · Codex · GitHub Pages

Build menghasilkan index.html statis di root dan Reqord.html portabel. Hanya serve.js menandai storage.js dengan data-storage SQLite. GitHub Pages memakai IndexedDB. launch.js mengalihkan tautan lama ke root dan mempertahankan parameter tampilan. Simulasi Chrome lulus uji tambah, reload dan ekspor XLSX.

## 2026-12-26 · Codex · Pemeriksaan sebelum push

Chrome mereproduksi hilangnya aktivitas tambah setelah edit pertama di Kanban. web/js/app.js menunggu antrean aktivitas sebelum refresh Kanban. test/local-runtime.test.js menguji urutannya. scripts/build-standalone.js dan test/standalone.test.js menyeragamkan akhir baris untuk Windows dan Unix. Reqord.html dibuat ulang. Chrome mempertahankan kedua aktivitas dan 14 tes lulus.


## 2026-12-26 · Codex · Layar kecil, formulir bersama dan izin folder

web/js/launch.js, app.js dan board.js memakai satu addDialog dengan status kolom. web/index.html, summary.js dan interface.css merapikan tampilan kecil. storage.js menyimpan pilihan folder terpisah dari data ekspor. Izin diperiksa saat startup. Izinkan memerlukan klik pengguna. Reqord.html dibangun ulang. README dan CHANGELOG diperbarui. 14 tes lulus termasuk simulasi izin di test/standalone.test.js. Chrome 320 × 568 dengan satu kartu menunjukkan tinggi halaman pas untuk Kanban, Dashboard dan Settings serta modal tambah identik. Preferensi IndexedDB bertahan setelah reload. Dialog izin dan penulisan folder fisik belum diuji.


## 2026-12-26 · Codex · Audit HTML mandiri

web/js/app.js menunda pembuatan JSON hingga ada data dan menjaga salinan nonkosong terakhir. web/css/workspace.css mengatur nama file dan baris tersembunyi. Reqord.html dibangun ulang. test/standalone.test.js mencakup backup simulasi. 13 tes lulus. Chrome offline diuji pada lebar 320, 375 dan 1366 px, termasuk pengujian terpisah untuk sinkronisasi dua tab, ekspor XLSX dan pemulihan. Izin folder nyata belum diuji.

## HTML mandiri

Reqord.html menjadi titik masuk utama. Bangun ulang dengan node scripts/build-standalone.js. Mode file memakai IndexedDB dan mendukung backup JSON ke folder pilihan per sesi tanpa pemindaian. Chrome offline lulus uji tambah, Kanban, reload dan pemulihan. Izin dan penulisan folder disimulasikan.

## Penyimpanan lokal bersama (opsional)

Jalankan node serve.js dengan Node 24. workspace.js menyimpan data dan lima backup lengkap di SQLite. web/js/storage.js hanya membaca profil lama saat migrasi awal atau dalam mode file. Uji browser selalu memakai REQORD_DATA_DIR sementara.

## Audit konfigurasi, data dan konsistensi

serve.js memakai CSP lokal dan header privasi. Penggantian data memaksa backup pekerjaan dan menunggu transaksi penyimpanan sebelum menampilkan hasil. Backup otomatis baru mencakup riwayat. List dan Kanban memakai konfirmasi hapus dan tombol Undo selama lima detik.

Uji Chrome pada server sementara dengan 12 pekerjaan contoh meliputi batal impor, ekspor dan impor JSON/XLSX, pemulihan backup, refresh, hapus dan Undo pada dua tampilan. Pemeriksaan lebar dilakukan pada 15 ukuran dari 320 hingga 1920 piksel. Data asli pengguna tidak dipakai.

Fokus keyboard memakai aturan bersama di web/css/interface.css. Pemeriksaan Chrome dengan Tab mencakup navigasi, formulir, kalender, monitor, dashboard, riwayat dan pengaturan.

## Tampilan kartu Kanban

Kartu menampilkan judul maksimal dua baris, nama requestor dan deadline lokal. Tanggal masuk tersedia di editor. Tombol tambah berada di header dan seluruh kolom menerima drag-and-drop. Chrome desktop dan ponsel diuji dengan judul panjang, dua requestor dan lebih dari lima kartu.

## Prioritas dan riwayat

Garis kiri Kanban sekarang menandai prioritas. Nama tetap berwarna per requestor. web/js/orders.js memuat empat prioritas dan perhitungan deadline tiga hari kalender. Riwayat menampilkan 10 aktivitas per halaman tanpa membuang data. Chrome diuji dengan empat warna, Urgent setelah refresh, deadline lintas tahun, perubahan manual, dan dua halaman riwayat.

## Tampilan bersama

web/css/interface.css dimuat terakhir di setiap panel. Aturan formulir List dan Kanban memakai grid dan ukuran bersama. Audit Chrome memeriksa ukuran aktual pada desktop dan ponsel serta lebar konten di 15 ukuran layar. Tanggal masuk tanpa jam kini juga tampil pada editor List.

## Kanban per status

Tanpa pengelompokan requestor. Warna dibagi lewat web/js/orders.js. Garis memakai warna requestor pertama. ResizeObserver mengukur lima kartu pertama per status dan tombol tambah berada di luar area gulir. Uji Chrome pada 12 data sementara memeriksa kolom 7 dan 5 kartu, rekomendasi judul dan nama kedua, edit, pembatalan dan konfirmasi hapus, serta isi setelah refresh.

## 2026-12-25 - Identitas, Kanban dan IndexedDB

Header memakai reqord-home dengan favicon.svg agar aturan brand lama tidak mengubah tampilannya. Kanban menampilkan requestor sekali per grup dengan kartu reguler dan tanggal masuk serta deadline.

web/js/storage.js membuka IndexedDB reqord/workspace sebelum aktivasi panel. Migrasi awal menyalin data lokal dan backup tanpa menghapus localStorage. Perubahan antar-tab memakai BroadcastChannel, pemeriksaan revisi dan pembacaan ulang saat fokus. Jika database gagal dibuka, aplikasi menampilkan peringatan.

Uji Chrome dengan profil sementara dan 12 pekerjaan contoh memverifikasi migrasi, edit kartu, tanggal lama, sinkronisasi dua tab dan hasil setelah refresh. Uji file lokal memverifikasi data dan ukuran logo yang konsisten pada tujuh tampilan desktop.

## 2026-12-25 - Work Orders dan Calendar

Work Orders menggabungkan List dan Kanban dengan kontrol yang sama dan state filter dalam web/js/orders.js. URL view=board tetap membuka Kanban. Calendar menggunakan panel aplikasi beserta dialog edit dan membaca deadline lokal tanpa filter List. Settings membuka Data & backup. Aset kedua skrip baru terdaftar di serve.js.

Validasi mencakup tujuh tes Node, Chrome lokal dan server HTTP, perpindahan filter, reset, pengeditan deadline lintas bulan serta pemeriksaan lebar 320 sampai 1920 px.

## 2026-12-25 - Tampilan daftar work order

Perubahan di web/css/workspace.css dan web/css/navigation.css mempertahankan palet matcha. web/js/app.js membedakan data kosong dari hasil kosong dan mempertahankan urutan saat filter dihapus. Chrome lokal diuji pada lebar 360 dan 1280 px untuk enam tab, termasuk penambahan dan reset pencarian pada daftar.

## 2026-12-25 - Codex GPT-6, tab lokal

Versi tabs-preview karena akses tulis web asli ditolak. launch.js menyimpan panel dan memuat ulang data saat aktif. app, board, public dan summary memakai selector lokal. CSS navigasi dan workspace, tes serta README diperbarui. Lima suite Node lulus. Enam tab dan pencarian diuji di browser.

## 2026-12-25 - Codex GPT-6, menu lokal

Perubahan web/index.html, web/js/app.js, web/css/workspace.css dan serve.js mengganti dropdown, dialog riwayat dan pengelolaan backup. README dan tes diperbarui. Uji Node mencakup Escape, pencarian, paginasi dan status tombol pemulihan. Chrome headless timeout sehingga tampilan belum diverifikasi langsung.

## 2026-12-25 - Codex GPT-6, penataan folder

Halaman dan aset pindah ke web/ dengan subfolder js, css dan vendor. Dokumentasi pindah ke docs/. Server, referensi HTML, tes, README dan AGENT.md mengikuti struktur baru. Jalankan node serve.js dari root. URL halaman dan kunci penyimpanan tetap sama. Folder requests/ dan scripts/ tidak dipindahkan. Lima suite Node lulus, termasuk pemeriksaan jalur aset lokal dan pembatasan akses server.

Dokumen ini menyimpan konteks kerja yang perlu diketahui oleh AI agent berikutnya, terutama saat model AI diganti. Catatan di sini harus ringkas, faktual, dan diperbarui setelah pekerjaan yang bermakna.

## 2026-12-25 - Codex GPT-6

REQORD v0.7.0 menggunakan penyimpanan browser saja atas permintaan pengguna. app.js, index.html, login.html, board.js/html, public.js/html, summary.js/html memakai data lokal tanpa autentikasi dan layanan eksternal. Kunci work order dipertahankan. Board Kanban sebelumnya belum dilacak Git dan kini memakai sepuluh status. SheetJS lokal 0.18.5 dan xlsx.LICENSE dipakai karena CDN 0.20.3 tidak dapat diakses. Gunakan file tepercaya. Pembersihan lanjutan menghapus cache dan backend lama yang terlacak. Data requests dan dua skrip migrasi lokal yang belum terlacak dipertahankan, diabaikan Git dan tidak disajikan oleh serve.js. Gunakan node serve.js pada port 5501. Tidak ada pemindahan data cloud otomatis.

README, CHANGELOG dan test/ diperbarui. Empat suite Node mencakup simulasi DOM, storage, backup dan XLSX. Chrome dan Edge headless gagal dimulai di sandbox sehingga tampilan dan drag-and-drop belum diverifikasi langsung. Catatan di bawah ini bersifat historis.

## Project Snapshot

- Nama aplikasi: `reqord`.
- Creator: Budi Indra Ilham, LinkedIn: https://www.linkedin.com/in/budife/.
- Header menu memakai label `History & Activity` untuk profile maker, changelog, dan history.
- Lokasi kerja: root repository.
- Kondisi awal: repository kosong dan belum memiliki implementasi aplikasi.
- Dokumentasi dasar yang tersedia: `AGENT.md`, `README.md`, `STYLE.md`, dan `CHANGELOG.md`.
- Roadmap produk tersedia di `ROADMAP.md`.
- Test, lint, dan build: belum tersedia atau belum terdeteksi.

## Current State

- 2026-11-26: Fitur subitem dihapus dari UI, event handler, CSS, dan payload sync. Data lama di kolom Supabase `subitems` sengaja tidak dihapus.
- Produk: reqord adalah work order tracker **manual** (tanpa scan folder) dengan **10 panel status** (satu tabel per status) berisi semua work order + daily task.
- Input: manual lewat tombol `+ Tambah` (modal Title + Requestor + Priority) → masuk dengan status `new_request`. Fitur Scan Folder & Refresh sudah dihapus (2026-11-13) supaya data benar-benar tertrack.
- Status baku berurutan: `new_request` (New Request), `waiting_brief` (Waiting Brief / Working Files), `working` (Working), `draft_preview` (1st Draft), `revision` (In Revision), `preview` (Preview), `done` (Done), `on_hold` (On Hold), `cancelled` (Cancelled), `daily` (Daily). Nilai lama `approved` dinormalisasi menjadi `done`; status SQL tetap gunakan key internal yang sama.
- Edit: tombol ✎ membuka modal Work order details; catatan dapat diedit di sana.
- Search title/requestor, filter priority/sort/bulan/requestor.
- Deadline: default 3 hari dari tanggal request, bisa diedit di modal Work order details. Estimasi durasi (`Est.`) dihapus.
- Persist: localStorage (`reqord-request-work-orders`) + sync ke Supabase **manual** lewat tombol "Sync to Cloud" (status: Ada perubahan · belum disinkron → Menyinkron… n/N → Tersinkron). Bulk upsert chunk 50 + snapshot diff. IndexedDB folder handle dihapus.
- Auth: login username + kode (Supabase Auth, email `<username>@reqord.com`; akun lama `<username>@gmail.com` masih dicoba sebagai fallback); tombol Logout/Ganti Password/Settings di header.
- Public board: `public.html` read-only (single list + filter status + show more 20/halaman), realtime.
- Aksi massal: centang di kolom Title atau "Pilih semua" → bulk bar (ubah status / hapus).
- Export/Import JSON + Excel (XLSX) di Settings dialog.
- Activity: catat username (`user`) + requestor + date.
- Show more: tiap panel status tampil 20 item dulu, tombol "Show more (N lagi)".
- Versi: v0.6.6.
- Stack: vanilla JS + HTML + CSS (no build), CDN Supabase JS + SheetJS (XLSX).
- Browser: Chromium.

## Handoff Log

### 2026-12-08 (Registrasi mandiri memakai kode undangan)

- Permintaan: user mendaftar sendiri; admin hanya membagikan kode invitation.
- Keputusan: invitation sekali pakai dengan role dari kode; kode divalidasi dan diklaim server-side, akun dibuat Edge Function via `service_role`, `signUp` klien tetap dilarang. Rate limit atomik melalui RPC Postgres, 10 percobaan / 10 menit per IP hash.
- Perubahan: `migration-14-invites.sql` + `supabase/migrations/20261208160000_reqord_invites.sql`; `admin-users` menambah action `register`, `invite-create`, `invite-list`, `invite-delete`; `app.js` pendaftaran mandiri dan tab Admin memakai function; `index.html` dialog daftar/link, `login.html` arah daftar; README/CHANGELOG/MEMORY diperbarui. Versi `v0.6.6`, cache-buster `app.js?v=118`.
- Validasi: `node --experimental-strip-types --check supabase/functions/admin-users/index.ts` lulus; `node test/app-smoke.test.js` lulus (`REQORD smoke checks passed (v0.6.6)`). Deploy/migration/flow auth live belum diverifikasi.


### 2026-12-08 (Manajemen akun: admin buat akun, sistem generate kode)

- Permintaan: admin bisa membuat akun user dari tab Admin (username + role), kode dibuat sistem dan dipakai sebagai password, daftar akun menampilkan username + kode + role dengan aksi Salin/Reset/Hapus.
- Keputusan: kode disimpan plaintext di tabel `public.reqord_accounts` (RLS: hanya admin boleh SELECT; tidak ada policy INSERT/UPDATE/DELETE) supaya admin bisa membagikan ulang; trade-off disetujui user.
- Perubahan: `migration-13-accounts.sql` baru (tabel + RLS), `supabase/config.toml` (`verify_jwt=false` untuk `admin-users`), `supabase/functions/admin-users/index.ts` baru (Edge Function, verifikasi caller `app_metadata.role === 'admin'` sebelum memakai `SUPABASE_SERVICE_ROLE_KEY`; action `list`/`create`/`reset`/`delete`; kode `RQ-` + 8 char dari `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`), `app.js` (`LEGACY_EMAIL_DOMAIN`, `emailForUsername`, `signInWithUsername`, `sbAdminUsers` via `functions.invoke`, `loadAndShowAccounts`, `renderAccountsList`), `login.html` (login lewat `signInWithUsername`, key localStorage disamakan jadi `reqord-username`), `index.html` (section Akun di tab Admin, `styles.css?v=137`, `app.js?v=117`, footer v0.6.5), `styles.css` (style daftar akun), `test/app-smoke.test.js` (assert akun + cache-buster), `README.md`.
- Bug diperbaiki: email login tidak konsisten (`@reqord.com` di `login.html` vs `@gmail.com` di `app.js`); `login.html` menyimpan `reqord-user-name` sementara `app.js` membaca `reqord-username`.
- Status: SUDAH di-deploy 2026-12-08. Migration `20261208120000_reqord_accounts` (dari `migration-13-accounts.sql`) diterapkan ke project `htyfykkurammflwefxgw` lewat `supabase db push`; fungsi `admin-users` dideploy 2x (v1 lalu v2 setelah hardening). Frontend commit `dda26d0`/`5dbd06a`/`3859691` sudah di `origin/main`, Pages menyajikan `v0.6.5`, `styles.css?v=137`, `app.js?v=117`.
- Terverifikasi live: tabel `reqord_accounts` ada (`GET /rest/v1/reqord_accounts?select=username,role` → `200 []` untuk anon, RLS sembunyikan baris); fungsi `admin-users` anon/no-auth untuk semua action → `401 {"error":"unauthorized"}`.
- Belum terverifikasi (butuh kode akun asli): login admin, `list/create/reset/delete` sukses, penolakan non-admin (`403`), login akun lama `@gmail.com`.
- Hardening v2: `generateCode()` pakai `crypto.getRandomValues` (byte % 32 tanpa bias, bukan `Math.random`), `create` menolak username yang sudah ada di Auth (termasuk domain lama) dengan `409 username_taken`, `findAuthUser` baca `listUsers` sekali, `create` rollback `deleteUser` bila upsert ledger gagal, `reset` mengembalikan kode baru dengan pesan eksplisit bila ledger gagal.

### 2026-12-07 (Badge Note hanya untuk admin)

- Permintaan: sembunyikan `title-meta-badge note-badge` dari pengguna belum login.
- Perubahan: `app.js` hanya merender badge bila `noteText && canEdit`; `styles.css` juga menyembunyikan `.note-badge` pada `body:not(.is-admin)`. Cache-buster `styles.css?v=136`, `app.js?v=115`.
- Validasi: smoke test menegaskan badge hanya dirender dengan `canEdit` dan CSS tamu menyembunyikan `.note-badge`; semua suite test lulus. Browser lokal 127.0.0.1:8124 (tamu, storage kosong): 46 baris, 2 item punya note, badge Note = 0. Admin (`isAdmin = true`): 2 badge tampil (`display:flex`), klik membuka `#noteDialog` dengan tombol Edit tampil. Produksi `https://budife.github.io/reqord/` setelah push: `styles.css?v=136`, `app.js?v=115`, badge Note 0 untuk tamu; row-check `disabled` + wrapper `display:none`, bulk-bar `hidden`.
- Status: commit `146f544`, sudah di-push ke `origin/main` dan terverifikasi di produksi.

### 2026-12-07 (Gate mutasi: tamu tidak bisa edit/hapus/import tanpa login)

- Agent/model: Hermes Agent.
- Permintaan: tutup celah note (dan jalur mutasi lain) yang bisa dibuka/diubah tanpa login; sinkronkan guard UI dengan RLS Supabase.
- Temuan: `app.js` hanya memberi `disabled` pada sebagian kontrol; badge Note, row-check, dan jalur dialog Edit/Note/Delete/bulk/import tidak dicek. `saveItems()` menulis localStorage tanpa cek, dan `isAdmin` awal dibaca dari `localStorage` (nilai klien, bisa dipalsukan). Efek: perubahan tamu hanya tersimpan lokal lalu hilang saat storage dibersihkan; RLS tetap menolak tulis cloud untuk anon.
- Perubahan: `app.js` menambah `canMutate()` (gate tunggal, toast "Login sebagai admin untuk mengubah data") dan memasangnya di `saveItems`, `openEditDialog`, submit `#editForm`, `#deleteFromEditButton`, `confirmDeleteButton`, tombol undo `#toast`, delegate `.table-stack` (take/complete/revision/delete), `applyBulkChange`, `deleteBulk`, `applyInlineChange`, `doImportJson`/`doImportExcel` beserta listener `change` file input, `settingsRestoreBackup`, generate/hapus kode invite, dan `loadAndShowInviteCodes`. `#addWorkOrderButton` membuka `#loginDialog` bila belum login. `isAdmin` kini `false` sampai `auth.getUser()`/`onAuthStateChange` mengonfirmasi `app_metadata.role === 'admin'`; `SIGNED_OUT` mereset flag. `index.html` menambah kelas `admin-only` pada `#editNoteButton` dan `#deleteFromEditButton`. `styles.css` menambah `body:not(.is-admin)` untuk menyembunyikan `.row-check-wrap`, `.group-check-wrap`, dan `.bulk-bar`. Cache-buster: `styles.css?v=135`, `app.js?v=114`.
- Validasi: `node --check app.js` lulus; `node test/app-smoke.test.js`, `test/backup-recovery.test.js`, `test/workbook-utils.test.js` lulus. Smoke test ditambah 21 assertion regresi guard; red-green dibuktikan dengan mencabut guard `applyInlineChange`/`saveItems` → test gagal, lalu dipasang kembali → test lulus. Verifikasi browser lokal 127.0.0.1:8123 (tamu, storage kosong, tanpa sesi): 46 row-check `disabled` + `.row-check-wrap` dan `.bulk-bar` `display:none`, klik Note membuka dialog tanpa tombol Edit (`#editNoteButton` display none), `openEditDialog(id)`/`saveItems()`/`applyInlineChange(...)` tidak mengubah localStorage dan status item, toast "Login sebagai admin untuk mengubah data". Uji admin (`isAdmin = true`): checkbox aktif, `.group-check-wrap` flex, tombol Edit Note tampil, `saveItems()` menulis, dialog Edit terbuka.
- Status: commit `fe7fb50`; push ke `origin/main` belum dijalankan.

### 2026-11-29 (Desktop sticky layout and requestor truncation)

- Permintaan: desktop table tidak overflow; sticky topbar/toolbar solid dan menutup row saat scroll; REQUESTOR tetap pill ringkas di mobile.
- Perubahan: `styles.css`/`public.css` memberi topbar z-index 50 + toolbar z-index 40 dengan `var(--bg)` solid tanpa blur; tabel desktop fixed-width dengan kolom muat viewport; pill desktop max 145px ellipsis + title. `app.js`, `public.js`, `summary.js` memberi title termasuk Unknown. Cache-buster styles 134, public.css 23, app 113, public.js 14, summary 21.
- Validasi: browser index/Board desktop 1280px: fixed table, scroll width = client width, pill 145px ellipsis; mobile 360px: pill tetap flex 141px tanpa page overflow. Smoke test, syntax check, dan `git diff --check` lulus. Browser daemon macet saat verifikasi sticky setelah scroll.
- Status: belum commit/push.

### 2026-11-29 (Unique requestor pill colors)

- Agent/model: Hermes Agent.
- Permintaan: warna pill REQUESTOR tidak boleh sama.
- Temuan: generator hash + palette 15 warna lama memberi lima warna duplikat pada 14 requestor aktif, termasuk Fathila KEOLA/Mei dan Mba Nina/Rattri.
- Perubahan: `app.js`, `public.js`, dan `summary.js` membangun mapping HSL unik dari seluruh nama requestor, memakai probing hue bila hash sama, lalu sinkron sebelum render. Cache-buster: `app.js?v=112`, `public.js?v=13`, `summary.js?v=20`. Smoke test dan `CHANGELOG.md` diperbarui.
- Validasi: syntax checks + smoke test lulus; browser local memastikan duplicate colors = 0 pada index (14 nama), public Board (11 nama), dan Summary (19 nama).
- Status: commit `160359e` sudah dibuat dan di-push ke `origin/main`.

### 2026-11-28 (Move History & Activity into profile dropdown)

- Agent/model: Hermes Agent.
- Permintaan: pindahkan elemen `class="profile-trigger activity-trigger"` ke dalam dropdown profile.
- Perubahan: `index.html` memindahkan `#activityButton` dari topbar ke `#userMenuDropdown`; `app.js` memakai listener guarded, menutup dropdown sebelum membuka activity panel; `styles.css` menyamakan item dropdown sebagai flex dengan ikon. Ikon profile, Login, Settings, dan Logout ditambahkan. Cache-buster: `styles.css?v=133`, `app.js?v=111`. `CHANGELOG.md` diperbarui.
- Validasi: `node --check app.js`, `node test/app-smoke.test.js`, `git diff --check`, browser desktop/mobile. Browser membuktikan `#activityButton.parentElement.id === userMenuDropdown`, topbar hanya memuat `userMenu`, klik activity membuka panel dan menutup dropdown, mobile 360px tanpa overflow.
- Status: commit dan push menunggu.

### 2026-11-28 (Mobile compact toolbar and card layout)

- Agent/model: Hermes Agent.
- Permintaan: pada viewport `<768px`, toolbar sticky harus tipis berisi search + Filter; filter dibuka lewat panel, requestor pill tidak melar, judul panjang wrap, dropdown ellipsis, tombol akun tidak terpotong.
- Perubahan: `index.html` dan `public.html` menambah tombol/panel filter; `app.js` dan `public.js` mengatur buka/tutup panel serta badge jumlah filter aktif; `styles.css` dan `public.css` menambah breakpoint `<768px`, card full-width, `requestor-pill-list`, wrapping judul, truncate select, dan min-width akun. Cache-buster: `styles.css?v=131`, `app.js?v=110`, `public.css?v=22`, `public.js?v=12`. `CHANGELOG.md` diperbarui.
- Validasi: `node --check app.js`, `node --check public.js`, `git diff --check`, dan `node test/app-smoke.test.js` lulus. Browser local pada 360/480/767/768/1024: tanpa page overflow; mobile filter default tertutup dan terbuka saat tombol diklik; badge filter aktif tampil; title `white-space: normal`/`overflow-wrap: anywhere`; requestor pill `inline-flex` mengikuti isi. Commit dan push belum dijalankan.
- Follow-up: commit dan push perubahan ini.

### 2026-11-28 (Intro sync indicator and toolbar space)

- Agent/model: Hermes Agent.
- Permintaan: pindahkan counter `N of N` dan status sinkronisasi dari ujung toolbar ke intro, menggantikan badge Siap di sebelah kiri `+ Tambah`; kosongkan toolbar agar search dan lima filter lega.
- Perubahan: `index.html` menempatkan `#introStatus`, `#resultCount`, dan `#saveState` bersama tombol aksi intro; toolbar hanya search/filter. `app.js` mengarahkan sink-dot dan dirty state ke `#introStatus`. `styles.css` menambah status ringkas nowrap dengan separator tipis dan responsif; cache-buster menjadi `styles.css?v=129` dan `app.js?v=109`. Smoke test dan `CHANGELOG.md` diperbarui.
- Keputusan: status file impor lama tidak lagi ditampilkan sebagai badge; nama file tetap tersedia pada title indikator. Counter dan status sync tetap memakai ID asli, sehingga pembaruan data/sinkronisasi tidak berubah.
- Validasi: `node --check app.js test/app-smoke.test.js`, smoke test, dan `git diff --check` lulus. Chromium desktop 1280px: toolbar satu baris (search 267px + lima filter), tanpa counter/status; intro memuat `98 of 98` dan `Tersinkron · baru saja` di kiri `+ Tambah`. Mobile 360px: tanpa overflow horizontal.
- Blocker/follow-up: belum ada.

### 2026-11-28 (Priority hierarchy and search icon)

- Agent/model: Hermes Agent.
- Permintaan: rapikan trigger dan lebar kolom PRIORITY, konsistenkan warna High/Normal/Low di tabel, dropdown, modal, dan Board; kembalikan ikon search ke dalam kotak input.
- Perubahan: `app.js` menandai wrapper priority dan menyinkronkan `data-tone` select Priority modal; `styles.css` membuat trigger inline pill berukuran isi, proporsi desktop 30/13/18/10/16/13 dengan ruang kanan Priority 22px, dot High `#ef4444`, Normal `#94a3b8`, Low `#38bdf8`, serta style menu dan modal; `public.css` menambahkan dot/tone sama pada pill Board; `index.html`/`public.html` memakai SVG search di wrapper relative; cache-buster `styles.css?v=128`, `app.js?v=108`, `public.css?v=20`. `summary.html`, `CHANGELOG.md`, dan smoke test diperbarui.
- Keputusan: kolom tabel fixed-layout memakai share 10% agar benar-benar terwujud sekitar 118px pada tabel 1178px; deklarasi `115px` sebelumnya dialokasikan ulang browser karena width kolom lain berbasis persen.
- Validasi: `node --check app.js public.js summary.js test/app-smoke.test.js`, `node test/app-smoke.test.js` lulus. Chromium desktop memuat `styles.css?v=128`: header/body Priority sama-sama 118px, trigger 70.8px, ruang 35px sebelum Request date; ikon search seluruhnya di dalam box dan input padding-left 36px. Menu Priority ditampilkan dari `BODY` dengan High `rgb(239,68,68)`/merah semibold, Normal slate medium, Low sky/slate normal. Modal High terverifikasi merah semibold + dot.
- Blocker/follow-up: belum ada.

### 2026-11-28 (Focus and suggestion density)

- Permintaan: hilangkan ring fokus tebal di dialog Tambah/Edit dan batasi panel suggestion agar tidak meluber bawah modal.
- Perubahan: `styles.css` menetapkan focus input/select/textarea Add/Edit sebagai satu border `#4c763b` tanpa outline atau shadow; suggestion Title/Requestor/Team sekarang `max-height:7rem`, scrollable, padding panel 4px, item 6px 12px/14px. Search utama/public juga tanpa focus shadow. Cache-buster `styles.css?v=126`, `public.css?v=19`; smoke assertion diperbarui.
- Validasi: browser desktop memverifikasi focus aktif satu border `1px solid rgb(76, 118, 59)`, tanpa shadow/outline; panel suggestion 112px, `overflow-y:auto`, item 6px 12px/14px, dan seluruh panel Add/Edit berada di dalam batas dialog.

### 2026-11-28 (Single-border input cleanup)

- Permintaan: hilangkan double border pada Title, Requestor, Team, search bar, dan semua field modal Tambah/Edit.
- Perubahan: `styles.css` dan `public.css` menetralkan wrapper `.field-input-wrap`, `.title-input-wrap`, `.requestor-field`, `.search-wrap` menjadi positioning/container tanpa visual chrome; border, radius, dan focus ring dipindah/ditetapkan pada native input/select/textarea. Cache-buster `styles.css?v=124`, `public.css?v=18`. Smoke test ditambah untuk aturan wrapper/native control.
- Validasi: browser lokal memeriksa semua wrapper autocomplete border 0, shadow none, background transparent, padding 0; native controls satu border 1px/radius 4px. `node --check` lulus. Smoke test perlu mengikuti cache-buster baru.

### 2026-11-28 (Compact Add/Edit work order modals)

- Permintaan: samakan proporsi Tambah/Edit, grid 2 kolom, Edit tambah kontrol Priority, compact note, footer Delete+Cancel+Save sejajar, suggestion tetap floating.
- Perubahan: `index.html` — Add/Edit form grid 2 kolom; Edit punya Status+Priority; Edit footer satu baris; note rows=2. `app.js` — load/save priority pada edit, masuk perbandingan changed. `styles.css` — kedua dialog max 576px, spacing compact, full-width Title/note, dropdown suggestions absolute z-50, mobile controls dan footer dipadatkan. CSS cache-buster `styles.css?v=123`; smoke assertions dan `CHANGELOG.md` diperbarui.
- Validasi: `node --check app.js`, `node test/app-smoke.test.js`, `git diff --check` lulus. Browser: Add 576×360 desktop; Edit 576×530, semua field lengkap di viewport 900px; mobile 336×538 di viewport 360×800, tidak overflow; footer text/button masing-masing tidak terpotong, Hapus request + Batal + Simpan perubahan satu baris. Priority test normal→high tersimpan dan nilai terbaca kembali saat modal dibuka ulang. Suggestions absolute z-index 50; tidak menggeser Team row.

### 2026-11-28 (Sticky layout corrected)

- Permintaan: kembalikan aksi ke sisi kanan intro dan pastikan toolbar hanya berisi search, filter, status; sticky berlaku tanpa mengubah layout, container align.
- Perubahan: aksi utama `index.html` serta status/navigasi `public.html` berada lagi di `.intro-actions`; toolbar tak memuat aksi. Aturan sticky scoped ke shell page masing-masing, `topbar z-index:40`, toolbar `z-index:30` dengan offset 78px desktop/64px mobile. Toolbar tidak lagi memakai negative margin; shell dan toolbar mengekalkan container max-width/padding yang sama. Cache-buster index `styles.css?v=120`, public `public.css?v=16`. Smoke tests memvalidasi penempatan dan scoped CSS.
- Validasi: `node --check public.js app.js summary.js`, smoke test, `git diff --check`, dan browser viewport desktop/390px perlu dijalankan untuk perubahan koreksi ini.

### 2026-11-28 (Public board title wrap)

- Permintaan: kolom TITLE pada `public.html` harus menampilkan judul panjang penuh tanpa truncate, seluruh sel sejajar di atas, dan tipografi konsisten dengan halaman utama.
- Perubahan: `public.css` menghapus overflow/ellipsis/nowrap dari `td`, menetapkan TITLE 34% dengan `min-width:260px`, wrap `anywhere`, 14px/600 slate; tabel minimum 780px agar kolom tidak menyusut di ponsel. Semua `td` dan `th` align-top. Header 11px/700 uppercase slate; tanggal kini `.date-secondary` 12px/400 muted. `public.js` memberi kelas date semantik. `public.html` cache-buster `public.css?v=14`, `public.js?v=10`. Smoke assertions dan `CHANGELOG.md` diperbarui.
- Validasi: `node --check public.js app.js summary.js`, `node test/app-smoke.test.js`, `git diff --check` lulus. Browser fixture desktop dan 390px: `whiteSpace:normal`, `textOverflow:clip`, teks lengkap, TITLE 265px, semua sel top-aligned, header/body lebar cocok, tidak ada page overflow.

### 2026-11-25 (Team suggestions + HSL colors)

- Agent/model: Hermes Agent (tencent/hy4-flash:free).
- Permintaan (klarifikasi): SQL sudah dijalankan user; team belum berwarna karena belum ada data. User ingin TEAM bisa diisi bebas dengan suggestion, warna bebas tapi nama yang sama harus warna sama, dan tidak terikat palet tetap yang saya sebut.
- Perubahan: `app.js` — `getTeamPalette()` kini hash nama → hue HSL (text 48%/32%, bg 60%/95%, border 32%/82%), jadi nama sama = warna sama dan nama beda = warna beda. Tambah `teams()` + `renderTeamSuggestions()`; listener input/click/focus-blur/click-outside untuk `teamSuggestions` dan `editTeamSuggestions`. `index.html` — suggestion div + spacer pada field Team di dialog Tambah/Edit, placeholder "bebas diisi", cache-buster `app.js?v=101`. `test/app-smoke.test.js` assertions baru; `CHANGELOG.md` diperbarui.
- Validasi: Chromium — input Team "M" memunculkan suggestion `MKT` di dialog Tambah; dialog Edit dengan "MK" juga memunculkan `MKT`; free text "MKT" tersimpan dan badge tampil dengan warna `hsl(86 48% 32%)` / bg `hsl(86 60% 95%)` / border `hsl(86 32% 82%)`. `getTeamPalette('MKT')` identik dua kali; `MKT`, `Creative`, `Tim Acak 123` menghasilkan 3 hue berbeda. `node --check`, 3 test Node, `git diff --check` lolos.
- Catatan: user sudah menjalankan `migration-team.sql` di Supabase; tidak ada perubahan schema lagi dari sisi saya.

### 2026-11-25 (Team persistence fix)

- Agent/model: Hermes Agent (tencent/hy4-flash:free).
- Permintaan: user lapor "teamnya ga kesimpen".
- Root cause: `saveItems()` menyimpan `team` ke localStorage, tetapi `itemToSb()` tidak memasukkan field `team` saat upsert ke Supabase. Setelah reload/cloud merge, `sbRowToItem()` dapat `row.team` kosong → badge hilang.
- Perubahan: `app.js` `itemToSb()` tambah `team: item.team || null`; `sbSyncAll()` dapat fallback menghapus `team` dari chunk bila PostgREST menolak kolom belum ada (mirip fallback `folder_key`). `supabase-schema.sql` tambah `team TEXT`; file baru `migration-team.sql` berisi `ALTER TABLE public.work_orders ADD COLUMN IF NOT EXISTS team TEXT;`. `test/app-smoke.test.js` assertions payload + migrasi + fallback; `CHANGELOG.md` diperbarui.
- Validasi: Chromium — `itemToSb(sample)` menghasilkan key `team: 'MKT'`; edit Team via modal → `localStorage` dan badge menampilkan `Tim Uji`. `node --check`, 3 test Node, `git diff --check` lolos.
- PENTING: migrasi `migration-team.sql` belum dijalankan ke Supabase (butuh persetujuan). Sebelum dijalankan, team tetap hanya tersimpan lokal dan cloud sync fallback akan membuang field team.
- Follow-up "masih error": user masih melihat toast `Sync gagal: ... column team`. Fallback berbasis regex pesan error terbukti tidak cukup, jadi `sbSyncAll()` kini probe `select('team').limit(1)` sekali (`sbHasTeamColumn`) dan membuang `team` dari payload bila kolom belum ada → tidak ada error. Cache-buster `app.js?v=99→100`, `styles.css?v=114→115` agar kode baru termuat di GitHub Pages. `node --check` + 3 test Node lolos.

### 2026-11-25 (Team pill colors)

- Agent/model: Hermes Agent (tencent/hy4-flash:free).
- Permintaan: pill TEAM diberi warna-warna.
- Perubahan: `app.js` — `getTeamPalette(name)` dengan 8 pasangan soft `{text,bg,border}` dan hash deterministik (sama seperti `getRequestorColor`); `renderRow()` menyuntik inline style warna tersebut ke `.team-badge`. `test/app-smoke.test.js` assertion `getTeamPalette`; `CHANGELOG.md` diperbarui. Tidak ada perubahan CSS/HTML.
- Validasi: Chromium 1440px dengan team `MKT, Creative, Finance, MKT, '', Legal` — 4 warna berbeda terpakai, `MKT` identik dua kali (deterministik), team kosong tetap tanpa badge. Computed contoh: MKT slate `rgb(82,101,125)` / bg `rgb(238,241,245)` / border `rgb(203,213,225)`; Creative oranye; Finance amber; Legal biru. Screenshot: pill terbaca, tidak ada clipping. `node --check`, 3 test Node, `git diff --check` lolos.

### 2026-11-25 (Unify metadata under title)

- Agent/model: Hermes Agent (tencent/hy4-flash:free).
- Permintaan: Requestor kembali bersih (hanya badge nama); TEAM dan NOTE jadi outlined pill bulat satu baris di bawah judul bersama tombol edit.
- Perubahan: `app.js` `renderRow()` — Requestor langsung `renderRequestorPills()` tanpa `.requestor-cell`/team sub-label; `.title-content` kini berisi `.title-main` (teks + orphan badge) dan `.title-meta` (team pill, note pill, tombol edit). Note badge memakai kelas `.title-meta-badge.note-badge` dengan `data-note`/`title` dan `data-row-action="note"` (handler lama dipertahankan). `styles.css`: `.title-content{display:block}`, `.title-meta{flex wrap; gap:6px; margin-top:6px}`, `.title-meta-badge` outlined pill `border-radius:999px`, `height:20px`, font 11px, border slate-300, tooltip `::after` dari `data-note` (hover/focus), edit icon radius 999px. `test/app-smoke.test.js` assertions disesuaikan; `CHANGELOG.md` diperbarui.
- Validasi: Chromium 1440px — Requestor cell hanya `<span class="requestor-pill">Budd</span>` (tanpa "MKT"); `.title-meta` children = `[team-badge "MKT", note-badge "Note", title-edit-badge "✎"]`; baris tanpa team/note hanya berisi edit badge. Computed: `display:flex`, `gap:6px`, `margin-top:6px`, `flex-wrap:wrap`, pill radius `999px`, border `rgb(203,213,225)`, font `11px`, tinggi `20px`, edit radius `999px`. Teks judul dan meta keduanya `left:162` (sejajar). Screenshot diverifikasi visual. Note pill pada item asli tetap membuka `#noteDialog` dengan isi benar dan tooltip `content:"menunggu working file"`. `node --check`, 3 test Node, `git diff --check` lolos.

### 2026-11-25 (Drop Team/Note columns)

- Agent/model: Hermes Agent (tencent/hy4-flash:free).
- Permintaan: hapus kolom TEAM dan NOTE, pindahkan info secara kondisional ke Requestor (team sub-label) dan meta TITLE (badge Note + tooltip + klik edit), set ulang proporsi 6 kolom tersisa.
- Perubahan: `index.html` — hapus `<th>Team</th><th>Note</th>` dari 11 header (replace_all). `app.js` `renderRow()` — hapus 2 `<td>`, tambah `.requestor-cell` (pills + `.requestor-team` hanya saat terisi) dan `.title-note-badge` (data-note + title, `data-row-action="note"`, hanya saat note ada); hapus 3 handler mati `.note-cell.has-note`/`.title-cell.has-note`. `renderInlineSubitems()` colSpan disesuaikan jadi header cells + 1 (Actions tidak punya th). `styles.css` — lebar desktop 32/13/14/10/14/12% + Actions 5%, label mobile Requestor/Status/Priority/Date/Deadline digeser, gaya `.requestor-cell`, `.requestor-team`, `.title-note-badge` + tooltip `::after` dari `data-note`. `test/app-smoke.test.js` assertions baru; `CHANGELOG.md` diperbarui.
- Validasi: Chromium 1440px — header 6 kolom, baris 7 cell (Actions tanpa th), lebar `[377,153,165,118,165,141,59]` total 1178px, Title naik dari 20% ke 32%. Team sub-label `Creative` muncul saat terisi dan `null` saat kosong. Note badge hanya muncul saat ada note; klik badge → `#noteDialog` terbuka dengan isi catatan; tombol "Edit catatan" → `#editDialog` terbuka dengan note terisi. Tooltip `::after` berisi `"menunggu working file"`, `display:block` saat focus, screenshot tooltip terlihat tidak terpotong. Sub-item expand masih jalan (colSpan 7). Mobile 390px: dokumen tidak overflow, label Status/Priority/Date/Deadline benar. `node --check`, 3 test Node, `git diff --check` lolos.

### 2026-11-25 (Title cell flex alignment)

- Agent/model: Hermes Agent (tencent/hy4-flash:free).
- Permintaan: judul multi-line jangan menjorok ke bawah checkbox — bungkus checkbox + konten dalam flex items-start gap-3, checkbox mt-0.5 shrink-0, teks + ikon edit dalam wrapper flex-1 min-w-0, dan samakan header th dengan flex items-center gap-3.
- Perubahan: `app.js` `renderRow()` — `.title-cell` kini berisi `.title-cell-inner` (checkbox + `.title-content`); `.title-content` membungkus `.title-text`, orphan badge, dan `.title-edit-badge`. `ensureGroupHeaderChecks()` membungkus isi th pertama dengan `.title-head-inner` + span label. `styles.css`: container flex-start gap 12px, `.row-check{flex:0 0 auto;margin-top:2px}`, `.title-content{flex:1;min-width:0;flex-wrap:wrap;gap:6px}`, header flex center gap 12px, badge margin-left 0. `test/app-smoke.test.js` assertions baru; `CHANGELOG.md` diperbarui.
- Validasi: Chromium 1440px dengan judul 130 karakter — header checkbox left 136 = row checkbox left 136; `marginTop 2px`, `flex 0 0 auto`, `align-items flex-start`, `gap 12px`; 6 baris teks semua `left: 162`, badge edit `left: 162` (sejajar dengan teks, turun ke baris berikutnya). Screenshot diverifikasi visual. `node --check`, 3 test Node, `git diff --check` lolos.
- Catatan: checkbox tetap di dalam sel TITLE (bukan kolom baru) supaya width rules dan label mobile tidak berubah.

### 2026-11-25 (Bulk selection across all status groups)

- Agent/model: Hermes Agent (tencent/hy4-flash:free).
- Permintaan: checkbox seleksi belum muncul — tambahkan master checkbox per header grup, checkbox per baris di kiri judul, bulk action bar, dan pastikan expand sub-item identik di semua grup status.
- Perubahan:
  - `app.js`: `selectedIds` Set; `ensureGroupHeaderChecks()` menyisipkan `.group-check` ke `<th>` pertama tiap `.table-panel`; `renderRow()` menyisipkan `.row-check` di dalam `.title-cell` (mengikuti keputusan lama agar lebar kolom tidak bergeser); `ensureBulkBar()` membuat `#bulkBar` sekali di body; `syncSelectionUI()` menyinkronkan row check, master check (termasuk `indeterminate`), dan visibilitas/count bulk bar. `render()` memanggil ketiganya. Handlers `change` untuk row/group check, `applyBulkChange()`, `deleteBulk()` dengan `confirmModal()`, dan delegasi klik `#bulkApply/#bulkClear/#bulkDelete`. Guard `.row-check` ditambahkan pada title click/keydown agar centang tidak men-toggle sub-item.
  - Perbaikan bug: handler klik-di-luar sub-item dulu memanggil `render()` penuh saat checkbox diklik, membuat elemen terlepas sebelum event `change`-nya jalan — kini cukup `renderInlineSubitems()` (Esc juga). Handler delete sub-item dikembalikan ke event `click` setelah salah terpatch ke `change`.
  - `styles.css`: `.row-check-wrap/.group-check-wrap`, checkbox 14px accent green, `.bulk-bar` fixed bottom-center z-9998 dengan select/button kompak. `test/app-smoke.test.js` assertions baru; `CHANGELOG.md` diperbarui.
- Validasi: Chromium 1440px (admin) — 11 panel, 11 `.group-check`, 54 `.row-check`, bulk bar awalnya hidden. Klik row check → "1 dipilih", bar muncul, sub-item tidak expand. Klik group check → semua baris grup tercentang. Select-all Working + bulk status Done → 3 baris pindah, bar hilang. Bulk priority Low dan bulk delete dengan konfirmasi lolos. Expand sub-item di Waiting Brief → inline row + input fokus (sama seperti New Request). Screenshot checkbox header/baris + bulk bar diverifikasi visual. `node --check`, 3 test Node, `git diff --check` lolos.
- Catatan: checkbox sengaja ditaruh di dalam sel TITLE, bukan kolom baru, supaya nth-child/width rules dan label mobile tidak perlu diubah.

### 2026-11-25 (Remove subitems from edit modal)

- Agent/model: Hermes Agent (tencent/hy4-flash:free).
- Permintaan: subitems di modal edit dihapus karena sudah ada di tabel utama.
- Perubahan: `index.html` — hapus label `#editSubitemField`, `#editSubitemList`, `#editSubitemInput` dari `#editForm`. `app.js` — hapus `renderEditSubitems()`, pemanggilannya di `openEditDialog()`, serta handler `keydown`/`change`/`click` untuk edit subitems. `test/app-smoke.test.js` assertions bahwa elemen/fungsi tersebut tidak ada lagi; `CHANGELOG.md` diperbarui. Dialog `#subitemDialog` standalone sengaja dibiarkan (tidak diminta).
- Validasi: Chromium 1440px (admin) — klik badge edit → `#editDialog.open` true, `#editSubitemList`/`#editSubitemInput` tidak ada, label "Subitems" tidak ada; screenshot modal menunjukkan field Title/Requestor/Request date/Deadline/Catatan saja. Klik teks judul setelah modal ditutup → inline subitem tetap muncul dan input fokus (regression OK). `node --check`, 3 test Node, `git diff --check` lolos.

### 2026-11-25 (Title edit badge)

- Agent/model: Hermes Agent (tencent/hy4-flash:free).
- Permintaan: karena klik TITLE sekarang toggle sub-item, edit jadi tidak bisa diakses dari judul — tambahkan badge edit kecil di ujung setiap title.
- Perubahan: `app.js` `renderRow()` menyisipkan `<button class="title-edit-badge" data-row-action="edit" data-id="...">✎</button>` di akhir `.title-cell` (mengikuti `disabledAttr` untuk viewer). Title click/keydown handlers diberi guard `event.target.closest('.title-edit-badge')` agar badge tidak memicu toggle. Handler `data-row-action="edit"` lama tetap membuka `openEditDialog`. `styles.css`: badge 18×18px, border tipis, radius 4px, warna green-dark, hover soft; `test/app-smoke.test.js` assertions baru; `CHANGELOG.md` diperbarui.
- Validasi: Chromium 1440px (admin) — 54 badge = 54 title, 0 disabled. Klik badge → `#editDialog.open === true`, `.subitem-inline` tetap 0, `aria-expanded` tetap false. Klik teks judul setelah dialog ditutup → inline subitem muncul, edit dialog tidak open. Screenshot badge terlihat rapi di ujung teks tanpa mengganggu wrap. `node --check`, 3 test Node, `git diff --check` lolos.
- Catatan: tombol edit di row-actions tetap ada; badge ini tambahan sesuai permintaan.

### 2026-11-25 (Quick inline sub-item creation)

- Agent/model: Hermes Agent (tencent/hy4-flash:free).
- Permintaan: klik TITLE langsung expand sub-item + input auto-focus; Enter menyimpan dan input baru tetap fokus untuk input beruntun; Esc/klik luar menutup input kosong tanpa menghapus data; checklist menjorok dengan guide line, checkbox coret, hapus saat hover.
- Perubahan:
  - `app.js`: state `expandedSubitemId` + `focusQuickSubitem`. `renderInlineSubitems()` ditulis ulang — hanya merender baris inline untuk item yang expanded, menyisipkan `.quick-subitem-input`, dan men-set `aria-expanded` pada title. Handler click title kini toggle (bukan `openEditDialog`); handler keydown menangani Enter pada input (`saveItems` + `addActivity` + `render` dengan focus flag) dan Escape; handler click untuk `.subitem-inline-delete`; document click menutup editor saat klik di luar `.subitem-inline`/title. Checkbox existing tetap memakai `change` delegate lama.
  - `styles.css`: `.subitem-inline-check`, `.subitem-inline-delete` (opacity 0 → 1 saat hover/focus, selalu 1 di mobile), `.quick-subitem-row`, `.quick-subitem-input` dengan focus garis tipis.
  - `test/app-smoke.test.js` assertions baru; `CHANGELOG.md` diperbarui.
- Validasi: Chromium 1440px (admin) — klik title → 1 `.subitem-inline`, input focus, placeholder `Tambah sub-item...`. Dua Enter berturut-turut menambahkan `Subitem A` + `Subitem B`; input tetap fokus dan kosong setelah tiap Enter. Checkbox `Subitem A` → `textDecorationLine: line-through`, warna muted. Esc → inline baris 0; buka lagi → 4 subitem masih ada. Klik luar → tertutup. Klik delete `Subitem B` → hilang, input kembali fokus. Screenshot panel expanded diverifikasi visual (guide line, checklist, input). `node --check`, 3 test Node, `git diff --check` lolos.
- Catatan: modal edit subitem lama masih ada dan berfungsi; yang diubah hanya akses cepat dari klik title.

### 2026-11-25 (Custom inline dropdowns)

- Agent/model: Hermes Agent (tencent/hy4-flash:free).
- Permintaan: ganti `<select>` native Status/Priority dengan trigger button + floating menu custom, tanpa mengubah alur update data.
- Perubahan:
  - `app.js`: konstanta `STATUS_OPTIONS` (11) & `PRIORITY_OPTIONS` (3); `renderRow()` kini memakai `<button class="custom-trigger status-select status-*">` / `<button class="custom-trigger priority-select priority-*">` dengan `data-custom-trigger`, `data-id`, `data-value`, `aria-haspopup/expanded`. Satu menu `#inlineDropdownMenu` dibuat sekali dan di-append ke `body` (position fixed) supaya tidak terpotong `overflow` tabel. Fungsi `ensureInlineMenu`, `openInlineMenu`, `closeInlineMenu`, `applyInlineChange`; klik opsi, klik luar, Esc, resize, scroll, dan `render()` menutup menu. Handler `change` lama dihapus; logika status-done/completedAt, activity, save, toast dipindah persis ke `applyInlineChange()`.
  - `styles.css`: trigger mempertahankan pill/ghost lama + chevron CSS; menu kartu putih `border-radius:12px`, border slate/80, shadow, padding 6px, z-index 9999, scrollbar tipis; opsi dot warna + check untuk yang aktif + hover `#f1f5f9`.
  - `test/app-smoke.test.js` assertions baru; `CHANGELOG.md` diperbarui.
- Validasi: Chromium 1440px — 0 `<select>` di tabel, 108 trigger, `#inlineDropdownMenu` anak `body` dengan `position:fixed`, `z-index:9999`, bg white, radius 12px, 11 opsi status + check di opsi aktif, dot warna sesuai. Pilih `working` → baris pindah dari New Request ke Working, menu tertutup. Pilih priority `high` → label berubah `Normal` → `High`. Esc dan klik luar menutup menu. Screenshot menu diverifikasi visual (kartu tidak terpotong). `node --check`, 3 test Node, `git diff --check` lolos.
- Catatan: menu di-append ke `body` karena `.table-panel.glass` punya `backdrop-filter` yang membuat containing block; menu di dalam panel berisiko terpotong `overflow` tabel.

### 2026-11-25 (Status pill & priority ghost dropdown)

- Agent/model: Hermes Agent (tencent/hy4-flash:free).
- Permintaan: dropdown Status dan Priority di tabel tidak boleh terlihat seperti kotak putih berborder repetitif; Status = pill soft + chevron, Priority = ghost dropdown + dot warna, keduanya rata kiri dengan header kolom.
- Perubahan: `styles.css` blok `.table-scroll td .status-select/.priority-select` di akhir file — height 28px, border 0, font 12px!important, `appearance:none`; Status `border-radius:999px`, padding `0 26px 0 12px`, chevron SVG di kanan, warna soft per 11 status; Priority `border-radius:6px`, background transparan, dot SVG di kiri (`left 2px`), padding-left 18px, dot abu/oranye/hijau untuk normal/high/low, hover background 10%. Rule lama `.priority-select{margin-left:6px}` kini kalah (margin:0). Tidak ada perubahan markup/JS. `test/app-smoke.test.js` + `CHANGELOG.md` diperbarui.
- Validasi: Chromium 1440px — Status `background rgb(234,243,251)`, `color rgb(59,110,165)`, radius 999px, border 0, chevron ada; Priority background transparan, dot ada, radius 6px, hover halus. Posisi kiri: Status header text 654 = select 654; Priority header text 819 = select 819 (selisih 0). Screenshot 7 status berbeda dicek visual — pill warnanya sesuai, dot priority terbaca. `node --check`, 3 test Node, `git diff --check` lolos.
- Catatan: aplikasi hanya punya 3 nilai priority (high/normal/low) — tidak ada "Urgent", jadi dot merah tidak ditambahkan; Low memakai dot hijau lembut.

### 2026-11-25 (Compact login dialog)

- Agent/model: Hermes Agent (tencent/hy4-flash:free).
- Permintaan: modal Login ("Masuk ke reqord") terlalu lebar dan boros ruang — perkecil ke ~max-w-sm/md, rapatkan padding/gap, proporsi tombol Masuk rapi.
- Perubahan: `styles.css` blok `#loginDialog` (scoped hanya login, register tidak diubah): width `min(420px,calc(100% - 32px))`, head `14px 18px 10px`, form `gap:10px; padding:14px 18px`, label margin 0 + font 12px, input height 36px, actions `12px 18px`, primary `flex:1` (302px) berdampingan dengan secondary 72px, footer font 12px. `test/app-smoke.test.js` ditambah assertions, `CHANGELOG.md` diperbarui.
- Validasi: Chromium 1440px — modal **420×330px** (sebelum **680×408px**); head 74px, form 164px, actions 61px, footer 29px; gap form 10px, padding form 14px 18px; gap antar tombol 8px, tidak ada clipping/overflow (screenshot dicek visual). Mobile 390px — modal 358×342px, left 12/right 370, footer terlihat, dokumen tidak overflow. `node --check`, 3 test Node, `git diff --check` lolos.
- Catatan: stylesheet di-cache oleh browser saat verifikasi pertama; gunakan `Network.setCacheDisabled` + reload saat menguji perubahan CSS lokal.

### 2026-11-25 (Table spacing & deadline badges)

- Agent/model: Hermes Agent (tencent/hy4-flash:free).
- Permintaan: rapikan spacing/lebar kolom tabel request dan format REQUEST DATE + DEADLINE (relative time badge + tanggal DD/MM/YYYY).
- Perubahan:
  - `app.js`: helper `formatShortDate()` dan `formatRequestDate()`; `targetDoneLabel()` kini menghasilkan `.deadline-badge.is-late` (merah, "Terlambat X hari"), `.is-today`/`.is-soon` (oranye, "Hari ini"/"Besok"), atau `.deadline-plain` ("X hari lagi"), plus `.deadline-date` DD/MM/YYYY. Baris tabel memakai `<td class="request-date-cell">`; tooltip deadline pakai `formatShortDate()`.
  - `styles.css`: override desktop (min-width 601) untuk padding 12px di th/td, lebar kolom 20/9/7/8/14/10/14/12/6%, select width 100% + margin-left 6px pada Priority, `white-space:nowrap` pada sel tanggal, scroll horizontal (min-width 1080px) untuk viewport 601–1100px, serta gaya badge.
  - `test/app-smoke.test.js`: assertions fungsional untuk format tanggal dan keempat state deadline; `CHANGELOG.md` diperbarui.
- Validasi: `node --check`, 3 test Node, `git diff --check` lolos. Browser Chromium 1440px: lebar kolom `[236,106,82,94,165,118,165,141,71]`, padding 12px, gap Status→Priority 30px, tanggal `25/11/2026, 13.08` nowrap tanpa overflow, badge `Terlambat 2 hari` (merah) / `Hari ini` / `Besok` (oranye) / `3 hari lagi` (abu) + tanggal DD/MM/YYYY. Screenshot diverifikasi visual. Mobile 390px: tidak ada overflow dokumen; 900px: table-scroll 1080px dengan overflow-x auto.
- Catatan: kolom Note masih memakai ellipsis bawaan (klik untuk lihat catatan penuh) — tidak diubah karena tidak diminta.

### 2026-11-25 (Title column wrap)

- Agent/model: Hermes Agent (tencent/hy4-flash:free).
- Permintaan: kolom Title di tabel New Request jangan di-truncate; judul panjang harus wrap supaya terbaca penuh.
- Perubahan: `styles.css` baris 302-303 — `.title-cell` dari `white-space:nowrap; overflow:hidden; text-overflow:ellipsis` menjadi `white-space:normal; overflow:visible; overflow-wrap:anywhere; word-break:break-word`; `.title-text` ikut di-set wrap. Aturan berlaku global untuk semua panel status, bukan hanya New Request. `CHANGELOG.md` dapat entri Unreleased.
- Validasi: server lokal `http://127.0.0.1:8099/index.html`, browser Chromium — judul 120 karakter di New Request: `whiteSpace:normal`, `textOverflow:clip`, `scrollWidth == clientWidth` (tidak ada overflow horizontal), teks lengkap terbaca. Cek desktop (lebar sel ~155px → wrap ~9 baris) dan mobile 390px (lebar sel ~574px → wrap 2 baris) lolos. `node --check app.js/public.js/summary.js`, tiga test Node, dan `git diff --check` lolos.
- Catatan: keputusan lama di CHANGELOG v0.6.1 ("Title cell 1 baris: truncate dengan ellipsis") dengan sengaja dibatalkan sesuai requirement terbaru user.

### 2026-11-13 (Hapus Scan Folder — manual entry only)

- Agent/model: Hermes Agent.
- Permintaan: hapus Scan Folder & Refresh, takut ada apa-apa; biar manual (Add Work Order) saja supaya benar-benar ter-track. Rework & refactor.
- Perubahan:
  - index.html: tombol `Scan Folder` & `Refresh` dihapus; intro jadi `+ Tambah`, `Sync to Cloud`, `Public board`.
  - app.js: hapus `scanFolderHandle`, `saveFolderHandle`, `restoreFolderHandle`, handler `refreshFolderButton` & `scanFolderButton`, `openDraftDatabase`, `storageDatabase`, `isLoadingWorkbook`; `saveItems()` disederhanakan.
  - test/app-smoke.test.js: assertion `requestPermission` & `'Unknown'` dihapus; tambah assertion `doesNotMatch` untuk scan.
- Validasi: `node --check app.js` OK, smoke test OK, browser — 164 item load, tombol Tambah berfungsi, tidak ada JS error.

### 2026-11-13 (Single-table + 11-status workflow v0.6.0)

- Agent/model: Hermes Agent.
- Permintaan: gabungkan semua tabel jadi satu (Request/Ongoing/Done → single Work orders), redesign status workflow jadi 11 tahap, public board ikut single list + filter status.
- Perubahan:
  - index.html: toolbar ditambah statusFilter dropdown (11 opsi), 6 table panels diganti 1 panel "Work orders".
  - app.js: groups object → 11-status map; tableMap → single tableBody; statusFilter state; normalizeStatus updated untuk 11 nilai; render() filter by statusFilter; renderRow tanpa tombol legacy (take/complete/revision untuk status lama); daily counter + checkbox di Actions; statusFilter change listener; bulkDialog options 11 nilai; default status `new_request` (bukan `list`); scan pakai `new_request`; table-stack change/click handlers untuk status baru; renderInlineSubitems single-table; makeRowsEditable check `new_request`.
  - public.html + public.js: ditulis ulang untuk single list + filter status (search, status filter, month filter), read-only board.
  - styles.css: status pills 11 warna, priority pills, kolom lebar 7 kolom, mobile label Deadline.
  - CHANGELOG.md, release-notes.json, README.md, MEMORY.md diperbarui ke v0.6.0.
  - SQL migration script siap (DROP/CREATE constraint untuk 11 status + update legacy status).
- Blocker: DB check constraint `work_orders_status_check` tolak status baru (error 23514). Perlu jalankan SQL migration setelah deploy app.
- Validasi: server lokal http://localhost:8099 OK, HTML/JS syntax OK.

### 2026-11-12 (Cleanup: fallback auth, tombol hilang, kode mati, versi)

- Agent/model: Hermes Agent.
- Permintaan: user minta lakukan semua temuan audit ("lakukan semuanya").
- Perbaikan: fallback `#codeDialog` diganti login dialog (tidak lagi error); tombol Tambah/Export/Import/Reset dikembalikan; modal Tambah work order (Title + Requestor + Priority + suggestion) ditambahkan; pemisah nama folder disepatkan ke ` - ` dan requestor fallback jadi `Unknown`; kode mati (applyRoleUI, loadDraftItems, centerActionGroups, renderSubitemCells, importReportMessage, loadActivities*, mergeNotesFromWorkbook, downloadTemplate, openSubitemDialog, loadWorkbook, sbSignUp/In/Out, updateAuthUI) dan CDN SheetJS dihapus; versi naik ke v0.5.0; README/MEMORY diperbarui.
- Validasi: `node --check` OK, smoke test OK, sweep responsif 320–1440 tanpa overflow.

### 2026-11-12 (Responsive audit & fixes)

- Permintaan: audit responsif sampai ke akar dan perbaiki.
- Temuan: aturan lebar kolom base menimpa layout mobile (sel tabel jadi 40px), label kolom tertukar, filter toolbar tidak wrap, header aktif overflow di mobile.
- Perbaikan: `width:100%!important` untuk sel di mobile, label kolom dibetulkan, filter wrap, header diperkecil.
- Validasi: sweep 320–1440 → horizontal overflow 0.

### 2026-11-12 (Sync status)

- `#saveState` jadi satu state machine: `Ada perubahan…` → `Menyinkron… n/N` → `Tersinkron · baru saja` (atau `Gagal sinkron` / `Offline`); `renderActiveFile` tidak lagi menimpanya, dot ikut berubah warna.

### 2026-11-12 (Cleanup pass: seed, activity sync, filter, bulk delete)

- Agent/model: Hermes Agent.
- Permintaan: user minta audit "apa lagi yang kurang", lalu minta #1-#5 dikerjakan.
- Perubahan:
  - Hapus seed items — app mulai kosong.
  - `activities` kini disimpan ke localStorage (`reqord-activities`) dan disinkronkan ke Supabase lewat tabel `reqord_meta` (debounce 5 detik).
  - Teks UI era Excel diganti (footer, save state, intro).
  - Filter requestor di toolbar (`#requestorFilter`).
  - Bulk delete via tombol "Hapus" di bulk bar + konfirmasi modal.
- Validasi: `node --check app.js`, smoke test.
- Catatan: diperlukan SQL `reqord_meta` di `supabase-schema.sql` bagian 6 (dijalankan di SQL Editor) agar sinkron activity berfungsi.

### 2026-11-12 (Bulk status change)

- Agent/model: Hermes Agent.
- Permintaan: user ingin pilih banyak work order lalu ganti status sekaligus.
- Perubahan: checkbox `.row-check` di dalam `.title-cell` (khusus admin), tombol "Pilih semua" di toolbar, dan `.bulk-bar` mengambang (pilih status → Terapkan / Batal). Status mengikuti logika inline (done mengisi `completedAt`).
- Validasi: `node --check app.js`, smoke test, uji browser — pilih 3 item → bulk bar muncul (count 3), Batal → bersih, Pilih semua → 152 item, apply "Ongoing request" → item pindah tabel, apply "Request list" → kembali.
- Catatan: checkbox ditaruh di dalam sel Title agar layout kolom tabel (fixed + label mobile) tidak berubah.

### 2026-11-12 (Scan item loss / duplicate IDs)

- Agent/model: Hermes Agent.
- Permintaan: user lapor scan mendeteksi 147 folder tapi hanya 4 yang muncul.
- Penyebab: `normalizeItem()` meng-generate id dengan `Date.now()`. Ratusan item diproses dalam hitungan milidetik → banyak id bentrok. Saat `sbSyncAll()` upsert by id, item saling menimpa di Supabase; realtime `sbLoadItems()` lalu memadatkan list berdasarkan id.
- Perubahan: tambah `generateItemId()` (timestamp + counter + random) dan `repairItemIds()` untuk memperbaiki data lama yang id-nya bentrok; dipanggil saat load dan sebelum merge cloud.
- Validasi: `node --check app.js`, smoke test, simulasi 147 item → 147 id unik, dan repair 1 id → 147 id unik.

### 2026-11-12 (Auth hardening)

- Agent/model: Hermes Agent.
- Permintaan: user melaporkan "invalid email" saat register/login.
- Penyebab: username mengandung spasi/karakter khusus, lalu dijadikan email `<username>@gmail.com`.
- Perubahan: tambah `normalizeUsername()` (lowercase + buang karakter selain `a-z0-9._-`) di login & register; fallback auth scan/sync memakai `userName` (bukan password) sebagai bagian email; placeholder username diperjelas.
- Validasi: `node --check app.js`, smoke test, dan tes `normalizeUsername` via node.
- Catatan: kode invitation tetap `budd-reqord`. Reset password tidak bisa karena email pemakai fake (`@gmail.com`).

### 2026-11-12 (Public view & auto-sync)

- Agent/model: Hermes Agent.
- Permintaan: user ingin login → scan folder → update langsung; plus mode lihat publik (read-only).
- Perubahan: `app.js` `saveItems()` → `debouncedSync()`; `scanFolderHandle()` → `sbSyncAll()`; tambah `public.html`, `public.js`, `public.css`; link "Public board" di `index.html`.
- Validasi: `node --check app.js`, `node --check public.js`, `node test/app-smoke.test.js`.
- Catatan: kolom `note` tidak ditampilkan di publik, tapi API Supabase masih memungkinkan membaca `note` (RLS public SELECT). Pertimbangkan view SQL bila perlu ketat.

### 2026-09-21 (Reload clean reset)

- Permintaan: saat tekan F5, aplikasi harus clean/reset cache dan list kembali kosong.
- Perubahan: localStorage draft dibersihkan saat startup; object store IndexedDB draft di-clear saat database siap; file handle dan activity tidak dipertahankan.
- Risiko yang diterima: perubahan yang belum di-Save hilang saat F5/reload.

### 2026-09-21 (Recent changes maker tab)

- Permintaan: tab maker tidak menampilkan seluruh changelog; gunakan `Recent changes`, sedangkan changelog lengkap tetap di GitHub.
- Perubahan: mengganti tab `Changelog` menjadi `Recent changes` dan menyisakan ringkasan perubahan terbaru di modal maker.
- Aturan lanjutan: setiap fitur/perubahan baru harus menambahkan item ringkas ke daftar Recent changes dan entri lengkap ke `CHANGELOG.md`.
- Versi aplikasi dinaikkan dari `v0.1.0` menjadi `v0.2.0` karena kumpulan fitur baru bersifat additive/non-breaking.

### 2026-09-21 (Repository audit hardening)

- Audit menemukan folder environment `viserys-agent-main/` untracked di workspace; folder tidak dihapus dan tidak di-commit.
- Perubahan: menambahkan `.gitignore` untuk mengecualikan folder tersebut dari repository aplikasi.
- Save helper `writeWorkbookToHandle` sekarang mengembalikan byte count dan melakukan abort saat penulisan gagal.
- Residual risk: browser E2E untuk File System Access dan validasi row import parsial masih membutuhkan runtime browser.
- Checklist E2E terdokumentasi di `test/browser-e2e-checklist.md`; Chrome/Edge tidak tersedia di environment ini.
- Recent changes sekarang membaca `release-notes.json` (ringkasan manusiawi per versi + tanggal) dengan fallback embedded; daftar commit mentah tidak lagi dirender di tab.
- Bundling lokal SheetJS/Font Awesome belum dilakukan karena project belum memiliki package/build pipeline dan asset vendor lokal.
- Estimate field ditambahkan sebagai angka bebas + satuan `minutes`/`jam`; renderer tabel dan modal edit sudah menampilkan value/unit.
- Konsep estimate kemudian diganti: field estimasi awal dihapus; `Done requests` menghitung `Waktu pengerjaan` dari Request date sampai `completedAt`.

### 2026-09-21 (Audit follow-up)

- Audit ulang: syntax check, smoke test, dan diff check lulus.
- Perubahan lokal `index.html` berupa stylesheet Font Awesome yang dibutuhkan oleh icon square-check; perubahan tersebut kemudian dicatat/di-commit agar working tree bersih.
- Residual risk tetap: browser E2E File System Access dan validasi import parsial belum dapat diverifikasi tanpa runtime browser.

### 2026-09-21 (Complete activity audit log)

- Permintaan: History & Activity harus benar-benar lengkap.
- Perubahan: menghapus limit 100 item, mempertahankan detail activity dari workbook, menambahkan kolom `Details`, dan mencatat New, Load, Save, Save as New, edit, status, priority, daily done, delete, serta Undo.
- Validasi: `node --check app.js`, smoke test, dan `git diff --check` dijalankan.

### 2026-09-21 (Daily status column)

- Permintaan: kolom Today dan Selesai hari ini redundant.
- Perubahan: digabung menjadi `Status hari ini` dengan label `Belum dikerjakan hari ini` atau `Sudah selesai hari ini`, plus tanggal sebagai konteks.

### 2026-09-21 (Focus style rule)

- Preferensi UI: semua field focus memakai garis tipis konsisten, tanpa outline/ring tebal atau shadow besar.
- Perubahan: menyamakan focus state dropdown tabel, search, dan input modal edit menjadi outline 1px tanpa box-shadow.

### 2026-09-21 (Automatic daily reset)

- Permintaan: checkbox Daily task harus reset tidak tercentang pada hari berikutnya.
- Perubahan: menambahkan timer pergantian hari yang menghapus `dailyDoneDate`, merender ulang checkbox/strikethrough, dan memperbarui progress harian.

### 2026-09-21 (Daily completion wording)

- Perubahan: label `Done today` diganti menjadi `Selesai hari ini`, dan progress memakai format `X selesai hari ini`.
- Catatan: Recent changes diperbarui dengan commit-commit terbaru.

### 2026-09-21 (XLSX zero-byte safeguard)

- Masalah: proses `createWritable()` dapat men-truncate file sebelum `XLSX.write()` gagal, meninggalkan file 0 byte.
- Perubahan: hasil serialisasi workbook sekarang divalidasi sebelum writer file dibuat; download juga memakai guard byte yang sama.
- Validasi: `node --check app.js`, smoke test, dan `git diff --check` dijalankan.

### 2026-09-21 (MVP reliability pass)

- Agent/model: OpenCode.
- Permintaan: mengerjakan seluruh daftar improvement MVP.
- Perubahan tahap ini: save-state indicator, filter/sort, edit cepat Title/Requestor, Undo delete, progress Daily, konfirmasi Load, dan fallback pesan saat SheetJS CDN gagal.
- Validasi: `node --check app.js` dan `git diff --check` dijalankan.
- Pekerjaan lanjutan: pengujian browser nyata, validasi import parsial, dan pemecahan `app.js` ke modul kecil masih perlu dilanjutkan.

### 2026-09-21 (MVP reliability checkpoints)

- Implemented: save-state indicator, priority filter, sorting, quick Title/Requestor editing, Undo delete toast, Daily progress counter, Load confirmation, mobile table/toolbar layout, SheetJS unavailable banner, safer local persistence error handling, and Node smoke checks.
- Commits: `99f1750` and `62b47c2`, both pushed to `origin/main`.
- Not yet fully verified: real browser File System Access permission flows, partial/invalid workbook row reporting, full Activity merge semantics, bundled SheetJS/offline operation, and complete `app.js` modular refactor.

### 2026-09-20 (Maker modal)

- Agent/model: OpenCode.
- Permintaan: footer memakai `budife.psd`, hover `Meet the maker`, klik membuka modal/sidebar dengan tab Profile dan Changelog.
- Perubahan: mengganti credit footer menjadi trigger maker dan menambahkan maker modal dua tab.
- Validasi: pemeriksaan sintaks JavaScript dan whitespace dijalankan setelah edit.

### 2026-09-20 (Draft and workbook modes)

- Agent/model: OpenCode.
- Permintaan: data dapat dibuat sebelum load, tersimpan lokal, lalu workbook dapat di-load dan di-replace atau disimpan sebagai file baru.
- Perubahan: menambahkan aksi `New`, `Load`, `Save`, `Save as New`, `Refresh`, persistence IndexedDB/localStorage, dan mode replace workbook.
- Validasi: pemeriksaan sintaks JavaScript dan whitespace dijalankan setelah edit.

### 2026-09-20 (History and activity panel)

- Agent/model: OpenCode.
- Permintaan: History dipindah dari Settings ke sisi kanan, digabung dengan activity, dan delete dicatat ke sheet.
- Perubahan: menambahkan panel topbar `History & Activity`, activity tracking untuk aksi utama, serta sheet `Activity` saat export workbook.
- Validasi: pemeriksaan sintaks JavaScript dan whitespace dijalankan setelah edit.

### 2026-09-20 (Unsaved changes warning)

- Agent/model: OpenCode.
- Permintaan: ingatkan pengguna menyimpan perubahan sebelum F5 karena autosave langsung ke Excel tidak memungkinkan tanpa izin browser.
- Perubahan: menambahkan dirty-state dan `beforeunload` warning; save berhasil menghapus status belum tersimpan.
- Validasi: pemeriksaan sintaks JavaScript dan whitespace dijalankan setelah edit.

### 2026-09-20 (Done request pagination)

- Agent/model: OpenCode.
- Permintaan: Done requests dibatasi 10 item dan bertambah 10 item lewat load more.
- Perubahan: menambahkan limit tampilan `Done requests` dan tombol `Load more done works`; data internal/export tetap lengkap.
- Validasi: pemeriksaan sintaks JavaScript dan whitespace dijalankan setelah edit.

### 2026-09-20 (Daily task recurrence)

- Agent/model: OpenCode.
- Permintaan: Daily tasks selesai per hari dan reset ketika tanggal berganti.
- Perubahan: menambahkan `dailyDoneDate`, action `Today done`, dan pengecekan tanggal hari ini saat render/export.
- Validasi: pemeriksaan sintaks JavaScript dan whitespace dijalankan setelah edit.

### 2026-09-20 (Daily task date display)

- Agent/model: OpenCode.
- Permintaan: tanggal Daily task harus berubah mengikuti hari, dan task yang selesai harus terlihat dicoret.
- Perubahan: `Request date` dan `Target done` daily selalu disegarkan ke hari ini; judul mendapat strikethrough saat `dailyDoneDate` sama dengan hari ini.
- Validasi: pemeriksaan sintaks JavaScript dan whitespace dijalankan setelah edit.

### 2026-09-20 (Template save fix)

- Agent/model: OpenCode.
- Masalah: template tanpa baris data ditolak sebagai workbook kosong; browser fallback tidak dapat menulis kembali file yang dipilih.
- Perubahan: `Save changes / Replace` meminta handle save bila belum tersedia lalu menulis workbook ke file tujuan; fallback download hanya dipakai jika browser tidak mendukung file picker.
- Validasi: `node --check app.js` dan `git diff --check` dijalankan.

### 2026-09-20 (Table template)

- Agent/model: OpenCode.
- Permintaan: menyediakan template table yang dapat diunduh dari `Settings`.
- Perubahan: menambahkan tombol `Download table template` dan workbook kosong dengan sheet request, `Daily Tasks`, serta `Read me`.
- Validasi: perubahan memakai library SheetJS yang sudah tersedia; validasi sintaks dijalankan setelah edit.

### 2026-09-20 (File-first storage)

- Agent/model: OpenCode.
- Permintaan: list tidak boleh muncul atau tersimpan sebelum pengguna membuka workbook.
- Perubahan: `app.js` memulai dengan list kosong dan tidak lagi menulis perubahan ke `localStorage`; label UI menjelaskan bahwa `Open file` harus dilakukan sebelum `Save changes`.
- Validasi: `node --check app.js` berhasil.
- Keputusan: data setelah `Open file` hanya berada di memori halaman sampai `Save changes` menulis kembali ke workbook yang dibuka.

### 2026-09-20

- Agent/model: OpenCode.
- Permintaan: menambahkan dokumentasi Markdown untuk agent, changelog, README, style, dan memory agar konteks tetap tersedia saat model AI berganti.
- Perubahan: membuat lima file dokumentasi di root repository.
- Validasi: memeriksa bahwa direktori awal kosong; belum ada test atau build yang dapat dijalankan.
- Next step: tentukan tujuan proyek dan tambahkan implementasi pertama beserta test yang relevan.

### 2026-09-20 (Product Definition)

- Agent/model: OpenCode.
- Klarifikasi pengguna: proyek reqord ditujukan untuk membuat dan memantau request/work order, mirip Monday.com, dengan penyimpanan otomatis ke XLSX serta kemampuan import/export.
- Keputusan produk: scope mencakup pipeline, board/table views, status pekerjaan, custom fields, collaboration, dashboard, XLSX data flow, dan visual premium glassmorphism.
- Perubahan: memperbarui `README.md`, `AGENT.md`, `STYLE.md`, `CHANGELOG.md`, `MEMORY.md`, dan menambahkan `ROADMAP.md`.
- Validasi: dokumentasi dibaca ulang; belum ada implementasi atau test yang dapat dijalankan.
- Next step: pilih stack dan bentuk model data, lalu implementasikan Phase 0 dan MVP pipeline.

### 2026-09-20 (Prototype)

- Agent/model: OpenCode.
- Perubahan: mengganti inbox menjadi spreadsheet work order dengan form add work order dan tiga tabel Project list, Ongoing projects, Done projects.
- XLSX: import dan export work order menggunakan kolom Title, Status, Requestor, RequestDate, TargetDone, dan Priority melalui SheetJS CDN.
- Interaksi: status dan priority dapat diubah langsung dari dropdown tabel; perubahan status otomatis memindahkan baris ke tabel yang sesuai; data tersimpan di `localStorage`.
- Input baru: form tidak meminta status atau target done; status awal otomatis `Project list` dan target done dihitung sistem.
- Aturan target terbaru: form tidak menampilkan status/deadline; tanggal dan jam request dicatat, target done otomatis tanggal request +3 hari. Hari request normal, row kuning saat sisa tepat 2 hari, dan merah saat sisa maksimal 1 hari.
- Validasi: file dibuat dan referensi antar-file diperiksa; belum menjalankan browser test otomatis.
- Next step: jalankan `index.html` di browser, pilih stack production, lalu ganti data lokal dengan model backend/import flow yang tervalidasi.

## Open Questions

- Stack frontend, backend, database, dan library XLSX apa yang akan digunakan?
- Apakah aplikasi harus local-first, cloud-first, atau hybrid?
- Apakah autosave ke XLSX berarti file lokal otomatis, penyimpanan server dalam format XLSX, atau export terjadwal?
- Apakah kolaborasi real-time dan multi-user masuk MVP atau fase berikutnya?
- Format matching item saat import memakai ID, external ID, atau kombinasi field?
- Apa definisi selesai untuk MVP pertama?

## Rules For Future Entries

- Tambahkan entri baru di bagian paling atas `Handoff Log`.
- Jangan menghapus catatan lama kecuali sudah terbukti salah; koreksi dengan catatan baru.
- Gunakan tanggal format `YYYY-MM-DD`.
- Catat fakta dan hasil validasi, bukan dugaan yang belum dikonfirmasi.Navigasi berada di luar panel halaman agar posisi enam tab tetap sama saat berganti tampilan.
Layout responsif memakai grid Kanban 1 sampai 5 kolom dan tabel fleksibel. Uji Chrome dengan satu work order di 15 lebar viewport 320 sampai 1920 px pada enam tab. Dialog tambah juga diperiksa di 320 x 568.
Refresh dan aktivasi ulang panel diuji dengan CSS tertunda 450 ms. Navigasi dimuat dari head dan panel menunggu stylesheet aktif sebelum ditampilkan. Refresh file lokal diuji pada keenam tab.

## 2026-12-26 | Codex | Profil GitHub

Perbarui README.md dan About dengan alur penggunaan, penyimpanan lokal, cadangan JSON dan laporan Excel. Verifikasi metadata melalui GitHub CLI dan cocokkan tautan lokal dengan berkas repositori. Perubahan visual lokal tetap terpisah.
