-- reqord migration 14: kode invitation untuk registrasi mandiri
-- Jalankan di Supabase SQL Editor (project htyfykkurammflwefxgw). Idempotent.
--
-- Model baru:
--   admin generate kode invitation (RQ-XXXXXXXX) di tab Admin
--   user daftar sendiri: username + password pilihan sendiri + kode invitation
--   kode sekali pakai (used_at), role akun diambil dari kode
--   password user TIDAK disimpan di mana pun
--
-- Semua tulis/hapus lewat Edge Function admin-users (service role, bypass RLS).
-- Client hanya boleh membaca (admin saja). RLS default-deny untuk INSERT/UPDATE/DELETE.

CREATE TABLE IF NOT EXISTS public.reqord_invite_codes (
  code        TEXT PRIMARY KEY,
  role        TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  created_by  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  used_by     TEXT,
  used_at     TIMESTAMPTZ
);

ALTER TABLE public.reqord_invite_codes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin can read invite codes" ON public.reqord_invite_codes;
CREATE POLICY "Admin can read invite codes"
  ON public.reqord_invite_codes FOR SELECT
  USING ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- Throttle percobaan registrasi (anti brute-force kode). Tanpa policy: hanya service role.
CREATE TABLE IF NOT EXISTS public.reqord_register_attempts (
  ip_hash            TEXT PRIMARY KEY,
  window_started_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  attempts           INTEGER NOT NULL DEFAULT 0
);

ALTER TABLE public.reqord_register_attempts ENABLE ROW LEVEL SECURITY;

-- Atomic per-IP throttling. Only service_role can call this function.
CREATE OR REPLACE FUNCTION public.reqord_consume_register_attempt(p_ip_hash TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_attempts INTEGER;
BEGIN
  INSERT INTO public.reqord_register_attempts (ip_hash, window_started_at, attempts)
  VALUES (p_ip_hash, now(), 1)
  ON CONFLICT (ip_hash) DO UPDATE SET
    window_started_at = CASE
      WHEN public.reqord_register_attempts.window_started_at < now() - INTERVAL '10 minutes' THEN now()
      ELSE public.reqord_register_attempts.window_started_at
    END,
    attempts = CASE
      WHEN public.reqord_register_attempts.window_started_at < now() - INTERVAL '10 minutes' THEN 1
      ELSE public.reqord_register_attempts.attempts + 1
    END
  RETURNING attempts INTO current_attempts;
  RETURN current_attempts <= 10;
END;
$$;

REVOKE ALL ON FUNCTION public.reqord_consume_register_attempt(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reqord_consume_register_attempt(TEXT) TO service_role;

-- Akun hasil registrasi mandiri tidak punya kode yang dicatat admin (password milik user).
ALTER TABLE public.reqord_accounts ALTER COLUMN code DROP NOT NULL;

-- Cek hasil (read-only):
-- SELECT policyname, cmd, qual FROM pg_policies WHERE tablename = 'reqord_invite_codes';
-- SELECT code, role, created_by, used_by, used_at FROM public.reqord_invite_codes ORDER BY created_at DESC;
