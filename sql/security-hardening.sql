-- reqord security hardening
-- SUDAH DIJALANKAN di project htyfykkurammflwefxgw (2026-12-07) via Management API.
-- File ini catatan + cara mengulang. Idempotent, aman dijalankan ulang.

-- 1) Kondisi setelah hardening (read-only)
SELECT policyname, cmd, qual, with_check FROM pg_policies WHERE tablename = 'work_orders';

-- 2) Akun admin: role di app_metadata, bukan user_metadata
--    app_metadata hanya bisa diubah service role, user tidak bisa menulisnya sendiri.
UPDATE auth.users
   SET raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
 WHERE email = 'budd@gmail.com';

-- 3) DELETE hanya admin (sebelumnya: semua user login bisa hapus semua baris)
DROP POLICY IF EXISTS "Authenticated can delete work_orders" ON public.work_orders;
DROP POLICY IF EXISTS "Admin can delete work_orders" ON public.work_orders;
CREATE POLICY "Admin can delete work_orders" ON public.work_orders FOR DELETE
  USING ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- 4) Buang policy SELECT duplikat (anon_read_all == Public can view all work_orders)
DROP POLICY IF EXISTS "anon_read_all" ON public.work_orders;

-- 5) Signup mandiri dimatikan lewat Management API, bukan SQL:
--    PATCH /v1/projects/<ref>/config/auth {"disable_signup": true}
--    Cek: curl $URL/auth/v1/settings -> disable_signup true
--    Uji: POST $URL/auth/v1/signup -> 422 signup_disabled
--    Akun baru: Dashboard -> Authentication -> Users -> Add user (Auto Confirm).

-- SISA RISIKO: kolom note / folder_key / user_id / subitems masih terbaca anon
-- karena halaman publik + viewer index.html membaca tabel dengan select('*')
-- dan realtime anon butuh SELECT di tabel (bukan view/kolom).
-- Menutupnya = pindah field internal ke tabel terpisah ATAU baca lewat view
-- work_orders_public + ganti realtime jadi polling. Belum dikerjakan.
