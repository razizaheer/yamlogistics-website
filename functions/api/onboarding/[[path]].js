/* YAM onboarding API - Cloudflare Pages Function.
 * Routes (all under /api/onboarding):
 *   GET  /config              what is switched on (OTP channels, online checks, DigiLocker, Turnstile)
 *   POST /otp/send            {channel:'email'|'sms'|'whatsapp', to}         -> {ok, token}
 *   POST /otp/state           {id}                                         -> {ok, state:'waiting'|'delivered'|'failed'} (WhatsApp only)
 *   POST /otp/verify          {channel, to, code, token}                     -> {ok, proof}
 *   POST /verify              {type:'pan'|'gstin'|'iec'|'cin'|'bank', ...}   -> {ok, status:'verified'|'failed', data, proof}
 *   POST /aadhaar/start       {ref, idx}  GET /aadhaar/status?ref=&idx=     (DigiLocker consent flow via provider)
 *   POST /submit              multipart: data (JSON), pack (PDF), file0..N   -> {ok, ref, emailed}
 *   GET  /file?k=&exp=&sig=   signed download link used inside the email for large attachments
 *
 * Secrets / bindings: see SETUP.md. Nothing is "verified" unless a provider call succeeded and echoed the number back.
 */
import V from '../../_lib/validators.js';
import { sessionClient, csrfOk, limited as dbLimited } from '../../_lib/auth.js';

const enc = new TextEncoder();
const J = (o, status = 200, extra = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra } });
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- crypto helpers ---------- */
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function hmac(secret, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
function safeEq(a, b) { a = String(a); b = String(b); if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
const secretOf = (env) => env.SIGNING_SECRET || '';
function randCode() { const a = new Uint32Array(1); crypto.getRandomValues(a); return String(a[0] % 1000000).padStart(6, '0'); }

/* ---------- config ---------- */
const flags = (env) => ({
  otp: { email: !!(secretOf(env) && (env.RESEND_API_KEY || env.EMAIL)), sms: !!(secretOf(env) && env.SMS_WEBHOOK_URL), whatsapp: false /* see allFlags */ },
  verify: !env.SIGNING_SECRET ? {} : cfOn(env) ? { pan: true, gstin: true, iec: false, cin: true, bank: true } : env.VERIFY_KEY ? { pan: true, gstin: true, iec: !!env.VERIFY_ENDPOINTS, cin: true, bank: true } : {},
  aadhaar: !!((cfOn(env) || env.VERIFY_KEY) && env.DIGILOCKER_ENABLED === '1'),
  turnstileSiteKey: env.TURNSTILE_SITE_KEY || ''
});

// the WhatsApp code is on only when the Worker that runs YAM's number says so (its setting kyc_code, after Meta has approved the message)
async function allFlags(env) {
  const f = flags(env);
  if (secretOf(env) && env.WACODE) try { f.otp.whatsapp = !!(await env.WACODE.ready()); } catch { }
  return f;
}
/* one spelling of a mobile for codes and proofs. "+65 9123 4567" must not be read as an Indian number because it happens to have ten digits */
const mobileKey = (v) => { const t = String(v || '').trim(), n = t.replace(/\D/g, '').replace(/^00/, ''); return /^(\+|00)/.test(t) && !/^91/.test(n) ? '+' + n : V.isMobileIN(t) ? V.normMobileIN(t) : n; };

function cors(env, req) {
  const o = env.ALLOW_ORIGIN; if (!o) return {};
  const origin = req.headers.get('origin');
  const allowed = o.split(',').map((s) => s.trim());
  if (origin && allowed.includes(origin)) return { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET,POST,OPTIONS', vary: 'origin' };
  return {};
}

async function turnstileOk(env, token, ip) {
  if (!env.TURNSTILE_SECRET) return true;
  if (!token) return false;
  const fd = new FormData(); fd.append('secret', env.TURNSTILE_SECRET); fd.append('response', token); if (ip) fd.append('remoteip', ip);
  try { const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: fd }); return !!(await r.json()).success; } catch { return false; }
}

/* optional KV rate limit: key -> count per window */
async function limited(env, key, max, windowSec) {
  if (!env.DB) return false;
  try { return await dbLimited(env.DB, 'rl:' + key, max, windowSec); } catch { return false; }
}

/* ---------- email ---------- */
const toB64 = (u8) => { let s = ''; const c = 0x8000; for (let i = 0; i < u8.length; i += c) s += String.fromCharCode.apply(null, u8.subarray(i, i + c)); return btoa(s); };
function fromAddr(env) { const m = String(env.MAIL_FROM || env.ALERT_FROM || '').match(/[^<>\s"']+@[^<>\s"']+/); return 'YAM Logistics <' + (m ? m[0] : 'onboarding@yamlogistics.com') + '>'; }
async function sendMail(env, { to, subject, html, text, attachments = [], replyTo }) {
  const from = fromAddr(env);
  if (env.RESEND_API_KEY) {
    const body = { from, to: Array.isArray(to) ? to : [to], subject, html, text, reply_to: replyTo, attachments: attachments.map((a) => ({ filename: a.filename, content: toB64(a.bytes) })) };
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error('resend ' + r.status + ' ' + (await r.text()).slice(0, 200));
    return;
  }
  if (env.EMAIL && env.EMAIL.send) {
    const m = { from, to: Array.isArray(to) ? to : [to], subject, html, text, attachments: attachments.map((a) => ({ content: toB64(a.bytes), filename: a.filename, type: a.type || 'application/octet-stream', disposition: 'attachment' })) };
    if (replyTo) m.replyTo = replyTo;
    await env.EMAIL.send(m);
    return;
  }
  throw new Error('no_mail_transport');
}

/* ---------- OTP ---------- */
async function otpSend(env, req, body) {
  const ch = body.channel, to = body.channel === 'email' ? String(body.to || '').trim() : mobileKey(body.to);
  const fl = (await allFlags(env)).otp;
  if (!fl[ch]) return J({ ok: false, error: 'not_configured', message: 'Code verification is not switched on for this channel yet.' }, 200);
  if (ch === 'email' ? !V.isEmail(to) : !(V.isMobileIN(to) || V.isPhoneIntl(to) || /^\+?\d{10,15}$/.test(to))) return J({ ok: false, error: 'bad_target', message: 'That does not look right.' }, 400);
  const ip = req.headers.get('cf-connecting-ip') || '';
  if (!(await turnstileOk(env, body.ts, ip))) return J({ ok: false, error: 'bot', message: 'Please complete the security check and retry.' }, 403);
  if ((await limited(env, 'otp:' + to, 5, 3600)) || (await limited(env, 'otpip:' + ip, 30, 3600))) return J({ ok: false, error: 'rate', message: 'Too many codes requested. Please wait a while and try again.' }, 429);
  const code = randCode(), exp = Date.now() + 10 * 60 * 1000, secret = secretOf(env);
  const h = await hmac(secret, ['otp', ch, to, code, exp].join('|'));
  const token = b64u(enc.encode(JSON.stringify({ ch, to, exp, h })));
  const co = env.COMPANY_NAME || 'YAM Logistics';
  try {
    if (ch === 'email') await sendMail(env, { to, subject: `${code} is your ${co} verification code`, text: `Your verification code is ${code}. It is valid for 10 minutes. If you did not ask for it, ignore this email.`, html: `<p>Your verification code is <b style="font-size:20px;letter-spacing:3px">${code}</b></p><p>Valid for 10 minutes. If you did not request it, ignore this email.</p>` });
    else if (ch === 'whatsapp') {
      const r = await env.WACODE.send({ to: to[0] === '+' ? to.slice(1) : to.length === 10 ? '91' + to : to, code });
      if (!r || !r.ok) { console.log('wa code', r && r.status); return J({ ok: false, error: 'wa_failed', call: true, message: 'WhatsApp could not send a code to this number. Check the number, or go on without the code.' }); }
      return J({ ok: true, token, id: r.id });
    } else {
      const r = await fetch(env.SMS_WEBHOOK_URL, { method: 'POST', headers: { 'content-type': 'application/json', ...(env.SMS_WEBHOOK_TOKEN ? { authorization: 'Bearer ' + env.SMS_WEBHOOK_TOKEN } : {}) }, body: JSON.stringify({ to, otp: code, message: `${code} is your ${co} verification code. Valid for 10 minutes.` }) });
      if (!r.ok) throw new Error('sms ' + r.status);
    }
  } catch (e) { return J({ ok: false, error: 'send_failed', message: 'We could not send the code right now.' }, 502); }
  return J({ ok: true, token });
}
async function otpVerify(env, body) {
  const { channel: ch, to, code, token } = body;
  if (!token || !code) return J({ ok: false, message: 'Enter the code.' }, 400);
  if (await limited(env, 'otpv:' + String(token).slice(-43), 8, 900)) return J({ ok: false, message: 'Too many tries. Request a new code.' }, 429);
  let t; try { t = JSON.parse(new TextDecoder().decode(unb64u(token))); } catch { return J({ ok: false, message: 'Request a new code.' }, 400); }
  if (t.ch !== ch || t.to !== (ch === 'email' ? String(to).trim() : mobileKey(to)) || Date.now() > t.exp) return J({ ok: false, message: 'That code has expired. Request a new one.' }, 400);
  const good = await hmac(secretOf(env), ['otp', ch, t.to, String(code).trim(), t.exp].join('|'));
  if (!safeEq(good, t.h)) return J({ ok: false, message: 'That code did not match.' }, 400);
  const pexp = Date.now() + 24 * 3600 * 1000;
  const proof = pexp + '.' + (await hmac(secretOf(env), ['proof', ch === 'email' ? 'email' : 'mobile', t.to, pexp].join('|')));
  return J({ ok: true, proof });
}
async function proofValid(env, kind, to, proof) {
  if (!proof || !to) return false; const [exp, sig] = String(proof).split('.'); if (!exp || Date.now() > +exp + 7 * 864e5) return false;
  return safeEq(await hmac(secretOf(env), ['proof', kind, to, exp].join('|')), sig || '');
}

/* ---------- Cashfree Secure ID adapter ----------
 * Switched on when CASHFREE_CLIENT_ID and CASHFREE_CLIENT_SECRET are set (Pages secrets). Optional:
 *  CASHFREE_PUBLIC_KEY  - PEM from Developers > Two-Factor Authentication > Public Key; adds the x-cf-signature header.
 *  CASHFREE_BASE        - defaults to https://api.cashfree.com/verification (set the sandbox URL or a fixed-IP relay here).
 *  CASHFREE_RELAY_TOKEN - sent as x-relay-token when CASHFREE_BASE points at our own relay.
 * IEC is not offered by Cashfree, so IEC stays "format checked" only.
 */
const cfOn = (env) => !!(env.CASHFREE_CLIENT_ID && env.CASHFREE_CLIENT_SECRET);
const cfBase = (env) => (env.CASHFREE_BASE || 'https://api.cashfree.com/verification').replace(/\/$/, '');
let cfKeyCache = null;
async function cfSignature(env) {
  if (!env.CASHFREE_PUBLIC_KEY) return '';
  if (!cfKeyCache || cfKeyCache.pem !== env.CASHFREE_PUBLIC_KEY) {
    const b64 = String(env.CASHFREE_PUBLIC_KEY).replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
    const der = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    cfKeyCache = { pem: env.CASHFREE_PUBLIC_KEY, key: await crypto.subtle.importKey('spki', der, { name: 'RSA-OAEP', hash: 'SHA-1' }, false, ['encrypt']) };
  }
  const data = new TextEncoder().encode(env.CASHFREE_CLIENT_ID + '.' + Math.floor(Date.now() / 1000));
  const enc = new Uint8Array(await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, cfKeyCache.key, data));
  let bin = ''; for (const x of enc) bin += String.fromCharCode(x); return btoa(bin);
}
async function cfFetch(env, path, { method = 'POST', body } = {}) {
  const h = { 'x-client-id': env.CASHFREE_CLIENT_ID, 'x-client-secret': env.CASHFREE_CLIENT_SECRET, 'x-api-version': env.CASHFREE_API_VERSION || '2024-12-01', 'content-type': 'application/json' };
  const sig = await cfSignature(env); if (sig) h['x-cf-signature'] = sig;
  if (env.CASHFREE_RELAY_TOKEN) h['x-relay-token'] = env.CASHFREE_RELAY_TOKEN;
  const r = await fetch(cfBase(env) + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  return { r, j };
}
const cfVid = (p) => (p + '-' + Date.now().toString(36) + '-' + crypto.randomUUID().slice(0, 8)).replace(/[^\w.-]/g, '').slice(0, 50);
const vproof = async (env, type, echo) => { const exp = Date.now() + 864e5 * 7; return exp + '.' + (await hmac(secretOf(env), ['v', type, echo, exp].join('|'))); };
const unchecked = (env, type, num) => hmac(secretOf(env), ['u', type, num].join('|'));
async function verifyCashfree(env, b) {
  let path, body, echo;
  switch (b.type) {
    case 'pan': if (!V.isPAN(b.pan)) return J({ ok: false, message: 'Invalid PAN' }, 400); echo = V.up(b.pan); path = '/pan'; body = { pan: echo }; break;
    case 'gstin': if (!V.isGSTIN(b.gstin)) return J({ ok: false, message: 'Invalid GSTIN' }, 400); echo = V.up(b.gstin); path = '/gstin'; body = { GSTIN: echo }; break;
    case 'cin': if (!V.isCIN(b.cin)) return J({ ok: false, message: 'Invalid CIN' }, 400); echo = V.up(b.cin); path = '/cin'; body = { verification_id: cfVid('cin'), cin: echo }; break;
    case 'bank': if (!V.isAccount(b.account) || !V.isIFSC(b.ifsc)) return J({ ok: false, message: 'Invalid account or IFSC' }, 400); echo = String(b.account); path = '/bank-account/sync'; body = { bank_account: echo, ifsc: V.up(b.ifsc) }; break;
    case 'iec': return J({ ok: false, error: 'not_configured', message: 'IEC is checked by our team from your documents.' });
    default: return J({ ok: false, message: 'Unknown check' }, 400);
  }
  let r, j;
  try { ({ r, j } = await cfFetch(env, path, { body })); } catch { return J({ ok: false, error: 'provider_down', pending: await unchecked(env, b.type, echo), message: 'The checking service is not reachable right now. You can continue; we will check this ourselves.' }); }
  if (!r.ok) {
    console.log('cashfree', b.type, r.status, j && (j.code || j.type));
    if (r.status === 400 && /invalid|not_found|not found/i.test((j && (j.code + ' ' + j.message)) || '')) return J({ ok: true, status: 'failed', message: 'No matching record was found for this number.' });
    return J({ ok: false, error: 'provider_error', pending: await unchecked(env, b.type, echo), message: 'The checking service could not be used just now. You can continue; we will check this ourselves.' });
  }
  const failed = (m) => J({ ok: true, status: 'failed', message: m });
  let name = '';
  if (b.type === 'pan') {
    if (j.valid !== true || String(j.pan || '').toUpperCase() !== echo) return failed('No matching record was found for this PAN.');
    if (j.pan_status && j.pan_status !== 'VALID') return failed('This PAN is shown as ' + String(j.pan_status).toLowerCase() + '.');
    name = j.registered_name || j.name_pan_card || '';
  } else if (b.type === 'gstin') {
    const g = String(j.GSTIN || j.gstin || '').toUpperCase(), st = String(j.gst_in_status || j.status || '');
    if (j.valid === false || (g && g !== echo)) return failed('No matching record was found for this GSTIN.');
    if (/cancel|suspend|inactive/i.test(st)) return failed('This GSTIN is shown as ' + st + '.');
    if (!g && j.valid !== true) return failed('The record could not be confirmed.');
    name = j.legal_name_of_business || j.legal_name || j.trade_name_of_business || '';
  } else if (b.type === 'cin') {
    const c = String(j.cin || '').toUpperCase();
    if (j.status !== 'VALID' || (c && c !== echo)) return failed('No matching record was found for this CIN.');
    if (/strike|dissolv|liquidat/i.test(String(j.cin_status || ''))) return failed('This company is shown as ' + j.cin_status + '.');
    name = j.company_name || '';
  } else {
    if (j.account_status !== 'VALID') return failed('The bank could not confirm this account' + (j.account_status_code ? ' (' + String(j.account_status_code).replace(/_/g, ' ').toLowerCase() + ')' : '') + '.');
    name = j.name_at_bank || '';
  }
  const data = { registeredName: b.type === 'bank' ? '' : name, nameAtBank: b.type === 'bank' ? name : '' };
  return J({ ok: true, status: 'verified', data, proof: await vproof(env, b.type, echo) });
}
async function aadhaarStartCashfree(env, b) {
  const vid = cfVid('dl' + String(b.idx || 0));
  try {
    const { r, j } = await cfFetch(env, '/digilocker', { body: { verification_id: vid, document_requested: ['AADHAAR'], redirect_url: env.DIGILOCKER_REDIRECT || 'https://www.yamlogistics.com/portal/kyc/', user_flow: 'signup' } });
    if (!r.ok || !j.url) { console.log('cashfree dl', r.status, j && j.code); return J({ ok: false, message: 'Could not start DigiLocker.' }); }
    if (env.DB) await env.DB.prepare('INSERT OR REPLACE INTO attempts (k,n,reset_at,v) VALUES (?,?,?,?)').bind('dl:' + b.ref + ':' + b.idx, 0, Math.floor(Date.now() / 1000) + 3600, vid).run();
    return J({ ok: true, url: j.url });
  } catch { return J({ ok: false, message: 'DigiLocker is not reachable.' }); }
}
async function aadhaarStatusCashfree(env, ref, idx, vid) {
  try {
    const s = await cfFetch(env, '/digilocker?verification_id=' + encodeURIComponent(vid), { method: 'GET' });
    if (!s.r.ok || s.j.status !== 'AUTHENTICATED') return J({ ok: true, status: 'pending' });
    const d = await cfFetch(env, '/digilocker/document/AADHAAR?verification_id=' + encodeURIComponent(vid), { method: 'GET' });
    if (!d.r.ok || (d.j.status && d.j.status !== 'SUCCESS')) return J({ ok: true, status: 'pending' });
    const exp = Date.now() + 864e5 * 7;
    return J({ ok: true, status: 'verified', maskedName: d.j.name ? String(d.j.name).replace(/(?<=.{2}).(?=.*\s)/g, '*') : '', proof: exp + '.' + (await hmac(secretOf(env), ['aad', ref, idx, exp].join('|'))) });
  } catch { return J({ ok: true, status: 'pending' }); }
}

/* ---------- online verification (provider adapter) ----------
 * Default targets a Surepass-style API (Bearer token, JSON in/out, {success, data}). Paths are overridable through VERIFY_ENDPOINTS
 * ({"pan":"/api/v1/pan/pan", ...}) because they differ between providers and plans - match them to your provider's docs.
 * Rule: status is 'verified' only if the provider says success AND echoes back the same number we sent.
 */
const DEFAULT_EP = { pan: '/api/v1/pan/pan', gstin: '/api/v1/corporate/gstin', cin: '/api/v1/corporate/company-details', bank: '/api/v1/bank-verification/', iec: '/api/v1/corporate/iec-details' };
const pick = (o, keys) => { for (const k of keys) { const v = k.split('.').reduce((a, x) => (a == null ? a : a[x]), o); if (v) return v; } return ''; };
async function verifyOnline(env, b) {
  if (cfOn(env) && secretOf(env)) return verifyCashfree(env, b);
  if (!env.VERIFY_KEY || !secretOf(env)) return J({ ok: false, error: 'not_configured', message: 'Online checking is not switched on yet.' });
  const eps = { ...DEFAULT_EP, ...(env.VERIFY_ENDPOINTS ? JSON.parse(env.VERIFY_ENDPOINTS) : {}) };
  const base = (env.VERIFY_BASE || 'https://kyc-api.surepass.io').replace(/\/$/, '');
  let payload, echo, nameKeys;
  switch (b.type) {
    case 'pan': if (!V.isPAN(b.pan)) return J({ ok: false, message: 'Invalid PAN' }, 400); payload = { id_number: V.up(b.pan) }; echo = V.up(b.pan); nameKeys = ['full_name', 'name']; break;
    case 'gstin': if (!V.isGSTIN(b.gstin)) return J({ ok: false, message: 'Invalid GSTIN' }, 400); payload = { id_number: V.up(b.gstin) }; echo = V.up(b.gstin); nameKeys = ['legal_name', 'business_name', 'lgnm', 'trade_name']; break;
    case 'cin': if (!V.isCIN(b.cin)) return J({ ok: false, message: 'Invalid CIN' }, 400); payload = { id_number: V.up(b.cin) }; echo = V.up(b.cin); nameKeys = ['company_name', 'name']; break;
    case 'iec': if (!V.isIEC(b.iec)) return J({ ok: false, message: 'Invalid IEC' }, 400); payload = { id_number: V.up(b.iec) }; echo = V.up(b.iec); nameKeys = ['name', 'entity_name', 'iec_holder_name']; break;
    case 'bank': if (!V.isAccount(b.account) || !V.isIFSC(b.ifsc)) return J({ ok: false, message: 'Invalid account or IFSC' }, 400); payload = { id_number: b.account, ifsc: V.up(b.ifsc) }; echo = String(b.account); nameKeys = ['full_name', 'name_at_bank', 'name']; break;
    default: return J({ ok: false, message: 'Unknown check' }, 400);
  }
  let r, j;
  try { r = await fetch(base + eps[b.type], { method: 'POST', headers: { authorization: 'Bearer ' + env.VERIFY_KEY, 'content-type': 'application/json' }, body: JSON.stringify(payload) }); j = await r.json().catch(() => ({})); } catch { return J({ ok: false, error: 'provider_down', message: 'The checking service is not reachable right now.' }); }
  if (!r.ok || j.success === false) return J({ ok: true, status: 'failed', message: j.message && /not found|invalid|no record/i.test(j.message) ? 'No matching record was found for this number.' : 'The record could not be confirmed.' });
  const d = j.data || {};
  const numberBack = String(pick(d, ['pan_number', 'gstin', 'cin', 'iec', 'iec_number', 'account_number', 'id_number', 'company_id', 'pan']) || '').toUpperCase();
  const name = pick(d, nameKeys);
  const echoed = numberBack ? numberBack === String(echo).toUpperCase() : b.type === 'bank' && d.account_exists === true;
  if (!echoed) return J({ ok: true, status: 'failed', message: 'The provider reply did not match the number we sent.' });
  if (['cancelled', 'suspended', 'inactive'].includes(String(pick(d, ['gstin_status', 'status', 'iec_status'])).toLowerCase())) return J({ ok: true, status: 'failed', message: 'This registration is shown as ' + String(pick(d, ['gstin_status', 'status', 'iec_status'])) + '.' });
  const data = { registeredName: b.type === 'bank' ? '' : name, nameAtBank: b.type === 'bank' ? name : '' };
  const exp = Date.now() + 864e5 * 7, proof = exp + '.' + (await hmac(secretOf(env), ['v', b.type, echo, exp].join('|')));
  return J({ ok: true, status: 'verified', data, proof });
}

/* ---------- Aadhaar via DigiLocker (provider-hosted consent; we never receive the full number) ---------- */
async function aadhaarStart(env, b) {
  if (flags(env).aadhaar !== true || !secretOf(env)) return J({ ok: false, message: 'DigiLocker is not switched on.' });
  if (cfOn(env)) return aadhaarStartCashfree(env, b);
  const eps = env.DIGILOCKER_ENDPOINTS ? JSON.parse(env.DIGILOCKER_ENDPOINTS) : { init: '/api/v1/digilocker/initialize' };
  const base = (env.VERIFY_BASE || 'https://kyc-api.surepass.io').replace(/\/$/, '');
  try {
    const r = await fetch(base + eps.init, { method: 'POST', headers: { authorization: 'Bearer ' + env.VERIFY_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ data: { signup_flow: true, redirect_url: env.DIGILOCKER_REDIRECT || '' } }) });
    const j = await r.json(); const d = j.data || {};
    if (!r.ok || j.success === false || !d.url) return J({ ok: false, message: 'Could not start DigiLocker.' });
    if (env.DB) await env.DB.prepare('INSERT OR REPLACE INTO attempts (k,n,reset_at,v) VALUES (?,?,?,?)').bind('dl:' + b.ref + ':' + b.idx, 0, Math.floor(Date.now() / 1000) + 3600, d.client_id || '').run();
    return J({ ok: true, url: d.url });
  } catch { return J({ ok: false, message: 'DigiLocker is not reachable.' }); }
}
async function aadhaarStatus(env, url) {
  const ref = url.searchParams.get('ref'), idx = url.searchParams.get('idx');
  const row = env.DB ? await env.DB.prepare('SELECT v FROM attempts WHERE k=? AND reset_at>?').bind('dl:' + ref + ':' + idx, Math.floor(Date.now() / 1000)).first() : null; const cid = row && row.v;
  if (!cid) return J({ ok: true, status: 'pending' });
  if (cfOn(env)) return aadhaarStatusCashfree(env, ref, idx, cid);
  const eps = env.DIGILOCKER_ENDPOINTS ? JSON.parse(env.DIGILOCKER_ENDPOINTS) : { status: '/api/v1/digilocker/status/' };
  const base = (env.VERIFY_BASE || 'https://kyc-api.surepass.io').replace(/\/$/, '');
  try {
    const r = await fetch(base + eps.status + encodeURIComponent(cid), { headers: { authorization: 'Bearer ' + env.VERIFY_KEY } }); const j = await r.json(); const d = j.data || {};
    if (j.success && (d.completed === true || d.status === 'completed')) {
      const exp = Date.now() + 864e5 * 7;
      return J({ ok: true, status: 'verified', maskedName: d.name ? String(d.name).replace(/(?<=.{2}).(?=.*\s)/g, '*') : '', proof: exp + '.' + (await hmac(secretOf(env), ['aad', ref, idx, exp].join('|'))) });
    }
  } catch { }
  return J({ ok: true, status: 'pending' });
}

/* ---------- submit ---------- */
// where the client couriers the signed originals: the YAM office chosen in the form (same addresses as OFFICES in portal/kyc/formats.js)
const COURIER = { delhi: 'YAM Logistics Pvt. Ltd. (KYC Desk), E-51, Kalkaji, LGF, New Delhi - 110019', mumbai: 'YAM Logistics Pvt. Ltd. (KYC Desk), Room No. 51/52, 4th Floor, 179 Commercial Chambers, Yusuf Meherali Road, Masjid Bunder, Mumbai - 400003' };
const officeName = (d) => ({ delhi: 'Delhi', mumbai: 'Mumbai' })[d.office] || '';
const MAX_FILE = 12 * 1048576, MAX_TOTAL = 70 * 1048576, MAIL_BUDGET = 14 * 1048576;
const safeName = (s) => String(s || 'file').replace(/[^\w.\- ]+/g, '_').slice(0, 90);
function summaryHtml(d, links, proofs) {
  const row = (k, v) => v ? `<tr><td style="padding:4px 10px 4px 0;color:#666;vertical-align:top">${esc(k)}</td><td style="padding:4px 0">${v}</td></tr>` : '';
  const tag = (ok) => ok ? ' <span style="color:#1a8a4a;font-weight:700">[verified]</span>' : '';
  const E = d.entity || {}, A = d.addr || {}, C = d.contact || {}, vf = d.verify || {}, dmy = (x) => String(x || '').split('-').reverse().join('/');
  const open = (k) => vf[k] && vf[k].status === 'pending' ? ' <b style="color:#b3261e">[NOT checked online, the checking service was down. Please check by hand]</b>' : '';
  const g = (d.ids && d.ids.gstins || []).map((x, i) => esc(x.no) + tag(vf['gst' + i] && vf['gst' + i].status === 'verified' && true) + open('gst' + i)).join(', ');
  const ppl = (d.people || []).map((p) => `<li><b>${esc(p.name)}</b> - ${esc(p.designation && /^Authorised/.test(p.role || '') ? p.designation + ', not an owner, partner or director' : p.role)}${p.signatory ? ' (authorised signatory)' : p.lead && d.signer === 'out' ? /^(pvt|pub|opc|foreign)$/.test(d.constitution) ? ' (certifies the board resolution)' : ' (signs the authority letter)' : ''}; ${p.dob ? 'born ' + esc(dmy(p.dob)) + '; ' : ''}PAN ${esc(p.pan)}${open('pv' + d.people.indexOf(p))}${p.din ? '; DIN ' + esc(p.din) : ''}${p.idType ? '; ID: ' + esc(p.idType) + ' ' + esc(p.idNo || '') : ''}${vf['pv' + d.people.indexOf(p)] && vf['pv' + d.people.indexOf(p)].status === 'verified' ? ' <b style="color:#1a8a4a">[PAN verified]</b>' : ''}; ${esc(p.mobile || '')} ${esc(p.email || '')}${vf['aad' + (d.people.indexOf(p))] && vf['aad' + d.people.indexOf(p)].status === 'verified' ? ' <b style="color:#1a8a4a">[Aadhaar via DigiLocker]</b>' : ''}</li>`).join('');
  const comp = Object.entries(d.comp || {}).map(([k, v]) => `<li>${esc(k)}: <b>${esc(v.a)}</b>${v.d ? ' - ' + esc(v.d) : ''}</li>`).join('');
  return `<div style="font:14px/1.5 Arial,sans-serif;color:#14202e;max-width:760px"><h2 style="margin:0 0 4px">New client KYC: ${esc(E.legalName)}</h2><p style="margin:0 0 12px;color:#666">Ref <b>${esc(d.ref)}</b> &middot; ${esc(d.constitutionLabel)} &middot; ${esc(d.role)}</p>
<table style="border-collapse:collapse">${row('YAM office', esc(officeName(d)))}${row('Signs the papers', esc((d.signers || []).join('; ')))}${row('In the office photo', esc(d.photoWho))}${row('Trade name', esc(E.tradeName))}${row('Registration no.', esc(E.regNo) + tag(vf.cin && vf.cin.status === 'verified') + open('cin'))}${row('PAN', esc(E.pan) + tag(vf.pan && vf.pan.status === 'verified') + open('pan'))}${row('IEC', d.flow === 3 && !E.iec ? '<b style="color:#b3261e">Not given. YAM must check it before the first shipment</b>' : esc(E.iec) + tag(vf.iec && vf.iec.status === 'verified'))}${row('GSTIN', g)}${row('Udyam', esc(E.udyam))}${row('AD code', esc(E.adCode))}${row('Nature / turnover', esc(E.nature) + ' / ' + esc(E.turnover || '-'))}${row('Address', esc([A.l1, A.l2, A.city, A.state, A.pin].filter(Boolean).join(', ')))}${row('Premises', esc(A.premises) + (A.since ? ' since ' + esc(A.since) : ''))}${row('Other premises', esc(A.branches))}
${row('Contact', esc(C.name) + ', ' + esc(C.designation))}${row('Email', esc(C.email) + tag(vf.email && vf.email.status === 'verified'))}${row('Mobile', esc(C.mobile) + (vf.mobile && vf.mobile.status === 'verified' ? ' <span style="color:#1a8a4a;font-weight:700">[verified by WhatsApp code]</span>' : ' <b style="color:#b3261e">[NOT verified by code. Please call to confirm]</b>'))}${row('Accounts email', esc(C.accountsEmail))}
${row('Goods', esc((d.goods || []).join(', ')))}${row('Schemes', esc((d.schemes || []).join(', ') || 'none'))}${row('Export GST route', esc({ lut: 'Under LUT', refund: 'IGST paid, refund claimed (no LUT)', both: 'Both LUT and IGST refund' }[d.trade && d.trade.exportGst] || ''))}${row('HS / products', esc(d.trade && d.trade.hs))}${row('Countries', esc(d.trade && d.trade.countries))}${row('Ports / modes', esc(((d.trade && d.trade.ports) || []).join(', ') + ' / ' + ((d.trade && d.trade.modes) || []).join(', ')))}
${row('Bank', esc(d.bank && d.bank.name) + ' ' + esc(d.bank && d.bank.branch) + ', A/c ' + esc(d.bank && d.bank.acct) + ', IFSC ' + esc(d.bank && d.bank.ifsc) + ', holder ' + esc(d.bank && d.bank.holder) + tag(vf.bank && vf.bank.status === 'verified') + open('bank'))}</table>
<h3>People</h3><ul>${ppl}</ul>${comp ? '<h3>Declarations</h3><ul>' + comp + '</ul>' : ''}
<h3>Documents (${(d.files || []).length})</h3><ol>${(d.files || []).map((f) => `<li>${esc(f.slot)} - ${esc(f.name)} (${Math.round(f.size / 1024)} KB)</li>`).join('')}</ol>
${links.length ? '<h3>Large files (download links valid 14 days)</h3><ul>' + links.map((l) => `<li><a href="${esc(l.url)}">${esc(l.name)}</a></li>`).join('') + '</ul>' : ''}
<p style="color:#666;font-size:12px">Verification marks above come from live provider checks made by the form. Items without a mark were checked for format only. Physical signed copy to follow by courier.</p></div>`;
}

async function submit(env, req, origin) {
  const ip = req.headers.get('cf-connecting-ip') || '';
  let fd; try { fd = await req.formData(); } catch { return J({ ok: false, message: 'Bad upload.' }, 400); }
  if (!(await turnstileOk(env, fd.get('ts'), ip))) return J({ ok: false, message: 'Security check failed. Reload and try again.' }, 403);
  if (await limited(env, 'sub:' + ip, 8, 3600)) return J({ ok: false, message: 'Too many submissions from this network. Please try later or email us.' }, 429);
  let d; try { d = JSON.parse(fd.get('data')); } catch { return J({ ok: false, message: 'Bad form data.' }, 400); }
  if (d.hp) return J({ ok: true, ref: d.ref, emailed: true }); // honeypot: pretend success
  // server-side re-validation (never trust the browser)
  const E = d.entity || {}, errs = [];
  if (!/^YAM-KYC-\d{8}-[A-Z0-9]{5}$/.test(d.ref || '')) errs.push('reference');
  if (!V.isPAN(E.pan)) errs.push('PAN'); if (d.flow === 3 ? E.iec && !V.isIEC(E.iec) : !V.isIEC(E.iec)) errs.push('IEC'); if (!(E.legalName || '').trim()) errs.push('name');
  if (!V.isEmail(d.contact && d.contact.email)) errs.push('email');
  (d.ids && d.ids.gstins || []).forEach((g) => { if (g.no && !V.isGSTIN(g.no)) errs.push('GSTIN'); });
  if (!(d.consent && d.consent.true && d.consent.verify && d.consent.appoint)) errs.push('consent');
  // the form of 27/12/2026 (flow 2). A page opened before that date still sends the older set, which is accepted as it was.
  if (d.flow === 2) {
    if (!COURIER[d.office]) errs.push('YAM office');
    const have = new Set((d.files || []).map((f) => f && f.slotId)), ppl = d.people || [], outs = ppl.filter((p) => /^(Authorised|Company Secretary)/.test(p.role || ''));
    if (!have.has('sl_auth')) errs.push('signed authorisation letter');
    if (!have.has('office_photo')) errs.push('office photo');
    if (!ppl.some((p) => p.signatory)) errs.push('who signs');
    if (outs.length && /^(proprietorship|individual|govt)$/.test(d.constitution)) errs.push('who signs');
    if (outs.length && !have.has('sl_authority')) errs.push(/^(pvt|pub|opc|foreign)$/.test(d.constitution) ? 'board resolution' : 'authority letter');
    if (ppl.some((p, i) => !have.has('ppan_' + i) || !have.has('paad_' + i))) errs.push('PAN and Aadhaar of each person');
  }
  // the form of 29/12/2026 (flow 3): only what a customs broker needs from its client (CBLR 2018, reg. 10), IEC may follow
  if (d.flow === 3) {
    const have = new Set((d.files || []).map((f) => f && f.slotId)), ppl = d.people || [], outs = ppl.filter((p) => /^Authorised/.test(p.role || '')), prop = d.constitution === 'proprietorship', gs = (d.ids && d.ids.gstins) || [];
    const need = (id, what) => { if (!have.has(id)) errs.push(what); };
    if (!/^(proprietorship|partnership|llp|pvt)$/.test(d.constitution || '')) errs.push('kind of firm');
    if (!COURIER[d.office]) errs.push('YAM office');
    if (!gs.length || gs.some((g) => !V.isGSTIN(g.no))) errs.push('GSTIN');
    gs.forEach((g, i) => need('gst_' + i, 'GST certificate'));
    if (!prop) need('entity_pan', 'PAN card');
    need('cheque', 'cancelled cheque'); need('sl_auth', 'signed authorisation letter'); need('office_photo', 'office photo');
    if (!ppl.length || !ppl.some((p) => p.signatory)) errs.push('who signs');
    if (outs.length) { if (prop) errs.push('who signs'); need('sl_authority', d.constitution === 'pvt' ? 'board resolution' : 'authority letter'); }
    if (ppl.some((p, i) => !V.isPAN(p.pan) || !have.has('ppan_' + i) || !have.has('paad_' + i))) errs.push('PAN and Aadhaar of each person');
  }
  if (errs.length) return J({ ok: false, message: 'Please check: ' + [...new Set(errs)].join(', ') }, 400);
  // OTP proofs (only trusted if they validate)
  const vf = d.verify || {};
  for (const [k, kind, to] of [['email', 'email', d.contact.email], ['mobile', 'mobile', mobileKey(d.contact.mobile)]]) {
    if (vf[k] && vf[k].status === 'verified' && !(secretOf(env) && await proofValid(env, kind, to, vf[k].proof))) vf[k] = { status: 'unverified' };
  }
  // online checks: keep a 'verified' mark only if its proof is our signature over the number now being submitted
  const numFor = (k) => { let m;
    if (k === 'pan') return ['pan', V.up(E.pan)]; if (k === 'iec') return ['iec', V.up(E.iec)]; if (k === 'cin') return ['cin', V.up(E.regNo)];
    if (k === 'bank') return ['bank', String(d.bank && d.bank.acct || '')];
    if ((m = /^gst(\d+)$/.exec(k))) return ['gstin', V.up(((d.ids && d.ids.gstins || [])[+m[1]] || {}).no)];
    if ((m = /^pv(\d+)$/.exec(k))) return ['pan', V.up(((d.people || [])[+m[1]] || {}).pan)];
    if ((m = /^aad(\d+)$/.exec(k))) return ['aad', d.ref, m[1]]; return null; };
  for (const k of Object.keys(vf)) {
    if (/^(email|mobile)$/.test(k)) continue;
    const v = vf[k]; if (v && v.status === 'pending') { const u = numFor(k); if (!(u && u[0] !== 'aad' && secretOf(env) && safeEq(await unchecked(env, u[0], u[1]), String(v.proof || '')))) vf[k] = { status: 'unverified' }; continue; } if (!v || v.status !== 'verified') continue;
    let ok = false; const n = numFor(k), parts = String(v.proof || '').split('.');
    if (n && secretOf(env) && parts.length === 2 && Date.now() < +parts[0] + 7 * 864e5) {
      const msg = n[0] === 'aad' ? ['aad', n[1], n[2], parts[0]].join('|') : ['v', n[0], n[1], parts[0]].join('|');
      ok = safeEq(await hmac(secretOf(env), msg), parts[1]);
    }
    if (!ok) vf[k] = { status: 'unverified' };
  }
  d.verify = vf;
  // house rules (enforced only when online checks are switched on): bank verified; one principal verified; any separate signatory verified
  const fl = flags(env);
  if (d.flow === 3 && fl.verify.pan) {
    const done = (k) => vf[k] && /^(verified|pending)$/.test(vf[k].status), left = [];
    if (!done('pan')) left.push('PAN'); (d.ids.gstins || []).forEach((g, i) => { if (!done('gst' + i)) left.push('GSTIN'); }); if (!done('bank')) left.push('bank account');
    if (d.constitution !== 'proprietorship') (d.people || []).forEach((p, i) => { if (!done('pv' + i)) left.push('PAN of ' + (p.name || 'each person')); });
    if (left.length) return J({ ok: false, message: 'Please go back and press Verify again for: ' + [...new Set(left)].join(', ') + '.' }, 400);
  }
  if (d.flow !== 3 && fl.verify.bank && !(vf.bank && vf.bank.status === 'verified')) return J({ ok: false, message: 'The bank account must be verified.' }, 400);
  if (d.flow !== 3 && (fl.verify.pan || fl.aadhaar)) {
    const ppl = d.people || [], okp = (i) => (vf['pv' + i] && vf['pv' + i].status === 'verified') || (vf['aad' + i] && vf['aad' + i].status === 'verified');
    const isPrin = (p) => !/^(Authorised|Company Secretary)/.test(p.role || '');
    const prin = ppl.map((p, i) => i).filter((i) => isPrin(ppl[i]));
    if (prin.length && !prin.some(okp)) return J({ ok: false, message: 'At least one director / partner / proprietor must be verified.' }, 400);
    if (ppl.some((p, i) => p.signatory && !isPrin(p) && !okp(i))) return J({ ok: false, message: 'The authorised signatory must be verified.' }, 400);
  }
  // files
  const pack = fd.get('pack'); const files = [];
  let total = pack && pack.size || 0;
  for (let i = 0; i < (d.files || []).length; i++) {
    const f = fd.get('file' + i); if (!f || typeof f === 'string') continue;
    if (f.size > MAX_FILE) return J({ ok: false, message: `${f.name} is too large.` }, 413);
    total += f.size; files.push({ meta: d.files[i], blob: f });
  }
  if (total > MAX_TOTAL) return J({ ok: false, message: 'The upload is too large in total.' }, 413);
  // store in R2
  const prefix = `kyc/${d.ref}/`; let stored = false; const keyOf = new Map();
  if (env.UPLOADS) {
    try {
      await env.UPLOADS.put(prefix + 'data.json', JSON.stringify(d, null, 1), { httpMetadata: { contentType: 'application/json' } });
      if (pack) await env.UPLOADS.put(prefix + safeName(pack.name || 'pack.pdf'), await pack.arrayBuffer(), { httpMetadata: { contentType: 'application/pdf' } });
      let n = 0; for (const f of files) { const k = prefix + String(++n).padStart(2, '0') + '-' + safeName(f.meta.name); await env.UPLOADS.put(k, await f.blob.arrayBuffer(), { httpMetadata: { contentType: f.meta.type || 'application/octet-stream' } }); keyOf.set(f, k); }
      stored = true;
    } catch (e) { stored = false; }
  }
  // choose attachments within the email budget (pack first, then smallest docs), the rest become signed links
  const att = [], rest = []; let used = 0;
  const cands = [];
  if (pack) cands.push({ name: pack.name || d.ref + '-KYC-pack.pdf', blob: pack, type: 'application/pdf', key: stored ? prefix + safeName(pack.name || 'pack.pdf') : null });
  files.slice().sort((a, b) => a.blob.size - b.blob.size).forEach((f) => cands.push({ name: f.meta.name, blob: f.blob, type: f.meta.type, key: keyOf.get(f) || null }));
  for (const c of cands) { const sz = c.blob.size * 1.37; if (used + sz <= MAIL_BUDGET && att.length < 30) { used += sz; att.push({ filename: safeName(c.name), bytes: new Uint8Array(await c.blob.arrayBuffer()), type: c.type }); } else rest.push(c); }
  const links = [];
  if (rest.length) {
    if (!stored || !secretOf(env)) return J({ ok: false, message: 'Files are too large to email and storage is not set up. Please send fewer or smaller files.' }, 413);
    const exp = Math.floor(Date.now() / 1000) + 14 * 86400;
    for (const c of rest) { const sig = await hmac(secretOf(env), 'file|' + c.key + '|' + exp); links.push({ name: c.name, url: `${origin}/api/onboarding/file?k=${encodeURIComponent(c.key)}&exp=${exp}&sig=${sig}` }); }
  }
  // email YAM
  const to = (env.MAIL_TO || 'info@yamlogistics.com').split(',').map((s) => s.trim());
  let emailed = true;
  try { await sendMail(env, { to, replyTo: d.contact.email, subject: `KYC: ${d.bizName || E.legalName}${officeName(d) ? ', ' + officeName(d) + ' office' : ''} (${d.ref})`, html: summaryHtml(d, links), text: `New KYC submission ${d.ref} from ${E.legalName}. Open this email in HTML view.`, attachments: att }); }
  catch (e) { emailed = false; if (!stored) return J({ ok: false, message: 'We could not deliver your submission. Please try again, or email us directly.' }, 502); }
  // acknowledgement to the client (best effort)
  try { await sendMail(env, { to: d.contact.email, subject: `We received your KYC (${d.ref})`, text: `Dear ${d.contact.name},\n\nThank you. We have received the KYC for ${E.legalName}. Reference: ${d.ref}.\n\n${COURIER[d.office] ? 'Please print the KYC pack PDF you downloaded, with the covering note on your letterhead. Get each page signed by the person named on it, add the signed originals of your letters, and courier everything to:' : 'Please print the KYC pack PDF you downloaded, sign the covering letter on your letterhead and each document page, and courier it to:'}\n${COURIER[d.office] || env.COURIER_TO || COURIER.delhi}\n\nRegards,\n${env.COMPANY_NAME || 'YAM Logistics Pvt. Ltd.'}` }); } catch { }
  return J({ ok: true, ref: d.ref, emailed });
}

async function fileDownload(env, url) {
  const k = url.searchParams.get('k'), exp = +url.searchParams.get('exp'), sig = url.searchParams.get('sig');
  if (!env.UPLOADS || !secretOf(env) || !k || !exp || Date.now() / 1000 > exp || !k.startsWith('kyc/')) return new Response('Link expired', { status: 410 });
  if (!safeEq(await hmac(secretOf(env), 'file|' + k + '|' + exp), sig || '')) return new Response('Forbidden', { status: 403 });
  const o = await env.UPLOADS.get(k); if (!o) return new Response('Not found', { status: 404 });
  return new Response(o.body, { headers: { 'content-type': (o.httpMetadata && o.httpMetadata.contentType) || 'application/octet-stream', 'content-disposition': 'attachment; filename="' + safeName(k.split('/').pop()) + '"', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}

/* ---------- router ---------- */
export async function onRequest(ctx) {
  const { request: req, env } = ctx, url = new URL(req.url);
  const path = url.pathname.replace(/^\/api\/onboarding/, '').replace(/\/$/, '') || '/';
  const ch = cors(env, req);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: ch });
  const wrap = async () => {
    try {
      if (path === '/file' && req.method === 'GET') return fileDownload(env, url); // signed link used by YAM staff from the email
      // everything else is for logged-in clients of the portal only
      const client = await sessionClient(env, req);
      if (!client) return J({ ok: false, error: 'unauthenticated', message: 'Please log in again.' }, 401);
      if (client.must_change) return J({ ok: false, error: 'must_change', message: 'Please set your new password first.' }, 403);
      if (req.method === 'POST' && !csrfOk(req)) return J({ ok: false, error: 'csrf' }, 403);
      if (path === '/config' && req.method === 'GET') return J({ ok: true, ...(await allFlags(env)) });
      if (path === '/aadhaar/status' && req.method === 'GET') return aadhaarStatus(env, url);
      if (req.method !== 'POST') return J({ ok: false, error: 'method' }, 405);
      if (path === '/submit') {
        const r = await submit(env, req, url.origin);
        try { const j = await r.clone().json(); if (j && j.ok && j.ref) await env.DB.prepare("UPDATE clients SET kyc_status='submitted', kyc_ref=?, kyc_at=? WHERE id=?").bind(j.ref, new Date().toISOString(), client.id).run(); } catch (e) { }
        return r;
      }
      const body = await req.json().catch(() => ({}));
      if (path === '/otp/send') return otpSend(env, req, body);
      if (path === '/otp/state') { let st = 'waiting'; try { if (env.WACODE && body.id) st = await env.WACODE.state(String(body.id).slice(0, 200)); } catch { } return J({ ok: true, state: st }); }
      if (path === '/otp/verify') return otpVerify(env, body);
      if (path === '/verify') { if (await limited(env, 'vf:' + (req.headers.get('cf-connecting-ip') || ''), 60, 3600)) return J({ ok: false, message: 'Too many checks. Please wait.' }, 429); return verifyOnline(env, body); }
      if (path === '/aadhaar/start') return aadhaarStart(env, body);
      return J({ ok: false, error: 'not_found' }, 404);
    } catch (e) { return J({ ok: false, error: 'server', message: 'Something went wrong on our side. Please try again.' }, 500); }
  };
  const res = await wrap();
  Object.entries(ch).forEach(([k, v]) => res.headers.set(k, v));
  return res;
}
