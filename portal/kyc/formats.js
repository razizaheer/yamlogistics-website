/* The letters a client signs. One text per letter, used for the on-screen view, the Word file and the PDF.
 * build(id, d) returns [style, text] rows. Anything not filled in stays as a [BLANK].
 *   auth      - YAM's own authorisation letter to Customs (CBLR 2018, reg. 10(a)); every client; one version per YAM office
 *   authority - firms, LLPs and other bodies: when the person who signs is not an owner or partner
 *   resolution - companies: when the person who signs is not a director. Companies Act, 2013, s. 21: an officer or employee signs for
 *               the company when the Board has authorised them. Given as a certified true copy of the resolution passed at a Board
 *               meeting; a One Person Company with one director enters it in the minutes book instead (s. 122(4)).
 * d.signers = who signs the KYC papers, d.givers = the partner who signs the authority letter, or the director who certifies the resolution: [{name, role, din}] */
(function (root) {
  'use strict';
  var OFFICES = {
    delhi: { label: 'Delhi office', short: 'Delhi', licence: 'R-7/92', to: ['NEW CUSTOMS HOUSE / ICD TKD,', 'NEW DELHI'], at: 'E-51, LGF, KALKAJI, NEW DELHI 110019', from: 'IGI AIRPORT, ICD TKD, GARHI HARSARU, PATPARGANJ CGS, KATHUWAS, ICD DADRI.', who: 'YAM LOGISTICS PRIVATE LIMITED', lines: ['E-51, Kalkaji, LGF', 'New Delhi - 110019'], covers: 'Delhi Air Cargo, ICD Tughlakabad, Dadri, Patparganj' },
    mumbai: { label: 'Mumbai office', short: 'Mumbai', licence: '11/1503', to: ['JNPT / MUMBAI / MULUND CFS'], at: '179, COMMERCIAL CHAMBER, 4TH FLOOR, ROOM NO. 51 & 52, YUSUF MEHER ALI ROAD, MASJID BUNDER (WEST), MUMBAI 400003', from: 'MUMBAI/JNPT/AIR CARGO COMPLEX/COURIER CELL/MUMBAI/CFS, MULUND, MUMBAI ETC.', who: 'YAM LOGISTICS PRIVATE LIMITED MUMBAI', lines: ['Room No. 51/52, 4th Floor, 179 Commercial Chambers', 'Yusuf Meherali Road, Masjid Bunder', 'Mumbai - 400003'], covers: 'Nhava Sheva (JNPT), Mumbai Air Cargo' }
  };
  var LIST = [
    { id: 'auth', name: 'Authorisation letter for YAM Logistics', file: 'YAM-authorisation-letter' },
    { id: 'authority', name: 'Authority letter', file: 'Authority-letter' },
    { id: 'resolution', name: 'Board resolution', file: 'Board-resolution' }
  ];
  var POWERS = 'the KYC form and KYC documents, the letter authorising the Customs Broker, and all declarations, bonds, undertakings and letters needed for the import and export of goods, before Customs, DGFT, ICEGATE and any other authority';
  var join = function (a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; };

  function build(id, d) {
    d = Object.assign({}, d || {});
    var v = function (k, blank) { var x = d[k]; return (x == null || String(x).trim() === '') ? '[' + blank + ']' : String(x).trim(); };
    var N = v('name', 'NAME OF THE BUSINESS'), off = OFFICES[d.office] || OFFICES.delhi, r = [], add = function (s, t) { r.push([s, t || '']); };
    var people = function (a, blank) { return (a && a.length ? a : [{}]).map(function (p) { return { name: (p.name || '').trim() || '[' + blank + ']', role: (p.role || '').trim() || '[DESIGNATION]', din: (p.din || '').trim(), pan: (p.pan || '').trim() }; }); };
    var signBlocks = function (a) { a.forEach(function (p, i) { if (i) add('gap'); add('gap'); add('gap'); add('sign', '_______________________________'); add('sign', i ? 'Signature' : 'Signature and company stamp'); add('sign', 'Name: ' + p.name); add('sign', 'Designation: ' + p.role); }); };
    if (id === 'auth') {
      /* YAM's own letter, one per office */
      var o = off, Y = '**YAM LOGISTICS PRIVATE LIMITED**', L = '**' + o.licence + '**';
      add('note', 'On your letterhead');
      add('left', 'DATE - ____ /____ /________'); add('gap');
      add('left', 'TO,'); add('left', 'THE COMMISSIONER OF CUSTOMS'); o.to.forEach(function (x) { add('left', x); });
      add('gap'); add('b', 'SUB: LETTER OF AUTHORITY FOR CLEARANCE OF SHIPMENT OF EXPORT/IMPORT');
      add('p', 'RESPECTED SIR/MADAM,');
      add('p', 'WE HEREBY AUTHORIZE ' + Y + ' HAVING OFFICE ADDRESS AT **' + o.at + '** OPERATING UNDER THEIR **CHA LICENSE NO.** ' + L);
      add('p', 'TO CLEAR OUR ANY OF IMPORT/EXPORT CONSIGNMENT ON OUR BEHALF FROM ' + o.from);
      add('p', 'WE ALSO HEREBY DECLARE THAT ALL OUR SHIPMENTS, INCLUDING OUR PRESENT CONSIGNMENT UNDER CLEARANCE THROUGH YOUR OFFICE, ARE OUR LEGITIMATE IMPORT/EXPORT AND WITHOUT ANY EXPRESS VIOLATION OF RULES & PROCEDURES UNDER CUSTOM ACT 1962, FOREIGN TRADE REGULATION ACT(FERA), FOREIGN EXCHANGE MANAGEMENT ACT(FEMA) & THE FOREIGN TRADE (DEVELOPMENT AND REGULATION) ACT, 1992 ETC.');
      add('p', 'WE ALSO FURTHER DECLARE THAT OUR SHIPMENT/S DOES/DO NOT CONTAIN ANY CONTRABAND OR PROHIBITED ARTICLE/S. WE SHALL ALSO HOLD OURSELVES RESPONSIBLE FOR ANY DISCREPANCY/ MISDECLARATION FOUND IN OUR DOCUMENTS OR GOODS FOR WHICH WE ARE SEEKING CLEARANCE THROUGH ' + Y + ' HOLDING CHA LICENSE NO. ' + L);
      add('p', 'IN CASE OF ANY LEGAL DISCREPANCY ARISING FROM OUR SHIPMENT IN PRESENT AS WELL AS FUTURE, WE SHALL HOLD OURSELVES RESPONSIBLE AND **' + o.who + '** SHALL BE IN NO WAY RESPONSIBLE INCLUDING ANY LESS CHARGES, SHORT LEVY, DUES OF CUSTOMS, PORT, SHIPPING COMPANIES, TRANSPORTERS, OCTROI ETC.');
      add('p', 'THIS LETTER OF AUTHORITY IS ISSUED IN TERMS OF REGULATION 10(a) OF THE CUSTOMS BROKERS LICENSING REGULATIONS, 2018, NOTIFICATION NO. 41/2018-CUSTOMS (N.T.) DT. 14.5.2018.');
      add('p', 'WE ALSO ENCLOSE SELF-CERTIFIED PHOTOCOPIES OF IEC, INVOICE, PACKING LIST BILLS OF LADING, MARINE INSURANCE, ETC TOWARDS OUR REQUEST FOR CLEARANCE OF CONSIGNMENT THROUGH YOU.');
      add('p', 'WE ALSO FURTHER DECLARE THAT WE SHALL REMAIN PRESENT FOR ANY HEARING WHICH CUSTOM AUTHORITY MAY GRANT FROM TIME TO TIME.');
      add('b', 'FOR ' + N); signBlocks(people(d.signers, 'NAME OF THE PERSON SIGNING'));
      return r;
    }
    var g = people(d.givers, 'NAME'), s = people(d.signers, 'NAME OF THE PERSON AUTHORISED')[0], what = d.role === 'import' ? 'import' : d.role === 'export' ? 'export' : 'import and export', many = g.length > 1;
    if (id === 'resolution') {
      var c = g[0], act = d.indian !== false, lic = off.licence, cin = d.regNo ? ' (' + d.regLabel + ' ' + d.regNo + ')' : '';
      add('note', 'On the company\'s letterhead');
      add('title', d.soleDirector ? 'CERTIFIED TRUE COPY OF THE RESOLUTION OF THE SOLE DIRECTOR' : 'CERTIFIED TRUE COPY OF THE BOARD RESOLUTION');
      add('center', d.soleDirector ? 'Resolution of the sole director of ' + N + cin + ', entered in the minutes book of the company and signed and dated by the director on ____ /____ /________'
        : 'Passed at the meeting of the Board of Directors of ' + N + cin + ' held on ____ /____ /________ at ____ : ____ AM / PM at ____________________________');
      add('b', 'Authority to sign KYC and Customs papers in favour of YAM Logistics Pvt. Ltd.');
      add('p', 'RESOLVED THAT' + (act ? ', under section 21 and other applicable provisions of the Companies Act, 2013,' : '') + ' ' + s.name + ', ' + s.role + ' of the Company, PAN ' + (s.pan || '[PAN]') + ', is authorised to sign for and on behalf of the Company:');
      add('n', '1.  the KYC form, KYC documents and declarations given to YAM Logistics Pvt. Ltd., Customs Broker, licence no. ' + lic + ';');
      add('n', '2.  the letter to Customs authorising YAM Logistics Pvt. Ltd. to act as the Customs Broker of the Company for the ' + what + ' of its goods, under Regulation 10(a) of the Customs Brokers Licensing Regulations, 2018; and');
      add('n', '3.  all declarations, bonds, undertakings and letters needed for these purposes before Customs, DGFT, ICEGATE and any other authority.');
      add('p', 'RESOLVED FURTHER THAT what ' + s.name + ' signs under this authority binds the Company, until the Board withdraws the authority and YAM Logistics Pvt. Ltd. is informed in writing.');
      add('p', 'RESOLVED FURTHER THAT ' + (d.soleDirector ? 'the director' : 'any director or the company secretary') + ' may certify a true copy of this resolution and give it to YAM Logistics Pvt. Ltd. and to Customs.');
      add('gap'); add('p', 'Specimen signature of ' + s.name + ':'); add('gap'); add('sign', '_______________________________');
      add('gap'); add('b', 'Certified true copy'); add('b', 'For ' + N); add('gap'); add('gap');
      add('sign', '_______________________________'); add('sign', 'Signature and company stamp'); add('sign', 'Name: ' + c.name); add('sign', 'Designation: ' + c.role + (d.dinLabel ? '        ' + d.dinLabel + ': ' + (c.din || '________________') : '')); add('sign', 'Date: ____ /____ /________        Place: ________________');
      return r;
    }
    add('note', 'On your letterhead');
    add('title', 'AUTHORITY LETTER');
    add('left', 'Date: ____ /____ /________'); add('gap');
    add('left', 'To,'); add('left', 'YAM Logistics Pvt. Ltd.'); off.lines.forEach(function (x) { add('left', x); }); add('gap');
    add('p', (many ? 'We, ' : 'I, ') + join(g.map(function (p) { return p.name + ', ' + p.role + (p.din ? ' (' + (d.dinLabel || 'DIN') + ' ' + p.din + ')' : ''); })) + ' of ' + N + (d.regNo ? ' (' + d.regLabel + ' ' + d.regNo + ')' : '') + ', PAN ' + v('pan', 'PAN') + ', having its office at ' + v('address', 'FULL ADDRESS') + ', state on its behalf that:');
    add('n', '1.  ' + s.name + ', ' + s.role + ', PAN ' + (s.pan || '[PAN]') + ', is authorised to sign on behalf of ' + N + ' ' + POWERS + ', for its ' + what + ' work with YAM Logistics Pvt. Ltd.');
    add('n', '2.  ' + N + ' is bound by what ' + s.name + ' signs for these purposes, until this authority is withdrawn and YAM Logistics Pvt. Ltd. is informed in writing.');
    add('n', '3.  Copies of the PAN card and the Aadhaar card (first 8 digits hidden) of ' + s.name + ' are given with this letter.');
    add('gap'); add('p', 'Specimen signature of ' + s.name + ':'); add('gap'); add('sign', '_______________________________');
    add('gap'); add('b', 'For ' + N); signBlocks(g);
    return r;
  }

  /* ---- Word (.docx) ---- */
  var x = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  async function docx(rows, Zip) {
    var body = rows.map(function (r) {
      var s = r[0], t = r[1], al = (s === 'title' || s === 'center') ? 'center' : (s === 'p' || s === 'n') ? 'both' : 'left';
      if (/_{6}.*Name:/.test(t)) al = 'left';
      var after = (s === 'left' || s === 'sign') ? 20 : s === 'gap' ? 60 : 130;
      var ind = s === 'n' ? '<w:ind w:left="426" w:hanging="426"/>' : '';
      var rp = (s === 'title' || s === 'b') ? '<w:b/>' : s === 'note' ? '<w:i/><w:color w:val="777777"/>' : '';
      var sz = s === 'title' ? 26 : 21;
      return '<w:p><w:pPr>' + (s === 'sign' ? '<w:keepLines/>' : '') + '<w:spacing w:after="' + after + '"/>' + ind + '<w:jc w:val="' + al + '"/></w:pPr>' + (t ? t.split('**').map(function (q, k) { return q ? '<w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>' + (k % 2 && !rp ? '<w:b/>' : rp) + '<w:sz w:val="' + sz + '"/></w:rPr><w:t xml:space="preserve">' + x(q) + '</w:t></w:r>' : ''; }).join('') : '') + '</w:p>';
    }).join('');
    var z = new Zip(), H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    z.file('[Content_Types].xml', H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
    z.file('_rels/.rels', H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    z.file('word/document.xml', H + '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="2000" w:right="1100" w:bottom="900" w:left="1100" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr></w:body></w:document>');
    return z.generateAsync({ type: 'uint8array', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }

  /* ---- PDF ---- */
  /* a letter that only just runs over is set a little tighter so that it stays on one page */
  async function pdf(rows, PL) {
    var first = await pdfAt(rows, PL, 1); if (first.n !== 2) return first.b;
    var t = await pdfAt(rows, PL, .94); return t.n === 1 ? t.b : first.b;
  }
  async function pdfAt(rows, PL, k0) {
    var doc = await PL.PDFDocument.create(), W = 595.28, HH = 841.89, M = 56, F = PL.StandardFonts;
    var reg = await doc.embedFont(F.Helvetica), bold = await doc.embedFont(F.HelveticaBold), it = await doc.embedFont(F.HelveticaOblique);
    var pg = doc.addPage([W, HH]), y = HH - 105;
    rows.forEach(function (r) {
      var s = r[0], t = r[1].replace(/[^\x20-\x7E]/g, '?'), sz = (s === 'title' ? 13 : 10.3) * k0, f = (s === 'title' || s === 'b') ? bold : s === 'note' ? it : reg, lh = sz * 1.36;
      if (s === 'gap') { y -= 13 * k0; return; }
      var ind = s === 'n' ? 20 : 0, head = '', txt = t;
      if (s === 'n') { var m = /^(\d+\.)\s+(.*)$/.exec(t); if (m) { head = m[1]; txt = m[2]; } }
      if (t.indexOf('**') >= 0) {
        var ws = [], x0 = M, sp = reg.widthOfTextAtSize(' ', sz), nl = 1;
        t.split('**').forEach(function (q, k) { q.split(' ').forEach(function (w) { if (w) ws.push([w, k % 2 ? bold : reg]); }); });
        ws.forEach(function (w) { w[2] = w[1].widthOfTextAtSize(w[0], sz); if (x0 + w[2] > W - M) { nl++; x0 = M; } x0 += w[2] + sp; });
        if (y - nl * lh < 48) { pg = doc.addPage([W, HH]); y = HH - 60; }
        x0 = M; ws.forEach(function (w) { if (x0 + w[2] > W - M) { x0 = M; y -= lh; } pg.drawText(w[0], { x: x0, y: y, size: sz, font: w[1], color: PL.rgb(.08, .08, .08) }); x0 += w[2] + sp; });
        y -= lh + 6; return;
      }
      var lines = [], cur = '';
      if (/_{6}.*Name:/.test(txt)) lines = [txt]; else { txt.split(' ').forEach(function (w) { var n = cur ? cur + ' ' + w : w; if (f.widthOfTextAtSize(n, sz) > W - 2 * M - ind && cur) { lines.push(cur); cur = w; } else cur = n; }); lines.push(cur); }
      if (y - lines.length * lh < 48) { pg = doc.addPage([W, HH]); y = HH - 60; }
      lines.forEach(function (ln, k) {
        var xx = (s === 'title' || s === 'center') ? (W - f.widthOfTextAtSize(ln, sz)) / 2 : M + ind;
        if (head && !k) pg.drawText(head, { x: M, y: y, size: sz, font: f });
        pg.drawText(ln, { x: xx, y: y, size: sz, font: f, color: s === 'note' ? PL.rgb(.45, .45, .45) : PL.rgb(.08, .08, .08) }); y -= lh;
      });
      y -= (s === 'left' || s === 'sign') ? 1 : 6;
    });
    return { b: await doc.save(), n: doc.getPageCount() };
  }
  root.YF = { OFFICES: OFFICES, LIST: LIST, build: build, docx: docx, pdf: pdf };
  if (typeof module === 'object' && module.exports) module.exports = root.YF;
})(typeof self !== 'undefined' ? self : globalThis);
