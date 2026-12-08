/* Builds the single "KYC pack" PDF: covering letter + document index + every uploaded document,
 * each page carrying a self-attestation strip (signature / stamp / date) for the client to sign.
 * Runs in the browser (pdf-lib from CDN as global PDFLib) and in Node tests (require('pdf-lib')).
 */
(function (root) {
  'use strict';
  var PL = (typeof PDFLib !== 'undefined') ? PDFLib : (typeof require === 'function' ? require('pdf-lib') : null);
  var A4 = [595.28, 841.89];
  var M = 50;

  function clean(s) { // Helvetica (WinAnsi) cannot draw every character
    return String(s == null ? '' : s)
      .replace(/₹/g, 'Rs.').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/•/g, '-')
      .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '?');
  }
  function wrap(font, text, size, maxW) {
    var out = [];
    String(text).split('\n').forEach(function (para) {
      var words = clean(para).split(' '), line = '';
      if (!para.trim()) { out.push(''); return; }
      words.forEach(function (w) {
        var t = line ? line + ' ' + w : w;
        if (font.widthOfTextAtSize(t, size) > maxW && line) { out.push(line); line = w; } else line = t;
      });
      out.push(line);
    });
    return out;
  }

  function Writer(doc, fonts, rgb) {
    var w = { page: null, y: 0, top: 0 };
    w.newPage = function (topSpace) {
      w.page = doc.addPage(A4); w.top = A4[1] - (topSpace == null ? M : topSpace); w.y = w.top; return w.page;
    };
    w.bottom = M + 30;
    w.need = function (h) { if (w.y - h < w.bottom) { w.newPage(); } };
    w.text = function (t, o) {
      o = o || {}; var size = o.size || 10.5, f = o.bold ? fonts.bold : (o.italic ? fonts.italic : fonts.reg), lh = o.lh || size * 1.38;
      var lines = wrap(f, t, size, (o.width || (A4[0] - 2 * M)) - (o.indent || 0));
      lines.forEach(function (ln) {
        w.need(lh);
        if (ln) w.page.drawText(ln, { x: M + (o.indent || 0), y: w.y - size, size: size, font: f, color: o.color || rgb(0.1, 0.1, 0.1) });
        w.y -= lh;
      });
      if (o.after) w.y -= o.after;
    };
    w.gap = function (h) { w.y -= h; };
    w.line = function () { w.need(8); w.page.drawLine({ start: { x: M, y: w.y }, end: { x: A4[0] - M, y: w.y }, thickness: 0.6, color: rgb(0.7, 0.7, 0.7) }); w.y -= 8; };
    return w;
  }

  function attestStrip(page, fonts, rgb, ctx, pageNo, pageTotal, area) {
    // Header: pack/ref/doc; footer: attestation block with signature, seal, date.
    var W = page.getWidth(), H = page.getHeight(), gray = rgb(0.35, 0.35, 0.35);
    page.drawText(clean(ctx.ref + '  |  ' + ctx.docLabel + (pageTotal > 1 ? '  (page ' + pageNo + ' of ' + pageTotal + ')' : '')), { x: 28, y: H - 22, size: 8, font: fonts.reg, color: gray });
    page.drawText(clean(ctx.clientName), { x: W - 28 - fonts.reg.widthOfTextAtSize(clean(ctx.clientName), 8), y: H - 22, size: 8, font: fonts.reg, color: gray });
    var y0 = 14, h = 54;
    page.drawRectangle({ x: 28, y: y0, width: W - 56, height: h, borderColor: rgb(0.55, 0.55, 0.55), borderWidth: 0.6, color: rgb(1, 1, 1) });
    page.drawText(clean('Self-attested true copy of the original, submitted to ' + ctx.yamName + ' for KYC / Customs Broker appointment.'), { x: 34, y: y0 + h - 12, size: 7.5, font: fonts.bold, color: gray });
    page.drawText('Signature of authorised signatory', { x: 34, y: y0 + 6, size: 7, font: fonts.reg, color: gray });
    page.drawText('Name / designation', { x: 200, y: y0 + 6, size: 7, font: fonts.reg, color: gray });
    page.drawText('Company seal', { x: 350, y: y0 + 6, size: 7, font: fonts.reg, color: gray });
    page.drawText('Date', { x: 480, y: y0 + 6, size: 7, font: fonts.reg, color: gray });
    [34, 200, 350, 480].forEach(function (x, i) {
      page.drawLine({ start: { x: x, y: y0 + 16 }, end: { x: x + [155, 140, 90, 70][i], y: y0 + 16 }, thickness: 0.4, color: rgb(0.6, 0.6, 0.6) });
    });
  }

  function coverLetterLines(S, cfg, ref, items, dateStr) {
    var co = cfg.company, e = S.entity || {}, cname = e.legalName || '[Entity name]';
    var role = S.role === 'import' ? 'import' : S.role === 'export' ? 'export' : 'import and export';
    var sig = (S.people || []).filter(function (p) { return p.signatory; });
    var lines = [];
    lines.push('Date: ' + dateStr);
    lines.push('Ref: ' + ref);
    lines.push('');
    lines.push('To,');
    lines.push('The Director / KYC Desk');
    lines.push(co.name);
    lines.push(co.address.join(', '));
    lines.push('');
    lines.push('Subject: Appointment of ' + co.short + ' as our Customs Broker and submission of KYC documents');
    lines.push('');
    lines.push('Dear Sir / Madam,');
    lines.push('');
    lines.push('1. We, ' + cname + (e.tradeName ? ' (trading as ' + e.tradeName + ')' : '') + ', ' + (S.constitutionLabel || '') + ', having our registered office at ' + (S.addrLine || '[address]') + ', ' +
      'hold IEC ' + (e.iec || '[IEC]') + (e.pan ? ' and PAN ' + e.pan : '') + ((S.gstins && S.gstins.length) ? ' and GSTIN ' + S.gstins.join(', ') : '') + '.');
    lines.push('');
    lines.push('2. We hereby authorise ' + co.name + ', Customs Broker licence no. ' + co.licence + ', and its F-card / G-card holders and employees authorised under the Customs Brokers Licensing Regulations, 2018, to act on our behalf as our Customs Broker for the ' + role + ' of our goods, including filing Bills of Entry, Shipping Bills and related declarations, uploading documents on e-Sanchit, paying duty and other charges, and representing us before Customs authorities, with effect from the date of this letter until we withdraw it in writing.');
    lines.push('');
    lines.push('3. In support of this appointment and so that you can verify our identity, our IEC and GSTIN, and our functioning at the declared address, we are sharing our KYC with you. The documents enclosed are listed in the Index that follows this letter. Each page has been self-attested by our authorised signatory.');
    lines.push('');
    lines.push('4. We declare and undertake that:');
    lines.push('   (a) the particulars and documents given are true, correct and complete, and the documents are true copies of the originals;');
    lines.push('   (b) we shall inform you in writing within ' + (cfg.noticeDays || 7) + ' days of any change in our name, constitution, address, directors / partners / proprietor, authorised signatories, IEC, GSTIN or bank details, and of any suspension or cancellation of our IEC or registrations;');
    lines.push('   (c) we shall give you correct, complete and timely documents and information for each consignment, and are responsible for the declarations made in them;');
    lines.push('   (d) you may verify any detail or document with the issuing authority, the GST / DGFT / ICEGATE / MCA systems, our bank, or any independent source, and keep the KYC records for the period required by law;');
    lines.push('   (e) we consent to ' + co.short + ' storing and using this information and these documents for compliance, customs filing, billing and statutory reporting. Aadhaar, where shared, is a masked copy only.');
    lines.push('');
    lines.push('Enclosures: KYC pack, ' + items.length + ' document' + (items.length === 1 ? '' : 's') + ' (see Index).');
    lines.push('');
    lines.push('Yours faithfully,');
    lines.push('For ' + cname);
    return { lines: lines, sig: sig };
  }

  async function buildPack(S, files, cfg, opts) {
    opts = opts || {};
    var doc = await PL.PDFDocument.create();
    var rgb = PL.rgb;
    var fonts = { reg: await doc.embedFont(PL.StandardFonts.Helvetica), bold: await doc.embedFont(PL.StandardFonts.HelveticaBold), italic: await doc.embedFont(PL.StandardFonts.HelveticaOblique) };
    var co = cfg.company, ref = S.ref || 'DRAFT', e = S.entity || {};
    var ctx0 = { ref: ref, clientName: e.legalName || '', yamName: co.name };
    var dateStr = (opts.date || new Date()).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
    doc.setTitle('KYC pack - ' + (e.legalName || ref)); doc.setAuthor(e.legalName || ''); doc.setSubject('Submitted to ' + co.name);

    // flatten the file list
    var items = [];
    (files || []).forEach(function (f) { items.push(f); });

    // ---- 1. Covering letter (top 4.5 cm left blank for the client's letterhead) ----
    var w = Writer(doc, fonts, rgb);
    w.newPage(160);
    w.bottom = 110;
    var cl = coverLetterLines(S, cfg, ref, items, dateStr);
    cl.lines.forEach(function (ln) { var sub = /^ {3}\(/.test(ln); w.text(sub ? ln.trim() : ln, { size: 9.2, lh: ln === '' ? 4 : 11.4, indent: sub ? 16 : 0 }); });
    w.gap(14);
    w.need(78);
    w.text('______________________________', { size: 10 });
    w.text('Authorised signatory (signature and company seal)', { size: 8.5, color: rgb(0.35, 0.35, 0.35) });
    var sg = cl.sig[0];
    w.text('Name: ' + (sg ? sg.name : '______________________') + '    Designation: ' + (sg ? (sg.designation || sg.role) : '______________________'), { size: 9.5 });
    w.text('Place: ______________    Date: ______________', { size: 9.5 });
    var letterPages = doc.getPageCount();

    // ---- 2. Index + summary ----
    w.bottom = M + 30;
    w.newPage();
    w.text('KYC pack - index of documents', { bold: true, size: 14, after: 4 });
    w.text(clean((e.legalName || '') + '   |   Ref ' + ref + '   |   ' + (S.constitutionLabel || '')), { size: 9.5, color: rgb(0.3, 0.3, 0.3), after: 6 });
    w.line();
    var idxPage = doc.getPageCount();
    // reserve: we fill page numbers after embedding, so build rows later. Draw header now.
    var rows = [];

    // ---- 3. Documents ----
    var notEmbedded = [];
    for (var i = 0; i < items.length; i++) {
      var f = items[i], first = doc.getPageCount() + 1, pages = 0, label = f.slotLabel + ' - ' + f.name;
      try {
        var t = (f.type || '').toLowerCase(), nm = (f.name || '').toLowerCase();
        if (t === 'application/pdf' || /\.pdf$/.test(nm)) {
          var src = await PL.PDFDocument.load(f.bytes, { ignoreEncryption: true });
          var embedded = await doc.embedPdf(src, src.getPageIndices());
          for (var pi = 0; pi < embedded.length; pi++) {
            var ep = embedded[pi], pg2 = doc.addPage(A4);
            var availW = A4[0] - 56, availH = A4[1] - 40 - 80;
            var sc = Math.min(availW / ep.width, availH / ep.height, 1.6);
            var dw = ep.width * sc, dh = ep.height * sc;
            pg2.drawPage(ep, { x: (A4[0] - dw) / 2, y: 78 + (availH - dh) / 2, width: dw, height: dh });
            attestStrip(pg2, fonts, rgb, { ref: ref, docLabel: label, clientName: e.legalName || '', yamName: co.name }, pi + 1, embedded.length);
          }
          pages = embedded.length;
        } else if (/jpe?g/.test(t) || /\.jpe?g$/.test(nm) || /png/.test(t) || /\.png$/.test(nm)) {
          var img = (/png/.test(t) || /\.png$/.test(nm)) ? await doc.embedPng(f.bytes) : await doc.embedJpg(f.bytes);
          var pg3 = doc.addPage(A4);
          var aw = A4[0] - 56, ah = A4[1] - 40 - 80, s2 = Math.min(aw / img.width, ah / img.height, 1);
          var iw = img.width * s2, ih = img.height * s2;
          pg3.drawImage(img, { x: (A4[0] - iw) / 2, y: 78 + (ah - ih) / 2, width: iw, height: ih });
          attestStrip(pg3, fonts, rgb, { ref: ref, docLabel: label, clientName: e.legalName || '', yamName: co.name }, 1, 1);
          pages = 1;
        } else {
          throw new Error('unsupported');
        }
        rows.push({ no: rows.length + 1, label: f.slotLabel, name: f.name, page: first, pages: pages, note: '' });
      } catch (err) {
        notEmbedded.push(f);
        rows.push({ no: rows.length + 1, label: f.slotLabel, name: f.name, page: null, pages: 0, note: 'sent separately (not printable in this pack)' });
      }
    }

    // ---- fill index (insert after the letter) ----
    var idx = doc.getPage(idxPage - 1);
    var y = idx.getHeight() - M - 62, iw0 = A4[0] - 2 * M;
    function cell(t, x, yy, size, bold, maxW) {
      var s = clean(t); var f = bold ? fonts.bold : fonts.reg;
      while (s.length > 3 && f.widthOfTextAtSize(s, size) > maxW) s = s.slice(0, -2);
      idx.drawText(s, { x: x, y: yy, size: size, font: f, color: rgb(0.1, 0.1, 0.1) });
    }
    cell('#', M, y, 9, true, 20); cell('Document', M + 24, y, 9, true, 170); cell('File', M + 200, y, 9, true, 190); cell('Page', M + 400, y, 9, true, 40); cell('Note', M + 440, y, 9, true, 60);
    y -= 14;
    var overflowRows = [];
    rows.forEach(function (r) {
      if (y < M + 30) { overflowRows.push(r); return; }
      cell(String(r.no), M, y, 8.5, false, 20); cell(r.label, M + 24, y, 8.5, false, 172); cell(r.name, M + 200, y, 8.5, false, 196);
      cell(r.page ? (r.pages > 1 ? r.page + '-' + (r.page + r.pages - 1) : String(r.page)) : '-', M + 400, y, 8.5, false, 40);
      cell(r.note ? 'separate' : '', M + 440, y, 8.5, false, 60);
      y -= 13;
    });
    if (overflowRows.length) { // very long index: continue on an extra page appended at the end
      var wr = Writer(doc, fonts, rgb); wr.newPage();
      wr.text('Index (continued)', { bold: true, size: 12, after: 4 });
      overflowRows.forEach(function (r) { wr.text(r.no + '.  ' + r.label + ' - ' + r.name + '   [page ' + (r.page || 'separate') + ']', { size: 9 }); });
    }
    // page numbers in the index refer to the final pack: letter pages + 1 index page precede documents, which is how we numbered 'first'
    var bytes = await doc.save();
    return { bytes: bytes, pageCount: doc.getPageCount(), letterPages: letterPages, notEmbedded: notEmbedded, rows: rows };
  }

  async function buildLetterOnly(S, cfg, opts) { return buildPack(S, [], cfg, opts); }

  root.YP = { buildPack: buildPack, buildLetterOnly: buildLetterOnly, clean: clean };
  if (typeof module === 'object' && module.exports) module.exports = root.YP;
})(typeof self !== 'undefined' ? self : this);
