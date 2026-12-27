/* Builds the single "KYC pack" PDF: covering note with the list of documents, the form as filled online, then every
 * uploaded document, each page with a box for the authorised person to sign, stamp and date. Runs in the browser and in Node tests.
 * build(o, PDFLib): o = { name, signers:[{name, role}], office:{lines}, ref, originals:[names], form:[[title,[[label,value]]]],
 *                         items:[{label, by, files:[{name, type, bytes}]}] }
 *   by = {name, role} on a personal paper (PAN, Aadhaar, photo), which that person signs; the signers sign everything else
 * returns { bytes, pageCount, coverPages, formPages, list, personal:[{name, pages}], notEmbedded:[file] } */
(function (root) {
  'use strict';
  var W = 595.28, H = 841.89, M = 56, YAM = 'YAM Logistics Pvt. Ltd.';
  var clean = function (s) { return String(s == null ? '' : s).replace(/₹/g, 'Rs.').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[^\x20-\x7E\xA0-\xFF]/g, '?'); };
  var who = function (o) { return o.signers.map(function (p) { return p.name + ', ' + p.role; }).join(' and '); };
  /* covering note as [style, text] rows. list = [[label, page]] */
  function cover(o, list) {
    var r = [], a = function (s, t) { r.push([s, t || '']); };
    a('note', 'On your letterhead');
    a('left', 'Date: ____ /____ /________'); a('left', 'KYC reference: ' + o.ref); a('gap');
    a('left', 'To,'); a('left', 'The KYC Desk, ' + YAM); o.office.lines.forEach(function (x) { a('left', x); }); a('gap');
    a('b', 'Subject: KYC documents of ' + o.name);
    a('p', 'Dear Sir / Madam,');
    a('p', 'Please find enclosed copies of all the documents we have given you online for our KYC. They are the same documents. Each company paper is signed and dated by ' + (o.signers.length > 1 ? 'our authorised signatories, ' : 'our authorised signatory, ') + who(o) + '.' + (o.items.some(function (x) { return x.by; }) ? ' The PAN, Aadhaar and photograph of each person are signed by that person.' : ''));
    a('p', 'These copies are being provided to ' + YAM + ' for KYC and customs clearance work.');
    if (o.originals.length) a('p', 'The signed originals of these papers are enclosed with this letter: ' + o.originals.join('; ') + '.');
    a('b', 'List of documents');
    list.forEach(function (x, i) { a('row', (i + 1) + '.|' + String(x[0]).replace(/\|/g, '/') + '|' + x[1]); });
    a('gap'); a('p', 'Yours faithfully,'); a('b', 'For ' + o.name);
    o.signers.forEach(function (p, i) { a('gap'); a('gap'); a('sign', '_______________________________'); a('sign', i ? 'Signature' : 'Signature and company stamp'); a('sign', 'Name: ' + p.name); a('sign', 'Designation: ' + p.role); });
    return r;
  }
  async function build(o, PL) {
    var rgb = PL.rgb, ink = rgb(.08, .08, .08), gray = rgb(.4, .4, .4), line = rgb(.6, .6, .6), doc = await PL.PDFDocument.create(), F = PL.StandardFonts;
    var reg = await doc.embedFont(F.Helvetica), bold = await doc.embedFont(F.HelveticaBold), it = await doc.embedFont(F.HelveticaOblique);
    var wrap = function (t, f, sz, w) { var out = [], c = ''; clean(t).split(' ').forEach(function (q) { while (q.length > 4 && f.widthOfTextAtSize(q, sz) > w) { var n0 = q.length; while (f.widthOfTextAtSize(q.slice(0, n0), sz) > w) n0--; if (c) { out.push(c); c = ''; } out.push(q.slice(0, n0)); q = q.slice(n0); } var n = c ? c + ' ' + q : q; if (c && f.widthOfTextAtSize(n, sz) > w) { out.push(c); c = q; } else c = n; }); out.push(c); return out; };
    var fit = function (t, f, sz, w) { t = clean(t); while (t.length > 4 && f.widthOfTextAtSize(t, sz) > w) t = t.slice(0, -1); return t; };
    var pages = [];
    var add = function () { var p = doc.addPage([W, H]); pages.push(p); return p; };

    /* the box on every copy */
    function box(p, by) {
      var y = 30, h = 74, x = 34, w = W - 68;
      p.drawRectangle({ x: x, y: y, width: w, height: h, borderColor: line, borderWidth: .8, color: rgb(1, 1, 1) });
      p.drawText('True copy. Being provided to ' + YAM + ' for KYC.', { x: x + 8, y: y + h - 14, size: 9, font: bold, color: ink });
      var two = !by && o.signers.length > 1, cols = by ? [['Signature of ' + by.name, x + 8, 260], ['Date', x + 337, 100]] : two ? [['Signature 1', x + 8, 120], ['Signature 2', x + 140, 120], ['Company stamp', x + 272, 115], ['Date', x + 400, 90]] : [['Signature', x + 8, 165], ['Company stamp', x + 190, 130], ['Date', x + 337, 100]];
      cols.forEach(function (c) {
        p.drawLine({ start: { x: c[1], y: y + 24 }, end: { x: c[1] + c[2], y: y + 24 }, thickness: .6, color: line });
        p.drawText(fit(c[0], reg, 7.5, c[2]), { x: c[1], y: y + 14.5, size: 7.5, font: reg, color: gray });
      });
      p.drawText(fit('Name: ' + (by ? by.name + (by.role ? ', ' + by.role : '') : two ? o.signers.map(function (q, i) { return (i + 1) + '. ' + q.name + ', ' + q.role; }).join('   ') : who(o) + ', authorised signatory'), reg, 8, w - 16), { x: x + 8, y: y + 4.5, size: 8, font: reg, color: ink });
    }

    /* 1. covering note: laid out once the page numbers are known */
    function layCover(list, draw) {
      var n = 1, p = draw ? add() : null, y = H - 110, tight = list.length > 21, fs = tight ? 8.2 : 9.2, lh = tight ? 10.2 : 11.6; // a long list is set smaller so that the note stays on one page
      var need = function (h) { if (y - h < 38) { n++; p = draw ? add() : null; y = H - 60; } };
      cover(o, list).forEach(function (r) {
        var s = r[0], t = r[1], sz = 10, f = s === 'b' ? bold : s === 'note' ? it : reg;
        if (s === 'gap') { y -= 11; return; }
        if (s === 'row') { var c = t.split('|'), L = wrap(c[1], reg, fs, W - 2 * M - 80); need(L.length * lh + 1); if (draw) { p.drawText(c[0], { x: M, y: y, size: fs, font: reg, color: ink }); p.drawText(c[2] ? 'Page ' + c[2] : 'Separate', { x: W - M - 44, y: y, size: fs, font: reg, color: ink }); } L.forEach(function (q) { if (draw) p.drawText(q, { x: M + 22, y: y, size: fs, font: reg, color: ink }); y -= lh; }); y -= 1; return; }
        var ls = wrap(t, f, sz, W - 2 * M); if (s === 'p' && /^Yours/.test(t)) need(48 + 60 * o.signers.length); need(ls.length * 13.4);
        ls.forEach(function (q) { if (draw) p.drawText(q, { x: M, y: y, size: sz, font: f, color: s === 'note' ? gray : ink }); y -= 13.4; });
        y -= (s === 'left' || s === 'sign') ? 1 : 5;
      });
      return n;
    }
    /* 2. the filled form */
    function layForm(draw) {
      var n = 1, p = draw ? add() : null, y = H - 66;
      var need = function (h) { if (y - h < 60) { n++; p = draw ? add() : null; y = H - 60; } };
      if (draw) p.drawText('KYC form, as filled online', { x: M, y: y, size: 14, font: bold, color: ink }); y -= 22;
      o.form.forEach(function (g) {
        need(46); y -= 6; if (draw) { p.drawText(clean(g[0]), { x: M, y: y, size: 10.5, font: bold, color: ink }); p.drawLine({ start: { x: M, y: y - 4 }, end: { x: W - M, y: y - 4 }, thickness: .6, color: line }); } y -= 18;
        g[1].forEach(function (v) { var L = wrap(v[1], reg, 9.5, W - 2 * M - 175); need(L.length * 12.4 + 2); if (draw) p.drawText(fit(v[0], reg, 9.5, 168), { x: M, y: y, size: 9.5, font: reg, color: gray }); L.forEach(function (q) { if (draw) p.drawText(q, { x: M + 175, y: y, size: 9.5, font: reg, color: ink }); y -= 12.4; }); y -= 2; });
      });
      need(60 + 50 * o.signers.length); y -= 16;
      if (draw) p.drawText('The details above are true and complete.', { x: M, y: y, size: 9.5, font: reg, color: ink }); y -= 46;
      o.signers.forEach(function (q, i) {
        if (draw) { p.drawLine({ start: { x: M, y: y }, end: { x: M + 190, y: y }, thickness: .6, color: line }); p.drawText(i ? 'Signature' : 'Signature and company stamp', { x: M, y: y - 11, size: 8, font: reg, color: gray }); p.drawLine({ start: { x: M + 300, y: y }, end: { x: M + 420, y: y }, thickness: .6, color: line }); p.drawText('Date', { x: M + 300, y: y - 11, size: 8, font: reg, color: gray }); p.drawText(clean('Name: ' + q.name + ', ' + q.role), { x: M, y: y - 26, size: 9.5, font: reg, color: ink }); }
        y -= 62;
      });
      return n;
    }
    /* 3. the papers */
    var parts = [], bad = [];
    for (var i = 0; i < o.items.length; i++) {
      var got = [], fs = o.items[i].files;
      for (var j = 0; j < fs.length; j++) {
        var f = fs[j], t0 = (f.type || '').toLowerCase(), nm = (f.name || '').toLowerCase();
        try {
          if (t0 === 'application/pdf' || /\.pdf$/.test(nm)) {
            var src = await PL.PDFDocument.load(f.bytes, { ignoreEncryption: true });
            if (src.isEncrypted) throw new Error('locked'); // its pages would print blank
            var ps = await doc.embedPdf(src, src.getPageIndices()); for (var q = 0; q < ps.length; q++) await ps[q].embed(); // a damaged page fails here, not when saving
            ps.forEach(function (e) { got.push([e, 0]); });
          } else if (/png/.test(t0) || /\.png$/.test(nm)) got.push([await doc.embedPng(f.bytes), 1]);
          else if (/jpe?g/.test(t0) || /\.jpe?g$/.test(nm)) got.push([await doc.embedJpg(f.bytes), 1]);
          else throw new Error('unsupported');
        } catch (e) { bad.push(f); }
      }
      parts.push(got);
    }
    var fn = layForm(false), cn = 1, list;
    for (var t = 0; t < 4; t++) {
      var at = cn + 1; list = [['KYC form, as filled online', at]]; at += fn;
      parts.forEach(function (a, k) { list.push([o.items[k].label, a.length ? at : '']); at += a.length; });
      var c2 = layCover(list, false); if (c2 === cn) break; cn = c2;
    }
    layCover(list, true); layForm(true); var personal = [];
    parts.forEach(function (a, k) {
      a.forEach(function (pt, j) {
        var p = add(), aw = W - 68, ah = H - 118 - 44;
        p.drawText(fit((k + 2) + '. ' + o.items[k].label + (a.length > 1 ? ' (' + (j + 1) + ' of ' + a.length + ')' : ''), bold, 9, W - 190), { x: 34, y: H - 26, size: 9, font: bold, color: ink });
        var img = pt[1], e = pt[0], sc = Math.min(aw / e.width, ah / e.height, img ? 1 : 1.4), op = { x: (W - e.width * sc) / 2, y: 114 + (ah - e.height * sc) / 2, width: e.width * sc, height: e.height * sc };
        if (img) p.drawImage(e, op); else p.drawPage(e, op);
        var by = o.items[k].by; box(p, by); if (by) { var mine = personal.filter(function (z) { return z.name === by.name; })[0]; if (!mine) personal.push(mine = { name: by.name, pages: [] }); mine.pages.push(pages.length); }
      });
    });
    pages.forEach(function (p, k) { var z = 'Page ' + (k + 1) + ' of ' + pages.length; p.drawText(z, { x: W - 34 - reg.widthOfTextAtSize(z, 8), y: k < cn + fn ? 24 : H - 26, size: 8, font: reg, color: gray }); if (k < cn + fn) p.drawText(clean(o.name + ', ' + o.ref), { x: M, y: 24, size: 8, font: reg, color: gray }); });
    doc.setTitle(clean('KYC pack, ' + o.name)); doc.setSubject('For ' + YAM);
    return { bytes: await doc.save(), pageCount: pages.length, coverPages: cn, formPages: fn, list: list, personal: personal, notEmbedded: bad };
  }
  root.YP = { build: build, cover: cover, clean: clean };
  if (typeof module === 'object' && module.exports) module.exports = root.YP;
})(typeof self !== 'undefined' ? self : globalThis);
