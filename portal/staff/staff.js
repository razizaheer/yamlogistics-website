// Staff page: sign in, then the paper search over every client's papers.
(function () {
  'use strict';
  var $ = function (i) { return document.getElementById(i); }, app = $('app'), nav = $('nav'), out = $('logout'), me = null, tab = '';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function api(path, body) {
    var o = { method: body ? 'POST' : 'GET', credentials: 'same-origin', headers: { 'x-yam-portal': '1' } };
    if (body) { o.headers['content-type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch('/api/staff' + path, o).then(function (r) { return r.json().then(function (j) { j._status = r.status; return j; }); }).catch(function () { return { ok: false, message: 'No internet connection. Please try again.' }; });
  }
  function login(msg, ways) {
    me = null; tab = ''; $('who').textContent = ''; out.hidden = nav.hidden = true;
    var o = ways && ways.owner;
    app.innerHTML = '<div class="card login"><h1>Staff Login</h1>' + (msg ? '<div class="msg err" role="alert">' + esc(msg) + '</div>' : '') +
      '<form id="f">' + (o ? '<p class="lead">Owner sign-in</p><input type="text" name="username" autocomplete="username" value="owner" hidden>' : '<label for="u">Username</label><input id="u" autocomplete="username" autocapitalize="none" required>') +
      '<label for="p">Password</label><input id="p" type="password" autocomplete="current-password" required><div style="margin-top:18px"><button class="btn" id="go">Log In</button></div></form></div>';
    $('f').onsubmit = function (e) {
      e.preventDefault(); $('go').disabled = true; $('go').textContent = 'Checking...';
      api('/login', o ? { owner: true, password: $('p').value } : { username: $('u').value, password: $('p').value }).then(function (r) { if (r.ok) start(r); else login(r.message || 'Could not log in.', ways); });
    };
    $(o ? 'p' : 'u').focus();
  }
  function change(msg) {
    nav.hidden = true; out.hidden = false;
    app.innerHTML = '<div class="card login"><h1>Set Your Password</h1><p class="lead">Please choose a new password before you continue.</p>' + (msg ? '<div class="msg err" role="alert">' + esc(msg) + '</div>' : '') +
      '<form id="f"><label for="c">Current (temporary) password</label><input id="c" type="password" autocomplete="current-password" required><label for="n">New password</label><input id="n" type="password" autocomplete="new-password" minlength="12" required><small class="h">At least 12 characters, with letters and numbers.</small><label for="n2">Repeat new password</label><input id="n2" type="password" autocomplete="new-password" required><div style="margin-top:18px"><button class="btn">Save Password</button></div></form></div>';
    $('f').onsubmit = function (e) { e.preventDefault(); if ($('n').value !== $('n2').value) return change('The two new passwords do not match.'); api('/change-password', { current: $('c').value, next: $('n').value }).then(function (r) { if (r.ok) start(r); else change(r.message || 'Could not change the password.'); }); };
  }
  function start(r) { me = r.user; $('who').textContent = me.name; out.hidden = false; if (me.mustChange) return change(); nav.hidden = false; show(location.hash === '#clients' ? 'clients' : 'shipments'); }
  function ended() { login('Your session has ended. Please log in again.', ways); }
  function show(t) {
    if (t === tab) { if (t === 'shipments' && location.hash) location.hash = ''; return; }
    tab = t; nav.querySelectorAll('button').forEach(function (b) { if (b.dataset.n === t) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    if (t !== 'shipments') { window.onhashchange = null; history.replaceState(null, '', t === 'clients' ? '#clients' : location.pathname); } else if (location.hash === '#clients') history.replaceState(null, '', location.pathname);
    if (t === 'shipments') { app.innerHTML = '<div id="papers"></div>'; return window.YamPapers($('papers'), api, esc, ended, { staff: true, files: '/api/staff/file/' }); }
    if (t === 'purchases' || t === 'audit') { app.innerHTML = '<div class="card">' + (t === 'purchases' ? 'Vendor bills come here: transporters, terminals, airlines and other purchases.' : 'Papers for the tax audit come here, one year in one place.') + ' This screen is being made next.</div>'; return; }
    app.innerHTML = '<h1>See A Client\u2019s Page</h1><p class="lead">Opens the page exactly as that client sees it.</p><div id="cl"><p class="none">Loading...</p></div>';
    api('/clients').then(function (r) {
      if (r._status === 401) return ended(); if (!r.ok) { $('cl').innerHTML = '<div class="msg err">' + esc(r.message) + '</div>'; return; }
      $('cl').innerHTML = r.clients.map(function (c) { return '<div class="doc"><span class="mi">&#127970;</span><span class="sa"><b>' + esc(c.name) + '</b><small>' + c.ships + (c.ships === 1 ? ' shipment' : ' shipments') + '</small></span><span class="da"><button class="btn sm" data-c="' + esc(c.code) + '">Open Their Page</button></span></div>'; }).join('');
      $('cl').onclick = function (e) { var c = e.target.getAttribute('data-c'); if (c) api('/view', { account: c }).then(function (x) { if (x.ok) location.href = '/portal/'; else if (x._status === 401) ended(); }); };
    });
  }
  var ways = null;
  nav.onclick = function (e) { if (e.target.dataset.n) show(e.target.dataset.n); };
  out.onclick = function () { api('/logout', {}).then(function () { history.replaceState(null, '', location.pathname); login('', ways); }); };
  api('/me').then(function (r) { ways = r.ways; if (r.ok) start(r); else login(r._status === 401 ? '' : r.message, ways); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) location.reload(); });
})();
