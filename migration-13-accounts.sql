-- reqord migration 13: daftar akun (dibuat admin, kode di-generate sistem)
-- Jalankan di Supabase SQL Editor (project htyfykkurammflwefxgw). Idempotent.
--
-- Model:
--   username  = dipakai untuk login (email internal: <username>@reqord.com)
--   code      = password akun, di-generate sistem (format RQ-XXXXXXXX)
--   role      = 'admin' | 'user', disimpan juga di auth.users.raw_app_meta_data.role
--
-- Tabel ini hanya menyimpan metadata + kode agar admin bisa membagikan ulang kredensial.
-- Tulis/hapus HANYA lewat Edge Function admin-users (service role, bypass RLS).
-- Client anon/authenticated tidak punya policy tulis, jadi insert/update/delete ditolak RLS.

CREATE TABLE IF NOT EXISTS public.reqord_accounts (
  username    TEXT PRIMARY KEY,
  code        TEXT NOT NULL,
  role        TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  created_by  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.reqord_accounts ENABLE ROW LEVEL SECURITY;

-- Satu-satunya akses client: admin boleh membaca daftar. Semua tulis lewat service role.
DROP POLICY IF EXISTS "Admin can read accounts" ON public.reqord_accounts;
CREATE POLICY "Admin can read accounts"
  ON public.reqord_accounts FOR SELECT
  USING ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- Tidak ada policy INSERT/UPDATE/DELETE untuk anon/authenticated: RLS default-deny.

-- Cek hasil (read-only):
-- SELECT policyname, cmd, qual FROM pg_policies WHERE tablename = 'reqord_accounts';
-- SELECT username, role, created_at FROM public.reqord_accounts ORDER BY created_at DESC;
