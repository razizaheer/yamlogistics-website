/* YAM client portal API (Cloudflare Pages Function, D1 binding "DB").
 *  POST /api/portal/login            {username, password}
 *  POST /api/portal/logout
 *  GET  /api/portal/me
 *  POST /api/portal/change-password  {current, next}
 *  GET  /api/portal/shipments        the client's own shipments, document list and what they still owe
 *  GET  /api/portal/file/<id>        one of the client's own files (?dl=1 to download)
 *  POST /api/portal/exit-view        ends a staff preview
 *  Admin (header x-admin-key = ADMIN_KEY secret, or the staff session it opens):
 *  POST /api/portal/admin/login      with the key or the owner's staff app password: opens a two-hour staff session (HttpOnly cookie)
 *  POST /api/portal/admin/logout     ends the staff session and any preview
 *  GET  /api/portal/admin/page       the staff page itself, only for an open staff session
 *  GET  /api/portal/admin/clients
 *  POST /api/portal/admin/create     {name, username?, email?, phone?}  -> returns the temporary password once
 *  POST /api/portal/admin/reset      {username}                         -> new temporary password once
 *  POST /api/portal/admin/disable    {username, disabled:true|false}
 *  POST /api/portal/admin/status     {username, status}   POST /api/portal/admin/files {username} -> signed links
 *  Shipments and documents (admin): GET /admin/accounts, GET /admin/account?code=, GET /admin/file/<id>?code=,
 *  POST /admin/account {name}, /admin/link {username, account}, /admin/view {account}, /admin/shipment {...}, /admin/doc {id, hidden},
 *  PUT  /admin/upload?account=&ship=&kind=&title=&date= (file as the body)
 */
import * as A from '../../_lib/auth.js';
import * as D from '../../_lib/docs.js';
import * as P from '../../_lib/staff-page.js';
import * as O from '../../_lib/owed.js';

const J = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } });
const cookies = (r, ...list) => { list.forEach((c) => r.headers.append('set-cookie', c)); return r; };
const clip = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

// 'key' when the right admin key came with the request, 'session' for an open staff session, 'wait' after too many wrong tries, else false
async function adminOk(env, req, ip, login) {
  const key = env.ADMIN_KEY; if (!key || key.length < 16) return false;
  const given = req.headers.get('x-admin-key') || '';
  if (!given) return A.csrfOk(req) && (await A.staffOk(env, req)) ? 'session' : false;
  if (await A.limited(env.DB, 'adm:' + ip, 20, 900)) return 'wait';
  const ok = A.safeEq(await A.sha256(given), await A.sha256(key));
  if (ok) await A.clearLimit(env.DB, 'adm:' + ip); // only wrong keys count, so staff can add many documents in a row
  return ok ? 'key' : login ? ownerOk(env, given, ip) : false;
}
// One password for the owner everywhere: the staff app ("HR" service binding) says whether it is right, nothing is kept here.
// Stops after four wrong tries, one before the staff app would lock the owner out there.
async function ownerOk(env, given, ip) {
  if (!env.HR) return false;
  if (await A.limited(env.DB, 'su:owner', 4, 900)) return 'wait';
  const r = await env.HR.fetch('https://staff.yamlogistics.com/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ owner: true, pin: given.slice(0, 200) }) }).catch(() => null);
  const j = r && r.ok ? await r.json().catch(() => ({})) : {};
  if (j.role !== 'owner') return false;
  await A.clearLimit(env.DB, 'su:owner'); await A.clearLimit(env.DB, 'adm:' + ip);
  return 'key';
}

export async function onRequest({ request: req, env }) {
  const env0 = env;
  const url = new URL(req.url), path = url.pathname.replace(/^\/api\/portal/, '').replace(/\/$/, '') || '/';
  if (!env.DB) return J({ ok: false, error: 'not_configured', message: 'The client portal is being set up. Please try again soon.' }, 503);
  const ip = req.headers.get('cf-connecting-ip') || 'x';
  // TEST COPY ONLY, never merge: look, never change. No client logins, uploads, links or edits, and the real papers can only be read.
  if (env.TEST_COPY) {
    const ok = req.method === 'GET' ? /^\/(me|shipments|file\/[a-z0-9]+|admin\/(page|accounts|account|clients|file\/[a-z0-9]+))$/ : req.method === 'POST' ? /^\/(exit-view|logout|admin\/(login|logout|view))$/ : /^$/;
    if (!ok.test(path)) return J({ ok: false, error: 'test_copy', message: 'This is a test copy, so nothing can be changed here.' }, 403);
    env = { DB: env.DB, HR: env.HR, INVOICES: env.INVOICES, ADMIN_KEY: env.ADMIN_KEY, SIGNING_SECRET: env.SIGNING_SECRET, DOCS: env.DOCS && { get: (k) => env0.DOCS.get(k) } };
  }
  try {
    await A.ensureSchema(env.DB);
    await D.ensureSchema(env.DB);
    if (req.method === 'GET' && path === '/me') {
      const v = await D.previewOf(env, req);
      if (v) return J({ ok: true, client: { username: '', name: v.name, email: '', mustChange: false, kycStatus: 'not_started', kycRef: '', kycAt: '', preview: true } });
      const c = await A.sessionClient(env, req);
      return c ? J({ ok: true, client: A.publicClient(c) }) : J({ ok: false, error: 'unauthenticated', staff: await A.staffOk(env, req) }, 401);
    }
    if (req.method === 'GET' && (path === '/shipments' || path.startsWith('/file/'))) return papers(env, req, url, path);
    if (req.method !== 'POST' && !(req.method === 'GET' && path.startsWith('/admin/')) && !(req.method === 'PUT' && path === '/admin/upload')) return J({ ok: false, error: 'method' }, 405);

    if (path.startsWith('/admin/')) {
      if (req.method !== 'GET' && !(req.headers.get('x-yam-portal') === '1')) return J({ ok: false, error: 'csrf' }, 403);
      if (req.method === 'POST' && path === '/admin/logout') { await A.destroyStaff(env, req); return cookies(J({ ok: true }), A.clearStaff(), D.clearPreview()); }
      const how = await adminOk(env, req, ip, req.method === 'POST' && path === '/admin/login');
      if (how === 'wait') return J({ ok: false, error: 'rate', message: 'Too many wrong tries. Please wait 15 minutes and try again.' }, 429);
      if (!how) return J({ ok: false, error: 'forbidden', message: 'Wrong or missing password.' }, 403);
      if (req.method === 'POST' && path === '/admin/login') return how === 'key' ? cookies(J({ ok: true }), await A.createStaff(env)) : J({ ok: true });
      if (req.method === 'GET' && path === '/admin/page') return J({ ok: true, html: P.HTML, js: P.SCRIPT });
      const r = (await adminDocs(env, req, url, path)) || (await admin(env, req, path));
      // a staff page opened before staff sessions existed still sends the key: a preview started there opens a session too, so All Clients works
      return how === 'key' && path === '/admin/view' && r.ok ? cookies(r, await A.createStaff(env)) : r;
    }
    if (!A.csrfOk(req)) return J({ ok: false, error: 'csrf' }, 403);
    const b = await req.json().catch(() => ({}));

    if (path === '/exit-view') return J({ ok: true }, 200, { 'set-cookie': D.clearPreview() });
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
      await A.destroyStaff(env, req); // a client signing in on this browser must not leave the staff page open behind them
      return cookies(J({ ok: true, client: A.publicClient(c) }), A.setCookie(tok), D.clearPreview(), A.clearStaff());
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

async function papers(env, req, url, path) {
  const v = await D.viewer(env, req); if (!v) return J({ ok: false, error: 'unauthenticated' }, 401);
  if (path === '/shipments') {
    if (!v.acct) return J({ ok: true, shipments: [], documents: [], linked: false });
    const [all, book] = await Promise.all([D.listAll(env, v.acct), O.ledger(env, v.acct)]);
    // newest bills missing: no total is better than one that is too low
    return J({ ok: true, linked: true, ...all, owed: all.partial ? null : O.owed(book, all.shipments, all.documents) });
  }
  if (!v.acct) return J({ ok: false, error: 'not_found', message: 'This document is not available.' }, 404);
  if (await A.limited(env.DB, 'dl:' + v.key, 1500, 3600)) return J({ ok: false, error: 'rate', message: 'Too many downloads in a short time. Please try again in an hour.' }, 429);
  let r;
  try { r = await D.openFile(env, v.acct, path.slice(6), url.searchParams.get('dl') === '1'); } catch (e) { return J({ ok: false, error: 'busy', message: 'This document could not be opened just now. Please try again in a minute.' }, 503); }
  return r || J({ ok: false, error: 'not_found', message: 'This document is not available.' }, 404);
}

const day = (v) => (/^\d{4}-\d\d-\d\d$/.test(String(v || '')) ? String(v) : '');
const many = (v, n = 20) => String(v || '').split(/[,;\n]+/).map((x) => clip(x, 60)).filter(Boolean).slice(0, n);

// staff side of shipments and documents; returns null for anything it does not handle
async function adminDocs(env, req, url, path) {
  const db = env.DB, q = url.searchParams;
  if (req.method === 'GET') {
    if (path === '/admin/accounts') {
      const r = await db.prepare(`SELECT a.code, a.name, a.inv_client, (SELECT COUNT(*) FROM shipments s WHERE s.acct=a.code) ships, (SELECT COUNT(*) FROM documents d WHERE d.acct=a.code) docs, (SELECT COUNT(*) FROM documents d WHERE d.acct=a.code AND d.hidden=1) hidden,
        (SELECT group_concat(c.username, ', ') FROM client_accounts l JOIN clients c ON c.id=l.client_id WHERE l.acct=a.code) logins FROM accounts a ORDER BY ships DESC, a.name`).all();
      return J({ ok: true, accounts: r.results || [], storage: !!env.DOCS, live: !!env.INVOICES });
    }
    if (path === '/admin/account') {
      const a = await D.account(db, q.get('code')); if (!a) return J({ ok: false, message: 'No such client.' }, 404);
      const [s, d] = await Promise.all([db.prepare('SELECT * FROM shipments WHERE acct=? ORDER BY date DESC').bind(a.code).all(), db.prepare('SELECT id,ship,kind,title,date,size,hidden,note FROM documents WHERE acct=? ORDER BY date DESC').bind(a.code).all()]);
      return J({ ok: true, account: a, shipments: (s.results || []).map(D.shipOut), documents: d.results || [] });
    }
    if (path.startsWith('/admin/file/')) {
      const a = await D.account(db, q.get('code'));
      return (a && (await D.openFile(env, a, path.slice(12), false, true))) || J({ ok: false, message: 'No such document.' }, 404);
    }
    return path === '/admin/clients' ? null : J({ ok: false, error: 'not_found' }, 404);
  }
  if (req.method === 'PUT') {
    if (!env.DOCS) return J({ ok: false, message: 'Document storage is not connected yet.' }, 503);
    const a = await D.account(db, q.get('account')); if (!a) return J({ ok: false, message: 'Choose the client.' }, 400);
    const kind = q.get('kind'), title = clip(q.get('title'), 120), ship = q.get('ship') || null;
    if (!D.KINDS.includes(kind) || !title) return J({ ok: false, message: 'Choose the document type and give it a name.' }, 400);
    if (ship && !(await db.prepare('SELECT 1 FROM shipments WHERE id=? AND acct=?').bind(ship, a.code).first())) return J({ ok: false, message: 'That shipment belongs to another client.' }, 400);
    if (Number(req.headers.get('content-length') || 0) > 26214400) return J({ ok: false, message: 'The file is larger than 25 MB.' }, 413);
    const buf = await req.arrayBuffer(), h = new Uint8Array(buf.slice(0, 5));
    if (buf.byteLength > 26214400) return J({ ok: false, message: 'The file is larger than 25 MB.' }, 413);
    const mime = h[0] === 0x25 && h[1] === 0x50 && h[2] === 0x44 && h[3] === 0x46 ? 'application/pdf' : h[0] === 0xff && h[1] === 0xd8 ? 'image/jpeg' : h[0] === 0x89 && h[1] === 0x50 && h[2] === 0x4e && h[3] === 0x47 ? 'image/png' : '';
    if (!mime) return J({ ok: false, message: 'Only PDF, JPG and PNG files can be added.' }, 400);
    const id = A.rand(12), no = kind === 'yam' ? (title.match(/\d{3,}(?:-\d+)?/) || [''])[0] : '';
    await env.DOCS.put(D.fileKey(a.code, id), buf, { httpMetadata: { contentType: mime } });
    await db.prepare('INSERT INTO documents (id,acct,ship,kind,title,date,size,mime,no,added_at) VALUES (?,?,?,?,?,?,?,?,?,?)').bind(id, a.code, ship, kind, title, day(q.get('date')) || new Date().toISOString().slice(0, 10), buf.byteLength, mime, no, new Date().toISOString()).run();
    return J({ ok: true, id });
  }
  if (!['/admin/account', '/admin/link', '/admin/view', '/admin/shipment', '/admin/doc'].includes(path)) return null;
  const b = await req.json().catch(() => ({}));
  if (path === '/admin/account') {
    const name = clip(b.name, 120), code = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
    if (code.length < 2) return J({ ok: false, message: 'Enter the client company name.' }, 400);
    if (await db.prepare('SELECT 1 FROM accounts WHERE code=? OR lower(name)=lower(?)').bind(code, name).first()) return J({ ok: false, message: 'That client is already in the list.' }, 409);
    await db.prepare('INSERT INTO accounts (code,name) VALUES (?,?)').bind(code, name).run();
    return J({ ok: true, code });
  }
  if (path === '/admin/doc') {
    const r = await db.prepare('UPDATE documents SET hidden=? WHERE id=?').bind(b.hidden ? 1 : 0, String(b.id || '')).run();
    return r.meta.changes ? J({ ok: true }) : J({ ok: false, message: 'No such document.' }, 404);
  }
  if (path === '/admin/link') {
    const c = await db.prepare('SELECT id FROM clients WHERE username=?').bind(A.cleanUser(b.username)).first(); if (!c) return J({ ok: false, message: 'No such login.' }, 404);
    if (!b.account) { await db.prepare('DELETE FROM client_accounts WHERE client_id=?').bind(c.id).run(); return J({ ok: true }); }
    const a = await D.account(db, b.account); if (!a) return J({ ok: false, message: 'No such client.' }, 404);
    await db.prepare('INSERT OR REPLACE INTO client_accounts (client_id,acct) VALUES (?,?)').bind(c.id, a.code).run();
    return J({ ok: true });
  }
  const a = await D.account(db, b.account); if (!a) return J({ ok: false, message: 'Choose the client.' }, 400);
  if (path === '/admin/view') {
    if (!env.SIGNING_SECRET) return J({ ok: false, message: 'Preview is not set up.' }, 503);
    return J({ ok: true }, 200, { 'set-cookie': await D.previewCookie(env, a.code) });
  }
  // add a shipment
  const date = day(b.date), imp = b.dir === 'Import', cn = many(b.customs);
  if (!date) return J({ ok: false, message: 'Enter the shipment date.' }, 400);
  if (!cn.length && !clip(b.transport, 60) && !clip(b.refs, 60)) return J({ ok: false, message: 'Enter at least one number: shipping bill, bill of entry, AWB, B/L or client invoice.' }, 400);
  const air = b.mode !== 'Sea', id = A.rand(12), num = (v) => (Number(v) > 0 ? Number(v) : null);
  await db.prepare('INSERT INTO shipments (id,acct,date,dir,mode,refs,customs,awb,bl,origin,dest,pkgs,weight,goods,cleared) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(id, a.code, date, imp ? 'Import' : b.dir === 'Re-export' ? 'Re-export' : 'Export', air ? 'Air' : 'Sea', JSON.stringify(many(b.refs)), JSON.stringify(cn.map((no) => ({ t: imp ? 'BOE' : 'SB', no, d: date, c: day(b.cleared) }))), JSON.stringify(air ? many(b.transport) : []), air ? '' : clip(b.transport, 60), clip(b.from, 80), clip(b.to, 80), num(b.pkgs), num(b.weight), clip(b.goods, 120), day(b.cleared)).run();
  return J({ ok: true, id });
}

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function hmac(secret, msg) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return b64u(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg))); }

function fromAddr(env) { const m = String(env.MAIL_FROM || env.ALERT_FROM || '').match(/[^<>\s"']+@[^<>\s"']+/); return 'YAM Logistics <' + (m ? m[0] : 'onboarding@yamlogistics.com') + '>'; }

async function admin(env, req, path) {
  const db = env.DB;
  if (req.method === 'GET' && path === '/admin/clients') {
    const r = await db.prepare('SELECT username,name,email,phone,disabled,must_change,kyc_status,kyc_ref,kyc_at,created_at,last_login,(SELECT acct FROM client_accounts WHERE client_id=clients.id) account FROM clients ORDER BY id DESC').all();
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
    const acct = b.account ? await D.account(db, b.account) : null; if (b.account && !acct) return J({ ok: false, message: 'No such client.' }, 404);
    const pw = A.tempPassword(), salt = A.rand(16), hash = await A.hashPw(pw, salt);
    await db.prepare('INSERT INTO clients (username,name,email,phone,pw_hash,pw_salt,must_change,created_at) VALUES (?,?,?,?,?,?,1,?)').bind(user, name, clip(b.email, 160), clip(b.phone, 40), hash, salt, new Date().toISOString()).run();
    if (acct) await db.prepare('INSERT OR REPLACE INTO client_accounts (client_id,acct) SELECT id, ? FROM clients WHERE username=?').bind(acct.code, user).run();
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
