/* IATA labels & stickers page: search, groups, pick several, download in one go. */
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var tiles = $$('.lt'), secs = $$('.lb-sec'), chips = $$('.lb-chip');
  var fmtSel = $('#lb-fmt'), q = $('#lb-q'), msg = $('#lb-msg'), dp = $('#lb-dp'), clr = $('#lb-clear'), da = $('#lb-da');
  var MM = 72 / 25.4, TRIM = 4 * MM;
  var group = '', busy = false;
  var ALL = { pdf: 'labels/iata-labels-all.pdf', a4: 'labels/iata-labels-a4.pdf', png: 'labels/iata-labels-png.zip', svg: 'labels/iata-labels-svg.zip' };
  var n = tiles.length;
  try { var sv = localStorage.getItem('lbfmt'); if (sv && ALL[sv]) fmtSel.value = sv; } catch (e) {}

  function fmt() { return fmtSel.value; }
  function fileOf(t) { var s = $('.lt-size', t); return s ? s.value : t.getAttribute('data-id'); }
  function url(f, k) { return k === 'png' ? 'labels/png/' + f + '.png' : k === 'svg' ? 'labels/svg/' + f + '.svg' : 'labels/pdf/' + f + '.pdf'; }
  function ext(k) { return k === 'png' ? 'png' : k === 'svg' ? 'svg' : 'pdf'; }

  function refreshLinks() {
    var k = fmt();
    tiles.forEach(function (t) {
      var a = $('.lt-dl', t), f = fileOf(t);
      a.href = url(f, k);
      a.setAttribute('download', f + (k === 'a4' ? '-a4' : '') + '.' + ext(k));
    });
    da.href = ALL[k];
    da.setAttribute('download', ALL[k].split('/').pop());
    da.textContent = '↓ All ' + n + (k === 'png' || k === 'svg' ? ' (ZIP)' : '');
  }

  // ---------- picking ----------
  function picked() { return tiles.filter(function (t) { return t.classList.contains('on'); }); }
  function refreshDock() {
    var p = picked().length;
    if (busy) return;
    msg.innerHTML = p ? '<b>' + p + '</b> picked' : 'Tap labels to pick several';
    dp.hidden = !p; clr.hidden = !p;
    dp.textContent = '↓ Download ' + (p === 1 ? '1 label' : p + ' labels');
  }
  tiles.forEach(function (t) {
    var b = $('.lt-pick', t);
    b.addEventListener('click', function () {
      var on = t.classList.toggle('on');
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      refreshDock();
    });
    var s = $('.lt-size', t);
    if (s) s.addEventListener('change', refreshLinks);
    $('.lt-dl', t).addEventListener('click', function (e) {
      if (fmt() !== 'a4') return;
      e.preventDefault();
      run([t], 'a4');
    });
  });
  clr.addEventListener('click', function () {
    tiles.forEach(function (t) { t.classList.remove('on'); $('.lt-pick', t).setAttribute('aria-pressed', 'false'); });
    refreshDock();
  });
  dp.addEventListener('click', function () { run(picked(), fmt()); });
  fmtSel.addEventListener('change', function () {
    try { localStorage.setItem('lbfmt', fmt()); } catch (e) {}
    refreshLinks();
  });

  // ---------- search and groups ----------
  function norm(s) { return (s || '').toLowerCase().replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim(); }
  function filter() {
    var words = norm(q.value).split(' ').filter(Boolean), any = 0;
    secs.forEach(function (sec) {
      var g = sec.getAttribute('data-g'), vis = 0;
      $$('.lt', sec).forEach(function (t) {
        var s = t.getAttribute('data-s'), s2 = s.replace(/ /g, '');
        var ok = (!group || group === g) && words.every(function (w) { return s.indexOf(w) > -1 || s2.indexOf(w.replace(/ /g, '')) > -1; });
        t.hidden = !ok; if (ok) vis++;
      });
      sec.hidden = !vis; any += vis;
    });
    $('#lb-none').hidden = !!any;
  }
  q.addEventListener('input', filter);
  chips.forEach(function (c) {
    c.addEventListener('click', function () {
      group = c.getAttribute('data-g');
      chips.forEach(function (x) { x.classList.toggle('on', x === c); });
      filter();
      var top = $('#lb-top');
      window.scrollTo({ top: top.getBoundingClientRect().top + window.scrollY - stickTop() + 2, behavior: 'smooth' });
    });
  });
  if (location.hash) {
    var h = location.hash.slice(1), c = chips.filter(function (x) { return x.getAttribute('data-g') === h; })[0];
    if (c) { group = h; chips.forEach(function (x) { x.classList.toggle('on', x === c); }); filter(); }
  }

  // keep the search bar under the site's sticky menu
  function stickTop() { var nav = $('.nav'); return nav && getComputedStyle(nav).position === 'sticky' ? Math.max(0, nav.getBoundingClientRect().bottom) : 0; }
  var raf = 0;
  function placeTop() { raf = 0; var nav = $('.nav'), t = 0; if (nav && getComputedStyle(nav).position === 'sticky') t = Math.max(0, nav.getBoundingClientRect().bottom); $('#lb-top').style.top = t + 'px'; }
  function onScroll() { if (!raf) raf = requestAnimationFrame(placeTop); }
  placeTop(); window.addEventListener('resize', onScroll); window.addEventListener('scroll', onScroll, { passive: true });
  document.body.classList.add('lb-has-dock');

  // ---------- building downloads in the browser ----------
  function load(src, name) {
    if (window[name]) return Promise.resolve(window[name]);
    return new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = src; s.onload = function () { ok(window[name]); }; s.onerror = no;
      document.head.appendChild(s);
    });
  }
  function bytes(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(u); return r.arrayBuffer(); }); }
  function save(blob, name) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
  }
  function setBusy(on, text) {
    busy = on; dp.disabled = on; da.style.pointerEvents = on ? 'none' : '';
    if (on) msg.textContent = text; else refreshDock();
  }
  function run(list, k) {
    if (!list.length || busy) return;
    var files = list.map(fileOf);
    if (files.length === 1 && k !== 'a4') { var a = $('.lt-dl', list[0]); a.click(); return; }
    setBusy(true, 'Preparing ' + files.length + (files.length === 1 ? ' label…' : ' labels…'));
    var job = k === 'pdf' ? mergePdf(files) : k === 'a4' ? sheetA4(files) : zip(files, k);
    job.then(function () { setBusy(false); }).catch(function () {
      setBusy(false); msg.textContent = 'Could not prepare the download. Check your connection and try again.';
    });
  }
  function mergePdf(files) {
    return load('vendor/pdf-lib.min.js', 'PDFLib').then(function (L) {
      return Promise.all(files.map(function (f) { return bytes(url(f, 'pdf')); })).then(function (bufs) {
        return L.PDFDocument.create().then(function (out) {
          var chain = Promise.resolve();
          bufs.forEach(function (b) {
            chain = chain.then(function () { return L.PDFDocument.load(b); })
              .then(function (src) { return out.copyPages(src, [0]); })
              .then(function (pp) { out.addPage(pp[0]); });
          });
          return chain.then(function () { out.setTitle('IATA labels'); out.setCreator('cargokit.ai'); out.setProducer('cargokit.ai'); return out.save(); });
        });
      });
    }).then(function (b) { save(new Blob([b], { type: 'application/pdf' }), 'iata-labels-' + files.length + '.pdf'); });
  }
  function sheetA4(files) {
    return load('vendor/pdf-lib.min.js', 'PDFLib').then(function (L) {
      return Promise.all(files.map(function (f) { return bytes(url(f, 'pdf')); })).then(function (bufs) {
        return L.PDFDocument.create().then(function (out) {
          var W = 595.28, H = 841.89, edge = 4.5 * MM, gap = 1 * MM, x = 0, y = 0, rowh = 0, page = null;
          var chain = Promise.resolve();
          bufs.forEach(function (b) {
            chain = chain.then(function () { return L.PDFDocument.load(b); }).then(function (src) {
              var p = src.getPage(0), sz = p.getSize(), w = sz.width - 2 * TRIM, h = sz.height - 2 * TRIM;
              return out.embedPage(p, { left: TRIM, bottom: TRIM, right: sz.width - TRIM, top: sz.height - TRIM }).then(function (e) {
                if (!page || x + w > W - edge + 0.1) { x = edge; y += rowh + (rowh ? gap : 0); rowh = 0; }
                if (!page || y + h > H - edge + 0.1) { page = out.addPage([W, H]); x = edge; y = edge; rowh = 0; }
                page.drawPage(e, { x: x, y: H - y - h, width: w, height: h });
                x += w + gap; rowh = Math.max(rowh, h);
              });
            });
          });
          return chain.then(function () { out.setTitle('IATA labels on A4'); return out.save(); });
        });
      });
    }).then(function (b) { save(new Blob([b], { type: 'application/pdf' }), files.length === 1 ? files[0] + '-a4.pdf' : 'iata-labels-a4-' + files.length + '.pdf'); });
  }
  function zip(files, k) {
    return load('vendor/jszip.min.js', 'JSZip').then(function (Z) {
      var z = new Z();
      return Promise.all(files.map(function (f) { return bytes(url(f, k)).then(function (b) { z.file(f + '.' + k, b); }); }))
        .then(function () { return z.generateAsync({ type: 'blob' }); });
    }).then(function (b) { save(b, 'iata-labels-' + k + '-' + files.length + '.zip'); });
  }

  refreshLinks(); refreshDock();
})();
