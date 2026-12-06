-- reqord security hardening
-- Jalankan di Supabase Dashboard -> SQL Editor. Sekali saja, urut dari atas.
--
-- PRASYARAT step 3: akun admin harus punya app_metadata.role = 'admin'
--   Dashboard -> Authentication -> Users -> (akun admin) -> Edit -> Raw App Meta Data
--   { "role": "admin" }
-- app_metadata TIDAK bisa diubah user sendiri (beda dengan user_metadata).

-- 1) Cek kondisi sekarang (read-only)
SELECT policyname, cmd, qual, with_check FROM pg_policies WHERE tablename = 'work_orders';

-- 2) Pastikan RLS aktif
ALTER TABLE public.work_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reqord_meta ENABLE ROW LEVEL SECURITY;

-- 3) Hapus hanya admin; user login biasa tidak bisa menghapus data orang lain
DROP POLICY IF EXISTS "Authenticated can delete work_orders" ON public.work_orders;
CREATE POLICY "Admin can delete work_orders" ON public.work_orders FOR DELETE
  USING ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- 4) Insert/update tetap untuk semua user login (tim internal)
DROP POLICY IF EXISTS "Authenticated can insert work_orders" ON public.work_orders;
CREATE POLICY "Authenticated can insert work_orders" ON public.work_orders FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Authenticated can update work_orders" ON public.work_orders;
CREATE POLICY "Authenticated can update work_orders" ON public.work_orders FOR UPDATE
  USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);

-- 5) CATATAN kolom note / folder_key / user_id masih bisa dibaca anon
--    karena halaman public.html butuh akses realtime ke tabel (kolom read).
--    Kalau mau ditutup: pindahkan note ke tabel terpisah
--    (work_order_notes, RLS auth-only) lalu hapus kolom note dari work_orders.
--    Jangan pakai REVOKE SELECT kolom di tabel ini: realtime anon akan patah.
