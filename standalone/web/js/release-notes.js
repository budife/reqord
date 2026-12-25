window.reqordReleaseNotes = [
  {
    "version": "v0.7.0",
    "date": "2026-12-25",
    "dateLabel": "25 Des 2026",
    "title": "REQORD Lokal",
    "highlights": [
      "Buka index.html langsung dari folder proyek.",
      "Semua tampilan memakai satu file dan penyimpanan browser yang sama.",
      "Ekspor JSON untuk memindahkan work order dan riwayat."
    ]
  },
  {
    "version": "v0.6.4",
    "date": "2026-11-14",
    "dateLabel": "14 Nov 2026",
    "title": "Audit fixes: activity per-user, month filter, silent auto-sync, auth-guarded sync, public board, invite codes, realtime self-ignore, focus outline cascade",
    "highlights": [
      "Activity log per-user: localStorage key `reqord-activities-<user>`, park/restore on logout/login, sync to Supabase key `activities_<user>`",
      "Month filter fixed: new items immediately get correct `month` (YYYY-MM) computed from requestDate/deadline in `normalizeItem()`",
      "Auto-sync now silent: no toast \"Tidak ada perubahan\" and no sync status updates during 5s debounced auto-sync",
      "debouncedSync guarded by auth: only runs when `supabaseClient.auth.getUser()` returns a user",
      "Invite codes removed from public source: register validates only generated codes from `reqord_meta` (legacy `budd-reqord` fallback kept)",
      "Public board restricted: only items with `public: true` column visible on public page",
      "RLS policies verified: anon can SELECT all (main app + public board), authenticated CRUD own rows",
      "item.done reset on Done→other: status change handler sets `item.done = false` for any non-done status",
      "Add dialog: removed dead `type: 'project'` param, new items always start as `new_request`",
      "Realtime self-ignore: captures `currentUserId` at init, ignores payloads where `user_id` matches, debounced 1.5s reload",
      "Secondary-button focus outline fixed: shorthand `border:1px solid #789b58!important` beats thin-line pass `border:1px solid var(--line)!important` cascade"
    ]
  },
  {
    "version": "v0.6.3",
    "date": "2026-11-13",
    "dateLabel": "13 Nov 2026",
    "title": "Invite codes: admin generate random codes untuk user baru",
    "highlights": [
      "Settings → Kelola Kode Invite (hanya admin): generate kode acak format RQ-XXXXXXXX",
      "Role pilihan: Admin atau Viewer, ditentukan saat generate",
      "Kode invite disimpan di Supabase (reqord_meta), sinkron lintas device",
      "Register sekarang validasi ke kode yang di-generate + legacy 'budd-reqord'",
      "Kode otomatis ditandai used setelah dipakai, tidak bisa dipakai ulang",
      "Salin/hapus kode dari dialog management, kode used dimark visual"
    ]
  },
  {
    "version": "v0.6.2",
    "date": "2026-11-13",
    "dateLabel": "13 Nov 2026",
    "title": "Anti data-loss: backup lokal, park per user & sync aman",
    "highlights": [
      "Auto-sync: perubahan lokal otomatis disinkronkan ke cloud setelah 5 detik idle (batch 50 item/req), indikator status menunjukkan 'belum disinkron'",
      "Sync reconciliation tidak lagi menghapus item lokal saat cloud kosong — cloud kosong kini memicu push ulang, bukan hapus",
      "Backup lokal rolling (maks 5 titik): setiap penyimpanan menulis backup sebelumnya; storage corrupt otomatis dipulihkan dari backup",
      "Settings → Pulihkan Backup: kembalikan data dari titik backup terakhir dengan konfirmasi",
      "Logout menyimpan items per-user (parked) dan login mengembalikannya — ganti user tidak lagi berisiko menghapus atau membocorkan data",
      "Import JSON & Excel wajib konfirmasi karena menimpa semua data",
      "Perbaikan: status Daily di-normalisasi benar sehingga pindah ke tabel Daily"
    ]
  },
  {
    "version": "v0.6.1",
    "date": "2026-11-13",
    "dateLabel": "13 Nov 2026",
    "title": "11 panel status, settings & manual entry",
    "highlights": [
      "11 panel status: satu tabel per status (New Request s.d. Cancelled), panel kosong tersembunyi",
      "Scan Folder & Refresh dihapus: input manual lewat + Tambah supaya data benar-benar ter-track",
      "Settings dialog: Ganti Password, Export/Import Excel (XLSX) & JSON",
      "Show more: 20 item per halaman di tiap panel + public board",
      "Activity mencatat username (user · requestor · date)",
      "Sync reconciliation: item di DB yang foldernya hilang ditandai badge orphan",
      "Title cell 1 baris (truncate with ellipsis), tidak wrap di bawah checkbox",
      "User menu dropdown di header (Login / Settings / Logout)"
    ]
  },
  {
    "version": "v0.6.0",
    "date": "2026-11-13",
    "dateLabel": "13 Nov 2026",
    "title": "Single-table work orders + 11-status workflow",
    "highlights": [
      "Single unified table: semua work order + daily task dalam satu list dengan filter status",
      "11-status workflow: New Request → Waiting Brief → Working → 1st Draft → In Revision → Preview → On Hold → Approved → Done / Daily / Cancelled",
      "Legacy status migrated: List→New Request, Ongoing→Working, Preview→1st Draft",
      "Status filter di toolbar (11 pilihan), public board ikut: single list + filter",
      "Deadline menggantikan Est.: default request date + 3 hari, editable di modal, tampil di semua tabel dengan countdown",
      "folderKey sebagai identity canonical untuk scan dedup (survives title edit, persisten di DB)",
      "Tombol Save & Reset dihapus (redundan/menyesatkan), sync manual button-only",
      "Bulk sync optimized: chunk 50 items, snapshot diff hanya kirim yang berubah + hapus stale"
    ]
  },
  {
    "version": "v0.5.0",
    "date": "2026-11-12",
    "dateLabel": "12 Nov 2026",
    "title": "Scan folder, sync cloud & public board",
    "highlights": [
      "Scan Folder: pilih folder Google Drive, work order langsung terisi dari nama folder",
      "Login username + kode, sync otomatis ke Supabase, dan Public board read-only",
      "Aksi massal: pilih banyak work order, ubah status atau hapus sekaligus",
      "Layout mobile diperbaiki: tabel penuh, filter wrap, header rapat",
      "Tombol Tambah dan Export/Import JSON tersedia kembali"
    ]
  },
  {
    "version": "v0.4.0",
    "date": "2026-09-25",
    "dateLabel": "25 Sep 2026",
    "title": "Work order details + konfirmasi modal",
    "highlights": [
      "Klik Title membuka satu modal Work order details gabungan (edit + subitems)",
      "Semua prompt browser diganti modal konfirmasi gaya REQORD",
      "Subitem bisa dihapus via tombol × + konfirmasi, ukuran baris dinormalisasi",
      "Tab Recent changes jadi manusiawi: dropdown tanggal + ringkasan per versi"
    ]
  },
  {
    "version": "v0.3.0",
    "date": "2026-09-23",
    "dateLabel": "23 Sep 2026",
    "title": "Subitems inline & status Preview/Revision",
    "highlights": [
      "Subitems ala Monday.com: tampil inline di bawah tiap request + checklist modal",
      "Tambah, centang, dan hapus subitem; tersimpan ke sheet Subitems + restore saat Load",
      "Status baru Preview dan On revision, pindah full via dropdown",
      "Delete pindah ke modal edit + undo; kolom Est. bisa diedit manual",
      "Progress Daily = tanggal + checkbox; subitem selalu ikut tabel parentnya",
      "Estimasi diganti waktu pengerjaan aktual (Est.) yang dihitung saat request selesai",
      "Catatan per work order: kolom Catatan, popup, dan tersimpan di Excel",
      "Urutan tabel final + kolom Date/Priority diselaraskan + grid seragam tanpa scrollbar",
      "Validasi baris saat import + laporan hasil Load; workbook kosong tetap bisa dibuka",
      "Save as New dihapus; alur jadi Load → Edit → Save (aman buat OneDrive)",
      "F5 = reset bersih; tanggal Excel tanpa huruf T; tombol/icon actions dirapikan"
    ]
  },
  {
    "version": "v0.2.0",
    "date": "2026-09-21",
    "dateLabel": "21 Sep 2026",
    "title": "Draft lokal, activity & tampilan baru",
    "highlights": [
      "Mode draft lokal (New/Load/Save) + autosave + nama file aktif + status unsaved",
      "Panel History & Activity + sheet Activity di workbook + timestamp lokal",
      "Alur status lengkap + modal edit + hapus pakai konfirmasi + undo",
      "Daily: label/kolom tanggal, reset tengah malam, strikethrough, checkbox jelas",
      "Ikon actions dirapikan + tipografi tabel + fokus tipis + date picker matcha",
      "Save anti file 0 byte + izin tulis + banner kalau library Excel gagal dimuat",
      "Tab Recent changes di modal maker + judul mirip anti-duplikat + favicon RQ"
    ]
  },
  {
    "version": "v0.1.0",
    "date": "2026-09-20",
    "dateLabel": "20 Sep 2026",
    "title": "Prototype spreadsheet work order",
    "highlights": [
      "Spreadsheet work order pertama: tiga tabel Request/Ongoing/Done",
      "Buka file Excel dulu baru bisa simpan; template workbook bisa diunduh",
      "Save menimpa file yang sama + template kosong tetap bisa dibuka",
      "Daily task reset tiap hari + Done tampil 10 per batch + tombol load more",
      "Peringatan kalau ada perubahan belum disimpan"
    ]
  }
];
