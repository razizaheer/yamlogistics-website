// Client portal: each client's own shipments and documents.
// Tables in D1 "DB"; the files sit in a private R2 bucket (binding "DOCS") and only leave it through openFile() below,
// after the login has been matched to the client the file belongs to.
// Optional service binding "INVOICES" (entrypoint PortalRead of the invoicing system) adds new final bills by itself.
import * as A from './auth.js';

export const SCHEMA = [
  // one row per client company; inv_client = the same client's id in the invoicing system
  `CREATE TABLE IF NOT EXISTS accounts (code TEXT PRIMARY KEY, name TEXT NOT NULL, inv_client INTEGER)`,
  // which company a login belongs to (a company can have several logins)
  `CREATE TABLE IF NOT EXISTS client_accounts (client_id INTEGER PRIMARY KEY, acct TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS shipments (id TEXT PRIMARY KEY, acct TEXT NOT NULL, date TEXT NOT NULL, dir TEXT NOT NULL, mode TEXT NOT NULL, refs TEXT NOT NULL DEFAULT '[]', customs TEXT NOT NULL DEFAULT '[]', awb TEXT NOT NULL DEFAULT '[]', bl TEXT NOT NULL DEFAULT '', containers TEXT NOT NULL DEFAULT '[]', origin TEXT NOT NULL DEFAULT '', dest TEXT NOT NULL DEFAULT '', pkgs INTEGER, weight REAL, goods TEXT NOT NULL DEFAULT '', carrier TEXT NOT NULL DEFAULT '', cleared TEXT NOT NULL DEFAULT '', bill TEXT NOT NULL DEFAULT '')`,
  `CREATE INDEX IF NOT EXISTS shipments_acct ON shipments (acct, date)`,
  `CREATE TABLE IF NOT EXISTS documents (id TEXT PRIMARY KEY, acct TEXT NOT NULL, ship TEXT, kind TEXT NOT NULL, title TEXT NOT NULL, date TEXT NOT NULL DEFAULT '', pages INTEGER, size INTEGER NOT NULL, mime TEXT NOT NULL DEFAULT 'application/pdf', no TEXT NOT NULL DEFAULT '', total REAL, currency TEXT NOT NULL DEFAULT '', hidden INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', added_at TEXT NOT NULL DEFAULT '', staff INTEGER NOT NULL DEFAULT 0, nos TEXT NOT NULL DEFAULT '')`,
  `CREATE INDEX IF NOT EXISTS documents_acct ON documents (acct, date)`
];
// staff = 1: a paper for the office only, never sent to a client. nos: numbers printed on the paper, as "sb:1234567 awb:..." (for the search).
const ADDED = ['staff INTEGER NOT NULL DEFAULT 0', "nos TEXT NOT NULL DEFAULT ''"];
let ready = false;
export async function ensureSchema(db) {
  if (ready) return; await db.batch(SCHEMA.map((s) => db.prepare(s)));
  try { await db.prepare('SELECT staff, nos FROM documents LIMIT 1').first(); } catch (e) { for (const c of ADDED) { try { await db.prepare('ALTER TABLE documents ADD COLUMN ' + c).run(); } catch (e2) { /* added by a parallel request */ } } }
  ready = true;
}

export const KINDS = ['yam', 'sb', 'be', 'awb', 'bl', 'inv', 'pl', 'coo', 'cepa', 'tc', 'acm', 'do', 'oth'];
export const MIMES = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' };
export const fileKey = (acct, id) => `d/${acct}/${id}`;
const arr = (t) => { try { const v = JSON.parse(t); return Array.isArray(v) ? v : []; } catch { return []; } };

export const shipOut = (s) => ({ id: s.id, date: s.date, dir: s.dir, mode: s.mode, refs: arr(s.refs), customs: arr(s.customs), awb: arr(s.awb), bl: s.bl, containers: arr(s.containers), from: s.origin, to: s.dest, pkgs: s.pkgs, weight: s.weight, goods: s.goods, carrier: s.carrier, cleared: s.cleared, bill: s.bill });
const docOut = (d) => ({ id: d.id, ship: d.ship || '', kind: d.kind, title: d.title, date: d.date, pages: d.pages, size: d.size, no: d.no, total: d.total, currency: d.currency, nos: d.nos || '' });

export const account = (db, code) => db.prepare('SELECT code, name, inv_client FROM accounts WHERE code=?').bind(String(code || '')).first();

// ---- staff preview: a signed, short-lived cookie that shows one client's pages read-only ----
const PRE = 'yam_portal_view', PRE_HOURS = 2;
async function sign(env, msg) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.SIGNING_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode('portal-view|' + msg)))].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export async function previewCookie(env, code) {
  const exp = Math.floor(Date.now() / 1000) + PRE_HOURS * 3600;
  return `${PRE}=${code}.${exp}.${await sign(env, code + '|' + exp)}; Path=/; Max-Age=${PRE_HOURS * 3600}; HttpOnly; Secure; SameSite=Strict`;
}
export const clearPreview = () => `${PRE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;
export async function previewOf(env, req) {
  if (!env.SIGNING_SECRET) return null;
  const m = (req.headers.get('Cookie') || '').match(new RegExp('(?:^|;\\s*)' + PRE + '=([a-z0-9-]{1,40})\\.(\\d{10})\\.([a-f0-9]{64})'));
  if (!m || Number(m[2]) < Date.now() / 1000 || !A.safeEq(await sign(env, m[1] + '|' + m[2]), m[3])) return null;
  return account(env.DB, m[1]);
}

// Who is asking: the company whose papers may be shown. The company always comes from the login on our side, never from the request.
export async function viewer(env, req) {
  const p = await previewOf(env, req); if (p) return { acct: p, preview: true, key: 'staff' };
  const c = await A.sessionClient(env, req); if (!c || c.must_change) return null;
  const acct = await env.DB.prepare('SELECT a.code, a.name, a.inv_client FROM client_accounts l JOIN accounts a ON a.code=l.acct WHERE l.client_id=?').bind(c.id).first();
  return { acct: acct || null, preview: false, key: 'c' + c.id };
}

// ---- new bills from the invoicing system ----
const P_KIND = { sb: 'sb', be: 'be', awb: 'awb', bl: 'bl', inv: 'inv', tc: 'tc', acm: 'acm', do: 'do' };
const P_NAME = { do: 'Delivery order receipt', tc: 'Terminal charges receipt', acm: 'Airline or cargo receipt', wh: 'Warehouse receipt', rc: 'Receipt' };
const flat = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const strs = (l) => (Array.isArray(l) ? l : []).filter((x) => x && x.no).map((x) => ({ no: String(x.no), date: String(x.date || '') }));

async function liveBills(env, acct) {
  if (!env.INVOICES || !acct.inv_client) return { bills: [], down: false };
  try {
    const r = await Promise.race([env.INVOICES.listInvoices(Number(acct.inv_client)), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 6000))]);
    return { bills: Array.isArray(r) ? r : [], down: false };
  } catch (e) { return { bills: [], down: true }; }
}
// Puts each new bill and its papers on the shipment it belongs to; a bill for a shipment we do not hold yet makes one.
export function mergeBills(ships, docs, bills) {
  const have = new Set(docs.filter((d) => d.kind === 'yam').map((d) => flat(d.no))), at = {};
  for (const pass of ['main', 'reimb']) for (const b of bills) {
    if ((b.kind === 'reimb') !== (pass === 'reimb') || have.has(flat(b.no))) continue;
    const r = b.refs || {}, sb = strs(r.sb), be = strs(r.be), nos = [...sb, ...be].map((x) => flat(x.no)), awb = flat(r.awb), bl = flat(r.bl);
    let s = pass === 'reimb' ? at[b.parentId] : null;
    if (!s && nos.length) s = ships.find((x) => x.customs.some((c) => nos.includes(flat(c.no))));
    if (!s && !nos.length && awb.length > 7) s = ships.find((x) => x.awb.some((a) => flat(a) === awb));
    if (!s && !nos.length && bl.length > 5) s = ships.find((x) => flat(x.bl) === bl);
    if (!s && (nos.length || awb || bl)) {
      s = { id: 'b' + b.id, date: ([...sb, ...be].map((x) => x.date).filter(Boolean).sort()[0]) || b.date, dir: be.length ? 'Import' : sb.length ? 'Export' : '', mode: awb ? 'Air' : bl ? 'Sea' : '', refs: r.invoiceNo ? [String(r.invoiceNo)] : [], customs: [...sb.map((x) => ({ t: 'SB', no: x.no, d: x.date, c: '' })), ...be.map((x) => ({ t: 'BOE', no: x.no, d: x.date, c: '' }))], awb: r.awb ? [String(r.awb)] : [], bl: String(r.bl || ''), containers: [], from: '', to: '', pkgs: null, weight: null, goods: '', carrier: '', cleared: '', bill: '' };
      ships.push(s);
    }
    if (s) { at[b.id] = s; if (!s.bill) s.bill = String(b.no); }
    docs.push({ id: 'i' + b.id, ship: s ? s.id : '', kind: 'yam', title: (/^yam/i.test(b.no) ? 'Invoice ' : 'YAM invoice ') + b.no, date: b.date, pages: null, size: null, no: String(b.no), total: b.total, currency: b.currency || 'INR' });
    for (const p of b.papers || []) docs.push({ id: 'p' + p.fileId, ship: s ? s.id : '', kind: P_KIND[p.kind] || 'oth', title: P_NAME[p.kind] || String(p.name || 'Document'), date: b.date, pages: null, size: null, no: '', total: null, currency: '' });
  }
}

export async function listAll(env, acct) {
  const db = env.DB;
  const [s, d, live] = await Promise.all([
    db.prepare('SELECT * FROM shipments WHERE acct=?').bind(acct.code).all(),
    db.prepare('SELECT * FROM documents WHERE acct=? AND hidden=0 AND staff=0').bind(acct.code).all(),
    liveBills(env, acct)]);
  const ships = (s.results || []).map(shipOut), docs = (d.results || []).map(docOut);
  mergeBills(ships, docs, live.bills);
  const newest = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
  return { shipments: ships.sort(newest), documents: docs.sort(newest), partial: live.down };
}

// Staff page only: every client's shipments and papers in one list, office papers included and marked.
export async function listEverything(env) {
  const db = env.DB, [a, s, d] = await Promise.all([db.prepare('SELECT code, name, inv_client FROM accounts').all(), db.prepare('SELECT * FROM shipments').all(), db.prepare('SELECT * FROM documents WHERE hidden=0').all()]);
  const out = { shipments: [], documents: [], partial: false };
  await Promise.all((a.results || []).map(async (c) => {
    const ships = (s.results || []).filter((x) => x.acct === c.code).map(shipOut), docs = (d.results || []).filter((x) => x.acct === c.code).map((x) => ({ ...docOut(x), staff: x.staff })), live = await liveBills(env, c);
    mergeBills(ships, docs, live.bills); if (live.down) out.partial = true;
    for (const x of [...ships, ...docs]) { x.acct = c.code; x.company = c.name; }
    out.shipments.push(...ships); out.documents.push(...docs);
  }));
  const newest = (x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0);
  out.shipments.sort(newest); out.documents.sort(newest); return out;
}

// ---- opening a file ----
const safeName = (s) => String(s).replace(/[^A-Za-z0-9 ._()-]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 120) || 'document';
function send(body, name, mime, size, download) {
  const ext = MIMES[mime]; if (!ext) return null;
  name = safeName(name); if (!name.toLowerCase().endsWith('.' + ext)) name += '.' + ext;
  const h = { 'content-type': mime, 'content-disposition': `${download ? 'attachment' : 'inline'}; filename="${name}"`, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer' };
  if (size) h['content-length'] = String(size);
  return new Response(body, { headers: h });
}
// Returns a Response, or null when the file does not exist OR belongs to someone else (the two look the same to the asker).
export async function openFile(env, acct, id, download, showHidden = false, staff = false) {
  const live = /^([ip])(\d{1,12})$/.exec(id);
  if (live) {
    if (!env.INVOICES || !acct.inv_client) return null;
    const n = Number(live[2]), f = live[1] === 'i' ? await env.INVOICES.invoicePdf(Number(acct.inv_client), n) : await env.INVOICES.paper(Number(acct.inv_client), n);
    return f ? send(f.bytes, f.name, f.contentType, f.bytes.byteLength, download) : null;
  }
  if (!/^[a-f0-9]{24}$/.test(id) || !env.DOCS) return null;
  const d = await env.DB.prepare('SELECT id, acct, title, mime, hidden, staff FROM documents WHERE id=? AND acct=?').bind(id, acct.code).first();
  if (!d || (d.hidden && !showHidden) || (d.staff && !staff && !showHidden)) return null;
  const o = await env.DOCS.get(fileKey(d.acct, d.id));
  return o ? send(o.body, d.title, d.mime, o.size, download) : null;
}
