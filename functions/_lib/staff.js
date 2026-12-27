// Staff page: named sign-ins (never the admin key), sessions that end by themselves, and a log of who opened what.
// Separate from client logins in every way: other tables, another cookie, another address (/api/staff).
import * as A from './auth.js';

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS staff_users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, name TEXT NOT NULL, pw_hash TEXT NOT NULL, pw_salt TEXT NOT NULL, must_change INTEGER NOT NULL DEFAULT 1, disabled INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, last_login TEXT)`,
  // user_id 0 = the owner, who signs in with the owner sign-in of the staff app
  `CREATE TABLE IF NOT EXISTS staff_logins (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT NOT NULL, exp INTEGER NOT NULL, created INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS staff_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, who TEXT NOT NULL, what TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '')`,
  `CREATE INDEX IF NOT EXISTS staff_log_at ON staff_log (at)`
];
let ready = false;
export async function ensureSchema(db) { if (ready) return; await db.batch(SCHEMA.map((s) => db.prepare(s))); ready = true; }

const COOKIE = 'yam_staff', HOURS = 12, now = () => Math.floor(Date.now() / 1000);
const token = (req) => ((req.headers.get('Cookie') || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([a-f0-9]{64})')) || [])[1] || '';
export const clearCookie = () => `${COOKIE}=; Path=/api/staff; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;
export const log = (env, who, what, ref = '') => env.DB.prepare('INSERT INTO staff_log (at,who,what,ref) VALUES (?,?,?,?)').bind(new Date().toISOString(), who, what, String(ref).slice(0, 160)).run();

export async function open(env, userId, name) {
  const tok = A.rand(32), t = now();
  await env.DB.batch([env.DB.prepare('DELETE FROM staff_logins WHERE exp<?').bind(t), env.DB.prepare('INSERT INTO staff_logins (token_hash,user_id,name,exp,created) VALUES (?,?,?,?,?)').bind(await A.sha256(tok), userId, name, t + HOURS * 3600, t)]);
  return `${COOKIE}=${tok}; Path=/api/staff; Max-Age=${HOURS * 3600}; HttpOnly; Secure; SameSite=Strict`;
}
export async function current(env, req) { // a switched-off user is out at once, not at the end of the session
  const tok = token(req); if (!tok) return null;
  const r = await env.DB.prepare('SELECT l.user_id id, l.name, u.username, u.must_change FROM staff_logins l LEFT JOIN staff_users u ON u.id=l.user_id WHERE l.token_hash=? AND l.exp>? AND (l.user_id=0 OR u.disabled=0)').bind(await A.sha256(tok), now()).first();
  return r ? { id: r.id, name: r.name, username: r.username || '', mustChange: !!r.must_change } : null;
}
export const close = async (env, req) => { const t = token(req); if (t) await env.DB.prepare('DELETE FROM staff_logins WHERE token_hash=?').bind(await A.sha256(t)).run(); };

const goodPw = (p) => A.goodPassword(p) && p.length >= 12;
export async function login(env, b, ip) { // { user } or { error, status }
  const u = b.owner ? '' : A.cleanUser(b.username), pw = String(b.password || '').slice(0, 200), kI = 'si:' + ip, kU = 'su:' + (b.owner ? 'owner' : u);
  const slow = { error: 'Too many wrong tries. Please wait 15 minutes.', status: 429 };
  if ((await A.limited(env.DB, kI, 20, 900)) || (await A.limited(env.DB, kU, b.owner ? 4 : 8, 900))) { await log(env, u || 'owner', 'login blocked'); return slow; }
  let user = null;
  if (b.owner) {
    if (!env.HR) return { error: 'This sign-in is not set up.', status: 503 };
    const r = await env.HR.fetch('https://staff.yamlogistics.com/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ owner: true, pin: pw }) }), j = await r.json().catch(() => ({}));
    if (r.status === 429) return slow;
    if (r.ok && j.role === 'owner') user = { id: 0, name: String(j.name || 'Owner'), username: '', mustChange: false };
  } else if (u) {
    const s = await env.DB.prepare('SELECT * FROM staff_users WHERE username=?').bind(u).first();
    const h = await A.hashPw(pw, s ? s.pw_salt : '00000000000000000000000000000000'); // the same work for a name that does not exist
    if (s && !s.disabled && A.safeEq(h, s.pw_hash)) { user = { id: s.id, name: s.name, username: s.username, mustChange: !!s.must_change }; await env.DB.prepare('UPDATE staff_users SET last_login=? WHERE id=?').bind(new Date().toISOString(), s.id).run(); }
  }
  if (!user) { await log(env, u || 'owner', 'wrong password'); return { error: b.owner ? 'Wrong password.' : 'Wrong username or password.', status: 401 }; }
  await A.clearLimit(env.DB, kU); await A.clearLimit(env.DB, kI); await log(env, user.name, 'login');
  return { user };
}
export async function changePassword(env, me, b) {
  const s = me.id && (await env.DB.prepare('SELECT * FROM staff_users WHERE id=?').bind(me.id).first()); if (!s) return 'This sign-in has no password here.';
  if (await A.limited(env.DB, 'sc:' + s.id, 8, 900)) return 'Too many tries. Please wait 15 minutes.';
  if (!A.safeEq(await A.hashPw(String(b.current || ''), s.pw_salt), s.pw_hash)) return 'The current password is not right.';
  if (!goodPw(b.next) || b.next === b.current) return 'Use at least 12 characters, with letters and numbers, and not the old password.';
  const salt = A.rand(16); await env.DB.batch([env.DB.prepare('UPDATE staff_users SET pw_hash=?,pw_salt=?,must_change=0 WHERE id=?').bind(await A.hashPw(b.next, salt), salt, s.id), env.DB.prepare('DELETE FROM staff_logins WHERE user_id=?').bind(s.id)]);
  await log(env, s.name, 'password changed'); return '';
}
