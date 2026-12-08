// reqord admin-users — akun dibuat admin, kode di-generate sistem.
//
// Aksi (POST JSON, wajib header Authorization: Bearer <access_token admin>):
//   { action: 'list' }                        -> daftar akun + kode
//   { action: 'create', username, role }      -> bikin akun + kode baru
//   { action: 'reset',  username }            -> generate kode baru untuk akun itu
//   { action: 'delete', username }            -> hapus akun
//
// Otorisasi: pemanggil harus punya app_metadata.role === 'admin' (hanya service role
// bisa menulis app_metadata, jadi user tidak bisa menaikkan dirinya sendiri).
// Setelah itu baru pakai service_role untuk membuat/mengubah akun Auth.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const EMAIL_DOMAIN = '@reqord.com';
const LEGACY_DOMAIN = '@gmail.com'; // akun lama yang dibuat manual lewat dashboard
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 char, tanpa I, O, 0, 1
const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,31}$/;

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

function emailOf(username: string): string {
  return username + EMAIL_DOMAIN;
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

  const authHeader = req.headers.get('Authorization') ?? '';
  if (!/^bearer\s+/i.test(authHeader)) return json({ error: 'unauthorized' }, 401);

  const sbUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!sbUrl || !anonKey || !serviceKey) return json({ error: 'server_misconfigured' }, 500);

  // 1. Verifikasi pemanggil dengan token-nya sendiri.
  const callerClient = createClient(sbUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: callerData, error: callerError } = await callerClient.auth.getUser();
  const caller = callerData?.user;
  if (callerError || !caller) return json({ error: 'unauthorized' }, 401);
  if (caller.app_metadata?.role !== 'admin') return json({ error: 'forbidden' }, 403);

  // 2. Baru pakai service role.
  const admin = createClient(sbUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let payload: Record<string, unknown> = {};
  try {
    payload = (await req.json()) as Record<string, unknown>;
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  const action = String(payload.action ?? '');
  const createdBy = usernameFromEmail(caller.email) ?? caller.id;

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

  switch (action) {
    case 'list':
      return await listAccounts();
    case 'create':
      return await createAccount();
    case 'reset':
      return await resetAccount();
    case 'delete':
      return await deleteAccount();
    default:
      return json({ error: 'unknown_action', message: `Aksi tidak dikenal: ${action}` }, 400);
  }
});
