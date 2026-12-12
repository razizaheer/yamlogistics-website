/* YAM Logistics – Container load planner UI (needs lp-engine.js, three.min.js, OrbitControls.js, jspdf.umd.min.js) */
(function () {
  'use strict';
  const E = window.LPEngine;
  const root = document.getElementById('lp-root');
  if (!root || !E) return;

  // strong colours that are easy to tell apart, the most different ones first (no pastels)
  const PALETTE = ['#3F83D9', '#EE9B3F', '#4FA873', '#D9645C', '#8F6FC9', '#DDB640', '#3FA3B8', '#D272A0', '#8F6A4E', '#93AE45', '#44589A', '#E58383', '#40928A', '#AA62AC', '#727B88', '#C97A44'];
    // CargoKit logo for the loading video's header (loaded early so it is ready when a video is made)
  const CK_ICON = new Image(); CK_ICON.src = 'cargokit-logo.svg';
  const EMAIL = 'queries@yamlogistics.com';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (n, d = 0) => (isFinite(n) ? n : 0).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });

  // ---------------- state
  const S = {
    unit: 'cm', wunit: 'kg', cat: 'dry', pal: false, deck: 'ld', opt: 0, options: null,
    truck: 'in', build: false, pb: { t: 'euro', l: 120, w: 80, deck: 15, maxH: 180, maxKg: 1000, tare: 25, stack: false },
    heavy: true, heavyKg: 250, gapD: 12.7, gapR: 2.54, palSel: null, detail: 'block', adv: false,
    // the form starts empty (the example sizes show as grey hints); "Load example" fills in sample cargo
    items: [
      { name: '', l: 0, w: 0, h: 0, qty: 1, kg: 0, orient: 'any', stackable: true, maxLayers: '', color: '' }
    ],
    result: null, unitSel: 0, step: -1
  };
  try { S.vsp = localStorage.getItem('ck_lp_vsp') || 'normal'; } catch (e) { S.vsp = 'normal'; }
  const isDrum = (it) => it && it.shape === 'drum';
  const unitVol = (it) => it.l * it.w * it.h * (isDrum(it) ? Math.PI / 4 : 1);
  const lenF = () => (S.unit === 'in' ? 2.54 : 1);
  const wtF = () => (S.wunit === 'lb' ? 0.45359237 : 1);
  const showLen = (cm, d = 0) => fmt(cm / lenF(), S.unit === 'in' ? 1 : d);
  const showWt = (kg) => fmt(kg / wtF(), 0);
  const EQ = (id) => E.EQUIPMENT.find((e) => e.id === id);
  const CATS = {
    dry: { label: 'Dry containers', sub: '20′ · 40′ · 40′ HC', kind: 'container', cands: () => [['20gp', 1], ['40gp', 1.3], ['40hc', 1.35]] },
    reefer: { label: 'Reefer containers', sub: '20′ RF · 40′ HC RF', kind: 'container', note: 'Reefer heights are kept below the red load line so cold air can circulate.', cands: () => [['20rf', 1], ['40rh', 1.3]] },
    uld: { label: 'Air cargo (ULDs)', sub: 'PMC · PAG · AKE · LD7', kind: 'ULD', note: 'Air pallets and air containers are planned as a box shape. The aircraft contour is not modelled, so the airline will confirm the build-up.', cands: () => (S.deck === 'md' ? [['pmc-md', 1], ['pag-md', 0.93]] : S.deck === 'ct' ? [['ake', 1], ['akh', 0.75], ['ld7', 2.4]] : [['pmc-ld', 1], ['pag-ld', 0.93]]) },
    truck: { label: 'Trucks & trailers', sub: 'India · Europe · USA', kind: 'truck', note: 'Truck bodies vary by builder and the legal payload depends on the vehicle registration and axle rules. Check the actual truck before loading.', cands: () => (S.truck === 'eu' ? [['eu136', 1]] : S.truck === 'us' ? [['us53', 1]] : [['in20', 0.62], ['in24', 0.74], ['in32s', 0.86], ['in32m', 1]]) }
  };
  const KN = { container: ['Container', 'containers'], 'air pallet': ['Air pallet', 'air pallets'], ULD: ['ULD', 'ULDs'], truck: ['Truck', 'trucks'] };
  const PRIO = [['auto', 'Auto'], ['rear', 'First, at the front wall'], ['door', 'Last, at the doors']];
  const PALLETS = [['euro', 'Euro 120 × 80', 120, 80], ['std', 'Standard 120 × 100', 120, 100], ['asia', 'Asia 110 × 110', 110, 110], ['us', 'US 48″ × 40″', 121.9, 101.6], ['custom', 'Other size', 0, 0]];
  const palletOf = (it) => (PALLETS.find((p) => p[2] && Math.abs(p[2] - it.l) < 0.6 && Math.abs(p[3] - it.w) < 0.6) || PALLETS[PALLETS.length - 1])[0];

  // ---------------- share / import
  function encodeState() {
    const b = S.pb;
    const o = { u: S.unit, wu: S.wunit, c: S.cat, p: S.pal ? 1 : 0, d: S.deck, t: S.truck, b: S.build ? [b.t, b.l, b.w, b.deck, b.maxH, b.maxKg, b.tare, b.stack ? 1 : 0] : 0, r: [S.heavy ? 1 : 0, S.heavyKg, S.gapD, S.gapR],
      i: S.items.map((it) => [it.name, it.l, it.w, it.h, it.qty, it.kg, ({ any: 0, upright: 1, fixed: 2 })[it.orient] || 0, it.stackable ? 1 : 0, it.maxLayers || 0, it.color || '', it.onTop === false ? 0 : 1, ({ auto: 0, rear: 1, door: 2 })[it.prio] || 0, isDrum(it) ? 1 : 0, it.marks || '']) };
    return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/=+$/, '');
  }
  function decodeHash() {
    const h = location.hash.slice(1);
    // short links from the menu: #pallets = build pallets, #air = air cargo (ULDs)
    if (h === 'pallets') { S.build = true; S.pal = false; return false; }
    if (h === 'air' || h === 'uld') { S.cat = 'uld'; return false; }
    try {
      if (h.startsWith('p=')) {
        const o = JSON.parse(decodeURIComponent(escape(atob(h.slice(2)))));
        S.unit = o.u || 'cm'; S.wunit = o.wu || 'kg'; S.cat = CATS[o.c] ? o.c : 'dry'; S.pal = !!o.p; S.deck = o.d === 'md' || o.d === 'ct' ? o.d : 'ld';
        S.truck = ['in', 'eu', 'us'].includes(o.t) ? o.t : 'in';
        if (Array.isArray(o.b)) { const b = o.b; S.build = true; S.pb = { t: b[0], l: +b[1], w: +b[2], deck: +b[3], maxH: +b[4], maxKg: +b[5], tare: +b[6], stack: !!b[7] }; }
        if (Array.isArray(o.r)) { S.heavy = !!o.r[0]; S.heavyKg = +o.r[1] || 250; S.gapD = +o.r[2] || 0; S.gapR = +o.r[3] || 0; }
        S.items = (o.i || []).map((r) => ({ name: r[0], l: r[1], w: r[2], h: r[3], qty: r[4], kg: r[5], orient: ['any', 'upright', 'fixed'][r[6]] || 'any', stackable: !!r[7], maxLayers: r[8] || '', color: r[9] || '', onTop: r[10] !== 0, prio: ['auto', 'rear', 'door'][r[11]] || 'auto', shape: r[12] ? 'drum' : 'box', marks: r[13] || '' }));
        return true;
      }
      if (h.startsWith('c=')) { // from the CBM calculator
        const o = JSON.parse(decodeURIComponent(h.slice(2)));
        S.unit = o.unit === 'in' ? 'in' : 'cm';
        const f = S.unit === 'in' ? 2.54 : 1;
        S.items = (o.rows || []).filter((r) => +r.l && +r.w && +r.h).map((r, i) => ({ name: 'Item ' + (i + 1), l: +r.l * f, w: +r.w * f, h: +r.h * f, qty: Math.max(1, Math.floor(+r.pcs || 1)), kg: +r.kg || 0, orient: 'any', stackable: true, maxLayers: '', color: '' }));
        return S.items.length > 0;
      }
    } catch (e) { /* ignore bad links */ }
    return false;
  }

  // ---------------- layout
  root.innerHTML = `
<div class="lp">
  <div class="lp-card lp-form">
    <div class="lp-q">1 · What will you ship in?</div>
    <div class="lp-cats" id="lp-cats">${Object.entries(CATS).map(([k, c]) => `<button data-cat="${k}"><b>${c.label}</b><span>${c.sub}</span></button>`).join('')}</div>
    <div class="lp-row lp-top">
      <div class="lp-f"><span>2 · Are your packages on pallets?</span><div class="lp-seg lp-wrap" id="lp-pal"><button data-p="0">No, loose cartons / cases</button><button data-p="1">Yes, already palletised</button><button data-p="2">Build pallets for me</button></div></div>
      <div class="lp-f" id="lp-truckf"><span>Trucks for</span><div class="lp-seg" id="lp-truck"><button data-t="in">India</button><button data-t="eu">Europe</button><button data-t="us">USA</button></div></div>
      <div class="lp-f" id="lp-deckf"><span>Aircraft</span><div class="lp-seg" id="lp-deck"><button data-d="ld">Passenger, lower deck (160 cm)</button><button data-d="md">Freighter, main deck (244 cm)</button><button data-d="ct">Air containers: AKE · AKH · LD7</button></div></div>
      <div class="lp-f"><span>Units</span><div class="lp-seg" id="lp-units"><button data-u="cm">cm</button><button data-u="in">inches</button></div></div>
      <div class="lp-f"><span>Weight</span><div class="lp-seg" id="lp-wunits"><button data-w="kg">kg</button><button data-w="lb">lb</button></div></div>
    </div>
    <div class="lp-pb" id="lp-pb" hidden>
      <div class="lp-row">
        <div class="lp-f"><span>Pallet</span><select id="lp-pbt">${PALLETS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div>
        <div class="lp-f"><span>Length (<i class="lp-lu"></i>)</span><input class="lp-in lp-small" id="lp-pbl" inputmode="decimal"></div>
        <div class="lp-f"><span>Width (<i class="lp-lu"></i>)</span><input class="lp-in lp-small" id="lp-pbw" inputmode="decimal"></div>
        <div class="lp-f"><span>Max height incl. pallet (<i class="lp-lu"></i>)</span><input class="lp-in lp-small" id="lp-pbh" inputmode="decimal"></div>
        <div class="lp-f"><span>Max cargo per pallet (<i class="lp-wu"></i>)</span><input class="lp-in lp-small" id="lp-pbk" inputmode="decimal"></div>
        <div class="lp-f"><span>Empty pallet weight (<i class="lp-wu"></i>)</span><input class="lp-in lp-small" id="lp-pbtare" inputmode="decimal"></div>
        <div class="lp-f"><span>Pallet deck height (<i class="lp-lu"></i>)</span><input class="lp-in lp-small" id="lp-pbd" inputmode="decimal"></div>
        <label class="lp-chk"><input type="checkbox" id="lp-pbs"> Pallets can be double-stacked</label>
      </div>
      <p class="lp-muted">We stack your cartons on pallets first, one product per pallet where we can, and combine the part-pallets left over. Then we load the pallets.</p>
    </div>
    <div class="lp-eqinfo" id="lp-eqinfo"></div>
    <div class="lp-q">3 · Your packages <span class="lp-muted">type them, or upload your packing list (Excel or CSV). We work out which containers you need.</span></div>
    <div class="lp-row lp-actions lp-actions-top">
      <button class="lp-btn lp-xl lp-upl" id="lp-paste-t">⇪ Upload or paste your packing list</button>
      <button type="button" class="lp-btn lp-tplb" id="lp-tpl">↓ Excel template</button>
      <button class="lp-btn lp-ghost" id="lp-example">Load example</button>
      <button class="lp-btn lp-ghost lp-clr" id="lp-clear2">✕ Clear all</button>
      <label class="lp-chk lp-advl"><input type="checkbox" id="lp-advt"> <span>Show handling options (orientation, stacking, load order)</span></label>
    </div>
    <div class="lp-tablewrap"><table class="lp-table">
      <thead id="lp-head"></thead>
      <tbody id="lp-rows"></tbody>
    </table></div>
    <div class="lp-row lp-actions">
      <button class="lp-btn lp-ghost" id="lp-add">+ Add package</button>
      <button class="lp-btn lp-ghost" id="lp-adddrum">+ Add drum / roll</button>
      <button class="lp-btn lp-ghost" id="lp-clear">Clear list</button>
      <span class="lp-totals" id="lp-totals"></span>
    </div>
    <div class="lp-paste" id="lp-paste" hidden>
      <div class="lp-drop" id="lp-drop">
        <b>Drop your Excel or CSV file here</b> or <label class="lp-link">choose a file<input type="file" id="lp-file" accept=".xlsx,.xlsm,.csv,.txt,.tsv" hidden></label>
        <div class="lp-muted">.xlsx or .csv · we find the right sheet and columns · nothing is uploaded, the file stays in your browser</div>
      </div>
      <p>Or copy the whole table in Excel (headers included) and paste it here:</p>
      <textarea id="lp-paste-ta" rows="5" placeholder="Description	Length	Width	Height	Qty	Weight&#10;Carton A	60	40	40	200	12"></textarea>
      <div class="lp-row"><button class="lp-btn" id="lp-paste-go">Read pasted table</button><button type="button" class="lp-btn lp-tplb" id="lp-tpl2">↓ Excel template</button></div>
      <div id="lp-map"></div>
    </div>
    <div class="lp-rules" id="lp-rules">
      <div class="lp-q">4 · Loading rules <span class="lp-muted">we always keep heavier cargo off lighter cargo and check every package against the door opening</span></div>
      <div class="lp-row">
        <label class="lp-chk"><input type="checkbox" id="lp-heavy"> Keep heavy pieces upright and on the floor: anything over <input class="lp-in lp-small" id="lp-heavykg" inputmode="decimal"> <i class="lp-wu"></i></label>
        <div class="lp-f"><span>Keep free at the doors (<i class="lp-lu"></i>)</span><input class="lp-in lp-small" id="lp-gapd" inputmode="decimal"></div>
        <div class="lp-f"><span>Keep free under the roof (<i class="lp-lu"></i>)</span><input class="lp-in lp-small" id="lp-gapr" inputmode="decimal"></div>
      </div>
      <p class="lp-muted">Use the <b>Load order</b> column to put an item in first (against the front wall) or last (at the doors, for the first drop or for customs inspection).</p>
    </div>
    <button class="lp-btn lp-go" id="lp-go">Calculate load plan →</button>
  </div>
  <div id="lp-out"></div>
</div>`;

  const $ = (id) => document.getElementById(id);

  // ---------------- Excel / CSV import
  const LPImport = (function () {
    const FIELDS = [
      ['skip', '— not used —'], ['name', 'Package name'], ['marks', 'Carton numbers (e.g. 1-5)'], ['dims', 'L × W × H in one cell'], ['l', 'Length'], ['w', 'Width'], ['h', 'Height'],
      ['qty', 'Quantity'], ['kg', 'Weight per piece'], ['kgTotal', 'Total weight (all pieces)'], ['orient', 'Orientation / this side up'], ['rotate', 'Allow rotation (yes / no)'], ['stack', 'Others on top (yes / no)'], ['under', 'Can sit on others (yes / no)'], ['layers', 'Max layers']
    ];
    const RX = {
      dims: /dimension|measu?re?ment|\bmeas\b|\bsize\b|\bdims?\b|l\s*[x×*]\s*w|lxwxh/i,
      l: /^\s*l\b|length|lenght|\blen\b|long/i,
      w: /^\s*w\b|width|breadth|wide/i,
      h: /^\s*h\b|height|\bhigh\b|\bht\b/i,
      qty: /qty|quantit|pcs|pieces|no\.? ?of|number of|ctns|\bcartons?\b|pkgs|packages|units|count|\bnos\b/i,
      kgTotal: /total.*(weight|wt|kg)|(gross|weight|wt).*total/i,
      kg: /weight|\bwt\b|\bkgs?\b|\blbs?\b|mass|gross/i,
      under: /stack\w*\s*under|under\b|sit on|on top of others/i,
      stack: /stack/i,
      rotate: /rotat|turn/i,
      orient: /orient|upright|this side|side up/i,
      layers: /layer|tier/i,
      name: /desc|name|item|package|product|sku|article|goods|particular|type|commodity|content/i
    };
    let parsed = null; // {rows, header, map, lenU, wtU}

    function csvRows(text) {
      const first = text.split(/\r?\n/)[0] || '';
      const d = first.includes('\t') ? '\t' : (first.split(';').length > first.split(',').length ? ';' : ',');
      const rows = []; let row = [], cell = '', q = false;
      for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
        if (c === '"' && cell === '') { q = true; continue; }
        if (c === d) { row.push(cell); cell = ''; continue; }
        if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; continue; }
        cell += c;
      }
      if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
      return rows;
    }

    // minimal .xlsx reader: unzip with the browser's DecompressionStream; returns every worksheet as {name, rows}
    async function xlsxRows(buf) {
      const dv = new DataView(buf), u8 = new Uint8Array(buf);
      let eocd = -1;
      for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
      if (eocd < 0) throw new Error('not a zip');
      const n = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true);
      const files = {};
      const td = new TextDecoder();
      for (let k = 0; k < n; k++) {
        if (dv.getUint32(p, true) !== 0x02014b50) break;
        const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
        const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
        const name = td.decode(u8.subarray(p + 46, p + 46 + nl));
        files[name] = { method, csize, off };
        p += 46 + nl + el + cl;
      }
      async function read(name) {
        const f = files[name]; if (!f) return null;
        const lnl = dv.getUint16(f.off + 26, true), lel = dv.getUint16(f.off + 28, true);
        const data = u8.subarray(f.off + 30 + lnl + lel, f.off + 30 + lnl + lel + f.csize);
        if (f.method === 0) return td.decode(data);
        if (typeof DecompressionStream === 'undefined') throw new Error('old browser');
        const ds = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return await new Response(ds).text();
      }
      const xml = (s) => new DOMParser().parseFromString(s, 'application/xml');
      let list = [{ name: 'Sheet1', path: 'xl/worksheets/sheet1.xml' }];
      try {
        const wb = xml(await read('xl/workbook.xml')), rels = xml(await read('xl/_rels/workbook.xml.rels'));
        const tgt = {};
        for (const r of rels.getElementsByTagName('Relationship')) { const t = r.getAttribute('Target'); tgt[r.getAttribute('Id')] = t.startsWith('/') ? t.slice(1) : 'xl/' + t.replace(/^\.\//, ''); }
        const found = [...wb.getElementsByTagName('sheet')].map((sh) => {
          const rid = sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
          return { name: sh.getAttribute('name') || 'Sheet', path: tgt[rid], hidden: /hidden/i.test(sh.getAttribute('state') || '') };
        }).filter((x) => x.path && !x.hidden);
        if (found.length) list = found;
      } catch (e) { /* fall back to sheet1 */ }
      const ssx = await read('xl/sharedStrings.xml');
      const shared = ssx ? [...xml(ssx).getElementsByTagName('si')].map((si) => [...si.getElementsByTagName('t')].map((t) => t.textContent).join('')) : [];
      const out = [];
      for (const sh of list.slice(0, 12)) {
        const sx = await read(sh.path); if (!sx) continue;
        const rows = [];
        for (const r of xml(sx).getElementsByTagName('row')) {
          const ri = (+r.getAttribute('r') || rows.length + 1) - 1, row = [];
          for (const c of r.getElementsByTagName('c')) {
            const ref = c.getAttribute('r') || ''; let col = 0;
            for (const ch of ref.replace(/\d+/g, '')) col = col * 26 + ch.charCodeAt(0) - 64;
            col = col ? col - 1 : row.length;
            const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0];
            let val = '';
            if (t === 's') val = shared[+(v && v.textContent)] || '';
            else if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map((x) => x.textContent).join('');
            else val = v ? v.textContent : '';
            row[col] = val;
          }
          rows[ri] = row;
        }
        out.push({ name: sh.name, rows: rows.map((r) => (r || []).map((x) => (x == null ? '' : String(x)))) });
      }
      if (!out.length) throw new Error('no sheet');
      return out;
    }
    // read every sheet and keep the one with the most package lines (the user can switch)
    function bestSheet(sheets) {
      let pick = null;
      sheets.forEach((sh, i) => {
        const P = analyze(sh.rows); if (!P) return;
        const n = toItems(P).length;
        if (!pick || n > pick.n) pick = { P, n, i };
      });
      if (!pick) return null;
      pick.P.sheets = sheets; pick.P.sheet = pick.i;
      return pick.P;
    }

    const num = (s) => { const v = parseFloat(String(s).replace(/[, ](?=\d{3}\b)/g, '').replace(/[^\d.\-eE]/g, '')); return isFinite(v) ? v : NaN; };
    function unitOf(h, kind) {
      const s = String(h).toLowerCase();
      if (kind === 'len') { if (/\bmm\b|millim/.test(s)) return 'mm'; if (/\binch|\(in\)|\bins?\b|"/.test(s)) return 'in'; if (/\bcm\b|centim/.test(s)) return 'cm'; if (/\(m\)|\bmtrs?\b|\bmeters?\b|\bmetres?\b/.test(s)) return 'm'; return ''; }
      if (/\blbs?\b|pound/.test(s)) return 'lb'; if (/\bkgs?\b|kilo/.test(s)) return 'kg'; return '';
    }
    // carton numbers such as "1-5", "6 - 47", "50", "C/NO 12 TO 20"
    const RANGE = /^\D{0,12}?(\d{1,6})\s*(?:-|–|—|to|~)\s*(\d{1,6})\s*$/i, SINGLE = /^\D{0,12}?(\d{1,6})\s*$/;
    function marksOf(v) {
      const t = String(v == null ? '' : v).trim();
      let m = t.match(RANGE);
      if (m && +m[2] >= +m[1]) return { a: +m[1], b: +m[2], range: true };
      m = t.match(SINGLE);
      return m ? { a: +m[1], b: +m[1], range: false } : null;
    }
    const isNet = (h) => /\bnet\b|\bnt\.?\s*w/i.test(h), isGross = (h) => /gr[o0]ss|\bg\.?\s*w/i.test(h);
    // No header row: work out each column from what is in it. Text = package name (the longest text column),
    // numbers = length, width, height, then weight and quantity, Yes/No = rotation, stacking on top, stacking under
    // (the standard cargo-list order, the same as our Excel template).
    const YN = /^(yes|no|y|n|true|false)$/i;
    function guess(body, map, width) {
      const kind = [], avg = [], dec = [];
      for (let c = 0; c < width; c++) {
        const vals = body.map((r) => String(r[c] == null ? '' : r[c]).trim()).filter(Boolean);
        const n = vals.length || 1;
        const isN = vals.filter((v) => !isNaN(num(v)) && /^[\d.,\s]+$/.test(v)).length / n, isY = vals.filter((v) => YN.test(v)).length / n;
        kind[c] = !vals.length ? 'empty' : isN >= 0.7 ? 'num' : isY >= 0.7 ? 'yn' : 'text';
        avg[c] = vals.reduce((a, v) => a + v.length, 0) / n;
        dec[c] = vals.some((v) => /\.\d*[1-9]|\.\d{2,}/.test(v) || /\.\d+$/.test(v));
      }
      let nameCol = -1;
      for (let c = 0; c < width; c++) if (kind[c] === 'text' && (nameCol < 0 || avg[c] > avg[nameCol])) nameCol = c;
      if (nameCol >= 0) map[nameCol] = 'name';
      const numCols = [], ynCols = [];
      for (let c = 0; c < width; c++) { if (kind[c] === 'num') numCols.push(c); else if (kind[c] === 'yn') ynCols.push(c); }
      ['l', 'w', 'h'].forEach((f, i) => { if (numCols[i] != null) map[numCols[i]] = f; });
      const a = numCols[3], b = numCols[4];
      if (a != null && b != null) {
        // whole numbers are the quantity; with no clue, weight comes first (standard order)
        if (dec[b] && !dec[a]) { map[a] = 'qty'; map[b] = 'kg'; } else { map[a] = 'kg'; map[b] = 'qty'; }
      } else if (a != null) map[a] = dec[a] ? 'kg' : 'qty';
      ['rotate', 'stack', 'under'].forEach((f, i) => { if (ynCols[i] != null) map[ynCols[i]] = f; });
    }
    function analyze(rows) {
      rows = rows.filter((r) => r && r.some((c) => String(c).trim() !== ''));
      if (!rows.length) return null;
      let width = Math.max(...rows.map((r) => r.length));
      // header row: the row (in the first 15) with the most keyword hits
      let hi = -1, best = 1;
      rows.slice(0, 15).forEach((r, i) => {
        const hits = r.filter((c) => c && isNaN(num(c)) && Object.entries(RX).some(([k, rx]) => k !== 'name' && rx.test(c))).length;
        if (hits > best) { best = hits; hi = i; }
      });
      const header = hi >= 0 ? rows[hi].map((c) => String(c || '').trim()) : [];
      let body = rows.slice(hi + 1);
      if (hi < 0) {
        body = body.map((r) => r.map((c) => String(c == null ? '' : c).trim()).filter((c) => c !== ''));
        width = Math.max(...body.map((r) => r.length));
      }
      const map = new Array(width).fill('skip');
      const used = new Set();
      const LWH = { l: /^\s*(l|len|length|lenght|long)\b/i, w: /^\s*(w|wd|wid|width|breadth|b)\b/i, h: /^\s*(h|ht|hgt|height|high)\b/i };
      if (hi >= 0) {
        // a second header line with L / W / H under a merged "Measurement" cell
        const sub = (body[0] || []).map((c) => String(c || '').trim());
        if (sub.filter((c) => c && isNaN(num(c)) && (LWH.l.test(c) || LWH.w.test(c) || LWH.h.test(c))).length >= 2) {
          sub.forEach((c, i) => { for (const f of ['l', 'w', 'h']) if (c && !used.has(f) && LWH[f].test(c)) { map[i] = f; used.add(f); header[i] = header[i] ? header[i] + ' ' + c : c; } });
          body = body.slice(1);
        }
        const nums = (c) => body.filter((r) => !isNaN(num(r[c])) && String(r[c]).trim() !== '').length;
        // carton numbers: a "carton / ctn / case no." column whose cells look like 1-5, 6-47, 50
        for (let c = 0; c < width; c++) {
          if (map[c] !== 'skip' || !/carton|ctn|\bcase|\bc\s*\/\s*no|\bpkg\s*no|package\s*no|box\s*no|marks?\b/i.test(header[c] || '')) continue;
          const vals = body.map((r) => String(r[c] || '').trim()).filter(Boolean);
          const ok = vals.filter((v) => marksOf(v)).length, ranges = vals.filter((v) => (marksOf(v) || {}).range).length;
          if (vals.length && ok >= 0.6 * vals.length && ranges >= 1) { map[c] = 'marks'; used.add('marks'); break; }
        }
        // a "Measurement" / "Dimensions" header over three columns of numbers (the cell is merged in Excel)
        for (let c = 0; c + 2 < width; c++) {
          if (map[c] !== 'skip' || used.has('l') || !RX.dims.test(header[c] || '')) continue;
          if (!(header[c + 1] || '') && !(header[c + 2] || '') && nums(c) && nums(c) === nums(c + 1) && nums(c) === nums(c + 2)) {
            map[c] = 'l'; map[c + 1] = 'w'; map[c + 2] = 'h'; ['l', 'w', 'h'].forEach((f) => used.add(f));
          }
        }
        const serial = /^\s*(s\.?\s*no|sr\.?\s*no|sl\.?\s*no|serial|#|item\s*no|line\s*no)\.?\s*$/i;
        // weights: the gross weight is what goes in the container, so prefer it to the net weight
        const wcols = [];
        for (let c = 0; c < width; c++) if (map[c] === 'skip' && /weight|\bwt\b|\bkgs?\b|\blbs?\b|mass|gr[o0]ss/i.test(header[c] || '')) wcols.push(c);
        const tot = (c) => RX.kgTotal.test(header[c] || '') || /\btotal\b|\btot\.?\b/i.test(header[c] || '');
        const pick = (list) => list.find((c) => isGross(header[c])) ?? list.find((c) => !isNet(header[c])) ?? list[0];
        const per = pick(wcols.filter((c) => !tot(c))), all = pick(wcols.filter((c) => tot(c)));
        if (per != null) { map[per] = 'kg'; used.add('kg'); }
        if (all != null) { map[all] = 'kgTotal'; used.add('kgTotal'); }
        for (const f of ['dims', 'l', 'w', 'h', 'qty', 'under', 'stack', 'rotate', 'orient', 'layers', 'name']) {
          for (let c = 0; c < width; c++) {
            if (map[c] !== 'skip' || serial.test(header[c] || '')) continue;
            if (RX[f].test(header[c] || '') && !(f !== 'dims' && used.has(f))) {
              if ((f === 'l' || f === 'w' || f === 'h') && RX.dims.test(header[c])) continue;
              if (f === 'dims' && used.has('l')) continue;
              map[c] = f; used.add(f); break;
            }
          }
        }
        // with carton numbers like 1-5, the number of cartons comes from them; a "quantity" column then
        // usually counts the pieces inside each carton, so it is not used (the user can still choose it)
        const mc = map.indexOf('marks'), qc = map.indexOf('qty');
        if (mc >= 0 && qc >= 0) {
          const rowsBoth = body.filter((r) => marksOf(r[mc]) && !isNaN(num(r[qc])));
          const same = rowsBoth.filter((r) => { const m = marksOf(r[mc]); return Math.floor(num(r[qc])) === m.b - m.a + 1; }).length;
          if (rowsBoth.length && same < 0.8 * rowsBoth.length) map[qc] = 'skip';
        }
      } else {
        guess(body, map, width);
      }
      const lenCol = map.findIndex((f) => f === 'l' || f === 'dims'), wtCol = map.findIndex((f) => f === 'kg' || f === 'kgTotal');
      let lenU = (lenCol >= 0 && unitOf(header[lenCol], 'len')) || '';
      if (!lenU) { // no unit in the header: very large numbers are millimetres
        const big = Math.max(0, ...body.map((r) => ['l', 'w', 'h'].map((f) => num(r[map.indexOf(f)])).filter((v) => !isNaN(v))).flat());
        lenU = big > 1400 ? 'mm' : S.unit;
      }
      return { header, body, map, width, lenU, noHeader: hi < 0, wtU: (wtCol >= 0 && unitOf(header[wtCol], 'wt')) || S.wunit };
    }
    function toItems(P) {
      const lf = { cm: 1, mm: 0.1, m: 100, in: 2.54 }[P.lenU] || 1, wf = P.wtU === 'lb' ? 0.45359237 : 1;
      const out = [], col = (f) => P.map.indexOf(f);
      const mc = col('marks');
      const ranged = mc >= 0 && P.body.some((r) => (marksOf(r[mc]) || {}).range);
      P.bad = new Set();
      for (const r of P.body) {
        const g = (f) => { const c = col(f); return c >= 0 ? r[c] : ''; };
        let l = num(g('l')), w = num(g('w')), h = num(g('h'));
        if (col('dims') >= 0) { const m = String(g('dims')).split(/\s*[x×*X\/]\s*|\s+/).map(num).filter((v) => !isNaN(v)); if (m.length >= 3) [l, w, h] = m; }
        if (!(l > 0 && w > 0 && h > 0)) { P.bad.add(r); continue; }
        const mk = mc >= 0 ? marksOf(g('marks')) : null;
        let qty = col('qty') >= 0 ? Math.floor(num(g('qty'))) : 1;
        if (mk && ranged && col('qty') < 0) qty = mk.b - mk.a + 1;
        if (!(qty > 0)) qty = 1;
        let kg = num(g('kg'));
        if (col('kgTotal') >= 0 && isNaN(kg)) kg = num(g('kgTotal')) / qty;
        const o = String(g('orient')).toLowerCase(), st = String(g('stack')).toLowerCase(), ro = String(g('rotate')).trim().toLowerCase(), un = String(g('under')).trim().toLowerCase();
        const NO = /^(no|n|false|0|non.*|not allowed)$/;
        out.push({
          name: String(g('name') || '').replace(/\s+/g, ' ').trim().slice(0, 60) || (mk ? (mk.range ? 'Cartons ' + mk.a + '–' + mk.b : 'Carton ' + mk.a) : 'Package ' + (S.items.length + out.length + 1)),
          marks: mk ? (mk.range ? mk.a + '-' + mk.b : String(mk.a)) : '',
          l: l * lf, w: w * lf, h: h * lf, qty, kg: isNaN(kg) ? 0 : kg * wf,
          orient: /fix|no.?turn|no.?rot/.test(o) ? 'fixed' : /up|side|yes|true|^y$|^1$/.test(o) ? 'upright' : NO.test(ro) ? 'upright' : 'any',
          stackable: !NO.test(st.trim()), onTop: !NO.test(un), maxLayers: Math.floor(num(g('layers'))) || '', color: ''
        });
      }
      return out;
    }
    function showMap() {
      const P = parsed, box = document.getElementById('lp-map');
      if (!P) { box.innerHTML = '<div class="lp-warn">We could not find any rows in that file. Check that it holds a table with the package sizes.</div>'; return; }
      const items = toItems(P);
      const opts = (sel) => FIELDS.map(([v, t]) => `<option value="${v}"${v === sel ? ' selected' : ''}>${t}</option>`).join('');
      const rowsN = P.body.length, bad = P.bad || new Set();
      const hasList = S.items.some((it) => it.l > 0 && it.w > 0 && it.h > 0);
      box.innerHTML = `<div class="lp-mapcard">
        <div class="lp-k">Check the columns</div>
        ${P.sheets && P.sheets.length > 1 ? `<label class="lp-f" style="margin:6px 0 10px"><span>Sheet</span><select class="lp-in" id="lp-msheet">${P.sheets.map((sh, i) => `<option value="${i}"${i === P.sheet ? ' selected' : ''}>${esc(sh.name)}</option>`).join('')}</select></label>` : ''}
        <p class="lp-muted" style="margin:4px 0 0">${P.noHeader ? 'Your table has no heading row, so we worked out each column from what is in it. Check the drop-down above each column; “not used” columns are left out.' : 'We matched the columns to your headings. Check the drop-down above each column; “not used” columns are left out.'}</p>
        <div class="lp-mapwrap"><table class="lp-maptable"><thead><tr><th class="lp-mn">#</th>${Array.from({ length: P.width }, (_, c) => `<th><select class="lp-in${P.map[c] === 'skip' ? ' lp-skip' : ''}" data-c="${c}">${opts(P.map[c])}</select>${P.header[c] ? `<div class="lp-muted">${esc(P.header[c])}</div>` : ''}</th>`).join('')}</tr></thead>
        <tbody>${P.body.map((r, i) => `<tr${bad.has(r) ? ' class="lp-bad" title="Left out: no length, width and height in this row"' : ''}><td class="lp-mn">${i + 1}</td>${Array.from({ length: P.width }, (_, c) => `<td>${esc(r[c] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <div class="lp-muted" style="margin-top:6px">${rowsN} row${rowsN === 1 ? '' : 's'} read${bad.size ? ` · <b style="color:#B91C1C">${bad.size} left out (shown in red)</b>` : ' · all rows used'}</div>
        <div class="lp-row" style="margin-top:10px;align-items:center">
          <label class="lp-f"><span>Sizes in</span><select class="lp-in" id="lp-mlu">${['cm', 'mm', 'm', 'in'].map((u) => `<option${u === P.lenU ? ' selected' : ''}>${u}</option>`).join('')}</select></label>
          <label class="lp-f"><span>Weight in</span><select class="lp-in" id="lp-mwu">${['kg', 'lb'].map((u) => `<option${u === P.wtU ? ' selected' : ''}>${u}</option>`).join('')}</select></label>
          ${items.length ? '' : '<div class="lp-warn" style="flex:1 1 100%">We could not tell which columns hold the length, width and height. Choose them in the drop-downs above each column.</div>'}
          <span class="lp-muted" style="flex:1 1 200px">${items.length} package line${items.length === 1 ? '' : 's'} found · ${fmt(items.reduce((a, it) => a + it.qty, 0))} pcs · ${fmt(items.reduce((a, it) => a + unitVol(it) * it.qty, 0) / 1e6, 2)} m³</span>
          <button class="lp-btn" id="lp-madd" ${items.length ? '' : 'disabled'}${hasList ? '' : ' hidden'}>Add to list</button>
          <button class="lp-btn${hasList ? ' lp-ghost' : ''}" id="lp-mrep" ${items.length ? '' : 'disabled'}>${hasList ? 'Replace list' : `Use these ${items.length} package line${items.length === 1 ? '' : 's'} →`}</button>
        </div></div>`;
      box.querySelectorAll('select[data-c]').forEach((s) => s.addEventListener('change', () => { P.map[+s.dataset.c] = s.value; showMap(); }));
      document.getElementById('lp-mlu').onchange = (e) => { P.lenU = e.target.value; showMap(); };
      const shSel = document.getElementById('lp-msheet');
      if (shSel) shSel.onchange = (e) => { const i = +e.target.value, np = analyze(P.sheets[i].rows) || { header: [], body: [], map: [], width: 0, lenU: S.unit, wtU: S.wunit }; np.sheets = P.sheets; np.sheet = i; parsed = np; showMap(); };
      document.getElementById('lp-mwu').onchange = (e) => { P.wtU = e.target.value; showMap(); };
      document.getElementById('lp-madd').onclick = () => done(false);
      document.getElementById('lp-mrep').onclick = () => done(true);
    }
    // put the checked rows into the package list
    function done(replace) {
      if (!parsed) return 0;
      const add = toItems(parsed);
      S.items = (replace ? [] : S.items.filter((it) => it.l && it.w && it.h)).concat(add);
      parsed = null; document.getElementById('lp-map').innerHTML = ''; document.getElementById('lp-paste-ta').value = ''; document.getElementById('lp-paste').hidden = true;
      renderRows();
      return add.length;
    }
    const pending = () => (parsed ? toItems(parsed).length : 0);
    async function readFile(f) {
      const box = document.getElementById('lp-map');
      box.innerHTML = '<div class="lp-muted">Reading ' + esc(f.name) + '…</div>';
      try {
        let rows;
        if (/\.(xlsx|xlsm)$/i.test(f.name)) { parsed = bestSheet(await xlsxRows(await f.arrayBuffer())); showMap(); return; }
        else if (/\.xls$/i.test(f.name)) { box.innerHTML = '<div class="lp-warn">Old .xls files can’t be read here. In Excel use File › Save As › Excel Workbook (.xlsx) or CSV, or simply copy the table and paste it below.</div>'; return; }
        else rows = csvRows(await f.text());
        parsed = analyze(rows); showMap();
      } catch (e) {
        console.error(e);
        box.innerHTML = '<div class="lp-warn">This file could not be read. Save it as .xlsx or CSV, or copy the table and paste it below.</div>';
      }
    }
    function init() {
      document.getElementById('lp-paste-t').addEventListener('click', () => { const p = document.getElementById('lp-paste'); p.hidden = !p.hidden; });
      document.getElementById('lp-file').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) readFile(f); e.target.value = ''; });
      const drop = document.getElementById('lp-drop');
      ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('on'); }));
      ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('on'); }));
      drop.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (f) readFile(f); });
      document.getElementById('lp-paste-go').addEventListener('click', () => { parsed = analyze(csvRows(document.getElementById('lp-paste-ta').value)); showMap(); });
      document.getElementById('lp-paste-ta').addEventListener('paste', () => setTimeout(() => { parsed = analyze(csvRows(document.getElementById('lp-paste-ta').value)); showMap(); }, 30));
      const tplGo = (e) => {
        e.preventDefault();
        const a = document.createElement('a'); a.href = 'YAM-load-planner-template.xlsx'; a.download = 'CargoKit-load-planner-template.xlsx'; document.body.appendChild(a); a.click(); a.remove();
      };
      for (const id of ['lp-tpl', 'lp-tpl2']) { const b = document.getElementById(id); if (b) b.addEventListener('click', tplGo); }
    }
    function fromText(text) { document.getElementById('lp-paste').hidden = false; document.getElementById('lp-paste-ta').value = text; parsed = analyze(csvRows(text)); showMap(); document.getElementById('lp-map').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    return { init, analyze, toItems, csvRows, fromText, pending, done };
  })();


  function renderEqInfo() {
    const c = CATS[S.cat];
    const list = c.cands().map(([id]) => EQ(id));
    $('lp-eqinfo').innerHTML = `<span class="lp-muted">We’ll choose the best mix of: ${list.map((e) => `<b>${esc(e.name)}</b> (${showLen(e.L)} × ${showLen(e.W)} × ${showLen(e.H)} ${S.unit}, max ${showWt(e.maxKg)} ${S.wunit})`).join(' · ')}</span>${c.note ? `<span class="lp-note">${esc(c.note)}</span>` : ''}`;
  }

  function segs() {
    document.querySelectorAll('#lp-cats button').forEach((b) => b.classList.toggle('on', b.dataset.cat === S.cat));
    document.querySelectorAll('#lp-pal button').forEach((b) => b.classList.toggle('on', b.dataset.p === (S.build ? '2' : S.pal ? '1' : '0')));
    document.querySelectorAll('#lp-truck button').forEach((b) => b.classList.toggle('on', b.dataset.t === S.truck));
    $('lp-truckf').hidden = S.cat !== 'truck';
    $('lp-pb').hidden = !S.build;
    renderOpts();
    document.querySelectorAll('#lp-deck button').forEach((b) => b.classList.toggle('on', b.dataset.d === S.deck));
    $('lp-deckf').hidden = S.cat !== 'uld';
    document.querySelectorAll('#lp-units button').forEach((b) => b.classList.toggle('on', b.dataset.u === S.unit));
    document.querySelectorAll('#lp-wunits button').forEach((b) => b.classList.toggle('on', b.dataset.w === S.wunit));
  }
  $('lp-cats').addEventListener('click', (e) => { const b = e.target.closest('[data-cat]'); if (!b) return; S.cat = b.dataset.cat; segs(); renderEqInfo(); });
  $('lp-truck').addEventListener('click', (e) => { const t = e.target.dataset.t; if (t) { S.truck = t; segs(); renderEqInfo(); } });
  function renderOpts() {
    document.querySelectorAll('.lp-lu').forEach((x) => { x.textContent = S.unit; });
    document.querySelectorAll('.lp-wu').forEach((x) => { x.textContent = S.wunit; });
    const L = (v) => (v ? +(v / lenF()).toFixed(1) : 0), K = (v) => (v ? +(v / wtF()).toFixed(0) : 0), b = S.pb;
    const set = (id, v) => { const el = $(id); if (el && document.activeElement !== el) el.value = v; };
    set('lp-pbt', b.t); set('lp-pbl', L(b.l)); set('lp-pbw', L(b.w)); set('lp-pbh', L(b.maxH)); set('lp-pbk', K(b.maxKg)); set('lp-pbtare', K(b.tare)); set('lp-pbd', L(b.deck));
    $('lp-pbs').checked = b.stack; $('lp-heavy').checked = S.heavy; set('lp-heavykg', K(S.heavyKg)); set('lp-gapd', L(S.gapD)); set('lp-gapr', L(S.gapR));
  }
  root.addEventListener('input', (e) => {
    const id = e.target.id, v = parseFloat(e.target.value), b = S.pb;
    const cm = v > 0 ? v * lenF() : 0, kg = v > 0 ? v * wtF() : 0;
    switch (id) {
      case 'lp-pbt': { const p = PALLETS.find((x) => x[0] === e.target.value); b.t = e.target.value; if (p && p[2]) { b.l = p[2]; b.w = p[3]; } renderOpts(); break; }
      case 'lp-pbl': b.l = cm; b.t = 'custom'; break;
      case 'lp-pbw': b.w = cm; b.t = 'custom'; break;
      case 'lp-pbh': b.maxH = cm; break;
      case 'lp-pbk': b.maxKg = kg; break;
      case 'lp-pbtare': b.tare = kg; break;
      case 'lp-pbd': b.deck = cm; break;
      case 'lp-pbs': b.stack = e.target.checked; break;
      case 'lp-heavy': S.heavy = e.target.checked; break;
      case 'lp-heavykg': S.heavyKg = kg; break;
      case 'lp-gapd': S.gapD = cm; break;
      case 'lp-gapr': S.gapR = cm; break;
      default: return;
    }
    if (id === 'lp-pbl' || id === 'lp-pbw') { const el = $('lp-pbt'); if (el) el.value = 'custom'; }
  });
  root.addEventListener('change', (e) => { if (e.target.type === 'checkbox' && /^lp-(pbs|heavy)$/.test(e.target.id)) e.target.dispatchEvent(new Event('input', { bubbles: true })); });
  $('lp-deck').addEventListener('click', (e) => { const d = e.target.dataset.d; if (d) { S.deck = d; segs(); renderEqInfo(); } });
  $('lp-pal').addEventListener('click', (e) => {
    const p = e.target.dataset.p; if (p == null) return;
    const was = S.pal;
    S.pal = p === '1'; S.build = p === '2';
    if (was !== S.pal) for (const it of S.items) {
      if (S.pal) { if (it.orient === 'any') it.orient = 'upright'; it.stackable = false; if (!(it.l && it.w)) { it.l = 120; it.w = 80; } if (/^(Package|Carton)/.test(it.name)) it.name = it.name.replace(/^(Package|Carton)/, 'Pallet'); }
      else { it.stackable = true; if (/^Pallet/.test(it.name)) it.name = it.name.replace(/^Pallet/, 'Package'); }
    }
    segs(); renderRows();
  });
  $('lp-units').addEventListener('click', (e) => { const u = e.target.dataset.u; if (u) { S.unit = u; segs(); renderRows(); renderEqInfo(); if (S.result) renderResult(); } });
  $('lp-wunits').addEventListener('click', (e) => { const w = e.target.dataset.w; if (w) { S.wunit = w; segs(); renderRows(); renderEqInfo(); if (S.result) renderResult(); } });

  // rows (stored internally in cm/kg)
  // handling columns (orientation, stacking, load order) are hidden until asked for, or when a row uses them
  const usesRules = (it) => (it.orient && it.orient !== 'any') || it.stackable === false || it.onTop === false || +it.maxLayers > 0 || (it.prio && it.prio !== 'auto');
  const blankRow = (it) => !it.name && !it.l && !it.w && !it.h && !it.kg && !it.marks;
  function renderRows() {
    const u = S.unit === 'in' ? 'in' : 'cm';
    const adv = S.adv || S.pal || S.items.some((it) => !isDrum(it) && usesRules(it));
    $('lp-advt').checked = adv;
    $('lp-advt').disabled = S.items.some((it) => !isDrum(it) && usesRules(it));
    const tbl = document.querySelector('.lp-table'); tbl.classList.toggle('lp-simple', !adv);
    const H = {
      color: 'Colour', name: S.pal ? 'Pallet name' : 'Package name', marks: S.pal ? 'Pallet nos.' : 'Carton nos.', pal: 'Pallet size',
      l: `${S.items.some(isDrum) ? 'Length / Ø' : 'Length'} (${u})`, w: `Width (${u})`, h: `${S.pal ? 'Height incl. pallet' : 'Height'} (${u})`, qty: 'Qty', kg: `Weight / pc (${S.wunit})`,
      or: 'Orientation', st: S.pal ? 'Double-stack' : 'Others on top', ot: 'Can sit on others', ml: 'Max layers', pr: 'Load order'
    };
    const TT = { color: 'Colour in the 3D plan', marks: 'Carton or package numbers from your packing list, e.g. 1-5. They are used in the loading steps and the video.', or: 'How the package may be turned when loading', st: 'Other packages may be placed on top of this one', ot: 'This package may be placed on top of other cargo (untick to keep it on the floor)', ml: 'Max layers of this item, optional', pr: 'Put this item in first (against the front wall) or last (at the doors)' };
    const ADV = { or: 1, st: 1, ot: 1, ml: 1, pr: 1 };
    const cols = ['color', 'name', 'marks'].concat(S.pal ? ['pal'] : [], ['l', 'w', 'h', 'qty', 'kg', 'or', 'st', 'ot', 'ml', 'pr']);
    $('lp-head').innerHTML = `<tr>${cols.map((c) => `<th class="lp-c-${c}${ADV[c] ? ' lp-adv' : ''}"${TT[c] ? ` title="${TT[c]}"` : ''}>${H[c]}</th>`).join('')}<th></th></tr>`;
    // each cell also carries its label, shown when the rows turn into cards on a phone
    const td = (c, inner, cls = '') => `<td class="lp-c-${c}${ADV[c] ? ' lp-adv' : ''}${cls ? ' ' + cls : ''}"><span class="lp-ml">${H[c]}</span>${inner}</td>`;
    const ph = (i, v) => (i === 0 ? ` placeholder="${v}"` : '');
    $('lp-rows').innerHTML = S.items.map((it, i) => `<tr data-i="${i}">
      ${td('color', `<input type="color" class="lp-color" data-k="color" value="${it.color || PALETTE[i % PALETTE.length]}" aria-label="Colour">`, 'lp-c')}
      ${td('name', `<div class="lp-nm">${isDrum(it) ? '<span class="lp-drum" title="Drum or roll (round)">◯</span>' : ''}<input class="lp-in lp-name" data-k="name" value="${esc(it.name)}" maxlength="60" placeholder="${i === 0 ? 'e.g. Carton A' : 'Package ' + String.fromCharCode(65 + (i % 26))}"></div>`)}
      ${td('marks', `<input class="lp-in lp-small" data-k="marks" placeholder="e.g. 1-5" value="${esc(it.marks || '')}" maxlength="20" aria-label="Carton numbers">`)}
      ${S.pal ? td('pal', `<select class="lp-in lp-pt" data-k="pallet" aria-label="Pallet size">${PALLETS.map(([v, t]) => `<option value="${v}"${palletOf(it) === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`) : ''}
      ${td('l', `<input class="lp-in" data-k="l" inputmode="decimal" ${isDrum(it) ? 'aria-label="Diameter" placeholder="Ø"' : ph(i, S.unit === 'in' ? 24 : 60)} value="${it.l ? +(it.l / lenF()).toFixed(2) : ''}">`)}
      ${td('w', isDrum(it) ? `<input class="lp-in lp-same" value="= Ø" disabled aria-label="Width equals the diameter">` : `<input class="lp-in" data-k="w" inputmode="decimal"${ph(i, S.unit === 'in' ? 16 : 40)} value="${it.w ? +(it.w / lenF()).toFixed(2) : ''}">`)}
      ${td('h', `<input class="lp-in" data-k="h" inputmode="decimal"${ph(i, S.unit === 'in' ? 16 : 40)} value="${it.h ? +(it.h / lenF()).toFixed(2) : ''}">`)}
      ${td('qty', `<input class="lp-in" data-k="qty" inputmode="numeric" value="${it.qty || ''}">`)}
      ${td('kg', `<input class="lp-in" data-k="kg" inputmode="decimal"${ph(i, S.wunit === 'lb' ? 26 : 12)} value="${it.kg ? +(it.kg / wtF()).toFixed(2) : ''}">`)}
      ${td('or', `<select class="lp-in lp-or" data-k="orient" aria-label="Orientation">${(isDrum(it) ? [['upright', 'Standing only'], ['any', 'Can lie down']] : [['any', 'Any way'], ['upright', 'This side up'], ['fixed', 'Fixed, no turning']]).map(([v, t]) => `<option value="${v}"${(it.orient || 'any') === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`)}
      ${td('st', `<input type="checkbox" data-k="stackable" ${it.stackable ? 'checked' : ''} aria-label="Others on top">`, 'lp-c')}
      ${td('ot', `<input type="checkbox" data-k="onTop" ${it.onTop === false ? '' : 'checked'} aria-label="Can sit on other cargo">`, 'lp-c')}
      ${td('ml', `<input class="lp-in lp-small" data-k="maxLayers" inputmode="numeric" placeholder="any" value="${it.maxLayers || ''}">`)}
      ${td('pr', `<select class="lp-in lp-pr" data-k="prio" aria-label="Load order">${PRIO.map(([v, t]) => `<option value="${v}"${(it.prio || 'auto') === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`)}
      <td class="lp-c-del"><button class="lp-x" data-del="${i}" aria-label="Remove">×</button></td></tr>`).join('');
    totals();
    if (window.YAM_TR) try { window.YAM_TR($('lp-head')); window.YAM_TR($('lp-rows')); } catch (err) { /* translation is optional */ }
  }
  $('lp-rows').addEventListener('input', (e) => {
    const tr = e.target.closest('tr'); if (!tr) return;
    const it = S.items[+tr.dataset.i], k = e.target.dataset.k;
    if (k === 'stackable' || k === 'onTop') it[k] = e.target.checked;
    else if (k === 'pallet') { const p = PALLETS.find((x) => x[0] === e.target.value); if (p && p[2]) { it.l = p[2]; it.w = p[3]; renderRows(); return; } }
    else if (k === 'name' || k === 'orient' || k === 'color' || k === 'prio' || k === 'marks') it[k] = e.target.value;
    else {
      const v = parseFloat(e.target.value);
      it[k] = !(v > 0) ? 0 : (k === 'qty' || k === 'maxLayers') ? Math.floor(v) : k === 'kg' ? v * wtF() : v * lenF();
      if (isDrum(it) && k === 'l') it.w = it.l;
    }
    totals();
  });
  $('lp-rows').addEventListener('change', (e) => { if (e.target.type === 'checkbox' || e.target.tagName === 'SELECT') e.target.dispatchEvent(new Event('input', { bubbles: true })); });
  $('lp-rows').addEventListener('click', (e) => { const d = e.target.dataset.del; if (d != null) { S.items.splice(+d, 1); if (!S.items.length) addRow(); renderRows(); } });
  function addRow() {
    const L = String.fromCharCode(65 + (S.items.length % 26));
    S.items.push(S.pal ? { name: 'Pallet ' + L, l: 120, w: 80, h: 0, qty: 1, kg: 0, orient: 'upright', stackable: false, maxLayers: '', color: '' }
      : { name: '', l: 0, w: 0, h: 0, qty: 1, kg: 0, orient: 'any', stackable: true, maxLayers: '', color: '' });
  }
  $('lp-add').addEventListener('click', () => {
    // an empty last row is used first, rather than adding another one
    const last = S.items[S.items.length - 1];
    if (!(last && !S.pal && blankRow(last))) { addRow(); renderRows(); }
    const rows = document.querySelectorAll('#lp-rows tr'), inp = rows[rows.length - 1] && rows[rows.length - 1].querySelector('[data-k="name"]');
    if (inp) inp.focus();
  });
  $('lp-advt').addEventListener('change', (e) => { S.adv = e.target.checked; renderRows(); });
  $('lp-adddrum').addEventListener('click', () => {
    const n = S.items.filter(isDrum).length + 1;
    S.items = S.items.filter((it) => !blankRow(it));
    S.items.push({ name: 'Drum ' + n, shape: 'drum', l: 58, w: 58, h: 88, qty: 1, kg: 0, orient: 'upright', stackable: true, maxLayers: 2, color: '' });
    renderRows();
  });
  $('lp-clear').addEventListener('click', () => { S.items = []; addRow(); S.result = null; $('lp-out').innerHTML = ''; renderRows(); });
  $('lp-clear2').addEventListener('click', () => { if (S.items.some((it) => it.l > 0 || it.qty > 0 || it.name) && !confirm('Clear the whole list and the plan?')) return; $('lp-clear').click(); });
  $('lp-example').addEventListener('click', () => {
    S.unit = 'cm'; S.wunit = 'kg';
    S.items = S.pal ? [
      { name: 'Euro pallets – garments', l: 120, w: 80, h: 160, qty: 22, kg: 420, orient: 'upright', stackable: false, maxLayers: '', color: '' },
      { name: 'Standard pallets – machinery parts', l: 120, w: 100, h: 110, qty: 9, kg: 780, orient: 'upright', stackable: true, maxLayers: 2, color: '' }
    ] : [
      { name: 'Rug bales', l: 120, w: 60, h: 50, qty: 90, kg: 45, orient: 'any', stackable: true, maxLayers: '', color: '' },
      { name: 'Brassware cartons', l: 60, w: 40, h: 40, qty: 260, kg: 18, orient: 'upright', stackable: true, maxLayers: '', color: '' },
      { name: 'Machine on pallet', l: 120, w: 100, h: 110, qty: 4, kg: 650, orient: 'upright', stackable: false, maxLayers: '', color: '' },
      { name: 'Small cartons', l: 40, w: 30, h: 25, qty: 300, kg: 6, orient: 'any', stackable: true, maxLayers: '', color: '' }
    ];
    segs(); renderRows(); renderEqInfo();
  });
  LPImport.init();
  // paste a whole Excel table straight into the package list
  $('lp-rows').addEventListener('paste', (e) => {
    const t = (e.clipboardData || window.clipboardData).getData('text');
    if (t && (/\t/.test(t) || /\n.*\S/.test(t.trim()))) { e.preventDefault(); LPImport.fromText(t); }
  });
  function totals() {
    let pcs = 0, cbm = 0, kg = 0;
    for (const it of S.items) { const q = it.qty || 0; pcs += q; cbm += unitVol(it) * q / 1e6; kg += (it.kg || 0) * q; }
    $('lp-totals').innerHTML = `<b>${fmt(pcs)}</b> pcs · <b>${fmt(cbm, 2)}</b> m³ · <b>${showWt(kg)}</b> ${S.wunit}`;
  }

  // ---------------- calculate
  // the planner tries many loading orders, which can take a few seconds: show that it is working
  $('lp-go').addEventListener('click', () => {
    const b = $('lp-go'); if (b.disabled) return;
    if (LPImport.pending()) {
      const has = S.items.some((it) => it.l > 0 && it.w > 0 && it.h > 0);
      if (has) { // a list is already there: ask which way, instead of guessing
        const box = $('lp-map'); box.scrollIntoView({ block: 'center', behavior: 'smooth' });
        $('lp-out').innerHTML = '<div class="lp-card lp-warn">Your pasted table has not been added yet. Click <b>Add to list</b> or <b>Replace list</b> under the table, then calculate.</div>';
        return;
      }
      LPImport.done(true);
    }
    const label = b.innerHTML; b.disabled = true; b.innerHTML = '<span>Working out the best plan…</span>';
    setTimeout(() => { try { calc(); } finally { b.disabled = false; b.innerHTML = label; } }, 40);
  });
  function calc() {
    const raw = S.items.filter((it) => it.l > 0 && it.w > 0 && it.h > 0 && +it.qty > 0)
      .map((it) => {
        const heavy = S.heavy && S.heavyKg > 0 && (it.kg || 0) >= S.heavyKg;
        if (isDrum(it)) it.w = it.l;
        return { ...it, name: String(it.name || '').trim() || (S.pal ? 'Pallet ' : 'Package ') + String.fromCharCode(65 + (S.items.indexOf(it) % 26)), heavy, upright: it.orient === 'upright' || it.orient === 'fixed' || heavy, onTop: heavy ? false : it.onTop, maxLayers: +it.maxLayers || 0, qty: Math.floor(+it.qty), prio: it.prio || 'auto', color: it.color || PALETTE[S.items.indexOf(it) % PALETTE.length], src: S.items.indexOf(it) };
      });
    if (!raw.length) { $('lp-out').innerHTML = '<div class="lp-card lp-warn">Enter at least one package with length, width, height and quantity.</div>'; return; }
    let items = raw, pb = null;
    if (S.build) {
      const b = S.pb;
      if (!(b.l > 0 && b.w > 0 && b.maxH > b.deck && b.maxKg > 0)) { $('lp-out').innerHTML = '<div class="lp-card lp-warn">Enter the pallet size, the maximum height and the maximum weight per pallet.</div>'; return; }
      pb = E.palletise(raw, { l: b.l, w: b.w, deck: b.deck, maxH: b.maxH, maxKg: b.maxKg, tare: b.tare, name: palName() });
      items = pb.pallets.map((p) => {
        const ks = Object.keys(p.contents).map(Number);
        const main = ks.sort((a, c) => p.contents[c] - p.contents[a])[0];
        const pr = new Set(ks.map((k) => raw[k].prio));
        return { name: 'P' + p.n + ' – ' + (p.mixed ? 'Mixed pallet' : p.label), l: p.l, w: p.w, h: p.h, qty: p.qty, kg: p.kg, orient: 'upright', upright: true, stackable: S.pb.stack, onTop: S.pb.stack, maxLayers: S.pb.stack ? 2 : 0, prio: pr.size === 1 ? [...pr][0] : 'auto', color: raw[main].color, pallet: p };
      });
      for (const t of pb.loose) items.push({ ...raw[t.idx], name: raw[t.idx].name + ' (loose, too big for the pallet)' });
    }
    const gap = (eq) => (S.gapD > 0 || S.gapR > 0 ? { ...eq, L: Math.max(10, eq.L - S.gapD), H: Math.max(10, eq.H - S.gapR), full: eq } : eq);
    const cands = CATS[S.cat].cands().map(([id, cost]) => ({ eq: gap(EQ(id)), cost }));
    const opts = [];
    const mix = E.planMix(items, cands);
    opts.push({ label: 'Recommended', res: mix });
    cands.forEach((c, ci) => {
      // the smallest unit gets the longest search: fitting everything in it saves the most money
      const r1 = E.plan(items, c.eq, { budget: ci === 0 ? 2000 : 400 });
      r1.cost = r1.units.length * c.cost;
      if (!r1.tooBig.length) opts.push({ label: 'Only ' + c.eq.name.replace(/ \(.*\)$/, ''), res: r1 });
    });
    // if a single-type plan is cheaper than the mix, recommend it instead
    let bi = 0;
    // (at the same cost, the plan with the shorter load wins: it leaves room for more and the plan search behind it is more thorough)
    const lenOf = (r) => r.units.reduce((a, u) => a + (u.usedL || 0), 0);
    opts.forEach((o, i) => { const a = o.res, c = opts[bi].res; if (a.totalBoxes >= c.totalBoxes && (a.cost < c.cost - 1e-9 || (Math.abs(a.cost - c.cost) < 1e-9 && a.units.length === c.units.length && lenOf(a) < lenOf(c) - 1))) bi = i; });
    if (bi) { const b = opts.splice(bi, 1)[0]; b.label = 'Recommended'; opts[0].label = 'Mixed sizes'; opts.unshift(b); }
    // drop options that use exactly the same containers as one already listed
    const eqSig = (r) => r.units.map((u) => u.eq.id).sort().join(',');
    for (let i = opts.length - 1; i > 0; i--) if (opts.slice(0, i).some((o) => eqSig(o.res) === eqSig(opts[i].res))) opts.splice(i, 1);
    for (const o of opts) { prep(o.res, items); o.res.cargo = raw; o.res.pb = pb; }
    S.options = opts; S.opt = 0;
    show(0);
    try { history.replaceState(null, '', location.pathname + location.search + '#p=' + encodeState()); } catch (e) { /* ignore */ }
    $('lp-out').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---------------- advice: how to save a unit, and how to use the space that is left
  // Every suggestion is checked by packing the changed load again, so what we say fits does fit in the plan.
  let advTok = 0;
  const nm = (eq) => eq.name.replace(/ \(.*\)$/, '');
  const fits1 = (list, eq) => {
    const it = list.filter((x) => x.qty > 0); if (!it.length) return true;
    const rr = E.plan(it, eq, { budget: 0 });
    return rr.units.length === 1 && !rr.tooBig.length && !rr.notPlaced.length && rr.totalBoxes === it.reduce((a, x) => a + x.qty, 0);
  };
  const tick = () => new Promise((res) => setTimeout(res, 0));
  async function advise(r, part) {
    const items = r.items, n = r.units.length, out = { cut: [], add: [], mix: null, unit: null, pending: true };
    let t0 = Date.now(); const late = () => Date.now() - t0 > 10000;
    const withQty = (q) => items.map((it, i) => ({ ...it, qty: q[i] }));
    const all = items.map((it) => it.qty);
    const volOf = (u) => { const F = Fof(u.eq); return F.L * F.W * F.H; };
    // ---- 1. save a unit
    if (n >= 2) {
      const uMin = r.units.reduce((a, u) => (u.vol < a.vol ? u : a), r.units[0]);
      const rest = r.units.filter((u) => u !== uMin);
      const comp = (us) => { const c = new Map(); for (const u of us) c.set(nm(u.eq), (c.get(nm(u.eq)) || 0) + 1); return [...c].map(([k, v]) => `${v} × ${k}`).join(' + '); };
      out.cut.push({ sure: true, take: Object.entries(uMin.counts).filter((e) => e[1] > 0).map(([i, c]) => ({ i: +i, n: c })), into: comp(rest) });
      if (n === 2) {
        // can everything but a few packages go into the biggest single unit?
        const gapEq = (eq) => (S.gapD > 0 || S.gapR > 0 ? { ...eq, L: Math.max(10, eq.L - S.gapD), H: Math.max(10, eq.H - S.gapR), full: eq } : eq);
        const big = CATS[S.cat].cands().map(([id]) => gapEq(EQ(id))).sort((a, b) => b.L * b.W * b.H - a.L * a.W * a.H)[0];
        const totVol = items.reduce((a, it) => a + unitVol(it) * it.qty, 0), totKg = items.reduce((a, it) => a + (it.kg || 0) * it.qty, 0);
        const overV = totVol - big.L * big.W * big.H, overK = totKg - big.maxKg;
        const order = items.map((it, i) => i).sort((a, b) => unitVol(items[a]) * items[a].qty - unitVol(items[b]) * items[b].qty);
        for (const i of order.slice(0, 8)) {
          if (late()) break;
          const it = items[i];
          let lo = Math.max(1, Math.ceil(Math.max(overV / unitVol(it), it.kg > 0 ? overK / it.kg : 0)));
          if (lo > it.qty) continue;
          const q = all.slice(); q[i] = 0; await tick();
          if (!fits1(withQty(q), big)) continue; // even without this item the rest does not fit
          let hi = it.qty;
          while (lo < hi && !late()) { const mid = (lo + hi) >> 1; q[i] = it.qty - mid; await tick(); if (fits1(withQty(q), big)) hi = mid; else lo = mid + 1; }
          out.cut.push({ take: [{ i, n: hi }], into: `1 × ${nm(big)}`, vol: hi * unitVol(it) });
        }
      }
      // the smallest cuts first; the always-true one (empty the lightest unit) last unless it is the only one
      const found = out.cut.filter((c) => !c.sure).sort((a, b) => a.vol - b.vol).slice(0, 3);
      const sure = out.cut.find((c) => c.sure);
      const same = (c) => c.take.length === 1 && sure.take.length === 1 && c.take[0].i === sure.take[0].i && c.take[0].n >= sure.take[0].n;
      out.cut = found.filter((c) => !same(c)).concat(sure);
    }
    if (part) part(out);
    t0 = Date.now();
    // ---- 2. use the space that is left in the least-filled unit
    const u = r.units.reduce((a, x) => (x.vol / volOf(x) < a.vol / volOf(a) ? x : a), r.units[0]);
    const freeV = volOf(u) - u.vol, freeK = u.eq.maxKg - u.kg;
    if (freeV / volOf(u) > 0.03 && freeK > 0) {
      const base = items.map((it, i) => u.counts[i] || 0);
      await tick();
      if (fits1(withQty(base), u.eq)) {
        out.unit = { index: u.index, name: nm(u.eq), free: freeV };
        const maxMore = async (i, q0) => {
          const it = items[i];
          let hi = Math.min(5000, Math.floor(freeV / unitVol(it)), it.kg > 0 ? Math.floor(freeK / it.kg) : 5000), lo = 0;
          const used = q0.reduce((a, v, k) => a + (v - base[k]) * unitVol(items[k]), 0), usedK = q0.reduce((a, v, k) => a + (v - base[k]) * (items[k].kg || 0), 0);
          hi = Math.min(hi, Math.floor((freeV - used) / unitVol(it)), it.kg > 0 ? Math.floor((freeK - usedK) / it.kg) : hi);
          while (lo < hi && !late()) { const mid = (lo + hi + 1) >> 1, q = q0.slice(); q[i] += mid; await tick(); if (fits1(withQty(q), u.eq)) lo = mid; else hi = mid - 1; }
          return lo;
        };
        for (let i = 0; i < items.length && i < 8; i++) {
          if (late()) break;
          if (items[i].heavy && items[i].stackable === false && freeV < unitVol(items[i])) continue;
          const m = await maxMore(i, base); if (m > 0) out.add.push({ i, n: m });
        }
        out.add.sort((a, b) => b.n * unitVol(items[b.i]) - a.n * unitVol(items[a.i]));
        if (out.add.length >= 2 && !late()) {
          const A = out.add[0], B = out.add[1], a = Math.floor(A.n / 2);
          if (a > 0) { const q = base.slice(); q[A.i] += a; const b = await maxMore(B.i, q); if (b > 0) out.mix = [{ i: A.i, n: a }, { i: B.i, n: b }]; }
        }
        out.add = out.add.slice(0, 4);
      }
    }
    out.pending = false;
    return out;
  }
  // plain-text lines for the screen and the PDFs
  function adviceLines(r) {
    const a = r.advice; if (!a) return [];
    const kn = KN[CATS[S.cat].kind], items = r.items, list = (t) => t.map((x) => `${fmt(x.n)} × ${items[x.i].name}`).join(' and ');
    const L = [];
    for (const c of a.cut) L.push({ kind: 'cut', text: `Leave out ${list(c.take)} and everything else fits in ${c.into}.`, apply: c.take.map((x) => ({ i: x.i, d: -x.n })) });
    if (a.unit && a.add.length) {
      const where = r.units.length > 1 ? `${kn[0]} ${a.unit.index + 1} (${a.unit.name})` : `the ${a.unit.name}`;
      L.push({ kind: 'head', text: `There is ${fmt(a.unit.free / 1e6, 1)} m³ free in ${where}. We found room for:` });
      for (const x of a.add) L.push({ kind: 'add', text: `${fmt(x.n)} more × ${items[x.i].name}`, apply: [{ i: x.i, d: x.n }] });
      if (a.mix) L.push({ kind: 'add', text: `or a mix: ${a.mix.map((x) => `${fmt(x.n)} more × ${items[x.i].name}`).join(' and ')}`, apply: a.mix.map((x) => ({ i: x.i, d: x.n })) });
    }
    return L;
  }
  function paintAdvice() {
    const el = $('lp-adv'), r = S.result; if (!el) return;
    if (r.advice === undefined) { el.innerHTML = '<div class="lp-k">Ways to improve this load</div><div class="lp-muted">Checking how to save space…</div>'; el.hidden = false; return; }
    const L = adviceLines(r);
    if (!L.length && !(r.advice && r.advice.pending)) { el.hidden = true; return; }
    // on screen every fixed phrase sits in its own element, so the page translator can handle it; names and numbers stay as typed
    const A = r.advice, items = r.items, kn = KN[CATS[S.cat].kind];
    const qn = (t, plus) => t.map((x) => `<b>${plus ? '+' : ''}${fmt(x.n)} × ${esc(items[x.i].name)}</b>`).join('<i class="lp-sep">, </i>');
    const btn = (k) => `<button class="lp-btn lp-ghost lp-advb" data-adv="${k}">Apply change</button>`;
    let h = '<div class="lp-k">Ways to improve this load</div>', k = 0;
    if (A.cut.length) {
      h += `<div class="lp-advh"><span>${{ container: 'Save a container', truck: 'Save a truck', ULD: 'Save a ULD', 'air pallet': 'Save an air pallet' }[CATS[S.cat].kind] || 'Save a unit'}</span></div>`;
      for (const c of A.cut) { h += `<div class="lp-advr"><div><span class="lp-muted">Leave out:</span> ${qn(c.take)}<br><span class="lp-muted">Then everything else fits in:</span> <b>${esc(c.into)}</b></div>${btn(k)}</div>`; k++; }
    }
    if (A.unit && A.add.length) {
      h += `<div class="lp-advh"><span>Free space:</span> ${fmt(A.unit.free / 1e6, 1)} m³ <i class="lp-sep">· </i>${r.units.length > 1 ? `<span>${kn[0]} ${A.unit.index + 1}</span> <i class="lp-sep">· </i>` : ''}${esc(A.unit.name)}</div><div class="lp-muted">We found room for:</div>`;
      k++; // the heading line has its own place in the list of suggestions
      for (const x of A.add) { h += `<div class="lp-advr"><div>${qn([x], true)}</div>${btn(k)}</div>`; k++; }
      if (A.mix) { h += `<div class="lp-advr"><div><span class="lp-muted">Or a mix:</span> ${qn(A.mix, true)}</div>${btn(k)}</div>`; k++; }
    }
    if (A.pending) h += '<div class="lp-muted">Checking what else fits…</div>';
    h += '<div class="lp-muted lp-advn">Each suggestion was checked by planning the changed load again. Apply changes the quantities in your list and plans again.</div>';
    el.hidden = false; el.innerHTML = h;
    el.querySelectorAll('[data-adv]').forEach((b) => b.addEventListener('click', () => {
      const x = L[+b.dataset.adv];
      for (const c of x.apply) { const row2 = S.items[r.items[c.i].src]; if (row2) row2.qty = Math.max(0, Math.floor(+row2.qty) + c.d); }
      S.items = S.items.filter((it) => !(+it.qty === 0 && it.l > 0)); if (!S.items.length) addRow();
      renderRows(); calc();
    }));
  }
  function startAdvice() {
    const r = S.result, tok = ++advTok;
    if (!$('lp-adv')) return;
    if (r.advice !== undefined) { paintAdvice(); return; }
    if (S.build || !r.units.length || r.tooBig.length || r.notPlaced.length || r.items.some((it) => it.src == null)) { r.advice = null; paintAdvice(); return; }
    paintAdvice();
    setTimeout(async () => {
      let a = null; try { a = await advise(r, (o) => { r.advice = o; if (tok === advTok && S.result === r) paintAdvice(); }); } catch (e) { console.error(e); }
      r.advice = a; if (tok === advTok && S.result === r) paintAdvice();
    }, 400);
  }
  function palName() { const b = S.pb, p = PALLETS.find((x) => x[0] === b.t && x[2]); return p ? p[1] + ' pallet' : `Pallet ${showLen(b.l)} × ${showLen(b.w)} ${S.unit}`; }
  function show(i) { S.opt = i; S.result = S.options[i].res; S.unitSel = 0; S.palSel = null; S.step = -1; renderResult(); }
  // the loading steps shown: one per block (detailed) or one per row (overview)
  const stepList = (u) => (S.detail === 'row' ? u.steps : (u.dsteps || (u.dsteps = E.detailSteps(u))));
  // step number of every package for a list of steps (packages of later steps are hidden while stepping)
  function stepOf(u, list) {
    if (list._so && list._so.length === u.boxes.length) return list._so;
    const so = new Int32Array(u.boxes.length).fill(1e9);
    list.forEach((st, k) => { if (st.idx) for (const i of st.idx) so[i] = k; else for (let i = st.from; i < st.to; i++) so[i] = k; });
    list._so = so; return so;
  }
  const curU = () => (S.palSel != null && S.result.pb ? S.result.pb.pallets[S.palSel].unit : S.result.units[S.unitSel]);
  const Fof = (eq) => eq.full || eq;
  function prep(res, items) {
    res.items = items;
    // group identical units
    const sig = (u) => u.eq.id + '#' + Object.entries(u.counts).sort().map((e) => e.join(':')).join('|') + '#' + u.boxes.length + '#' + Math.round(u.usedL);
    res.groups = [];
    for (const u of res.units) {
      const g = res.groups[res.groups.length - 1];
      if (g && sig(g.units[0]) === sig(u)) g.units.push(u); else res.groups.push({ units: [u] });
    }
    for (const u of res.units) u.steps = E.steps(u);
    // carton numbers from the packing list (e.g. 1-5): number every package in the order it is loaded
    const start = (t) => { const m = String(t.marks || '').match(/\d+/); return m ? +m[0] : 0; };
    const next = new Map();
    for (const u of res.units) {
      if (!u.boxes.some((b) => start(b.type))) continue;
      u.no = new Int32Array(u.boxes.length);
      const seen = new Uint8Array(u.boxes.length);
      const take = (i) => { if (seen[i]) return; seen[i] = 1; const t = u.boxes[i].type, s0 = start(t); if (!s0) return; const v = next.has(t.idx) ? next.get(t.idx) : s0; u.no[i] = v; next.set(t.idx, v + 1); };
      for (const st of (u.dsteps || (u.dsteps = E.detailSteps(u)))) stepIdx(st).forEach(take);
      for (let i = 0; i < u.boxes.length; i++) take(i);
    }
  }
  function composition(r) {
    const m = new Map();
    for (const u of r.units) m.set(u.eq.name, (m.get(u.eq.name) || 0) + 1);
    return [...m.entries()].map(([k, v]) => `${v} × ${k.replace(/ \(.*\)$/, '')}`).join(' + ');
  }

  function itemColor(type) { return type.color || PALETTE[type.idx % PALETTE.length]; }
  // every package type gets a letter (A, B, C … Z, AA, AB …), shown on the packages and next to its colour everywhere
  function letterOf(i) { let s = '', n = i; do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0); return s; }
  // black or white text, whichever reads better on a colour
  function inkOn(hex) { const c = String(hex || '#000').replace('#', ''), v = parseInt(c.length === 3 ? c.replace(/./g, '$&$&') : c, 16); const r = (v >> 16) & 255, g = (v >> 8) & 255, b = v & 255; return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#111111' : '#FFFFFF'; }
  const badge = (idx, color) => `<span class="lp-code" style="background:${color};color:${inkOn(color)}">${letterOf(idx)}</span>`;
  // "3 across × 4 high" for a regular block; an irregular group (piece-by-piece plans) is shown in the picture instead
  function gridOf(st) {
    if (st.grid === false) return ['placed as shown in the picture'];
    const g = [`${st.across} across`]; if (st.high > 1) g.push(`${st.high} high`); if (st.deep > 1) g.push(`${st.deep} deep`);
    return g;
  }
  // carton numbers from the packing list (e.g. "cartons 6–20") for the packages of one type in a list of box indexes
  function ctnText(u, idxs, type) {
    if (!u || !u.no) return '';
    const v = [];
    for (const i of idxs) if (u.no[i] > 0 && (!type || u.boxes[i].type.idx === type.idx)) v.push(u.no[i]);
    if (!v.length) return '';
    v.sort((a, b) => a - b);
    const parts = [];
    for (let k = 0; k < v.length;) { let j = k; while (j + 1 < v.length && v[j + 1] === v[j] + 1) j++; parts.push(j > k ? v[k] + '–' + v[j] : String(v[k])); k = j + 1; }
    const txt = parts.length > 6 ? parts.slice(0, 6).join(', ') + ' …' : parts.join(', ');
    return (v.length === 1 ? 'carton no. ' : 'carton nos. ') + txt;
  }
  const stepIdx = (st) => { if (st.idx) return st.idx; const a = []; for (let i = st.from; i < st.to; i++) a.push(i); return a; };
  // plain-language description of one block of a loading step
  function partText(p, perRow) {
    const t = p.type, o = p.o;
    const up = o.h === t.h;
    const pallet = !!t.pallet || S.pal;
    const long = Math.max(t.l, t.w);
    const tall = o.h >= Math.max(t.l, t.w, t.h) - 0.01 && o.h > Math.min(t.l, t.w, t.h) + 0.01;
    if (isDrum(t)) {
      const hw = t.l === t.h ? ['standing upright'] : up ? ['standing upright'] : [o.d === t.h ? 'lying down, along the length' : 'lying down, across', 'wedge them so they cannot roll'];
      const across = Math.max(1, Math.round(p.cols / perRow));
      const grids = [`${across} across`]; if (p.rows > 1) grids.push(`${p.rows} high`); if (p.nd > 1) grids.push(`${p.nd} deep`);
      return { n: p.n, name: t.name, where: p.top ? 'on top of the stacks below' : 'on the floor', hows: hw, how: hw.join(', '), grids, grid: grids.join(' × '), dim: `Ø ${showLen(t.l)} × ${showLen(t.h)} ${S.unit}` };
    }
    const flat = t.h < 0.5 * Math.max(t.l, t.w);
    const hows = pallet ? [] : [up ? (flat ? 'lying flat' : 'standing upright') : tall ? 'standing on its end' : 'turned on its side'];
    if (o.d !== o.w && up) hows.push(o.d === long ? 'long side along the ' + (curU().eq.group === 'Pallets & air ULDs' ? 'pallet' : 'length') : 'long side across');
    const across = Math.max(1, Math.round(p.cols / perRow));
    const grids = [`${across} across`]; if (p.rows > 1) grids.push(`${p.rows} high`); if (p.nd > 1) grids.push(`${p.nd} deep`);
    return { n: p.n, name: t.name, where: p.top ? 'on top of the stacks below' : 'on the floor', hows, how: hows.join(', '), grids, grid: grids.join(' × '), dim: `${showLen(o.d)} × ${showLen(o.w)} × ${showLen(o.h)} ${S.unit}` };
  }
  // where a block goes, in words a loading crew can follow (standing at the doors, facing the front wall)
  function placeText(st, u) {
    const F = Fof(u.eq), W = F.W, pal = u.eq.group === 'Pallets & air ULDs';
    const fromL = W - st.z1, toL = W - st.z0, rg = (a, b) => `${showLen(a)}–${showLen(b)} ${S.unit}`, wall = pal ? 'edge' : 'wall';
    let side;
    if (st.z1 - st.z0 >= W - 15) side = 'across the full width';
    else if (fromL < 10) side = `against the left-hand ${wall} (${rg(0, toL)})`;
    else if (st.z0 < 10) side = `against the right-hand ${wall} (${rg(fromL, W)} from the left)`;
    else side = `in the middle, ${rg(fromL, toL)} from the left ${wall}`;
    const lvl = st.y0 < 1 ? 'on the floor' : `on top of the cargo below, from ${showLen(st.y0)} ${S.unit} up`;
    const along = `${rg(st.x0, st.x1)} from the ${pal ? 'far edge' : 'front wall'}`;
    return { side, lvl, along };
  }
  function dStepText(st, k, u, list) {
    const p = placeText(st, u), x = partText({ ...st, cols: st.across, rows: st.high, nd: st.deep }, 1);
    const grid = gridOf(st), ctn = ctnText(u, stepIdx(st), st.type);
    return `<div class="lp-steptitle"><span class="lp-tick" aria-hidden="true"></span>Step ${k + 1} of ${list.length}</div>
      <ul><li>${badge(st.type.idx, itemColor(st.type))}<span><b>${fmt(st.n)} × ${esc(st.type.name)}</b>${ctn ? ` <span class="lp-ctn">(${esc(ctn)})</span>` : ''}${st.reps > 1 ? ` <span class="lp-muted">(${fmt(st.n / st.reps)} in each of ${st.reps} identical rows)</span>` : ''}<br>
      <span>${p.lvl}</span>, <span>${p.side}</span><br>
      <span class="lp-muted">${grid.map((g) => `<span>${g}</span>`).join(' × ')}${x.hows.length ? ' · ' + x.hows.map((h) => `<span>${h}</span>`).join(', ') : ''} · ${x.dim}</span><br>
      <span class="lp-muted">${p.along} · running total ${fmt(st.cumN)} pcs, ${showWt(st.cumKg)} ${S.wunit}</span></span></li></ul>`;
  }
  function stepText(st, k, u) {
    const reps = st.walls.length;
    const parts = st.parts.map((p) => {
      const x = partText(p, reps);
      const ctn = ctnText(u, stepIdx(st), p.type);
      return `<li>${badge(p.type.idx, itemColor(p.type))}<span><b>${fmt(x.n)} × ${esc(x.name)}</b>${ctn ? ` <span class="lp-ctn">(${esc(ctn)})</span>` : ''} ${[x.where, ...x.hows].map((h) => `<span>${h}</span>`).join(', ')}<br><span class="lp-muted">${reps > 1 ? '<span>each row:</span> ' : ''}${x.grids.map((g) => `<span>${g}</span>`).join(' × ')} · ${x.dim}</span></span></li>`;
    }).join('');
    const end = u.eq.group === 'Pallets & air ULDs' ? 'from the far edge' : 'from the front wall';
    return `<div class="lp-steptitle"><span class="lp-tick" aria-hidden="true"></span>Step ${k + 1} of ${u.steps.length}${reps > 1 ? ` · ${reps} identical rows` : ''}</div><div class="lp-muted">${showLen(st.x0)}–${showLen(st.x1)} ${S.unit} ${end} · running total ${fmt(st.cumN)} pcs, ${showWt(st.cumKg)} ${S.wunit}</div><ul>${parts}</ul>`;
  }

  // ---------------- results
  function bar(p, warn) { const c = p > 1 ? '#E2483A' : warn && p > 0.9 ? '#F59E0B' : '#0A6CC2'; return `<span class="lp-bar"><i style="width:${Math.min(100, p * 100).toFixed(1)}%;background:${c}"></i></span>`; }

  function renderResult() {
    const r = S.result;
    const n = r.units.length;
    const kind = CATS[S.cat].kind, kn = KN[kind];
    const totalPcs = r.items.reduce((a, it) => a + it.qty, 0);
    const warn = [];
    for (const t of r.tooBig) warn.push(`<b>${fmt(t.n)} × ${esc(t.type.name)}</b> cannot be loaded: ${t.why}.`);
    for (const t of r.notPlaced) warn.push(`<b>${fmt(t.n)} × ${esc(t.type.name)}</b> were not planned (the planner stops at 200 units). Ask us to plan this load.`);
    const cmp = S.options.length > 1 ? `<div class="lp-cmp"><div class="lp-k">Other ways to ship it · click to view</div><table><tr><th></th><th>${kn[1][0].toUpperCase() + kn[1].slice(1)}</th><th>Avg. fill</th></tr>${S.options.map((o, i) => `<tr class="lp-opt ${i === S.opt ? 'on' : ''}" data-o="${i}"><td>${esc(o.label)}</td><td>${esc(composition(o.res))}</td><td>${o.res.units.length ? Math.round(o.res.units.reduce((a, u) => a + u.util, 0) / o.res.units.length * 100) + '%' : '–'}</td></tr>`).join('')}</table></div>` : '';
    const tabs = r.groups.map((g, gi) => {
      const a = g.units[0].index + 1, b = g.units[g.units.length - 1].index + 1;
      const on = S.palSel == null && g.units.includes(r.units[S.unitSel]);
      return `<button class="lp-tab ${on ? 'on' : ''}" data-u="${g.units[0].index}">${kn[0]} ${a}${b > a ? '–' + b : ''} <small>${esc(g.units[0].eq.name.replace(/ \(.*\)$/, ''))}${g.units.length > 1 ? ` · ×${g.units.length} identical` : ''}</small></button>`;
    }).join('') + (r.pb ? r.pb.pallets.map((p, i) => `<button class="lp-tab lp-ptab ${S.palSel === i ? 'on' : ''}" data-pal="${i}">Pallet P${p.n} <small>×${p.qty} · ${showLen(p.h)} ${S.unit} · ${showWt(p.kg)} ${S.wunit}</small></button>`).join('') : '');
    const pbCard = r.pb ? `<div class="lp-pbsum"><div class="lp-k">Pallets we build first · ${fmt(r.pb.pallets.reduce((a, p) => a + p.qty, 0))} × ${esc(palName())}</div><table class="lp-ut"><tr><th>Pallet</th><th>Qty</th><th>On each pallet</th><th>Height</th><th>Weight each</th></tr>${r.pb.pallets.map((p, i) => `<tr class="lp-popen" data-pal="${i}"><td><b>P${p.n}</b></td><td>${fmt(p.qty)}</td><td>${Object.entries(p.contents).map(([k, n]) => `<span class="lp-dot" style="background:${r.cargo[k].color}"></span>${fmt(n)} × ${esc(r.cargo[k].name)}`).join('<br>')}</td><td>${showLen(p.h)} ${S.unit}</td><td>${showWt(p.kg)} ${S.wunit}</td></tr>`).join('')}</table>${r.pb.loose.length ? `<div class="lp-muted">Loaded loose (too big for the pallet): ${r.pb.loose.map((t) => esc(t.name)).join(', ')}</div>` : ''}</div>` : '';
    const heavyN = r.cargo ? r.cargo.filter((it) => it.heavy).map((it) => esc(it.name)) : [];
    $('lp-out').innerHTML = `
<div class="lp-card lp-sum">
  <div class="lp-sumhead">
    <div><div class="lp-k">You need</div><div class="lp-big">${n ? esc(composition(r)) : 'Nothing could be loaded'}</div>
    <div class="lp-muted">${fmt(r.totalBoxes)} of ${fmt(totalPcs)} packages planned · ${fmt(r.units.reduce((a, u) => a + u.vol, 0) / 1e6, 2)} m³ · ${showWt(r.units.reduce((a, u) => a + u.kg, 0))} ${S.wunit}</div></div>
    ${cmp}
  </div>
  ${warn.length ? `<div class="lp-warn">${warn.join('<br>')}</div>` : ''}
  ${heavyN.length ? `<div class="lp-muted lp-rulenote">Kept upright and on the floor as heavy pieces: ${heavyN.join(', ')}.</div>` : ''}
  ${pbCard}
  <div class="lp-tips" id="lp-adv" hidden></div>
</div>
${n ? `<div class="lp-card">
  <div class="lp-tabs" id="lp-tabs">${tabs}</div>
  <div class="lp-stats" id="lp-stats"></div>
  <div class="lp-viewwrap">
    <div class="lp-view">
      <div class="lp-canvas" id="lp-canvas"><div class="lp-loading">Loading 3D view…</div></div>
      <div class="lp-vbar">
        <div class="lp-seg" id="lp-views"><button data-v="iso" class="on">3D</button><button data-v="top">Top</button><button data-v="side">Side</button><button data-v="door">Doors</button></div>
        <div class="lp-stepnav"><button class="lp-btn lp-ghost" id="lp-prev">◀</button><span id="lp-stepl"></span><button class="lp-btn lp-ghost" id="lp-next">▶</button><button class="lp-btn lp-ghost" id="lp-play">▶ Play</button></div>
      </div>
      <div class="lp-legend" id="lp-legend"></div>
    </div>
    <div class="lp-steps" id="lp-steps"></div>
  </div>
  <div class="lp-row lp-share">
    <button class="lp-btn" id="lp-pdf">↓ Summary PDF</button>
    <button class="lp-btn" id="lp-pdf2">↓ Step-by-step PDF</button>
    <button class="lp-btn lp-ghost lp-clr" id="lp-new">✕ Clear and start a new plan</button>
    <button class="lp-btn lp-vid" id="lp-vid">▶ MP4 loading video for phones</button>
    <label class="lp-vsp"><span>Video speed</span> <select id="lp-vsp" class="lp-in"><option value="slow"${S.vsp === 'slow' ? ' selected' : ''}>Slow</option><option value="normal"${!S.vsp || S.vsp === 'normal' ? ' selected' : ''}>Normal</option><option value="fast"${S.vsp === 'fast' ? ' selected' : ''}>Fast</option></select></label>
    ${CATS[S.cat].kind === 'container' && !S.build ? `<a class="lp-btn lp-ghost" id="lp-vgm" href="vgm-declaration.html#lp=${btoa(unescape(encodeURIComponent(JSON.stringify({ u: S.wunit, c: r.units.map((u) => [u.eq.id, Math.round(u.kg / wtF())]) }))))}">VGM declaration for this load</a>` : ''}
    <a class="lp-btn lp-wa" id="lp-wa" target="_blank" rel="noopener">Get a quote for this load on WhatsApp</a>
    <a class="lp-btn lp-ghost" id="lp-mail">Email this plan</a>
    <button class="lp-btn lp-ghost" id="lp-copy">Copy share link</button>
  </div>
  <p class="lp-fine">Plans are computer-generated estimates for planning. Real loads need allowances for pallets, dunnage, lashing and how the cargo is packed. Always check weight limits for the route, axle loads and the carrier’s rules. Our team can check any plan before you book.</p>
</div>` : ''}`;
    document.querySelectorAll('.lp-opt').forEach((tr) => tr.addEventListener('click', () => show(+tr.dataset.o)));
    if (!n) return;
    $('lp-tabs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-u],[data-pal]'); if (!b) return;
      if (b.dataset.pal != null) { S.palSel = +b.dataset.pal; } else { S.unitSel = +b.dataset.u; S.palSel = null; }
      S.step = -1; renderResult();
    });
    document.querySelectorAll('.lp-popen').forEach((tr) => tr.addEventListener('click', () => { S.palSel = +tr.dataset.pal; S.step = -1; renderResult(); $('lp-tabs').scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
    renderUnit();
    startAdvice();
    shareLinks();
    $('lp-pdf').addEventListener('click', () => makePdf('summary'));
    $('lp-pdf2').addEventListener('click', () => makePdf('steps'));
    $('lp-vid').addEventListener('click', makeVideo);
    $('lp-new').addEventListener('click', () => { if (!confirm('Clear the whole list and the plan?')) return; $('lp-clear').click(); try { $('lp-example').scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { /* ignore */ } });
    $('lp-vsp').addEventListener('change', (e) => { S.vsp = e.target.value; try { localStorage.setItem('ck_lp_vsp', S.vsp); } catch (er) { /* ignore */ } });
    $('lp-copy').addEventListener('click', () => { const u = location.href; (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => { $('lp-copy').textContent = 'Link copied ✓'; }).catch(() => { prompt('Copy this link', u); }); });
  }

  function summaryText() {
    const r = S.result;
    const lines = [`Load plan: ${composition(r)}${S.pal ? ' (palletised)' : ''}${r.pb ? ` (${r.pb.pallets.reduce((a, p) => a + p.qty, 0)} pallets built, ${palName()})` : ''}`];
    for (const it of (r.cargo || r.items)) lines.push(`- ${it.qty} × ${it.name}: ${showLen(it.l)}×${showLen(it.w)}×${showLen(it.h)} ${S.unit}, ${showWt(it.kg)} ${S.wunit}/pc${it.orient === 'fixed' ? ', fixed orientation' : it.upright ? ', this side up' : ''}${it.stackable ? '' : ', non-stackable'}`);
    lines.push('Plan: ' + location.href);
    return lines.join('\n');
  }
  function shareLinks() {
    const txt = 'Hello YAM Logistics, please quote for this shipment.\n' + summaryText();
    $('lp-wa').href = 'https://wa.me/message/E6TS54HPVZHVH1';
    $('lp-mail').href = 'mailto:' + EMAIL + '?subject=' + encodeURIComponent('Load plan – quote request') + '&body=' + encodeURIComponent(txt);
  }

  // utilisation numbers for one unit: [label, used, max, unit text, formatter]
  function utilRows(u) {
    const F = Fof(u.eq), m2 = (v) => fmt(v / 1e4, 1), m3 = (v) => fmt(v / 1e6, 2), L = (v) => showLen(v), W = (v) => showWt(v);
    return [
      ['Weight', u.kg, u.eq.maxKg, S.wunit, W],
      ['Volume', u.vol, F.L * F.W * F.H, 'm³', m3],
      ['Length', u.usedL, F.L, S.unit, L],
      ['Width', u.usedW, F.W, S.unit, L],
      ['Height', u.usedH, F.H, S.unit, L],
      ['Floor area', u.floor, F.L * F.W, 'm²', m2]
    ];
  }
  function balance(u) {
    const off = u.cogX < 0.35 || u.cogX > 0.65 || u.cogZ < 0.4 || u.cogZ > 0.6;
    const side = u.cogZ < 0.4 || u.cogZ > 0.6;
    return { off, text: !off ? 'Well balanced' : side ? 'Weight is to one side: spread heavy items across the width' : u.cogX < 0.35 ? 'Front-heavy: move some heavy items towards the doors' : 'Door-heavy: move heavy items towards the front wall' };
  }
  function renderUnit() {
    const r = S.result, u = curU(), eq = u.eq, isPal = S.palSel != null;
    const bal = balance(u), maxBin = Math.max(1, ...u.bins);
    const rows = utilRows(u).map(([k, a, m, un, f]) => `<tr><td>${k}</td><td><b>${f(a)}</b></td><td>${f(Math.max(0, m - a))}</td><td>${f(m)} ${un}</td><td>${bar(a / m, k === 'Weight')} ${Math.round(a / m * 100)}%</td></tr>`).join('');
    $('lp-stats').innerHTML = `
      <table class="lp-ut"><tr><th></th><th>Used</th><th>Free</th><th>Max</th><th>Fill</th></tr>${rows}</table>
      <div class="lp-wd">
        <div class="lp-k">Weight along the ${isPal ? 'pallet' : 'length'}</div>
        <div class="lp-wbars">${u.bins.map((v) => `<i style="height:${Math.max(2, v / maxBin * 100).toFixed(0)}%" title="${showWt(v)} ${S.wunit}"></i>`).join('')}<b class="lp-cog" style="left:${(u.cogX * 100).toFixed(1)}%"></b></div>
        <div class="lp-wends"><span>${isPal ? 'Far edge' : 'Front wall'}</span><span>${isPal ? 'Near edge' : 'Doors'}</span></div>
        <div><b class="${bal.off ? 'lp-red' : ''}">Centre of gravity ${Math.round(u.cogX * 100)}% along, ${Math.round(u.cogZ * 100)}% across</b><br><span class="lp-muted">${bal.text}. Front half ${showWt(u.frontKg)} ${S.wunit}, rear half ${showWt(u.kg - u.frontKg)} ${S.wunit}.</span></div>
      </div>`;
    const legendList = isPal ? r.cargo : r.items;
    $('lp-legend').innerHTML = legendList.map((it, i) => { const c = u.counts[i]; return c ? `<span>${badge(i, it.color)}${esc(it.name)} × ${fmt(c)}</span>` : ''; }).join('');
    const list = stepList(u);
    const intro = isPal ? `Build pallet P${r.pb.pallets[S.palSel].n} (make ${r.pb.pallets[S.palSel].qty}) · start at the far edge` : 'Loading sequence · start at the front wall, finish at the doors';
    $('lp-steps').innerHTML = `<div class="lp-k">${intro}</div><div class="lp-seg lp-detail" id="lp-detail"><button data-d="block" class="${S.detail === 'block' ? 'on' : ''}">Every block</button><button data-d="row" class="${S.detail === 'row' ? 'on' : ''}">Row by row</button></div>` +
      list.map((st, k) => `<div class="lp-step ${S.step === k ? 'on' : ''}" data-s="${k}">${S.detail === 'row' ? stepText(st, k, u) : dStepText(st, k, u, list)}</div>`).join('') +
      `<div class="lp-step lp-final ${S.step === -1 ? 'on' : ''}" data-s="-1"><div class="lp-steptitle">Finished ${isPal ? 'pallet' : 'load'}</div><div class="lp-muted">${isPal ? 'Stretch-wrap the pallet, strap it if heavy and label it on two sides.' : 'Secure the load at the doors with lashing, airbags or a timber frame.'}</div></div>`;
    $('lp-steps').onclick = (e) => {
      const dd = e.target.closest('[data-d]'); if (dd) { S.detail = dd.dataset.d; S.step = -1; stopPlay(); renderUnit(); return; }
      const d = e.target.closest('[data-s]'); if (!d) return; S.step = +d.dataset.s; stopPlay(); syncStep();
    };
    $('lp-prev').onclick = () => { stopPlay(); const m = list.length; S.step = S.step === -1 ? m - 1 : Math.max(0, S.step - 1); syncStep(); };
    $('lp-next').onclick = () => { stopPlay(); const m = list.length; S.step = S.step === -1 ? 0 : S.step + 1 >= m ? -1 : S.step + 1; syncStep(); };
    $('lp-play').onclick = () => { if (playT) return stopPlay(); S.step = 0; syncStep(); $('lp-play').textContent = '■ Stop'; playT = setInterval(() => { const m = list.length; if (S.step === -1) return stopPlay(); S.step = S.step + 1 >= m ? -1 : S.step + 1; syncStep(); }, 1300); };
    $('lp-views').onclick = (e) => { const v = e.target.dataset.v; if (!v) return; document.querySelectorAll('#lp-views button').forEach((b) => b.classList.toggle('on', b === e.target)); view3d.setView(v); };
    ensure3d().then(() => { view3d.build(u, eq); syncStep(); }).catch(() => { $('lp-canvas').innerHTML = '<div class="lp-loading">The 3D view needs WebGL, which this browser has turned off. The loading steps are listed alongside.</div>'; });
  }
  let playT = null;
  function stopPlay() { if (playT) { clearInterval(playT); playT = null; } const b = $('lp-play'); if (b) b.textContent = '▶ Play'; }
  function syncStep() {
    const u = curU();
    document.querySelectorAll('.lp-step').forEach((d) => d.classList.toggle('on', +d.dataset.s === S.step));
    const on = document.querySelector('.lp-step.on'); if (on && playT) on.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const n = stepList(u).length;
    $('lp-stepl').textContent = S.step === -1 ? `All ${n} steps` : `Step ${S.step + 1} of ${n}`;
    if (view3d.ready) view3d.show(u, S.step);
  }

  // ---------------- 3D
  const view3d = { ready: false };
  let threeP = null;
  function ensure3d() {
    if (threeP) return threeP;
    threeP = new Promise((res, rej) => {
      if (!window.THREE || !THREE.OrbitControls) return rej(new Error('three missing'));
      try {
        const c = document.createElement('canvas');
        if (!(c.getContext('webgl2') || c.getContext('webgl'))) return rej(new Error('no webgl'));
      } catch (e) { return rej(e); }
      res();
    }).then(init3d);
    return threeP;
  }
  function init3d() {
    const host = $('lp-canvas');
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setClearColor(0xF4F8FC, 1);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 1, 100000);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    scene.add(new THREE.HemisphereLight(0xffffff, 0xD5DEE8, 0.74));
    // main light from above the front wall, on the viewer's side: taller stacks shade the lower ones towards the doors
    const dl = new THREE.DirectionalLight(0xffffff, 0.46); dl.castShadow = true; dl.shadow.mapSize.set(2048, 2048); dl.shadow.bias = -0.0006; dl.shadow.normalBias = 1.2; scene.add(dl); scene.add(dl.target);
    const dl2 = new THREE.DirectionalLight(0xffffff, 0.2); dl2.position.set(1.4, 0.5, 0.2); scene.add(dl2);
    const ocam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 100000); let acam = camera;
    let doorGrp = null, doorReach = 0, dimsV = {}, groundM = null;
    const texStore = {};
    function plankTex() {
      const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
      g.fillStyle = '#C8AE86'; g.fillRect(0, 0, 512, 256);
      for (let r = 0; r < 8; r++) { g.fillStyle = r % 2 ? 'rgba(120,90,50,0.07)' : 'rgba(255,255,255,0.05)'; g.fillRect(0, r * 32, 512, 32); g.fillStyle = 'rgba(90,65,35,0.35)'; g.fillRect(0, r * 32, 512, 1.5); const o = (r * 173) % 512; g.fillRect(o, r * 32, 1.5, 32); g.fillRect((o + 260) % 512, r * 32, 1.5, 32); }
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
    }
    function steelTex() {
      const c = document.createElement('canvas'); c.width = 64; c.height = 8; const g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 64, 0);
      gr.addColorStop(0, '#D3DCE5'); gr.addColorStop(0.22, '#E9EEF3'); gr.addColorStop(0.5, '#D3DCE5'); gr.addColorStop(0.72, '#B9C6D2'); gr.addColorStop(1, '#D3DCE5');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 8);
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
    }
    let cyl = null, matB = null, matC = null, epos = null;
    let controls = null, group = null, inst = null, edges = null, eqDims = null, curUnit = null, view = 'iso', doorLbl = null, dims = null;
    // the package type's letter, printed on the top, the door side and the right-hand side of every package
    let decals = [];
    // the packages of the step being loaded get a thick dark outline (a slightly larger dark shell drawn behind them)
    let hull = null, cylHull = null, matH = null, matHC = null;
    const texCache = new Map();
    function letterTex(t) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d'), fs = t.length > 2 ? 52 : t.length > 1 ? 70 : 104;
      g.font = `900 ${fs}px Arial, Helvetica, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineJoin = 'round'; g.lineWidth = fs * 0.14; g.strokeStyle = 'rgba(11,42,74,0.85)'; g.strokeText(t, 64, 68);
      g.fillStyle = '#FFFFFF'; g.fillText(t, 64, 68);
      const tx = new THREE.CanvasTexture(c); tx.anisotropy = 4; return tx;
    }
    function buildDecals(u) {
      decals = [];
      const N = u.boxes.length; if (!N) return;
      // one letter per block of identical packages (a block = one detailed loading step), on its top, door side and near side
      const blocks = u.dsteps || (u.dsteps = E.detailSteps(u)), soRow = stepOf(u, u.steps);
      const F = eqDims, cap = Math.max(26, Math.min(F.W, F.H) * 0.3);
      const byL = new Map();
      for (const st of blocks) {
        const idx = stepIdx(st); if (!idx.length) continue;
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9, own = idx[0];
        for (const i of idx) { const b = u.boxes[i]; x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x + b.dx); y0 = Math.min(y0, b.y); y1 = Math.max(y1, b.y + b.dy); z0 = Math.min(z0, b.z); z1 = Math.max(z1, b.z + b.dz); if (soRow[i] >= soRow[own]) own = i; }
        const t = u.boxes[idx[0]].type, Lt = letterOf(t.idx);
        if (!byL.has(Lt)) byL.set(Lt, []);
        byL.get(Lt).push({ own, x0, x1, y0, y1, z0, z1, drum: isDrum(t) });
      }
      const pg = new THREE.PlaneGeometry(1, 1), m = new THREE.Matrix4();
      const qTop = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
      const qDoor = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), qSide = new THREE.Quaternion();
      const sz = (a, b) => Math.max(3, Math.min(cap, Math.min(a, b) * 0.6));
      for (const [Lt, bl] of byL) {
        const mat = new THREE.MeshBasicMaterial({ map: letterTex(Lt), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        const mesh = new THREE.InstancedMesh(pg, mat, bl.length * 3), owner = new Int32Array(bl.length * 3), mats = new Float32Array(bl.length * 48);
        let k = 0;
        const put = (i, x, y, z, q, sc) => { m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sc, sc, 1)); mesh.setMatrixAt(k, m); mats.set(m.elements, k * 16); owner[k] = i; k++; };
        for (const b of bl) {
          const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, cz = (b.z0 + b.z1) / 2, dx = b.x1 - b.x0, dy = b.y1 - b.y0, dz = b.z1 - b.z0;
          put(b.own, cx, b.y1 + 0.3, cz, qTop, sz(dx, dz));
          if (!b.drum) { put(b.own, b.x1 + 0.3, cy, cz, qDoor, sz(dy, dz)); put(b.own, cx, cy, b.z1 + 0.3, qSide, sz(dx, dy)); }
        }
        mesh.count = k; mesh.instanceMatrix.needsUpdate = true; mesh.renderOrder = 2; mesh.frustumCulled = false;
        group.add(mesh); decals.push({ mesh, owner, mats, n: k });
      }
    }
    // outline only the packages of the current step (cur(i) true), moved with them while they slide in
    function syncHull(cur, shift) {
      if (!hull) return;
      const N = curUnit ? curUnit.boxes.length : 0, ha = hull.instanceMatrix.array, hc = cylHull ? cylHull.instanceMatrix.array : null;
      let k = 0;
      for (let i = 0; i < N; i++) {
        if (!cur(i)) continue;
        ha.set(matH.subarray(i * 16, i * 16 + 16), k * 16); if (hc) hc.set(matHC.subarray(i * 16, i * 16 + 16), k * 16);
        const sh = shift && shift(i); if (sh) { ha[k * 16 + 12] += sh[0]; ha[k * 16 + 13] += sh[1]; if (hc) { hc[k * 16 + 12] += sh[0]; hc[k * 16 + 13] += sh[1]; } }
        k++;
      }
      hull.count = k; hull.instanceMatrix.needsUpdate = true;
      if (cylHull) { cylHull.count = k; cylHull.instanceMatrix.needsUpdate = true; }
    }
    // show / hide / slide the letters with their packages
    function syncDecals(vis, shift) {
      const zero = new Float32Array(16);
      for (const d of decals) {
        const a = d.mesh.instanceMatrix.array;
        for (let k = 0; k < d.n; k++) {
          const i = d.owner[k];
          if (!vis(i)) { a.set(zero, k * 16); continue; }
          a.set(d.mats.subarray(k * 16, k * 16 + 16), k * 16);
          const sh = shift && shift(i); if (sh) { a[k * 16 + 12] += sh[0]; a[k * 16 + 13] += sh[1]; }
        }
        d.mesh.instanceMatrix.needsUpdate = true;
      }
    }
    const dimOff = (F) => Math.max(14, Math.min(F.W, F.H) * 0.14);

    function attach() {
      const h = $('lp-canvas'); if (!h) return;
      if (ro) { ro.disconnect(); ro.observe(h); }
      if (renderer.domElement.parentNode !== h) { h.innerHTML = ''; h.appendChild(renderer.domElement); controls = new THREE.OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.addEventListener('change', render); }
      resize();
    }
    function resize() {
      const h = $('lp-canvas'); if (!h) return;
      const w = h.clientWidth || 800, ht = h.clientHeight || 460;
      renderer.setSize(w, ht, false); renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
      camera.aspect = w / ht; camera.updateProjectionMatrix(); fitFlat(); render();
    }
    window.addEventListener('resize', resize);
    // the 3D box can change size without the window changing (phone layout, cards opening above it)
    let roT = 0, roW = 0, roH = 0;
    const ro = window.ResizeObserver ? new ResizeObserver(() => { const h = $('lp-canvas'); if (!h || (h.clientWidth === roW && h.clientHeight === roH)) return; roW = h.clientWidth; roH = h.clientHeight; clearTimeout(roT); roT = setTimeout(() => { resize(); if (eqDims && view === 'iso') setView('iso'); }, 60); }) : null;
    function render() { renderer.render(scene, acam); }
    function loop() { if (controls && controls.enabled) controls.update(); requestAnimationFrame(loop); render(); }

    function label(text) {
      const c = document.createElement('canvas'); c.width = 512; c.height = 128;
      const g = c.getContext('2d'); g.font = 'bold 68px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = 'rgba(244,248,252,0.92)'; g.strokeText(text, 256, 66); g.fillStyle = '#0B2A4A'; g.fillText(text, 256, 66);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
      return s;
    }

    function build(u, eq) {
      attach();
      if (group) { scene.remove(group); group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) (o.material.map && o.material.map.dispose(), o.material.dispose()); }); }
      group = new THREE.Group(); scene.add(group);
      eqDims = eq.full || eq; curUnit = u;
      const L = eqDims.L, W = eqDims.W, H = eqDims.H;
      group.position.set(-L / 2, -H / 2, -W / 2);
      const isBox = eq.group !== 'Pallets & air ULDs';
      // light and shadow area follow the size of the unit
      {
        const R = Math.max(L, W, H);
        dl.position.set(-L * 0.28, H * 0.5 + R * 0.75, W * 0.5 + R * 0.42); dl.target.position.set(0, 0, 0);
        const sc = dl.shadow.camera, e = Math.sqrt(L * L + W * W + H * H) / 2 + W * 0.6 + 40;
        sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = 1; sc.far = R * 4 + 2000; sc.updateProjectionMatrix();
      }
      // soft shadow on the ground under the unit
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(L * 3 + 2000, W * 3 + 2000), new THREE.ShadowMaterial({ opacity: 0.16, depthWrite: false }));
      ground.rotation.x = -Math.PI / 2; ground.position.set(L / 2, -3.2, W / 2); ground.receiveShadow = true; group.add(ground); groundM = ground;
      // floor: plywood planks
      const ft = plankTex(); ft.repeat.set(Math.max(1, L / 260), Math.max(1, W / 130));
      const floor = new THREE.Mesh(new THREE.BoxGeometry(L, 3, W), new THREE.MeshLambertMaterial({ color: 0xffffff, map: ft }));
      floor.position.set(L / 2, -1.5, W / 2); floor.receiveShadow = true; floor.castShadow = true; group.add(floor);
      doorGrp = null; doorReach = 0;
      if (isBox) {
        // corrugated steel on the front wall and the far side wall, seen from inside only (they vanish when you look from behind)
        const wall = (w, h) => { const t = steelTex(); t.repeat.set(Math.max(2, Math.round(w / 28)), 1); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ color: 0xffffff, map: t, side: THREE.FrontSide })); m.receiveShadow = true; return m; };
        const fw = wall(W, H); fw.rotation.y = Math.PI / 2; fw.position.set(0, H / 2, W / 2); group.add(fw);
        const sw = wall(L, H); sw.position.set(L / 2, H / 2, 0); group.add(sw);
        // frame: corner posts and rails
        const tk = Math.max(3.5, Math.min(7, H * 0.022)), fm = new THREE.MeshLambertMaterial({ color: 0x1F3F63 });
        const bar = (lx, ly, lz, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(lx, ly, lz), fm); m.position.set(x, y, z); group.add(m); };
        for (const x of [-tk / 2, L + tk / 2]) for (const z of [-tk / 2, W + tk / 2]) bar(tk, H + tk * 2, tk, x, H / 2, z);
        for (const y of [-tk / 2, H + tk / 2]) { for (const z of [-tk / 2, W + tk / 2]) { if (y > 0 && z > 0) { const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, H, W), new THREE.Vector3(L, H, W)]), new THREE.LineBasicMaterial({ color: 0x1F3F63 })); group.add(ln); continue; } bar(L, tk, tk, L / 2, y, z); } for (const x of [-tk / 2, L + tk / 2]) bar(tk, tk, W, x, y, W / 2); }
        // the two doors, swung open
        doorGrp = new THREE.Group(); group.add(doorGrp);
        const dw = W / 2, ang = 0.42, dm = new THREE.MeshLambertMaterial({ color: 0xffffff, map: (() => { const t = steelTex(); t.repeat.set(Math.max(2, Math.round(dw / 28)), 1); return t; })(), side: THREE.DoubleSide });
        const em = new THREE.LineBasicMaterial({ color: 0x1F3F63 });
        for (const sgn of [-1, 1]) {
          const hinge = new THREE.Group(); hinge.position.set(L + tk, 0, sgn < 0 ? -tk / 2 : W + tk / 2); hinge.rotation.y = -sgn * ang;
          const g2 = new THREE.BoxGeometry(dw, H, 2.5), d = new THREE.Mesh(g2, dm); d.position.set(dw / 2, H / 2, 0); hinge.add(d);
          const ed = new THREE.LineSegments(new THREE.EdgesGeometry(g2), em); ed.position.copy(d.position); hinge.add(ed);
          for (const fx of [0.3, 0.7]) { const rod = new THREE.Mesh(new THREE.BoxGeometry(2, H * 0.94, 2), fm); rod.position.set(dw * fx, H / 2, sgn * 2.2); hinge.add(rod); }
          doorGrp.add(hinge);
        }
        doorReach = dw * Math.cos(ang) + tk + 4;
      } else {
        const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(L, H, W)), new THREE.LineBasicMaterial({ color: 0x0B2A4A, transparent: true, opacity: 0.55 }));
        box.position.set(L / 2, H / 2, W / 2); group.add(box);
      }
      doorLbl = null;
      // dimension lines with their measurements: one set for the 3D view and one for each flat view
      dims = new THREE.Group(); group.add(dims); dimsV = {};
      {
        const off = dimOff(eqDims), tk = off * 0.45, sw = Math.max(80, Math.min(260, Math.max(L, W, H) * 0.17)), wx = L + doorReach + off * 0.7;
        const lm = new THREE.LineBasicMaterial({ color: 0x0B2A4A, depthTest: false });
        const lt = (v) => `${showLen(v)} ${S.unit}`;
        const set = (name) => { const gr = new THREE.Group(); gr.renderOrder = 5; dims.add(gr); dimsV[name] = gr;
          const seg = (a, b) => { const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]); const ln = new THREE.Line(g, lm); ln.renderOrder = 5; gr.add(ln); };
          // a measured line from a to b with end ticks along the direction t
          const dim = (a, b, t) => { seg(a, b); for (const q of [a, b]) seg(q.map((v, i) => v - t[i] * tk), q.map((v, i) => v + t[i] * tk)); };
          const txt = (t, p) => { const sp = label(t); sp.scale.set(sw, sw / 4, 1); sp.position.set(...p); sp.renderOrder = 6; gr.add(sp); };
          return { dim, txt }; };
        let d = set('iso');
        d.dim([0, 0, W + off], [L, 0, W + off], [0, 0, 1]); d.txt(lt(L), [L / 2, 0, W + off * 2.6]);
        d.dim([0, 0, W + off], [0, H, W + off], [0, 0, 1]); d.txt(lt(H), [-off * 1.2, H / 2, W + off * 2.4]);
        d.dim([wx, 0, 0], [wx, 0, W], [1, 0, 0]); d.txt(lt(W), [wx + off * 1.2 + sw * 0.3, 0, W / 2]);
        d = set('top');
        d.dim([0, 0, W + off], [L, 0, W + off], [0, 0, 1]); d.txt(lt(L), [L / 2, 0, W + off * 2.2]);
        d.dim([-off, 0, 0], [-off, 0, W], [1, 0, 0]); d.txt(lt(W), [-off * 1.6 - sw / 2, 0, W / 2]);
        d = set('side');
        d.dim([0, -off, W], [L, -off, W], [0, 1, 0]); d.txt(lt(L), [L / 2, -off * 2.2, W]);
        d.dim([-off, 0, W], [-off, H, W], [1, 0, 0]); d.txt(lt(H), [-off * 1.6 - sw / 2, H / 2, W]);
        d = set('door');
        d.dim([L, -off, 0], [L, -off, W], [0, 1, 0]); d.txt(lt(W), [L, -off * 2.2, W / 2]);
        d.dim([L, 0, W + off], [L, H, W + off], [0, 0, 1]); d.txt(lt(H), [L, H / 2, W + off * 1.6 + sw / 2]);
        view3d.dimPad = { off, sw, wx };
      }
      if (eq.group !== 'Pallets & air ULDs') { const d = label('DOORS'); d.position.set(L, H + Math.max(18, H * 0.1), W / 2); d.scale.set(Math.max(90, W * 0.55), Math.max(22, W * 0.14), 1); group.add(d); doorLbl = d; }
      else if (eq.id === 'build') { // pallet deck under the cargo
        const deck = new THREE.Mesh(new THREE.BoxGeometry(L, 12, W), new THREE.MeshLambertMaterial({ color: 0xB08A5A })); deck.position.set(L / 2, -7, W / 2); group.add(deck);
      }
      // boxes: one instanced mesh, in loading order
      const N = u.boxes.length;
      const geo = new THREE.BoxGeometry(1, 1, 1);
      inst = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0xffffff }), Math.max(1, N));
      // drums and rolls: a second instanced mesh of cylinders, same index as the box list (unused slots scaled to zero)
      const anyDrum = u.boxes.some((b) => isDrum(b.type));
      cyl = anyDrum ? new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 28), new THREE.MeshLambertMaterial({ color: 0xffffff }), Math.max(1, N)) : null;
      matB = new Float32Array(Math.max(1, N) * 16); matC = cyl ? new Float32Array(Math.max(1, N) * 16) : null;
      const hullM = new THREE.MeshBasicMaterial({ color: 0x0B2A4A, side: THREE.BackSide });
      hull = new THREE.InstancedMesh(geo, hullM, Math.max(1, N)); matH = new Float32Array(Math.max(1, N) * 16);
      cylHull = anyDrum ? new THREE.InstancedMesh(cyl.geometry, hullM, Math.max(1, N)) : null; matHC = anyDrum ? new Float32Array(Math.max(1, N) * 16) : null;
      const T = Math.max(4, Math.min(10, (eq.full || eq).L / 80)); // outline thickness, cm
      const keep = (arr, i, mm) => { if (arr) arr.set(mm.elements, i * 16); };
      const zero = new THREE.Matrix4().makeScale(0, 0, 0), q = new THREE.Quaternion(), qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2), qz = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2), one = new THREE.Quaternion();
      const m = new THREE.Matrix4(), col = new THREE.Color();
      const gap = 0.6; // visual gap between packages (cm)
      const pos = new Float32Array(N * 24 * 3);
      u.boxes.forEach((b, i) => {
        col.set(itemColor(b.type));
        if (isDrum(b.type)) {
          const t = b.type, c = new THREE.Vector3(b.x + b.dx / 2, b.y + b.dy / 2, b.z + b.dz / 2);
          // the cylinder's axis runs along the side that equals the drum's height
          const ax = t.l === t.h || Math.abs(b.dy - t.h) < 0.01 ? 'y' : Math.abs(b.dx - t.h) < 0.01 ? 'x' : 'z';
          const len = ax === 'y' ? b.dy : ax === 'x' ? b.dx : b.dz, dia = ax === 'y' ? Math.min(b.dx, b.dz) : Math.min(b.dy, ax === 'x' ? b.dz : b.dx);
          m.compose(c, ax === 'y' ? one : ax === 'x' ? qx : qz, new THREE.Vector3(Math.max(0.5, dia - gap), Math.max(0.5, len - gap), Math.max(0.5, dia - gap)));
          cyl.setMatrixAt(i, m); cyl.setColorAt(i, col); inst.setMatrixAt(i, zero); inst.setColorAt(i, col); keep(matC, i, m); keep(matB, i, zero);
          m.compose(c, ax === 'y' ? one : ax === 'x' ? qx : qz, new THREE.Vector3(dia + T, len + T, dia + T)); keep(matHC, i, m); keep(matH, i, zero);
          for (let j = 0; j < 24; j++) pos.set([c.x, c.y, c.z], (i * 24 + j) * 3);
          return;
        }
        if (cyl) { cyl.setMatrixAt(i, zero); cyl.setColorAt(i, col); keep(matC, i, zero); keep(matHC, i, zero); }
        m.makeScale(b.dx + T, b.dy + T, b.dz + T); m.setPosition(b.x + b.dx / 2, b.y + b.dy / 2, b.z + b.dz / 2); keep(matH, i, m);
        m.makeScale(Math.max(0.5, b.dx - gap), Math.max(0.5, b.dy - gap), Math.max(0.5, b.dz - gap));
        m.setPosition(b.x + b.dx / 2, b.y + b.dy / 2, b.z + b.dz / 2);
        inst.setMatrixAt(i, m); inst.setColorAt(i, col); keep(matB, i, m);
        // edges
        const x0 = b.x + gap / 2, x1 = b.x + b.dx - gap / 2, y0 = b.y + gap / 2, y1 = b.y + b.dy - gap / 2, z0 = b.z + gap / 2, z1 = b.z + b.dz - gap / 2;
        const P = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
        const Ed = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];
        Ed.forEach((k, j) => { pos.set(P[k], (i * 24 + j) * 3); });
      });
      inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.castShadow = inst.receiveShadow = true; inst.frustumCulled = false;
      group.add(inst);
      if (cyl) { cyl.instanceMatrix.needsUpdate = true; if (cyl.instanceColor) cyl.instanceColor.needsUpdate = true; cyl.castShadow = cyl.receiveShadow = true; cyl.frustumCulled = false; group.add(cyl); }
      hull.count = 0; group.add(hull); if (cylHull) { cylHull.count = 0; group.add(cylHull); }
      epos = pos.slice();
      const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const ecol = new Float32Array(N * 24 * 3);
      u.boxes.forEach((b, i) => { col.set(itemColor(b.type)).multiplyScalar(0.5); for (let j = 0; j < 24; j++) { ecol[(i * 24 + j) * 3] = col.r; ecol[(i * 24 + j) * 3 + 1] = col.g; ecol[(i * 24 + j) * 3 + 2] = col.b; } });
      eg.setAttribute('color', new THREE.BufferAttribute(ecol, 3));
      edges = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85 })); edges.frustumCulled = false;
      group.add(edges);
      buildDecals(u);
      setView(view, true);
      if (!view3d.ready) { view3d.ready = true; loop(); }
    }
    // flat views use a true orthographic camera; the frustum follows the canvas shape
    function fitFlat() {
      const e = eqDims; if (!e || view === 'iso') return;
      const L = e.L, W = e.W, H = e.H, pd = view3d.dimPad || { off: 20, sw: 80 };
      const ext = { top: [L, W], side: [L, H], door: [W, H] }[view];
      const mx = pd.off * 2 + pd.sw + 12, my = pd.off * 3.2 + 10;
      let hw = ext[0] / 2 + mx, hh = ext[1] / 2 + my;
      const h = $('lp-canvas'), asp = h ? (h.clientWidth || 800) / (h.clientHeight || 460) : 1.6;
      if (hw / hh > asp) hh = hw / asp; else hw = hh * asp;
      ocam.left = -hw; ocam.right = hw; ocam.top = hh; ocam.bottom = -hh; ocam.zoom = 1;
      const D = 20000;
      if (view === 'top') { ocam.position.set(0, D, 0); ocam.up.set(0, 0, -1); }
      else if (view === 'side') { ocam.position.set(0, 0, D); ocam.up.set(0, 1, 0); }
      else { ocam.position.set(D, 0, 0); ocam.up.set(0, 1, 0); }
      ocam.lookAt(0, 0, 0); ocam.updateProjectionMatrix();
    }
    function setView(v, keep) {
      view = v || view;
      const e = eqDims; if (!e) return;
      const L = e.L, W = e.W, H = e.H;
      const flat = view !== 'iso';
      for (const k in dimsV) dimsV[k].visible = k === view;
      if (doorGrp) doorGrp.visible = !flat;
      if (groundM) groundM.visible = !flat;
      if (doorLbl) doorLbl.visible = view === 'side' || (view === 'iso' && !doorGrp);
      if (flat) {
        fitFlat(); acam = ocam;
        if (controls) { controls.enabled = false; }
        render(); return;
      }
      acam = camera; if (controls) controls.enabled = true;
      const t = new THREE.Vector3(0, 0, 0);
      const v3 = (camera.aspect < 1.05 ? new THREE.Vector3(1.5, 0.82, 0.9) : new THREE.Vector3(0.95, 0.75, 1.15)).normalize();
      // fit the container (with its open doors and the dimension lines) into the view
      const pd = view3d.dimPad || { off: 20 }, m = pd.off * 2.6;
      const fov = camera.fov * Math.PI / 180, fovH = 2 * Math.atan(Math.tan(fov / 2) * camera.aspect);
      const corners = [];
      for (const x of [-L / 2 - 20, L / 2 + doorReach + pd.off * 1.9 + (pd.sw || 80) * 0.6]) for (const y of [-H / 2 - 10, H / 2 + (doorLbl ? Math.max(40, H * 0.22) : 20)]) for (const z of [-W / 2 - 20, W / 2 + m + 20]) corners.push(new THREE.Vector3(x, y, z));
      const up = new THREE.Vector3(0, 1, 0);
      const right = new THREE.Vector3().crossVectors(up, v3).normalize();
      const upv = new THREE.Vector3().crossVectors(v3, right).normalize();
      // centre the picture on the middle of what has to be seen
      let ax0 = 1e9, ax1 = -1e9, ay0 = 1e9, ay1 = -1e9;
      for (const c of corners) { const a = c.dot(right), b2 = c.dot(upv); ax0 = Math.min(ax0, a); ax1 = Math.max(ax1, a); ay0 = Math.min(ay0, b2); ay1 = Math.max(ay1, b2); }
      t.copy(right.clone().multiplyScalar((ax0 + ax1) / 2)).add(upv.clone().multiplyScalar((ay0 + ay1) / 2));
      let dist = 0;
      for (const c of corners) {
        const q = c.clone().sub(t), depth = q.dot(v3), x = Math.abs(q.dot(right)), y = Math.abs(q.dot(upv));
        dist = Math.max(dist, depth + x / Math.tan(fovH / 2), depth + y / Math.tan(fov / 2));
      }
      // tighten: move in or out until the farthest corner just touches the edge of the picture
      camera.up.set(0, 1, 0);
      for (let it2 = 0; it2 < 6; it2++) {
        camera.position.copy(t.clone().add(v3.clone().multiplyScalar(dist))); camera.lookAt(t); camera.updateMatrixWorld(true); camera.updateProjectionMatrix();
        let mx = 0; for (const c of corners) { const q = c.clone().project(camera); mx = Math.max(mx, Math.abs(q.x), Math.abs(q.y)); }
        if (!(mx > 0) || Math.abs(mx - 0.95) < 0.01) break;
        dist *= 1 + (mx / 0.95 - 1) * 0.85;
      }
      camera.position.copy(t.clone().add(v3.multiplyScalar(dist)));
      camera.lookAt(t); if (controls) { controls.target.copy(t); controls.update(); }
      render();
    }
    function show(u, step) {
      if (!inst || u !== curUnit) return;
      const N = u.boxes.length, list = stepList(u), so = stepOf(u, list);
      const col = new THREE.Color(), white = new THREE.Color(0xffffff), zero = new Float32Array(16);
      const ea = edges.geometry.attributes.position.array;
      for (let i = 0; i < N; i++) {
        const k = so[i], vis = step < 0 || k <= step;
        inst.instanceMatrix.array.set(vis ? matB.subarray(i * 16, i * 16 + 16) : zero, i * 16);
        if (cyl) cyl.instanceMatrix.array.set(vis ? matC.subarray(i * 16, i * 16 + 16) : zero, i * 16);
        if (vis) {
          col.set(itemColor(u.boxes[i].type)); // every package keeps its own colour; the current step is outlined instead
          inst.setColorAt(i, col); if (cyl) cyl.setColorAt(i, col);
          ea.set(epos.subarray(i * 72, i * 72 + 72), i * 72);
        } else ea.fill(0, i * 72, i * 72 + 72);
      }
      inst.count = N; if (cyl) cyl.count = N;
      inst.instanceMatrix.needsUpdate = true; if (cyl) cyl.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      if (cyl && cyl.instanceColor) cyl.instanceColor.needsUpdate = true;
      edges.geometry.attributes.position.needsUpdate = true; edges.geometry.setDrawRange(0, N * 24);
      syncDecals((i) => step < 0 || so[i] <= step);
      syncHull((i) => step >= 0 && so[i] === step);
      render();
    }
    function snapshot(u, step, w, h, v, win) {
      // render offscreen at a fixed size for the PDF
      if (u !== curUnit) build(u, u.eq);
      // isometric-style orthographic camera, framed tightly around the container (and the DOORS label)
      const F = eqDims, L = F.L, W = F.W, H = F.H;
      const dir = new THREE.Vector3(0.95, 0.72, 1.15).normalize(), up = new THREE.Vector3(0, 1, 0);
      const right = new THREE.Vector3().crossVectors(up, dir).normalize(), upv = new THREE.Vector3().crossVectors(dir, right).normalize();
      const pts = [];
      const xa = win ? win[0] - L / 2 : -L / 2, xb = win ? win[1] - L / 2 : L / 2;
      for (const px of [xa, xb]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) pts.push(new THREE.Vector3(px, sy * H / 2, sz * W / 2));
      if (doorLbl && !win) pts.push(new THREE.Vector3(L / 2, H / 2 + Math.max(18, H * 0.1) + Math.max(22, W * 0.14) / 2, 0));
      if (doorGrp && (!win || win[1] >= L - 1)) { doorGrp.visible = true; for (const sy of [-1, 1]) for (const z of [-W / 2 - W * 0.22, W / 2 + W * 0.22]) pts.push(new THREE.Vector3(L / 2 + doorReach, sy * H / 2, z)); } else if (doorGrp) doorGrp.visible = false;
      if (doorLbl) doorLbl.visible = !doorGrp;
      if (!win) { const o = dimOff(F) * 2.6; for (const q of [[L / 2 + doorReach + o, -H / 2, -W / 2], [L / 2 + doorReach + o, -H / 2, W / 2], [-L / 2, -H / 2, W / 2 + o], [L / 2, -H / 2, W / 2 + o], [-L / 2 - o, H / 2, W / 2 + o], [-L / 2, H / 2 + o, W / 2]]) pts.push(new THREE.Vector3(...q)); }
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const q of pts) { const a = q.dot(right), b = q.dot(upv); x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); }
      const pad = 0.02 * Math.max(x1 - x0, y1 - y0);
      let hw = (x1 - x0) / 2 + pad, hh = (y1 - y0) / 2 + pad;
      const asp = w / h; if (hw / hh > asp) hh = hw / asp; else hw = hh * asp;
      const cxm = (x0 + x1) / 2, cym = (y0 + y1) / 2;
      const cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, 1, 100000);
      const ctr = right.clone().multiplyScalar(cxm).add(upv.clone().multiplyScalar(cym));
      cam.position.copy(ctr.clone().add(dir.clone().multiplyScalar(20000))); cam.up.copy(upv); cam.lookAt(ctr); cam.updateProjectionMatrix();
      const pr = renderer.getPixelRatio();
      renderer.setPixelRatio(1); renderer.setSize(w, h, false);
      show(u, step);
      if (dims) dims.visible = false;
      renderer.render(scene, cam);
      if (dims) dims.visible = true;
      const url = renderer.domElement.toDataURL('image/jpeg', 0.86);
      // where a point of the container (local cm) lands on the picture, 0..1 across and down
      view3d.proj = { L, W, H, off: dimOff(F), wx: L + (doorGrp ? doorReach : 0) + dimOff(F) * (doorGrp ? 0.7 : 1), at: (x, y, z) => { const q = new THREE.Vector3(x - L / 2, y - H / 2, z - W / 2); return [(q.dot(right) - cxm + hw) / (2 * hw), (hh - (q.dot(upv) - cym)) / (2 * hh)]; } };
      renderer.setPixelRatio(pr); resize(); setView(view);
      return url;
    }
    // straight-on views with a known scale, so the PDF can draw dimension lines over them
    function snapOrtho(u, w, h, v) {
      if (u !== curUnit) build(u, u.eq);
      const F = eqDims, L = F.L, W = F.W, H = F.H;
      const ext = { top: [L, W], side: [L, H], door: [W, H] }[v];
      let hw = ext[0] / 2 + ext[0] * 0.05 + 30, hh = ext[1] / 2 + ext[1] * 0.12 + 30;
      const asp = w / h;
      if (hw / hh > asp) hh = hw / asp; else hw = hh * asp;
      const cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, 1, 100000);
      const D = 20000;
      if (v === 'top') { cam.position.set(0, D, 0); cam.up.set(0, 0, -1); }
      else if (v === 'side') { cam.position.set(0, 0, D); cam.up.set(0, 1, 0); }
      else { cam.position.set(D, 0, 0); cam.up.set(0, 1, 0); }
      cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
      const pr = renderer.getPixelRatio();
      renderer.setPixelRatio(1); renderer.setSize(w, h, false);
      show(u, -1);
      if (doorLbl) doorLbl.visible = false;
      if (doorGrp) doorGrp.visible = false; if (groundM) groundM.visible = false;
      if (dims) dims.visible = false;
      renderer.render(scene, cam);
      if (dims) dims.visible = true;
      const url = renderer.domElement.toDataURL('image/jpeg', 0.9);
      renderer.setPixelRatio(pr); resize(); setView(view);
      return { url, hw, hh, L, W, H };
    }
    // ---- video frames: an isometric camera that follows the loading, and blocks that slide in from the doors
    function isoCam(w, h, win) {
      const F = eqDims, L = F.L, W = F.W, H = F.H;
      // seen from the door end, a little to the side and from above: the whole unit stays in the picture and the
      // block being loaded is always nearest the viewer
      const dir = new THREE.Vector3(1.5, 0.82, 0.9).normalize(), up = new THREE.Vector3(0, 1, 0);
      const right = new THREE.Vector3().crossVectors(up, dir).normalize(), upv = new THREE.Vector3().crossVectors(dir, right).normalize();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      const add = (q) => { const a = q.dot(right), b = q.dot(upv); x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); };
      for (const px of [win[0] - L / 2, win[1] - L / 2]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) add(new THREE.Vector3(px, sy * H / 2, sz * W / 2));
      if (doorGrp) for (const sy of [-1, 1]) for (const z of [-W / 2 - W * 0.22, W / 2 + W * 0.22]) add(new THREE.Vector3(L / 2 + doorReach, sy * H / 2, z));
      const pad = 0.03 * Math.max(x1 - x0, y1 - y0);
      let hw = (x1 - x0) / 2 + pad, hh = (y1 - y0) / 2 + pad;
      const asp = w / h; if (hw / hh > asp) hh = hw / asp; else hw = hh * asp;
      const ctr = right.clone().multiplyScalar((x0 + x1) / 2).add(upv.clone().multiplyScalar((y0 + y1) / 2));
      const cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, 1, 100000);
      cam.position.copy(ctr.clone().add(dir.clone().multiplyScalar(20000))); cam.up.copy(upv); cam.lookAt(ctr); cam.updateProjectionMatrix();
      return cam;
    }
    let vprev = null;
    function videoBegin(u, w, h) {
      if (u !== curUnit) build(u, u.eq);
      vprev = renderer.getPixelRatio();
      renderer.setPixelRatio(1); renderer.setSize(w, h, false);
      if (dims) dims.visible = false;
      if (doorGrp) { doorGrp.visible = true; doorGrp.children[1].visible = false; } if (doorLbl) doorLbl.visible = false;
      return renderer.domElement;
    }
    // draw step `step` with its blocks `t` (0..1) of the way in; step -1 = empty, step >= steps = all loaded
    function videoFrame(u, list, step, t, win, w, h) {
      const N = u.boxes.length, so = stepOf(u, list), F = eqDims;
      const off = (1 - t) * Math.max(120, F.L * 0.12), lift = (1 - t) * 25;
      const col = new THREE.Color(), white = new THREE.Color(0xffffff), zero = new Float32Array(16);
      const ea = edges.geometry.attributes.position.array, ib = inst.instanceMatrix.array, ic = cyl ? cyl.instanceMatrix.array : null;
      const all = step >= list.length;
      for (let i = 0; i < N; i++) {
        const k = so[i], vis = all || k <= step, cur = k === step && !all;
        if (!vis) { ib.set(zero, i * 16); if (ic) ic.set(zero, i * 16); ea.fill(0, i * 72, i * 72 + 72); continue; }
        ib.set(matB.subarray(i * 16, i * 16 + 16), i * 16); if (ic) ic.set(matC.subarray(i * 16, i * 16 + 16), i * 16);
        ea.set(epos.subarray(i * 72, i * 72 + 72), i * 72);
        if (cur && t < 1) {
          if (ib[i * 16 + 15]) { ib[i * 16 + 12] += off; ib[i * 16 + 13] += lift; }
          if (ic && ic[i * 16 + 15]) { ic[i * 16 + 12] += off; ic[i * 16 + 13] += lift; }
          for (let j = 0; j < 24; j++) { ea[i * 72 + j * 3] += off; ea[i * 72 + j * 3 + 1] += lift; }
        }
        col.set(itemColor(u.boxes[i].type));
        inst.setColorAt(i, col); if (cyl) cyl.setColorAt(i, col);
      }
      inst.count = N; if (cyl) cyl.count = N;
      inst.instanceMatrix.needsUpdate = true; if (cyl) cyl.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true; if (cyl && cyl.instanceColor) cyl.instanceColor.needsUpdate = true;
      edges.geometry.attributes.position.needsUpdate = true; edges.geometry.setDrawRange(0, N * 24);
      syncDecals((i) => all || so[i] <= step, (i) => (!all && so[i] === step && t < 1 ? [off, lift] : null));
      syncHull((i) => !all && step >= 0 && so[i] === step, (i) => (t < 1 ? [off, lift] : null));
      renderer.render(scene, isoCam(w, h, win));
    }
    function videoEnd() {
      if (dims) dims.visible = true; if (doorGrp) doorGrp.children[1].visible = true;
      renderer.setPixelRatio(vprev || 1); resize(); setView(view);
    }
    Object.assign(view3d, { build, show, setView, snapshot, snapOrtho, resize, cur: () => curUnit, videoBegin, videoFrame, videoEnd, dimsL: () => eqDims });
  }

  // ---------------- PDF
  // mode 'summary': overview + one page per unit (3D, 3 measured views, utilisation, weight spread) + stuffing record
  // mode 'steps': the same, plus every loading step with a picture, a tick box and running totals
  async function makePdf(mode) {
    const btn = $(mode === 'steps' ? 'lp-pdf2' : 'lp-pdf');
    if (!window.jspdf || !view3d.ready) { alertBox('The PDF needs the 3D view to load first.'); return; }
    const btns = [$('lp-pdf'), $('lp-pdf2')];
    btns.forEach((b) => { b.disabled = true; });
    const old = btn.textContent; btn.textContent = 'Preparing PDF…';
    await new Promise((res) => setTimeout(res, 30));
    try {
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const r = S.result, cargo = r.cargo || r.items;
      const PW = 297, PH = 210, M = 10, TOP = 28, BOT = PH - 15 - 6;
      const kn = KN[CATS[S.cat].kind];
      const now = new Date();
      const date = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
      const ref = 'LP-' + now.toISOString().slice(2, 16).replace(/[-T:]/g, '');
      const docTitle = mode === 'steps' ? 'Step-by-step loading plan' : 'Load plan summary';
      if (window.YAMBrand) await YAMBrand.ready();
      const clean = (x) => String(x).replace(/[′’]/g, "'").replace(/[″]/g, '"').replace(/[–—]/g, '-').replace(/[×]/g, 'x').replace(/[·]/g, '-').replace(/m³/g, 'm3').replace(/m²/g, 'm2').replace(/[^\x20-\x7E]/g, '');
      const head = (sub) => {
        if (window.YAMBrand) { YAMBrand.header(doc, docTitle, clean(sub)); YAMBrand.footer(doc, clean(`Plan ${ref}, ${date}. Computer-generated plan for guidance: allow for dunnage, lashing and the carrier's rules. Check weights and the actual equipment before loading.`)); return; }
        doc.setFillColor(10, 108, 194); doc.rect(0, 0, PW, 16, 'F'); doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text('CargoKit - ' + docTitle, M, 10.5); doc.setTextColor(11, 42, 74);
      };
      const ink = (c) => { const k = new THREE.Color(c); return [Math.round(k.r * 255), Math.round(k.g * 255), Math.round(k.b * 255)]; };
      const T = (txt, x, y, o = {}) => {
        doc.setFont('helvetica', o.b ? 'bold' : 'normal'); doc.setFontSize(o.s || 9);
        const c = o.c || [11, 42, 74]; doc.setTextColor(c[0], c[1], c[2]);
        doc.text(Array.isArray(txt) ? txt.map(clean) : clean(txt), x, y, o.a ? { align: o.a, angle: o.angle } : o.angle ? { angle: o.angle } : undefined);
      };
      const muted = [94, 120, 145], blue = [10, 108, 194], red = [226, 72, 58];
      const box = (x, y, w, h, fill) => { if (fill) { doc.setFillColor(...fill); doc.rect(x, y, w, h, 'F'); } };
      // a coloured square with the package type's letter in it
      const pdfBadge = (x, y, sz, idx, color, fs) => { doc.setFillColor(...ink(color)); doc.rect(x, y, sz, sz, 'F'); const tc = inkOn(color) === '#FFFFFF' ? [255, 255, 255] : [17, 17, 17]; T(letterOf(idx), x + sz / 2, y + sz * 0.74, { b: true, s: fs, c: tc, a: 'center' }); };
      const tick = (x, y, sz = 3.6) => { doc.setDrawColor(11, 42, 74); doc.setLineWidth(0.3); doc.rect(x, y - sz + 0.6, sz, sz); };
      const shot = async (n) => { if (n % 4 === 0) { btn.textContent = `Preparing PDF… ${n}`; await new Promise((res) => setTimeout(res, 0)); } };
      const unitTitle = (g) => { const a = g.units[0].index + 1, b = g.units[g.units.length - 1].index + 1; return `${kn[0]} ${a}${b > a ? '-' + b : ''} - ${g.units[0].eq.name}`; };
      const rules = (it) => [isDrum(it) ? (it.upright ? 'Drum, standing' : 'Roll, may lie down') : '', isDrum(it) ? '' : it.orient === 'fixed' ? 'Fixed' : it.upright ? 'Upright' : '', it.stackable ? '' : 'No stack on top', it.onTop === false ? 'Floor only' : '', it.prio === 'rear' ? 'Load first' : it.prio === 'door' ? 'Load last' : '', it.heavy ? 'Heavy' : ''].filter(Boolean).join(', ') || '-';

      // ---- page 1: overview
      head(date);
      T(composition(r), M, TOP + 6, { s: 20, b: true });
      const totKg = r.units.reduce((a, u) => a + u.kg, 0), totVol = r.units.reduce((a, u) => a + u.vol, 0);
      const pcs = cargo.reduce((a, it) => a + it.qty, 0);
      T(`Plan ${ref}  |  ${date}  |  ${S.cat === 'truck' ? 'Road' : S.cat === 'uld' ? 'Air' : 'Sea'} shipment${S.build ? ', palletised by this plan' : S.pal ? ', palletised cargo' : ''}`, M, TOP + 12, { c: muted });
      const kp = [[`${r.units.length}`, kn[1]], [fmt(pcs), S.pal ? 'pallets' : 'packages'], [fmt(totVol / 1e6, 2), 'm3 of cargo'], [showWt(totKg), S.wunit + ' total'], [r.units.length ? Math.round(r.units.reduce((a, u) => a + u.util, 0) / r.units.length * 100) + '%' : '-', 'average volume fill']];
      if (r.pb) kp.splice(2, 0, [fmt(r.pb.pallets.reduce((a, p) => a + p.qty, 0)), 'pallets built']);
      const kw = (PW - 2 * M - (kp.length - 1) * 3) / kp.length;
      kp.forEach(([v, l], i) => { const x = M + i * (kw + 3); box(x, TOP + 16, kw, 17, [234, 243, 252]); box(x, TOP + 16, 1.2, 17, blue); T(v, x + 5, TOP + 25.5, { s: 15, b: true }); T(l, x + 5, TOP + 30.5, { s: 8, c: muted }); });
      let y = TOP + 41;
      // with carton numbers from the packing list, they get their own column
      const hasNo = cargo.some((it) => it.marks);
      const cx = hasNo ? [M, M + 6, M + 72, M + 96, M + 138, M + 152, M + 173, M + 194, M + 212] : [M, M + 6, M + 78, M + 128, M + 143, M + 166, M + 190, M + 210];
      const cols = ['', 'Cargo'].concat(hasNo ? ['Carton nos.'] : [], [`L x W x H (${S.unit})`, 'Qty', `Wt/pc (${S.wunit})`, `Total (${S.wunit})`, 'm3', 'Handling']);
      const hdr = () => { box(M, y - 4.2, PW - 2 * M, 6, [11, 42, 74]); cols.forEach((t, i) => T(t, cx[i] + 1, y, { s: 8, b: true, c: [255, 255, 255] })); y += 6.5; };
      hdr();
      cargo.forEach((it, i) => {
        // long names wrap onto a second line rather than being cut off (two lines can differ only at the end)
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
        const nml = doc.splitTextToSize(clean(it.name), cx[2] - cx[1] - 2).slice(0, 2), rh = 6 + (nml.length - 1) * 3.6;
        if (y + rh - 6 > BOT - 6) { doc.addPage(); head('Cargo list'); y = TOP + 4; hdr(); }
        if (i % 2) box(M, y - 4.2, PW - 2 * M, rh, [246, 249, 252]);
        if (r.pb) { doc.setFillColor(...ink(it.color)); doc.rect(cx[0] + 1, y - 3.1, 3.6, 3.6, 'F'); } else pdfBadge(cx[0] + 0.6, y - 3.4, 4.2, i, it.color, 6.6);
        if (nml.length > 1) T(nml[1], cx[1] + 1, y + 3.6, { s: 8.5 });
        const nm = nml[0] || '';
        [nm].concat(hasNo ? [clean(it.marks || '-')] : [], [isDrum(it) ? `dia ${showLen(it.l)} x ${showLen(it.h)}` : `${showLen(it.l)} x ${showLen(it.w)} x ${showLen(it.h)}`, fmt(it.qty), showWt(it.kg), showWt(it.kg * it.qty), fmt(unitVol(it) * it.qty / 1e6, 2), rules(it)]).forEach((t, j) => T(t, cx[j + 1] + 1, y, { s: 8.5 }));
        y += rh;
      });
      y += 4;
      if (r.pb) {
        if (y > BOT - 30) { doc.addPage(); head('Pallets'); y = TOP + 4; }
        T(`Pallets built first: ${r.pb.pallets.reduce((a, p) => a + p.qty, 0)} x ${palName()} (max ${showLen(S.pb.maxH)} ${S.unit} high, ${showWt(S.pb.maxKg)} ${S.wunit} cargo each)`, M, y, { b: true, s: 10 }); y += 6;
        r.pb.pallets.forEach((p) => {
          if (y > BOT - 6) { doc.addPage(); head('Pallets'); y = TOP + 4; }
          T(`P${p.n}  x${p.qty}   ${showLen(p.l)} x ${showLen(p.w)} x ${showLen(p.h)} ${S.unit}, ${showWt(p.kg)} ${S.wunit} each:  ` + Object.entries(p.contents).map(([k, n]) => `${n} x ${cargo[k].name}`).join(' + '), M + 2, y, { s: 8.5 }); y += 5;
        });
        y += 3;
      }
      if (y > BOT - 28) { doc.addPage(); head('Units'); y = TOP + 4; }
      const ux = [M, M + 70, M + 120, M + 150, M + 180, M + 208, M + 236];
      box(M, y - 4.2, PW - 2 * M, 6, [11, 42, 74]);
      [kn[0], 'Equipment', 'Packages', 'Weight', 'Volume', 'Length used', 'Balance'].forEach((t, i) => T(t, ux[i] + 1, y, { s: 8, b: true, c: [255, 255, 255] })); y += 6.5;
      r.groups.forEach((g) => {
        if (y > BOT - 6) { doc.addPage(); head('Units'); y = TOP + 4; hdr(); }
        const u = g.units[0], a = u.index + 1, b = g.units[g.units.length - 1].index + 1, bal = balance(u);
        [`${a}${b > a ? '-' + b + ' (' + g.units.length + ' alike)' : ''}`, u.eq.name.replace(/ \(.*\)$/, ''), fmt(u.boxes.length), `${showWt(u.kg)} (${Math.round(u.kgUtil * 100)}%)`, `${fmt(u.vol / 1e6, 1)} m3 (${Math.round(u.util * 100)}%)`, `${showLen(u.usedL)} of ${showLen(Fof(u.eq).L)}`, bal.off ? 'Check' : 'OK'].forEach((t, j) => T(t, ux[j] + 1, y, { s: 8.5, c: j === 6 && bal.off ? red : undefined }));
        y += 6;
      });
      if (r.tooBig.length || r.notPlaced.length) { y += 2; [...r.tooBig, ...r.notPlaced].forEach((t) => { T(`Not loaded: ${t.n} x ${t.type.name} - ${t.why}`, M, y, { c: red, s: 9 }); y += 5; }); }
      if (S.gapD || S.gapR) { T(`Space kept free: ${showLen(S.gapD)} ${S.unit} at the doors, ${showLen(S.gapR)} ${S.unit} under the roof.`, M, y + 2, { c: muted, s: 8.5 }); y += 6; }
      {
        const AL = adviceLines(r).slice(0, 10), pt = (t) => String(t).replace(/×/g, 'x').replace(/³/g, '3').replace(/[′’]/g, "'");
        if (AL.length && y < BOT - 12 - AL.length * 4.8) {
          y += 5; box(M, y - 4.4, 1.2, AL.length * 4.8 + 7.5, [255, 201, 60]);
          T('Ways to improve this load', M + 4, y, { s: 10, b: true }); y += 5.6;
          for (const x of AL) { T((x.kind === 'head' ? '' : '-  ') + pt(x.text), M + 4, y, { s: 8.6, c: x.kind === 'head' ? muted : undefined }); y += 4.8; }
          T('Each suggestion was checked by planning the changed load again.', M + 4, y, { s: 7.2, c: muted }); y += 5;
        }
      }
      if (window.YAMBrand && y < BOT - 34) YAMBrand.promo(doc, M, BOT - 32, PW - 2 * M);

      // ---- drawing helpers for measured views
      const dimLine = (x1, y1, x2, y2, label, o = {}) => {
        doc.setDrawColor(...(o.c || [11, 42, 74])); doc.setLineWidth(0.25);
        doc.line(x1, y1, x2, y2);
        const vert = Math.abs(x2 - x1) < 0.01, t = 1.2;
        if (vert) { doc.line(x1 - t, y1, x1 + t, y1); doc.line(x2 - t, y2, x2 + t, y2); T(label, x1 - 1.4, (y1 + y2) / 2, { s: 7, b: true, a: 'center', angle: 90, c: o.c }); }
        else { doc.line(x1, y1 - t, x1, y1 + t); doc.line(x2, y2 - t, x2, y2 + t); T(label, (x1 + x2) / 2, y1 - 1.2, { s: 7, b: true, a: 'center', c: o.c }); }
      };
      // measurements drawn straight onto a 3D picture (vector lines, so they stay sharp)
      const isoDims = (u, ix, iy, iw, ih, small) => {
        const pj = view3d.proj; if (!pj) return;
        const { L, W, H, off } = pj, tk = off * 0.45, wx = pj.wx || L + off;
        const P = (x, y, z) => { const [a, b] = pj.at(x, y, z); return [ix + a * iw, iy + b * ih]; };
        const fs = small ? 6.2 : 8;
        const seg = (a, b, c) => { const p = P(...a), q = P(...b); doc.setDrawColor(...c); doc.setLineWidth(small ? 0.2 : 0.3); doc.line(p[0], p[1], q[0], q[1]); };
        // a = start, b = end, n1 = tick direction, out = which way the label sits (3D, cm)
        const dim = (a, b, n1, out, lab, c = [11, 42, 74]) => {
          seg(a, b, c);
          [a, b].forEach((e) => seg(e.map((v, i) => v - n1[i] * tk), e.map((v, i) => v + n1[i] * tk), c));
          const p = P(...a), q = P(...b);
          let ang = -Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
          const mid = a.map((v, i) => (v + b[i]) / 2 + out[i]);
          const m = P(...mid), r = ang * Math.PI / 180, hgt = fs * 0.353 * 0.35;
          T(lab, m[0] + Math.sin(r) * hgt, m[1] + Math.cos(r) * hgt, { s: fs, b: true, c, a: 'center', angle: ang });
        };
        const lt = (v) => `${showLen(v)} ${S.unit}`;
        dim([0, 0, W + off], [L, 0, W + off], [0, 0, 1], [0, 0, off * 1.3], lt(L));
        dim([wx, 0, 0], [wx, 0, W], [1, 0, 0], [off * 2.6, 0, -off * 0.6], lt(W));
        dim([0, 0, W + off], [0, H, W + off], [0, 0, 1], [-off * 0.9, 0, off * 0.9], lt(H));
      };
      const ortho = (u, v, x, y0, w, h) => {
        const pxw = Math.round(w * 9), pxh = Math.round(h * 9);
        const o = view3d.snapOrtho(u, pxw, pxh, v);
        doc.addImage(o.url, 'JPEG', x, y0, w, h);
        const X = (a) => x + (a + o.hw) / (2 * o.hw) * w, Y = (b) => y0 + (o.hh - b) / (2 * o.hh) * h;
        const L = o.L, W = o.W, H = o.H, u2 = (n) => `${showLen(n)} ${S.unit}`;
        if (v === 'side') {
          dimLine(X(-L / 2), Y(-H / 2) + 3.2, X(L / 2), Y(-H / 2) + 3.2, (u.eq.id === 'build' ? 'Pallet ' : u.eq.group === 'Pallets & air ULDs' ? 'Base ' : 'Inside length ') + u2(L));
          dimLine(X(-L / 2), Y(H / 2) - 2, X(-L / 2 + u.usedL), Y(H / 2) - 2, 'Cargo ' + u2(u.usedL), { c: blue });
          dimLine(X(L / 2) + 4, Y(H / 2), X(L / 2) + 4, Y(-H / 2), (u.eq.id === 'build' ? 'max load ' : '') + u2(H));
          T(u.eq.group === 'Pallets & air ULDs' ? '' : 'Front wall', X(-L / 2), Y(-H / 2) + 7.2, { s: 6.5, c: muted }); T(u.eq.group === 'Pallets & air ULDs' ? '' : 'Doors', X(L / 2), Y(-H / 2) + 7.2, { s: 6.5, c: muted, a: 'right' });
        } else if (v === 'top') {
          dimLine(X(-L / 2) - 3, Y(W / 2), X(-L / 2) - 3, Y(-W / 2), u2(W));
          dimLine(X(L / 2) + 3, Y(W / 2), X(L / 2) + 3, Y(W / 2 - u.usedW), u2(u.usedW), { c: blue });
        } else {
          dimLine(X(-W / 2), Y(-H / 2) + 3.2, X(W / 2), Y(-H / 2) + 3.2, u2(W));
          dimLine(X(-W / 2) - 3, Y(H / 2), X(-W / 2) - 3, Y(-H / 2), u2(H));
          dimLine(X(W / 2) + 3, Y(-H / 2 + u.usedH), X(W / 2) + 3, Y(-H / 2), u2(u.usedH), { c: blue });
        }
        T({ side: 'Side view', top: 'Top view', door: u.eq.group === 'Pallets & air ULDs' ? 'End view' : 'View from the doors' }[v], x + 1.5, y0 + 3.6, { s: 7.5, b: true, c: muted });
      };
      const utilBlock = (u, x, y1, w) => {
        T('Space and weight used', x, y1, { b: true, s: 10 }); y1 += 2;
        const c = [x, x + 19, x + 35, x + 51, x + 76];
        box(x, y1, w, 5.5, [11, 42, 74]); ['', 'Used', 'Free', 'Max', 'Fill'].forEach((t, i) => T(t, c[i] + 1, y1 + 3.9, { s: 7.5, b: true, c: [255, 255, 255] })); y1 += 5.5;
        utilRows(u).forEach(([k, a, m, un, f], i) => {
          if (i % 2) box(x, y1, w, 5.5, [246, 249, 252]);
          const pct = a / m;
          [k, f(a), f(Math.max(0, m - a)), f(m) + ' ' + clean(un)].forEach((t, j) => T(t, c[j] + 1, y1 + 3.9, { s: 7.5, b: j === 1 }));
          box(c[4] + 1, y1 + 1.5, w - (c[4] - x) - 12, 2.6, [225, 236, 246]); box(c[4] + 1, y1 + 1.5, (w - (c[4] - x) - 12) * Math.min(1, pct), 2.6, pct > 1 ? red : k === 'Weight' && pct > 0.9 ? [245, 158, 11] : blue);
          T(Math.round(pct * 100) + '%', x + w - 1, y1 + 3.9, { s: 7.5, a: 'right' });
          y1 += 5.5;
        });
        return y1;
      };
      const weightBlock = (u, x, y1, w, isPal) => {
        T('Weight along the ' + (isPal ? 'pallet' : 'length'), x, y1, { b: true, s: 10 }); y1 += 2;
        const h = 13, mx = Math.max(1, ...u.bins), bw = w / 10;
        box(x, y1, w, h, [246, 249, 252]);
        u.bins.forEach((v, i) => { const bh = v / mx * (h - 3); box(x + i * bw + 0.6, y1 + h - bh, bw - 1.2, bh, blue); });
        const cxp = x + u.cogX * w; doc.setDrawColor(...red); doc.setLineWidth(0.5); doc.line(cxp, y1 - 0.5, cxp, y1 + h + 0.5);
        T('CoG', cxp + 1, y1 + 3, { s: 6.5, b: true, c: red });
        T(isPal ? 'Far edge' : 'Front wall', x, y1 + h + 3.4, { s: 6.5, c: muted }); T(isPal ? 'Near edge' : 'Doors', x + w, y1 + h + 3.4, { s: 6.5, c: muted, a: 'right' });
        const bal = balance(u);
        y1 += h + 7.5;
        T(`Centre of gravity: ${Math.round(u.cogX * 100)}% along, ${Math.round(u.cogZ * 100)}% across`, x, y1, { s: 8, b: true, c: bal.off ? red : undefined }); y1 += 4;
        T(doc.splitTextToSize(clean(`${bal.text}. Front half ${showWt(u.frontKg)} ${S.wunit}, rear half ${showWt(u.kg - u.frontKg)} ${S.wunit}.`), w), x, y1, { s: 7.5, c: muted });
        return y1 + 8;
      };
      let n = 0;
      const unitPage = async (u, title, list, isPal) => {
        doc.addPage(); head(title);
        T(title, M, TOP + 4, { b: true, s: 13 });
        const iw = 168, ih = 78;
        doc.addImage(view3d.snapshot(u, -1, 1680, 780, 'iso'), 'JPEG', M, TOP + 7, iw, ih); isoDims(u, M, TOP + 7, iw, ih, false); await shot(++n);
        // colour key under the picture
        let lx = M, ly = TOP + 7 + ih + 4;
        list.forEach((it, i) => {
          const c = u.counts[i]; if (!c) return;
          const t = clean(`${fmt(c)} x ${it.name}`).slice(0, 46); doc.setFontSize(7.5);
          const tw = doc.getTextWidth(t) + 11;
          if (lx + tw > M + iw) { lx = M; ly += 4.6; }
          if (ly > TOP + 7 + ih + 9) return;
          pdfBadge(lx, ly - 3, 3.8, i, it.color, 6.2); T(t, lx + 5, ly, { s: 7.5 }); lx += tw;
        });
        const rx = M + iw + 6, rw = PW - M - rx;
        let yy = utilBlock(u, rx, TOP + 8, rw);
        yy = weightBlock(u, rx, yy + 6, rw, isPal);
        // measured views
        const vy = TOP + 7 + ih + 11, vh = BOT - vy - 1;
        const F = Fof(u.eq), wide = F.L / F.H > 2.2;
        if (wide) {
          const dw = Math.min(56, vh * F.W / F.H * 1.25), sw = (PW - 2 * M - dw - 6) / 2;
          ortho(u, 'side', M, vy, sw, vh); await shot(++n);
          ortho(u, 'top', M + sw + 3, vy, sw, vh); await shot(++n);
          ortho(u, 'door', M + 2 * sw + 6, vy, dw, vh); await shot(++n);
        } else {
          const sw = (PW - 2 * M - 6) / 3;
          ortho(u, 'side', M, vy, sw, vh); ortho(u, 'top', M + sw + 3, vy, sw, vh); ortho(u, 'door', M + 2 * sw + 6, vy, sw, vh); await shot(++n);
        }
        if (isPal || yy < BOT - 20) { /* contents fit in the right column on short loads */ }
        return yy;
      };
      // every block as its own step: 6 per page, each with a picture of the working area, plain instructions and a floor plan
      const stepPages = async (u, title, isPal) => {
        const list = stepList(u), F = Fof(u.eq), per = 6;
        const cw = (PW - 2 * M - 4) / 2, chh = (BOT - TOP + 1 - 2 * 2) / 3;
        const iw = cw * 0.6, ih = chh - 2;
        for (let k = 0; k < list.length; k++) {
          const st = list[k];
          if (k % per === 0) { doc.addPage(); head(title + ' - loading steps'); }
          const c = k % 2, r = Math.floor((k % per) / 2), x = M + c * (cw + 4), y0 = TOP - 1 + r * (chh + 2);
          box(x, y0, cw, chh, [250, 252, 254]);
          doc.setDrawColor(225, 236, 246); doc.setLineWidth(0.2); doc.rect(x, y0, cw, chh);
          // picture: the loaded part plus the area being worked on
          const a = Math.max(0, st.x0 - F.L * 0.35), b = Math.min(F.L, Math.max(st.x1 + F.L * 0.18, a + F.L * 0.45));
          doc.addImage(view3d.snapshot(u, k, Math.round(iw * 8), Math.round(ih * 8), 'iso', [a, b]), 'JPEG', x + 1, y0 + 1, iw, ih); await shot(++n);
          // text
          const tx = x + iw + 3, tw = cw - iw - 5;
          let ty = y0 + 5.5;
          tick(tx, ty, 3.6);
          T(`Step ${k + 1} of ${list.length}`, tx + 5, ty, { b: true, s: 9.5 }); ty += 4.6;
          pdfBadge(tx - 0.3, ty - 3, 4, st.type.idx, itemColor(st.type), 6.4);
          doc.setFont('helvetica', 'bold'); doc.setFontSize(8.2);
          const head1 = doc.splitTextToSize(clean(`${fmt(st.n)} x ${st.type.name}`), tw - 6);
          T(head1.slice(0, 3), tx + 5, ty, { b: true, s: 8.2 }); ty += Math.min(3, head1.length) * 3.4 + 0.4;
          const ctn = ctnText(u, stepIdx(st), st.type);
          if (ctn) { const cl = doc.splitTextToSize(clean(ctn[0].toUpperCase() + ctn.slice(1)), tw - 4.5); T(cl.slice(0, 2), tx + 4.5, ty, { b: true, s: 7.4, c: [180, 83, 9] }); ty += Math.min(2, cl.length) * 3.1 + 0.6; }
          const p = placeText(st, u), xt = partText({ ...st, cols: st.across, rows: st.high, nd: st.deep }, 1);
          const grid = gridOf(st);
          const lines = [
            p.lvl + ', ' + p.side,
            grid.join(' x ') + (xt.hows.length ? ', ' + xt.hows.join(', ') : ''),
            p.along + (st.reps > 1 ? ` (${fmt(st.n / st.reps)} in each of ${st.reps} identical rows)` : ''),
            `Total so far: ${fmt(st.cumN)} pcs, ${showWt(st.cumKg)} ${S.wunit}`
          ];
          // floor plan at the bottom of the text column
          const fpw = tw, fph = Math.min(12, Math.max(5, fpw * F.W / F.L)), fpy = y0 + chh - fph - 2.5;
          doc.setFontSize(6.9);
          for (const ln of lines) {
            const wr = doc.splitTextToSize(clean(ln), tw);
            for (const w of wr) { if (ty > fpy - 3) break; T(w, tx, ty, { s: 6.9, c: ln === lines[3] ? muted : undefined }); ty += 2.9; }
            ty += 0.5;
          }
          const sx = fpw / F.L, sz = fph / F.W, so = stepOf(u, list);
          doc.setFillColor(255, 255, 255); doc.rect(tx, fpy, fpw, fph, 'F');
          doc.setFillColor(214, 222, 230);
          u.boxes.forEach((bx, i) => { if (so[i] < k && bx.y < 1) doc.rect(tx + bx.x * sx, fpy + (F.W - bx.z - bx.dz) * sz, bx.dx * sx, bx.dz * sz, 'F'); });
          doc.setFillColor(...ink(itemColor(st.type)));
          for (const i of st.idx) { const bx = u.boxes[i]; doc.rect(tx + bx.x * sx, fpy + (F.W - bx.z - bx.dz) * sz, bx.dx * sx, bx.dz * sz, 'F'); }
          doc.setDrawColor(11, 42, 74); doc.setLineWidth(0.25); doc.rect(tx, fpy, fpw, fph);
          T(isPal ? 'far edge' : 'front', tx, fpy + fph + 2.2, { s: 5.5, c: muted }); T(isPal ? 'near edge' : 'doors', tx + fpw, fpy + fph + 2.2, { s: 5.5, c: muted, a: 'right' });
          T('left', tx - 0.6, fpy + 2, { s: 5.2, c: muted, a: 'right' });
          if (n > 220) break;
        }
      };
      const signOff = (u, idx) => {
        doc.addPage(); head(`Stuffing record - ${kn[0]} ${idx + 1}`);
        T(`Stuffing record - ${kn[0]} ${idx + 1}: ${u.eq.name}`, M, TOP + 4, { b: true, s: 13 });
        T(`Planned: ${fmt(u.boxes.length)} ${S.pal || r.pb ? 'pallets / packages' : 'packages'}, ${showWt(u.kg)} ${S.wunit} cargo, ${fmt(u.vol / 1e6, 2)} m3. Plan ${ref}.`, M, TOP + 10, { s: 9, c: muted });
        const F = [[S.cat === 'truck' ? 'Vehicle no.' : S.cat === 'uld' ? 'ULD no.' : 'Container no.', ''], ['Seal no.', ''], ['Size / type', u.eq.name.replace(/ \(.*\)$/, '')], [S.cat === 'dry' || S.cat === 'reefer' ? 'Tare weight (' + S.wunit + ')' : 'Empty weight (' + S.wunit + ')', ''],
          ['Cargo weight (' + S.wunit + ')', `planned ${showWt(u.kg)}, actual:`], [S.cat === 'dry' || S.cat === 'reefer' ? 'VGM (' + S.wunit + '), method 1 / 2' : 'Gross weight (' + S.wunit + ')', ''], ['Date and time', ''], ['Place of stuffing', ''], ['Truck / trailer no.', '']];
        const fw = (PW - 2 * M - 6) / 3, fh = 11;
        F.forEach(([k, v], i) => { const x = M + (i % 3) * (fw + 3), y0 = TOP + 14 + Math.floor(i / 3) * (fh + 2); doc.setDrawColor(207, 224, 239); doc.setLineWidth(0.3); doc.rect(x, y0, fw, fh); T(k, x + 2, y0 + 3.6, { s: 7, c: muted }); if (v) T(v, x + 2, y0 + 8.6, { s: 9, b: true }); });
        let yy = TOP + 14 + 3 * (fh + 2) + 6;
        const lists = [
          ['Before loading', [S.cat === 'truck' ? 'Truck body clean, dry, no holes, roof and floor sound' : 'Container clean, dry, no holes (no daylight inside with doors shut)', 'Doors, hinges and locking bars work', 'No old labels, smells or nails on the floor', 'Lashing, dunnage and airbags ready', 'DG labels and documents ready, if any']],
          ['Photos to take', ['Empty, inside, before loading', 'Half loaded', 'Fully loaded, before closing', 'Doors closed with the seal fitted', 'Seal number close-up', 'Container number and the CSC plate']],
          ['After loading', ['Load secured at the doors', 'Weights checked against the plan', 'Seal number written on the documents', 'Copy of this record kept with the documents']]
        ];
        lists.forEach(([h, items], i) => { const x = M + i * (fw + 3); let ly = yy; T(h, x, ly, { b: true, s: 10 }); ly += 6; items.forEach((t) => { tick(x, ly); T(t, x + 5.5, ly, { s: 8.2 }); ly += 6; }); });
        yy += 46;
        T('Differences from the plan, damage or remarks', M, yy, { b: true, s: 10 }); yy += 2;
        doc.setDrawColor(207, 224, 239); for (let i = 1; i <= 3; i++) doc.line(M, yy + i * 7, PW - M, yy + i * 7);
        yy += 29;
        ['Loaded by (name and signature)', 'Supervisor / shipper (name and signature)', S.cat === 'truck' ? 'Driver (name and signature)' : 'Transporter / driver (name and signature)'].forEach((t, i) => { const x = M + i * (fw + 3); doc.setDrawColor(11, 42, 74); doc.line(x, yy + 8, x + fw - 6, yy + 8); T(t, x, yy + 12, { s: 7.5, c: muted }); });
      };

      const prevDetail = S.detail; S.detail = 'block';
      // ---- pallet builds
      if (r.pb) for (const [i, p] of r.pb.pallets.entries()) {
        const u = p.unit;
        await unitPage(u, `Pallet P${p.n} (build ${p.qty}) - ${showLen(p.l)} x ${showLen(p.w)} x ${showLen(p.h)} ${S.unit}, ${showWt(p.kg)} ${S.wunit}`, cargo, true);
        if (mode === 'steps') await stepPages(u, `Pallet P${p.n}`, true);
        if (n > 160) break;
      }
      // ---- units
      for (const g of r.groups) {
        const u = g.units[0], title = unitTitle(g) + (g.units.length > 1 ? ` (load all ${g.units.length} the same way)` : '');
        await unitPage(u, title, r.items, false);
        if (mode === 'steps') await stepPages(u, unitTitle(g), false);
        if (n > 160) break;
      }
      S.detail = prevDetail;
      // ---- stuffing records
      r.units.slice(0, 30).forEach((u, i) => signOff(u, i));
      if (window.YAMBrand) YAMBrand.finish(doc);
      doc.save(`CargoKit-load-plan-${mode === 'steps' ? 'step-by-step' : 'summary'}-${r.units.length}-${kn[1].replace(' ', '-')}.pdf`);
    } catch (e) {
      console.error(e); alertBox('Sorry, the PDF could not be created in this browser.');
    } finally {
      btns.forEach((b) => { b.disabled = false; }); btn.textContent = old;
      const u = curU(); if (view3d.ready && view3d.cur() !== u) view3d.build(u, u.eq);
      syncStep();
    }
  }
  // ---------------- loading video (portrait MP4 for the phone of the person loading)
  let muxerP = null;
  const loadMuxer = () => muxerP || (muxerP = new Promise((res, rej) => { if (window.Mp4Muxer) return res(); const sc = document.createElement('script'); sc.src = 'vendor/mp4-muxer.js'; sc.onload = () => res(); sc.onerror = rej; document.head.appendChild(sc); }));
  async function pickCodec(w, h) {
    if (!window.VideoEncoder || !window.VideoFrame) return null;
    const list = w > 720 ? ['avc1.640028', 'avc1.4d4028', 'avc1.42e028'] : ['avc1.4d401f', 'avc1.42001f', 'avc1.640028', 'avc1.4d4028'];
    for (const codec of list) {
      try { const r = await VideoEncoder.isConfigSupported({ codec, width: w, height: h, bitrate: w > 720 ? 5000000 : 2500000, framerate: 24 }); if (r && r.supported) return codec; } catch (e) { /* try next */ }
    }
    return null;
  }
  async function makeVideo() {
    const btn = $('lp-vid');
    if (!view3d.ready) { alertBox('The video needs the 3D view to load first.'); return; }
    // everything is laid out on a 720 x 1280 page and drawn K times larger (full HD when the browser can encode it)
    const VW = 720, VH = 1280, GH = 700, FPS = 24;
    let K = 1.5, codec = await pickCodec(VW * K, VH * K);
    if (!codec) { K = 1; codec = await pickCodec(VW, VH); }
    if (!codec) { alertBox('This browser cannot make MP4 videos. Please use Chrome, Edge or Safari (on a computer or phone) to make the loading video.'); return; }
    const old = btn.textContent; btn.disabled = true; btn.textContent = 'Making video…';
    const r = S.result, u = curU(), isPal = S.palSel != null;
    const prevDetail = S.detail; S.detail = 'block';
    const list = stepList(u);
    try {
      await loadMuxer();
      const cv = document.createElement('canvas'); cv.width = VW * K; cv.height = VH * K;
      const g = cv.getContext('2d'); g.setTransform(K, 0, 0, K, 0, 0);
      const muxer = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: 'avc', width: VW * K, height: VH * K }, fastStart: 'in-memory' });
      let encErr = null;
      const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { encErr = e; } });
      enc.configure({ codec, width: VW * K, height: VH * K, bitrate: K > 1 ? 5000000 : 2500000, framerate: FPS });
      const gl = view3d.videoBegin(u, VW * K, GH * K);
      const F = view3d.dimsL(), L = F.L;
      let ts = 0, nf = 0;
      const emit = async (dur, key) => {
        const fr = new VideoFrame(cv, { timestamp: Math.round(ts * 1e6), duration: Math.round(dur * 1e6) });
        enc.encode(fr, { keyFrame: !!key }); fr.close(); ts += dur; nf++;
        if (enc.encodeQueueSize > 8) await new Promise((res) => setTimeout(res, 0));
        if (encErr) throw encErr;
      };
      const kn = KN[CATS[S.cat].kind];
      const unitName = isPal ? `Pallet P${r.pb.pallets[S.palSel].n} (${r.pb.pallets[S.palSel].qty} to build)` : `${kn[0]} ${u.index + 1} of ${r.units.length} · ${u.eq.name.replace(/ \(.*\)$/, '')}`;
      // coloured square with the package type's letter, in bold
      const vBadge = (x, y, sz, idx, color) => { g.fillStyle = color; g.fillRect(x, y, sz, sz); g.fillStyle = inkOn(color); g.font = `bold ${Math.round(sz * 0.62)}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(letterOf(idx), x + sz / 2, y + sz / 2 + 1); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; };
      const wrap = (txt, maxW) => { const words = String(txt).split(' '), out = []; let line = ''; for (const w of words) { const t2 = line ? line + ' ' + w : w; if (g.measureText(t2).width > maxW && line) { out.push(line); line = w; } else line = t2; } if (line) out.push(line); return out; };
      const header = (right) => {
        g.fillStyle = '#0B2A4A'; g.fillRect(0, 0, VW, 112);
        g.fillStyle = '#FFC93C'; g.fillRect(0, 112, VW, 6);
        let hx = 28; if (CK_ICON.complete && CK_ICON.naturalWidth) { g.drawImage(CK_ICON, 28, 18, 44, 44); hx = 84; }
        g.fillStyle = '#FFFFFF'; g.font = 'bold 34px Arial'; g.textAlign = 'left'; g.fillText('CargoKit', hx, 52);
        g.fillStyle = '#CFE3F5'; g.font = '24px Arial'; g.fillText(unitName.slice(0, 44), 28, 88);
        if (right) { g.fillStyle = '#FFC93C'; g.font = 'bold 30px Arial'; g.textAlign = 'right'; g.fillText(right, VW - 28, 50); g.textAlign = 'left'; }
      };
      const footer = () => { g.fillStyle = '#0B2A4A'; g.fillRect(0, VH - 56, VW, 56); g.fillStyle = '#FFFFFF'; g.font = '22px Arial'; g.textAlign = 'center'; g.fillText('www.CargoKit.ai · free shipping tools, no sign-up', VW / 2, VH - 30); g.fillStyle = '#9FB6CC'; g.font = '15px Arial'; g.fillText('Made free with CargoKit', VW / 2, VH - 9); g.textAlign = 'left'; };
      const plan = (k, y0) => {
        const pw = VW - 56, ph = Math.max(50, Math.min(96, pw * F.W / F.L)), x0 = 28, so = stepOf(u, list), sx = pw / F.L, sz = ph / F.W;
        g.fillStyle = '#FFFFFF'; g.fillRect(x0, y0, pw, ph);
        u.boxes.forEach((bx, i) => { if (bx.y > 1 && so[i] !== k) return; if (k >= 0 && so[i] > k) return; g.fillStyle = so[i] === k ? itemColor(bx.type) : '#D6DEE6'; g.fillRect(x0 + bx.x * sx, y0 + (F.W - bx.z - bx.dz) * sz, Math.max(1, bx.dx * sx - 0.5), Math.max(1, bx.dz * sz - 0.5)); });
        g.strokeStyle = '#0B2A4A'; g.lineWidth = 2; g.strokeRect(x0, y0, pw, ph);
        g.fillStyle = '#5E7891'; g.font = '19px Arial'; g.fillText(isPal ? 'far edge' : 'front wall', x0, y0 + ph + 24); g.textAlign = 'right'; g.fillText(isPal ? 'near edge' : 'doors', x0 + pw, y0 + ph + 24); g.textAlign = 'left';
        g.save(); g.translate(x0 - 6, y0 + 4); g.rotate(-Math.PI / 2); g.textAlign = 'right'; g.fillText('left', 0, 0); g.restore();
      };
      const win = () => [0, L];
      const seen = new Set();
      const lerpW = (a, b, e) => [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
      const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
      const scene3d = (k, t, w) => { view3d.videoFrame(u, list, k, t, w, VW * K, GH * K); g.fillStyle = '#F4F8FC'; g.fillRect(0, 118, VW, GH); g.drawImage(gl, 0, 118, VW, GH); };
      const panelTop = 118 + GH;
      const progress = (k) => { g.fillStyle = '#E1EDF7'; g.fillRect(0, panelTop, VW, 8); g.fillStyle = '#0A6CC2'; g.fillRect(0, panelTop, VW * Math.max(0, Math.min(1, (k + 1) / list.length)), 8); };
      // intro
      g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, VW, VH);
      header('Loading video'); scene3d(-1, 1, [0, L]); progress(-1);
      g.fillStyle = '#0B2A4A'; g.font = 'bold 40px Arial'; g.fillText(`${list.length} loading steps`, 28, panelTop + 66);
      g.fillStyle = '#3D5873'; g.font = '26px Arial'; g.fillText(`${fmt(u.boxes.length)} packages · ${showWt(u.kg)} ${S.wunit} · ${fmt(u.vol / 1e6, 1)} m³`, 28, panelTop + 106);
      let ly = panelTop + 156;
      (isPal ? r.cargo : r.items).forEach((it, i) => { const c = u.counts[i]; if (!c || ly > VH - 120) return; vBadge(28, ly - 28, 34, i, it.color); g.fillStyle = '#0B2A4A'; g.font = '26px Arial'; g.textAlign = 'left'; g.fillText(`${fmt(c)} × ${it.name}`.slice(0, 40), 74, ly); ly += 44; });
      g.fillStyle = '#5E7891'; g.font = '22px Arial'; g.fillText('Pause at any step. Left and right are as seen from the doors.', 28, VH - 80);
      footer();
      await emit(1, true); await emit(1); await emit(1);
      // steps
      for (let k = 0; k < list.length; k++) {
        const st = list[k], wA = win(k - 1), wB = win(k), p = placeText(st, u), xt = partText({ ...st, cols: st.across, rows: st.high, nd: st.deep }, 1);
        const grid = gridOf(st), ctn = ctnText(u, stepIdx(st), st.type);
        const draw = (t) => {
          g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, VW, VH);
          header(`Step ${k + 1} / ${list.length}`);
          scene3d(k, ease(t), lerpW(wA, wB, ease(t * 1.6)));
          progress(k);
          let y = panelTop + 58;
          vBadge(24, y - 36, 44, st.type.idx, itemColor(st.type));
          g.fillStyle = '#0B2A4A'; g.font = 'bold 34px Arial';
          for (const ln of wrap(`${fmt(st.n)} × ${st.type.name}`, VW - 110).slice(0, 2)) { g.fillText(ln, 76, y); y += 42; }
          if (ctn) { g.fillStyle = '#B45309'; g.font = 'bold 28px Arial'; for (const ln of wrap(ctn[0].toUpperCase() + ctn.slice(1), VW - 110).slice(0, 2)) { g.fillText(ln, 76, y); y += 36; } }
          g.font = '26px Arial'; g.fillStyle = '#0B2A4A';
          const lines = [p.lvl[0].toUpperCase() + p.lvl.slice(1) + ', ' + p.side, grid.join(' × ') + (xt.hows.length ? ' · ' + xt.hows.join(', ') : ''), p.along + (st.reps > 1 ? ` (${fmt(st.n / st.reps)} in each of ${st.reps} rows)` : '')];
          y += 6;
          for (const L2 of lines) for (const ln of wrap(L2, VW - 56)) { if (y > VH - 240) break; g.fillText(ln, 28, y); y += 34; }
          g.fillStyle = '#5E7891'; g.font = '24px Arial'; g.fillText(`Total so far: ${fmt(st.cumN)} pcs, ${showWt(st.cumKg)} ${S.wunit}`, 28, Math.min(y + 4, VH - 204));
          plan(k, VH - 186);
          footer();
        };
        const sig = [st.type.idx, st.across, st.high, st.deep, Math.round(st.y0 || 0), Math.round(st.z0 || 0)].join('|'), again = seen.has(sig); seen.add(sig);
        // speed: how long a step slides in and how long it is held (a repeat of a step already shown is held for less)
        const SP = { slow: [22, 22, 3.2, 1.6], normal: [16, 12, 1.5, 0.6], fast: [10, 8, 0.7, 0.3] }[S.vsp] || [16, 12, 1.5, 0.6];
        const AN = again ? SP[1] : SP[0], hold = again ? SP[3] : SP[2];
        for (let f = 0; f <= AN; f++) { draw(f / AN); await emit(1 / FPS, f === 0); }
        for (let hd = 0, nh = Math.max(1, Math.round(hold / 0.3)); hd < nh; hd++) await emit(hold / nh);
        btn.textContent = `Making video… ${Math.round((k + 1) / list.length * 100)}%`;
      }
      // finished load
      g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, VW, VH);
      header('Finished'); scene3d(list.length, 1, [0, L]); progress(list.length);
      g.fillStyle = '#0B2A4A'; g.font = 'bold 40px Arial'; g.fillText(isPal ? 'Pallet finished' : 'Load finished', 28, panelTop + 66);
      g.font = '27px Arial'; let fy = panelTop + 112;
      for (const ln of wrap(isPal ? 'Stretch-wrap the pallet, strap it if heavy and label it on two sides.' : 'Secure the load at the doors with lashing, airbags or a timber frame. Note the seal number and take the photos on the stuffing record.', VW - 56)) { g.fillText(ln, 28, fy); fy += 38; }
      g.fillStyle = '#3D5873'; g.font = '26px Arial'; g.fillText(`${fmt(u.boxes.length)} packages · ${showWt(u.kg)} ${S.wunit}`, 28, fy + 20);
      footer();
      await emit(1, true); await emit(1); await emit(1);
      await enc.flush(); enc.close();
      muxer.finalize();
      const blob = new Blob([muxer.target.buffer], { type: 'video/mp4' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = `CargoKit-loading-video-${isPal ? 'pallet-P' + r.pb.pallets[S.palSel].n : kn[0].toLowerCase().replace(' ', '-') + '-' + (u.index + 1)}.mp4`;
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    } catch (e) {
      console.error(e); alertBox('Sorry, the video could not be made in this browser.');
    } finally {
      S.detail = prevDetail;
      view3d.videoEnd();
      btn.disabled = false; btn.textContent = old;
      const cu = curU(); if (view3d.cur() !== cu) view3d.build(cu, cu.eq);
      syncStep();
    }
  }
  function alertBox(msg) { const d = document.createElement('div'); d.className = 'lp-card lp-warn'; d.textContent = msg; $('lp-out').prepend(d); setTimeout(() => d.remove(), 5000); }

  // ---------------- init
  window.addEventListener('hashchange', () => { if (/^#(pallets|air|uld)$/.test(location.hash)) location.reload(); });
  const fromLink = decodeHash();
  segs(); renderRows(); renderEqInfo();
  if (fromLink) setTimeout(calc, 50);
})();
