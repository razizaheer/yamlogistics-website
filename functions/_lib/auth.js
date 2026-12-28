// Client portal authentication (Cloudflare Pages Functions + D1).
// Passwords: PBKDF2-SHA256 with a per-user salt. Sessions: random token in an HttpOnly cookie, only its SHA-256 hash is stored.
const enc = new TextEncoder();
const ITER = 100000, SESSION_HOURS = 12, COOKIE = 'yam_portal';

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS clients (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, name TEXT NOT NULL, email TEXT, phone TEXT, pw_hash TEXT NOT NULL, pw_salt TEXT NOT NULL, must_change INTEGER NOT NULL DEFAULT 1, disabled INTEGER NOT NULL DEFAULT 0, kyc_status TEXT NOT NULL DEFAULT 'not_started', kyc_ref TEXT, kyc_at TEXT, created_at TEXT NOT NULL, last_login TEXT)`,
  `CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, client_id INTEGER NOT NULL, exp INTEGER NOT NULL, created INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS staff_sessions (token_hash TEXT PRIMARY KEY, exp INTEGER NOT NULL, created INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS attempts (k TEXT PRIMARY KEY, n INTEGER NOT NULL, reset_at INTEGER NOT NULL, v TEXT)`
];

const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s) => Uint8Array.from(s.match(/../g) || [], (h) => parseInt(h, 16));
export const rand = (n = 32) => hex(crypto.getRandomValues(new Uint8Array(n)));
export async function sha256(s) { return hex(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
export async function hashPw(pw, saltHex) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(saltHex), iterations: ITER }, k, 256));
}
export function safeEq(a, b) { a = String(a); b = String(b); if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
// readable temporary password without look-alike characters
export function tempPassword() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; const r = crypto.getRandomValues(new Uint8Array(12)); return [...r].map((x) => A[x % A.length]).join(''); }
export function goodPassword(p) { return typeof p === 'string' && p.length >= 10 && p.length <= 100 && /[a-z]/i.test(p) && /\d/.test(p); }
export const cleanUser = (u) => String(u || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40);

export async function ensureSchema(db) {
  await db.batch(SCHEMA.map((s) => db.prepare(s)));
  try { await db.prepare('SELECT v FROM attempts LIMIT 1').first(); } catch (e) { try { await db.prepare('ALTER TABLE attempts ADD COLUMN v TEXT').run(); } catch (e2) { /* added by a parallel request */ } }
}

// counts in one step, so many tries sent at the same moment are all counted
export async function limited(db, key, max, windowSec) {
  const now = Math.floor(Date.now() / 1000);
  const r = await db.prepare('INSERT INTO attempts (k,n,reset_at) VALUES (?1,1,?2) ON CONFLICT(k) DO UPDATE SET n=CASE WHEN reset_at<?3 THEN 1 ELSE n+1 END, v=CASE WHEN reset_at<?3 THEN NULL ELSE v END, reset_at=CASE WHEN reset_at<?3 THEN ?2 ELSE reset_at END RETURNING n').bind(key, now + windowSec, now).first();
  return r.n > max;
}
export const clearLimit = (db, key) => db.prepare('DELETE FROM attempts WHERE k=?').bind(key).run();

export function cookieOf(req) { const m = (req.headers.get('Cookie') || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([a-f0-9]{64})')); return m ? m[1] : ''; }
export const setCookie = (tok) => `${COOKIE}=${tok}; Path=/; Max-Age=${SESSION_HOURS * 3600}; HttpOnly; Secure; SameSite=Strict`;
export const clearCookie = () => `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;

export async function createSession(db, clientId) {
  const tok = rand(32), now = Math.floor(Date.now() / 1000);
  await db.prepare('DELETE FROM sessions WHERE exp < ?').bind(now).run();
  await db.prepare('INSERT INTO sessions (token_hash, client_id, exp, created) VALUES (?,?,?,?)').bind(await sha256(tok), clientId, now + SESSION_HOURS * 3600, now).run();
  return tok;
}
// returns the client row for a valid session, else null
export async function sessionClient(env, req) {
  if (!env.DB) return null;
  const tok = cookieOf(req); if (!tok) return null;
  const now = Math.floor(Date.now() / 1000);
  const r = await env.DB.prepare('SELECT c.* FROM sessions s JOIN clients c ON c.id=s.client_id WHERE s.token_hash=? AND s.exp>? AND c.disabled=0').bind(await sha256(tok), now).first();
  return r || null;
}
export const destroySession = async (db, req) => { const t = cookieOf(req); if (t) await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha256(t)).run(); };
// ---- staff sessions: opened with the admin key, so the key is not kept in the browser. They end after two hours, on
// Log Out, or when the admin key is changed (the key is part of the stored hash). Separate from client sessions in every way.
const STAFF = 'yam_portal_staff', STAFF_HOURS = 2;
const staffTok = (req) => { const m = (req.headers.get('Cookie') || '').match(new RegExp('(?:^|;\\s*)' + STAFF + '=([a-f0-9]{64})')); return m ? m[1] : ''; };
const staffHash = (env, tok) => sha256(tok + '|' + env.ADMIN_KEY);
export const clearStaff = () => `${STAFF}=; Path=/api/portal; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;
export async function createStaff(env) {
  const tok = rand(32), now = Math.floor(Date.now() / 1000);
  await env.DB.prepare('DELETE FROM staff_sessions WHERE exp < ?').bind(now).run();
  await env.DB.prepare('INSERT INTO staff_sessions (token_hash, exp, created) VALUES (?,?,?)').bind(await staffHash(env, tok), now + STAFF_HOURS * 3600, now).run();
  return `${STAFF}=${tok}; Path=/api/portal; Max-Age=${STAFF_HOURS * 3600}; HttpOnly; Secure; SameSite=Strict`;
}
export async function staffOk(env, req) {
  const tok = staffTok(req); if (!tok || !env.ADMIN_KEY || env.ADMIN_KEY.length < 16) return false;
  return !!(await env.DB.prepare('SELECT 1 FROM staff_sessions WHERE token_hash=? AND exp>?').bind(await staffHash(env, tok), Math.floor(Date.now() / 1000)).first());
}
export const destroyStaff = async (env, req) => { const t = staffTok(req); if (t) await env.DB.prepare('DELETE FROM staff_sessions WHERE token_hash=?').bind(await staffHash(env, t)).run(); };
// state-changing requests must carry our own header (browsers do not add it cross-site) and come from our own origin
export function csrfOk(req) {
  if (req.headers.get('x-yam-portal') !== '1') return false;
  const o = req.headers.get('origin'); if (!o) return true;
  try { return new URL(o).host === new URL(req.url).host; } catch { return false; }
}
export const publicClient = (c) => ({ username: c.username, name: c.name, email: c.email || '', mustChange: !!c.must_change, kycStatus: c.kyc_status, kycRef: c.kyc_ref || '', kycAt: c.kyc_at || '' });
