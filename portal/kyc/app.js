/* YAM Logistics client onboarding - form logic. No framework; state in S, files in FILES (memory only). */
(function () {
  'use strict';
  var CFG = window.YAM_CFG, V = window.YV, YS = window.YS, YP = window.YP;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var app = $('#app');

  /* ---------------- state ---------------- */
  function newRef() { var d = new Date(), a = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', r = ''; for (var i = 0; i < 5; i++) r += a[Math.floor(Math.random() * a.length)]; return 'YAM-KYC-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '-' + r; }
  var blank = function () { return { ref: newRef(), step: 0, constitution: '', role: '', goods: [], schemes: [], trade: { ports: [], modes: [] }, entity: {}, ids: { gstRegistered: '', gstins: [{ no: '' }] }, addr: {}, contact: {}, people: [], bank: {}, comp: {}, verify: {}, consent: {}, hp: '' }; };
  var S = blank(), FILES = {}, SERVER = { loaded: false, otp: {}, verify: {}, aadhaar: false, turnstile: '' }, UI = { errors: {}, busy: '' };
  var KEY = 'yam-kyc-draft-v1';
  function save() { try { var c = JSON.parse(JSON.stringify(S)); localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { } }
  function load() { try { var r = localStorage.getItem(KEY); if (r) { var o = JSON.parse(r); if (o && o.ref) S = Object.assign(blank(), o); } } catch (e) { } }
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
    return '<label class="f" for="' + id + '">' + esc(label) + (o.req ? ' <span class="req">*</span>' : '') + (o.help ? '<span class="help">' + esc(o.help) + '</span>' : '') + input + '<span class="hint" data-hint="' + path + '"></span></label>';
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
  function personSlots() {
    var out = [];
    (S.people || []).forEach(function (p, i) {
      var nm = p.name || ('Person ' + (i + 1)), g = 'People: ' + nm;
      var it = (YS.ID_TYPES.filter(function (x) { return x.id === p.idType; })[0]) || null;
      out.push({ id: 'pid_' + i, group: g, label: 'Identity proof - ' + nm + (it ? ' (' + it.label + ')' : ''), hint: 'Clear copy of the ' + (it ? it.label : 'PAN card or Aadhaar') + '. For Aadhaar upload a masked copy (use the Mask tool).', req: true, person: i });
      out.push({ id: 'padr_' + i, group: g, label: 'Address proof - ' + nm + (it && it.addr ? ' (optional, your Aadhaar already shows the address)' : ''), hint: it && it.addr ? 'Not needed if the Aadhaar above shows the current address.' : 'PAN does not show an address. Upload Aadhaar (masked), passport, voter ID, driving licence, bank statement or utility bill.', req: !(it && it.addr), person: i });
      out.push({ id: 'pph_' + i, group: g, label: 'Passport-size photograph - ' + nm, hint: 'Recent, clear, face visible.', req: true, person: i });
    });
    return out;
  }
  function allSlots() { return YS.docSlots(S).concat(personSlots()); }
  function fileCount(id) { return (FILES[id] || []).length; }
  function missingDocs() { return allSlots().filter(function (s) { return s.req === true && !fileCount(s.id); }); }
  function totalBytes() { var n = 0; Object.keys(FILES).forEach(function (k) { FILES[k].forEach(function (f) { n += f.size; }); }); return n; }

  /* ---------------- steps ---------------- */
  var STEPS = [
    { id: 'type', name: 'Who are you', render: rType, check: cType },
    { id: 'trade', name: 'Your trade', render: rTrade, check: cTrade },
    { id: 'entity', name: 'Business details', render: rEntity, check: cEntity },
    { id: 'addr', name: 'Address', render: rAddr, check: cAddr },
    { id: 'contact', name: 'Contact & verification', render: rContact, check: cContact },
    { id: 'people', name: 'Directors / owners / signatories', render: rPeople, check: cPeople },
    { id: 'bank', name: 'Bank', render: rBank, check: cBank },
    { id: 'decl', name: 'Declarations', render: rDecl, check: cDecl },
    { id: 'docs', name: 'Documents', render: rDocs, check: cDocs },
    { id: 'review', name: 'Review & submit', render: rReview, check: cReview }
  ];

  /* ---- step 0 ---- */
  function rType() {
    return '<h1>Welcome. Let\'s set up your account.</h1><p class="lead">This takes about 15 minutes. Keep your PAN, IEC, GST certificate and ID documents handy. You can close this page and come back: your answers are kept on this device (documents are not, so upload them in one sitting).</p>' +
      '<div class="card"><h2 style="margin-top:0">What type of business are you?</h2><div class="choice">' + YS.CONSTITUTIONS.map(function (c) { return '<button type="button" class="opt' + (S.constitution === c.id ? ' sel' : '') + '" data-pick="constitution" data-val="' + c.id + '">' + icon(c.icon) + '<span><b>' + esc(c.label) + '</b><small>' + esc(c.sub) + '</small></span></button>'; }).join('') + '</div></div>' +
      '<div class="card"><h2 style="margin-top:0">What will we clear for you?</h2><div class="choice">' + YS.ROLES.map(function (c) { return '<button type="button" class="opt' + (S.role === c.id ? ' sel' : '') + '" data-pick="role" data-val="' + c.id + '">' + icon(c.icon) + '<span><b>' + esc(c.label) + '</b><small>' + esc(c.sub) + '</small></span></button>'; }).join('') + '</div></div>' +
      '<div class="note blue">Why we ask: Customs Broker regulations require us to verify your IEC, GSTIN, identity and that you actually function from the address you declare. The documents we need depend on your type of business.</div>';
  }
  function cType() { var e = {}; if (!S.constitution) e.constitution = 'Pick your business type.'; if (!S.role) e.role = 'Choose import, export or both.'; return e; }

  /* ---- step 1 ---- */
  function rTrade() {
    return '<h1>Tell us about your trade</h1><p class="lead">A few details about what you ship, so we can serve you well.</p>' +
      '<div class="card"><div class="grid g2">' + fld('trade.hs', 'Main HS codes / products', { help: 'e.g. 8481 valves, 3907 polymers', area: true, req: true }) + fld('trade.countries', 'Main countries you trade with', { area: true, req: true }) + '</div>' +
      (isExp() ? '<h2>How do you export, GST-wise?</h2><p class="hint">This decides whether we need your LUT copy.</p>' + chips('trade.exportGst', [{ id: 'lut', label: 'Under LUT (without paying IGST)' }, { id: 'refund', label: 'Pay IGST and claim GST refund only' }, { id: 'both', label: 'Both (LUT and IGST refund)' }], false) + (UI.errors['trade.exportGst'] ? '<div class="hint err">' + esc(UI.errors['trade.exportGst']) + '</div>' : '') : '') +
      '<h2>Ports you usually use</h2>' + chips('trade.ports', CFG.ports, true) + '<h2>Mode of transport</h2>' + chips('trade.modes', YS.MODES, true) +
      '<div class="grid g3" style="margin-top:14px">' + fld('trade.volume', 'Expected shipments per month', { inputmode: 'numeric' }) + fld('trade.value', 'Expected annual trade value', { select: YS.TURNOVER }) + fld('trade.incoterm', 'Usual Incoterm', { select: YS.INCOTERMS }) + '</div>' +
      '<div style="margin-top:12px">' + fld('trade.heard', 'How did you hear about us?', { select: YS.HEARD }) + '</div></div>';
  }
  function cTrade() { var e = {}; if (!(S.trade.hs || '').trim()) e['trade.hs'] = 'Required'; if (!(S.trade.countries || '').trim()) e['trade.countries'] = 'Required'; if (isExp() && !S.trade.exportGst) e['trade.exportGst'] = 'Please choose how you export.'; return e; }

  /* ---- step 2 ---- */
  function verifyRow(key, label, canLive) {
    var v = (S.verify || {})[key] || {};
    var live = SERVER.verify[canLive];
    return '<div class="row" style="margin-top:6px;align-items:center;gap:10px"><span>' + pill(v.status) + (v.detail ? ' <small style="color:var(--mute)">' + esc(v.detail) + '</small>' : '') + '</span>' + (live ? '<button type="button" class="btn ghost sm" data-verify="' + key + '" data-vtype="' + canLive + '"' + (UI.busy === key ? ' disabled' : '') + '>' + (UI.busy === key ? 'Checking...' : (v.status === 'verified' ? 'Check again' : 'Verify online')) + '</button>' : '') + '</div>';
  }
  function rEntity() {
    var c = C(), person = S.constitution === 'proprietorship' || S.constitution === 'individual';
    var h = '<h1>' + (person ? 'Your details' : 'Business details') + '</h1><p class="lead">Enter details exactly as on your certificates. We check each number for format and, where available, against government records.</p><div class="card">';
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
        return '<div class="person" style="padding:10px"><div class="row">' + fld('ids.gstins.' + i + '.no', 'GSTIN ' + (S.ids.gstins.length > 1 ? '#' + (i + 1) : ''), { up: true, max: 15, req: i === 0, rule: function (v) { v = V.up(v); if (!V.isGSTIN(v)) return bad(v.length === 15 ? 'Check digit does not match: please re-check this GSTIN' : 'GSTIN is 15 characters'); var w = []; if (V.isPAN(S.entity.pan) && V.gstinPAN(v) !== V.up(S.entity.pan)) return bad('This GSTIN contains PAN ' + V.gstinPAN(v) + ', not the PAN above'); return ok('Valid format. State: ' + V.gstinState(v)); } }) +
          (S.ids.gstins.length > 1 ? '<button type="button" class="btn ghost sm" data-act="gst-del" data-i="' + i + '">Remove</button>' : '') + '</div>' + verifyRow(key, 'GSTIN', 'gstin') + '</div>';
      }).join('') + '</div><button type="button" class="btn ghost sm" data-act="gst-add">+ Add another GSTIN (other state / branch)</button>';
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
    return '<h1>Address</h1><p class="lead">The address on your GST / incorporation records. We must be able to verify that you function from here.</p><div class="card"><div class="grid">' +
      fld('addr.l1', 'Address line 1 (building, street)', { req: true, auto: 'address-line1' }) + fld('addr.l2', 'Address line 2 (area, landmark)', { auto: 'address-line2' }) + '</div>' +
      '<div class="grid g3" style="margin-top:12px">' + fld('addr.city', 'City / district', { req: true }) + fld('addr.state', 'State / UT', { select: YS.STATES, req: true }) + fld('addr.pin', 'PIN code', { req: true, inputmode: 'numeric', max: 6, rule: function (v) { return V.isPIN(v) ? ok() : bad('6 digits'); } }) + '</div>' +
      '<h2>Premises</h2><div class="grid g2">' + fld('addr.premises', 'You operate from premises that are', { select: [{ v: 'owned', l: 'Owned' }, { v: 'rented', l: 'Rented / leased' }, { v: 'other', l: 'Other (family, co-working, etc.)' }], req: true }) + fld('addr.since', 'Operating from this address since (year)', { inputmode: 'numeric', max: 4 }) + '</div>' +
      '<div style="margin-top:12px">' + fld('addr.branches', 'Other places of business / godowns / branches', { area: true, help: 'Addresses, one per line. Leave blank if none.' }) + '</div></div>' +
      '<div class="note blue">We may visit or call to confirm that you operate from this address, as the Customs Brokers Licensing Regulations require us to check.</div>';
  }
  function cAddr() { var e = {}, a = S.addr; if (!a.l1) e['addr.l1'] = 'Required'; if (!a.city) e['addr.city'] = 'Required'; if (!a.state) e['addr.state'] = 'Required'; if (!V.isPIN(a.pin)) e['addr.pin'] = 'Enter a 6-digit PIN'; if (!a.premises) e['addr.premises'] = 'Required'; return e; }

  /* ---- step 4 ---- */
  function otpBlock(ch, label, valPath, rule) {
    var st = (S.verify || {})[ch] || {}, avail = SERVER.otp[ch === 'email' ? 'email' : 'sms'] || (ch === 'wa' && SERVER.otp.whatsapp);
    var chan = ch === 'mobile' ? (SERVER.otp.sms ? 'sms' : (SERVER.otp.whatsapp ? 'whatsapp' : '')) : 'email';
    var h = '';
    if (st.status === 'verified') h = '<div style="margin-top:6px">' + pill('verified') + ' <small style="color:var(--mute)">' + esc(st.to) + '</small></div>';
    else if (chan && SERVER.loaded) h = '<div class="row" style="margin-top:6px"><div>' + (UI.otp === ch ? '<input type="text" inputmode="numeric" maxlength="6" placeholder="6-digit code" data-otpcode="' + ch + '" style="margin:0">' : '<span class="hint info">We will send a 6-digit code' + (chan === 'whatsapp' ? ' on WhatsApp' : chan === 'sms' ? ' by SMS' : '') + '.</span>') + '</div>' +
      (UI.otp === ch ? '<button type="button" class="btn sm" data-act="otp-check" data-ch="' + ch + '" data-chan="' + chan + '">Confirm</button>' : '<button type="button" class="btn ghost sm" data-act="otp-send" data-ch="' + ch + '" data-chan="' + chan + '"' + (UI.busy === 'otp' + ch ? ' disabled' : '') + '>Send code</button>') + '</div>';
    else h = '<span class="hint info">Online code check is not switched on yet. We will confirm this by call or email.</span>';
    return h;
  }
  function rContact() {
    var E = SERVER.otp || {};
    return '<h1>Contact person</h1><p class="lead">The person who will send us shipment documents and receive our updates.</p><div class="card"><div class="grid g2">' +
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
  function newPerson() { var r = YS.personRoles(S); return { role: r[0], signatory: false, idType: '' }; }
  function ensurePeople() {
    if (!S.people.length) { var p = newPerson(); if (S.constitution === 'proprietorship' || S.constitution === 'individual') { p.name = S.entity.legalName || ''; p.pan = S.entity.pan || ''; p.signatory = true; p.designation = S.constitution === 'individual' ? 'Individual' : 'Proprietor'; p.mobile = S.contact.mobile || ''; p.email = S.contact.email || ''; } S.people.push(p); }
  }
  function rPeople() {
    ensurePeople(); var c = C(), single = S.constitution === 'proprietorship' || S.constitution === 'individual';
    var h = '<h1>' + esc(c.people || 'People') + '</h1><p class="lead">' + (single ? 'Your own identity details.' : 'List every ' + esc((c.person || 'person').toLowerCase()) + ' and anyone who will sign for the business with Customs or with us. Mark at least one as the authorised signatory.') + '</p>';
    h += S.people.map(function (p, i) {
      var P = 'people.' + i + '.', nd = YS.personNeedsId(S, p), roles = YS.personRoles(S);
      var it = YS.ID_TYPES.filter(function (x) { return x.id === p.idType; })[0];
      var a = '<div class="person"><h3><span>' + (single ? 'Your identity' : esc(p.name || (c.person || 'Person') + ' ' + (i + 1))) + '</span>' + (!single && S.people.length > 1 ? '<button type="button" class="btn ghost sm" data-act="p-del" data-i="' + i + '">Remove</button>' : '') + '</h3>';
      a += '<div class="grid g2">' + fld(P + 'name', 'Full name (as on PAN / ID)', { req: true }) + (single ? '' : fld(P + 'role', 'Role', { select: roles, req: true })) + '</div>';
      a += '<div class="grid g3" style="margin-top:10px">' + fld(P + 'pan', 'PAN', { up: true, max: 10, req: true, rule: function (v) { v = V.up(v); return V.isPAN(v) ? ok() : bad('10 characters'); } }) +
        ((c.din && /^(Director|Managing|Whole|Designated)/.test(p.role || '')) ? fld(P + 'din', c.din, { up: true, max: 8, rule: function (v) { return V.isDIN(v) ? ok() : bad('8 digits'); } }) : '') +
        fld(P + 'dob', 'Date of birth', { type: 'date' }) + fld(P + 'mobile', 'Mobile', { type: 'tel' }) + fld(P + 'email', 'Email', { type: 'email' }) + '</div>';
      a += '<div class="grid g3" style="margin-top:10px">' + fld(P + 'designation', 'Designation', {}) + '<div></div><div></div></div>';
      a += '<label class="chk"><input type="checkbox" data-bind-chk="' + P + 'signatory"' + (p.signatory ? ' checked' : '') + '><span>Authorised signatory (will sign Customs / appointment documents for the business)</span></label>';
      if (nd) {
        a += '<div class="grid g2" style="margin-top:6px">' + fld(P + 'idType', 'Identity document you will upload', { select: YS.ID_TYPES.filter(function (x) { return x.id === 'pan' || x.id === 'aadhaar'; }).map(function (x) { return { v: x.id, l: x.label }; }), req: true }) +
          (it && it.num ? fld(P + 'idNo', it.num, { up: true, req: !it.aadhaar, max: it.aadhaar ? 4 : 20, inputmode: it.aadhaar ? 'numeric' : null, help: it.aadhaar ? 'We do not collect the full Aadhaar number.' : '', rule: it.re ? function (v) { var f = { passport: V.isPassport, epic: V.isEPIC, dl: V.isDL, pan: V.isPAN, last4: V.isLast4 }[it.re]; return f(v) ? ok() : bad('Check the number format'); } : null }) : '<div></div>') + '</div>';
        if (it && it.aadhaar) a += '<div class="note blue">Aadhaar: upload a masked copy (first 8 digits hidden) using the Mask tool in the Documents step, ' + (SERVER.aadhaar ? 'or verify instantly with DigiLocker: <button type="button" class="btn ghost sm" data-act="digilocker" data-i="' + i + '">Verify Aadhaar via DigiLocker</button> ' + pill(((S.verify['aad' + i] || {}).status)) : 'or ask us to send a DigiLocker request.') + '</div>';
        if (it && it.id === 'pan') a += '<div class="note">PAN alone does not prove address. You will also upload an address proof.</div>';
      }
      if (SERVER.verify.pan || SERVER.aadhaar) a += '<div style="margin-top:8px"><b style="font-size:13.5px">Online verification</b> <small style="color:var(--mute)">' + (YS.isPrincipal(p) ? '(at least one director / partner / proprietor must be verified)' : '(required for this authorised signatory)') + '</small>' + verifyRow('pv' + i, 'PAN', 'pan') + (S.verify['aad' + i] && S.verify['aad' + i].status === 'verified' ? '<div>' + pill('verified') + ' Aadhaar via DigiLocker</div>' : '') + '</div>';
      return a + '</div>';
    }).join('');
    if (!single) h += '<button type="button" class="btn ghost" data-act="p-add">+ Add another ' + esc((c.person || 'person').toLowerCase()) + '</button>';
    return h;
  }
  function cPeople() {
    var e = {}; ensurePeople();
    S.people.forEach(function (p, i) {
      if (!(p.name || '').trim()) e['people.' + i + '.name'] = 'Required';
      if (!V.isPAN(p.pan)) e['people.' + i + '.pan'] = 'Enter a valid PAN';
      if (YS.personNeedsId(S, p)) {
        if (!p.idType) e['people.' + i + '.idType'] = 'Pick the document you will upload';
        else { var it = YS.ID_TYPES.filter(function (x) { return x.id === p.idType; })[0]; if (it && it.num && it.re) { var f = { passport: V.isPassport, epic: V.isEPIC, dl: V.isDL, pan: V.isPAN, last4: V.isLast4 }[it.re]; if (!f(p.idNo)) e['people.' + i + '.idNo'] = 'Check the number'; } }
      }
    });
    if (SERVER.verify.pan || SERVER.aadhaar) {
      var okp = function (i) { var v = S.verify || {}; return (v['pv' + i] && v['pv' + i].status === 'verified') || (v['aad' + i] && v['aad' + i].status === 'verified'); };
      var prin = [], first = -1; S.people.forEach(function (p, i) { if (YS.isPrincipal(p)) { prin.push(i); if (first < 0) first = i; } });
      if (prin.length && !prin.some(okp)) e['people.' + first + '.name'] = 'Please verify the PAN or Aadhaar of at least one ' + (C().person || 'director').toLowerCase() + ' using the Verify button.';
      S.people.forEach(function (p, i) { if (p.signatory && !YS.isPrincipal(p) && !okp(i)) e['people.' + i + '.name'] = 'This authorised signatory\'s PAN or Aadhaar must also be verified.'; });
    }
    if (!S.people.some(function (p) { return p.signatory; })) e['people.0.name'] = 'Mark at least one person as the authorised signatory.';
    return e;
  }

  /* ---- step 6 ---- */
  function rBank() {
    return '<h1>Bank details</h1><p class="lead">Used for refunds, drawback and payments. We check the account is real and in your name.</p><div class="card"><div class="grid g2">' +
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

  /* ---- step 7 ---- */
  function rDecl() {
    return '<h1>A few declarations</h1><p class="lead">Customs Brokers must ask these. An honest "yes" does not stop us working with you; it helps us do the right thing.</p><div class="card">' +
      YS.COMPLIANCE_Q.map(function (q) { var v = S.comp[q.id] || {}; return yesno('comp.' + q.id + '.a', q.q) + (v.a === 'yes' ? fld('comp.' + q.id + '.d', 'Please give details', { area: true, req: true }) : ''); }).join('') + '</div>';
  }
  function cDecl() { var e = {}; YS.COMPLIANCE_Q.forEach(function (q) { var v = S.comp[q.id] || {}; if (!v.a) e['comp.' + q.id + '.a'] = 'Please answer'; else if (v.a === 'yes' && !(v.d || '').trim()) e['comp.' + q.id + '.d'] = 'Give details'; }); return e; }

  /* ---- step 8 ---- */
  var ALLOWED = /\.(pdf|jpe?g|png|webp|heic|heif|docx?|xlsx?|csv|txt|zip)$/i;
  function rDocs() {
    var slots = allSlots(), groups = [], seen = {};
    slots.forEach(function (s) { if (!seen[s.group]) { seen[s.group] = []; groups.push(s.group); } seen[s.group].push(s); });
    var miss = missingDocs().length;
    var h = '<h1>Upload your documents</h1><p class="lead">PDF, JPEG, PNG and Word / Excel files are accepted (up to ' + CFG.limits.fileMB + ' MB each). Phone photos are fine if every corner is visible and the text is readable. Items marked <b>if applicable</b> can be skipped.</p>' +
      '<div class="note" id="docnote"><b>' + miss + '</b> required document' + (miss === 1 ? '' : 's') + ' still to upload.</div>' +
      '<div class="note red">Do not upload the full Aadhaar number. Use the <b>Mask</b> button on an Aadhaar image to hide the first 8 digits before it is uploaded.</div>';
    groups.forEach(function (g) {
      h += '<div class="slotgroup"><h2>' + esc(g) + '</h2>' + seen[g].map(function (s) {
        var fs = FILES[s.id] || [];
        return '<div class="slot' + (fs.length ? ' have' : (s.req === true && UI.showMissing ? ' miss' : '')) + '" data-slot="' + s.id + '"><div class="t"><b>' + esc(s.label) + '</b>' + (s.req === true ? '<span class="pill err">Required</span>' : s.req === 'if' ? '<span class="pill warn">If applicable</span>' : '<span class="pill info">Optional</span>') + '</div>' +
          (s.hint ? '<div class="h">' + esc(s.hint) + '</div>' : '') + (s.tpl ? '<div class="h">Need a format? Download: <a href="' + s.tpl.docx + '" download>Word</a> · <a href="' + s.tpl.pdf + '" download>PDF</a> (' + esc(s.tpl.label) + ')</div>' : '') + '<div class="files">' + fs.map(function (f, k) { return '<div class="file">' + (f.thumb ? '<img src="' + f.thumb + '" alt="">' : '') + '<span class="n">' + esc(f.name) + ' <small style="color:var(--mute)">' + V.humanSize(f.size) + '</small></span>' + (f.isImg ? '<button type="button" data-act="mask" data-s="' + s.id + '" data-k="' + k + '">Mask</button>' : '') + '<button type="button" data-act="rm" data-s="' + s.id + '" data-k="' + k + '">Remove</button></div>'; }).join('') + '</div>' +
          '<label class="drop" data-drop="' + s.id + '">' + (fs.length ? '+ Add another file' : 'Choose file or drop here') + '<input type="file" data-up-slot="' + s.id + '" accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip,image/*" ' + ((s.multi || true) ? 'multiple' : '') + '></label></div>';
      }).join('') + '</div>';
    });
    return h + '<p class="hint info" style="margin-top:12px">Total uploaded: ' + V.humanSize(totalBytes()) + ' of ' + CFG.limits.totalMB + ' MB allowed.</p>';
  }
  function cDocs() { var e = {}, m = missingDocs(); UI.showMissing = true; if (m.length) e.docs = m.length + ' required document' + (m.length === 1 ? ' is' : 's are') + ' missing: ' + m.slice(0, 4).map(function (s) { return s.label.split(' - ')[0]; }).join(', ') + (m.length > 4 ? '...' : ''); if (totalBytes() > CFG.limits.totalMB * 1048576) e.docs = 'Total size is over ' + CFG.limits.totalMB + ' MB. Please compress some files.'; return e; }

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
          var im = await imgFromBlob(f);
          var needs = f.size > 1.8 * 1048576 || !/jpe?g|png/i.test(f.type) || Math.max(im.naturalWidth, im.naturalHeight) > 2600;
          var blob = needs ? await toJpeg(im, 2400, 0.86) : f;
          rec.bytes = new Uint8Array(await blob.arrayBuffer()); rec.type = needs ? 'image/jpeg' : f.type; rec.name = needs ? f.name.replace(/\.\w+$/, '') + '.jpg' : f.name; rec.size = rec.bytes.length; rec.isImg = true;
          rec.thumb = URL.createObjectURL(new Blob([rec.bytes], { type: rec.type }));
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
    m.innerHTML = '<div class="box"><p style="margin:0 0 8px"><b>Hide the sensitive part.</b> Drag with your finger or mouse to draw black boxes over the first 8 digits of the Aadhaar number (and anything else you want to hide). Then save.</p><canvas id="mc"></canvas><div class="row" style="margin-top:10px"><button class="btn ghost sm" id="mu">Undo last box</button><button class="btn ghost sm" id="mx">Cancel</button><button class="btn sm" id="ms">Save masked copy</button></div></div>';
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
    $('#ms', m).onclick = function () { cv.toBlob(function (b) { b.arrayBuffer().then(function (ab) { rec.bytes = new Uint8Array(ab); rec.type = 'image/jpeg'; rec.size = rec.bytes.length; rec.masked = true; rec.name = rec.name.replace(/\.\w+$/, '') + '-masked.jpg'; rec.thumb = URL.createObjectURL(b); m.remove(); render(true); }); }, 'image/jpeg', 0.9); };
  }

  /* ---- step 9 ---- */
  function rReview() {
    var E = S.entity, miss = missingDocs(), cc = V.crossChecks({ pan: E.pan, iec: E.iec, gstins: (S.ids.gstins || []).map(function (g) { return g.no; }) });
    var vr = function (k) { var v = S.verify[k]; return v && v.status === 'verified' ? ' ' + pill('verified') : ''; };
    var X = esc;
    var rows = [['Business type', X(C().label || '') + ' (' + (S.role === 'both' ? 'import and export' : S.role) + ')'], ['Name', X(E.legalName) + (E.tradeName ? ' (' + X(E.tradeName) + ')' : '')], [C().reg || 'Registration no.', X(E.regNo || '-')], ['PAN', X(E.pan) + vr('pan')], ['IEC', X(E.iec) + vr('iec')], ['GSTIN', S.ids.gstRegistered === 'yes' ? S.ids.gstins.map(function (g, i) { return X(g.no) + vr('gst' + i); }).join(', ') : 'Not registered'], ['Address', X(addrLine())], ['Contact', X(S.contact.name) + ', ' + X(S.contact.email) + vr('email') + ', ' + X(S.contact.mobile) + vr('mobile')], ['People', S.people.map(function (p) { return X(p.name) + (p.signatory ? ' (signatory)' : ''); }).join('; ')], ['Documents', allSlots().reduce(function (n, s) { return n + fileCount(s.id); }, 0) + ' files, ' + V.humanSize(totalBytes())]];
    var h = '<h1>Review and submit</h1><p class="lead">Check everything. After you submit, you can download one PDF with all documents and a covering letter to sign and send to us.</p><div class="card"><table class="sum">' + rows.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td>' + r[1] + '</td></tr>'; }).join('') + '</table></div>';
    cc.forEach(function (x) { h += '<div class="note' + (x.level === 'error' ? ' red' : '') + '">' + esc(x.msg) + '</div>'; });
    if (miss.length) h += '<div class="note red"><b>' + miss.length + ' required document' + (miss.length === 1 ? '' : 's') + ' missing.</b> Go back to the Documents step.</div>';
    h += '<div class="card">' +
      '<label class="chk"><input type="checkbox" data-bind-chk="consent.true"' + (S.consent.true ? ' checked' : '') + '><span>I confirm the information and documents are true and correct, and I am authorised to share them for this business.</span></label>' +
      '<label class="chk"><input type="checkbox" data-bind-chk="consent.verify"' + (S.consent.verify ? ' checked' : '') + '><span>I authorise ' + esc(CFG.company.name) + ' to verify these details and documents with the issuing authorities, GST / DGFT / ICEGATE / MCA systems and our bank, and to store them for compliance and records.</span></label>' +
      '<label class="chk"><input type="checkbox" data-bind-chk="consent.appoint"' + (S.consent.appoint ? ' checked' : '') + '><span>I understand a signed authorisation letter on our letterhead is required, and I will sign and courier the printed KYC pack to ' + esc(CFG.company.name) + '.</span></label>' +
      (CFG.company.termsUrl ? '<label class="chk"><input type="checkbox" data-bind-chk="consent.terms"' + (S.consent.terms ? ' checked' : '') + '><span>I accept the <a href="' + esc(CFG.company.termsUrl) + '" target="_blank" rel="noopener">terms of business</a>.</span></label>' : '') +
      '<div class="hp"><label>Leave this empty <input type="text" tabindex="-1" autocomplete="off" data-bind="hp"></label></div>' +
      (SERVER.turnstile ? '<div id="ts" style="margin-top:10px"></div>' : '') + '</div><div id="subinfo"></div>';
    return h;
  }
  function cReview() { var e = {}; if (!S.consent.true || !S.consent.verify || !S.consent.appoint || (CFG.company.termsUrl && !S.consent.terms)) e.consent = 'Please tick all the confirmations.'; if (missingDocs().length) e.docs = 'Required documents are missing.'; return e; }

  /* ---------------- render / nav ---------------- */
  function render(keepScroll) {
    var st = STEPS[S.step];
    var prog = '<div class="prog">' + STEPS.map(function (s, i) { return '<i class="' + (i < S.step ? 'on' : i === S.step ? 'cur' : '') + '"></i>'; }).join('') + '</div><p class="stepname">Step ' + (S.step + 1) + ' of ' + STEPS.length + ' &middot; ' + esc(st.name) + '</p>';
    RULES = {};
    app.innerHTML = prog + st.render() + '<div id="errbox"></div>';
    $('#navbar').hidden = false; $('#back').style.visibility = S.step ? 'visible' : 'hidden';
    $('#next').textContent = S.step === STEPS.length - 1 ? 'Submit' : 'Continue';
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
    if (c) { set(c, t.checked); if (/signatory$/.test(c)) render(true); return; }
    if (u && t.files) { addFiles(u, t.files); t.value = ''; return; }
    if (p && t.tagName === 'SELECT') { set(p, t.value); if (/people\.\d+\.(idType)$/.test(p) || /people\.\d+\.role$/.test(p) || /addr\.premises$/.test(p)) render(true); }
  });
  app.addEventListener('click', function (e) {
    var t = e.target.closest('[data-pick],[data-chip],[data-act],[data-verify]'); if (!t) return;
    if (t.dataset.pick) { var k = t.dataset.pick; if (k === 'constitution' && S.constitution && S.constitution !== t.dataset.val) { S.people = []; S.verify = {}; } set(k, t.dataset.val); if (k === 'constitution') S.constitutionLabel = C().label; render(true); return; }
    if (t.dataset.chip) { var p = t.dataset.chip, v = t.dataset.val; if (t.dataset.multi === '1') { var a = (get(p) || []).slice(), i = a.indexOf(v); if (i >= 0) a.splice(i, 1); else a.push(v); set(p, a); t.classList.toggle('sel'); } else { set(p, v); if (t.dataset.rerender) render(true); else { Array.prototype.forEach.call(t.parentNode.children, function (c) { c.classList.remove('sel'); }); t.classList.add('sel'); } } delete UI.errors[p]; return; }
    if (t.dataset.verify) { return runVerify(t.dataset.verify, t.dataset.vtype); }
    var act = t.dataset.act, i2 = +t.dataset.i;
    if (act === 'gst-add') { S.ids.gstins.push({ no: '' }); save(); render(true); }
    else if (act === 'gst-del') { S.ids.gstins.splice(i2, 1); S.verify = Object.assign({}, S.verify); save(); render(true); }
    else if (act === 'p-add') { S.people.push(newPerson()); save(); render(true); }
    else if (act === 'p-del') { S.people.splice(i2, 1); save(); render(true); }
    else if (act === 'rm') { var a2 = FILES[t.dataset.s]; a2.splice(+t.dataset.k, 1); render(true); }
    else if (act === 'mask') maskTool(t.dataset.s, +t.dataset.k);
    else if (act === 'otp-send') sendOtp(t.dataset.ch, t.dataset.chan);
    else if (act === 'otp-check') checkOtp(t.dataset.ch, t.dataset.chan);
    else if (act === 'digilocker') digilocker(i2);
  });
  app.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('chip')) { e.preventDefault(); e.target.click(); } });
  ['dragover', 'dragleave', 'drop'].forEach(function (ev) { app.addEventListener(ev, function (e) { var d = e.target.closest('[data-drop]'); if (!d) return; e.preventDefault(); if (ev === 'dragover') d.classList.add('over'); else d.classList.remove('over'); if (ev === 'drop' && e.dataTransfer) addFiles(d.dataset.drop, e.dataTransfer.files); }); });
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
  async function submit() {
    var btn = $('#next'), info = $('#subinfo'); btn.disabled = true; btn.textContent = 'Preparing...';
    try {
      S.constitutionLabel = C().label; S.addrLine = addrLine(); S.gstins = (S.ids.gstins || []).map(function (g) { return g.no; }).filter(Boolean);
      var files = []; allSlots().forEach(function (s) { (FILES[s.id] || []).forEach(function (f) { files.push({ slotId: s.id, slotLabel: s.label.split(' (optional')[0], name: f.name, type: f.type, bytes: f.bytes }); }); });
      info.innerHTML = '<div class="note blue">Building your KYC pack...</div>';
      var pack = await YP.buildPack(S, files, CFG);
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
      else { btn.disabled = false; btn.textContent = 'Submit'; info.innerHTML = '<div class="note red"><b>We could not send your submission.</b> ' + esc((res && res.message) || 'Please check your internet and try again.') + '<br><br><button class="btn ghost sm" id="dlfallback">Download the KYC pack PDF</button> and email it with your documents to <a href="mailto:' + esc(CFG.company.email) + '">' + esc(CFG.company.email) + '</a> if this keeps happening.</div>'; $('#dlfallback').onclick = function () { download(pack.bytes, S.ref + '-KYC-pack.pdf'); }; }
    } catch (err) {
      btn.disabled = false; btn.textContent = 'Submit'; info.innerHTML = '<div class="note red">Something went wrong while preparing the pack: ' + esc(err && err.message) + '. One of your files may be damaged or password-protected. Re-upload it as a fresh PDF or photo.</div>';
    }
  }
  function download(bytes, name) { var u = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 5000); }
  function renderDone(res) {
    $('#navbar').hidden = true; window.scrollTo(0, 0);
    var co = CFG.company, p = LAST.pack, emailed = res.emailed !== false;
    app.innerHTML = '<div class="done"><div class="prog">' + STEPS.map(function () { return '<i class="on"></i>'; }).join('') + '</div><h1>Thank you. Your KYC has been received.</h1><p class="lead">Reference <b>' + esc(S.ref) + '</b>. ' + (emailed ? 'We have received your details and documents by email, and our team will review them.' : 'Your details were saved. Our team will review them.') + '</p>' +
      '<div class="card"><h2 style="margin-top:0">One last step: send us the signed originals</h2><p>Customs rules need your authorisation and signed documents on paper. Everything is ready in one PDF:</p>' +
      '<p><button class="btn sun" id="dlpack">Download KYC pack (' + p.pageCount + ' pages, PDF)</button></p>' +
      '<ol class="steps"><li>Print the PDF. Print <b>page 1 (the covering letter) on your company letterhead</b>. The top of that page is left empty for it.</li><li>Sign the covering letter and put your company seal on it.</li><li>Sign (and stamp, for companies) the box at the bottom of <b>every document page</b>: it says <i>self-attested true copy</i>.</li><li>Courier the set to:<br><b>' + esc(co.courierTo) + '</b><br>' + esc(co.phone) + '. Quote reference <b>' + esc(S.ref) + '</b>.</li></ol>' +
      (p.notEmbedded.length ? '<div class="note"><b>' + p.notEmbedded.length + ' file' + (p.notEmbedded.length === 1 ? '' : 's') + ' could not be placed in the PDF</b> (' + p.notEmbedded.map(function (f) { return esc(f.name); }).join(', ') + '). We already have ' + (p.notEmbedded.length === 1 ? 'it' : 'them') + ' by email. Please print and attest ' + (p.notEmbedded.length === 1 ? 'it' : 'them') + ' separately.</div>' : '') +
      '</div><div class="card"><h2 style="margin-top:0">Want to start another form?</h2><button class="btn ghost" id="again">Start a new onboarding</button></div></div>';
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
    var logo = $('#logo'); if (CFG.company.logoUrl) { logo.onload = function () { logo.style.display = 'block'; $('#word').style.display = 'none'; }; logo.src = CFG.company.logoUrl; }
    load(); if (S.submitted || S.step >= STEPS.length) S = blank();
    render();
    api('/config').then(function (r) { if (r && r.ok) { SERVER.loaded = true; SERVER.otp = r.otp || {}; SERVER.verify = r.verify || {}; SERVER.aadhaar = !!r.aadhaar; SERVER.turnstile = r.turnstileSiteKey || ''; if (SERVER.turnstile) { var s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js'; s.async = true; document.head.appendChild(s); } render(true); } });
  }
})();
