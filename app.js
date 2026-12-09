(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  // Pelanggan API (akan dikembangkan pada Fasa 1: token, ralat seragam)
  // Content-Type text/plain supaya tiada preflight CORS (Apps Script tiada OPTIONS).
  function api(action, payload, token) {
    if (!API_URL) return Promise.reject(new Error('API_URL belum ditetapkan dalam config.js'));
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 20000);
    return fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: action, token: token || '', payload: payload || {} }),
      signal: ctrl.signal
    }).then(function (r) {
      return r.json();
    }).then(function (j) {
      if (!j.ok) throw new Error((j.error && j.error.message) || 'Ralat pelayan');
      return j.data;
    }).finally(function () { clearTimeout(timer); });
  }

  function show(cls, text) {
    var o = $('out');
    o.className = 'out ' + cls;
    o.textContent = text; // textContent, bukan innerHTML
  }

  function updateNet() { $('net').textContent = navigator.onLine ? 'Online' : 'Offline'; }

  $('ver').textContent = APP_VERSION;
  $('api').textContent = API_URL || '(belum ditetapkan)';
  updateNet();
  window.addEventListener('online', updateNet);
  window.addEventListener('offline', updateNet);

  $('btn').addEventListener('click', function () {
    var btn = $('btn');
    btn.disabled = true;
    btn.textContent = 'Menguji...';
    var t0 = Date.now();
    api('ping').then(function (d) {
      show('ok', 'Berjaya (' + (Date.now() - t0) + ' ms)\nMasa pelayan: ' + d.time + '\nVersi backend: ' + d.version);
    }).catch(function (e) {
      show('err', 'Gagal: ' + (e && e.name === 'AbortError' ? 'tamat masa' : e.message));
    }).finally(function () {
      btn.disabled = false;
      btn.textContent = 'Uji sambungan';
    });
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(function () { /* abaikan */ });
  }
})();
