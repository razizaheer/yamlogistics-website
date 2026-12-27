// Paper search for the client portal and the staff page: one number finds the paper that carries it, every paper of the same
// shipment, and what is missing. It only ever works on the list the server sent: a client's list holds that client's papers alone.
(function (root) {
  'use strict';
  var ONE = { yam: 'YAM Bill', sb: 'Shipping Bill', be: 'Bill Of Entry', awb: 'Air Waybill', hawb: 'House Air Waybill', bl: 'Bill Of Lading', inv: 'Commercial Invoice', pl: 'Packing List', coo: 'Certificate Of Origin', cepa: 'CEPA Certificate', tc: 'TC Receipt', acm: 'ACMES Receipt', 'do': 'DO Receipt', oth: 'Other Document', con: 'Container' };
  var ORDER = ['awb', 'hawb', 'bl', 'con', 'sb', 'be', 'tc', 'acm', 'do', 'inv', 'pl', 'yam', 'coo', 'cepa', 'oth'];
  function flat(s) { return String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function rank(k) { var i = ORDER.indexOf(k); return i < 0 ? 99 : i; }
  // a paper's own number: kept with it, or the first word with a digit in its name
  function own(d) { if (d.no) return String(d.no); var m = /(?:^|\s)([A-Z0-9][A-Z0-9\/._-]*)/gi, x; while ((x = m.exec(String(d.title || '').replace(/\(.*$/, '')))) if (/\d/.test(x[1])) return x[1]; return ''; }
  function printed(d) { return String(d.nos || '').split(' ').filter(Boolean).map(function (x) { var i = x.indexOf(':'); return { k: x.slice(0, i), no: x.slice(i + 1) }; }).filter(function (x) { return x.k && x.no; }); }

  function build(data) {
    var ships = data.shipments, docs = data.documents, at = {}, ix = { ships: ships, docs: docs, loose: [] };
    function put(k, no, s) { var f = k + ':' + flat(no); if (f.length > k.length + 3) { var l = at[f] = at[f] || []; if (l.indexOf(s) < 0) l.push(s); } }
    ships.forEach(function (s) {
      s.docs = []; s.nums = [];
      s.customs.forEach(function (c) { add(s, c.t === 'BOE' ? 'be' : 'sb', c.no); });
      s.awb.forEach(function (n) { add(s, 'awb', n); }); if (s.bl) add(s, 'bl', s.bl);
      s.containers.forEach(function (n) { add(s, 'con', n); }); s.refs.forEach(function (n) { add(s, 'inv', n); }); if (s.bill) add(s, 'yam', s.bill);
      s.nums.forEach(function (n) { if (n.k !== 'inv' && n.k !== 'con') put(n.k, n.no, s); });
    });
    function add(s, k, no) { var f = flat(no); if (f && !s.nums.some(function (n) { return n.k === k && n.f === f; })) s.nums.push({ k: k, no: String(no), f: f }); }
    var byId = {}; ships.forEach(function (s) { byId[s.id] = s; });
    docs.forEach(function (d) {
      d.own = own(d); d.f = flat(d.own); d.printed = printed(d);
      var to = d.ship && byId[d.ship] ? [byId[d.ship]] : [];
      // the same paper can cover more than one shipment: one air waybill, one bill or one receipt with several shipping bills
      var by = d.f ? [{ k: d.kind, no: d.f }] : []; if (d.kind === 'tc' || d.kind === 'acm' || d.kind === 'do') { var c = d.printed.filter(function (n) { return n.k === 'sb' || n.k === 'be'; }); by = by.concat(c.length ? c : d.printed.filter(function (n) { return n.k !== 'hawb'; })); } // its customs numbers say exactly which shipments; the air waybill only when there are none
      by.forEach(function (n) { (at[n.k + ':' + flat(n.no)] || []).forEach(function (s) { if (to.indexOf(s) < 0) to.push(s); }); });
      to.forEach(function (s) { s.docs.push(d); }); d.ships = to; if (!to.length) ix.loose.push(d);
      if (d.ship && byId[d.ship]) d.printed.forEach(function (n) { if (n.k === 'hawb') add(byId[d.ship], 'hawb', n.no); });
    });
    ships.forEach(function (s) {
      // a paper whose name carries no number takes the shipment's number when there is only one it could be
      s.docs.forEach(function (d) { if (d.f) return; var k = d.kind === 'pl' ? 'inv' : d.kind, l = s.nums.filter(function (n) { return n.k === k; }); if (l.length === 1 && s.docs.filter(function (x) { return x.kind === d.kind; }).length === 1) { d.own = l[0].no; d.f = l[0].f; } });
      s.docs.forEach(function (d) { if (d.f && d.kind !== 'pl' && d.kind !== 'oth') add(s, d.kind, d.own); });
      s.docs.sort(function (a, b) { return rank(a.kind) - rank(b.kind) || (a.title < b.title ? -1 : 1); }); s.nums.sort(function (a, b) { return rank(a.k) - rank(b.k); });
      s.text = [s.company, s.from, s.to, s.goods, s.carrier, s.dir, s.mode].map(flat).join(' ');
    });
    ix.link = function (s) { // a re-export shipping bill lists the bills of entry its goods came in on
      var out = []; function go(x, why) { if (x !== s && !out.some(function (o) { return o.s === x; })) out.push({ s: x, why: why }); }
      s.docs.forEach(function (d) { if (d.kind === 'sb') d.printed.forEach(function (n) { if (n.k === 'be') (at['be:' + flat(n.no)] || []).forEach(function (x) { go(x, 'in'); }); }); });
      s.nums.forEach(function (n) { if (n.k === 'be') ships.forEach(function (x) { if (x.docs.some(function (d) { return d.kind === 'sb' && d.printed.some(function (p) { return p.k === 'be' && flat(p.no) === n.f; }); })) go(x, 'out'); }); });
      return out;
    };
    return ix;
  }

  function same(a, b) { return a === b || (a.length > 4 && b.length > 4 && (a.indexOf(b) >= 0 || b.indexOf(a) >= 0)); }
  // What should be there and is not. A number with no copy is named; a kind is only called missing when no paper could be it.
  function missing(s, staff) {
    var out = [], has = function (k) { return s.docs.filter(function (d) { return d.kind === k; }); }, nos = function (k) { return s.nums.filter(function (n) { return n.k === k; }).map(function (n) { return n.no; }); };
    function each(k, list) {
      var d = has(k), left = list.filter(function (no) { return !d.some(function (x) { return same(x.f, flat(no)); }); }), spare = d.filter(function (x) { return !list.some(function (no) { return same(x.f, flat(no)); }); }).length;
      left.slice(spare).forEach(function (no) { out.push({ k: k, no: no, f: flat(no) }); });
    }
    each('awb', s.awb); each('bl', s.bl ? [s.bl] : []);
    each('sb', nos('sb')); each('be', nos('be')); each('inv', s.refs); each('pl', s.refs);
    if (s.bill || staff) { if (!has('yam').length) out.push({ k: 'yam', no: s.bill || '', f: flat(s.bill) }); }
    if (staff && s.mode === 'Air') { if (!has('tc').length) out.push({ k: 'tc', no: '', f: '' }); if (s.dir !== 'Import' && !has('acm').length) out.push({ k: 'acm', no: '', f: '' }); }
    if (staff && s.mode === 'Air' && !s.awb.length && !has('awb').length) out.push({ k: 'awb', no: '', f: '' });
    if (staff && s.mode === 'Sea' && !s.bl && !has('bl').length) out.push({ k: 'bl', no: '', f: '' });
    return out.sort(function (a, b) { return rank(a.k) - rank(b.k); });
  }

  function terms(q) {
    return String(q || '').split(/[,;\n]+/).map(function (t) { var u = t.replace(/^\s*(?:m?awb|hawb|[mh]?bl|b\/l|sb|boe?|be|tc|acmes|bill|invoice|inv|container)\b(?:\s*(?:no|number))?[\s.:#-]*/i, ''); return flat(u).length > 2 && /\d/.test(u) ? u.trim() : t.trim(); }).filter(function (t) { return flat(t); });
  }
  function score(n, f) { return n === f ? 3 : n.slice(-f.length) === f ? 2 : n.indexOf(f) >= 0 ? 1 : 0; }
  // { ready, one, ships: [{ s, score, hits }], loose: [d] }: `one` is set when a single shipment is plainly meant
  function search(ix, q) {
    var ts = terms(q), fs = ts.map(flat).filter(function (f) { return f.length > 2; }), out = { ready: fs.length > 0, one: null, ships: [], loose: [] };
    if (!fs.length) return out;
    ix.ships.forEach(function (s) {
      var best = 0, hits = [];
      s.nums.forEach(function (n) { fs.forEach(function (f) { var c = score(n.f, f); if (c) { hits.push({ k: n.k, no: n.no, f: n.f, c: c }); if (c > best) best = c; } }); });
      if (!best) { ts.forEach(function (t) { var w = t.split(/\s+/).map(flat).filter(Boolean); if (flat(t).length > 2 && (s.text.indexOf(flat(t)) >= 0 || w.every(function (x) { return s.text.indexOf(x) >= 0; }))) best = 0.5; }); }
      if (best) out.ships.push({ s: s, score: best, hits: hits.sort(function (a, b) { return b.c - a.c || rank(a.k) - rank(b.k); }) });
    });
    ix.loose.forEach(function (d) { if (d.f && fs.some(function (f) { return score(d.f, f); })) out.loose.push(d); });
    out.ships.sort(function (a, b) { return b.score - a.score || (a.s.date < b.s.date ? 1 : a.s.date > b.s.date ? -1 : 0); });
    // The best matches all point at one number: that paper is the answer. (One air waybill can cover two shipments: the other one is listed under it.)
    var top = out.ships.filter(function (r) { return r.score === out.ships[0].score; }), h = top.length && top[0].hits[0];
    if (h ? top.every(function (r) { return r.hits[0].k === h.k && r.hits[0].f === h.f; }) : out.ships.length === 1 && !out.loose.length) out.one = top[0];
    return out;
  }
  // is this paper the one that was asked for?
  function isHit(d, hits) { return hits.some(function (h) { return d.f && d.f === h.f && (d.kind === h.k || (d.kind === 'pl' && h.k === 'inv')); }); }

  function year(date) { var p = String(date || '').split('-').map(Number); if (!p[0] || !p[1]) return ''; var a = p[1] > 3 ? p[0] : p[0] - 1; return a + '-' + String(a + 1).slice(2); }
  // A shipment belongs to a financial year by its own date or by the date of any bill or receipt on it, so a shipment over 31 March is in both.
  function years(ix) {
    var y = {}; function put(v, s, d) { if (!v) return; y[v] = y[v] || { ships: [], loose: [] }; if (s && y[v].ships.indexOf(s) < 0) y[v].ships.push(s); if (d) y[v].loose.push(d); }
    ix.ships.forEach(function (s) { put(year(s.date), s); s.docs.forEach(function (d) { if (['yam', 'tc', 'acm', 'do'].indexOf(d.kind) >= 0) put(year(d.date), s); }); });
    ix.loose.forEach(function (d) { put(year(d.date), null, d); });
    return Object.keys(y).sort().reverse().map(function (k) { return { year: k, ships: y[k].ships, loose: y[k].loose }; });
  }
  var api = { ONE: ONE, ORDER: ORDER, flat: flat, build: build, search: search, missing: missing, isHit: isHit, years: years, year: year };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.YamFind = api;
})(typeof window === 'object' ? window : this);
