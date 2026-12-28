/* YAM Logistics client onboarding - form logic. No framework; state in S, files in FILES (memory only). */
(function () {
  'use strict';
  var CFG = window.YAM_CFG, V = window.YV, YS = window.YS, YP = window.YP, YF = window.YF;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var app = $('#app');

  /* ---------------- state ---------------- */
  function newRef() { var d = new Date(), a = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', r = ''; for (var i = 0; i < 5; i++) r += a[Math.floor(Math.random() * a.length)]; return 'YAM-KYC-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '-' + r; }
  var blank = function () { return { ref: newRef(), flow: 2, step: 0, constitution: '', office: '', role: '', signer: '', photoWho: '', goods: [], schemes: [], trade: { ports: [], modes: [] }, entity: {}, ids: { gstRegistered: '', gstins: [{ no: '' }] }, addr: {}, contact: {}, people: [], bank: {}, verify: {}, consent: {}, hp: '' }; };
  var S = blank(), FILES = {}, SERVER = { loaded: false, otp: {}, verify: {}, aadhaar: false, turnstile: '' }, UI = { errors: {}, busy: '' };
  var KEY = 'yam-kyc-draft-v1';
  /* Drafts: the ten-step form before 27/12/2026 saved its step number in `step`. This form saves its own in `at`, and keeps the nearest
   * old number in `step`, so a half-filled form opens in either version with every answer kept. */
  var OLD_STEP = [0, 0, 0, 2, 1, 3, 4, 5, 6, 8, 8, 8, 9, 10];
  function save() { try { var c = JSON.parse(JSON.stringify(S)); c.at = S.step; c.step = OLD_STEP[S.step] || 0; localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { } }
  function load() {
    try {
      var r = localStorage.getItem(KEY); if (!r) return; var o = JSON.parse(r); if (!o || !o.ref) return;
      if (o.flow === 2) o.step = +o.at || 0;
      else {
        if (o.submitted || o.step >= 10) return;
        o.flow = 2; delete o.comp; o.step = o.constitution ? 1 : 0; // the office and the person who signs are new questions
        var sg = (o.people || []).filter(function (p) { return p && p.signatory; });
        o.signer = sg.length ? (sg.some(function (p) { return !YS.isPrincipal(p); }) ? 'out' : 'in') : '';
        sg.forEach(function (p) { if (YS.isPrincipal(p)) p.lead = true; });
      }
      delete o.at; S = Object.assign(blank(), o); syncPeople();
    } catch (e) { }
  }
  function get(p) { return p.split('.').reduce(function (o, k) { return o == null ? o : o[k]; }, S); }
  function set(p, v) { var ks = p.split('.'), o = S; for (var i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = {}; o = o[ks[i]]; } o[ks[ks.length - 1]] = v; save(); }

  /* ---------------- api ---------------- */
  function api(path, body, method) {
    var o = { method: method || (body ? 'POST' : 'GET'), headers: { 'content-type': 'application/json', 'x-yam-portal': '1' }, credentials: 'same-origin' };
    if (body) o.body = JSON.stringify(body);
    return fetch(CFG.api + path, o).then(function (r) { if (r.status === 401) { location.href = '/portal/?next=kyc'; } return r.json().catch(function () { return { ok: false, error: 'bad_response' }; }); }).catch(function () { return { ok: false, error: 'offline' }; });
  }

  /* ---------------- icons ---------------- */
  var IC = {
    building: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2M10 21v-3h4v3"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
    'user-tie': '<circle cx="12" cy="7" r="4"/><path d="M5 21c0-4 3-6 7-6s7 2 7 6M12 12l-1.5 3L12 20l1.5-5z"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><circle cx="17" cy="9" r="2.5"/><path d="M2 20c.7-3.6 3.4-5.5 7-5.5s6.300 1.900 7 5.500M16 14.500c3 0 5 1.500 6 4.500"/>',
    handshake: '<path d="M3 12l4-4 4 2 3-2 4 3 3-1M3 12l6 6 2-1 2 2 2-1 2 1 3-3"/>',
    landmark: '<path d="M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 21h18"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    'ship-in': '<path d="M3 17l2 3h14l2-3zM6 17V9h12v8M12 3v6M9 6l3 3 3-3"/>',
    'ship-out': '<path d="M3 17l2 3h14l2-3zM6 17V11h12v6M12 9V3M9 6l3-3 3 3"/>',
    both: '<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>'
  };
  var icon = function (n) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (IC[n] || IC.building) + '</svg>'; };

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
  function yesno(path, label) {
    var v = get(path) || '';
    return '<div style="margin:8px 0"><div style="font-size:14px;margin-bottom:5px">' + esc(label) + '</div><div class="chips">' + ['yes', 'no'].map(function (x) { return '<span class="chip' + (v === x ? ' sel' : '') + '" role="button" tabindex="0" data-chip="' + path + '" data-val="' + x + '" data-multi="0" data-rerender="1">' + (x === 'yes' ? 'Yes' : 'No') + '</span>'; }).join('') + '</div></div>';
  }
  var pill = function (st) { return st === 'verified' ? '<span class="pill ok">Verified</span>' : st === 'format' ? '<span class="pill info">Format OK, not verified online</span>' : st === 'failed' ? '<span class="pill err">Could not verify</span>' : ''; };

  /* ---------------- derived ---------------- */
  var C = function () { return YS.C[S.constitution] || {}; };
  var isExp = function () { return S.role !== 'import'; }, isImp = function () { return S.role !== 'export'; };
  function addrLine() { var a = S.addr || {}; return [a.l1, a.l2, a.city, a.state, a.pin].filter(Boolean).join(', '); }
  var bizName = function () { var E = S.entity; return S.constitution === 'proprietorship' && (E.tradeName || '').trim() ? E.tradeName.trim() : (E.legalName || '').trim(); };
  var single = function () { return S.constitution === 'proprietorship' || S.constitution === 'individual'; };
  var isFirm = function () { return S.constitution === 'partnership' || S.constitution === 'llp'; };
  var office = function () { return YF.OFFICES[S.office] || YF.OFFICES.delhi; };
  /* ---- who signs ----
   * lead = the owner / partner / director who signs the papers, or who signs the authority letter (firms) or certifies the board resolution (companies) when somebody else is authorised.
   * out  = that somebody else. signatory = signs the KYC papers and the letter for Customs. */
  var leadsNeeded = function () { return isFirm() ? Math.max(1, Math.min(2, CFG.partnersWhoSign || 1)) : 1; };
  var isOut = function (p) { return !YS.isPrincipal(p); };
  function syncPeople() {
    if (!S.constitution) return;
    if (!YS.canAuthorise(S.constitution)) S.signer = 'in';
    var n = leadsNeeded(), out = null, i;
    for (i = S.people.length - 1; i >= 0; i--) if (isOut(S.people[i])) {
      if (S.signer === 'in' || (out && !S.people[i].signatory)) dropPerson(i); // S.signer '' (not asked yet): keep
      else if (S.signer === 'out') { if (out) dropPerson(S.people.indexOf(out)); out = S.people[i]; }
    }
    while (S.people.filter(YS.isPrincipal).length < n) S.people.push(newPerson());
    var left = n; S.people.forEach(function (p) { if (isOut(p)) p.lead = false; else if (p.lead && left > 0) left--; else p.lead = false; });
    S.people.forEach(function (p) { if (left > 0 && !isOut(p) && !p.lead) { p.lead = true; left--; } });
    if (S.signer === 'out') { if (!out) S.people.push(out = {}); out.role = YS.OUTSIDER; }
    S.people.forEach(function (p) { p.signatory = S.signer === 'out' ? isOut(p) : S.signer === 'in' ? !!p.lead : !!p.signatory; });
    if (single()) { var me = S.people[0]; if (me.name !== S.entity.legalName || V.up(me.pan) !== V.up(S.entity.pan)) delete S.verify.pv0; me.name = S.entity.legalName || ''; me.pan = S.entity.pan || ''; me.mobile = me.mobile || S.contact.mobile || ''; me.email = me.email || S.contact.email || ''; }
  }
  /* people, GSTINs, their documents and their online checks are all numbered, so removing one moves the later ones up */
  function shift(o, re, i) { var n = {}; Object.keys(o).forEach(function (k) { var m = re.exec(k); if (!m || +m[2] < i) n[k] = o[k]; else if (+m[2] > i && m[1] !== 'aad') n[m[1] + (+m[2] - 1)] = o[k]; }); return n; } // an Aadhaar check is signed for its number, so it is asked again
  function dropPerson(i) { S.people.splice(i, 1); FILES = shift(FILES, /^((?:padr|pph|ppan|paad)_)(\d+)$/, i); S.verify = shift(S.verify, /^(pv|aad)(\d+)$/, i); }
  var leads = function () { return S.people.filter(function (p) { return p.lead; }); }, outsider = function () { return S.people.filter(isOut)[0]; };
  var roleOf = function (p) { return isOut(p) ? (p.designation || '').trim() : p.role; };
  var signers = function () { return S.signer === 'out' ? [outsider() || {}] : leads(); };
  var asSigner = function (p) { return { name: (p.name || '').trim(), role: roleOf(p) || '', din: C().din ? p.din : '', pan: p.pan }; };
  var andJoin = function (a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; };
  var namesOf = function (a) { return andJoin(a.map(function (p) { return (p.name || '').trim() || (roleOf(p) || 'the signatory'); })); };
  /* a company authorises somebody else by a board resolution (Companies Act, s. 21); other bodies by an authority letter */
  var isCo = function () { return /^(pvt|pub|opc|foreign)$/.test(S.constitution); };
  function letterData() {
    return { indian: S.constitution !== 'foreign', soleDirector: S.constitution === 'opc' && S.people.filter(function (p) { return p.role === 'Director'; }).length < 2, name: bizName(), office: S.office, role: S.role, address: addrLine(), pan: S.entity.pan, regNo: C().regRe ? S.entity.regNo : '', regLabel: C().reg, dinLabel: C().din, signers: signers().map(asSigner), givers: leads().map(asSigner) };
  }
  function paperSlots() {
    var o = outsider(), a = [{ id: 'sl_auth', fmt: 'auth', group: 'Papers to sign', label: 'Authorisation letter for YAM Logistics', hint: 'It tells Customs that YAM clears your cargo.', by: signers(), req: true }];
    if (S.signer === 'out' && isCo()) a.push({ id: 'sl_authority', fmt: 'resolution', group: 'Papers to sign', label: 'Board resolution for ' + ((o && o.name || '').trim() || 'the person who signs'), hint: 'The Board passes it at a meeting' + (letterData().soleDirector ? ', or the sole director enters it in the minutes book' : '') + '. The company then gives a certified true copy on its letterhead.', by: leads(), byWord: 'Certified by', byNote: 'or your company secretary', req: true });
    else if (S.signer === 'out') a.push({ id: 'sl_authority', fmt: 'authority', group: 'Papers to sign', label: 'Authority letter for ' + ((o && o.name || '').trim() || 'the person who signs'), hint: 'It lets this person sign the KYC and customs papers for ' + (bizName() || 'the business') + '.', by: leads(), req: true });
    return a;
  }
  function photoSlots() { return [{ id: 'office_photo', group: 'Office photo', label: 'Office photo with GPS location' + (S.ids.gstRegistered === 'yes' ? ' and GST board' : ''), req: true }]; }
  /* PAN and Aadhaar of every owner, partner, director and authorised person; each one signs their own copies (rule of 27/12/2026) */
  function personSlots() {
    var out = [];
    S.people.forEach(function (p, i) {
      var nm = (p.name || '').trim() || 'Person ' + (i + 1), g = 'People: ' + nm;
      out.push({ id: 'ppan_' + i, group: g, label: 'PAN card - ' + nm, hint: 'Clear copy.', req: true, person: i });
      out.push({ id: 'paad_' + i, group: g, label: 'Aadhaar card - ' + nm, hint: 'Masked copy: hide the first 8 digits with the Mask button. A foreign national without Aadhaar gives a passport copy.', req: true, person: i });
      out.push({ id: 'padr_' + i, group: g, label: 'Address proof - ' + nm, hint: 'Only if the Aadhaar does not show the current address.', req: 'if', person: i });
      out.push({ id: 'pph_' + i, group: g, label: 'Passport-size photograph - ' + nm, hint: 'Recent, clear, face visible.', req: true, person: i });
    });
    return out;
  }
  function docSlots() { return YS.docSlots(S).concat(personSlots()); }
  function allSlots() { return paperSlots().concat(photoSlots(), docSlots()); }
  function fileCount(id) { return (FILES[id] || []).length; }
  function missingDocs(list) { return (list || allSlots()).filter(function (s) { return s.req === true && !fileCount(s.id); }); }
  function totalBytes() { var n = 0; Object.keys(FILES).forEach(function (k) { FILES[k].forEach(function (f) { n += f.size; }); }); return n; }

  /* ---------------- steps ---------------- */
  var STAGES = ['Start', 'Business', 'People', 'Papers', 'Send'];
  var STEPS = [
    { id: 'type', stage: 0, render: rType, check: cType },
    { id: 'office', stage: 0, render: rOffice, check: cOffice },
    { id: 'signer', stage: 0, render: rSigner, check: cSigner },
    { id: 'entity', stage: 1, render: rEntity, check: cEntity },
    { id: 'trade', stage: 1, render: rTrade, check: cTrade },
    { id: 'addr', stage: 1, render: rAddr, check: cAddr },
    { id: 'contact', stage: 1, render: rContact, check: cContact },
    { id: 'people', stage: 2, render: rPeople, check: cPeople },
    { id: 'bank', stage: 2, render: rBank, check: cBank },
    { id: 'papers', stage: 3, render: rPapers, check: function () { return {}; } },
    { id: 'photo', stage: 3, render: rPhoto, check: function () { return {}; } },
    { id: 'docs', stage: 3, render: rDocs, check: cDocs },
    { id: 'review', stage: 4, render: rReview, check: cReview }
  ];
  var stepNo = function (id) { for (var i = 0; i < STEPS.length; i++) if (STEPS[i].id === id) return i; };
  function pick(k, arr, cls) { return '<div class="pick ' + (cls || '') + '">' + arr.map(function (x) { return '<button type="button" data-pick="' + k + '" data-val="' + x[0] + '" aria-pressed="' + (get(k) === x[0]) + '"><span><b>' + esc(x[1]) + '</b>' + (x[2] ? '<small>' + esc(x[2]) + '</small>' : '') + '</span></button>'; }).join('') + '</div>'; }

  /* ---- type ---- */
  var FIRST = ['pvt', 'partnership', 'llp', 'proprietorship'];
  function rType() {
    var opt = function (c) { return '<option value="' + c.id + '"' + (S.constitution === c.id ? ' selected' : '') + '>' + esc(c.label) + '</option>'; };
    var reg = { pvt: 'Certificate of Incorporation, MoA and AoA', pub: 'Certificate of Incorporation, MoA and AoA', opc: 'Certificate of Incorporation, MoA and AoA', llp: 'LLP certificate and LLP agreement', partnership: 'Partnership deed', proprietorship: 'Proof of the business name', individual: '' }[S.constitution];
    return '<h1>What type of company are you?</h1><p class="lead">We use this to ask only for the papers that fit you. The whole form takes about 15 minutes. Your answers are kept on this device if you stop midway, but uploaded files are not.</p>' +
      '<div class="q"><label class="f" for="type">Type of company</label><select class="big" id="type" data-type><option value="">Choose from the list</option>' + FIRST.map(function (id) { return opt(YS.C[id]); }).join('') + '<optgroup label="Other types">' + YS.CONSTITUTIONS.filter(function (c) { return FIRST.indexOf(c.id) < 0; }).map(opt).join('') + '</optgroup></select></div>' +
      '<div class="need"><h3>Keep these handy</h3><ul><li>PAN, IEC and GST certificate</li>' + (reg === '' ? '' : '<li>' + esc(S.constitution ? reg || 'Registration papers of the ' + C().label : 'Company papers, such as the incorporation certificate or partnership deed') + '</li>') + '<li>A utility bill for your office, and the rent agreement if it is rented</li><li>A cancelled cheque</li><li>Your company stamp and letterhead</li></ul></div>';
  }
  function cType() { return S.constitution ? {} : { constitution: 'Choose your type of company.' }; }

  /* ---- office ---- */
  function rOffice() {
    return '<h1>Which YAM office will handle your work?</h1><p class="lead">Your authorisation letter is made out for this office, and you send the signed originals there.</p>' +
      '<div class="q">' + pick('office', ['delhi', 'mumbai'].map(function (k) { var o = YF.OFFICES[k]; return [k, o.label, o.lines.join(', ') + '. Handles ' + o.covers + '.']; }), 'two') + '</div>' +
      '<div class="q"><h2>What should we clear for you?</h2>' + pick('role', [['import', 'Imports'], ['export', 'Exports'], ['both', 'Both']], 'three') + '</div>';
  }
  function cOffice() { var e = {}; if (!S.office) e.office = 'Choose the YAM office.'; if (!S.role) e.role = 'Choose imports, exports or both.'; return e; }

  /* ---- who signs ---- */
  var IN_ROLE = { pvt: 'Director', pub: 'Director', opc: 'Director', llp: 'Designated Partner', partnership: 'Partner', huf: 'Karta', trust: 'Trustee', aop: 'Office Bearer', govt: 'Nodal Officer', foreign: 'Director' };
  function inTitle() { var n = leadsNeeded(); return { pvt: 'One of the directors', pub: 'One of the directors', opc: 'The director', llp: n > 1 ? 'Two of the partners' : 'One of the partners', partnership: n > 1 ? 'Two of the partners' : 'One of the partners', huf: 'The Karta', trust: 'A trustee or office bearer', aop: 'An office bearer', foreign: 'A director' }[S.constitution]; }
  var DIN_RULE = function (v) { return V.isDIN(v) ? ok() : bad('8 digits'); }, PAN_RULE = function (v) { return V.isPAN(v) ? ok() : bad('PAN is 10 characters'); };
  function rSigner() {
    var c = S.constitution, h = '<h1>Who will sign the papers?</h1><p class="lead">This person signs the KYC papers and the letter that authorises YAM to clear your cargo.</p>', inR = (IN_ROLE[c] || 'owner').toLowerCase();
    if (single()) return h + '<div class="need q"><h3>' + (c === 'proprietorship' ? 'Only the proprietor can sign' : 'You sign for yourself') + '</h3><p>' + (c === 'proprietorship' ? 'A proprietor cannot authorise someone else here. No authority letter is needed.' : 'No authority letter is needed.') + '</p></div><div class="q">' + fld('entity.legalName', c === 'proprietorship' ? 'Name of the proprietor' : 'Your full name', { req: true, help: 'As on the PAN card', auto: 'name' }) + '</div>';
    if (!YS.canAuthorise(c)) h += '<div class="need q"><h3>The nodal officer signs</h3><p>This is the officer named in your office order.</p></div>';
    else h += '<div class="q">' + pick('signer', [['in', inTitle(), isCo() ? 'No board resolution needed.' : 'No authority letter needed.'], isCo() ? ['out', 'Someone who is not a director', 'An officer or employee of the company. You will also give a board resolution, and this person\'s PAN and Aadhaar.'] : ['out', 'Someone else', 'You will also give an authority letter signed by ' + (leadsNeeded() > 1 ? 'two partners' : c === 'huf' ? 'the Karta' : (/^[aeiou]/.test(inR) ? 'an ' : 'a ') + (isFirm() ? 'partner' : inR)) + ', and this person\'s PAN and Aadhaar.']]) + '</div>';
    if (!S.signer) return h;
    syncPeople();
    var one = function (p, title) { var i = S.people.indexOf(p), P = 'people.' + i + '.'; return '<div class="q">' + (title ? '<h2>' + esc(title) + '</h2>' : '') + '<div class="grid g2">' + fld(P + 'name', 'Name', { req: true, help: 'As on the PAN card' }) + (isOut(p) ? fld(P + 'designation', 'Position in the business', { req: true, help: 'For example Logistics Manager' }) + fld(P + 'pan', 'PAN', { up: true, max: 10, req: true, rule: PAN_RULE }) : (YS.personRoles(S).length > 1 ? fld(P + 'role', 'Position', { select: YS.personRoles(S), req: true, help: C().din ? '\u00a0' : '' }) : '') + (C().din ? fld(P + 'din', C().din, { max: 8, inputmode: 'numeric', rule: DIN_RULE }) : '')) + '</div></div>'; };
    var L = leads();
    if (S.signer === 'out') h += one(outsider(), 'The person who will sign') + L.map(function (p, i) { return one(p, (L.length > 1 ? 'Partner ' + (i + 1) : 'The ' + (isFirm() ? 'partner' : inR)) + (isCo() ? ' who certifies the board resolution' : ' who signs the authority letter')); }).join('');
    else h += L.map(function (p, i) { return one(p, L.length > 1 ? 'Partner ' + (i + 1) : ''); }).join('');
    h += '<div class="need"><h3>Papers to be signed</h3><ul><li>Authorisation letter for YAM Logistics</li>' + (S.signer === 'out' ? (isCo() ? '<li>Board resolution for the person who signs</li>' : '<li>Authority letter for the person who signs</li>') : '') + '</ul><p class="help" style="margin-top:8px">We give you ' + (S.signer === 'out' ? 'a ready format for each one' : 'the ready format') + ', filled in with your details.</p></div>';
    return h;
  }
  function cSigner() {
    var e = {}; syncPeople();
    if (single()) { if (!(S.entity.legalName || '').trim()) e['entity.legalName'] = 'Enter the name'; return e; }
    if (!S.signer) return { signer: 'Choose who will sign.' };
    S.people.forEach(function (p, i) { if (!p.lead && !isOut(p)) return; var P = 'people.' + i + '.'; if (!(p.name || '').trim()) e[P + 'name'] = 'Enter the name'; if (!isOut(p) && !p.role) e[P + 'role'] = 'Choose the position'; if (p.din && C().din && !V.isDIN(p.din)) e[P + 'din'] = C().din + ' is 8 digits'; if (isOut(p)) { if (!(p.designation || '').trim()) e[P + 'designation'] = 'Enter the position'; if (!V.isPAN(p.pan)) e[P + 'pan'] = 'Enter a valid PAN'; } });
    return e;
  }

  /* ---- step 1 ---- */
  function rTrade() {
    return '<h1>Tell us about your trade</h1><p class="lead">A few details about what you ship, so we can serve you well.</p>' +
      '<div class="form"><div class="grid g2">' + fld('trade.hs', 'Main HS codes / products', { help: 'e.g. 8481 valves, 3907 polymers', area: true, req: true }) + fld('trade.countries', 'Main countries you trade with', { area: true, req: true }) + '</div>' +
      (isExp() ? '<h2>How do you export, GST-wise?</h2><p class="hint">This decides whether we need your LUT copy.</p>' + chips('trade.exportGst', [{ id: 'lut', label: 'Under LUT (without paying IGST)' }, { id: 'refund', label: 'Pay IGST and claim GST refund only' }, { id: 'both', label: 'Both (LUT and IGST refund)' }], false) + (UI.errors['trade.exportGst'] ? '<div class="hint err">' + esc(UI.errors['trade.exportGst']) + '</div>' : '') : '') +
      '<h2>Ports you usually use</h2>' + chips('trade.ports', S.office === 'mumbai' ? CFG.ports.slice().sort(function (a, b) { return /Mumbai|JNPT|Mundra|Pipavav/.test(b) - /Mumbai|JNPT|Mundra|Pipavav/.test(a); }) : CFG.ports, true) + '<h2>Mode of transport</h2>' + chips('trade.modes', YS.MODES, true) +
      '<div class="grid g3" style="margin-top:14px">' + fld('trade.volume', 'Expected shipments per month', { inputmode: 'numeric' }) + fld('trade.value', 'Expected annual trade value', { select: YS.TURNOVER }) + fld('trade.incoterm', 'Usual Incoterm', { select: YS.INCOTERMS }) + '</div>' +
      '<div style="margin-top:12px">' + fld('trade.heard', 'How did you hear about us?', { select: YS.HEARD }) + '</div></div>';
  }
  function cTrade() { var e = {}; if (!(S.trade.hs || '').trim()) e['trade.hs'] = 'Required'; if (!(S.trade.countries || '').trim()) e['trade.countries'] = 'Required'; if (isExp() && !S.trade.exportGst) e['trade.exportGst'] = 'Please choose how you export.'; return e; }

  /* ---- step 2 ---- */
  function verifyRow(key, label, canLive) {
    var v = (S.verify || {})[key] || {};
    var live = SERVER.verify[canLive];
    return '<div class="row" style="margin-top:6px;align-items:center;gap:10px"><span>' + (v.status || live ? '<b>' + esc(label) + '</b> ' : '') + pill(v.status) + (v.detail ? ' <small style="color:var(--mute)">' + esc(v.detail) + '</small>' : '') + '</span>' + (live ? '<button type="button" class="btn sm" data-verify="' + key + '" data-vtype="' + canLive + '"' + (UI.busy === key ? ' disabled' : '') + '>' + (UI.busy === key ? 'Checking...' : (v.status === 'verified' ? 'Check again' : 'Verify online')) + '</button>' : '') + '</div>';
  }
  function rEntity() {
    var c = C(), person = single();
    var h = '<h1>' + (person ? 'Your details' : 'Business details') + '</h1><p class="lead">Enter details exactly as on your certificates. We check each number for format and, where available, against government records.</p><div class="form">';
    h += '<div class="grid g2">' + fld('entity.legalName', person ? 'Full name (as on PAN)' : 'Legal name of the entity', { req: true, help: 'As on PAN / incorporation certificate', auto: 'organization' }) +
      fld('entity.tradeName', 'Trade / brand name (if different)') + '</div>';
    if (c.reg) h += '<div class="grid g2" style="margin-top:12px">' + fld('entity.regNo', c.reg, { up: true, req: !!c.regRe, rule: c.regRe === 'cin' ? function (v) { return V.isCIN(v) ? ok('CIN format OK') : bad('CIN is 21 characters, e.g. U74899DL1987PTC027852'); } : c.regRe === 'llpin' ? function (v) { return V.isLLPIN(v) ? ok('LLPIN format OK') : bad('LLPIN looks like AAB-1234'); } : null }) +
      fld('entity.incDate', person ? 'Date of birth' : 'Date of incorporation / registration', { type: 'date' }) + '</div>' + (c.regRe === 'cin' ? verifyRow('cin', 'CIN', 'cin') : '');
    else h += '<div style="margin-top:12px">' + fld('entity.incDate', person ? 'Date of birth' : 'Date of commencement of business', { type: 'date' }) + '</div>';
    h += '<h2>Tax and trade numbers</h2><div class="grid g2">';
    h += fld('entity.pan', 'PAN of ' + (person ? 'the individual' : 'the entity'), { up: true, req: true, max: 10, rule: function (v) { v = V.up(v); if (!V.isPAN(v)) return bad('PAN is 10 characters, e.g. ABCDE1234F'); if (!V.panMatchesConstitution(v, S.constitution)) return warn('4th letter "' + v[3] + '" means ' + V.panHolderType(v) + ', which does not match what you selected.'); return ok(V.panHolderType(v) + ' PAN'); } });
    h += fld('entity.iec', 'IEC (Importer Exporter Code)', { up: true, req: true, max: 10, rule: function (v) { return V.isIEC(v) ? ok('IEC format OK') : bad('IEC is 10 characters (normally the PAN or a 10-digit number)'); } });
    h += '</div>' + verifyRow('pan', 'PAN', 'pan') + verifyRow('iec', 'IEC', 'iec');
    h += '<div class="grid g2" style="margin-top:12px">' + fld('entity.iecDate', 'IEC issue date', { type: 'date' }) + fld('entity.udyam', 'Udyam registration no. (if any)', { up: true, rule: function (v) { return V.isUdyam(v) ? ok() : bad('Format: UDYAM-XX-00-0000000'); } }) + '</div>';
    if (isExp()) h += '<div style="margin-top:12px">' + fld('entity.adCode', 'AD Code (14 digits, issued by your bank)', { rule: function (v) { return V.isADCode(v) ? ok() : bad('AD code is normally 14 digits'); } }) + '</div>';
    h += '<h2>GST</h2>' + yesno('ids.gstRegistered', 'Are you registered under GST?');
    if (S.ids.gstRegistered === 'yes') {
      h += '<div id="gstlist">' + S.ids.gstins.map(function (g, i) {
        var key = 'gst' + i;
        return '<div class="gst"><div class="row">' + fld('ids.gstins.' + i + '.no', 'GSTIN ' + (S.ids.gstins.length > 1 ? '#' + (i + 1) : ''), { up: true, max: 15, req: i === 0, rule: function (v) { v = V.up(v); if (!V.isGSTIN(v)) return bad(v.length === 15 ? 'Check digit does not match: please re-check this GSTIN' : 'GSTIN is 15 characters'); var w = []; if (V.isPAN(S.entity.pan) && V.gstinPAN(v) !== V.up(S.entity.pan)) return bad('This GSTIN contains PAN ' + V.gstinPAN(v) + ', not the PAN above'); return ok('Valid format. State: ' + V.gstinState(v)); } }) +
          (S.ids.gstins.length > 1 ? '<button type="button" class="btn sm" data-act="gst-del" data-i="' + i + '">Remove</button>' : '') + '</div>' + verifyRow(key, 'GSTIN', 'gstin') + '</div>';
      }).join('') + '</div><button type="button" class="btn sm" data-act="gst-add">+ Add another GSTIN (other state / branch)</button>';
    }
    h += '<h2>Business profile</h2><div class="grid g2">' + fld('entity.nature', 'Nature of business', { select: YS.NATURE, req: true }) + fld('entity.turnover', 'Annual turnover', { select: YS.TURNOVER }) + '</div><div style="margin-top:12px">' + fld('entity.website', 'Website', { ph: 'https://' }) + '</div></div>';
    return h;
  }
  function cEntity() {
    var e = {}, E = S.entity;
    if (!(E.legalName || '').trim()) e['entity.legalName'] = 'Required';
    if (!V.isPAN(E.pan)) e['entity.pan'] = 'Enter a valid PAN';
    if (!V.isIEC(E.iec)) e['entity.iec'] = 'Enter a valid IEC';
    if (C().regRe === 'cin' && !V.isCIN(E.regNo)) e['entity.regNo'] = 'Enter a valid CIN';
    if (C().regRe === 'llpin' && !V.isLLPIN(E.regNo)) e['entity.regNo'] = 'Enter a valid LLPIN';
    if (!S.ids.gstRegistered) e['ids.gstRegistered'] = 'Please answer';
    if (S.ids.gstRegistered === 'yes') S.ids.gstins.forEach(function (g, i) { if (!V.isGSTIN(g.no)) e['ids.gstins.' + i + '.no'] = 'Enter a valid GSTIN'; });
    if (isExp() && E.adCode && !V.isADCode(E.adCode)) e['entity.adCode'] = 'AD code looks wrong';
    if (!E.nature) e['entity.nature'] = 'Required';
    if (V.isPAN(E.pan) && !V.panMatchesConstitution(E.pan, S.constitution)) e['entity.pan'] = 'This PAN is of a different holder type than the business type you chose. Go back and check, or correct the PAN.';
    V.crossChecks({ pan: E.pan, iec: E.iec, gstins: (S.ids.gstins || []).map(function (g) { return g.no; }) }).forEach(function (x) { if (x.level === 'error') e['ids.gstins.0.no'] = x.msg; });
    return e;
  }

  /* ---- step 3 ---- */
  function rAddr() {
    return '<h1>Address</h1><p class="lead">The address on your GST / incorporation records. We must be able to verify that you function from here.</p><div class="form"><div class="grid">' +
      fld('addr.l1', 'Address line 1 (building, street)', { req: true, auto: 'address-line1' }) + fld('addr.l2', 'Address line 2 (area, landmark)', { auto: 'address-line2' }) + '</div>' +
      '<div class="grid g3" style="margin-top:12px">' + fld('addr.city', 'City / district', { req: true }) + fld('addr.state', 'State / UT', { select: YS.STATES, req: true }) + fld('addr.pin', 'PIN code', { req: true, inputmode: 'numeric', max: 6, rule: function (v) { return V.isPIN(v) ? ok() : bad('6 digits'); } }) + '</div>' +
      '<h2>Premises</h2><div class="grid g2">' + fld('addr.premises', 'You operate from premises that are', { select: [{ v: 'owned', l: 'Owned' }, { v: 'rented', l: 'Rented or leased' }], req: true, help: 'Owned: we ask for a utility bill. Rented: the agreement and a utility bill in the owner\'s name.' }) + fld('addr.since', 'Operating from this address since (year)', { inputmode: 'numeric', max: 4 }) + '</div>' +
      '<div style="margin-top:12px">' + fld('addr.branches', 'Other places of business / godowns / branches', { area: true, help: 'Addresses, one per line. Leave blank if none.' }) + '</div></div>' +
      '<div class="note blue">We may visit or call to confirm that you operate from this address, as the Customs Brokers Licensing Regulations require us to check.</div>';
  }
  function cAddr() { var e = {}, a = S.addr; if (!a.l1) e['addr.l1'] = 'Required'; if (!a.city) e['addr.city'] = 'Required'; if (!a.state) e['addr.state'] = 'Required'; if (!V.isPIN(a.pin)) e['addr.pin'] = 'Enter a 6-digit PIN'; if (!/^(owned|rented)$/.test(a.premises)) e['addr.premises'] = 'Choose owned or rented'; return e; }

  /* ---- step 4 ---- */
  function otpBlock(ch, label, valPath, rule) {
    var st = (S.verify || {})[ch] || {}, avail = SERVER.otp[ch === 'email' ? 'email' : 'sms'] || (ch === 'wa' && SERVER.otp.whatsapp);
    var chan = ch === 'mobile' ? (SERVER.otp.sms ? 'sms' : (SERVER.otp.whatsapp ? 'whatsapp' : '')) : 'email';
    var h = '';
    if (st.status === 'verified') h = '<div style="margin-top:6px">' + pill('verified') + ' <small style="color:var(--mute)">' + esc(st.to) + '</small></div>';
    else if (chan && SERVER.loaded) h = '<div class="row" style="margin-top:6px"><div>' + (UI.otp === ch ? '<input type="text" inputmode="numeric" maxlength="6" placeholder="6-digit code" data-otpcode="' + ch + '" style="margin:0">' : '<span class="hint info">We will send a 6-digit code' + (chan === 'whatsapp' ? ' on WhatsApp' : chan === 'sms' ? ' by SMS' : '') + '.</span>') + '</div>' +
      (UI.otp === ch ? '<button type="button" class="btn sm" data-act="otp-check" data-ch="' + ch + '" data-chan="' + chan + '">Confirm</button>' : '<button type="button" class="btn sm" data-act="otp-send" data-ch="' + ch + '" data-chan="' + chan + '"' + (UI.busy === 'otp' + ch ? ' disabled' : '') + '>Send code</button>') + '</div>';
    else h = '<span class="hint info">Online code check is not switched on yet. We will confirm this by call or email.</span>';
    return h;
  }
  function rContact() {
    var E = SERVER.otp || {};
    return '<h1>Contact person</h1><p class="lead">The person who will send us shipment documents and receive our updates.</p><div class="form"><div class="grid g2">' +
      fld('contact.name', 'Full name', { req: true, auto: 'name' }) + fld('contact.designation', 'Designation', { req: true }) + '</div>' +
      '<div class="grid g2" style="margin-top:12px"><div>' + fld('contact.email', 'Email', { type: 'email', req: true, auto: 'email', rule: function (v) { return V.isEmail(v) ? ok() : bad('Enter a valid email'); } }) + '<div id="otp-email">' + otpBlock('email') + '</div></div>' +
      '<div>' + fld('contact.mobile', 'Mobile (India: 10 digits, or +country code)', { type: 'tel', req: true, auto: 'tel', rule: function (v) { return (V.isMobileIN(v) || V.isPhoneIntl(v)) ? ok() : bad('Enter a valid mobile number'); } }) + '<div id="otp-mobile">' + otpBlock('mobile') + '</div></div></div>' +
      '<div class="grid g2" style="margin-top:12px">' + fld('contact.alt', 'Alternate mobile / landline') + fld('contact.accountsEmail', 'Accounts / billing email', { type: 'email' }) + '</div></div>' +
      '<div class="note blue">We use these only for your shipments, billing and compliance. We never sell or share them.</div>';
  }
  function cContact() {
    var e = {}, c = S.contact;
    if (!(c.name || '').trim()) e['contact.name'] = 'Required'; if (!(c.designation || '').trim()) e['contact.designation'] = 'Required';
    if (!V.isEmail(c.email)) e['contact.email'] = 'Enter a valid email';
    if (!(V.isMobileIN(c.mobile) || V.isPhoneIntl(c.mobile))) e['contact.mobile'] = 'Enter a valid mobile';
    var v = S.verify || {};
    if (SERVER.otp.email && !(v.email && v.email.status === 'verified' && v.email.to === c.email)) e['contact.email'] = 'Please verify this email with the code we send';
    if ((SERVER.otp.sms || SERVER.otp.whatsapp) && !(v.mobile && v.mobile.status === 'verified' && v.mobile.to === c.mobile)) e['contact.mobile'] = 'Please verify this mobile number with the code we send';
    return e;
  }

  /* ---- step 5 ---- */
  function newPerson() { return { role: YS.personRoles(S)[0], signatory: false, }; }
  function rPeople() {
    syncPeople(); var c = C(), solo = single();
    var h = '<h1>' + esc(solo ? 'Your identity details' : c.people || 'People') + '</h1><p class="lead">' + (solo ? 'We need a copy of your PAN card and your Aadhaar card.' : 'We have added the people from your earlier answers. Add every other ' + esc((c.person || 'person').toLowerCase()) + ' too. We need the PAN and Aadhaar of each one, and each person signs their own copies.') + '</p>';
    h += S.people.map(function (p, i) {
      var P = 'people.' + i + '.', out = isOut(p);
      var a = '<div class="paper"><header><h2>' + esc((p.name || '').trim() || (out ? 'The person who signs' : (c.person || 'Person') + ' ' + (i + 1))) + '</h2>' + (p.signatory ? '<span class="tag g">Signs the papers</span>' : p.lead ? '<span class="tag o">' + (isCo() ? 'Certifies the resolution' : 'Signs the authority letter') + '</span>' : '<button type="button" class="link" data-act="p-del" data-i="' + i + '">Remove</button>') + '</header>';
      a += '<div class="grid g2" style="margin-top:12px">' + (solo ? '' : fld(P + 'name', 'Full name (as on PAN)', { req: true }) + (out ? fld(P + 'designation', 'Position in the business', { req: true }) : YS.personRoles(S).length > 1 ? fld(P + 'role', 'Position', { select: YS.personRoles(S), req: true }) : '')) + (solo ? '' : fld(P + 'pan', 'PAN', { up: true, max: 10, req: true, rule: PAN_RULE })) +
        ((c.din && !out && /^(Director|Managing|Whole|Designated)/.test(p.role || '')) ? fld(P + 'din', c.din, { max: 8, inputmode: 'numeric', rule: DIN_RULE }) : '') +
        fld(P + 'dob', 'Date of birth', { type: 'date' }) + fld(P + 'mobile', 'Mobile', { type: 'tel' }) + fld(P + 'email', 'Email', { type: 'email' });
      a += '</div>';
      if (SERVER.aadhaar) a += '<p>Aadhaar can be checked online: <button type="button" class="btn sm" data-act="digilocker" data-i="' + i + '">Verify with DigiLocker</button> ' + pill(((S.verify['aad' + i] || {}).status)) + '</p>';
      if (SERVER.verify.pan || SERVER.aadhaar) a += '<p class="help">' + (out ? 'The PAN or Aadhaar of the person who signs must be checked online.' : solo ? 'Your PAN or Aadhaar must be checked online.' : 'The PAN or Aadhaar of at least one ' + esc((c.person || 'director').toLowerCase()) + ' must be checked online.') + '</p>' + verifyRow('pv' + i, 'PAN', 'pan') + (S.verify['aad' + i] && S.verify['aad' + i].status === 'verified' ? '<div>' + pill('verified') + ' Aadhaar via DigiLocker</div>' : '');
      return a + '</div>';
    }).join('');
    if (!solo) h += '<button type="button" class="btn" data-act="p-add">Add another ' + esc((c.person || 'person').toLowerCase()) + '</button>';
    return h;
  }
  function cPeople() {
    var e = {}; syncPeople();
    S.people.forEach(function (p, i) {
      if (!(p.name || '').trim()) e['people.' + i + '.name'] = 'Required';
      if (!V.isPAN(p.pan)) e['people.' + i + '.pan'] = 'Enter a valid PAN';
      if (isOut(p) && !(p.designation || '').trim()) e['people.' + i + '.designation'] = 'Enter the position';
    });
    if (SERVER.verify.pan || SERVER.aadhaar) {
      var okp = function (i) { var v = S.verify || {}; return (v['pv' + i] && v['pv' + i].status === 'verified') || (v['aad' + i] && v['aad' + i].status === 'verified'); };
      var prin = [], first = -1; S.people.forEach(function (p, i) { if (YS.isPrincipal(p)) { prin.push(i); if (first < 0) first = i; } });
      if (prin.length && !prin.some(okp)) e['people.' + first + '.name'] = 'Please verify the PAN or Aadhaar of at least one ' + (C().person || 'director').toLowerCase() + ' using the Verify button.';
      S.people.forEach(function (p, i) { if (p.signatory && !YS.isPrincipal(p) && !okp(i)) e['people.' + i + '.name'] = 'This authorised signatory\'s PAN or Aadhaar must also be verified.'; });
    }
    return e;
  }

  /* ---- step 6 ---- */
  function rBank() {
    return '<h1>Bank details</h1><p class="lead">Used for refunds, drawback and payments. We check the account is real and in your name.</p><div class="form"><div class="grid g2">' +
      fld('bank.holder', 'Account holder name', { req: true, help: 'As on the bank account' }) + fld('bank.name', 'Bank name', { req: true }) + fld('bank.branch', 'Branch') + fld('bank.type', 'Account type', { select: ['Current', 'Savings', 'Cash credit / OD', 'EEFC'] }) +
      fld('bank.acct', 'Account number', { inputmode: 'numeric', req: true, rule: function (v) { return V.isAccount(v) ? ok() : bad('9 to 18 digits'); } }) + fld('bank.ifsc', 'IFSC', { up: true, max: 11, req: true, rule: function (v) { return V.isIFSC(v) ? ok() : bad('IFSC is 11 characters, e.g. HDFC0001234'); } }) + '</div>' + verifyRow('bank', 'Bank account', 'bank') +
      '<div class="note blue">Online bank check sends a Rs. 1 test credit, or checks the account without a transfer, and confirms the account holder name.</div></div>';
  }
  function cBank() {
    var e = {}, b = S.bank;
    if (!(b.holder || '').trim()) e['bank.holder'] = 'Required'; if (!(b.name || '').trim()) e['bank.name'] = 'Required'; if (!V.isAccount(b.acct)) e['bank.acct'] = 'Enter the account number'; if (!V.isIFSC(b.ifsc)) e['bank.ifsc'] = 'Enter the IFSC';
    if (!Object.keys(e).length && SERVER.verify.bank && !(S.verify.bank && S.verify.bank.status === 'verified')) e['bank.acct'] = 'Please click "Verify online" to check this bank account.';
    return e;
  }

  /* ---- papers to sign ---- */
  function slotHtml(s, up) {
    var fs = FILES[s.id] || [];
    return '<div class="files">' + fs.map(function (f, k) { return '<div class="file">' + (f.thumb ? '<img src="' + f.thumb + '" alt="">' : '') + '<span>' + esc(f.name) + ' <small>' + V.humanSize(f.size) + '</small></span>' + (f.isImg && !/^(office_photo|sl_)/.test(s.id) ? '<button type="button" class="link" data-act="mask" data-s="' + s.id + '" data-k="' + k + '">Mask</button>' : '') + '<button type="button" class="link" data-act="rm" data-s="' + s.id + '" data-k="' + k + '">Remove</button></div>'; }).join('') + '</div>' +
      '<label class="up' + (fs.length ? ' more' : '') + '" data-drop="' + s.id + '">' + (fs.length ? 'Add another file' : up || 'Choose a file or take a photo') + '<input type="file" data-up-slot="' + s.id + '" accept="' + (s.id === 'office_photo' ? 'image/*' : '.pdf,.jpg,.jpeg,.png,.webp,.heic,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip,image/*') + '" multiple></label>';
  }
  var tag = function (r) { return r === true ? '<span class="tag r">Required</span>' : r === 'if' ? '<span class="tag o">If applicable</span>' : '<span class="tag o">Optional</span>'; };
  function rPapers() {
    return '<h1>Papers to sign</h1><p class="lead">Download our format, print it on your letterhead, sign and stamp it, then upload it. If you already have your own format, upload that instead.</p>' + paperSlots().map(function (p) {
      return '<div class="paper"><header><h2>' + esc(p.label) + '</h2>' + tag(p.req) + '</header><p>' + esc(p.hint) + '</p><p class="must"><b>' + (p.byWord || 'Signed by') + ':</b> ' + esc(namesOf(p.by)) + (p.byNote ? ', ' + p.byNote : '') + '</p>' +
        '<div class="two"><div class="do"><i>1</i><div><b>Get the format, filled in with your details</b><div class="btns"><button type="button" class="btn" data-view="' + p.fmt + '">Read it</button><button type="button" class="btn" data-dl="docx" data-id="' + p.fmt + '">Word</button><button type="button" class="btn" data-dl="pdf" data-id="' + p.fmt + '">PDF</button></div></div></div>' +
        '<div class="do"><i>2</i><div><b>Upload the signed copy, on our format or yours</b>' + slotHtml(p, 'Upload the signed copy') + '</div></div></div></div>';
    }).join('') + '<p class="say" role="status" id="say"></p>' + (S.constitution === 'foreign' ? '<p class="help">Papers signed outside India must be apostilled or notarised.</p>' : '') + '<p class="help">Uploaded files are not kept if you close this page. If you need time to get the signatures, download the formats now and upload everything when you come back. Your answers will still be here.</p>';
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
  function photoWho() { var c = S.constitution, a = c === 'proprietorship' ? ['The proprietor'] : c === 'individual' ? ['You'] : /^(pvt|pub|opc|foreign)$/.test(c) ? ['A director'] : isFirm() ? ['A partner'] : ['The person who signs']; if (S.signer === 'out') a.push('The authorised signatory'); return a; }
  function rPhoto() {
    var w = photoWho(), g = S.ids.gstRegistered === 'yes';
    return '<h1>A photo at your office</h1><p class="lead">One photo of ' + esc(w.map(function (x) { return x.toLowerCase(); }).join(' or ')) + ' at your office, next to the board with your ' + (c0() ? 'name' : 'company name') + (g ? ' and GST number' : '') + '. A GPS camera app prints the place and time on it.</p>' +
      '<div class="photo"><figure class="sample">' + window.SAMPLE_SVG + '</figure><ul class="legend"><li><i>1</i><span>Face clearly visible, looking at the camera</span></li><li><i>2</i><span>Board readable: company name' + (g ? ' and GSTIN' : '') + '</span></li><li><i>3</i><span>Your office entrance or reception</span></li><li><i>4</i><span>Address, latitude, longitude, date and time all showing</span></li></ul></div>' +
      (w.length > 1 ? '<div class="q"><h2>Who is in the photo?</h2>' + chips('photoWho', w, false) + '</div>' : '') +
      '<div class="q"><h2>How to take it</h2><ol class="steps"><li><div><b>Get the free GPS Map Camera app</b><div class="btns"><a class="btn fill" href="' + PLAY + '" target="_blank" rel="noopener">Android</a><a class="btn fill" href="' + APPLE + '" target="_blank" rel="noopener">iPhone</a></div><p class="help" style="margin-top:8px">Another GPS camera app is fine if the photo shows the same details.</p></div></li><li><div><b>Allow location, and leave it on automatic</b><p class="help">Take the photo while you are at the office. A location typed in by hand is not accepted.</p></div></li><li><div><b>Take the photo in daylight</b><p class="help">Ask someone else to click it, so that both you and the board fit in.</p></div></li><li><div><b>Upload the original from your phone</b><p class="help">Photos forwarded on WhatsApp lose detail.</p></div></li></ol></div>' +
      '<div class="q"><h2>Your photo</h2>' + slotHtml(photoSlots()[0], 'Upload the office photo') + '</div>';
  }
  var c0 = function () { return S.constitution === 'individual'; };

  /* ---- step 8 ---- */
  var ALLOWED = /\.(pdf|jpe?g|png|webp|heic|heif|docx?|xlsx?|csv|txt|zip)$/i;
  function rDocs() {
    var slots = docSlots(), groups = [], seen = {}, miss = missingDocs(slots).length; UI.open = UI.open || { 0: 1 };
    slots.forEach(function (s) { if (!seen[s.group]) { seen[s.group] = []; groups.push(s.group); } seen[s.group].push(s); });
    return '<h1>Your other documents</h1><p class="lead">PDF, photo, Word or Excel, up to ' + CFG.limits.fileMB + ' MB each. Phone photos are fine if every corner is visible and the text is readable. ' + (miss ? '<b>' + miss + '</b> required ' + (miss === 1 ? 'document is' : 'documents are') + ' still to upload.' : 'All required documents are in.') + '</p>' +
      '<div class="need" style="margin-bottom:12px"><p>After you send the form, you print everything in one PDF. The company papers are signed by ' + esc(namesOf(signers())) + '. Each person signs their own PAN, Aadhaar and photo.</p></div>' +
      '<div class="note red">Do not upload the full Aadhaar number. Press <b>Mask</b> on an Aadhaar photo to hide the first 8 digits before you send it.</div>' +
      groups.map(function (g, gi) {
        var ds = seen[g], rq = ds.filter(function (x) { return x.req === true; }), have = rq.filter(function (x) { return fileCount(x.id); }).length;
        return '<details data-g="' + gi + '"' + (UI.open[gi] || (UI.showMissing && have < rq.length) ? ' open' : '') + '><summary>' + esc(g) + '<small>' + (rq.length ? have + ' of ' + rq.length + ' required' : 'Optional') + '</small></summary>' + ds.map(function (s) { return '<div class="doc' + (UI.showMissing && s.req === true && !fileCount(s.id) ? ' miss' : '') + '" data-slot="' + s.id + '"><header><span>' + esc(s.label) + '</span>' + tag(s.req) + '</header>' + (s.hint ? '<p>' + esc(s.hint) + '</p>' : '') + slotHtml(s) + '</div>'; }).join('') + '</details>';
      }).join('') + '<p class="help" style="margin-top:12px">Total uploaded: ' + V.humanSize(totalBytes()) + ' of ' + CFG.limits.totalMB + ' MB allowed.</p>';
  }
  function cDocs() { var e = {}, m = missingDocs(docSlots()); UI.showMissing = true; if (m.length) { render(true); e.docs = m.length + ' required document' + (m.length === 1 ? ' is' : 's are') + ' missing: ' + m.slice(0, 4).map(function (s) { return s.label.split(' (')[0]; }).join(', ') + (m.length > 4 ? '...' : ''); } if (totalBytes() > CFG.limits.totalMB * 1048576) e.docs = 'Total size is over ' + CFG.limits.totalMB + ' MB. Please compress some files.'; return e; }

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
    var E = S.entity, miss = missingDocs(), cc = V.crossChecks({ pan: E.pan, iec: E.iec, gstins: (S.ids.gstins || []).map(function (g) { return g.no; }) });
    var vr = function (k) { var v = S.verify[k]; return v && v.status === 'verified' ? ' ' + pill('verified') : ''; };
    var X = esc;
    var rows = [['Company', X(bizName()) + '<br>' + X(C().label || '')], ['YAM office', X(office().label)], ['Work', { import: 'Imports', export: 'Exports', both: 'Imports and exports' }[S.role]], ['Signs the papers', signers().map(function (p) { return X(p.name) + ', ' + X(roleOf(p)); }).join('<br>')]].concat(S.signer === 'out' ? [[isCo() ? 'Certifies the board resolution' : 'Signs the authority letter', leads().map(function (p) { return X(p.name) + ', ' + X(roleOf(p)); }).join('<br>')]] : [], single() ? [[S.constitution === 'proprietorship' ? 'Proprietor' : 'Name', X(E.legalName)]] : [], C().reg ? [[C().reg.split(' (')[0], X(E.regNo || '-') + vr('cin')]] : [], [['PAN', X(E.pan) + vr('pan')], ['IEC', X(E.iec) + vr('iec')], ['GSTIN', S.ids.gstRegistered === 'yes' ? S.ids.gstins.map(function (g, i) { return X(g.no) + vr('gst' + i); }).join('<br>') : 'Not registered'], ['Address', X(addrLine()) + '<br>' + ({ owned: 'Owned', rented: 'Rented or leased' }[S.addr.premises] || '')], ['Contact', X(S.contact.name) + '<br>' + X(S.contact.email) + vr('email') + '<br>' + X(S.contact.mobile) + vr('mobile')], ['Bank', X(S.bank.name) + vr('bank')], ['Files', allSlots().reduce(function (n, s) { return n + fileCount(s.id); }, 0) + ' files, ' + V.humanSize(totalBytes())]]);
    var h = '<h1>Check and send</h1><p class="lead">Look over your answers before you send them to YAM Logistics.</p><table class="sum q"><tbody>' + rows.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td>' + r[1] + '</td></tr>'; }).join('') + '</tbody></table>';
    cc.forEach(function (x) { h += '<div class="note' + (x.level === 'error' ? ' red' : '') + '">' + esc(x.msg) + '</div>'; });
    var mp = missingDocs(paperSlots()), mf = missingDocs(photoSlots()), md = missingDocs(docSlots());
    if (miss.length) h += '<div class="need q"><h3>Still to add</h3><ul>' + mp.map(function (x) { return '<li><button type="button" class="link" data-go="papers">' + esc(x.label) + ', signed</button></li>'; }).join('') + (mf.length ? '<li><button type="button" class="link" data-go="photo">Office photo</button></li>' : '') + (md.length ? '<li><button type="button" class="link" data-go="docs">' + md.length + ' other document' + (md.length === 1 ? '' : 's') + '</button></li>' : '') + '</ul></div>';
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
  function cReview() { var e = {}; if (!S.consent.true || !S.consent.verify || !S.consent.appoint || (CFG.company.termsUrl && !S.consent.terms)) e.consent = 'Please tick all the confirmations.'; if (missingDocs().length) e.docs = 'Some papers are still to be added. See the list above.'; return e; }

  /* ---------------- render / nav ---------------- */
  function route(now) { $('#route').innerHTML = STAGES.map(function (n, i) { return '<li class="' + (i < now ? 'done' : i === now ? 'now' : '') + '"' + (i === now ? ' aria-current="step"' : '') + '>' + n + '</li>'; }).join(''); }
  function render(keepScroll) {
    var st = STEPS[S.step];
    var end = S.step === STEPS.length - 1, same = STEPS.filter(function (x) { return x.stage === st.stage; });
    RULES = {}; route(st.stage);
    app.innerHTML = '<div class="wrap"><p class="sub">' + STAGES[st.stage] + ', ' + (same.indexOf(st) + 1) + ' of ' + same.length + '</p>' + st.render() + '<div id="errbox" role="alert"></div></div>';
    $('#navbar').hidden = false; $('#back').hidden = !S.step;
    $('#next').disabled = false; $('#next').textContent = end ? 'Send to YAM' : 'Continue';
    $('#navnote').textContent = 'Ref ' + S.ref;
    Object.keys(RULES).forEach(showHint);
    Object.keys(UI.errors).forEach(function (p) { showHint(p); });
    if (!keepScroll) window.scrollTo(0, 0);
    if (S.step === STEPS.length - 1 && SERVER.turnstile && window.turnstile) try { window.turnstile.render('#ts', { sitekey: SERVER.turnstile, callback: function (t) { UI.ts = t; } }); } catch (e) { }
  }
  function showErrors(e) {
    UI.errors = e; var ks = Object.keys(e);
    ks.forEach(showHint);
    var box = $('#errbox'); if (!box) return;
    if (ks.length) { box.innerHTML = '<div class="note red"><b>Please fix this to continue:</b><br>' + ks.slice(0, 6).map(function (k) { return esc(e[k]); }).join('<br>') + '</div>'; var first = document.querySelector('[data-bind="' + ks[0] + '"]') || document.querySelector('[data-hint="' + ks[0] + '"]'); if (first && first.scrollIntoView) first.scrollIntoView({ behavior: 'smooth', block: 'center' }); else box.scrollIntoView({ behavior: 'smooth', block: 'center' }); } else box.innerHTML = '';
  }
  function go(d) {
    if (d > 0) { var e = STEPS[S.step].check(); if (Object.keys(e).length) { showErrors(e); return; } if (S.step === STEPS.length - 1) { submit(); return; } }
    UI.errors = {}; S.step = Math.max(0, Math.min(STEPS.length - 1, S.step + d)); save(); render();
  }

  /* ---------------- events ---------------- */
  app.addEventListener('input', function (e) {
    var t = e.target, p = t.getAttribute('data-bind');
    if (p) { var v = t.value; if (t.hasAttribute('data-up')) { var s = t.selectionStart; v = v.toUpperCase(); t.value = v; try { t.setSelectionRange(s, s); } catch (x) { } } set(p, v); delete UI.errors[p]; if (/^contact\.(email|mobile)$/.test(p)) { var ch = p.split('.')[1]; var vv = S.verify[ch]; if (vv && vv.to !== v) { delete S.verify[ch]; var o = $('#otp-' + ch); if (o) o.innerHTML = otpBlock(ch); } } var mp = /^people\.(\d+)\.(pan|name)$/.exec(p); if (mp && S.verify['pv' + mp[1]]) { delete S.verify['pv' + mp[1]]; }
      if (/^(entity\.(pan|iec|regNo)|ids\.gstins\.\d+\.no|bank\.(acct|ifsc|holder))/.test(p)) { /* number changed: older online check no longer applies */ var mk = /gstins\.(\d+)/.exec(p); var vk = mk ? 'gst' + mk[1] : /entity\.pan/.test(p) ? 'pan' : /entity\.iec/.test(p) ? 'iec' : /entity\.regNo/.test(p) ? 'cin' : /bank/.test(p) ? 'bank' : ''; if (vk && S.verify[vk]) { delete S.verify[vk]; } } showHint(p); }
  });
  app.addEventListener('change', function (e) {
    var t = e.target, p = t.getAttribute('data-bind'), c = t.getAttribute('data-bind-chk'), u = t.getAttribute('data-up-slot');
    if (c) { set(c, t.checked); return; }
    if (u && t.files) { addFiles(u, t.files); t.value = ''; return; }
    if (t.hasAttribute('data-type')) { if (t.value !== S.constitution) { S.people = []; S.verify = {}; S.signer = ''; S.photoWho = ''; FILES = {}; } set('constitution', t.value); S.constitutionLabel = C().label; syncPeople(); save(); UI.errors = {}; render(true); $('#type').focus(); return; }
    if (p && t.tagName === 'SELECT') { set(p, t.value); if (/people\.\d+\.role$/.test(p) || /addr\.premises$/.test(p)) render(true); }
  });
  app.addEventListener('click', function (e) {
    var t = e.target.closest('[data-pick],[data-chip],[data-act],[data-verify],[data-view],[data-dl],[data-go]'); if (!t) return;
    if (t.dataset.pick) {
      var k = t.dataset.pick, was = get(k); set(k, t.dataset.val); delete UI.errors[k];
      if (was !== t.dataset.val) { if (k === 'office') delete FILES.sl_auth; if (k === 'signer') { delete FILES.sl_auth; delete FILES.sl_authority; S.photoWho = ''; syncPeople(); save(); } } // the letters are made out to this office and signer
      render(true); var again = document.querySelector('[data-pick="' + k + '"][data-val="' + t.dataset.val + '"]'); if (again) again.focus({ preventScroll: true }); return;
    }
    if (t.dataset.view) return viewLetter(t.dataset.view);
    if (t.dataset.dl) return save_letter(t.dataset.id, t.dataset.dl, $('#say'));
    if (t.dataset.go) { UI.errors = {}; S.step = stepNo(t.dataset.go); save(); render(); return; }
    if (t.dataset.chip) { var p = t.dataset.chip, v = t.dataset.val; if (t.dataset.multi === '1') { var a = (get(p) || []).slice(), i = a.indexOf(v); if (i >= 0) a.splice(i, 1); else a.push(v); set(p, a); t.classList.toggle('sel'); } else { set(p, v); if (t.dataset.rerender) render(true); else { Array.prototype.forEach.call(t.parentNode.children, function (c) { c.classList.remove('sel'); }); t.classList.add('sel'); } } delete UI.errors[p]; return; }
    if (t.dataset.verify) { return runVerify(t.dataset.verify, t.dataset.vtype); }
    var act = t.dataset.act, i2 = +t.dataset.i;
    if (act === 'gst-add') { S.ids.gstins.push({ no: '' }); save(); render(true); }
    else if (act === 'gst-del') { S.ids.gstins.splice(i2, 1); FILES = shift(FILES, /^(gst_)(\d+)$/, i2); S.verify = shift(S.verify, /^(gst)(\d+)$/, i2); save(); render(true); }
    else if (act === 'p-add') { S.people.push(newPerson()); save(); render(true); }
    else if (act === 'p-del') { dropPerson(i2); save(); render(true); }
    else if (act === 'rm') { var a2 = FILES[t.dataset.s]; a2.splice(+t.dataset.k, 1); render(true); }
    else if (act === 'mask') maskTool(t.dataset.s, +t.dataset.k);
    else if (act === 'otp-send') sendOtp(t.dataset.ch, t.dataset.chan);
    else if (act === 'otp-check') checkOtp(t.dataset.ch, t.dataset.chan);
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
    UI.busy = key; render(true);
    api('/verify', body).then(function (r) {
      UI.busy = '';
      var d = (r && r.data) || {}, st = r && r.status === 'verified' ? 'verified' : 'failed', detail = '';
      if (r && r.ok === false && r.error) detail = r.error === 'offline' ? 'Could not reach the verification service. Try again.' : (r.message || 'Not available right now.');
      if (r && r.status === 'verified') {
        detail = d.registeredName ? 'Registered name: ' + d.registeredName : '';
        if (d.registeredName && nm && V.nameMatch(d.registeredName, nm) < 0.6 && type !== 'bank') { st = 'failed'; detail = 'Government record shows "' + d.registeredName + '", which does not match the name you entered.'; }
        if (type === 'bank' && d.nameAtBank && S.bank.holder && V.nameMatch(d.nameAtBank, S.bank.holder) < 0.6) { st = 'failed'; detail = 'Bank shows "' + d.nameAtBank + '", which does not match.'; }
      } else if (r && r.status === 'failed') detail = r.message || 'The record was not found or did not match.';
      S.verify[key] = { status: st, detail: detail, proof: r && r.proof, at: Date.now() }; save(); render(true);
    });
  }
  function sendOtp(ch, chan) {
    var to = ch === 'email' ? S.contact.email : S.contact.mobile;
    if (ch === 'email' ? !V.isEmail(to) : !(V.isMobileIN(to) || V.isPhoneIntl(to))) { showErrors((function () { var o = {}; o['contact.' + ch] = 'Enter it first'; return o; })()); return; }
    if (ch === 'mobile') to = V.isMobileIN(to) ? V.normMobileIN(to) : to;
    UI.busy = 'otp' + ch; render(true);
    api('/otp/send', { channel: chan, to: to, ref: S.ref, ts: UI.ts }).then(function (r) {
      UI.busy = ''; if (r && r.ok) { UI.otp = ch; UI['tok' + ch] = r.token; } else alert((r && r.message) || 'Could not send the code right now. You can continue; we will verify this by call.');
      render(true);
    });
  }
  function checkOtp(ch, chan) {
    var inp = document.querySelector('[data-otpcode="' + ch + '"]'), code = inp ? inp.value.trim() : '', to = ch === 'email' ? S.contact.email : S.contact.mobile;
    if (ch === 'mobile') to = V.isMobileIN(to) ? V.normMobileIN(to) : to;
    api('/otp/verify', { channel: chan, to: to, code: code, token: UI['tok' + ch] }).then(function (r) {
      if (r && r.ok) { S.verify[ch] = { status: 'verified', to: ch === 'mobile' ? S.contact.mobile : S.contact.email, proof: r.proof, at: Date.now() }; UI.otp = ''; delete UI.errors['contact.' + ch]; save(); render(true); }
      else alert((r && r.message) || 'That code did not match. Check and try again.');
    });
  }
  function digilocker(i) {
    api('/aadhaar/start', { ref: S.ref, idx: i }).then(function (r) {
      if (!r || !r.ok || !r.url) { alert((r && r.message) || 'DigiLocker is not available right now. Upload a masked copy instead.'); return; }
      var w = window.open(r.url, 'digilocker', 'width=480,height=720'); var n = 0;
      var t = setInterval(function () { n++; api('/aadhaar/status?ref=' + encodeURIComponent(S.ref) + '&idx=' + i).then(function (s) { if (s && s.status === 'verified') { clearInterval(t); S.verify['aad' + i] = { status: 'verified', detail: s.maskedName ? 'Aadhaar holder: ' + s.maskedName : '', proof: s.proof }; try { w.close(); } catch (e) { } save(); render(true); } }); if (n > 100) clearInterval(t); }, 3000);
    });
  }

  /* ---------------- submit ---------------- */
  var LAST = { pack: null };
  function packData() {
    var E = S.entity, B = S.bank, T = S.trade, K = S.contact, yes = function (a) { return a.filter(function (x) { return x[1]; }); };
    return {
      name: bizName(), ref: S.ref, office: office(), signers: signers().map(asSigner), originals: paperSlots().map(function (p) { return p.label; }),
      form: [
        ['Business', yes([['Name', bizName()], ['Trade name', E.tradeName !== bizName() && E.tradeName], ['Type', C().label], [S.constitution === 'proprietorship' ? 'Proprietor' : '', single() && bizName() !== E.legalName && E.legalName], [(C().reg || '').split(' (')[0], E.regNo], ['PAN', E.pan], ['IEC', E.iec], ['GSTIN', S.ids.gstRegistered === 'yes' ? S.ids.gstins.map(function (g) { return g.no; }).filter(Boolean).join(', ') : 'Not registered'], ['Udyam', E.udyam], ['AD code', E.adCode], ['Nature of business', E.nature], ['Yearly turnover', E.turnover], ['Address', addrLine()], ['Premises', { owned: 'Owned', rented: 'Rented or leased' }[S.addr.premises]], ['Other branches or godowns', (S.addr.branches || '').replace(/\n+/g, '; ')], ['YAM office', office().label], ['Work', { import: 'Imports', export: 'Exports', both: 'Imports and exports' }[S.role]]])],
        ['Signs the papers', signers().map(function (p) { return [p.name, roleOf(p) + ', PAN ' + p.pan]; })],
        [C().people || 'People', S.people.filter(function (p) { return !isOut(p); }).map(function (p) { return [p.name, p.role + ', PAN ' + p.pan + (C().din && p.din ? ', ' + C().din + ' ' + p.din : '')]; })],
        ['Trade', yes([['Products or HS codes', (T.hs || '').replace(/\n+/g, '; ')], ['Countries', (T.countries || '').replace(/\n+/g, '; ')], ['Export under GST', isExp() ? { lut: 'Under LUT', refund: 'IGST paid, refund claimed', both: 'LUT and IGST refund' }[T.exportGst] : ''], ['Ports', (T.ports || []).join(', ')], ['Shipments a month', T.volume]])],
        ['Contact', yes([['Name', K.name + ', ' + K.designation], ['Email', K.email], ['Mobile', K.mobile], ['Accounts email', K.accountsEmail]])],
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
      var data = JSON.parse(JSON.stringify(S)); delete data.step; data.submittedAt = new Date().toISOString(); data.files = files.map(function (f, i) { return { i: i, slotId: f.slotId, slot: f.slotLabel, name: f.name, type: f.type, size: f.bytes.length }; });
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
      if (res && res.ok) { S.submitted = true; S.step = STEPS.length; save(); try { localStorage.removeItem(KEY); } catch (e) { } renderDone(res); }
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
    $('#again').onclick = function () { FILES = {}; S = blank(); UI = { errors: {} }; render(); };
  }

  /* ---------------- boot ---------------- */
  (function boot() {
    fetch('/api/portal/me', { credentials: 'same-origin' }).then(function (r) { if (r.status === 401) { location.href = '/portal/?next=kyc'; return null; } return r.json(); }).then(function (m) {
      if (!m || !m.ok) return; if (m.client.mustChange) { location.href = '/portal/'; return; }
      KEY = 'yam-kyc-draft-v1-' + m.client.username; window.YAM_CLIENT = m.client; start();
    }).catch(function () { location.href = '/portal/'; });
  })();
  function start() {
    load(); if (S.submitted || S.step >= STEPS.length) S = blank();
    render();
    api('/config').then(function (r) { if (r && r.ok) { SERVER.loaded = true; SERVER.otp = r.otp || {}; SERVER.verify = r.verify || {}; SERVER.aadhaar = !!r.aadhaar; SERVER.turnstile = r.turnstileSiteKey || ''; if (SERVER.turnstile) { var s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js'; s.async = true; document.head.appendChild(s); } render(true); } });
  }
})();
