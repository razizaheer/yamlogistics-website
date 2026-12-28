/* YAM Logistics client onboarding - form logic. No framework; state in S, files in FILES (memory only). */
(function () {
  'use strict';
  var CFG = window.YAM_CFG, V = window.YV, YS = window.YS, YP = window.YP, YF = window.YF;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var app = $('#app');

  /* ---------------- state ---------------- */
  function newRef() { var d = new Date(), a = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', r = ''; for (var i = 0; i < 5; i++) r += a[Math.floor(Math.random() * a.length)]; return 'YAM-KYC-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '-' + r; }
  var blank = function () { return { ref: newRef(), flow: 3, at: 'type', constitution: '', count: '', sign: '', giver: '0', signer: '', office: '', role: '', photoWho: '', trade: { ports: [], modes: [] }, entity: {}, ids: { gstRegistered: 'yes', gstins: [{ no: '' }] }, addr: {}, contact: {}, people: [], bank: {}, verify: {}, consent: {}, hp: '' }; };
  var S = blank(), FILES = {}, SERVER = { loaded: false, otp: {}, verify: {}, aadhaar: false, turnstile: '' }, UI = { errors: {}, busy: '', open: {} };
  var KEY = 'yam-kyc-draft-v1';
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }
  /* a draft of the form as it was before 29/12/2026 (flow 2 or older) asked in another order, so it is not reopened */
  function load() { try { var o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && o.ref && o.flow === 3 && !o.submitted) S = Object.assign(blank(), o); } catch (e) { } }
  function get(p) { return p.split('.').reduce(function (o, k) { return o == null ? o : o[k]; }, S); }
  function set(p, v) { var ks = p.split('.'), o = S; for (var i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = {}; o = o[ks[i]]; } o[ks[ks.length - 1]] = v; save(); }

  /* ---------------- api ---------------- */
  function api(path, body, method) {
    var o = { method: method || (body ? 'POST' : 'GET'), headers: { 'content-type': 'application/json', 'x-yam-portal': '1' }, credentials: 'same-origin' };
    if (body) o.body = JSON.stringify(body);
    return fetch(CFG.api + path, o).then(function (r) { if (r.status === 401) { location.href = '/portal/?next=kyc'; } return r.json().catch(function () { return { ok: false, error: 'bad_response' }; }); }).catch(function () { return { ok: false, error: 'offline' }; });
  }

  /* ---------------- field helpers ---------------- */
  var RULES = {}; // path -> function(value) => {l:'ok'|'err'|'warn'|'info', m}
  function fld(path, label, o) {
    o = o || {}; var v = get(path); if (v == null) v = '';
    var type = o.type || 'text', id = 'f_' + path.replace(/\W/g, '_');
    var input;
    if (o.select) input = '<select id="' + id + '" data-bind="' + path + '"><option value="">Select</option>' + o.select.map(function (x) { var val = x.v != null ? x.v : x, lab = x.l != null ? x.l : x; return '<option value="' + esc(val) + '"' + (String(v) === String(val) ? ' selected' : '') + '>' + esc(lab) + '</option>'; }).join('') + '</select>';
    else if (o.area) input = '<textarea id="' + id + '" data-bind="' + path + '" placeholder="' + esc(o.ph || '') + '">' + esc(v) + '</textarea>';
    else input = '<input id="' + id + '" type="' + type + '" data-bind="' + path + '" value="' + esc(v) + '" placeholder="' + esc(o.ph || '') + '"' + (o.up ? ' data-up="1" autocapitalize="characters"' : '') + (o.inputmode ? ' inputmode="' + o.inputmode + '"' : '') + (o.max ? ' maxlength="' + o.max + '"' : '') + (o.auto ? ' autocomplete="' + o.auto + '"' : ' autocomplete="off"') + '>';
    if (o.rule) RULES[path] = o.rule;
    return '<label class="f" for="' + id + '"><span class="lb">' + esc(label) + (o.req ? ' <span class="req">*</span>' : '') + '</span>' + (o.help ? '<span class="help">' + esc(o.help) + '</span>' : '') + input + '<span class="hint" data-hint="' + path + '"></span></label>';
  }
  function showHint(path) {
    var el = document.querySelector('[data-hint="' + path + '"]'); if (!el) return;
    var r = RULES[path], v = get(path), res = null;
    if (r && v) res = r(v);
    var inp = el.previousElementSibling;
    if (inp && inp.classList) { inp.classList.remove('bad', 'good'); if (res && res.l === 'err') inp.classList.add('bad'); if (res && res.l === 'ok') inp.classList.add('good'); }
    el.className = 'hint' + (res ? ' ' + res.l : ''); el.textContent = res ? res.m : (UI.errors[path] || '');
  }
  var ok = function (m) { return { l: 'ok', m: m || 'Looks right' }; }, bad = function (m) { return { l: 'err', m: m }; }, warn = function (m) { return { l: 'warn', m: m }; };
  function chips(path, items, multi) {
    var cur = get(path) || [];
    return '<div class="chips">' + items.map(function (it) { var id = it.id || it, lab = it.label || it, on = multi ? cur.indexOf(id) >= 0 : cur === id; return '<span class="chip' + (on ? ' sel' : '') + '" role="button" tabindex="0" data-chip="' + path + '" data-val="' + esc(id) + '" data-multi="' + (multi ? 1 : 0) + '">' + esc(lab) + '</span>'; }).join('') + '</div>';
  }
  var pill = function (st) { return st === 'verified' ? '<span class="pill ok">Verified</span>' : st === 'pending' ? '<span class="pill info">YAM will check this</span>' : st === 'failed' ? '<span class="pill err">Could not verify</span>' : ''; };

  /* ---------------- derived ---------------- */
  var C = function () { return YS.C[S.constitution] || {}; };
  function addrLine() { var a = S.addr || {}; return [a.l1, a.l2, a.city, a.state, a.pin].filter(Boolean).join(', '); }
  var single = function () { return S.constitution === 'proprietorship'; };
  var bizName = function () { var E = S.entity; return ((single() ? E.tradeName : E.legalName) || '').trim(); };
  var isFirm = function () { return S.constitution === 'partnership' || S.constitution === 'llp'; };
  /* a company authorises somebody else by a board resolution (Companies Act, s. 21); firms and LLPs by an authority letter */
  var isCo = function () { return S.constitution === 'pvt'; };
  var office = function () { return YF.OFFICES[S.office] || YF.OFFICES.delhi; };
  var word = function () { return isCo() ? 'director' : isFirm() ? 'partner' : 'proprietor'; };
  var Cap = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };
  /* ---- people ----
   * S.people = every proprietor, partner or director (as many as S.count says), then the one other person if S.sign is 'other'.
   * S.sign   = who signs the papers: the number of that partner or director, or 'other'. S.giver = who signs that person's authority letter or certifies the board resolution.
   * lead, signatory and signer are worked out from these; the letters, the PDF and YAM's server read them. */
  var isOut = function (p) { return !YS.isPrincipal(p); };
  function newPerson() { return { role: YS.personRoles(S)[0] }; }
  function syncPeople() {
    if (!S.constitution) return;
    if (single()) { S.count = '1'; S.sign = '0'; }
    var n = +S.count || 0, own, i;
    for (i = S.people.length - 1; i >= 0; i--) if (isOut(S.people[i]) && S.sign !== 'other') dropPerson(i);
    own = S.people.filter(YS.isPrincipal).length;
    while (own > n) dropPerson(--own);
    while (own < n) addPerson(own++);
    if (S.sign !== '' && S.sign !== 'other' && +S.sign >= n) S.sign = '';
    if (+S.giver >= n) S.giver = '0';
    if (S.sign === 'other' && n) { if (!S.people[n]) S.people.push({}); S.people[n].role = YS.OUTSIDER; }
    S.signer = S.sign === 'other' ? 'out' : S.sign === '' ? '' : 'in';
    var lead = S.sign === 'other' ? +S.giver : S.sign === '' ? -1 : +S.sign;
    S.people.forEach(function (p, k) { p.lead = k === lead; p.signatory = S.signer === 'out' ? isOut(p) : p.lead; });
    if (single()) { // the business and its owner have one PAN, so it is asked for and checked once
      var me = S.people[0]; me.name = S.entity.legalName || ''; me.pan = S.entity.pan || ''; me.role = 'Proprietor';
      if (S.verify.pan) S.verify.pv0 = S.verify.pan; else delete S.verify.pv0;
    }
  }
  /* people, GSTINs, their documents and their online checks are numbered, so adding or removing one moves the later ones */
  var OF_PERSON = /^((?:padr|pph|ppan|paad)_)(\d+)$/, CHECKS = /^(pv|aad)(\d+)$/;
  function shift(o, re, i, by) { var n = {}; Object.keys(o).forEach(function (k) { var m = re.exec(k); if (!m || +m[2] < i) n[k] = o[k]; else if ((by > 0 || +m[2] > i) && m[1] !== 'aad') n[m[1] + (+m[2] + by)] = o[k]; }); return n; } // an Aadhaar check is signed for its number, so it is asked again
  function dropPerson(i) { S.people.splice(i, 1); FILES = shift(FILES, OF_PERSON, i, -1); S.verify = shift(S.verify, CHECKS, i, -1); }
  function addPerson(i) { S.people.splice(i, 0, newPerson()); FILES = shift(FILES, OF_PERSON, i, 1); S.verify = shift(S.verify, CHECKS, i, 1); }
  var leads = function () { return S.people.filter(function (p) { return p.lead; }); }, outsider = function () { return S.people.filter(isOut)[0]; };
  var roleOf = function (p) { return isOut(p) ? (p.designation || '').trim() : p.role; };
  var signers = function () { return S.signer === 'out' ? [outsider() || {}] : leads(); };
  var asSigner = function (p) { return { name: (p.name || '').trim(), role: roleOf(p) || '', din: C().din ? p.din : '', pan: p.pan }; };
  var andJoin = function (a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; };
  var namesOf = function (a) { return andJoin(a.map(function (p) { return (p.name || '').trim() || (roleOf(p) || 'the signatory'); })) || 'the signatory'; };
  function letterData() {
    return { indian: true, soleDirector: isCo() && +S.count === 1, name: bizName(), office: S.office, role: S.role, address: addrLine(), pan: S.entity.pan, regNo: C().regRe ? S.entity.regNo : '', regLabel: C().reg, dinLabel: C().din, signers: signers().map(asSigner), givers: leads().map(asSigner) };
  }

  /* ---- papers: every slot carries `at`, the page that asks for it ---- */
  function paperSlots() {
    var o = outsider(), a = [];
    if (S.signer === 'out') {
      var nm = (o && o.name || '').trim() || 'the person who signs';
      a.push(isCo() ? { id: 'sl_authority', at: 'signer', fmt: 'resolution', group: 'Papers to sign', label: 'Board resolution for ' + nm, hint: 'The Board passes it at a meeting' + (letterData().soleDirector ? ', or the sole director enters it in the minutes book' : '') + '. The company then gives a certified true copy on its letterhead.', by: leads(), byWord: 'Certified by', byNote: 'or your company secretary', req: true }
        : { id: 'sl_authority', at: 'signer', fmt: 'authority', group: 'Papers to sign', label: 'Authority letter for ' + nm, hint: 'It lets this person sign the KYC and customs papers for ' + (bizName() || 'the business') + '.', by: leads(), req: true });
    }
    a.push({ id: 'sl_auth', at: 'yam', fmt: 'auth', group: 'Papers to sign', label: 'Authorisation letter for YAM Logistics', hint: 'It tells Customs that YAM clears your cargo.', by: signers(), req: true });
    return a;
  }
  function photoSlots() { return [{ id: 'office_photo', at: 'photo', group: 'Office photo', label: 'Office photo with GPS location and GST board', req: true }]; }
  /* PAN and Aadhaar of every owner, partner, director and authorised person; each one signs their own copies (rule of 27/12/2026) */
  function personSlots() {
    var out = [];
    S.people.forEach(function (p, i) {
      var nm = (p.name || '').trim() || (isOut(p) ? 'the authorised signatory' : Cap(word()) + ' ' + (i + 1)), g = 'People: ' + nm, at = isOut(p) ? 'signer' : 'person:' + i;
      out.push({ id: 'ppan_' + i, at: single() ? 'papers' : at, group: g, label: 'PAN card - ' + nm, hint: 'Clear copy.', req: true, person: i });
      out.push({ id: 'paad_' + i, at: at, group: g, label: 'Aadhaar card - ' + nm, hint: 'Hide the first 8 digits with the Mask button. A foreign national without Aadhaar gives a passport copy.', req: true, person: i });
      if (p.signatory) out.push({ id: 'pph_' + i, at: single() ? at : 'signer', group: g, label: 'Passport-size photograph - ' + nm, hint: 'Recent, clear, face visible.', req: true, person: i });
      out.push({ id: 'padr_' + i, at: at, group: g, label: 'Address proof - ' + nm, hint: 'Only if the Aadhaar does not show the current address.', req: 'if', person: i });
    });
    return out;
  }
  function allSlots() { var d = YS.docSlots(S), after = function (s) { return /^(proof|trade)$/.test(s.at); }; return paperSlots().concat(d.filter(function (s) { return !after(s); }), personSlots(), d.filter(after), photoSlots()); }
  function slotsAt(at) { return allSlots().filter(function (s) { return s.at === at; }); }
  function fileCount(id) { return (FILES[id] || []).length; }
  function totalBytes() { var n = 0; allSlots().forEach(function (s) { (FILES[s.id] || []).forEach(function (f) { n += f.size; }); }); return n; }
  function needFiles(e, at, skip) { slotsAt(at).forEach(function (s) { if (s.req === true && !(skip && skip.test(s.id)) && !fileCount(s.id)) e['file.' + s.id] = 'Add: ' + s.label; }); return e; }

  /* ---------------- pages ----------------
   * Order asked for on 29/12/2026: kind of firm, the company and its papers, bank, number of people, each person, who signs, then address proof, photo and the rest. */
  var STAGES = ['Company', 'Bank', 'People', 'Office', 'Send'];
  function pages() {
    var a = [
      { id: 'type', stage: 0, name: 'Type of firm', render: rType, check: cType },
      { id: 'company', stage: 0, name: 'Company details', render: rCompany, check: cCompany },
      { id: 'papers', stage: 0, name: 'Company papers', render: rPapers, check: cPapers },
      { id: 'bank', stage: 1, name: 'Bank account', render: rBank, check: cBank }
    ];
    if (!single()) a.push({ id: 'count', stage: 2, name: 'Number of ' + word() + 's', render: rCount, check: cCount });
    S.people.forEach(function (p, i) { if (!isOut(p)) a.push({ id: 'person:' + i, stage: 2, name: (p.name || '').trim() || Cap(word()) + ' ' + (i + 1), render: function () { return rPerson(i); }, check: function () { return cPerson(i); } }); });
    if (!single()) a.push({ id: 'signer', stage: 2, name: 'Authorised signatory', render: rSigner, check: cSigner });
    return a.concat([
      { id: 'proof', stage: 3, name: 'Address proof', render: rProof, check: cProof },
      { id: 'photo', stage: 3, name: 'Office photo', render: rPhoto, check: function (all) { return all ? needFiles({}, 'photo') : {}; } },
      { id: 'yam', stage: 4, name: 'YAM office and authorisation letter', render: rYam, check: cYam },
      { id: 'contact', stage: 4, name: 'Contact person', render: rContact, check: cContact },
      { id: 'trade', stage: 4, name: 'Your trade', render: rTrade, check: cTrade },
      { id: 'review', stage: 4, name: 'Check and send', render: rReview, check: cReview }
    ]);
  }
  function here(a) { for (var i = 0; i < a.length; i++) if (a[i].id === S.at) return i; return 0; }
  function pick(k, arr, cls) { return '<div class="pick ' + (cls || '') + '">' + arr.map(function (x) { return '<button type="button" data-pick="' + k + '" data-val="' + x[0] + '" aria-pressed="' + (get(k) === x[0]) + '"><span><b>' + esc(x[1]) + '</b>' + (x[2] ? '<small>' + esc(x[2]) + '</small>' : '') + '</span></button>'; }).join('') + '</div>'; }
  var PAN_RULE = function (v) { return !V.isPAN(v) ? bad('PAN is 10 characters, e.g. ABCDE1234F') : V.up(v)[3] === 'P' ? ok() : bad('This is not a person\'s PAN'); };

  /* ---- type ---- */
  function rType() {
    return '<h1>What kind of firm are you?</h1><p class="lead">We ask only for the papers that fit your firm. The form takes about 15 minutes. Your answers are kept on this device if you stop midway, but uploaded files are not.</p>' +
      '<div class="q">' + pick('constitution', YS.OFFERED.map(function (id) { var c = YS.C[id]; return [id, c.label, c.sub]; })) + '</div>' +
      '<div class="need"><h3>Keep these handy</h3><ul><li>PAN card and GST certificate</li>' + (single() ? '' : '<li>' + ({ pvt: 'Certificate of Incorporation', llp: 'LLP certificate of incorporation', partnership: 'Partnership deed' }[S.constitution] || 'Incorporation certificate, or partnership deed') + '</li>') + '<li>A cancelled cheque</li><li>PAN and Aadhaar of ' + (S.constitution ? single() ? 'the proprietor' : 'every ' + word() : 'the proprietor, or of every partner or director') + '</li><li>A utility bill for your office, and the rent agreement if it is rented</li><li>Your company stamp and letterhead</li></ul></div>';
  }
  function cType() { return S.constitution ? {} : { constitution: 'Choose the kind of firm.' }; }

  /* ---- company ---- */
  function rCompany() {
    var c = C(), h = '<h1>' + (single() ? 'Your business' : 'Company details') + '</h1><p class="lead">Write everything exactly as on your certificates.</p><div class="form"><div class="grid">';
    h += single() ? fld('entity.tradeName', 'Name of the business', { req: true, auto: 'organization' }) + fld('entity.legalName', 'Name of the proprietor', { req: true, help: 'As on the PAN card', auto: 'name' })
      : fld('entity.legalName', isCo() ? 'Name of the company' : 'Name of the firm', { req: true, help: 'As on the PAN card', auto: 'organization' });
    if (c.reg) h += fld('entity.regNo', c.reg, { up: true, req: !!c.regRe, rule: c.regRe === 'cin' ? function (v) { return V.isCIN(v) ? ok('CIN format is right') : bad('CIN is 21 characters, e.g. U74899DL1987PTC027852'); } : c.regRe === 'llpin' ? function (v) { return V.isLLPIN(v) ? ok('LLPIN format is right') : bad('LLPIN looks like AAB-1234'); } : null });
    h += '</div>' + (c.regRe === 'cin' ? verifyRow('cin', 'CIN', 'cin') : '');
    h += '<h2>Address</h2><p class="help">The address on your GST certificate.</p><div class="grid" style="margin-top:12px">' + fld('addr.l1', 'Building and street', { req: true, auto: 'address-line1' }) + fld('addr.l2', 'Area or landmark', { auto: 'address-line2' }) + '</div>' +
      '<div class="grid g3" style="margin-top:12px">' + fld('addr.city', 'City or district', { req: true }) + fld('addr.state', 'State', { select: YS.STATES, req: true }) + fld('addr.pin', 'PIN code', { req: true, inputmode: 'numeric', max: 6, rule: function (v) { return V.isPIN(v) ? ok() : bad('6 digits'); } }) + '</div></div>';
    return h;
  }
  function cCompany() {
    var e = {}, E = S.entity, a = S.addr;
    if (single() && !(E.tradeName || '').trim()) e['entity.tradeName'] = 'Enter the name of the business';
    if (!(E.legalName || '').trim()) e['entity.legalName'] = single() ? 'Enter the name of the proprietor' : 'Enter the name';
    if (C().regRe === 'cin' && !V.isCIN(E.regNo)) e['entity.regNo'] = 'Enter a valid CIN';
    if (C().regRe === 'llpin' && !V.isLLPIN(E.regNo)) e['entity.regNo'] = 'Enter a valid LLPIN';
    if (!(a.l1 || '').trim()) e['addr.l1'] = 'Enter the building and street'; if (!(a.city || '').trim()) e['addr.city'] = 'Enter the city'; if (!a.state) e['addr.state'] = 'Choose the state'; if (!V.isPIN(a.pin)) e['addr.pin'] = 'Enter the 6-digit PIN code';
    return e;
  }

  /* ---- online checks ---- */
  function verifyRow(key, label, type) {
    var v = S.verify[key] || {}, live = SERVER.verify[type];
    if (!live && !v.status) return '';
    return '<div class="row chkrow"><span><b>' + esc(label) + '</b> ' + pill(v.status) + (v.detail ? ' <small>' + esc(v.detail) + '</small>' : '') + '</span>' + (live ? '<button type="button" class="btn sm" data-verify="' + key + '" data-vtype="' + type + '"' + (UI.busy === key ? ' disabled' : '') + '>' + (UI.busy === key ? 'Checking...' : v.status === 'verified' ? 'Check again' : 'Verify') + '</button>' : '') + '</div>';
  }
  /* a number has to be verified before the client goes on. If the checking service itself is down, the server says so (pending) and YAM checks it by hand */
  function gate(e, key, type, path, what) {
    var v = S.verify[key] || {}; if (e[path] || !SERVER.verify[type] || v.status === 'verified' || v.status === 'pending') return;
    e[path] = v.status === 'failed' ? what + ' could not be verified. ' + (v.detail || '') : 'Press Verify to check ' + what.charAt(0).toLowerCase() + what.slice(1) + '.';
  }

  /* ---- company papers ---- */
  function docHtml(s) { return '<div class="doc' + (UI.errors['file.' + s.id] ? ' miss' : '') + '" data-slot="' + s.id + '"><header><span>' + esc(s.label) + '</span>' + tag(s.req) + '</header>' + (s.hint ? '<p>' + esc(s.hint) + '</p>' : '') + slotHtml(s) + '</div>'; }
  var byId = function (a, id) { return a.filter(function (s) { return s.id === id; })[0]; };
  function rPapers() {
    var sl = slotsAt('papers'), pid = single() ? 'ppan_0' : 'entity_pan', more = sl.filter(function (s) { return s.req !== true && s.id !== 'iec_cert'; }), rest = sl.filter(function (s) { return s.req === true && s.id !== pid && !/^gst_/.test(s.id); });
    var h = '<h1>Company papers</h1><p class="lead">PAN and GST are a must, and we check both online. PDF or photo, up to ' + CFG.limits.fileMB + ' MB each.</p>';
    h += '<div class="paper"><header><h2>PAN</h2>' + tag(true) + '</header><div class="grid">' + fld('entity.pan', single() ? 'PAN of the proprietor' : 'PAN of the ' + (isCo() ? 'company' : 'firm'), { up: true, req: true, max: 10, rule: function (v) { if (!V.isPAN(v)) return bad('PAN is 10 characters, e.g. ABCDE1234F'); return V.panMatchesConstitution(v, S.constitution) ? ok(V.panHolderType(v) + ' PAN') : bad('This is the PAN of: ' + V.panHolderType(v) + '. It does not fit the kind of firm you chose.'); } }) + '</div>' + verifyRow('pan', 'PAN', 'pan') + docHtml(byId(sl, pid)) + '</div>';
    h += '<div class="paper"><header><h2>GST</h2>' + tag(true) + '</header>' + S.ids.gstins.map(function (g, i) {
      return '<div class="gst"><div class="row">' + fld('ids.gstins.' + i + '.no', 'GSTIN' + (S.ids.gstins.length > 1 ? ' ' + (i + 1) : ''), { up: true, max: 15, req: true, rule: function (v) { v = V.up(v); if (!V.isGSTIN(v)) return bad(v.length === 15 ? 'Please re-check this number, one character is wrong' : 'GSTIN is 15 characters'); if (V.isPAN(S.entity.pan) && V.gstinPAN(v) !== V.up(S.entity.pan)) return bad('This GSTIN has another PAN in it: ' + V.gstinPAN(v)); return ok('State: ' + V.gstinState(v)); } }) +
        (S.ids.gstins.length > 1 ? '<button type="button" class="btn sm" data-act="gst-del" data-i="' + i + '">Remove</button>' : '') + '</div>' + verifyRow('gst' + i, 'GSTIN', 'gstin') + docHtml(byId(sl, 'gst_' + i)) + '</div>';
    }).join('') + '<button type="button" class="btn sm" data-act="gst-add">Add another GSTIN</button></div>';
    if (rest.length) h += '<div class="paper"><header><h2>' + (isCo() ? 'Company documents' : 'Firm documents') + '</h2></header><div style="margin-top:12px">' + rest.map(docHtml).join('') + '</div></div>';
    h += '<div class="paper"><header><h2>IEC</h2>' + tag(false) + '</header><div class="grid">' + fld('entity.iec', 'IEC number', { up: true, max: 10, rule: function (v) { return V.isIEC(v) ? ok() : bad('IEC is 10 characters'); } }) + '</div>' + docHtml(byId(sl, 'iec_cert')) + '</div>';
    h += '<details data-g="more"' + (UI.open.more ? ' open' : '') + '><summary>MSME and other papers<small>Optional</small></summary><div class="grid g2">' + fld('entity.udyam', 'MSME (Udyam) number', { up: true, rule: function (v) { return V.isUdyam(v) ? ok() : bad('Format: UDYAM-XX-00-0000000'); } }) + fld('entity.website', 'Website', { ph: 'https://' }) + '</div><div style="margin-top:16px">' + more.map(docHtml).join('') + '</div></details>';
    return h;
  }
  function cPapers() {
    var e = {}, E = S.entity;
    if (!V.isPAN(E.pan)) e['entity.pan'] = 'Enter a valid PAN'; else if (!V.panMatchesConstitution(E.pan, S.constitution)) e['entity.pan'] = 'This PAN does not fit the kind of firm you chose.';
    gate(e, 'pan', 'pan', 'entity.pan', 'The PAN');
    S.ids.gstins.forEach(function (g, i) { var p = 'ids.gstins.' + i + '.no'; if (!V.isGSTIN(g.no)) e[p] = 'Enter a valid GSTIN'; else if (V.isPAN(E.pan) && V.gstinPAN(g.no) !== V.up(E.pan)) e[p] = 'This GSTIN does not have your PAN in it'; gate(e, 'gst' + i, 'gstin', p, 'The GSTIN'); });
    if (E.iec && !V.isIEC(E.iec)) e['entity.iec'] = 'IEC is 10 characters. Correct it or leave it empty.';
    if (E.udyam && !V.isUdyam(E.udyam)) e['entity.udyam'] = 'Correct the MSME number or leave it empty.';
    return needFiles(e, 'papers');
  }

  /* ---- bank ---- */
  function rBank() {
    return '<h1>Bank account</h1><p class="lead">We check this account online. It must be in the name of ' + esc((bizName() || 'the business').replace(/\.$/, '')) + '.</p><div class="form"><div class="grid g2">' +
      fld('bank.holder', 'Account holder name', { req: true, help: 'As on the bank account' }) + fld('bank.type', 'Account type', { select: ['Current', 'Savings', 'Cash credit / OD', 'EEFC'] }) + fld('bank.name', 'Bank', { req: true }) + fld('bank.branch', 'Branch', { req: true }) +
      fld('bank.acct', 'Account number', { inputmode: 'numeric', req: true, rule: function (v) { return V.isAccount(v) ? ok() : bad('9 to 18 digits'); } }) + fld('bank.ifsc', 'IFSC (code for NEFT and RTGS)', { up: true, max: 11, req: true, rule: function (v) { return V.isIFSC(v) ? ok() : bad('IFSC is 11 characters, e.g. HDFC0001234'); } }) + '</div>' + verifyRow('bank', 'Bank account', 'bank') +
      '<p class="help">To check the account, a Rs. 1 credit may reach it.</p></div><div style="margin-top:20px">' + slotsAt('bank').map(docHtml).join('') + '</div>';
  }
  function cBank() {
    var e = {}, b = S.bank, r = function (k, m) { if (!(b[k] || '').trim()) e['bank.' + k] = m; };
    r('holder', 'Enter the account holder name'); r('name', 'Enter the bank'); r('branch', 'Enter the branch'); if (!V.isAccount(b.acct)) e['bank.acct'] = 'Enter the account number'; if (!V.isIFSC(b.ifsc)) e['bank.ifsc'] = 'Enter the IFSC';
    if (!Object.keys(e).length) gate(e, 'bank', 'bank', 'bank.acct', 'The bank account');
    return needFiles(e, 'bank');
  }

  /* ---- people ---- */
  function rCount() {
    var w = word(), a = []; for (var i = 1; i <= 20; i++) a.push(String(i));
    return '<h1>How many ' + w + 's are there?</h1><p class="lead">Count every ' + w + '. Next, we ask for the details of each one, on a page of their own.</p><div class="q"><label class="f" for="cnt">Number of ' + w + 's</label><select class="big" id="cnt" data-count><option value="">Choose the number</option>' + a.map(function (x) { return '<option' + (S.count === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></div>' +
      '<div class="need"><h3>For each ' + w + '</h3><ul><li>Name and date of birth</li><li>PAN card</li><li>Aadhaar card</li></ul></div>';
  }
  function cCount() { return +S.count ? {} : { count: 'Choose the number of ' + word() + 's.' }; }
  function personFields(i) {
    var p = S.people[i], P = 'people.' + i + '.', out = isOut(p), roles = YS.personRoles(S), h = '<div class="grid g2">';
    if (!single()) h += fld(P + 'name', 'Full name', { req: true, help: 'As on the PAN card' });
    h += fld(P + 'dob', 'Date of birth', { type: 'date', req: true });
    if (out) h += fld(P + 'designation', 'Position in the business', { req: true, help: 'For example Logistics Manager' }); else if (roles.length > 1) h += fld(P + 'role', 'Position', { select: roles, req: true });
    if (!out && C().din) h += fld(P + 'din', C().din + ', if you have it at hand', { max: 8, inputmode: 'numeric', rule: function (v) { return V.isDIN(v) ? ok() : bad('8 digits'); } });
    h += '</div>'; var sl = personSlots().filter(function (s) { return s.person === i && s.at !== 'papers' && !(/^pph_/.test(s.id) && s.at === 'signer'); });
    if (!single()) h += '<h2 style="margin:26px 0 10px">PAN</h2><div class="grid">' + fld(P + 'pan', 'PAN number', { up: true, max: 10, req: true, rule: PAN_RULE }) + '</div>' + verifyRow('pv' + i, 'PAN', 'pan') + docHtml(sl.shift());
    h += '<h2 style="margin:26px 0 10px">Aadhaar</h2>' + (SERVER.aadhaar ? '<div class="row chkrow"><span><b>Aadhaar</b> ' + pill((S.verify['aad' + i] || {}).status) + '</span><button type="button" class="btn sm" data-act="digilocker" data-i="' + i + '">Verify with DigiLocker</button></div>' : '') + sl.map(docHtml).join('');
    return h;
  }
  function checkPerson(e, i) {
    var p = S.people[i], P = 'people.' + i + '.', who = isOut(p) ? 'the authorised signatory' : word() + ' ' + (i + 1);
    if (!(p.name || '').trim()) e[P + 'name'] = 'Enter the name of ' + who;
    if (!p.dob) e[P + 'dob'] = 'Enter the date of birth'; else if (!(new Date(p.dob) < new Date()) || +p.dob.slice(0, 4) < 1900) e[P + 'dob'] = 'Check the date of birth';
    if (isOut(p) && !(p.designation || '').trim()) e[P + 'designation'] = 'Enter the position in the business';
    if (p.din && !isOut(p) && C().din && !V.isDIN(p.din)) e[P + 'din'] = C().din + ' is 8 digits';
    if (single()) return;
    if (!V.isPAN(p.pan) || V.up(p.pan)[3] !== 'P') e[P + 'pan'] = 'Enter the PAN of ' + who;
    else S.people.forEach(function (q, k) { if (k !== i && V.up(q.pan) === V.up(p.pan)) e[P + 'pan'] = 'This PAN is already given for ' + ((q.name || '').trim() || 'another person') + '.'; });
    gate(e, 'pv' + i, 'pan', P + 'pan', 'The PAN');
  }
  function rPerson(i) {
    var w = word(), n = +S.count;
    return '<h1>' + (single() ? 'The proprietor' : Cap(w) + (n > 1 ? ' ' + (i + 1) + ' of ' + n : '')) + '</h1><p class="lead">' + (single() ? esc(S.entity.legalName || '') + ' signs all the papers. A proprietor cannot authorise someone else.' : 'Details and papers of this ' + w + '.') + '</p>' + personFields(i);
  }
  function cPerson(i) { var e = {}; checkPerson(e, i); return needFiles(e, 'person:' + i); }

  /* ---- authorised signatory ---- */
  function names() { return S.people.filter(YS.isPrincipal).map(function (p, i) { return [String(i), (p.name || '').trim() || Cap(word()) + ' ' + (i + 1)]; }); }
  function rSigner() {
    var w = word(), o = S.people.length - 1, opt = function (cur) { return function (x) { return '<option value="' + x[0] + '"' + (cur === x[0] ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }; };
    var h = '<h1>Who is the authorised signatory?</h1><p class="lead">This person signs the KYC papers and the letter that authorises YAM to clear your cargo.</p><div class="q"><label class="f" for="sgn">Authorised signatory</label><select class="big" id="sgn" data-sign><option value="">Choose the person</option>' + names().map(opt(S.sign)).join('') + '<option value="other"' + (S.sign === 'other' ? ' selected' : '') + '>Other (not a ' + w + ')</option></select></div>';
    if (!S.sign) return h;
    if (S.sign !== 'other') return h + '<div class="need q"><p>' + esc(namesOf(signers())) + ' is a ' + w + ', so no ' + (isCo() ? 'board resolution' : 'authority letter') + ' is needed.</p></div>' + slotsAt('signer').map(docHtml).join('');
    var pap = byId(paperSlots(), 'sl_authority'), ph = byId(personSlots(), 'pph_' + o);
    h += '<div class="need q"><p>' + (isCo() ? 'The person must be an officer or employee of the company. We need a board resolution, and this person\'s PAN and Aadhaar.' : 'We need an authority letter signed by a partner, and this person\'s PAN and Aadhaar.') + '</p></div>';
    h += '<div class="paper"><h2>Details of the authorised signatory</h2><div style="margin-top:14px">' + personFields(o) + docHtml(ph) + '</div></div>';
    h += '<div class="q" style="margin-top:8px"><label class="f" for="gvr">' + (isCo() ? 'Which director certifies the board resolution?' : 'Which partner signs the authority letter?') + '</label><select id="gvr" data-giver>' + names().map(opt(S.giver)).join('') + '</select></div>';
    return h + paperHtml(pap) + '<p class="say" role="status" id="say"></p>';
  }
  function cSigner(all) {
    if (!S.sign) return { sign: 'Choose the authorised signatory.' };
    var e = {}; if (S.sign === 'other') checkPerson(e, S.people.length - 1); return needFiles(e, 'signer', all ? null : /^sl_/); // the signed letter can follow, it is asked for again before sending
  }

  /* ---- address proof ---- */
  function rProof() {
    return '<h1>Address proof</h1><p class="lead">For the address you gave: ' + esc(addrLine() || 'your office') + '</p><div class="q"><h2>Is the office owned or rented?</h2>' + pick('addr.premises', [['owned', 'Owned', 'We need a utility bill.'], ['rented', 'Rented or leased', 'We need the agreement, and a utility bill in the owner\'s name.']], 'two') + '</div>' + slotsAt('proof').map(docHtml).join('') +
      '<div style="margin-top:12px">' + fld('addr.branches', 'Other offices, branches or godowns', { area: true, help: 'One address on each line. Leave empty if there are none.' }) + '</div><div class="note blue">We may visit or call to confirm that you work from this address, as the customs rules require us to check.</div>';
  }
  function cProof() { return /^(owned|rented)$/.test(S.addr.premises) ? needFiles({}, 'proof') : { 'addr.premises': 'Choose owned or rented.' }; }

  /* ---- YAM office and the letter ---- */
  function rYam() {
    var h = '<h1>Which YAM office will handle your work?</h1><p class="lead">Your authorisation letter is made out for this office, and you send the signed originals there.</p>' +
      '<div class="q">' + pick('office', ['delhi', 'mumbai'].map(function (k) { var o = YF.OFFICES[k]; return [k, o.label, o.lines.join(', ') + '. Handles ' + o.covers + '.']; }), 'two') + '</div>' +
      '<div class="q"><h2>What should we clear for you?</h2>' + pick('role', [['import', 'Imports'], ['export', 'Exports'], ['both', 'Both']], 'three') + '</div>';
    if (!S.office || !S.role) return h;
    return h + paperHtml(byId(paperSlots(), 'sl_auth')) + '<p class="say" role="status" id="say"></p>';
  }
  function cYam(all) { var e = {}; if (!S.office) e.office = 'Choose the YAM office.'; if (!S.role) e.role = 'Choose imports, exports or both.'; return S.office && S.role ? needFiles(e, 'yam', all ? null : /^sl_/) : e; }

  /* ---- contact ---- */
  /* The code step. Email: always needed. Mobile: a WhatsApp code from YAM's number; if WhatsApp cannot deliver it, or it has not come after a minute,
   * the client may go on without it (status 'call') and YAM is told to confirm the number by a call. */
  var codeOn = function (ch) { return ch === 'email' ? !!SERVER.otp.email : !!(SERVER.otp.whatsapp || SERVER.otp.sms); }, codeBy = function (ch) { return ch === 'email' ? 'email' : SERVER.otp.whatsapp ? 'whatsapp' : 'sms'; };
  function otpBlock(ch) {
    var v = S.verify[ch] || {}, u = UI['otp' + ch], busy = UI.busy === 'otp' + ch, wa = codeBy(ch) === 'whatsapp', by = wa ? ' on WhatsApp' : ch === 'email' ? ' by email' : ' by SMS', b = function (act, t, cls) { return '<button type="button" class="btn sm' + (cls || '') + '" data-act="' + act + '" data-ch="' + ch + '"' + (busy ? ' disabled' : '') + '>' + t + '</button>'; };
    if (v.status === 'verified') return '<p class="code">' + pill('verified') + '</p>';
    if (!codeOn(ch)) return '';
    if (v.status === 'call') return '<p class="code"><span class="pill info">Not verified</span> We will call this number to confirm it.</p><p class="code">' + b('otp-send', 'Send a code again') + '</p>';
    if (!u) return '<div class="code">' + b('otp-send', busy ? 'Sending...' : 'Send code' + by) + '</div>';
    var skip = ch === 'mobile' && (u.fail || u.late) ? b('otp-skip', 'Go on without the code') : '', msg = u.err ? '<p class="err" role="alert">' + esc(u.err) + '</p>' : '';
    if (u.fail) return '<div class="code">' + msg + '<div class="btns">' + b('otp-send', 'Try again') + skip + '</div></div>';
    return '<div class="code"><label class="f" for="code-' + ch + '">6-digit code sent' + by + '</label><div class="row"><input type="text" id="code-' + ch + '" inputmode="numeric" autocomplete="one-time-code" maxlength="6" data-otpcode="' + ch + '" value="' + esc(u.code || '') + '">' + b('otp-check', busy ? 'Checking...' : 'Confirm', ' fill') + '</div>' + msg +
      (u.late ? '<p class="help">' + (ch === 'email' ? 'No code yet? Look in the spam folder too.' : 'No code yet?') + '</p><div class="btns">' + b('otp-send', 'Send a new code') + skip + '</div>' : '<p class="help">The code works for 10 minutes.</p>') + '</div>';
  }
  function otpShow(ch, focus) { var o = $('#otp-' + ch); if (!o) return; var i = o.querySelector('input'), had = i && document.activeElement === i; if (i && UI['otp' + ch]) UI['otp' + ch].code = i.value; o.innerHTML = otpBlock(ch); i = o.querySelector('input'); if (i && (focus || had)) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
  function rContact() {
    var mob = function (v) { return (V.isMobileIN(v) || V.isPhoneIntl(v)) ? ok() : bad('Enter a valid mobile number'); };
    return '<h1>Contact person</h1><p class="lead">The person who will send us shipment documents and get our updates.' + (codeOn('email') ? ' We check the email' + (codeOn('mobile') ? ' and the mobile, each' : '') + ' with a code.' : '') + '</p><div class="form"><div class="grid g2">' +
      fld('contact.name', 'Full name', { req: true, auto: 'name' }) + fld('contact.designation', 'Designation', { req: true }) + '</div>' +
      '<div class="grid g2" style="margin-top:12px"><div>' + fld('contact.email', 'Email', { type: 'email', req: true, auto: 'email', rule: function (v) { return V.isEmail(v) ? ok() : bad('Enter a valid email'); } }) + '<div id="otp-email">' + otpBlock('email') + '</div></div>' +
      '<div>' + fld('contact.mobile', codeBy('mobile') === 'whatsapp' ? 'Mobile number with WhatsApp' : 'Mobile number', { type: 'tel', req: true, auto: 'tel', help: '10 digits. For a number outside India, start with + and the country code.', rule: mob }) + '<div id="otp-mobile">' + otpBlock('mobile') + '</div></div></div>' +
      '<div class="grid g2" style="margin-top:12px">' + fld('contact.alt', 'Another mobile or landline') + fld('contact.accountsEmail', 'Email for bills', { type: 'email' }) + '</div></div>' +
      '<div class="note blue">We use these only for your shipments, billing and compliance. We never sell or share them.</div>';
  }
  function cContact() {
    var e = {}, c = S.contact, v = S.verify, done = function (ch, re) { return !codeOn(ch) || (v[ch] && re.test(v[ch].status) && v[ch].to === c[ch]); };
    if (!(c.name || '').trim()) e['contact.name'] = 'Enter the name'; if (!(c.designation || '').trim()) e['contact.designation'] = 'Enter the designation';
    if (!V.isEmail(c.email)) e['contact.email'] = 'Enter a valid email'; else if (!done('email', /^verified$/)) e['contact.email'] = 'Confirm this email with the code we send.';
    if (!(V.isMobileIN(c.mobile) || V.isPhoneIntl(c.mobile))) e['contact.mobile'] = 'Enter a valid mobile number'; else if (!done('mobile', /^(verified|call)$/)) e['contact.mobile'] = 'Confirm this mobile with the code we send.';
    return e;
  }


  /* ---- trade ---- */
  function rTrade() {
    return '<h1>Tell us about your trade</h1><p class="lead">A few details about what you ship, so we can serve you well.</p>' +
      '<div class="form"><div class="grid g2">' + fld('trade.hs', 'Main HS codes or products', { help: 'e.g. 8481 valves, 3907 polymers', area: true, req: true }) + fld('trade.countries', 'Main countries you trade with', { area: true, req: true }) + '</div>' +
      '<div class="grid g2" style="margin-top:14px">' + fld('entity.nature', 'Nature of business', { select: YS.NATURE, req: true }) + fld('entity.turnover', 'Yearly turnover', { select: YS.TURNOVER }) + '</div>' +
      '<h2>Ports you usually use</h2>' + chips('trade.ports', S.office === 'mumbai' ? CFG.ports.slice().sort(function (a, b) { return /Mumbai|JNPT|Mundra|Pipavav/.test(b) - /Mumbai|JNPT|Mundra|Pipavav/.test(a); }) : CFG.ports, true) + '<h2>Mode of transport</h2>' + chips('trade.modes', YS.MODES, true) +
      '<div class="grid g2" style="margin-top:14px">' + fld('trade.volume', 'Shipments you expect in a month', { inputmode: 'numeric' }) + fld('trade.value', 'Trade value you expect in a year', { select: YS.TURNOVER }) + fld('trade.incoterm', 'Usual Incoterm', { select: YS.INCOTERMS }) + fld('trade.heard', 'How did you hear about us?', { select: YS.HEARD }) + '</div></div>';
  }
  function cTrade() { var e = {}; if (!(S.trade.hs || '').trim()) e['trade.hs'] = 'Enter what you ship'; if (!(S.trade.countries || '').trim()) e['trade.countries'] = 'Enter the countries'; if (!S.entity.nature) e['entity.nature'] = 'Choose the nature of business'; return e; }

  /* ---- uploads and letters ---- */
  function slotHtml(s, up) {
    var fs = FILES[s.id] || [];
    return '<div class="files">' + fs.map(function (f, k) { return '<div class="file">' + (f.thumb ? '<img src="' + f.thumb + '" alt="">' : '') + '<span>' + esc(f.name) + ' <small>' + V.humanSize(f.size) + '</small></span>' + (f.isImg && !/^(office_photo|sl_)/.test(s.id) ? '<button type="button" class="link" data-act="mask" data-s="' + s.id + '" data-k="' + k + '">Mask</button>' : '') + '<button type="button" class="link" data-act="rm" data-s="' + s.id + '" data-k="' + k + '">Remove</button></div>'; }).join('') + '</div>' +
      '<label class="up' + (fs.length ? ' more' : '') + '" data-drop="' + s.id + '">' + (fs.length ? 'Add another file' : up || 'Choose a file or take a photo') + '<input type="file" data-up-slot="' + s.id + '" accept="' + (s.id === 'office_photo' ? 'image/*' : '.pdf,.jpg,.jpeg,.png,.webp,.heic,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip,image/*') + '" multiple></label>';
  }
  var tag = function (r) { return r === true ? '<span class="tag r">Required</span>' : r === 'if' ? '<span class="tag o">If it applies</span>' : '<span class="tag o">Optional</span>'; };
  function paperHtml(p) {
    return '<div class="paper" data-slot="' + p.id + '"><header><h2>' + esc(p.label) + '</h2>' + tag(p.req) + '</header><p>' + esc(p.hint) + '</p><p class="must"><b>' + (p.byWord || 'Signed by') + ':</b> ' + esc(namesOf(p.by)) + (p.byNote ? ', ' + p.byNote : '') + '</p>' +
      '<div class="two"><div class="do"><i>1</i><div><b>Get the format, filled in with your details</b><div class="btns"><button type="button" class="btn" data-view="' + p.fmt + '">Read it</button><button type="button" class="btn" data-dl="docx" data-id="' + p.fmt + '">Word</button><button type="button" class="btn" data-dl="pdf" data-id="' + p.fmt + '">PDF</button></div></div></div>' +
      '<div class="do"><i>2</i><div><b>Upload the signed copy, on our format or yours</b>' + slotHtml(p, 'Upload the signed copy') + '</div></div></div><p class="help" style="margin-top:12px">Need time to get it signed? Download the format, press Continue, and add the signed copy at the end. Keep this page open, because uploaded files are lost when you close it.</p></div>';
  }
  function save_letter(id, kind, say) {
    var rows = YF.build(id, letterData()), nm = YF.LIST.filter(function (x) { return x.id === id; })[0].file, tell = function (t) { if (say) say.textContent = t; };
    tell('Preparing the file.');
    var job = kind === 'docx' ? lib('https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js', 'JSZip').then(function (Z) { return YF.docx(rows, Z); }) : YF.pdf(rows, window.PDFLib);
    job.then(function (b) { download(b, nm + '.' + kind, kind === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf'); tell('Downloaded. Look in your Downloads folder.'); }).catch(function () { tell('The file could not be made. Please try again, or use the other format.'); });
  }
  var LIB = {};
  function lib(u, g) { return window[g] ? Promise.resolve(window[g]) : LIB[u] || (LIB[u] = new Promise(function (y, n) { var t = document.createElement('script'); t.src = u; t.onload = function () { y(window[g]); }; t.onerror = function () { delete LIB[u]; n(new Error('load')); }; document.head.appendChild(t); })); }
  function sheet(rows) { return '<div class="sheet">' + rows.map(function (r) { return '<p class="' + r[0] + '">' + esc(r[1]).replace(/\[[A-Z][^\]]*\]/g, '<mark>$&</mark>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/_{12,}/g, '________') + '</p>'; }).join('') + '</div>'; }
  function viewLetter(id) {
    $('#dt').textContent = YF.LIST.filter(function (x) { return x.id === id; })[0].name; $('#db').innerHTML = sheet(YF.build(id, letterData())); $('#dw').dataset.id = $('#dp').dataset.id = id; $('#ds').textContent = '';
    var d = $('#dlg'); if (d.showModal) d.showModal(); else d.setAttribute('open', ''); d.scrollTop = 0;
  }



  /* ---- office photo ---- */
  var PLAY = 'https://play.google.com/store/apps/details?id=com.gpsmapcamera.geotagginglocationonphoto', APPLE = 'https://apps.apple.com/in/app/gps-map-camera-geotag-photo/id1503116917';
  function photoWho() { var a = [single() ? 'The proprietor' : 'A ' + word()]; if (S.signer === 'out') a.push('The authorised signatory'); return a; }
  function rPhoto() {
    var w = photoWho();
    return '<h1>A photo at your office</h1><p class="lead">One photo of ' + esc(w.map(function (x) { return x.toLowerCase(); }).join(' or ')) + ' at your office, next to the board with your ' + 'company name and GST number' + '. A GPS camera app prints the place and time on it.</p>' +
      '<div class="photo"><figure class="sample">' + window.SAMPLE_SVG + '</figure><ul class="legend"><li><i>1</i><span>Face clearly visible, looking at the camera</span></li><li><i>2</i><span>Board readable: company name and GSTIN</span></li><li><i>3</i><span>Your office entrance or reception</span></li><li><i>4</i><span>Address, latitude, longitude, date and time all showing</span></li></ul></div>' +
      (w.length > 1 ? '<div class="q"><h2>Who is in the photo?</h2>' + chips('photoWho', w, false) + '</div>' : '') +
      '<div class="q"><h2>How to take it</h2><ol class="steps"><li><div><b>Get the free GPS Map Camera app</b><div class="btns"><a class="btn fill" href="' + PLAY + '" target="_blank" rel="noopener">Android</a><a class="btn fill" href="' + APPLE + '" target="_blank" rel="noopener">iPhone</a></div><p class="help" style="margin-top:8px">Another GPS camera app is fine if the photo shows the same details.</p></div></li><li><div><b>Allow location, and leave it on automatic</b><p class="help">Take the photo while you are at the office. A location typed in by hand is not accepted.</p></div></li><li><div><b>Take the photo in daylight</b><p class="help">Ask someone else to click it, so that both you and the board fit in.</p></div></li><li><div><b>Upload the original from your phone</b><p class="help">Photos forwarded on WhatsApp lose detail.</p></div></li></ol></div>' +
      '<div class="q" data-slot="office_photo"><h2>Your photo</h2>' + slotHtml(photoSlots()[0], 'Upload the office photo') + '</div>';
  }
  var ALLOWED = /\.(pdf|jpe?g|png|webp|heic|heif|docx?|xlsx?|csv|txt|zip)$/i;

  function readFile(file) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(new Uint8Array(r.result)); }; r.onerror = rej; r.readAsArrayBuffer(file); }); }
  function imgFromBlob(blob) { return new Promise(function (res, rej) { var u = URL.createObjectURL(blob), im = new Image(); im.onload = function () { URL.revokeObjectURL(u); res(im); }; im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('decode')); }; im.src = u; }); }
  function toJpeg(im, maxDim, q) { var sc = Math.min(1, maxDim / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * sc); c.height = Math.round(im.naturalHeight * sc); var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); return new Promise(function (r) { c.toBlob(r, 'image/jpeg', q); }); }
  async function addFiles(slot, list) {
    var arr = Array.prototype.slice.call(list), msgs = [];
    FILES[slot] = FILES[slot] || [];
    for (var i = 0; i < arr.length; i++) {
      var f = arr[i];
      if (FILES[slot].length >= CFG.limits.maxFilesPerSlot) { msgs.push('Max ' + CFG.limits.maxFilesPerSlot + ' files here.'); break; }
      if (!ALLOWED.test(f.name) && !/^image\//.test(f.type)) { msgs.push(f.name + ': this file type is not accepted.'); continue; }
      if (f.size > CFG.limits.fileMB * 1048576 * (/^image\//.test(f.type) ? 4 : 1)) { msgs.push(f.name + ': larger than ' + CFG.limits.fileMB + ' MB.'); continue; }
      var rec = { name: f.name, type: f.type || '', size: f.size, isImg: false };
      try {
        if (/^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name)) {
          var im = await imgFromBlob(f), asIs = slot === 'office_photo' && /jpe?g|png/i.test(f.type) && f.size <= CFG.limits.fileMB * 1048576; // keep the original office photo: shrinking it would remove its GPS data
          var needs = !asIs && (f.size > 1.8 * 1048576 || !/jpe?g|png/i.test(f.type) || Math.max(im.naturalWidth, im.naturalHeight) > 2600);
          var blob = needs ? await toJpeg(im, 2400, 0.86) : f;
          rec.bytes = new Uint8Array(await blob.arrayBuffer()); rec.type = needs ? 'image/jpeg' : f.type; rec.name = needs ? f.name.replace(/\.\w+$/, '') + '.jpg' : f.name; rec.size = rec.bytes.length; rec.isImg = true;
          rec.thumb = URL.createObjectURL(new Blob([rec.bytes], { type: rec.type }));
          if (!needs) rec.view = new Uint8Array(await (await toJpeg(im, 2000, 0.86)).arrayBuffer()); // upright copy for the PDF: phone photos carry a turn that PDFs ignore
        } else rec.bytes = await readFile(f);
      } catch (e) { msgs.push(f.name + ': could not be read' + (/\.hei[cf]$/i.test(f.name) ? ' (HEIC is not supported by this browser; please save as JPEG)' : '') + '.'); continue; }
      if (rec.size > CFG.limits.fileMB * 1048576) { msgs.push(rec.name + ': still larger than ' + CFG.limits.fileMB + ' MB after compressing.'); continue; }
      FILES[slot].push(rec);
    }
    if (FILES[slot].length) delete UI.errors['file.' + slot];
    if (msgs.length) alert(msgs.join('\n'));
    var y = window.scrollY; render(true); window.scrollTo(0, y);
  }
  function maskTool(slot, k) {
    var rec = FILES[slot][k], m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = '<div class="box"><p style="margin:0 0 8px"><b>Hide the sensitive part.</b> Drag with your finger or mouse to draw black boxes over the first 8 digits of the Aadhaar number (and anything else you want to hide). Then save.</p><canvas id="mc"></canvas><div class="row" style="margin-top:10px"><button class="btn sm" id="mu">Undo last box</button><button class="btn sm" id="mx">Cancel</button><button class="btn sm" id="ms">Save masked copy</button></div></div>';
    document.body.appendChild(m);
    var cv = $('#mc', m), ctx = cv.getContext('2d'), boxes = [], cur = null, im = new Image();
    im.onload = function () { var sc = Math.min(1, 900 / im.naturalWidth); cv.width = im.naturalWidth * sc; cv.height = im.naturalHeight * sc; cv.dataset.sc = sc; draw(); };
    im.src = rec.thumb;
    function draw() { ctx.drawImage(im, 0, 0, cv.width, cv.height); ctx.fillStyle = '#000'; boxes.concat(cur ? [cur] : []).forEach(function (b) { ctx.fillRect(b.x, b.y, b.w, b.h); }); }
    function pos(e) { var r = cv.getBoundingClientRect(), t = e.touches ? e.touches[0] : e; return { x: (t.clientX - r.left) * cv.width / r.width, y: (t.clientY - r.top) * cv.height / r.height }; }
    cv.addEventListener('pointerdown', function (e) { var p = pos(e); cur = { x: p.x, y: p.y, w: 0, h: 0 }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', function (e) { if (!cur) return; var p = pos(e); cur.w = p.x - cur.x; cur.h = p.y - cur.y; draw(); });
    cv.addEventListener('pointerup', function () { if (cur && Math.abs(cur.w) > 4 && Math.abs(cur.h) > 4) boxes.push(cur); cur = null; draw(); });
    $('#mu', m).onclick = function () { boxes.pop(); draw(); };
    $('#mx', m).onclick = function () { m.remove(); };
    $('#ms', m).onclick = function () { cv.toBlob(function (b) { b.arrayBuffer().then(function (ab) { rec.bytes = new Uint8Array(ab); rec.type = 'image/jpeg'; rec.size = rec.bytes.length; rec.masked = true; delete rec.view; rec.name = rec.name.replace(/\.\w+$/, '') + '-masked.jpg'; rec.thumb = URL.createObjectURL(b); m.remove(); render(true); }); }, 'image/jpeg', 0.9); };
  }


  /* ---- step 9 ---- */
  function rReview() {
    var E = S.entity, cc = V.crossChecks({ pan: E.pan, iec: E.iec, gstins: (S.ids.gstins || []).map(function (g) { return g.no; }) });
    var vr = function (k) { var v = S.verify[k]; return v && v.status === 'call' ? ' <span class="pill info">YAM will call to confirm</span>' : v && /^(verified|pending)$/.test(v.status) ? ' ' + pill(v.status) : ''; };
    var X = esc;
    var rows = [['Company', X(bizName()) + '<br>' + X(C().label || '')], ['YAM office', X(office().label)], ['Work', { import: 'Imports', export: 'Exports', both: 'Imports and exports' }[S.role]], ['Signs the papers', signers().map(function (p) { return X(p.name) + ', ' + X(roleOf(p)); }).join('<br>')]].concat(S.signer === 'out' ? [[isCo() ? 'Certifies the board resolution' : 'Signs the authority letter', leads().map(function (p) { return X(p.name) + ', ' + X(roleOf(p)); }).join('<br>')]] : [], single() ? [['Proprietor', X(E.legalName)]] : [[Cap(word()) + 's', S.people.map(function (p, i) { return isOut(p) ? '' : X(p.name) + vr('pv' + i); }).filter(Boolean).join('<br>')]], C().reg ? [[C().reg.split(' (')[0], X(E.regNo || '-') + vr('cin')]] : [], [['PAN', X(E.pan) + vr('pan')], ['GSTIN', S.ids.gstins.map(function (g, i) { return X(g.no) + vr('gst' + i); }).join('<br>')], ['IEC', X(E.iec || 'Not given')], ['Address', X(addrLine()) + '<br>' + ({ owned: 'Owned', rented: 'Rented or leased' }[S.addr.premises] || '')], ['Contact', X(S.contact.name) + '<br>' + X(S.contact.email) + vr('email') + '<br>' + X(S.contact.mobile) + vr('mobile')], ['Bank', X(S.bank.name) + vr('bank')], ['Files', allSlots().reduce(function (n, s) { return n + fileCount(s.id); }, 0) + ' files, ' + V.humanSize(totalBytes())]]);
    var h = '<h1>Check and send</h1><p class="lead">Look over your answers before you send them to YAM Logistics.</p><table class="sum q"><tbody>' + rows.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td>' + r[1] + '</td></tr>'; }).join('') + '</tbody></table>';
    cc.forEach(function (x) { h += '<div class="note' + (x.level === 'error' ? ' red' : '') + '">' + esc(x.msg) + '</div>'; });
    var left = problems();
    if (left.length) h += '<div class="need q"><h3>Still to complete</h3><ul>' + left.map(function (x) { return '<li><button type="button" class="link" data-go="' + x.id + '">' + esc(x.name) + '</button><br>' + x.msg.map(esc).join('<br>') + '</li>'; }).join('') + '</ul></div>';
    h += '<div class="need q"><h3>After you press Send</h3><p>You get one PDF with your filled form and every document in it. Print it, have each page signed by the person named on it, and courier it to our ' + esc(office().short) + ' office.</p></div>';
    h += '<div class="form">' +
      '<label class="chk"><input type="checkbox" data-bind-chk="consent.true"' + (S.consent.true ? ' checked' : '') + '><span>I confirm the information and documents are true and correct, and I am authorised to share them for this business.</span></label>' +
      '<label class="chk"><input type="checkbox" data-bind-chk="consent.verify"' + (S.consent.verify ? ' checked' : '') + '><span>I authorise ' + esc(CFG.company.name) + ' to verify these details and documents with the issuing authorities, GST / DGFT / ICEGATE / MCA systems and our bank, and to store them for compliance and records.</span></label>' +
      '<label class="chk"><input type="checkbox" data-bind-chk="consent.appoint"' + (S.consent.appoint ? ' checked' : '') + '><span>I will print the KYC pack, get every page signed and courier it with the signed originals to the ' + esc(office().label) + ' of ' + esc(CFG.company.name) + '</span></label>' +
      (CFG.company.termsUrl ? '<label class="chk"><input type="checkbox" data-bind-chk="consent.terms"' + (S.consent.terms ? ' checked' : '') + '><span>I accept the <a href="' + esc(CFG.company.termsUrl) + '" target="_blank" rel="noopener">terms of business</a>.</span></label>' : '') +
      '<div class="hp"><label>Leave this empty <input type="text" tabindex="-1" autocomplete="off" data-bind="hp"></label></div>' +
      (SERVER.turnstile ? '<div id="ts" style="margin-top:10px"></div>' : '') + '</div><div id="subinfo"></div>';
    return h;
  }
  /* every page is checked again before sending: files are lost when the page is closed, and an answer changed later can ask for more papers */
  function problems() { return pages().filter(function (p) { return p.id !== 'review'; }).map(function (p) { var e = p.id === 'photo' || /^(signer|yam)$/.test(p.id) ? p.check(true) : p.check(); return { id: p.id, name: p.name, msg: Object.keys(e).map(function (k) { return e[k]; }) }; }).filter(function (x) { return x.msg.length; }); }
  function cReview() { var e = {}; if (problems().length) e.left = 'Some answers or papers are still missing. See the list above.'; if (totalBytes() > CFG.limits.totalMB * 1048576) e.size = 'All files together are over ' + CFG.limits.totalMB + ' MB. Please upload smaller copies.'; if (!S.consent.true || !S.consent.verify || !S.consent.appoint || (CFG.company.termsUrl && !S.consent.terms)) e.consent = 'Please tick all the confirmations.'; return e; }

  /* ---------------- render / nav ---------------- */
  function route(now) { $('#route').innerHTML = STAGES.map(function (n, i) { return '<li class="' + (i < now ? 'done' : i === now ? 'now' : '') + '"' + (i === now ? ' aria-current="step"' : '') + '>' + n + '</li>'; }).join(''); }
  function render(keepScroll) {
    syncPeople();
    var a = pages(), n = here(a), st = a[n], end = n === a.length - 1, same = a.filter(function (x) { return x.stage === st.stage; }); S.at = st.id;
    RULES = {}; route(st.stage);
    app.innerHTML = '<div class="wrap"><p class="sub">' + STAGES[st.stage] + (same.length > 1 ? ', ' + (same.indexOf(st) + 1) + ' of ' + same.length : '') + '</p>' + st.render() + '<div id="errbox" role="alert"></div></div>';
    $('#navbar').hidden = false; $('#back').hidden = !n;
    $('#next').disabled = false; $('#next').textContent = end ? 'Send to YAM' : 'Continue';
    $('#navnote').textContent = 'Ref ' + S.ref;
    Object.keys(RULES).forEach(showHint); Object.keys(UI.errors).forEach(showHint);
    if (!keepScroll) window.scrollTo(0, 0);
    if (end && SERVER.turnstile && window.turnstile) try { window.turnstile.render('#ts', { sitekey: SERVER.turnstile, callback: function (t) { UI.ts = t; } }); } catch (e) { }
  }
  function again() { var y = window.scrollY; render(true); window.scrollTo(0, y); }
  function showErrors(e) {
    UI.errors = e; var ks = Object.keys(e); if (ks.some(function (k) { return /^file\./.test(k); })) { if (ks.some(function (k) { return /^entity\.udyam$/.test(k); })) UI.open.more = 1; render(true); }
    ks.forEach(showHint);
    var box = $('#errbox'); if (!box) return;
    if (ks.length) { box.innerHTML = '<div class="note red"><b>Please fix this to continue:</b><br>' + ks.slice(0, 6).map(function (k) { return esc(e[k]); }).join('<br>') + '</div>'; var first = document.querySelector('[data-bind="' + ks[0] + '"]') || document.querySelector('[data-hint="' + ks[0] + '"]') || document.querySelector('[data-slot="' + ks[0].replace(/^file\./, '') + '"]'); if (first && first.scrollIntoView) first.scrollIntoView({ behavior: 'smooth', block: 'center' }); else box.scrollIntoView({ behavior: 'smooth', block: 'center' }); } else box.innerHTML = '';
  }
  function go(d) {
    var a = pages(), n = here(a);
    if (d > 0) { var e = a[n].check(); if (Object.keys(e).length) { showErrors(e); return; } if (n === a.length - 1) { submit(); return; } }
    UI.errors = {}; syncPeople(); a = pages(); // the number of people may just have changed
    S.at = d > 0 && UI.ret ? 'review' : a[Math.max(0, Math.min(a.length - 1, n + d))].id; UI.ret = false; save(); render();
  }

  /* ---------------- events ---------------- */
  app.addEventListener('input', function (e) {
    var t = e.target, p = t.getAttribute('data-bind');
    if (p) { var v = t.value; if (t.hasAttribute('data-up')) { var s = t.selectionStart; v = v.toUpperCase(); t.value = v; try { t.setSelectionRange(s, s); } catch (x) { } } set(p, v); delete UI.errors[p]; if (p === 'entity.legalName') Object.keys(S.verify).forEach(function (k) { if (/^(pan|cin|gst\d+)$/.test(k)) delete S.verify[k]; }); /* the checks compare the name */ if (/^contact\.(email|mobile)$/.test(p)) { var ch = p.split('.')[1]; var vv = S.verify[ch]; if (UI['otp' + ch] || (vv && vv.to !== v)) { delete S.verify[ch]; UI['otp' + ch] = null; save(); otpShow(ch); } } var mp = /^people\.(\d+)\.(pan|name)$/.exec(p); var stale = false; if (mp && S.verify['pv' + mp[1]]) { delete S.verify['pv' + mp[1]]; stale = true; }
      if (/^(entity\.(pan|iec|regNo)|ids\.gstins\.\d+\.no|bank\.(acct|ifsc|holder))/.test(p)) { /* number changed: older online check no longer applies */ var mk = /gstins\.(\d+)/.exec(p); var vk = mk ? 'gst' + mk[1] : /entity\.pan/.test(p) ? 'pan' : /entity\.iec/.test(p) ? 'iec' : /entity\.regNo/.test(p) ? 'cin' : /bank/.test(p) ? 'bank' : ''; if (vk && S.verify[vk]) { delete S.verify[vk]; stale = true; } } if (stale) { save(); var ss = t.selectionStart; again(); var f = document.getElementById(t.id); if (f) { f.focus({ preventScroll: true }); try { f.setSelectionRange(ss, ss); } catch (x) { } } } else showHint(p); }
  });
  app.addEventListener('change', function (e) {
    var t = e.target, p = t.getAttribute('data-bind'), c = t.getAttribute('data-bind-chk'), u = t.getAttribute('data-up-slot');
    if (c) { set(c, t.checked); return; }
    if (u && t.files) { addFiles(u, t.files); t.value = ''; return; }
    if (t.hasAttribute('data-count')) { S.count = t.value; UI.errors = {}; syncPeople(); save(); render(true); $('#cnt').focus(); return; }
    if (t.hasAttribute('data-sign')) { S.sign = t.value; S.photoWho = ''; delete FILES.sl_auth; delete FILES.sl_authority; UI.errors = {}; syncPeople(); save(); again(); $('#sgn').focus(); return; } // the letters are made out to this person
    if (t.hasAttribute('data-giver')) { S.giver = t.value; delete FILES.sl_authority; syncPeople(); save(); again(); return; }
    if (p && t.tagName === 'SELECT') { set(p, t.value); delete UI.errors[p]; showHint(p); }
  });
  app.addEventListener('click', function (e) {
    var t = e.target.closest('[data-pick],[data-chip],[data-act],[data-verify],[data-view],[data-dl],[data-go]'); if (!t) return;
    if (t.dataset.pick) {
      var k = t.dataset.pick, was = get(k); set(k, t.dataset.val); delete UI.errors[k];
      if (was !== t.dataset.val) { if (k === 'office') { delete FILES.sl_auth; delete FILES.sl_authority; } if (k === 'constitution') { S.people = []; S.verify = {}; S.count = S.sign = S.photoWho = ''; S.giver = '0'; FILES = {}; S.entity = {}; S.ids.gstins = [{ no: '' }]; S.constitutionLabel = C().label; UI.errors = {}; } syncPeople(); save(); } // the letters are made out to this office and signer
      again(); var el = document.querySelector('[data-pick="' + k + '"][data-val="' + t.dataset.val + '"]'); if (el) el.focus({ preventScroll: true }); return;
    }
    if (t.dataset.view) return viewLetter(t.dataset.view);
    if (t.dataset.dl) return save_letter(t.dataset.id, t.dataset.dl, $('#say'));
    if (t.dataset.go) { UI.errors = {}; UI.ret = true; S.at = t.dataset.go; save(); render(); return; }
    if (t.dataset.chip) { var p = t.dataset.chip, v = t.dataset.val; if (t.dataset.multi === '1') { var a = (get(p) || []).slice(), i = a.indexOf(v); if (i >= 0) a.splice(i, 1); else a.push(v); set(p, a); t.classList.toggle('sel'); } else { set(p, v); if (t.dataset.rerender) again(); else { Array.prototype.forEach.call(t.parentNode.children, function (c) { c.classList.remove('sel'); }); t.classList.add('sel'); } } delete UI.errors[p]; return; }
    if (t.dataset.verify) { return runVerify(t.dataset.verify, t.dataset.vtype); }
    var act = t.dataset.act, i2 = +t.dataset.i;
    if (act === 'gst-add') { S.ids.gstins.push({ no: '' }); save(); again(); }
    else if (act === 'gst-del') { S.ids.gstins.splice(i2, 1); FILES = shift(FILES, /^(gst_)(\d+)$/, i2, -1); UI.errors = {}; S.verify = shift(S.verify, /^(gst)(\d+)$/, i2, -1); save(); again(); }
    else if (act === 'rm') { var a2 = FILES[t.dataset.s]; a2.splice(+t.dataset.k, 1); again(); }
    else if (act === 'mask') maskTool(t.dataset.s, +t.dataset.k);
    else if (act === 'otp-send') sendOtp(t.dataset.ch);
    else if (act === 'otp-check') checkOtp(t.dataset.ch);
    else if (act === 'otp-skip') skipOtp(t.dataset.ch);
    else if (act === 'digilocker') digilocker(i2);
  });
  app.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('chip')) { e.preventDefault(); e.target.click(); } });
  ['dragover', 'dragleave', 'drop'].forEach(function (ev) { app.addEventListener(ev, function (e) { var d = e.target.closest('[data-drop]'); if (!d) return; e.preventDefault(); if (ev === 'dragover') d.classList.add('over'); else d.classList.remove('over'); if (ev === 'drop' && e.dataTransfer) addFiles(d.dataset.drop, e.dataTransfer.files); }); });
  app.addEventListener('toggle', function (e) { var g = e.target.dataset && e.target.dataset.g; if (g != null) { UI.open = UI.open || {}; UI.open[g] = e.target.open ? 1 : 0; } }, true);
  $('#dlg').addEventListener('click', function (e) { var t = e.target.closest('button'); if (!t) return; if (t.dataset.dl) save_letter(t.dataset.id, t.dataset.dl, $('#ds')); else if (t.id === 'dc') { var d = $('#dlg'); if (d.close) d.close(); else d.removeAttribute('open'); } });
  $('#next').onclick = function () { go(1); };
  $('#back').onclick = function () { go(-1); };

  /* ---------------- verification ---------------- */
  function runVerify(key, type) {
    var body = { type: type, ref: S.ref }, E = S.entity, pp = /^pv\d+$/.test(key) ? S.people[+key.slice(2)] : null, nm = pp ? pp.name : E.legalName;
    if (type === 'pan') body.pan = pp ? pp.pan : E.pan, body.name = nm, body.dob = pp ? pp.dob : E.incDate;
    if (type === 'iec') body.iec = E.iec, body.name = E.legalName;
    if (type === 'cin') body.cin = E.regNo;
    if (type === 'gstin') body.gstin = S.ids.gstins[+key.replace('gst', '')].no;
    if (type === 'bank') body.account = S.bank.acct, body.ifsc = S.bank.ifsc, body.name = S.bank.holder;
    UI.busy = key; again();
    api('/verify', body).then(function (r) {
      UI.busy = '';
      var d = (r && r.data) || {}, st = r && r.status === 'verified' ? 'verified' : r && r.pending ? 'pending' : 'failed', detail = '';
      if (r && r.ok === false && r.error) detail = r.error === 'offline' ? 'Could not reach the verification service. Try again.' : (r.message || 'Not available right now.');
      if (r && r.status === 'verified') {
        detail = d.registeredName ? 'Registered name: ' + d.registeredName : '';
        if (d.registeredName && nm && V.nameMatch(d.registeredName, nm) < 0.6 && type !== 'bank') { st = 'failed'; detail = 'Government record shows "' + d.registeredName + '", which does not match the name you entered.'; }
        if (type === 'bank' && d.nameAtBank && S.bank.holder && V.nameMatch(d.nameAtBank, S.bank.holder) < 0.6) { st = 'failed'; detail = 'Bank shows "' + d.nameAtBank + '", which does not match.'; }
      } else if (r && r.status === 'failed') detail = r.message || 'The record was not found or did not match.';
      S.verify[key] = { status: st, detail: detail, proof: r && (r.proof || r.pending), at: Date.now() }; UI.errors = {}; save(); again();
    });
  }
  function sendOtp(ch) {
    var to = S.contact[ch], k = 'otp' + ch;
    if (ch === 'email' ? !V.isEmail(to) : !(V.isMobileIN(to) || V.isPhoneIntl(to))) { var o = {}; o['contact.' + ch] = ch === 'email' ? 'Enter a valid email first' : 'Enter a valid mobile number first'; showErrors(o); return; }
    delete S.verify[ch]; delete UI.errors['contact.' + ch]; showHint('contact.' + ch); UI.busy = k; otpShow(ch);
    api('/otp/send', { channel: codeBy(ch), to: to, ref: S.ref, ts: UI.ts }).then(function (r) {
      UI.busy = ''; if (S.contact[ch] !== to) { UI[k] = null; otpShow(ch); return; } // changed while sending
      var u = UI[k] = r && r.ok ? { token: r.token, id: r.id } : { fail: true, err: (r && r.message) || 'We could not send the code. Check your internet and try again.' };
      otpShow(ch, !u.fail); if (u.fail) return;
      setTimeout(function () { if (UI[k] === u) { u.late = true; otpShow(ch); } }, CFG.codeWait || 60000);
      if (!u.id) return;
      var n = 0, t = setInterval(function () { // WhatsApp tells us within seconds when a number cannot get the message
        if (UI[k] !== u || ++n > 15) { clearInterval(t); return; }
        api('/otp/state', { id: u.id }).then(function (s) { if (UI[k] !== u || !s || !/^(failed|delivered)$/.test(s.state)) return; clearInterval(t); if (s.state === 'failed') { u.fail = true; u.err = 'WhatsApp could not deliver the code to this number. Check that it is right and has WhatsApp.'; otpShow(ch); } });
      }, 3000);
    });
  }
  function checkOtp(ch) {
    var k = 'otp' + ch, u = UI[k], i = document.querySelector('[data-otpcode="' + ch + '"]'), to = S.contact[ch]; if (!u || !i) return;
    u.code = i.value.replace(/\D/g, ''); i.value = u.code; if (u.code.length !== 6) { u.err = 'Enter all 6 digits.'; otpShow(ch, true); return; }
    u.err = ''; UI.busy = k; otpShow(ch);
    api('/otp/verify', { channel: codeBy(ch), to: to, code: u.code, token: u.token }).then(function (r) {
      UI.busy = ''; if (UI[k] !== u) return;
      if (r && r.ok) { S.verify[ch] = { status: 'verified', to: to, proof: r.proof, at: Date.now() }; UI[k] = null; delete UI.errors['contact.' + ch]; save(); showHint('contact.' + ch); otpShow(ch); }
      else { u.err = (r && r.message) || 'That code did not match. Try again.'; otpShow(ch, true); }
    });
  }
  function skipOtp(ch) { UI['otp' + ch] = null; S.verify[ch] = { status: 'call', to: S.contact[ch], at: Date.now() }; delete UI.errors['contact.' + ch]; save(); showHint('contact.' + ch); otpShow(ch); }
  function digilocker(i) {
    api('/aadhaar/start', { ref: S.ref, idx: i }).then(function (r) {
      if (!r || !r.ok || !r.url) { alert((r && r.message) || 'DigiLocker is not available right now. Upload a masked copy instead.'); return; }
      var w = window.open(r.url, 'digilocker', 'width=480,height=720'); var n = 0;
      var t = setInterval(function () { n++; api('/aadhaar/status?ref=' + encodeURIComponent(S.ref) + '&idx=' + i).then(function (s) { if (s && s.status === 'verified') { clearInterval(t); S.verify['aad' + i] = { status: 'verified', detail: s.maskedName ? 'Aadhaar holder: ' + s.maskedName : '', proof: s.proof }; try { w.close(); } catch (e) { } save(); again(); } }); if (n > 100) clearInterval(t); }, 3000);
    });
  }

  /* ---------------- submit ---------------- */
  var LAST = { pack: null };
  var dmy = function (d) { return String(d || '').split('-').map(Number).reverse().join('/'); };
  function packData() {
    var E = S.entity, B = S.bank, T = S.trade, K = S.contact, yes = function (a) { return a.filter(function (x) { return x[1]; }); };
    return {
      name: bizName(), ref: S.ref, office: office(), signers: signers().map(asSigner), originals: paperSlots().map(function (p) { return p.label; }),
      form: [
        ['Business', yes([['Name', bizName()], ['Type', C().label], [S.constitution === 'proprietorship' ? 'Proprietor' : '', single() && E.legalName], [(C().reg || '').split(' (')[0], E.regNo], ['PAN', E.pan], ['IEC', E.iec || 'Not given yet. YAM needs it before the first shipment'], ['GSTIN', S.gstins.join(', ')], ['MSME (Udyam)', E.udyam], ['Nature of business', E.nature], ['Yearly turnover', E.turnover], ['Address', addrLine()], ['Premises', { owned: 'Owned', rented: 'Rented or leased' }[S.addr.premises]], ['Other branches or godowns', (S.addr.branches || '').replace(/\n+/g, '; ')], ['YAM office', office().label], ['Work', { import: 'Imports', export: 'Exports', both: 'Imports and exports' }[S.role]]])],
        ['Signs the papers', signers().map(function (p) { return [p.name, roleOf(p) + ', PAN ' + p.pan + ', born ' + dmy(p.dob)]; })],
        [C().people || 'People', S.people.filter(function (p) { return !isOut(p); }).map(function (p) { return [p.name, p.role + ', PAN ' + p.pan + ', born ' + dmy(p.dob) + (C().din && p.din ? ', ' + C().din + ' ' + p.din : '')]; })],
        ['Trade', yes([['Products or HS codes', (T.hs || '').replace(/\n+/g, '; ')], ['Countries', (T.countries || '').replace(/\n+/g, '; ')], ['Ports', (T.ports || []).join(', ')], ['Shipments a month', T.volume]])],
        ['Contact', yes([['Name', K.name + ', ' + K.designation], ['Email', K.email], ['Mobile', K.mobile + ((S.verify.mobile || {}).status === 'call' ? ' (not verified by code, YAM will call)' : '')], ['Accounts email', K.accountsEmail]])],
        ['Bank', yes([['Account holder', B.holder], ['Bank and branch', [B.name, B.branch].filter(Boolean).join(', ')], ['Account number', B.acct], ['IFSC', B.ifsc]])]
      ],
      items: allSlots().filter(function (s) { return fileCount(s.id); }).map(function (s) { return { label: s.label, by: s.person == null ? null : asSigner(S.people[s.person]), files: FILES[s.id].map(function (f) { return f.view ? { name: f.name, type: 'image/jpeg', bytes: f.view } : f; }) }; })
    };
  }
  async function submit() {
    var btn = $('#next'), info = $('#subinfo'); btn.disabled = true; btn.textContent = 'Preparing...';
    try {
      S.constitutionLabel = C().label; S.addrLine = addrLine(); S.gstins = (S.ids.gstins || []).map(function (g) { return g.no; }).filter(Boolean);
      var files = []; allSlots().forEach(function (s) { (FILES[s.id] || []).forEach(function (f) { files.push({ slotId: s.id, slotLabel: s.label, name: f.name, type: f.type, bytes: f.bytes }); }); });
      if (S.signer !== 'out' || !S.photoWho) S.photoWho = photoWho()[0]; S.officeLabel = office().label; S.bizName = bizName(); S.signers = signers().map(function (p) { return p.name + ', ' + roleOf(p); });
      info.innerHTML = '<div class="note blue">Building your KYC pack...</div>';
      var pack = await YP.build(packData(), window.PDFLib);
      LAST.pack = pack;
      var fd = new FormData();
      var data = JSON.parse(JSON.stringify(S)); data.submittedAt = new Date().toISOString(); data.files = files.map(function (f, i) { return { i: i, slotId: f.slotId, slot: f.slotLabel, name: f.name, type: f.type, size: f.bytes.length }; });
      data.slotsMissingOptional = allSlots().filter(function (s) { return s.req !== true && !fileCount(s.id); }).map(function (s) { return s.label; });
      fd.append('data', JSON.stringify(data));
      fd.append('pack', new Blob([pack.bytes], { type: 'application/pdf' }), S.ref + '-KYC-pack.pdf');
      files.forEach(function (f, i) { fd.append('file' + i, new Blob([f.bytes], { type: f.type || 'application/octet-stream' }), f.name); });
      if (UI.ts) fd.append('ts', UI.ts);
      info.innerHTML = '<div class="note blue">Uploading <span id="pc">0</span>%<div class="bar"><i id="pb"></i></div></div>';
      var res = await new Promise(function (resolve) {
        var x = new XMLHttpRequest(); x.open('POST', CFG.api + '/submit'); x.setRequestHeader('x-yam-portal', '1');
        x.upload.onprogress = function (e) { if (e.lengthComputable) { var p = Math.round(100 * e.loaded / e.total); $('#pc').textContent = p; $('#pb').style.width = p + '%'; } };
        x.onload = function () { if (x.status === 401) { location.href = '/portal/?next=kyc'; return; } try { resolve(JSON.parse(x.responseText)); } catch (e) { resolve({ ok: false, error: 'bad_response' }); } };
        x.onerror = function () { resolve({ ok: false, error: 'offline' }); };
        x.send(fd);
      });
      if (res && res.ok) { S.submitted = true; try { localStorage.removeItem(KEY); } catch (e) { } renderDone(res); }
      else { btn.disabled = false; btn.textContent = 'Send to YAM'; info.innerHTML = '<div class="note red"><b>We could not send your submission.</b> ' + esc((res && res.message) || 'Please check your internet and try again.') + '<br><br><button class="btn sm" id="dlfallback">Download the KYC pack PDF</button> and email it with your documents to <a href="mailto:' + esc(CFG.company.email) + '">' + esc(CFG.company.email) + '</a> if this keeps happening.</div>'; $('#dlfallback').onclick = function () { download(pack.bytes, S.ref + '-KYC-pack.pdf'); }; }
    } catch (err) {
      btn.disabled = false; btn.textContent = 'Send to YAM'; info.innerHTML = '<div class="note red">Something went wrong while preparing the pack: ' + esc(err && err.message) + '. One of your files may be damaged or password-protected. Re-upload it as a fresh PDF or photo.</div>';
    }
  }
  function download(bytes, name, type) { var u = URL.createObjectURL(new Blob([bytes], { type: type || 'application/pdf' })), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 5000); }
  function renderDone(res) {
    $('#navbar').hidden = true; window.scrollTo(0, 0);
    var co = CFG.company, p = LAST.pack, o = office(), sg = signers().map(asSigner), names = namesOf(signers()), n = p.notEmbedded.length;
    route(STAGES.length);
    app.innerHTML = '<div class="wrap"><h1 tabindex="-1">Your KYC is with us</h1><p class="lead">Reference <b>' + esc(S.ref) + '</b>. We have your soft copies. Now please send us the same papers on paper, signed by hand.</p>' +
      '<ol class="steps q"><li><div><b>Download and print your KYC pack</b><p class="help">One PDF of ' + p.pageCount + ' pages: a covering note, the list of documents, your filled form and all your papers.</p><div class="btns"><button type="button" class="btn fill" id="dlpack">Download the PDF</button></div></div></li>' +
      '<li><div><b>' + esc(names) + (sg.length > 1 ? ' sign, stamp and date' : ' signs, stamps and dates') + ' the covering note, the form and every company paper</b><p class="help">Print the covering note on your letterhead. Each copy has this box at the bottom:</p><div class="att"><b>True copy. Being provided to YAM Logistics Pvt. Ltd. for KYC.</b><div>' + (sg.length > 1 ? '<span>Signature 1</span><span>Signature 2</span>' : '<span>Signature</span>') + '<span>Company stamp</span><span>Date</span></div><small>Name: ' + esc(sg.map(function (x) { return x.name + ', ' + x.role; }).join('; ')) + '</small></div></div></li>' +
      '<li><div><b>' + (p.personal.length > 1 ? 'Each person signs their own PAN, Aadhaar and photo' : esc(p.personal.length ? p.personal[0].name : names) + ' also signs their own PAN, Aadhaar and photo') + '</b><p class="help">The name is printed on each page.</p><ul>' + p.personal.map(function (x) { return '<li>' + esc(x.name) + ': ' + (x.pages.length > 1 ? 'pages ' : 'page ') + andJoin(x.pages.map(String)) + '</li>'; }).join('') + '</ul></div></li>' +
      '<li><div><b>Add the signed originals</b><ul>' + paperSlots().map(function (x) { return '<li>' + esc(x.label) + '</li>'; }).join('') + '</ul></div></li>' +
      '<li><div><b>Courier everything to our ' + esc(o.label) + '</b><p>' + esc(co.name) + ' (KYC Desk)<br>' + o.lines.map(esc).join('<br>') + '</p><p class="help">Quote reference ' + esc(S.ref) + '.</p></div></li></ol>' +
      (n ? '<div class="note"><b>' + n + ' file' + (n === 1 ? '' : 's') + ' could not be placed in the PDF</b> (' + p.notEmbedded.map(function (f) { return esc(f.name); }).join(', ') + '). We already have ' + (n === 1 ? 'it' : 'them') + '. Please print ' + (n === 1 ? 'it' : 'them') + ' separately and sign ' + (n === 1 ? 'it' : 'them') + ' too.</div>' : '') +
      '<button type="button" class="btn" id="again">Start another form</button></div>';
    $('#dlpack').onclick = function () { download(p.bytes, S.ref + '-KYC-pack.pdf'); };
    $('#again').onclick = function () { FILES = {}; S = blank(); UI = { errors: {}, busy: '', open: {} }; render(); };
  }

  /* ---------------- boot ---------------- */
  (function boot() {
    fetch('/api/portal/me', { credentials: 'same-origin' }).then(function (r) { if (r.status === 401) { location.href = '/portal/?next=kyc'; return null; } return r.json(); }).then(function (m) {
      if (!m || !m.ok) return; if (m.client.mustChange) { location.href = '/portal/'; return; }
      KEY = 'yam-kyc-draft-v1-' + m.client.username; window.YAM_CLIENT = m.client; start();
    }).catch(function () { location.href = '/portal/'; });
  })();
  window.addEventListener('beforeunload', function (e) { if (!S.submitted && allSlots().some(function (s) { return fileCount(s.id); })) { e.preventDefault(); e.returnValue = ''; } }); // uploaded files are not kept
  function start() {
    load();
    render();
    api('/config').then(function (r) { if (r && r.ok) { SERVER.loaded = true; SERVER.otp = r.otp || {}; SERVER.verify = r.verify || {}; SERVER.aadhaar = !!r.aadhaar; SERVER.turnstile = r.turnstileSiteKey || ''; if (SERVER.turnstile) { var s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js'; s.async = true; document.head.appendChild(s); } render(true); } });
  }
})();