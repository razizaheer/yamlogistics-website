/* YAM client portal API (Cloudflare Pages Function, D1 binding "DB").
 *  POST /api/portal/login            {username, password}
 *  POST /api/portal/logout
 *  GET  /api/portal/me
 *  POST /api/portal/change-password  {current, next}
 *  Admin (header x-admin-key = ADMIN_KEY secret):
 *  GET  /api/portal/admin/clients
 *  POST /api/portal/admin/create     {name, username?, email?, phone?}  -> returns the temporary password once
 *  POST /api/portal/admin/reset      {username}                         -> new temporary password once
 *  POST /api/portal/admin/disable    {username, disabled:true|false}
 *  POST /api/portal/admin/status     {username, status}   POST /api/portal/admin/files {username} -> signed links
 */
import * as A from '../../_lib/auth.js';

const J = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } });
const clip = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

async function adminOk(env, req, ip) {
  const key = env.ADMIN_KEY; if (!key || key.length < 16) return false;
  const given = req.headers.get('x-admin-key') || '';
  if (await A.limited(env.DB, 'adm:' + ip, 20, 900)) return false;
  return A.safeEq(await A.sha256(given), await A.sha256(key));
}

export async function onRequest({ request: req, env }) {
  const url = new URL(req.url), path = url.pathname.replace(/^\/api\/portal/, '').replace(/\/$/, '') || '/';
  if (!env.DB) return J({ ok: false, error: 'not_configured', message: 'The client portal is being set up. Please try again soon.' }, 503);
  const ip = req.headers.get('cf-connecting-ip') || 'x';
  try {
    await A.ensureSchema(env.DB);
    if (req.method === 'GET' && path === '/me') {
      const c = await A.sessionClient(env, req);
      return c ? J({ ok: true, client: A.publicClient(c) }) : J({ ok: false, error: 'unauthenticated' }, 401);
    }
    if (req.method !== 'POST' && !(req.method === 'GET' && path === '/admin/clients')) return J({ ok: false, error: 'method' }, 405);

    if (path.startsWith('/admin/')) {
      if (req.method === 'POST' && !(req.headers.get('x-yam-portal') === '1')) return J({ ok: false, error: 'csrf' }, 403);
      if (!(await adminOk(env, req, ip))) return J({ ok: false, error: 'forbidden', message: 'Wrong or missing admin key.' }, 403);
      return admin(env, req, path);
    }
    if (!A.csrfOk(req)) return J({ ok: false, error: 'csrf' }, 403);
    const b = await req.json().catch(() => ({}));

    if (path === '/login') {
      const user = A.cleanUser(b.username), pw = String(b.password || '').slice(0, 200);
      const kU = 'lu:' + user, kI = 'li:' + ip;
      if ((await A.limited(env.DB, kI, 30, 900)) || (user && (await A.limited(env.DB, kU, 8, 900)))) return J({ ok: false, error: 'rate', message: 'Too many attempts. Please wait 15 minutes and try again.' }, 429);
      const c = user ? await env.DB.prepare('SELECT * FROM clients WHERE username=?').bind(user).first() : null;
      // always do the same amount of work so timing does not reveal whether the username exists
      const salt = c ? c.pw_salt : '00'.repeat(16), h = await A.hashPw(pw, salt);
      if (!c || c.disabled || !A.safeEq(h, c.pw_hash)) return J({ ok: false, error: 'bad_login', message: 'Username or password is not correct.' }, 401);
      await A.clearLimit(env.DB, kU);
      const tok = await A.createSession(env.DB, c.id);
      await env.DB.prepare('UPDATE clients SET last_login=? WHERE id=?').bind(new Date().toISOString(), c.id).run();
      return J({ ok: true, client: A.publicClient(c) }, 200, { 'set-cookie': A.setCookie(tok) });
    }
    if (path === '/logout') { await A.destroySession(env.DB, req); return J({ ok: true }, 200, { 'set-cookie': A.clearCookie() }); }
    if (path === '/change-password') {
      const c = await A.sessionClient(env, req); if (!c) return J({ ok: false, error: 'unauthenticated' }, 401);
      if (await A.limited(env.DB, 'cp:' + c.id, 10, 900)) return J({ ok: false, error: 'rate', message: 'Too many attempts. Please wait.' }, 429);
      if (!A.safeEq(await A.hashPw(String(b.current || ''), c.pw_salt), c.pw_hash)) return J({ ok: false, message: 'Your current password is not correct.' }, 400);
      if (!A.goodPassword(b.next)) return J({ ok: false, message: 'New password must be at least 10 characters and include letters and numbers.' }, 400);
      if (String(b.next) === String(b.current)) return J({ ok: false, message: 'Please choose a different password.' }, 400);
      const salt = A.rand(16), hash = await A.hashPw(String(b.next), salt);
      await env.DB.batch([
        env.DB.prepare('UPDATE clients SET pw_hash=?, pw_salt=?, must_change=0 WHERE id=?').bind(hash, salt, c.id),
        env.DB.prepare('DELETE FROM sessions WHERE client_id=?').bind(c.id)
      ]);
      const tok = await A.createSession(env.DB, c.id);
      return J({ ok: true }, 200, { 'set-cookie': A.setCookie(tok) });
    }
    return J({ ok: false, error: 'not_found' }, 404);
  } catch (e) {
    return J({ ok: false, error: 'server', message: 'Something went wrong on our side. Please try again.' }, 500);
  }
}

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function hmac(secret, msg) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return b64u(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg))); }

function fromAddr(env) { const m = String(env.MAIL_FROM || env.ALERT_FROM || '').match(/[^<>\s"']+@[^<>\s"']+/); return 'YAM Logistics <' + (m ? m[0] : 'onboarding@yamlogistics.com') + '>'; }

async function admin(env, req, path) {
  const db = env.DB;
  if (req.method === 'GET' && path === '/admin/clients') {
    const r = await db.prepare('SELECT username,name,email,phone,disabled,must_change,kyc_status,kyc_ref,kyc_at,created_at,last_login FROM clients ORDER BY id DESC').all();
    return J({ ok: true, clients: r.results || [] });
  }
  const b = await req.json().catch(() => ({}));
  if (path === '/admin/create') {
    const name = clip(b.name, 120); if (name.length < 2) return J({ ok: false, message: 'Enter the client company name.' }, 400);
    let user = A.cleanUser(b.username) || A.cleanUser(name.split(/\s+/).slice(0, 2).join('.')) || 'client';
    if (!b.username) { // auto username: make unique with a short number
      for (let i = 0; i < 20; i++) { const cand = i ? user + (100 + Math.floor(Math.random() * 900)) : user; if (!(await db.prepare('SELECT 1 FROM clients WHERE username=?').bind(cand).first())) { user = cand; break; } }
    }
    if (await db.prepare('SELECT 1 FROM clients WHERE username=?').bind(user).first()) return J({ ok: false, message: 'That username is already used.' }, 409);
    const pw = A.tempPassword(), salt = A.rand(16), hash = await A.hashPw(pw, salt);
    await db.prepare('INSERT INTO clients (username,name,email,phone,pw_hash,pw_salt,must_change,created_at) VALUES (?,?,?,?,?,?,1,?)').bind(user, name, clip(b.email, 160), clip(b.phone, 40), hash, salt, new Date().toISOString()).run();
    return J({ ok: true, username: user, password: pw, name });
  }
  const user = A.cleanUser(b.username), c = user ? await db.prepare('SELECT id FROM clients WHERE username=?').bind(user).first() : null;
  if (!c) return J({ ok: false, message: 'No such client.' }, 404);
  if (path === '/admin/reset') {
    const pw = A.tempPassword(), salt = A.rand(16), hash = await A.hashPw(pw, salt);
    await db.batch([db.prepare('UPDATE clients SET pw_hash=?, pw_salt=?, must_change=1 WHERE id=?').bind(hash, salt, c.id), db.prepare('DELETE FROM sessions WHERE client_id=?').bind(c.id)]);
    await A.clearLimit(db, 'lu:' + user);
    return J({ ok: true, username: user, password: pw });
  }
  if (path === '/admin/status') {
    const st = String(b.status || ''); if (!['not_started', 'submitted', 'approved', 'needs_changes'].includes(st)) return J({ ok: false, message: 'Bad status.' }, 400);
    await db.prepare('UPDATE clients SET kyc_status=? WHERE id=?').bind(st, c.id).run();
    return J({ ok: true, username: user, status: st });
  }
  if (path === '/admin/mailtest') { // diagnostic: tries to send one small email and reports exactly what the mail service answered
    const to = clip(b.to, 160) || env.MAIL_TO || ''; const from = fromAddr(env);
    if (!env.RESEND_API_KEY) return J({ ok: false, message: 'No RESEND_API_KEY set.' });
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ from, to: [to], subject: 'YAM portal mail test', text: 'This is a test message from the YAM client portal.' }) });
    return J({ ok: r.ok, status: r.status, from: from.replace(/.*</, '').replace(/>.*/, ''), detail: (await r.text()).slice(0, 300) });
  }
  if (path === '/admin/files') { // signed one-hour download links for a client's submitted KYC files
    const row = await db.prepare('SELECT kyc_ref FROM clients WHERE id=?').bind(c.id).first();
    if (!row || !row.kyc_ref || !env.UPLOADS || !env.SIGNING_SECRET) return J({ ok: false, message: 'No stored submission for this client.' }, 404);
    const prefix = 'kyc/' + row.kyc_ref + '/', list = await env.UPLOADS.list({ prefix, limit: 200 }), exp = Math.floor(Date.now() / 1000) + 3600, origin = new URL(req.url).origin;
    const files = [];
    for (const o of list.objects) { const sig = await hmac(env.SIGNING_SECRET, 'file|' + o.key + '|' + exp); files.push({ name: o.key.slice(prefix.length), size: o.size, url: `${origin}/api/onboarding/file?k=${encodeURIComponent(o.key)}&exp=${exp}&sig=${sig}` }); }
    return J({ ok: true, ref: row.kyc_ref, files });
  }
  if (path === '/admin/disable') {
    const d = b.disabled ? 1 : 0;
    await db.batch([db.prepare('UPDATE clients SET disabled=? WHERE id=?').bind(d, c.id), db.prepare('DELETE FROM sessions WHERE client_id=?').bind(c.id)]);
    return J({ ok: true, username: user, disabled: !!d });
  }
  return J({ ok: false, error: 'not_found' }, 404);
}
