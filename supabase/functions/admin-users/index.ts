// reqord admin-users — akun dibuat admin, atau didaftarkan sendiri pakai kode invitation.
//
// Aksi PUBLIK (tanpa login):
//   { action: 'register', username, password, code }  -> bikin akun pakai kode invitation (sekali pakai)
//
// Aksi ADMIN (POST JSON, wajib header Authorization: Bearer *** admin>):
//   { action: 'list' }                        -> daftar akun + kode
//   { action: 'create', username, role }      -> bikin akun + kode baru
//   { action: 'reset',  username }            -> generate kode baru untuk akun itu
//   { action: 'delete', username }            -> hapus akun
//   { action: 'invite-create', role }         -> bikin kode invitation untuk registrasi mandiri
//   { action: 'invite-list' }                 -> daftar kode invitation
//   { action: 'invite-delete', code }         -> hapus kode invitation yang belum dipakai
//
// Otorisasi: pemanggil harus punya app_metadata.role === 'admin' (hanya service role
// bisa menulis app_metadata, jadi user tidak bisa menaikkan dirinya sendiri).
// Setelah itu baru pakai service_role untuk membuat/mengubah akun Auth.
// Register mandiri tidak butuh sesi: kode invitation divalidasi + diklaim di server,
// klien tidak pernah dipercaya menandai kode terpakai.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const EMAIL_DOMAIN = '@reqord.com';
const LEGACY_DOMAIN = '@gmail.com'; // akun lama yang dibuat manual lewat dashboard
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 char, tanpa I, O, 0, 1
const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,31}$/;
const INVITE_RE = /^RQ-[A-Z0-9]{8}$/;
const MIN_PASSWORD = 6;
// Batas percobaan per IP dipegang Postgres (reqord_consume_register_attempt), bukan di sini.

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function generateCode(): string {
  // CODE_CHARS.length = 32, jadi byte % 32 tidak bias (256 habis dibagi 32).
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let code = '';
  for (const b of bytes) code += CODE_CHARS[b % CODE_CHARS.length];
  return `RQ-${code}`;
}

function normalizeUsername(value: unknown): string {
  return String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
}

function normalizeInvite(value: unknown): string {
  return String(value ?? '').trim().toUpperCase();
}

function emailOf(username: string): string {
  return username + EMAIL_DOMAIN;
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// deno-lint-ignore no-explicit-any
function usernameFromEmail(email: string | undefined | null): string | null {
  if (!email) return null;
  const lower = email.toLowerCase();
  if (lower.endsWith(EMAIL_DOMAIN)) return lower.slice(0, -EMAIL_DOMAIN.length);
  if (lower.endsWith(LEGACY_DOMAIN)) return lower.slice(0, -LEGACY_DOMAIN.length);
  return null;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const sbUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!sbUrl || !anonKey || !serviceKey) return json({ error: 'server_misconfigured' }, 500);

  let payload: Record<string, unknown> = {};
  try {
    payload = (await req.json()) as Record<string, unknown>;
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  const action = String(payload.action ?? '');

  const admin = createClient(sbUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Cari user Auth berdasarkan username (domain baru, lalu domain lama).
  async function findAuthUser(username: string) {
    const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (error) return { user: null, error };
    const wanted = [emailOf(username), username + LEGACY_DOMAIN];
    const found = data.users.find((u: { email?: string | null }) =>
      wanted.includes((u.email ?? '').toLowerCase()),
    );
    return { user: found ?? null, error: null };
  }

  // ---------- alur publik: registrasi mandiri pakai kode invitation ----------
  async function registerAccount() {
    const username = normalizeUsername(payload.username);
    const password = String(payload.password ?? '');
    const code = normalizeInvite(payload.code ?? payload.invite);

    if (!USERNAME_RE.test(username)) {
      return json({ error: 'invalid_username', message: 'Username 3-32 karakter: huruf kecil, angka, titik, underscore, minus.' }, 400);
    }
    if (password.length < MIN_PASSWORD) {
      return json({ error: 'weak_password', message: `Password minimal ${MIN_PASSWORD} karakter.` }, 400);
    }
    if (!code) return json({ error: 'invite_required', message: 'Kode invitation wajib diisi.' }, 400);

    // Throttle per IP (atomik di Postgres): kode tidak bisa ditebak berulang-ulang.
    const ipRaw = (req.headers.get('x-forwarded-for') ?? req.headers.get('cf-connecting-ip') ?? 'unknown')
      .split(',')[0]
      .trim();
    const ipHash = await sha256Hex(ipRaw);
    const { data: withinLimit, error: throttleError } = await admin
      .rpc('reqord_consume_register_attempt', { p_ip_hash: ipHash });
    if (throttleError) return json({ error: 'throttle_failed', message: throttleError.message }, 500);
    if (withinLimit === false) {
      return json({ error: 'too_many_attempts', message: 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.' }, 429);
    }
    async function clearAttempts() {
      await admin.from('reqord_register_attempts').delete().eq('ip_hash', ipHash);
    }

    // 1. Kode harus ada dan belum dipakai.
    const { data: invite, error: inviteError } = await admin
      .from('reqord_invite_codes')
      .select('code, role, used_by, used_at')
      .eq('code', code)
      .maybeSingle();
    if (inviteError) return json({ error: 'lookup_failed', message: inviteError.message }, 500);
    if (!invite) {
      return json({ error: 'invalid_code', message: 'Kode invitation tidak valid.' }, 400);
    }
    if (invite.used_at || invite.used_by) {
      return json({ error: 'code_used', message: 'Kode invitation sudah dipakai.' }, 409);
    }

    // 2. Klaim atomik: UPDATE ... WHERE used_at IS NULL, jadi dua pendaftar bersamaan
    //    tidak bisa memakai kode yang sama (satu menang, satu dapat 409).
    const { data: claimed, error: claimError } = await admin
      .from('reqord_invite_codes')
      .update({ used_by: username, used_at: new Date().toISOString() })
      .eq('code', code)
      .is('used_at', null)
      .select('code, role')
      .maybeSingle();
    if (claimError) return json({ error: 'claim_failed', message: claimError.message }, 500);
    if (!claimed) return json({ error: 'code_used', message: 'Kode invitation sudah dipakai.' }, 409);

    async function releaseClaim() {
      await admin.from('reqord_invite_codes')
        .update({ used_by: null, used_at: null })
        .eq('code', code)
        .eq('used_by', username);
    }

    // 3. Username harus bebas (termasuk akun lama @gmail.com).
    const { user: existing, error: lookupError } = await findAuthUser(username);
    if (lookupError) {
      await releaseClaim();
      return json({ error: 'lookup_failed', message: lookupError.message }, 500);
    }
    if (existing) {
      await releaseClaim();
      return json({ error: 'username_taken', message: `Username ${username} sudah dipakai.` }, 409);
    }

    // 4. Buat akun Auth dengan password pilihan user (password tidak disimpan di mana pun).
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email: emailOf(username),
      password,
      email_confirm: true,
      app_metadata: { role: invite.role === 'admin' ? 'admin' : 'user', username },
      user_metadata: { username },
    });
    if (createError || !created?.user) {
      await releaseClaim();
      const msg = createError?.message ?? 'create failed';
      const dup = /already|exists|registered/i.test(msg);
      return json({ error: dup ? 'username_taken' : 'create_failed', message: msg }, dup ? 409 : 500);
    }

    // 5. Catat di ledger akun: tanpa kode, karena password milik user sendiri.
    const role = invite.role === 'admin' ? 'admin' : 'user';
    const { error: rowError } = await admin.from('reqord_accounts').upsert({
      username,
      code: null,
      role,
      created_by: 'self-register',
      created_at: created.user.created_at ?? new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: 'username' });
    if (rowError) {
      // Jangan tinggalkan akun yang bisa login tanpa catatan: hapus akun Auth + lepas kode.
      const { error: rollbackError } = await admin.auth.admin.deleteUser(created.user.id);
      await releaseClaim();
      const rollback = rollbackError ? `rollback gagal: ${rollbackError.message}` : 'akun Auth sudah dihapus';
      return json({ error: 'record_failed', message: `${rowError.message} (${rollback})` }, 500);
    }

    await clearAttempts();
    return json({ ok: true, account: { username, role, email: emailOf(username) } });
  }

  // Aksi publik (tanpa sesi): registrasi mandiri pakai kode invitation.
  switch (action) {
    case 'register':
      return await registerAccount();
  }

  // ---------- alur admin ----------
  const authHeader = req.headers.get('Authorization') ?? '';
  if (!/^bearer\s+/i.test(authHeader)) return json({ error: 'unauthorized' }, 401);

  // 1. Verifikasi pemanggil dengan token-nya sendiri.
  const callerClient = createClient(sbUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: callerData, error: callerError } = await callerClient.auth.getUser();
  const caller = callerData?.user;
  if (callerError || !caller) return json({ error: 'unauthorized' }, 401);
  if (caller.app_metadata?.role !== 'admin') return json({ error: 'forbidden' }, 403);

  const createdBy = usernameFromEmail(caller.email) ?? caller.id;

  async function listAccounts() {
    const { data: rows, error } = await admin
      .from('reqord_accounts')
      .select('username, code, role, created_by, created_at')
      .order('created_at', { ascending: false });
    if (error) return json({ error: 'list_failed', message: error.message }, 500);

    // Lengkapi dengan user Auth yang belum tercatat (mis. dibuat manual di dashboard)
    // supaya daftar tidak bohong soal akun yang bisa login.
    const byName = new Map<string, Record<string, unknown>>();
    for (const row of rows ?? []) byName.set(row.username, row);

    const { data: usersPage } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    for (const u of usersPage?.users ?? []) {
      const username = usernameFromEmail(u.email);
      if (!username || byName.has(username)) continue;
      byName.set(username, {
        username,
        code: null,
        role: u.app_metadata?.role === 'admin' ? 'admin' : 'user',
        created_by: 'dashboard',
        created_at: u.created_at,
        unlisted: true,
      });
    }

    // deno-lint-ignore no-explicit-any
    const accounts: any[] = [...byName.values()].map((row: Record<string, unknown>) => {
      const authUser = (usersPage?.users ?? []).find(
        (u: { email?: string | null; last_sign_in_at?: string | null }) => usernameFromEmail(u.email) === row.username,
      );
      return {
        ...row,
        email: authUser?.email ?? emailOf(String(row.username)),
        last_login: authUser?.last_sign_in_at ?? null,
        has_auth_user: !!authUser,
      };
    });
    // deno-lint-ignore no-explicit-any
    accounts.sort((a: any, b: any) => String(b.created_at).localeCompare(String(a.created_at)));

    return json({ ok: true, accounts });
  }

  async function createAccount() {
    const username = normalizeUsername(payload.username);
    const role = payload.role === 'admin' ? 'admin' : 'user';
    if (!USERNAME_RE.test(username)) {
      return json({ error: 'invalid_username', message: 'Username 3-32 karakter: huruf kecil, angka, titik, underscore, minus.' }, 400);
    }

    // Cek dulu: jangan bikin akun kedua dengan username sama (mis. akun lama @gmail.com).
    const { user: existing, error: lookupError } = await findAuthUser(username);
    if (lookupError) return json({ error: 'lookup_failed', message: lookupError.message }, 500);
    if (existing) return json({ error: 'username_taken', message: `Username ${username} sudah dipakai (${existing.email}).` }, 409);

    const code = generateCode();
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email: emailOf(username),
      password: code,
      email_confirm: true,
      app_metadata: { role, username },
      user_metadata: { username },
    });

    if (createError || !created?.user) {
      const msg = createError?.message ?? 'create failed';
      const dup = /already|exists|registered/i.test(msg);
      return json({ error: dup ? 'username_taken' : 'create_failed', message: msg }, dup ? 409 : 500);
    }

    const { error: rowError } = await admin.from('reqord_accounts').upsert({
      username,
      code,
      role,
      created_by: createdBy,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: 'username' });

    if (rowError) {
      // Akun Auth sudah jadi tapi catatan kode gagal: hapus akun Auth supaya tidak ada
      // akun yang bisa login tanpa kode tercatat (kompensasi, bukan setengah jadi).
      const { error: rollbackError } = await admin.auth.admin.deleteUser(created.user.id);
      const rollback = rollbackError ? `rollback gagal: ${rollbackError.message}` : 'akun Auth sudah dihapus';
      return json({ error: 'record_failed', message: `${rowError.message} (${rollback})` }, 500);
    }

    return json({ ok: true, account: { username, code, role, created_by: createdBy, email: emailOf(username) } });
  }

  async function resetAccount() {
    const username = normalizeUsername(payload.username);
    if (!USERNAME_RE.test(username)) return json({ error: 'invalid_username' }, 400);

    const { user, error: findError } = await findAuthUser(username);
    if (findError) return json({ error: 'lookup_failed', message: findError.message }, 500);
    if (!user) return json({ error: 'not_found', message: `Akun ${username} tidak ada di Auth.` }, 404);

    const code = generateCode();
    const { error: updateError } = await admin.auth.admin.updateUserById(user.id, {
      password: code,
      app_metadata: { ...(user.app_metadata ?? {}), username, role: user.app_metadata?.role === 'admin' ? 'admin' : 'user' },
    });
    if (updateError) return json({ error: 'reset_failed', message: updateError.message }, 500);

    const { error: rowError } = await admin.from('reqord_accounts').upsert({
      username,
      code,
      role: user.app_metadata?.role === 'admin' ? 'admin' : 'user',
      created_by: createdBy,
      created_at: user.created_at ?? new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: 'username' });
    if (rowError) return json({
      error: 'record_failed',
      message: `Password sudah diganti tapi catatan kode gagal disimpan: ${rowError.message}. Kode baru: ${code}`,
      code,
    }, 500);

    return json({ ok: true, account: { username, code, email: user.email } });
  }

  async function deleteAccount() {
    const username = normalizeUsername(payload.username);
    if (!USERNAME_RE.test(username)) return json({ error: 'invalid_username' }, 400);
    if (username === createdBy) return json({ error: 'self_delete', message: 'Tidak bisa menghapus akun yang sedang dipakai.' }, 400);

    const { user, error: findError } = await findAuthUser(username);
    if (findError) return json({ error: 'lookup_failed', message: findError.message }, 500);
    if (!user) return json({ error: 'not_found', message: `Akun ${username} tidak ada di Auth.` }, 404);

    // work_orders.user_id ON DELETE SET NULL -> data work order tetap ada, tanpa pemilik.
    const { error: delError } = await admin.auth.admin.deleteUser(user.id);
    if (delError) return json({ error: 'delete_failed', message: delError.message }, 500);

    const { error: rowError } = await admin.from('reqord_accounts').delete().eq('username', username);
    if (rowError) return json({ error: 'record_failed', message: rowError.message }, 500);

    return json({ ok: true, deleted: username });
  }

  async function listInvites() {
    const { data, error } = await admin
      .from('reqord_invite_codes')
      .select('code, role, created_by, created_at, used_by, used_at')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) return json({ error: 'list_failed', message: error.message }, 500);
    return json({ ok: true, codes: data ?? [] });
  }

  async function createInvite() {
    const role = payload.role === 'admin' ? 'admin' : 'user';
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateCode();
      const { error } = await admin.from('reqord_invite_codes').insert({
        code,
        role,
        created_by: createdBy,
      });
      if (!error) {
        return json({
          ok: true,
          invite: { code, role, created_by: createdBy, created_at: new Date().toISOString(), used_by: null, used_at: null },
        });
      }
      if (!/duplicate|unique/i.test(error.message)) {
        return json({ error: 'create_failed', message: error.message }, 500);
      }
    }
    return json({ error: 'create_failed', message: 'Gagal membuat kode invitation unik.' }, 500);
  }

  async function deleteInvite() {
    const code = normalizeInvite(payload.code);
    if (!INVITE_RE.test(code)) return json({ error: 'invalid_code' }, 400);
    const { data: row, error: findError } = await admin
      .from('reqord_invite_codes')
      .select('code, used_at')
      .eq('code', code)
      .maybeSingle();
    if (findError) return json({ error: 'lookup_failed', message: findError.message }, 500);
    if (!row) return json({ error: 'not_found', message: `Kode ${code} tidak ada.` }, 404);
    if (row.used_at) return json({ error: 'code_used', message: 'Kode sudah dipakai, tidak dihapus demi jejak audit.' }, 409);

    const { error } = await admin.from('reqord_invite_codes').delete().eq('code', code);
    if (error) return json({ error: 'delete_failed', message: error.message }, 500);
    return json({ ok: true, deleted: code });
  }

  switch (action) {
    case 'list':
      return await listAccounts();
    case 'create':
      return await createAccount();
    case 'reset':
      return await resetAccount();
    case 'delete':
      return await deleteAccount();
    case 'invite-create':
      return await createInvite();
    case 'invite-list':
      return await listInvites();
    case 'invite-delete':
      return await deleteInvite();
    default:
      return json({ error: 'unknown_action', message: `Aksi tidak dikenal: ${action}` }, 400);
  }
});
