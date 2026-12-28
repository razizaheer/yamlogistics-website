// Client portal: shipments and documents (search, filters, shipment page, downloads), and what the client owes.
window.YamPapers = function (box, api, esc, onOut) {
  'use strict';
  var KIND = { yam: 'YAM Invoices', sb: 'Shipping Bills', be: 'Bills of Entry', awb: 'Air Waybills', bl: 'Bills of Lading', inv: 'Commercial Invoices', pl: 'Packing Lists', coo: 'Certificates of Origin', cepa: 'CEPA Certificates', tc: 'Terminal Charge Receipts', acm: 'ACMES Charge Receipts', 'do': 'Delivery Order Receipts', oth: 'Other Documents' };
  var ORDER = ['yam', 'sb', 'be', 'awb', 'bl', 'inv', 'pl', 'coo', 'cepa', 'tc', 'acm', 'do', 'oth'], PAGE = 25;
  var data = null, st = { tab: 'shipments', q: '', dir: '', mode: '', month: '', kind: '', n: PAGE };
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
  function byId(id) { return data.shipments.filter(function (s) { return s.id === id; })[0]; }
  function docsOf(id) { return data.documents.filter(function (d) { return d.ship === id; }).sort(function (a, b) { return ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || (a.title < b.title ? -1 : 1); }); }

  function prepare() {
    data.shipments.forEach(function (s) {
      var d = docsOf(s.id); s.count = d.length;
      // every number is kept with and without its dashes and slashes, so any way of typing it finds the shipment
      s.find = [].concat(s.refs, s.customs.map(function (c) { return c.no; }), s.awb, [s.bl], s.containers, [s.from, s.to, s.goods, s.carrier, s.dir, s.mode, s.bill], d.map(function (x) { return x.no; })).map(flat).join(' ');
    });
    data.documents.forEach(function (d) { if (!KIND[d.kind]) d.kind = 'oth'; var s = d.ship && byId(d.ship); d.find = flat(d.title) + ' ' + flat(KIND[d.kind]) + ' ' + (s ? s.find : ''); });
  }
  function hit(find, q) {
    var whole = flat(q); if (!whole || find.indexOf(whole) >= 0) return true;
    return q.split(/\s+/).map(flat).filter(Boolean).every(function (w) { return find.indexOf(w) >= 0; });
  }
  function ships() { return data.shipments.filter(function (s) { return hit(s.find, st.q) && (!st.dir || (st.dir === 'Import' ? s.dir === 'Import' : s.dir && s.dir !== 'Import')) && (!st.mode || s.mode === st.mode) && (!st.month || s.date.slice(0, 7) === st.month); }); }
  function docs() { return data.documents.filter(function (d) { return hit(d.find, st.q) && (!st.kind || d.kind === st.kind) && (!st.month || d.date.slice(0, 7) === st.month); }); }

  function options(list, cur, all) { return '<option value="">' + all + '</option>' + list.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === cur ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); }
  function shipRow(s) {
    var facts = [customs(s) && s.refs.length ? customs(s) : '', doc(s)].filter(Boolean).join(' \u00b7 ');
    var more = [s.goods, s.pkgs ? count(s.pkgs, 'package') : '', s.weight ? num(s.weight) + ' kg' : ''].filter(Boolean).join(' \u00b7 ');
    return '<a class="ship" href="#s/' + esc(s.id) + '">' + icon(s) + '<span class="sa"><b>' + esc(name(s)) + '</b><small>' + esc(facts) + '</small></span><span class="sb"><span>' + esc(route(s)) + '</span><small>' + esc(more) + '</small></span><span class="sc"><span>' + esc([s.dir, day(s.date)].filter(Boolean).join(' \u00b7 ')) + '</span>' + status(s) + '<small>' + count(s.count, 'document') + '</small></span></a>';
  }
  function docRow(d, inShip) {
    var s = !inShip && d.ship && byId(d.ship), sub = [KIND[d.kind].replace(/s$/, '').replace(/^(Bill|Certificate)s of/, '$1 of'), day(d.date), d.pages ? count(d.pages, 'page') : '', size(d.size), money(d)].filter(Boolean).join(' \u00b7 ');
    return '<div class="doc">' + paper(d.kind) + '<span class="sa"><b>' + esc(d.title) + '</b><small>' + esc(sub) + '</small>' + (s ? '<small><a href="#s/' + esc(s.id) + '">Shipment ' + esc(name(s)) + '</a></small>' : '') + '</span><span class="da"><a class="btn sm" target="_blank" rel="noopener" href="/api/portal/file/' + esc(d.id) + '">View</a> <a class="btn ghost sm" href="/api/portal/file/' + esc(d.id) + '?dl=1" download>Download</a></span></div>';
  }

  function list() {
    var s = st.tab === 'shipments', rows = s ? ships() : docs();
    var el = document.getElementById('rows'); if (!el) return;
    el.innerHTML = rows.length ? rows.slice(0, st.n).map(function (r) { return s ? shipRow(r) : docRow(r); }).join('') : '<p class="none">Nothing matches. Try fewer words or numbers, or clear the filters.</p>';
    document.getElementById('found').textContent = count(rows.length, s ? 'shipment' : 'document');
    document.getElementById('more').hidden = rows.length <= st.n;
  }
  function home() {
    var months = {}; (st.tab === 'shipments' ? data.shipments : data.documents).forEach(function (x) { if (x.date) months[x.date.slice(0, 7)] = 1; });
    var ms = Object.keys(months).sort().reverse().map(function (m) { return [m, month(m)]; }), kinds = ORDER.filter(function (k) { return data.documents.some(function (d) { return d.kind === k; }); });
    box.innerHTML = oweTile() + '<div class="find"><input id="q" type="search" autocomplete="off" placeholder="Search by shipping bill, AWB, B/L, container or invoice number" aria-label="Search shipments and documents" value="' + esc(st.q) + '"></div>' +
      '<div class="tabs" role="tablist"><button role="tab" data-t="shipments" aria-selected="' + (st.tab === 'shipments') + '">Shipments (' + data.shipments.length + ')</button><button role="tab" data-t="documents" aria-selected="' + (st.tab === 'documents') + '">Documents (' + data.documents.length + ')</button></div>' +
      '<div class="filters">' + (st.tab === 'shipments'
        ? '<select id="dir" aria-label="Export or import">' + options([['Export', 'Exports'], ['Import', 'Imports']], st.dir, 'Exports And Imports') + '</select><select id="mode" aria-label="Air or sea">' + options([['Air', 'Air'], ['Sea', 'Sea']], st.mode, 'Air And Sea') + '</select>'
        : '<select id="kind" aria-label="Document type">' + options(kinds.map(function (k) { return [k, KIND[k]]; }), st.kind, 'All Document Types') + '</select>') +
      '<select id="month" aria-label="Month">' + options(ms, st.month, 'All Months') + '</select><span class="sp"></span><span id="found" aria-live="polite"></span>' + (st.tab === 'shipments' ? '<button class="btn ghost sm" id="csv">Download List</button>' : '') + '</div>' +
      (data.partial ? '<div class="msg info">Your newest invoices could not be loaded just now. Please refresh in a few minutes.</div>' : '') +
      '<div id="rows"></div><div style="text-align:center;margin-top:14px"><button class="btn ghost" id="more">Show More</button></div>';
    document.getElementById('q').oninput = function () { st.q = this.value; st.n = PAGE; list(); };
    ['dir', 'mode', 'kind', 'month'].forEach(function (k) { var e = document.getElementById(k); if (e) e.onchange = function () { st[k] = e.value; st.n = PAGE; list(); }; });
    box.querySelector('.tabs').onclick = function (e) { var t = e.target.getAttribute('data-t'); if (t && t !== st.tab) { st.tab = t; st.month = ''; st.n = PAGE; home(); } };
    document.getElementById('more').onclick = function () { st.n += PAGE; list(); };
    if (document.getElementById('csv')) document.getElementById('csv').onclick = csv;
    list();
  }

  function fact(k, v) { return v ? '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>' : ''; }
  function ship(id) {
    var s = byId(id), d = s && docsOf(id);
    if (!s) { box.innerHTML = '<p><a href="#">&larr; All Shipments</a></p><div class="msg info">This shipment is not available.</div>'; return; }
    box.innerHTML = '<p><a href="#">&larr; All Shipments</a></p><div class="card"><div class="top2">' + icon(s) + '<div><h2>' + esc(name(s)) + '</h2><div>' + esc(route(s)) + '</div></div><span class="sp"></span>' + status(s) + '</div><dl class="facts">' +
      fact('Type', esc([s.dir, s.mode].filter(Boolean).join(', '))) +
      fact('Date', day(s.date)) +
      fact(s.dir === 'Import' ? 'Bill Of Entry' : 'Shipping Bill', s.customs.map(function (c) { return esc(c.no) + (c.d ? ' <small>dated ' + day(c.d) + '</small>' : ''); }).join('<br>')) +
      fact('Air Waybill', esc(s.awb.join(', '))) + fact('Bill Of Lading', esc(s.bl)) + fact('Containers', esc(s.containers.join(', '))) + fact('Carrier', esc(s.carrier)) +
      fact('Goods', esc(s.goods)) + fact('Packages', s.pkgs ? num(s.pkgs) : '') + fact('Gross Weight', s.weight ? num(s.weight) + ' kg' : '') + fact('YAM Invoice', esc(s.bill)) +
      '</dl></div><div class="top2" style="margin-top:22px"><h2 style="margin:0">Documents</h2><span class="sp"></span>' + (d.length > 1 ? '<button class="btn sun sm" id="zip">Download All (ZIP)</button>' : '') + '</div><div id="zmsg"></div><div style="margin-top:10px">' +
      (d.length ? d.map(function (x) { return docRow(x, true); }).join('') : '<p class="none">No documents have been added for this shipment yet.</p>') + '</div>';
    if (d.length > 1) document.getElementById('zip').onclick = function () { zipAll(s, d, this); };
    box.scrollIntoView();
  }

  // ---- what the client owes ----
  function slash(d) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(d || ''); return m ? Number(m[3]) + '/' + Number(m[2]) + '/' + m[1] : ''; }
  function cash(n, cur) { var o = { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }; return cur === 'INR' ? '\u20b9' + n.toLocaleString('en-IN', o) : cur + ' ' + n.toLocaleString('en-US', o); }
  function sums() { return data.owed.totals.map(function (t) { return cash(t.total, t.cur); }).join(' + '); }
  function age(d) { return Math.max(0, Math.round((Date.parse(data.owed.today) - Date.parse(d)) / 864e5)); }
  function days(n) { return n ? count(n, 'day') : 'Today'; }
  function unpaid() { return count(data.owed.bills.length, 'unpaid bill'); }
  function oweTile() {
    var o = data.owed; if (!o) return '';
    if (!o.bills.length) return '<div class="owe nil"><span><b>Nothing to pay</b><small>Every bill is paid. Payments counted up to ' + slash(o.upTo) + '.</small></span>' + (o.ledger ? '<a class="btn ghost" href="#ledger">See Your Ledger</a>' : '') + '</div>';
    return '<a class="owe" href="#bills"><span><small>Total you owe YAM Logistics</small><b>' + esc(sums()) + '</b><small>' + unpaid() + '. Tap to see each one</small></span><span class="go" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6l-6 6"/></svg></span></a>';
  }
  function billCard(b) {
    var a = age(b.date), v = b.service, sa = b.shipped ? age(b.shipped) : 0, ref = '', label = '', how;
    if (b.before) how = '<div><strong>Balance from before ' + slash(b.date) + '</strong><span>Brought forward from last year</span></div>';
    else if (v) { how = '<div><strong>' + esc(v.name) + '</strong><span>Service, no shipment</span></div>'; label = 'Bill of entry'; ref = v.be.join(', '); }
    else {
      how = '<div><strong>' + esc([b.dir, b.mode && 'by ' + b.mode.toLowerCase()].filter(Boolean).join(' ') || 'Shipment') + (b.order ? ', delivery order charges' : '') + '</strong><span>' + esc(route(b)) + '</span></div>';
      label = b.refs.length ? 'Your reference' : b.mode === 'Sea' ? 'Bill of lading' : b.waybills.length === 1 ? 'Air waybill' : 'Air waybills'; ref = (b.refs.length ? b.refs : b.waybills).join(', ');
    }
    return '<article class="bill"><div class="bt"><h3>' + (b.before ? 'Earlier balance' : 'Bill ' + esc(b.no) + '<small>Dated ' + slash(b.date) + '</small>') + '</h3><div class="ba">' + esc(cash(b.left, b.cur)) + (b.left < b.total ? '<small>left of ' + esc(cash(b.total, b.cur)) + '</small>' : '') + '</div></div><div class="how">' + (v || b.before ? paper('inv') : icon(b)) + how + '</div><dl>' +
      (ref ? '<div class="w"><dt>' + label + '</dt><dd>' + esc(ref) + '</dd></div>' : '') +
      (b.shipped ? '<div><dt>Shipment date</dt><dd>' + slash(b.shipped) + '<span class="ago">' + (sa ? days(sa) + ' ago' : 'today') + '</span></dd></div>' : '') +
      (b.before ? '' : '<div><dt>Unpaid for</dt><dd><span class="age' + (a > 15 ? ' late' : '') + '">' + days(a) + '</span></dd></div>') + '</dl></article>';
  }
  function bills() {
    var o = data.owed, oldest = Math.max.apply(null, o.bills.map(function (b) { return age(b.date); }));
    box.innerHTML = '<p style="margin-top:0"><a href="#">&larr; Home</a></p><div class="osum"><small>Total you owe YAM Logistics</small><b>' + esc(sums()) + '</b><small>' + unpaid() + ', oldest ' + days(oldest).toLowerCase() + '</small><p>Payments we received up to ' + slash(o.upTo) + ' are counted. Paid after that? It comes off here once we match it. If you deduct TDS, your payment will be lower by that much.</p>' + (o.ledger ? '<a class="btn sun" href="#ledger">See Your Ledger</a>' : '') + '</div>' +
      '<div class="obar"><h2>Unpaid Bills</h2><select id="osort" aria-label="Order of bills">' + [['', 'Oldest first'], ['new', 'Newest first'], ['big', 'Largest first']].map(function (x) { return '<option value="' + x[0] + '">' + x[1] + '</option>'; }).join('') + '</select></div><div id="olist"></div>' +
      '<p class="oend">Days are counted from the bill date, up to ' + slash(o.today) + '. Bills are payable within 15 days, and yellow means more than 15 days. A payment made without naming a bill is taken off your oldest bill first.</p>';
    var pick = document.getElementById('osort');
    pick.onchange = function () {
      var l = o.bills.slice(); if (pick.value === 'new') l.reverse(); if (pick.value === 'big') l.sort(function (x, y) { return y.left - x.left; });
      document.getElementById('olist').innerHTML = l.map(billCard).join('');
    };
    pick.onchange(); window.scrollTo(0, 0);
  }
  // ---- the client's own ledger: every bill and every payment, with the balance after each ----
  function bal(n, cur) { return n < 0 ? cash(-n, cur) + ' in advance' : cash(n, cur); }
  function entry(r) { // what one line is, in words: [title, details, reference]
    if (r.no) {
      var v = r.service, ref = v ? '' : r.refs.join(', '), how = v ? v.name + (v.be.length ? ', bill of entry ' + v.be.join(', ') : '') : ([r.dir, r.mode && 'by ' + r.mode.toLowerCase()].filter(Boolean).join(' ') || 'Shipment') + (r.order ? ', delivery order charges' : '');
      return ['Bill ' + r.no, [how, v ? '' : route(r)].filter(Boolean).join(', '), ref];
    }
    return [r.paid ? 'Payment received' : 'TDS you deducted', '', ''];
  }
  function closing(l) { return l.closing > 0 ? 'You owe YAM Logistics' : l.closing < 0 ? 'Paid in advance' : 'Nothing to pay'; }
  function before(l) { return l.opening < 0 ? 'Paid in advance last year' : 'Balance from before'; }
  function ledgerTable(l) {
    var c = l.cur, B = 0, P = 0, T = 0; l.rows.forEach(function (r) { B += r.bill || 0; P += r.paid || 0; T += r.tds || 0; });
    function box1(k, n, cls) { return '<div' + (cls ? ' class="' + cls + '"' : '') + '><small>' + k + '</small><b>' + esc(cash(Math.round(n * 100) / 100, c)) + '</b></div>'; }
    function tr(cls, d, e, bill, paid, b) { return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td class="d">' + slash(d) + '</td><td class="e">' + e + '</td><td class="n amt">' + bill + '</td><td class="n in amt">' + paid + '</td><td class="n bal">' + esc(b) + '</td></tr>'; }
    return '<div class="lsum">' + (l.opening ? box1(l.opening < 0 ? before(l) : 'Balance from before ' + slash(l.from), Math.abs(l.opening)) : '') + box1('Bills raised', B) + box1('Payments received', P) + (T ? box1('TDS you deducted', T) : '') + box1(l.closing < 0 ? 'Paid in advance' : 'You owe now', Math.abs(l.closing), 'due') + '</div>' +
      '<div class="led"><table><thead><tr><th>Date</th><th>Entry</th><th class="n">Bill</th><th class="n">Paid</th><th class="n">Balance</th></tr></thead><tbody>' +
      (l.opening ? tr('', l.from, '<b>' + before(l) + '</b><small>Brought forward from last year</small>', '', '', bal(l.opening, c)) : '') +
      l.rows.map(function (r) {
        var e = entry(r);
        return r.no ? tr('', r.date, '<b>' + esc(e[0]) + '</b><small>' + esc(e[1]) + '</small>' + (e[2] ? '<small>Your reference: ' + esc(e[2]) + '</small>' : ''), esc(cash(r.bill, c)), '', bal(r.balance, c))
          : tr('pay', r.date, '<b>' + e[0] + '</b>' + (r.paid && r.tds ? '<small>' + esc(cash(r.paid, c)) + ' paid, plus ' + esc(cash(r.tds, c)) + ' TDS you deducted</small>' : ''), '', esc(cash(Math.round((r.paid + r.tds) * 100) / 100, c)), bal(r.balance, c));
      }).join('') + tr('end', data.owed.today, '<b>' + closing(l) + '</b>', '', '', cash(Math.abs(l.closing), c)) + '</tbody></table></div>';
  }
  function ledger() {
    var o = data.owed;
    box.innerHTML = '<p style="margin-top:0">' + (o.bills.length ? '<a href="#bills">&larr; Total Owed</a>' : '<a href="#">&larr; Home</a>') + '</p><div class="lhead"><div><h2>Your Ledger</h2><p>' + slash(o.ledger[0].from) + ' to ' + slash(o.today) + '. Payments counted up to ' + slash(o.upTo) + '.</p></div><button class="btn ghost" id="lcsv">Download For Excel</button></div>' +
      o.ledger.map(function (l) { return (o.ledger.length > 1 ? '<h3>Bills In ' + esc(l.cur) + '</h3>' : '') + ledgerTable(l); }).join('');
    document.getElementById('lcsv').onclick = function () {
      var rows = [['Date', 'Entry', 'Details', 'Your Reference', 'Currency', 'Bill', 'Paid', 'TDS Deducted', 'Balance']];
      o.ledger.forEach(function (l) {
        if (l.opening) rows.push([slash(l.from), before(l), 'Brought forward from last year', '', l.cur, '', '', '', l.opening]);
        l.rows.forEach(function (r) { var e = entry(r); rows.push([slash(r.date), e[0], e[1], e[2], l.cur, r.no ? r.bill : '', r.no ? '' : r.paid, r.tds || '', r.balance]); });
        rows.push([slash(o.today), closing(l), '', '', l.cur, '', '', '', l.closing]);
      });
      sheet(rows, 'YAM-ledger.csv');
    };
    window.scrollTo(0, 0);
  }
  function draw() {
    if (!data) return; var m = /^#s\/([a-z0-9]+)$/.exec(location.hash), led = location.hash === '#ledger' && data.owed && data.owed.ledger, owe = location.hash === '#bills' && data.owed && data.owed.bills.length;
    box.parentNode.classList.toggle('only', !!(owe || led)); // these pages stand alone: no welcome line above them, no account tiles below
    if (led) ledger(); else if (owe) bills(); else if (m) ship(m[1]); else home();
  }

  function save(blob, file) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000); }
  function sheet(rows, file) {
    // a leading apostrophe stops a spreadsheet from running text that looks like a formula
    function c(v) { if (typeof v === 'number') return String(v); v = String(v == null ? '' : v); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }
    save(new Blob(['\ufeff' + rows.map(function (r) { return r.map(c).join(','); }).join('\r\n')], { type: 'text/csv' }), file);
  }
  function csv() {
    var rows = [['Date', 'Type', 'Mode', 'Your Reference', 'Shipping Bill / Bill Of Entry', 'Cleared On', 'AWB', 'B/L', 'Containers', 'From', 'To', 'Packages', 'Gross Weight (kg)', 'Goods', 'YAM Invoice']].concat(ships().map(function (s) { return [s.date, s.dir, s.mode, s.refs.join(', '), s.customs.map(function (x) { return x.no; }).join(', '), s.cleared, s.awb.join(', '), s.bl, s.containers.join(', '), s.from, s.to, s.pkgs, s.weight, s.goods, s.bill]; }));
    sheet(rows, 'YAM-shipments.csv');
  }

  // A plain (uncompressed) ZIP made in the browser: the files are PDFs, which do not get smaller.
  var T; function crc(b) { if (!T) { T = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; } } var r = -1; for (var i = 0; i < b.length; i++) r = T[(r ^ b[i]) & 255] ^ (r >>> 8); return (r ^ -1) >>> 0; }
  function zip(files) {
    var out = [], dir = [], at = 0, now = new Date(), tm = now.getHours() << 11 | now.getMinutes() << 5, dt = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate();
    files.forEach(function (f) {
      var nm = new TextEncoder().encode(f.name), v = new DataView(new ArrayBuffer(26)), sum = crc(f.bytes), n = f.bytes.length;
      v.setUint16(0, 20, true); v.setUint16(2, 2048, true); v.setUint16(6, tm, true); v.setUint16(8, dt, true); v.setUint32(10, sum, true); v.setUint32(14, n, true); v.setUint32(18, n, true); v.setUint16(22, nm.length, true);
      out.push(new Uint8Array([80, 75, 3, 4]), v.buffer, nm, f.bytes);
      var e = new DataView(new ArrayBuffer(16)); e.setUint32(12, at, true);
      dir.push(new Uint8Array([80, 75, 1, 2, 20, 0]), v.buffer, e.buffer.slice(2), nm); at += 30 + nm.length + n;
    });
    var ds = dir.reduce(function (a, x) { return a + x.byteLength; }, 0), z = new DataView(new ArrayBuffer(22));
    z.setUint32(0, 0x06054b50, true); z.setUint16(8, files.length, true); z.setUint16(10, files.length, true); z.setUint32(12, ds, true); z.setUint32(16, at, true);
    return new Blob(out.concat(dir, [z.buffer]), { type: 'application/zip' });
  }
  function zipAll(s, d, b) {
    var files = [], used = {}, msg = document.getElementById('zmsg'), label = b.textContent; b.disabled = true; msg.innerHTML = '';
    d.reduce(function (p, x, i) {
      return p.then(function () { b.textContent = 'Getting ' + (i + 1) + ' of ' + d.length + '...'; return fetch('/api/portal/file/' + x.id + '?dl=1', { credentials: 'same-origin' }); }).then(function (r) {
        if (!r.ok) throw new Error(x.title);
        var ext = { 'image/jpeg': '.jpg', 'image/png': '.png' }[r.headers.get('content-type')] || '.pdf', nm = x.title.replace(/[^A-Za-z0-9 ._()-]+/g, '-'), n = nm, k = 2; while (used[n]) n = nm + ' (' + k++ + ')'; used[n] = 1;
        return r.arrayBuffer().then(function (a) { files.push({ name: n + ext, bytes: new Uint8Array(a) }); });
      });
    }, Promise.resolve()).then(function () { save(zip(files), name(s).replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 80) + '.zip'); }, function (e) { msg.innerHTML = '<div class="msg err">Could not get "' + esc(e.message) + '". Please try again, or download the documents one by one.</div>'; }).then(function () { b.disabled = false; b.textContent = label; });
  }

  box.innerHTML = '<p class="none">Loading your shipments...</p>';
  api('/shipments').then(function (r) {
    if (r._status === 401) return onOut();
    if (!r.ok) { box.innerHTML = '<div class="msg err">' + esc(r.message || 'Your shipments could not be loaded.') + ' <a href="/portal/">Try Again</a></div>'; return; }
    if (!r.shipments.length && !r.documents.length) { box.innerHTML = '<div class="card">Your shipments and documents will appear here once YAM Logistics adds them.</div>'; return; }
    if (!r.shipments.length) st.tab = 'documents'; // papers without a shipment: open on them, not on an empty list
    data = r; prepare(); draw();
  });
  window.onhashchange = function () { if (document.body.contains(box)) draw(); };
};
