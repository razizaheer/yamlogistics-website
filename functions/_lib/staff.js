// Staff side of the paper search: who is looking, sessions that end by themselves, and a log of who opened what.
// Ravi and other staff have NO password here: the office portal signs them in and hands over who they are (see handle() in
// functions/api/staff). Only the owner can sign in directly, with the owner sign-in of the staff app, through the "HR" binding.
import * as A from './auth.js';

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS staff_logins (token_hash TEXT PRIMARY KEY, name TEXT NOT NULL, exp INTEGER NOT NULL, created INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS staff_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, who TEXT NOT NULL, what TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '')`,
  `CREATE INDEX IF NOT EXISTS staff_log_at ON staff_log (at)`
];
let ready = false;
export async function ensureSchema(db) { if (ready) return; await db.batch(SCHEMA.map((s) => db.prepare(s))); ready = true; }

const COOKIE = 'yam_staff', HOURS = 12, now = () => Math.floor(Date.now() / 1000);
const token = (req) => ((req.headers.get('Cookie') || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([a-f0-9]{64})')) || [])[1] || '';
export const clearCookie = () => `${COOKIE}=; Path=/api/staff; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;
export const log = (env, who, what, ref = '') => env.DB.prepare('INSERT INTO staff_log (at,who,what,ref) VALUES (?,?,?,?)').bind(new Date().toISOString(), who, what, String(ref).slice(0, 160)).run();

export async function open(env, name) {
  const tok = A.rand(32), t = now();
  await env.DB.batch([env.DB.prepare('DELETE FROM staff_logins WHERE exp<?').bind(t), env.DB.prepare('INSERT INTO staff_logins (token_hash,name,exp,created) VALUES (?,?,?,?)').bind(await A.sha256(tok), name, t + HOURS * 3600, t)]);
  return `${COOKIE}=${tok}; Path=/api/staff; Max-Age=${HOURS * 3600}; HttpOnly; Secure; SameSite=Strict`;
}
export async function current(env, req) {
  const tok = token(req); if (!tok) return null;
  const r = await env.DB.prepare('SELECT name FROM staff_logins WHERE token_hash=? AND exp>?').bind(await A.sha256(tok), now()).first();
  return r ? { name: r.name } : null;
}
export const close = async (env, req) => { const t = token(req); if (t) await env.DB.prepare('DELETE FROM staff_logins WHERE token_hash=?').bind(await A.sha256(t)).run(); };

export async function ownerLogin(env, password, ip) { // { user } or { error, status }
  if (!env.HR) return { error: 'This sign-in is not set up.', status: 503 };
  const kI = 'si:' + ip, slow = { error: 'Too many wrong tries. Please wait 15 minutes.', status: 429 };
  // stops one try before the staff app would lock the owner out there
  if ((await A.limited(env.DB, kI, 20, 900)) || (await A.limited(env.DB, 'su:owner', 4, 900))) { await log(env, 'owner', 'login blocked'); return slow; }
  const r = await env.HR.fetch('https://staff.yamlogistics.com/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ owner: true, pin: String(password || '').slice(0, 200) }) }), j = await r.json().catch(() => ({}));
  if (r.status === 429) return slow;
  if (!r.ok || j.role !== 'owner') { await log(env, 'owner', 'wrong password'); return { error: 'Wrong password.', status: 401 }; }
  const user = { name: String(j.name || 'Owner') };
  await A.clearLimit(env.DB, 'su:owner'); await A.clearLimit(env.DB, kI); await log(env, user.name, 'login');
  return { user };
}
