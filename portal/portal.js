(function () {
  'use strict';
  var app = document.getElementById('app'), who = document.getElementById('who'), out = document.getElementById('logout');
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function api(path, body) {
    var o = { method: body ? 'POST' : 'GET', credentials: 'same-origin', headers: { 'x-yam-portal': '1' } };
    if (body) { o.headers['content-type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch('/api/portal' + path, o).then(function (r) { return r.json().then(function (j) { j._status = r.status; return j; }); }).catch(function () { return { ok: false, message: 'No internet connection. Please try again.' }; });
  }
  function login(msg) {
    who.textContent = ''; out.hidden = true;
    app.innerHTML = '<div class="card login"><h1>Client Login</h1><p class="lead">Use the username and password given to you by YAM Logistics.</p>' + (msg ? '<div class="msg err">' + esc(msg) + '</div>' : '') +
      '<form id="f"><label for="u">Username</label><input id="u" autocomplete="username" autocapitalize="none" required><label for="p">Password</label><input id="p" type="password" autocomplete="current-password" required><div style="margin-top:18px"><button class="btn" id="go">Log In</button></div></form>' +
      '<p><small class="h">Forgot your password or need access? Write to <a href="mailto:queries@yamlogistics.com">queries@yamlogistics.com</a> or call +91 11 4160 3301.</small></p></div>';
    document.getElementById('f').onsubmit = function (e) {
      e.preventDefault(); var b = document.getElementById('go'); b.disabled = true; b.textContent = 'Checking...';
      api('/login', { username: document.getElementById('u').value, password: document.getElementById('p').value }).then(function (r) {
        if (r.ok) route(r.client); else login(r.message || 'Could not log in.');
      });
    };
  }
  function change(c, msg) {
    who.textContent = c.name; out.hidden = false;
    app.innerHTML = '<div class="card login"><h1>Set Your Password</h1><p class="lead">For your security, please choose a new password before you continue.</p>' + (msg ? '<div class="msg err">' + esc(msg) + '</div>' : '') +
      '<form id="f"><label for="c">Current (temporary) password</label><input id="c" type="password" autocomplete="current-password" required><label for="n">New password</label><input id="n" type="password" autocomplete="new-password" minlength="10" required><small class="h">At least 10 characters, with letters and numbers.</small><label for="n2">Repeat new password</label><input id="n2" type="password" autocomplete="new-password" required><div style="margin-top:18px"><button class="btn" id="go">Save Password</button></div></form></div>';
    document.getElementById('f').onsubmit = function (e) {
      e.preventDefault(); var n = document.getElementById('n').value;
      if (n !== document.getElementById('n2').value) return change(c, 'The two new passwords do not match.');
      api('/change-password', { current: document.getElementById('c').value, next: n }).then(function (r) { if (r.ok) { c.mustChange = false; route(c); } else change(c, r.message || 'Could not change the password.'); });
    };
  }
  function pill(c) {
    var m = { not_started: ['Not Started', ''], in_progress: ['In Progress', 'warn'], submitted: ['Submitted', 'ok'], approved: ['Approved', 'ok'], needs_changes: ['Changes Needed', 'warn'] }[c.kycStatus] || ['Not Started', ''];
    return '<span class="pill ' + m[1] + '">' + m[0] + '</span>';
  }
  function dash(c) {
    who.textContent = c.name; out.hidden = false;
    var done = c.kycStatus === 'submitted' || c.kycStatus === 'approved';
    app.innerHTML = '<h1>Welcome, ' + esc(c.name) + '</h1><p class="lead">Your YAM Logistics client portal. Everything for your account, in one place.</p><div class="tiles">' +
      '<a class="tile" href="/portal/kyc/"><div class="ic">&#128221;</div><h3>KYC &amp; Onboarding</h3><p>' + (done ? 'Your KYC was submitted' + (c.kycRef ? ' (ref ' + esc(c.kycRef) + ')' : '') + '. You can open the form again to review or update.' : 'Fill in your company details, upload documents and print the signed KYC pack for us.') + '</p>' + pill(c) + '</a>' +
      '<div class="tile off"><div class="ic">&#128674;</div><h3>Shipments &amp; Tracking</h3><p>Your jobs, containers and clearance status, live.</p><span class="pill">Coming Soon</span></div>' +
      '<div class="tile off"><div class="ic">&#128193;</div><h3>Documents</h3><p>Bills of entry, invoices and shipping documents for download.</p><span class="pill">Coming Soon</span></div>' +
      '<a class="tile" href="#" id="pw"><div class="ic">&#128273;</div><h3>Account</h3><p>Signed in as <b>' + esc(c.username) + '</b>. Change your password.</p><span class="pill">Change Password</span></a></div>' +
      '<p style="margin-top:30px"><small class="h">Need help? <a href="mailto:queries@yamlogistics.com">queries@yamlogistics.com</a> &middot; +91 11 4160 3301</small></p>';
    document.getElementById('pw').onclick = function (e) { e.preventDefault(); change(c); };
  }
  function route(c) { if (c.mustChange) change(c); else { var n = new URLSearchParams(location.search).get('next'); if (n === 'kyc') { location.replace('/portal/kyc/'); return; } dash(c); } }
  out.onclick = function () { api('/logout', {}).then(function () { history.replaceState(null, '', '/portal/'); login(); }); };
  api('/me').then(function (r) { if (r.ok) route(r.client); else if (r._status === 503) { login(); app.insertAdjacentHTML('afterbegin', '<div class="msg info">' + esc(r.message) + '</div>'); } else login(); });
})();
