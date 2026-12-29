/* BIS checker by HSN: page logic for bis-checker.html. Look-up rules are in bis-rules.js, data in bis-data.json.
   The tariff lines come from hsn-data.json, the same file the HSN code finder uses. */
(function () {
  'use strict';
  var root = document.getElementById('bz-root'); if (!root || !window.BIS) return;
  var B = window.BIS, day = B.day, RANK = B.RANK, verdict = B.verdict;
  var $ = function (i) { return document.getElementById(i); };
  function E(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var WA = 'https://wa.me/message/E6TS54HPVZHVH1';
  var P = [], O = {}, T = [], TP = [], TM = {}, UPD = '', SL = {}, NB = 0;
  var S = { q: '', code: '', id: '', ok: '', list: null, near: false, more: null, tar: null, flt: '' };
  function dm(v) { return v.slice(8, 10) + '/' + v.slice(5, 7) + '/' + v.slice(0, 4); }
  function fmt(c) { return c.length > 6 ? c.slice(0, 4) + ' ' + c.slice(4, 6) + ' ' + c.slice(6) : c.length > 4 ? c.slice(0, 4) + ' ' + c.slice(4) : c; }
  function link(u, t) { return /^https?:\/\//.test(u || '') ? '<a href="' + E(u) + '" target="_blank" rel="noopener">' + E(t) + '</a>' : E(t); }
  function low(s) { return s.charAt(0).toLowerCase() + s.slice(1); }
  var n0 = new Date(), iso = n0.getFullYear() + '-' + ('0' + (n0.getMonth() + 1)).slice(-2) + '-' + ('0' + n0.getDate()).slice(-2);
  $('bz-d').value = iso; $('bz-d').min = iso;
  function spell() { $('bz-dl').textContent = dm($('bz-d').value || iso); } // the box shows the date the browser's way, so spell it day first
  spell(); $('bz-d').addEventListener('change', spell);

  /* other permissions that often travel with a code: not BIS */
  var OTH = [[/^8471(30|41|49|50)/, 'dgft-it-hardware-import', 'Laptops, tablets, all-in-one PCs, small computers and servers also need a DGFT import authorisation'], [/^85(17|18|25|26|27|28)|^8471|^9503|^91/, 'wpc-eta', 'Anything with Wi-Fi, Bluetooth or another radio part needs a WPC equipment approval'], [/^8517/, 'tec-mtcte', 'Telecom equipment may need a TEC certificate'], [/^8541(42|43)/, 'almm-solar', 'Solar projects may accept only models on the Government’s approved list (ALMM)'], [/^(8471|8517|8528|8415|8418|8450|8443|8525|8527|8516|8508|8509)/, 'epr-ewaste', 'Importers of listed electrical goods register as producers under the e-waste rules'], [/^(8471|8517|8528|8443|8525)/, 'dgft-used-electronics', 'Used or refurbished units also need a DGFT authorisation']];
  var PAP = {
    I: ['Copy of the factory’s BIS licence (CM/L number), covering your exact grade, size or model', 'Same day check of the licence on the BIS Care app', 'ISI mark, IS number and licence number on the goods or pack before shipment', 'Maker’s test certificate for the batch', 'Licence number and maker’s name on the bill of entry'],
    II: ['BIS registration certificate (R-number) for the exact brand, model and factory', 'Same day check of the R-number at crsbis.in', 'Standard Mark with IS number and R-number on the goods before shipment', 'Model list or test report that shows your model', 'R-number on the bill of entry'],
    X: ['Factory’s BIS licence under Scheme X for the exact type and rating', 'Standard Mark on the goods before shipment', 'Test report and technical details', 'Licence number on the bill of entry'],
    other: ['The approval named in the rule, in the name it requires', 'Technical data sheet or catalogue', 'Bill of entry details that match the approval']
  };
  var KN = { export: 'Export goods', shipped_before: 'Already shipped', po_before: 'Already ordered', old_stock: 'Old stock', rnd: 'R&D', oem_input: 'Input or part', msme_micro: 'Micro maker', msme_small: 'Small maker', quantity: 'Size or quantity', purpose: 'By purpose', other: 'Other relief' };
  var SCH = { I: 'ISI mark licence (Scheme I)', II: 'Registration (Scheme II)', X: 'Machinery licence (Scheme X)', other: 'Not a BIS licence' };

  function lab(v, p) { return v.k === 'need' ? (p.peso ? 'PESO approval' : 'BIS needed') : v.k === 'from' ? 'From ' + p.fr : v.k === 'pause' ? 'Paused to ' + p.un : v.k === 'defer' ? (p.fr ? 'Free until ' + p.fr : 'Put off') : v.k === 'court' ? 'Court case' : 'Order withdrawn'; }
  function inTariff(c) { return T.some(function (r) { return r[0].indexOf(c) === 0; }); }
  function item(c) {
    var t = TM[c], d = '', s = '';
    if (t) { d = t[1]; s = TP[t[2]] || ''; } else { var k = null; T.some(function (r) { if (r[0].indexOf(c) === 0) { k = r; return true; } }); if (k) d = (TP[k[2]] || '').split(' - ')[0].split(' › ')[0]; }
    return '<div class="item"><b>' + fmt(c) + '</b><span data-notr>' + E(d.length > 190 ? d.slice(0, 190) + '…' : d) + (s ? '<br><small class="muted">' + E(s.length > 190 ? s.slice(0, 190) + '…' : s) + '</small>' : '') + '</span></div>';
  }
  function fits(p, c) { var r = null; if (c) p.h.some(function (h) { if (h[0].indexOf(c) === 0 || c.indexOf(h[0]) === 0) { r = h; return true; } }); return r; }

  function roleBox(o, p, t) {
    if (o.sc === 'other' || p.peso) return '';
    if (t === 'sez') return '<div class="role"><b>SEZ unit or developer:</b> no BIS for goods used in the zone for authorised operations (DGFT Notification 20/2026-27, 02/06/2026). It applies when the goods, or products made from them, go to the Indian market.</div>';
    if (t === 'aa') return o.aa ? '<div class="role"><b>Advance Authorisation or EOU:</b> free of this order for inputs used in physical exports. For an authorisation, DGFT must first write the exemption on it and the goods must come in before the export. Leftovers cannot be sold in India (trade policy para 2.03).</div>' : '<div class="role"><b>Advance Authorisation or EOU:</b> no relief. The ministry behind this order is not on the trade policy’s list (Appendix 2Y), so BIS applies to your inputs too.</div>';
    if (t === 'rnd') { var r = o.ex.filter(function (e) { return e.k === 'rnd' && e.s === 'open'; }); return '<div class="role"><b>R&amp;D samples:</b> ' + (r.length ? r.map(function (e) { return E(e.t) + (e.r ? ' <small class="muted">(' + E(e.r) + ')</small>' : ''); }).join(' ') : 'this order has no R&amp;D relief that is open today.') + '</div>'; }
    return '';
  }
  function headline(o, p, v, t) {
    if (v.k === 'need' && !p.peso && o.sc !== 'other') {
      if (t === 'sez') return { k: v.k, c: 'free', h: 'No BIS inside the SEZ', w: 'The order covers this product, but an SEZ unit or developer may import it without BIS for authorised work in the zone.' };
      if (t === 'aa' && o.aa) return { k: v.k, c: 'from', h: 'BIS can be waived for export inputs', w: 'The order covers this product. The waiver below works only if you meet every condition in it.' };
    }
    return v;
  }
  function li(e, no) { return '<li' + (no ? ' class="no"' : '') + '><b>' + E(KN[e.k] || 'Relief') + ':</b> ' + E(e.t) + (e.r ? ' <small>(' + E(e.r) + ')</small>' : '') + '</li>'; }
  function ul(a, no) { return '<ul>' + a.map(function (e) { return li(e, no); }).join('') + '</ul>'; }

  function answer(p, A, ld, t, c) {
    var o = O[p.o], v = headline(o, p, verdict(p, A, ld), t), hc = fits(p, c);
    var pick = function (f) { return o.ex.filter(f); };
    var past = function (e) { return e.s === 'open' && e.to && day(e.to) < A; }; // relief that ends before the goods land
    var live = pick(function (e) { return e.s === 'open' && !past(e); }), mk = pick(function (e) { return e.s === 'maker' || e.s === 'stock' || e.s === 'export'; }), cl = pick(function (e) { return e.s === 'closed' || past(e); }), nt = pick(function (e) { return e.s === 'note'; });
    var how = hc ? { o: 'The order itself prints this code for the product.', f: 'An official list from the ministry or DGFT links this code to the product.', y: 'The order prints no code for this product. We matched it by reading the tariff, so check it with your broker.' }[hc[2]] + (hc[1] ? '' : ' The code holds other goods too, so the product decides.') : '';
    var need = v.k === 'need' || v.k === 'from' || v.k === 'court', H = '';
    H += '<article class="ans ' + v.c + '"><h2>' + E(v.h) + '</h2><p class="why">' + E(v.w) + '</p>' +
      '<div class="ask"><b>' + E(p.q) + '</b><p>If yes, this answer is yours. ' + (S.ok === 'n' ? '' : 'If not, pick another product or choose “None of these”.') + '</p>' + (p.x.length ? '<p class="muted">Not covered: ' + E(p.x.join('; ')) + '.</p>' : '') + '</div>' +
      '<dl class="facts"><div><dt>Product</dt><dd>' + E(p.n) + '</dd></div><div><dt>Indian Standard</dt><dd>' + E(p.is) + '</dd></div><div><dt>Kind of BIS</dt><dd>' + E(SCH[o.sc] || o.sc) + '</dd></div><div><dt>' + (v.k === 'from' || (v.k === 'defer' && p.fr) ? 'Starts' : p.st === 'in_force' ? 'In force from' : 'Had applied from') + '</dt><dd>' + E(p.fr || (p.st === 'rescinded' ? 'Never started, or see the order' : 'See the order')) + '</dd></div></dl></article>';
    if (p.nt && v.w.indexOf(p.nt) < 0) H += '<div class="sec"><h3>What to know about this product</h3><p>' + E(p.nt) + '</p></div>';
    H += '<div class="sec"><h3>Can you import it without BIS?</h3>';
    if (v.k === 'free') H += '<p>Nothing to claim: the order is withdrawn. Keep the withdrawal order in your file in case the port asks.</p>';
    else {
      H += roleBox(o, p, t) + (live.length ? '<p class="muted" style="margin-bottom:10px">Relief written into this order and open today. Use one only if you fit its words exactly.</p>' + ul(live) : '<p>We found no relief in this order that is open to an ordinary importer today.</p>');
      if (nt.length) H += '<div style="margin-top:12px">' + ul(nt, 1) + '</div>';
    }
    if (mk.length && v.k !== 'free') H += '<details><summary>Relief that does not help a normal import (' + mk.length + ')</summary><div>' + ul(mk, 1) + '</div></details>';
    if (cl.length && v.k !== 'free') H += '<details><summary>Relief that has ended, or ends before your goods land (' + cl.length + ')</summary><div>' + ul(cl, 1) + '</div></details>';
    H += '</div>';
    if (need) H += '<div class="sec"><h3>Papers to hold before you ship</h3><ul>' + (p.peso ? PAP.other : PAP[o.sc] || PAP.other).map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></div>';
    H += '<div class="sec"><h3>Where this comes from</h3><p>' + link(o.u, o.t) + '<br>' + E(o.m) + ', ' + E(o.so) + (o.d ? ' of ' + E(o.d) : '') + '. Checked on ' + E(UPD) + '. ' + (SL[o.id] ? '<a href="/bis/' + SL[o.id] + '">Everything under this order</a>' : '') + '</p>' + (how ? '<p style="margin-top:8px">' + how + '</p>' : '') +
      '<details><summary>History of the order' + (o.am.length ? ' (' + o.am.length + ' change' + (o.am.length > 1 ? 's' : '') + ')' : '') + '</summary><div>' + (o.ch ? '<p style="margin-bottom:12px">' + E(o.ch) + '</p>' : '') + '<div class="tl">' + (o.am.map(function (a) { return '<b>' + E(a.d) + '</b><span>' + link(a.u, a.so || 'Change') + ': ' + E(a.e) + '</span>'; }).join('') || (o.ch ? '' : '<span>No changes found.</span>')) + '</div></div></details>' +
      '<details><summary>All HSN codes for this product (' + p.h.length + ')</summary><div><p data-notr>' + p.h.map(function (h) { return '<button type="button" class="lk" data-q="' + h[0] + '">' + fmt(h[0]) + '</button>'; }).join(' ') + '</p>' + (p.hn ? '<p class="muted" style="margin-top:8px">' + E(p.hn) + '</p>' : '') + '</div></details></div>';
    return H;
  }
  function others(c) {
    var l = OTH.filter(function (x) { return c && x[0].test(c) && O[x[1]]; });
    return l.length ? '<div class="sec"><h3>Not BIS, but customs may ask for it</h3><ul>' + l.map(function (x) { return '<li>' + link(O[x[1]].u, x[2]) + '.</li>'; }).join('') + '</ul></div>' : '';
  }
  function acts(c) {
    return '<div class="acts"><button type="button" class="y" data-act="print">Print or save as PDF</button><button type="button" data-act="copy">Copy link to this answer</button><a class="btn g" href="' + WA + '" target="_blank" rel="noopener">Ask our customs team</a>' +
      (c && c.length === 8 ? '<a class="btn" href="/customs-duty-calculator#hs=' + c + '">Duty on ' + fmt(c) + '</a>' : '') + '<a class="btn" href="/hsn-code-finder">HSN Code Finder</a><a class="btn" href="/trade-notifications?q=BIS">BIS notices</a></div><p class="muted" id="bz-msg" role="status"></p>';
  }
  function topicBox(tp) {
    return tp ? '<div class="topic"><h3>' + E(tp.t) + '</h3><p>' + E(tp.b) + '</p><p class="muted">Read in: ' + tp.l.map(function (x) { return link(x[0], x[1]); }).join(', ') + '. Checked on ' + E(UPD) + '.</p></div>' : '';
  }
  function opt(r) { return '<button type="button" class="opt ' + r.v.c + '" data-id="' + E(r.p.id) + '" aria-pressed="' + (S.id === r.p.id) + '"><b>' + E(r.p.n) + '</b><i><span class="dot"></span>' + E(lab(r.v, r.p)) + '</i></button>'; }
  var NAMED = 'This is what we read in the orders for the name you typed. It is a search result, not an exemption issued by the Government.';
  function none(c, A, ld, said, tp) {
    var H = '';
    if (c && !inTariff(c)) return '<article class="ans none"><h2>This code is not in the tariff</h2><p class="why">Check the digits. We have the Indian customs tariff with ' + T.length.toLocaleString('en-IN') + ' lines, and ' + fmt(c) + ' is not one of them. You can also search by product name.</p></article>' + acts('');
    if (!c && !said) return (tp ? '<article class="ans none"><h2>' + E(tp.h) + '</h2><p class="why">' + E(NAMED) + '</p></article>' + topicBox(tp) : '<article class="ans none"><h2>These words match no listed product</h2><p class="why">That does not mean BIS is not needed. Try a simpler word, or type the 4, 6 or 8 digit HSN code for a surer look-up.</p></article>') + acts('');
    var near = c ? P.filter(function (p) { return p.h.some(function (h) { return h[0].slice(0, 4) === c.slice(0, 4); }); }).map(function (p) { return { p: p, v: verdict(p, A, ld) }; }).sort(function (a, b) { return RANK[a.v.k] - RANK[b.v.k]; }) : [];
    var hv = near.filter(function (r) { return r.v.k !== 'free'; }).slice(0, 8), wd = near.filter(function (r) { return r.v.k === 'free'; });
    H += '<article class="ans none"><h2>No BIS order found' + (said ? ' for your product' : '') + '</h2><p class="why">' + (said ? 'You told us that none of the listed products' + (c ? ' on ' + fmt(c) : '') + ' is yours, so we have no order to show you.' + (c ? '' : ' Look it up by HSN code as well before you rely on this.') : 'We compared ' + fmt(c) + ' with the ' + NB + ' BIS orders we hold and found none that names or fits this code.') + ' That is our search result, not an exemption issued by the Government.</p></article>' + topicBox(tp);
    H += '<div class="sec"><h3>Before you ship</h3><ul>' + (/^8[45]|^90/.test(c || '') && !tp ? '<li>Check the parts inside and any sent loose. Motors, power supplies, cables, batteries and compressors can fall under their own orders.</li>' : '') + '<li>Check the product, not only the code. An order applies to the goods it describes, whichever code is on the invoice.</li><li>If the port may question it, get a written reply. Ask BIS whether the product is inside a standard, and the ministry whether its order applies.</li></ul></div>';
    if (wd.length && !tp) H += '<div class="sec"><h3>An older order you may still hear about</h3><p>' + E(wd[0].p.n) + ': ' + E(wd[0].p.nt) + ' ' + link(O[wd[0].p.o].u, O[wd[0].p.o].so) + '</p></div>';
    if (hv.length) H += '<div class="sec"><h3>Other goods under heading ' + c.slice(0, 4) + ' that have an order</h3><p class="muted" style="margin-bottom:10px">These are not on your code. Look at them only if your goods could be one of them.</p><div class="hit">' + hv.map(opt).join('') + '</div></div>';
    return H + others(c) + acts(c);
  }
  function tarList() { return S.tar && S.tar.length ? '<div class="sec"><h3>Tariff lines with these words</h3><div class="hit">' + S.tar.map(function (r) { return '<button type="button" class="opt" data-q="' + r[0] + '"><b data-notr>' + fmt(r[0]) + '</b><span class="muted" data-notr>' + E(r[1]) + '</span></button>'; }).join('') + '</div></div>' : ''; }

  /* the sheet that prints: one answer on one page. CargoKit's header and footer come from yam-print.js */
  function sheet(p, A, ld, t, c, h, w) {
    var k = 'none', rows, o;
    if (p) {
      o = O[p.o]; var v = headline(o, p, verdict(p, A, ld), t); k = v.c; h = v.h;
      rows = [['Product', p.n], ['HSN code', c ? fmt(c) + (TM[c] ? ', ' + TM[c][1] : '') : p.h.slice(0, 6).map(function (x) { return fmt(x[0]); }).join(', ')], ['Goods land on', ld], ['What it means', v.w], ['This is your answer if', 'you can say yes to: ' + p.q], ['Indian Standard', p.is], ['Kind of BIS', SCH[o.sc] || o.sc], ['Order', o.t + ', ' + o.so + (o.d ? ' of ' + o.d : '')], ['Relief open today', o.ex.filter(function (e) { return e.s === 'open' && !(e.to && day(e.to) < A); }).map(function (e) { return e.t; }).slice(0, 3).join(' ') || 'None found for an ordinary importer'], ['Official source', o.u]];
      if (v.k === 'need' || v.k === 'from' || v.k === 'court') rows.push(['Papers to hold', (p.peso ? PAP.other : PAP[o.sc] || PAP.other).join('. ') + '.']);
    } else rows = [['You looked up', c ? fmt(c) + (TM[c] ? ', ' + TM[c][1] : '') : S.q], ['Goods land on', ld], ['What it means', w]];
    rows.push(['Checked on', UPD]);
    $('bz-sheet').className = 'sheet ' + k;
    $('bz-sheet').innerHTML = '<h2>' + E(h) + '</h2><table><tbody>' + rows.map(function (r) { return '<tr><td>' + E(r[0]) + '</td><td>' + E(r[1]) + '</td></tr>'; }).join('') + '</tbody></table><p>Guidance only, not an official ruling. Confirm with BIS, the ministry that issued the order or your customs broker before you order or ship.</p>';
  }

  function render() {
    var ld = dm($('bz-d').value || iso), A = day(ld), t = $('bz-t').value, c = S.code, out = $('bz-out');
    var list = S.list ? S.list : c ? B.byCode(P, c) : [];
    var rows = list.map(function (p) { return { p: p, v: verdict(p, A, ld) }; });
    if (!S.near) rows.sort(function (a, b) { return RANK[a.v.k] - RANK[b.v.k] || (a.p.h.length - b.p.h.length); });
    var live = rows.filter(function (r) { return r.v.k !== 'free'; }), tp = S.title ? null : B.topic(c ? '' : S.q, c);
    var head = c ? item(c) : '<div class="item"><b>' + E(S.title || S.q) + '</b><span>' + (rows.length ? rows.length + (S.near ? ' close match' + (rows.length > 1 ? 'es' : '') : ' listed product' + (rows.length > 1 ? 's' : '')) : '') + '</span></div>';
    share();
    if (!rows.length || S.ok === 'none') {
      out.innerHTML = head + none(c, A, ld, S.ok === 'none', tp) + (S.ok === 'none' ? '<p style="margin-top:18px"><button type="button" data-back="1">Back to the product list</button></p>' : '') + tarList();
      var bad = c && !inTariff(c);
      sheet(null, A, ld, t, c, bad ? 'This code is not in the tariff' : !c && tp ? tp.h : 'No BIS order found', bad ? 'Check the digits of the code.' : 'None of the ' + NB + ' BIS orders we hold names or fits it. This is a search result, not an exemption issued by the Government.' + (tp ? ' ' + tp.b : ''));
      return;
    }
    var p = null; if (S.id) p = P.filter(function (x) { return x.id === S.id; })[0] || null;
    if (!p && rows.length === 1 && !tp && (c ? (fits(rows[0].p, c) || [])[1] : !S.near && !(S.more && S.more.length))) { p = rows[0].p; S.id = p.id; }
    var cnt = {}; live.forEach(function (r) { var l = lab(r.v, r.p); cnt[l] = (cnt[l] || 0) + 1; });
    var sum = live.length ? Object.keys(cnt).slice(0, 4).map(function (l) { var k = cnt[l]; return k + ' ' + (l === 'BIS needed' ? (k > 1 ? 'need' : 'needs') + ' BIS now' : l === 'Court case' ? 'in a court case' : l === 'PESO approval' ? (k > 1 ? 'need' : 'needs') + ' PESO approval' : low(l)); }).join(', ') : 'the order' + (rows.length > 1 ? 's were' : ' was') + ' withdrawn';
    var f = S.flt.toLowerCase(), shown = rows.filter(function (r) { return !f || (r.p.n + ' ' + r.p.s + ' ' + r.p.is).toLowerCase().indexOf(f) >= 0; });
    var one = rows.length === 1, toy = !one && rows.every(function (r) { return r.p.o === 'toys-2020'; });
    var side = '<aside class="pick"><h3>' + (S.near ? 'Closest listed products' : one ? 'The listed product' : 'Which one is yours?') + '</h3><p>' + (S.near ? 'No listed product has all your words. These come closest, and none of them may be yours.' : one ? 'Check that this is what you are importing.' : rows.length + ' listed products ' + (S.title ? 'in this group' : c ? 'share this code' : 'match these words') + ': ' + sum + '.') + '</p>' +
      (rows.length > 8 ? '<div style="margin-bottom:10px"><label for="bz-flt">Narrow the list</label><input id="bz-flt" value="' + E(S.flt) + '" placeholder="Type a word" autocomplete="off"></div>' : '') +
      '<div class="list">' + shown.slice(0, 80).map(opt).join('') + (shown.length > 80 ? '<p>' + (shown.length - 80) + ' more. Type a word above to narrow the list.</p>' : '') + '<button type="button" class="opt none" data-none="1"><b>None of these</b><i>See what that means</i></button></div>' +
      (S.more && S.more.length ? '<p style="margin-top:16px">Others with some of these words</p><div class="list">' + S.more.map(function (x) { return opt({ p: x, v: verdict(x, A, ld) }); }).join('') + '</div>' : '') + '</aside>';
    var main;
    if (p) main = '<div class="res">' + answer(p, A, ld, t, c) + others(c || p.h[0][0]) + acts(c) + '</div>';
    else {
      var h, w;
      if (tp && !c) { h = tp.h; w = NAMED + ' The listed products here only share a word with yours, so open one only if it is truly your product.'; }
      else if (S.near) { h = 'No exact match'; w = 'We found no listed product with all your words, so there is no answer to give yet. If one of the products in the list is yours, open it. If not, choose “None of these” or look up the HSN code.'; }
      else if (!live.length) { h = 'No BIS order in force' + (c ? ' on this code' : ' for this'); w = (one ? 'There was an order for ' + low(rows[0].p.n) + ', and it was withdrawn.' : 'The orders for the listed products were withdrawn.') + ' We found no other BIS order that names this code or these goods. That is our search result, not an exemption issued by the Government.'; }
      else if (one) { h = 'It depends: ' + low(rows[0].p.q); w = 'If yes, ' + (rows[0].v.k === 'need' ? (rows[0].p.peso ? 'it needs PESO approval' : 'it needs BIS') : 'an order applies, with a date') + ' and the full answer is one tap away.' + ' If not, we hold no BIS order for your goods' + (c ? ' on this code' : '') + '.'; }
      else { h = c && !tp && rows.every(function (r) { return r.v.k === 'need' && !r.p.peso; }) ? (rows.length === 2 ? 'Both listed products on this code need BIS' : 'All ' + rows.length + ' listed products on this code need BIS') : 'It depends on what your product is'; w = (c ? 'This code is shared by different goods. ' : '') + sum.charAt(0).toUpperCase() + sum.slice(1) + '. ' + (toy ? 'A toy must meet every part that fits it, not only one. ' : '') + 'Pick yours for the full answer. ' + (c ? 'If yours is not in the list, we hold no BIS order for it on this code.' : 'If yours is not in the list, look it up by HSN code too.'); }
      main = '<div class="res"><article class="ans none"><h2>' + E(h) + '</h2><p class="why">' + E(w) + '</p>' + (one && !S.near && !(tp && !c) ? '<div class="r"><button type="button" class="go2" data-id="' + E(rows[0].p.id) + '">' + (live.length ? 'Yes, show the answer' : 'Show the withdrawn order') + '</button><button type="button" data-none="1">No, something else</button></div>' : '') + '</article>' + topicBox(tp) + others(c) + acts(c) + '</div>';
      sheet(null, A, ld, t, c, h, w + (tp ? ' ' + tp.b : ''));
    }
    var y = out.querySelector('.list') ? out.querySelector('.list').scrollTop : 0;
    out.innerHTML = head + '<div class="grid">' + side + main + '</div>' + tarList();
    if (y && out.querySelector('.list')) out.querySelector('.list').scrollTop = y;
    if (p) sheet(p, A, ld, t, c);
  }
  /* the address bar always holds a link to the answer on screen */
  function share() {
    var a = [], d = $('bz-d').value, t = $('bz-t').value;
    if (S.title) a.push('group=' + S.grp); else if (S.code) a.push('hsn=' + S.code); else if (S.q) a.push('q=' + encodeURIComponent(S.q));
    if (S.id) a.push('p=' + encodeURIComponent(S.id)); if (d && d !== iso) a.push('date=' + d); if (t !== 'any') a.push('who=' + t);
    try { history.replaceState(null, '', location.pathname + (a.length ? '?' + a.join('&') : '')); } catch (e) { }
  }
  function run(q) {
    q = String(q || '').trim(); if (!q) { $('bz-q').focus(); return; }
    var c = q.replace(/[\s.\-]/g, '');
    S = { q: q, code: '', id: '', ok: '', list: null, near: false, more: null, tar: null, flt: '' };
    if (/^\d{4,8}$/.test(c)) S.code = c;
    else if (/^\d+$/.test(c)) { $('bz-out').innerHTML = '<article class="ans none"><h2>Type 4 to 8 digits</h2><p class="why">An Indian HSN code has 8 digits. Four or six will do if that is all you have.</p></article>'; return; }
    else {
      var h = B.search(P, q), w = B.words(q), re = w.map(function (x) { return new RegExp('[^a-z0-9]' + x); });
      S.list = h.hits; S.near = !h.full; S.more = h.more;
      var lead = S.near || B.topic(q, '') ? [] : h.hits.filter(function (p) { var n = ' ' + p.n.toLowerCase(); return n.indexOf(' ' + w[0]) === 0 && re.every(function (x) { return x.test(n); }); });
      if (lead.length === 1) S.id = lead[0].id;
      S.tar = T.filter(function (r) { var s = (' ' + r[1]).toLowerCase(); return re.every(function (x) { return x.test(s); }); }).slice(0, 8);
    }
    render();
  }
  function group(g) { var b = document.querySelector('[data-g="' + g + '"]'); if (!b) return; S = { q: '', title: b.getAttribute('data-n'), grp: g, code: '', id: '', ok: '', list: P.filter(function (p) { return p.g === g; }), near: false, more: null, tar: null, flt: '' }; render(); }
  function go() { $('bz-out').scrollIntoView({ block: 'start' }); }
  function toAns() { if (window.innerWidth < 961) { var a = $('bz-out').querySelector('.ans'); if (a) a.scrollIntoView({ block: 'start' }); } }

  window.addEventListener('beforeprint', function () { var x = document.querySelector('.yam-ph .t'); if (x) x.textContent = 'BIS Checker by HSN'; });
  $('bz-f').addEventListener('submit', function (e) { e.preventDefault(); if (!P.length) return; run($('bz-q').value); go(); });
  ['bz-d', 'bz-t'].forEach(function (i) { $(i).addEventListener('change', function () { if (P.length && (S.q || S.code || S.title)) render(); }); });
  root.addEventListener('click', click); document.addEventListener('click', function (e) { var b = e.target.closest('[data-g]'); if (b && P.length) { e.preventDefault(); group(b.getAttribute('data-g')); go(); } });
  function click(e) {
    var b = e.target.closest('button'); if (!b || !P.length || b.type === 'submit') return; var d = b.dataset;
    if (d.q) { $('bz-q').value = /^\d+$/.test(d.q) ? fmt(d.q) : d.q; run(d.q); go(); }
    else if (d.id) {
      if (S.code && !B.byCode(P, S.code).some(function (p) { return p.id === d.id; })) { S.q = P.filter(function (p) { return p.id === d.id; })[0].n; S.code = ''; S.list = P.filter(function (p) { return p.id === d.id; }); }
      else if (S.list && !S.list.some(function (p) { return p.id === d.id; })) { S.list = S.list.concat(S.more || []); S.more = null; }
      S.id = d.id; S.ok = ''; render(); toAns();
    }
    else if (d.none) { S.ok = 'none'; S.id = ''; render(); go(); } else if (d.back) { S.ok = ''; render(); }
    else if (d.act === 'print') window.print();
    else if (d.act === 'copy') { var m = $('bz-msg'), u = location.href; (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { m.textContent = 'Link copied.'; }, function () { m.textContent = 'Copy this link: ' + u; }); }
  }
  root.addEventListener('input', function (e) { if (e.target.id === 'bz-flt') { S.flt = e.target.value; render(); var i = $('bz-flt'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } } });

  /* dates on the page that have gone by are taken off */
  var now = day(dm(iso)); document.querySelectorAll('[data-until]').forEach(function (x) { if (day(x.getAttribute('data-until')) < now) x.hidden = true; });

  function get(u) { return fetch(u).then(function (r) { if (!r.ok) throw u; return r.json(); }); }
  Promise.all([get('/bis-data.json?v=1'), get('/hsn-data.json?v=2')]).then(function (a) {
    P = a[0].products; UPD = a[0].updated; SL = a[0].slugs; NB = a[0].bis_orders; a[0].orders.forEach(function (o) { O[o.id] = o; });
    T = a[1].rows; TP = a[1].paths; T.forEach(function (r) { TM[r[0]] = r; });
    var u = new URLSearchParams(location.search), h = u.get('hsn') || u.get('q'), id = u.get('p');
    if (/^\d{4}-\d\d-\d\d$/.test(u.get('date') || '') && u.get('date') >= iso) { $('bz-d').value = u.get('date'); spell(); }
    if (/^(aa|sez|rnd)$/.test(u.get('who') || '')) $('bz-t').value = u.get('who');
    if (h) { $('bz-q').value = /^\d+$/.test(h) ? fmt(h) : h; run(h); if (u.get('hsn') || u.get('q')) setTimeout(go, 60); if (id && P.some(function (p) { return p.id === id; })) { S.id = id; render(); } }
    else if (u.get('group')) group(u.get('group'));
    else if ($('bz-q').value) run($('bz-q').value);
    root.setAttribute('data-ready', '1');
  }).catch(function (e) { $('bz-out').innerHTML = '<article class="ans none"><h2>The list did not load</h2><p class="why">Please check your connection and reload the page.</p></article>'; if (window.console) console.error(e); });
})();
