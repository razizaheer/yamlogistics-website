// Client portal and staff page: shipments and documents (paper search, filters, shipment page, downloads).
// opt.staff: the staff page, where the list holds every client's papers; opt.files: where the files are opened from.
window.YamPapers = function (box, api, esc, onOut, opt) {
  'use strict';
  opt = opt || {}; var F = window.YamFind, STAFF = !!opt.staff, FILES = opt.files || '/api/portal/file/', ix = null, off = {};
  var KIND = { yam: 'YAM Invoices', sb: 'Shipping Bills', be: 'Bills of Entry', awb: 'Air Waybills', bl: 'Bills of Lading', inv: 'Commercial Invoices', pl: 'Packing Lists', coo: 'Certificates of Origin', cepa: 'CEPA Certificates', tc: 'Terminal Charge Receipts', acm: 'ACMES Charge Receipts', 'do': 'Delivery Order Receipts', oth: 'Other Documents' };
  var ORDER = ['yam', 'sb', 'be', 'awb', 'bl', 'inv', 'pl', 'coo', 'cepa', 'tc', 'acm', 'do', 'oth'], PAGE = 25;
  var data = null, st = { tab: 'shipments', q: '', dir: '', mode: '', month: '', kind: '', acct: '', n: PAGE };
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function day(d) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(d || ''); return m ? Number(m[3]) + ' ' + MON[m[2] - 1] + ' ' + m[1] : ''; }
  function month(k) { return MON[Number(k.slice(5)) - 1] + ' ' + k.slice(0, 4); }
  function flat(s) { return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]+/g, ''); }
  function num(n) { return Number(n).toLocaleString('en-IN', { maximumFractionDigits: 1 }); }
  function money(d) { return d.total == null ? '' : (d.currency || 'INR') + ' ' + Number(d.total).toLocaleString(d.currency === 'INR' || !d.currency ? 'en-IN' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function size(b) { return !b ? '' : b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
  function count(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function name(s) { return s.refs.length ? s.refs.join(', ') : s.customs.length ? customs(s) : s.awb[0] || s.bl || (s.goods ? s.goods + ' shipment' : 'Shipment'); }
  function customs(s) { return s.customs.map(function (c) { return c.t + ' ' + c.no; }).join(', '); }
  function doc(s) { return s.awb.length ? 'AWB ' + s.awb.join(', ') : s.bl ? 'B/L ' + s.bl : s.containers.length ? 'Container ' + s.containers.join(', ') : ''; }
  function route(s) { return s.from && s.to ? s.from + ' \u2192 ' + s.to : s.to || s.from || ''; }
  function status(s) { return s.cleared ? '<span class="pill ok">Customs Cleared ' + day(s.cleared) + '</span>' : s.customs.length && Date.now() - Date.parse(s.date) < 45 * 864e5 ? '<span class="pill">Customs Filed</span>' : ''; }
  // Outline icons (Tabler, MIT): the plane takes off or lands; the ship leaves the quay for an export and comes in to it for an import.
  var SHIP = '<path d="M2 20a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1"/><path d="M4 18l-1 -5h18l-2 4"/><path d="M5 13v-6h8l4 6"/><path d="M7 7v-4h-1"/>';
  var ICON = {
    AirOut: [24, '<path d="M14.639 10.258l4.83 -1.294a2 2 0 1 1 1.035 3.863l-14.489 3.883l-4.45 -5.02l2.897 -.776l2.45 1.414l2.897 -.776l-3.743 -6.244l2.898 -.777l5.675 5.727"/><path d="M3 21h18"/>'],
    AirIn: [24, '<path d="M15.157 11.81l4.83 1.295a2 2 0 1 1 -1.036 3.863l-14.489 -3.882l-1.345 -6.572l2.898 .776l1.414 2.45l2.898 .776l-.12 -7.279l2.898 .777l2.052 7.797"/><path d="M3 21h18"/>'],
    SeaOut: [40, '<path d="M2 3v18"/><g transform="translate(4)">' + SHIP + '</g><path d="M30 10h8m-3 -3l3 3l-3 3"/>'],
    SeaIn: [40, '<path d="M2 3v18"/><path d="M14 10h-8m3 -3l-3 3l3 3"/><g transform="translate(40) scale(-1 1)">' + SHIP + '</g>']
  };
  function icon(s) {
    var i = s.dir && ICON[s.mode + (s.dir === 'Import' ? 'In' : 'Out')];
    if (!i) return '<span class="mi" title="' + esc(s.mode) + '">' + (s.mode === 'Air' ? '&#9992;&#65039;' : s.mode === 'Sea' ? '&#128674;' : '&#128230;') + '</span>';
    var label = esc(s.dir + ' by ' + s.mode.toLowerCase());
    return '<span class="mi" title="' + label + '"><svg role="img" aria-label="' + label + '" viewBox="0 0 ' + i[0] + ' 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + i[1] + '</svg></span>';
  }
  // Outline icons for papers (Tabler, MIT). The colour is the group: blue transport, amber customs, grey goods, green bills and receipts.
  var PAPER = {
    awb: ['blue', '<path d="M14.5 6.5l3 -2.9a2.05 2.05 0 0 1 2.9 2.9l-2.9 3l2.5 7.5l-2.5 2.55l-3.5 -6.55l-3 3v3l-2 2l-1.5 -4.5l-4.5 -1.5l2 -2h3l3 -3l-6.5 -3.5l2.5 -2.5l7.5 2.5"/>'],
    bl: ['blue', '<path d="M12 9v12m-8 -8a8 8 0 0 0 16 0m1 0h-2m-14 0h-2"/><path d="M9 6a3 3 0 1 0 6 0a3 3 0 1 0 -6 0"/>'],
    sb: ['amber', '<path d="M14 3v4a1 1 0 0 0 1 1h4"/><path d="M11.5 21h-4.5a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v5m-5 6h7m-3 -3l3 3l-3 3"/>'],
    be: ['amber', '<path d="M14 3v4a1 1 0 0 0 1 1h4"/><path d="M5 13v-8a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2h-5.5m-9.5 -2h7m-3 -3l3 3l-3 3"/>'],
    inv: ['grey', '<path d="M14 3v4a1 1 0 0 0 1 1h4"/><path d="M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2"/><path d="M9 7l1 0"/><path d="M9 13l6 0"/><path d="M13 17l2 0"/>'],
    pl: ['grey', '<path d="M7 16.5l-5 -3l5 -3l5 3v5.5l-5 3l0 -5.5"/><path d="M2 13.5v5.5l5 3"/><path d="M7 16.545l5 -3.03"/><path d="M17 16.5l-5 -3l5 -3l5 3v5.5l-5 3l0 -5.5"/><path d="M12 19l5 3"/><path d="M17 16.5l5 -3"/><path d="M12 13.5v-5.5l-5 -3l5 -3l5 3v5.5"/><path d="M7 5.03v5.455"/><path d="M12 8l5 -3"/>'],
    coo: ['grey', '<path d="M12 15a3 3 0 1 0 6 0a3 3 0 1 0 -6 0"/><path d="M13 17.5v4.5l2 -1.5l2 1.5v-4.5"/><path d="M10 19h-5a2 2 0 0 1 -2 -2v-10c0 -1.1 .9 -2 2 -2h14a2 2 0 0 1 2 2v10a2 2 0 0 1 -1 1.73"/><path d="M6 9l12 0"/><path d="M6 12l3 0"/><path d="M6 15l2 0"/>'],
    cepa: ['grey', '<path d="M10 17l4 -4"/><path d="M14 3v4a1 1 0 0 0 1 1h4"/><path d="M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2"/><path d="M10 13h.01"/><path d="M14 17h.01"/>'],
    yam: ['green', '<path d="M5 21v-16a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v16l-3 -2l-2 2l-2 -2l-2 2l-2 -2l-3 2"/><path d="M15 7h-6h1a3 3 0 0 1 0 6h-1l3 3"/><path d="M9 10h6"/>'],
    tc: ['green', '<path d="M3 21v-13l9 -4l9 4v13"/><path d="M13 13h4v8h-10v-6h6"/><path d="M13 21v-9a1 1 0 0 0 -1 -1h-2a1 1 0 0 0 -1 1v3"/>'],
    acm: ['green', '<path d="M3 5a1 1 0 0 1 1 -1h16a1 1 0 0 1 1 1v10a1 1 0 0 1 -1 1h-16a1 1 0 0 1 -1 -1v-10"/><path d="M7 20h10"/><path d="M9 16v4"/><path d="M15 16v4"/>'],
    'do': ['green', '<path d="M5 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M15 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M5 17h-2v-4m-1 -8h11v12m-4 0h6m4 0h2v-6h-8m0 -5h5l3 5"/><path d="M3 9l4 0"/>']
  };
  function paper(kind) {
    var i = PAPER[kind]; if (!i) return '<span class="mi">&#128196;</span>';
    return '<span class="mi di ' + i[0] + '" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + i[1] + '</svg></span>';
  }
  function url(d, dl) { var q = [dl ? 'dl=1' : '', STAFF && /^[ip]\d/.test(d.id) ? 'a=' + d.acct : ''].filter(Boolean).join('&'); return FILES + esc(d.id) + (q ? '?' + q : ''); }
  function byId(id) { return data.shipments.filter(function (s) { return s.id === id; })[0]; }
  function docsOf(id) { var s = byId(id); return (s ? s.docs : []).slice().sort(function (a, b) { return ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || (a.title < b.title ? -1 : 1); }); }

  function prepare() {
    data.documents.forEach(function (d) { if (!KIND[d.kind]) d.kind = 'oth'; });
    ix = F.build(data); data.shipments.forEach(function (s) { s.count = s.docs.length; });
  }
  function ships() { return data.shipments.filter(function (s) { return (!st.acct || s.acct === st.acct) && (!st.dir || (st.dir === 'Import' ? s.dir === 'Import' : s.dir && s.dir !== 'Import')) && (!st.mode || s.mode === st.mode) && (!st.month || s.date.slice(0, 7) === st.month); }); }
  function docs() { return data.documents.filter(function (d) { return (!st.acct || d.acct === st.acct) && (!st.kind || d.kind === st.kind) && (!st.month || d.date.slice(0, 7) === st.month); }); }

  function options(list, cur, all) { return '<option value="">' + all + '</option>' + list.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === cur ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); }
  function shipRow(s) {
    var facts = [customs(s) && s.refs.length ? customs(s) : '', doc(s)].filter(Boolean).join(' \u00b7 ');
    var more = [s.goods, s.pkgs ? count(s.pkgs, 'package') : '', s.weight ? num(s.weight) + ' kg' : ''].filter(Boolean).join(' \u00b7 ');
    return '<a class="ship" href="#s/' + esc(s.id) + '">' + icon(s) + '<span class="sa"><b>' + esc(name(s)) + '</b>' + (STAFF ? '<small>' + esc(s.company) + '</small>' : '') + '<small>' + esc(facts) + '</small></span><span class="sb"><span>' + esc(route(s)) + '</span><small>' + esc(more) + '</small></span><span class="sc"><span>' + esc([s.dir, day(s.date)].filter(Boolean).join(' \u00b7 ')) + '</span>' + status(s) + '<small>' + count(s.count, 'document') + '</small></span></a>';
  }
  function docRow(d, inShip, hit) {
    var s = !inShip && d.ship && byId(d.ship), sub = [KIND[d.kind].replace(/s$/, '').replace(/^(Bill|Certificate)s of/, '$1 of'), day(d.date), d.pages ? count(d.pages, 'page') : '', size(d.size), money(d)].filter(Boolean).join(' \u00b7 ');
    return '<div class="doc' + (hit ? ' hit' : '') + '">' + paper(d.kind) + '<span class="sa"><b>' + esc(d.title) + '</b>' + (d.staff ? ' <span class="pill warn">Staff only</span>' : '') + '<small>' + esc(sub) + '</small>' + (s ? '<small><a href="#s/' + esc(s.id) + '">Shipment ' + esc(name(s)) + '</a></small>' : '') + '</span><span class="da"><a class="btn sm" target="_blank" rel="noopener" href="' + url(d) + '">View</a> <a class="btn ghost sm" href="' + url(d, 1) + '" download>Download</a></span></div>';
  }

  // a paper whose number is known but whose copy is not here
  function gapRow(m, hit) {
    var t = F.ONE[m.k] + (m.no ? ' ' + m.no : '');
    var w = !STAFF ? 'Not added yet. YAM can see that it is missing.' : m.no ? 'Missing. The number is known, but no copy is in the portal.' : 'Missing. None is filed for this shipment.';
    return '<div class="doc gap' + (hit ? ' hit' : '') + '">' + paper(m.k) + '<span class="sa"><b>' + esc(t) + '</b><small>' + w + '</small></span></div>';
  }
  function gapsOf(s) { return F.missing(s, STAFF); }

  // ---- one shipment as the answer to a search: the paper that was asked for on top, the rest under it ----
  function answer(res) {
    var s = res.s, d = s.docs, gaps = gapsOf(s), top = d.filter(function (x) { return F.isHit(x, res.hits); }), topGap = gaps.filter(function (g) { return F.isHit({ kind: g.k, f: g.f }, res.hits); });
    var rest = d.filter(function (x) { return top.indexOf(x) < 0; }), gap = gaps.filter(function (g) { return topGap.indexOf(g) < 0; }), side = {}, keys = [];
    s.nums.forEach(function (n) { if (!side[n.k]) { side[n.k] = []; keys.push(n.k); } side[n.k].push(n.no); });
    var links = ix.link(s);
    return '<div class="top2 ans">' + icon(s) + '<div class="grow"><h2>' + esc(STAFF ? s.company : name(s)) + '</h2><div><small class="h">' + esc([STAFF ? name(s) : '', s.dir + (s.mode ? ' by ' + s.mode.toLowerCase() : ''), route(s), day(s.date)].filter(Boolean).join(' \u00b7 ')) + '</small></div></div>' + (d.length > 1 ? '<button class="btn sun" data-zip="' + esc(s.id) + '">Download All ' + d.length + ' Papers</button>' : '') + '</div><div class="zmsg"></div>' +
      '<div class="cols"><div>' + top.map(function (x) { return docRow(x, true, true); }).join('') + topGap.map(function (g) { return gapRow(g, true); }).join('') +
      (rest.length ? '<h3>' + (top.length + topGap.length ? 'Other Papers Of This Shipment' : 'Papers Of This Shipment') + '</h3>' + rest.map(function (x) { return docRow(x, true); }).join('') : '') +
      (gap.length ? '<h3>Missing</h3>' + gap.map(function (g) { return gapRow(g); }).join('') : '') +
      (!d.length && !topGap.length ? '<p class="none">No papers have been added for this shipment yet.</p>' : '') + '</div>' +
      '<aside class="side"><h3>Numbers On This Shipment</h3><dl>' + keys.map(function (k) { return '<dt>' + F.ONE[k] + '</dt><dd>' + side[k].map(function (n) { return '<button class="lk" data-q="' + esc(n) + '">' + esc(n) + '</button>'; }).join('') + '</dd>'; }).join('') + '</dl>' +
      links.map(function (l) { return '<h3>' + (l.why === 'in' ? 'These Goods Came In On' : 'Re-Exported On') + '</h3><a class="lk" href="#s/' + esc(l.s.id) + '">' + esc([name(l.s), day(l.s.date)].join(', ')) + '</a>'; }).join('') +
      '<p><a class="lk" href="#s/' + esc(s.id) + '">All Shipment Details</a></p></aside></div>';
  }
  function pick(res) {
    var s = res.s, h = res.hits[0], g = gapsOf(s).length;
    return '<a class="ship" href="#s/' + esc(s.id) + '">' + icon(s) + '<span class="sa"><b>' + esc(h ? F.ONE[h.k === 'inv' ? 'inv' : h.k] + ' ' + h.no : name(s)) + '</b><small>' + esc([STAFF ? s.company : '', h ? name(s) : ''].filter(Boolean).join(' \u00b7 ')) + '</small></span><span class="sb"><span>' + esc(route(s)) + '</span><small>' + esc(s.goods) + '</small></span><span class="sc"><span>' + esc([s.dir, day(s.date)].filter(Boolean).join(' \u00b7 ')) + '</span><small>' + count(s.count, 'paper') + (g ? ', <b class="bad">' + g + ' missing</b>' : '') + '</small></span></a>';
  }
  function find() {
    var r = F.search(ix, st.q), some = F.flat(st.q).length > 0, el = document.getElementById('res'); if (!el) return;
    document.getElementById('browse').hidden = some; el.hidden = !some; if (!some) return;
    if (!r.ready) { el.innerHTML = '<p class="none">Type at least 3 digits or letters. Dashes and spaces do not matter.</p>'; return; }
    var more = r.ships.filter(function (x) { return x !== r.one; }), n = st.n, h = '';
    if (r.one) h += answer(r.one);
    if (more.length) h += '<h3>' + (r.one ? 'Also Found In' : count(more.length, 'Shipment') + ' Match') + '</h3>' + more.slice(0, n).map(pick).join('') + (more.length > n ? '<div class="mid"><button class="btn ghost" id="mr">Show More</button></div>' : '');
    if (r.loose.length) h += '<h3>Papers Without A Shipment</h3>' + r.loose.slice(0, n).map(function (d) { return docRow(d, true, !r.ships.length); }).join('');
    el.innerHTML = h || '<p class="none">Nothing matches \u201c' + esc(st.q.trim()) + '\u201d. Check the number, or try only its last digits.</p>';
    var b = document.getElementById('mr'); if (b) b.onclick = function () { st.n += PAGE; find(); };
  }
  function setQ(q) { st.q = q; st.n = PAGE; var e = document.getElementById('q'); if (e) { e.value = q; find(); box.scrollIntoView(); } }

  // ---- client: every paper of a financial year in one ZIP ----
  function yearBox() {
    if (STAFF || !data.documents.length) return '';
    return '<section class="card fy" id="fy"><h2>All Papers For A Financial Year</h2><p class="lead">For your accounts or a tax audit: one ZIP file, a folder for each shipment, and a list of everything in it.</p><div class="fyr"><label>Financial year<select id="yr">' + F.years(ix).map(function (y) { return '<option>' + y.year + '</option>'; }).join('') + '</select></label><button class="btn sun" id="yget"></button></div><details><summary>Choose Kinds Of Paper</summary><div class="ks" id="ks"></div></details><div class="zmsg"></div></section>';
  }
  function yearPick() { var v = document.getElementById('yr').value; return F.years(ix).filter(function (y) { return y.year === v; })[0]; }
  function yearList(y) {
    var out = [], seen = {}; y.ships.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).forEach(function (s) { s.docs.forEach(function (d) { if (!seen[d.id] && !off[d.kind]) { seen[d.id] = 1; out.push({ d: d, s: s }); } }); });
    y.loose.forEach(function (d) { if (!off[d.kind]) out.push({ d: d, s: null }); }); return out;
  }
  function yearDraw() {
    var y = yearPick(), kinds = {}, b = document.getElementById('yget'), l = yearList(y), mb = l.reduce(function (t, x) { return t + (x.d.size || 0); }, 0);
    y.ships.forEach(function (s) { s.docs.forEach(function (d) { kinds[d.kind] = 1; }); }); y.loose.forEach(function (d) { kinds[d.kind] = 1; });
    document.getElementById('ks').innerHTML = ORDER.filter(function (k) { return kinds[k]; }).map(function (k) { return '<label><input type="checkbox" data-k="' + k + '"' + (off[k] ? '' : ' checked') + '>' + KIND[k] + '</label>'; }).join('');
    b.disabled = !l.length; b.textContent = l.length ? 'Download ' + count(l.length, 'Paper') + (mb ? ' (' + size(mb) + ')' : '') : 'No Papers Chosen';
  }
  function yearZip() {
    var y = yearPick(), l = yearList(y), dirs = {}, used = {}, dmy = function (d) { return String(d || '').split('-').reverse().join('/'); };
    function dir(s) { if (!s) return 'Papers without a shipment'; if (!dirs[s.id]) { var n = clean(s.date + ' ' + name(s)).slice(0, 70), m = n, k = 2; while (used[m]) m = n + ' (' + k++ + ')'; used[m] = 1; dirs[s.id] = m; } return dirs[s.id]; }
    var rows = [['Folder', 'Paper', 'Kind', 'Number', 'Date', 'In This File']];
    collect(l.map(function (x) { return { d: x.d, dir: 'Papers ' + y.year + '/' + dir(x.s) + '/' }; }), document.getElementById('yget'), document.querySelector('#fy .zmsg'), 'YAM-papers-' + y.year + '.zip', function (bad) {
      l.forEach(function (x) { rows.push([dir(x.s), x.d.title, F.ONE[x.d.kind], x.d.own, dmy(x.d.date), bad[x.d.id] ? 'No, could not be downloaded' : 'Yes']); });
      y.ships.forEach(function (s) { gapsOf(s).forEach(function (g) { if (!off[g.k]) rows.push([dir(s), F.ONE[g.k] + (g.no ? ' ' + g.no : ''), F.ONE[g.k], g.no, '', 'No, not added yet']); }); });
      return [{ name: 'Papers ' + y.year + '/List of papers.csv', bytes: new TextEncoder().encode('\ufeff' + table(rows)) }];
    }, yearDraw);
  }

  function list() {
    var s = st.tab === 'shipments', rows = s ? ships() : docs();
    var el = document.getElementById('rows'); if (!el) return;
    el.innerHTML = rows.length ? rows.slice(0, st.n).map(function (r) { return s ? shipRow(r) : docRow(r); }).join('') : '<p class="none">Nothing matches these filters.</p>';
    document.getElementById('found').textContent = count(rows.length, s ? 'shipment' : 'document');
    document.getElementById('more').hidden = rows.length <= st.n;
  }
  function home() {
    var months = {}; (st.tab === 'shipments' ? data.shipments : data.documents).forEach(function (x) { if (x.date) months[x.date.slice(0, 7)] = 1; });
    var ms = Object.keys(months).sort().reverse().map(function (m) { return [m, month(m)]; }), kinds = ORDER.filter(function (k) { return data.documents.some(function (d) { return d.kind === k; }); });
    var firms = {}; if (STAFF) data.shipments.concat(data.documents).forEach(function (x) { firms[x.acct] = x.company; });
    box.innerHTML = yearBox() + '<h1 id="fh">' + (STAFF ? 'Find Any Paper' : 'Find One Of Your Papers') + '</h1><div class="find"><input id="q" type="search" autocomplete="off" placeholder="' + (STAFF ? 'Any number, its last digits, or a company' : 'Any number, or its last digits') + '" aria-labelledby="fh" aria-describedby="qh" value="' + esc(st.q) + '"><small class="h" id="qh">Shipping bill, bill of entry, AWB, B/L, container, invoice, receipt or YAM bill number.</small></div><div id="res" aria-live="polite" hidden></div><div id="browse">' +
      '<div class="tabs" role="tablist"><button role="tab" data-t="shipments" aria-selected="' + (st.tab === 'shipments') + '">Shipments (' + data.shipments.length + ')</button><button role="tab" data-t="documents" aria-selected="' + (st.tab === 'documents') + '">Documents (' + data.documents.length + ')</button></div>' +
      '<div class="filters">' + (STAFF ? '<select id="acct" aria-label="Client">' + options(Object.keys(firms).map(function (k) { return [k, firms[k]]; }).sort(function (a, b) { return a[1] < b[1] ? -1 : 1; }), st.acct, 'All Clients') + '</select>' : '') + (st.tab === 'shipments'
        ? '<select id="dir" aria-label="Export or import">' + options([['Export', 'Exports'], ['Import', 'Imports']], st.dir, 'Exports And Imports') + '</select><select id="mode" aria-label="Air or sea">' + options([['Air', 'Air'], ['Sea', 'Sea']], st.mode, 'Air And Sea') + '</select>'
        : '<select id="kind" aria-label="Document type">' + options(kinds.map(function (k) { return [k, KIND[k]]; }), st.kind, 'All Document Types') + '</select>') +
      '<select id="month" aria-label="Month">' + options(ms, st.month, 'All Months') + '</select><span class="sp"></span><span id="found" aria-live="polite"></span>' + (st.tab === 'shipments' ? '<button class="btn ghost sm" id="csv">Download List</button>' + (STAFF ? '<button class="btn ghost sm" id="gaps">Missing Papers List</button>' : '') : '') + '</div>' +
      (data.partial ? '<div class="msg info">Your newest invoices could not be loaded just now. Please refresh in a few minutes.</div>' : '') +
      '<div id="rows"></div><div style="text-align:center;margin-top:14px"><button class="btn ghost" id="more">Show More</button></div></div>';
    document.getElementById('q').oninput = function () { st.q = this.value; st.n = PAGE; find(); };
    if (document.getElementById('fy')) { document.getElementById('yr').onchange = yearDraw; document.getElementById('yget').onclick = yearZip; document.getElementById('ks').onchange = function (e) { var k = e.target.getAttribute('data-k'); off[k] = !off[k]; yearDraw(); var c = document.querySelector('#ks [data-k="' + k + '"]'); if (c) c.focus(); }; yearDraw(); }
    ['dir', 'mode', 'kind', 'month', 'acct'].forEach(function (k) { var e = document.getElementById(k); if (e) e.onchange = function () { st[k] = e.value; st.n = PAGE; list(); }; });
    box.querySelector('.tabs').onclick = function (e) { var t = e.target.getAttribute('data-t'); if (t && t !== st.tab) { st.tab = t; st.month = ''; st.n = PAGE; home(); } };
    document.getElementById('more').onclick = function () { st.n += PAGE; list(); };
    if (document.getElementById('csv')) document.getElementById('csv').onclick = csv;
    if (document.getElementById('gaps')) document.getElementById('gaps').onclick = gapList;
    list(); find();
  }

  function fact(k, v) { return v ? '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>' : ''; }
  function ship(id) {
    var s = byId(id), d = s && docsOf(id), g = s && gapsOf(s), links = s ? ix.link(s) : [];
    if (!s) { box.innerHTML = '<p><a href="#">&larr; All Shipments</a></p><div class="msg info">This shipment is not available.</div>'; return; }
    box.innerHTML = '<p><a href="#">&larr; ' + (F.flat(st.q) ? 'Back To The Search' : 'All Shipments') + '</a></p><div class="card"><div class="top2">' + icon(s) + '<div><h2>' + esc(name(s)) + '</h2><div>' + esc(route(s)) + '</div></div><span class="sp"></span>' + status(s) + '</div><dl class="facts">' +
      (STAFF ? fact('Client', esc(s.company)) : '') + fact('Type', esc([s.dir, s.mode].filter(Boolean).join(', '))) +
      fact('Date', day(s.date)) +
      fact(s.dir === 'Import' ? 'Bill Of Entry' : 'Shipping Bill', s.customs.map(function (c) { return esc(c.no) + (c.d ? ' <small>dated ' + day(c.d) + '</small>' : ''); }).join('<br>')) +
      fact('Air Waybill', esc(s.awb.join(', '))) + fact('Bill Of Lading', esc(s.bl)) + fact('Containers', esc(s.containers.join(', '))) + fact('Carrier', esc(s.carrier)) +
      fact('Goods', esc(s.goods)) + fact('Packages', s.pkgs ? num(s.pkgs) : '') + fact('Gross Weight', s.weight ? num(s.weight) + ' kg' : '') + fact('YAM Invoice', esc(s.bill)) +
      links.map(function (l) { return fact(l.why === 'in' ? 'Goods Came In On' : 'Re-Exported On', '<a href="#s/' + esc(l.s.id) + '">' + esc([name(l.s), day(l.s.date)].join(', ')) + '</a>'); }).join('') +
      '</dl></div><div class="top2" style="margin-top:22px"><h2 style="margin:0">Documents</h2><span class="sp"></span>' + (d.length > 1 ? '<button class="btn sun sm" data-zip="' + esc(s.id) + '">Download All ' + d.length + ' Papers</button>' : '') + '</div><div class="zmsg"></div><div style="margin-top:10px">' +
      (d.length ? d.map(function (x) { return docRow(x, true); }).join('') : '<p class="none">No documents have been added for this shipment yet.</p>') + (g.length ? '<h3>Missing</h3>' + g.map(function (x) { return gapRow(x); }).join('') : '') + '</div>';
    box.scrollIntoView();
  }
  function draw() { if (!data) return; var m = /^#s\/([a-z0-9]+)$/.exec(location.hash); if (m) ship(m[1]); else home(); }

  function save(blob, file) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000); }
  function table(rows) {
    // a leading apostrophe stops a spreadsheet from running text that looks like a formula
    function c(v) { v = String(v == null ? '' : v); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }
    return rows.map(function (r) { return r.map(c).join(','); }).join('\r\n');
  }
  // staff: one line for each missing paper of the shipments in the list, for whoever has to find them
  function gapList() {
    var dmy = function (d) { return String(d || '').split('-').reverse().join('/'); }, rows = [['Client', 'YAM Bill', 'Shipment Date', 'Type', 'Shipping Bill / Bill Of Entry', 'AWB / BL', 'Client Invoice', 'Missing Paper', 'Its Number']];
    ships().forEach(function (s) { gapsOf(s).forEach(function (g) { rows.push([s.company, s.bill, dmy(s.date), [s.dir, s.mode].filter(Boolean).join(', '), s.customs.map(function (x) { return x.no; }).join(', '), s.awb.join(', ') || s.bl, s.refs.join(', '), F.ONE[g.k], g.no]); }); });
    save(new Blob(['\ufeff' + table(rows)], { type: 'text/csv' }), 'YAM-missing-papers.csv');
  }
  function csv() {
    save(new Blob(['\ufeff' + table([['Date', 'Type', 'Mode', 'Your Reference', 'Shipping Bill / Bill Of Entry', 'Cleared On', 'AWB', 'B/L', 'Containers', 'From', 'To', 'Packages', 'Gross Weight (kg)', 'Goods', 'YAM Invoice']].concat(ships().map(function (s) { return [s.date, s.dir, s.mode, s.refs.join(', '), s.customs.map(function (x) { return x.no; }).join(', '), s.cleared, s.awb.join(', '), s.bl, s.containers.join(', '), s.from, s.to, s.pkgs, s.weight, s.goods, s.bill]; })))], { type: 'text/csv' }), 'YAM-shipments.csv');
  }

  // A plain (uncompressed) ZIP made in the browser: the files are PDFs, which do not get smaller.
  var T; function crc(b) { if (!T) { T = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; } } var r = -1; for (var i = 0; i < b.length; i++) r = T[(r ^ b[i]) & 255] ^ (r >>> 8); return (r ^ -1) >>> 0; }
  function zip(files) {
    var out = [], dir = [], at = 0, now = new Date(), tm = now.getHours() << 11 | now.getMinutes() << 5, dt = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate();
    files.forEach(function (f) {
      var nm = new TextEncoder().encode(f.name), v = new DataView(new ArrayBuffer(26)), sum = f.sum, n = f.n;
      v.setUint16(0, 20, true); v.setUint16(2, 2048, true); v.setUint16(6, tm, true); v.setUint16(8, dt, true); v.setUint32(10, sum, true); v.setUint32(14, n, true); v.setUint32(18, n, true); v.setUint16(22, nm.length, true);
      out.push(new Uint8Array([80, 75, 3, 4]), v.buffer, nm, f.body);
      var e = new DataView(new ArrayBuffer(16)); e.setUint32(12, at, true);
      dir.push(new Uint8Array([80, 75, 1, 2, 20, 0]), v.buffer, e.buffer.slice(2), nm); at += 30 + nm.length + n;
    });
    var ds = dir.reduce(function (a, x) { return a + x.byteLength; }, 0), z = new DataView(new ArrayBuffer(22));
    z.setUint32(0, 0x06054b50, true); z.setUint16(8, files.length, true); z.setUint16(10, files.length, true); z.setUint32(12, ds, true); z.setUint32(16, at, true);
    return new Blob(out.concat(dir, [z.buffer]), { type: 'application/zip' });
  }
  function part(name, bytes) { return { name: name, sum: crc(bytes), n: bytes.length, body: new Blob([bytes]) }; } // as a Blob, so a big year does not fill the phone's memory
  function clean(t) { return String(t).replace(/[^A-Za-z0-9 ,._()-]+/g, '-').replace(/^[ .]+|[ .]+$/g, '') || 'paper'; }
  // Gets the papers four at a time and saves them as one ZIP. A paper that will not come is tried again once, then named, never left out in silence.
  function collect(jobs, b, msg, file, extra, after) {
    var files = [], used = {}, bad = {}, at = 0, done = 0, label = b.textContent; b.disabled = true; msg.innerHTML = '';
    function get(d, again) { return fetch(url(d, 1), { credentials: 'same-origin', headers: { 'x-yam-portal': '1' } }).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer().then(function (a) { return { t: r.headers.get('content-type'), b: new Uint8Array(a) }; }); }).catch(function (e) { if (again) throw e; return new Promise(function (ok) { setTimeout(ok, 1200); }).then(function () { return get(d, true); }); }); }
    function next() {
      if (at >= jobs.length) return Promise.resolve(); var j = jobs[at++], i = at;
      return get(j.d).then(function (f) {
        var ext = { 'image/jpeg': '.jpg', 'image/png': '.png' }[f.t] || '.pdf', nm = j.dir + clean(j.d.title), n = nm, k = 2; while (used[n]) n = nm + ' (' + k++ + ')'; used[n] = 1; files.push({ i: i, f: part(n + ext, f.b) });
      }, function () { bad[j.d.id] = j.d; }).then(function () { b.textContent = 'Getting ' + (++done) + ' of ' + jobs.length + '...'; return next(); });
    }
    return Promise.all([next(), next(), next(), next()]).then(function () {
      var lost = Object.keys(bad).map(function (k) { return bad[k].title; }), all = files.sort(function (x, y) { return x.i - y.i; }).map(function (x) { return x.f; });
      if (all.length) save(zip((extra ? extra(bad).map(function (x) { return part(x.name, x.bytes); }) : []).concat(all)), file);
      msg.innerHTML = lost.length ? '<div class="msg err">' + count(lost.length, 'paper') + ' could not be downloaded: ' + esc(lost.slice(0, 8).join(', ')) + (lost.length > 8 ? ' and more' : '') + '. Please try again.</div>' : '';
    }).then(function () { b.disabled = false; b.textContent = label; if (after) after(); });
  }
  box.addEventListener('click', function (e) {
    var t = e.target.closest('[data-zip],[data-q]'); if (!t) return;
    if (t.hasAttribute('data-q')) return setQ(t.getAttribute('data-q'));
    var s = byId(t.getAttribute('data-zip')), m = box.querySelector('#res:not([hidden]) .zmsg') || box.querySelector('.top2 + .zmsg');
    collect(s.docs.map(function (d) { return { d: d, dir: '' }; }), t, m, clean(name(s)).replace(/ /g, '-').slice(0, 80) + '.zip');
  });

  box.innerHTML = '<p class="none">Loading your shipments...</p>';
  api('/shipments').then(function (r) {
    if (r._status === 401) return onOut();
    if (!r.ok) { box.innerHTML = '<div class="msg err">' + esc(r.message || 'Your shipments could not be loaded.') + ' <a href="/portal/">Try Again</a></div>'; return; }
    if (!r.shipments.length && !r.documents.length) { box.innerHTML = '<div class="card">Your shipments and documents will appear here once YAM Logistics adds them.</div>'; return; }
    data = r; prepare(); draw();
  });
  window.onhashchange = function () { if (document.body.contains(box)) draw(); };
};
