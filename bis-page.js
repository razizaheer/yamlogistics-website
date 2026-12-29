/* Keeps dated BIS lines true: swaps a status once its printed date has passed, and drops past calendar rows. India time. */
(function () {
  var n = function (s) { return s.slice(6) + s.slice(3, 5) + s.slice(0, 2); };
  var t = new Date(Date.now() + 198e5).toISOString().slice(0, 10).replace(/-/g, '');
  document.querySelectorAll('.bz [data-new]').forEach(function (x) {
    var f = x.dataset.from, a = x.dataset.after;
    if ((f && t >= n(f)) || (a && t > n(a))) { x.textContent = x.dataset.new; x.className = x.className.replace(/\b(from|pause)\b/, 'need'); }
  });
  document.querySelectorAll('.bz [data-until]').forEach(function (x) { if (t > n(x.dataset.until)) x.hidden = true; });
})();
