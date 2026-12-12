(function () {
  'use strict';

  /* ================= Utiliti DOM (tiada innerHTML untuk data) ================= */
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    });
    (kids || []).forEach(function (c) {
      if (c == null || c === false) return;
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return el;
  }

  var ICONS = {
    dashboard: 'M3 3h7v7H3z M14 3h7v7h-7z M14 14h7v7h-7z M3 14h7v7H3z',
    attendance: 'M9 11l3 3L22 4 M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
    history: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M12 6v6l4 2',
    sync: 'M23 4v6h-6 M1 20v-6h6 M3.5 9a9 9 0 0 1 14.9-3.4L23 10 M1 14l4.6 4.4A9 9 0 0 0 20.5 15',
    more: 'M5 12h.01 M12 12h.01 M19 12h.01',
    classes: 'M3 21h18 M5 21V7l7-4 7 4v14 M9 21v-6h6v6',
    pupils: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M23 21v-2a4 4 0 0 0-3-3.9 M16 3.1a4 4 0 0 1 0 7.8',
    key: 'M21 2l-2 2 M11.4 11.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8z M15.5 7.5l3 3L22 7l-3-3',
    calendar: 'M3 4h18v18H3z M16 2v4 M8 2v4 M3 10h18',
    log: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8',
    lock: 'M5 11h14v10H5z M8 11V7a4 4 0 0 1 8 0v4',
    logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4 M16 17l5-5-5-5 M21 12H9'
  };
  function icon(name) {
    var ns = 'http://www.w3.org/2000/svg';
    var s = document.createElementNS(ns, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('fill', 'none');
    s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '2');
    s.setAttribute('stroke-linecap', 'round');
    s.setAttribute('stroke-linejoin', 'round');
    s.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS(ns, 'path');
    p.setAttribute('d', ICONS[name] || '');
    s.appendChild(p);
    return s;
  }

  function toast(text, isErr) {
    var box = document.getElementById('toasts');
    if (!box) { box = h('div', { id: 'toasts', 'aria-live': 'polite' }); document.body.appendChild(box); }
    var t = h('div', { class: 'toast' + (isErr ? ' err' : ''), text: text });
    box.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 4000);
  }

  /* ================= Storan sesi ================= */
  var K_SESS = 'skbs_session', K_GURU = 'skbs_guru_list', K_TAB = 'skbs_login_tab';
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* abaikan */ } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* abaikan */ } }

  var session = null; // { token, exp, user:{uid,role,nama,must_change} }
  var flash = null;   // mesej sekali papar pada skrin login

  function loadSession() {
    var raw = lsGet(K_SESS);
    session = null;
    if (!raw) return;
    try {
      var s = JSON.parse(raw);
      if (s && s.token && s.user && s.exp * 1000 > Date.now()) session = s;
      else lsDel(K_SESS);
    } catch (e) { lsDel(K_SESS); }
  }
  function saveSession(data) {
    session = { token: data.token, exp: data.exp, user: data.user };
    lsSet(K_SESS, JSON.stringify(session));
    setTimeout(function () { window.dispatchEvent(new Event('skbs:login')); }, 0);
  }
  function clearSession(message) {
    session = null;
    lsDel(K_SESS);
    // cache senarai guru dikekalkan untuk skrin login
    flash = message || null;
  }

  /* ================= Pelanggan API ================= */
  // text/plain supaya tiada preflight CORS (Apps Script tiada OPTIONS).
  function api(action, payload, opts) {
    opts = opts || {};
    if (!API_URL) return Promise.reject(apiError('API_URL belum ditetapkan dalam config.js', 0));
    var token = opts.noAuth ? '' : (session ? session.token : '');
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, opts.timeout || 20000);
    return fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: action, token: token, payload: payload || {} }),
      signal: ctrl.signal
    }).then(function (r) { return r.json(); }, function (e) {
      throw apiError(e && e.name === 'AbortError' ? 'Sambungan tamat masa. Cuba lagi.' : 'Tiada sambungan ke pelayan.', 0, 'NETWORK');
    }).then(function (j) {
      if (!j || !j.ok) {
        var er = (j && j.error) || {};
        throw apiError(er.message || 'Ralat pelayan', er.code || 500, er.reason);
      }
      return j.data;
    }).then(function (d) { clearTimeout(timer); return d; }, function (e) {
      clearTimeout(timer);
      // Sesi tamat/tidak sah: kembali ke login (bukan untuk login itu sendiri)
      if (!opts.noAuth && e.code === 401) {
        clearSession(e.message || 'Sesi tamat. Sila log masuk semula.');
        go('/login');
      } else if (!opts.noAuth && e.reason === 'MUST_CHANGE' && session) {
        session.user.must_change = true;
        lsSet(K_SESS, JSON.stringify(session));
        go('/password');
      }
      throw e;
    });
  }
  function apiError(message, code, reason) {
    var e = new Error(message);
    e.code = code; e.reason = reason || '';
    return e;
  }

  /* ================= Penghala ================= */
  var ADMIN = ['Admin'], BOTH = ['Admin', 'Guru'];
  // Skrin yang belum dibina dipaparkan sebagai penanda fasa (IPD seksyen 4).
  var ROUTES = {
    '/login': { pub: true, render: renderLogin },
    '/password': { roles: ADMIN, render: renderPassword, label: 'Tukar Kata Laluan', icon: 'lock', more: true },
    '/dashboard': { roles: BOTH, render: renderDashboard, label: 'Dashboard', icon: 'dashboard', bottom: true },
    '/kelas': { roles: BOTH, label: 'Ambil Kehadiran', icon: 'attendance', bottom: true, fasa: 3 },
    '/borang': { roles: BOTH, label: 'Borang Kehadiran', parent: '/kelas', fasa: 3 },
    '/ringkasan': { roles: BOTH, label: 'Ringkasan Kehadiran', parent: '/kelas', fasa: 3 },
    '/sejarah': { roles: BOTH, label: 'Sejarah', icon: 'history', bottom: true, fasa: 3 },
    '/sync': { roles: BOTH, label: 'Status Sync', icon: 'sync', more: true },
    '/urus-kelas': { roles: ADMIN, label: 'Kelas', icon: 'classes', more: true, fasa: 2 },
    '/murid': { roles: ADMIN, label: 'Murid & Import', icon: 'pupils', more: true, fasa: 2 },
    '/akses': { roles: ADMIN, label: 'Admin, Guru & Kod Akses', icon: 'key', more: true, fasa: 2 },
    '/tetapan': { roles: ADMIN, label: 'Tetapan & Hari Cuti', icon: 'calendar', more: true, fasa: 2 },
    '/log': { roles: ADMIN, label: 'Log Aktiviti', icon: 'log', more: true, fasa: 2 },
    '/lagi': { roles: BOTH, render: renderMore, label: 'Lagi', icon: 'more', bottom: true }
  };
  var NAV_ORDER = ['/dashboard', '/kelas', '/sejarah', '/sync', '/urus-kelas', '/murid', '/akses', '/tetapan', '/log', '/password'];

  function go(path) {
    var target = '#' + path;
    if (location.hash === target) render(); else location.hash = target;
  }
  function currentPath() {
    var p = (location.hash || '').replace(/^#/, '').split('?')[0] || '/dashboard';
    return ROUTES[p] ? p : '/dashboard';
  }
  function query() {
    var q = {}, s = (location.hash || '').split('?')[1] || '';
    s.split('&').forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf('=');
      var k = decodeURIComponent(i < 0 ? kv : kv.slice(0, i));
      q[k] = i < 0 ? '' : decodeURIComponent(kv.slice(i + 1));
    });
    return q;
  }
  function allowed(route) { return !route.roles || (session && route.roles.indexOf(session.user.role) >= 0); }

  var root;
  function render() {
    root = root || document.getElementById('app');
    loadSession();
    var path = currentPath();
    var route = ROUTES[path];
    // Pengawal
    if (!session) {
      if (!route.pub) return go('/login');
    } else {
      if (route.pub) return go(session.user.must_change ? '/password' : '/dashboard');
      if (session.user.role === 'Admin' && session.user.must_change && path !== '/password') return go('/password');
    }
    root.textContent = '';
    if (route.pub) { root.appendChild(route.render()); return; }
    var page;
    if (!allowed(route)) page = renderForbidden();
    else if (route.render) page = route.render();
    else page = renderPlaceholder(route);
    root.appendChild(shell(ROUTES[path].parent || path, page));
    window.dispatchEvent(new Event('skbs:shell'));
    window.scrollTo(0, 0);
  }

  /* ================= Rangka ================= */
  function shell(path, page) {
    var u = session.user;
    var must = u.role === 'Admin' && u.must_change;
    var net = h('span', { class: 'badge ' + (navigator.onLine ? 'online' : 'offline'), id: 'netbadge', text: navigator.onLine ? 'Online' : 'Offline' });
    var bar = h('header', { class: 'appbar' }, [
      h('img', { class: 'logo', src: 'icons/icon-192.png', alt: '' }),
      h('div', { class: 'title', text: 'Kehadiran Murid SK Batu Sembilan' }),
      net,
      h('a', { class: 'badge syncbadge hidden', id: 'syncbadge', href: '#/sync' }),
      h('div', { class: 'who' }, [h('b', { text: u.nama }), h('span', { text: u.role === 'Admin' ? 'Admin' : 'Guru' })]),
      h('button', { class: 'iconbtn', 'aria-label': 'Log keluar', title: 'Log keluar', onclick: logout }, [icon('logout')])
    ]);
    var banner = h('div', { class: 'offline-banner' + (navigator.onLine ? ' hidden' : ''), id: 'offbanner', role: 'status',
      text: 'Anda offline. Kehadiran akan dihantar bila online.' });
    var main = h('main', { class: 'main' }, [page]);
    var body = h('div', { class: 'body' }, must ? [main] : [sideNav(path), main]);
    var kids = [bar, banner, body];
    if (!must) kids.push(bottomNav(path));
    return h('div', { class: 'shell' }, kids);
  }

  function navLink(p, active, withSep) {
    var r = ROUTES[p];
    return h('a', { class: 'navitem' + (active ? ' active' : ''), href: '#' + p, 'aria-current': active ? 'page' : null }, [icon(r.icon), h('span', { text: r.label })]);
  }
  function sideNav(path) {
    var items = [];
    NAV_ORDER.forEach(function (p) {
      var r = ROUTES[p];
      if (!allowed(r)) return;
      if (p === '/urus-kelas') items.push(h('div', { class: 'sep' }));
      items.push(navLink(p, path === p));
    });
    return h('nav', { class: 'sidenav', 'aria-label': 'Menu utama' }, items);
  }
  function bottomNav(path) {
    var items = ['/dashboard', '/kelas', '/sejarah', '/lagi'].map(function (p) {
      var active = path === p || (p === '/lagi' && ROUTES[path] && ROUTES[path].more);
      return navLink(p, active);
    });
    return h('nav', { class: 'bottomnav', 'aria-label': 'Menu utama' }, items);
  }

  // Baris gilir kekal dalam peranti selepas log keluar; ingatkan pengguna jika ada yang belum dihantar.
  function logout() {
    function keluar() { clearSession(); go('/login'); }
    var d = window.SKBS.data;
    if (!d) return keluar();
    d.queueAll().then(function (items) {
      var n = items.filter(function (i) { return i.status !== 'Dihantar' && i.uid === session.user.uid; }).length;
      if (!n) return keluar();
      confirmDialog(n + ' hantaran belum sampai ke pelayan. Ia kekal dalam peranti ini dan hanya dihantar bila anda log masuk semula. Log keluar?', { confirmText: 'Log keluar' })
        .then(function (yes) { if (yes) keluar(); });
    }, keluar);
  }

  window.addEventListener('hashchange', render);
  function netChange() {
    var b = document.getElementById('netbadge'), o = document.getElementById('offbanner');
    if (b) { b.textContent = navigator.onLine ? 'Online' : 'Offline'; b.className = 'badge ' + (navigator.onLine ? 'online' : 'offline'); }
    if (o) o.classList.toggle('hidden', navigator.onLine);
  }
  window.addEventListener('online', netChange);
  window.addEventListener('offline', netChange);
  // Semak tamat sesi setiap minit (di sisi klien sahaja; pelayan yang menentukan).
  setInterval(function () {
    if (session && session.exp * 1000 <= Date.now()) { clearSession('Sesi tamat. Sila log masuk semula.'); go('/login'); }
  }, 60000);

  /* ================= S-01 Login ================= */
  function passwordField(id, label, autocomplete) {
    var input = h('input', { class: 'input', id: id, type: 'password', autocomplete: autocomplete, required: true, maxlength: '200' });
    var tog = h('button', { type: 'button', class: 'toggle', 'aria-label': 'Tunjuk atau sembunyi', text: 'Tunjuk',
      onclick: function () {
        var show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        tog.textContent = show ? 'Sembunyi' : 'Tunjuk';
      } });
    return h('div', { class: 'field' }, [h('label', { for: id, text: label }), h('div', { class: 'pwrow' }, [input, tog])]);
  }

  function renderLogin() {
    var tab = lsGet(K_TAB) === 'admin' ? 'admin' : 'guru';
    var wrap = h('div', { class: 'login-wrap' });
    var panel = h('div', { class: 'login' });
    wrap.appendChild(panel);

    var errBox = h('div', { class: 'alert err hidden', role: 'alert' });
    function showErr(t) { errBox.textContent = t; errBox.classList.remove('hidden'); }
    function clearErr() { errBox.classList.add('hidden'); }

    var tGuru = h('button', { class: 'tab', role: 'tab', type: 'button', text: 'Guru', onclick: function () { pick('guru'); } });
    var tAdmin = h('button', { class: 'tab', role: 'tab', type: 'button', text: 'Admin', onclick: function () { pick('admin'); } });
    var formBox = h('div');

    function pick(t) {
      tab = t; lsSet(K_TAB, t); clearErr();
      tGuru.setAttribute('aria-selected', t === 'guru'); tAdmin.setAttribute('aria-selected', t === 'admin');
      formBox.textContent = '';
      formBox.appendChild(t === 'guru' ? guruForm() : adminForm());
    }

    function submitBtn(text) { return h('button', { class: 'btn', type: 'submit', text: text }); }
    function busy(btn, on, text) { btn.disabled = on; btn.textContent = on ? 'Memasuk...' : text; }

    function guruForm() {
      var sel = h('select', { class: 'input', id: 'guru', required: true });
      var hint = h('div', { class: 'small muted' });
      function fill(list) {
        sel.textContent = '';
        sel.appendChild(h('option', { value: '', text: list.length ? '-- Pilih nama --' : '(senarai kosong)' }));
        list.forEach(function (g) { sel.appendChild(h('option', { value: g.guru_id, text: g.nama })); });
      }
      var cached = [];
      try { cached = JSON.parse(lsGet(K_GURU) || '[]'); } catch (e) { cached = []; }
      fill(cached);
      if (!cached.length) hint.textContent = 'Memuatkan senarai guru...';
      api('listGuruLogin', {}, { noAuth: true }).then(function (list) {
        lsSet(K_GURU, JSON.stringify(list));
        var keep = sel.value;
        fill(list);
        if (keep) sel.value = keep;
        hint.textContent = list.length ? '' : 'Tiada guru dalam senarai. Minta admin tambah nama anda.';
      }).catch(function () {
        hint.textContent = cached.length ? 'Tiada sambungan. Menggunakan senarai tersimpan.' : 'Tidak dapat memuatkan senarai guru. Semak sambungan internet.';
      });
      var btn = submitBtn('Masuk');
      var form = h('form', { novalidate: true }, [
        h('div', { class: 'field' }, [h('label', { for: 'guru', text: 'Nama guru' }), sel, hint]),
        passwordField('kod', 'Kod akses sekolah', 'off'),
        btn
      ]);
      form.addEventListener('submit', function (ev) {
        ev.preventDefault(); clearErr();
        var kod = form.querySelector('#kod').value;
        if (!sel.value) return showErr('Sila pilih nama anda.');
        if (!kod) return showErr('Sila masukkan kod akses.');
        busy(btn, true);
        api('loginGuru', { guru_id: sel.value, kod: kod }, { noAuth: true }).then(function (d) {
          saveSession(d); go('/dashboard');
        }).catch(function (e) { showErr(e.message); busy(btn, false, 'Masuk'); });
      });
      return form;
    }

    function adminForm() {
      var user = h('input', { class: 'input', id: 'user', type: 'text', autocomplete: 'username', autocapitalize: 'none', required: true, maxlength: '60' });
      var btn = submitBtn('Masuk');
      var form = h('form', { novalidate: true }, [
        h('div', { class: 'field' }, [h('label', { for: 'user', text: 'Nama pengguna' }), user]),
        passwordField('pass', 'Kata laluan', 'current-password'),
        btn
      ]);
      form.addEventListener('submit', function (ev) {
        ev.preventDefault(); clearErr();
        var pw = form.querySelector('#pass').value;
        if (!user.value.trim() || !pw) return showErr('Sila isi nama pengguna dan kata laluan.');
        busy(btn, true);
        api('loginAdmin', { username: user.value, password: pw }, { noAuth: true }).then(function (d) {
          saveSession(d); go(d.user.must_change ? '/password' : '/dashboard');
        }).catch(function (e) { showErr(e.message); busy(btn, false, 'Masuk'); });
      });
      return form;
    }

    panel.appendChild(h('div', { class: 'brand' }, [
      h('img', { src: 'icons/icon-192.png', alt: 'Lencana SK Batu Sembilan' }),
      h('h1', { text: 'Sistem Kehadiran Murid' }),
      h('div', { class: 'muted', text: 'SK Batu Sembilan' })
    ]));
    var card = h('div', { class: 'card' });
    if (flash) { card.appendChild(h('div', { class: 'alert warn', role: 'alert', text: flash })); flash = null; }
    card.appendChild(h('div', { class: 'tabs', role: 'tablist' }, [tGuru, tAdmin]));
    card.appendChild(errBox);
    card.appendChild(formBox);
    panel.appendChild(card);
    panel.appendChild(h('div', { class: 'small muted', style: 'text-align:center', text: 'Versi ' + APP_VERSION }));
    pick(tab);
    return wrap;
  }

  /* ================= S-02 Tukar Kata Laluan ================= */
  function renderPassword() {
    var must = session.user.must_change;
    var errBox = h('div', { class: 'alert err hidden', role: 'alert' });
    function showErr(t) { errBox.textContent = t; errBox.classList.remove('hidden'); }
    var btn = h('button', { class: 'btn', type: 'submit', text: 'Simpan kata laluan' });
    var form = h('form', { novalidate: true }, [
      passwordField('lama', 'Kata laluan semasa', 'current-password'),
      passwordField('baharu', 'Kata laluan baharu (minimum 8 aksara)', 'new-password'),
      passwordField('sah', 'Sahkan kata laluan baharu', 'new-password'),
      btn
    ]);
    form.addEventListener('submit', function (ev) {
      ev.preventDefault(); errBox.classList.add('hidden');
      var lama = form.querySelector('#lama').value, baharu = form.querySelector('#baharu').value, sah = form.querySelector('#sah').value;
      if (baharu.length < 8) return showErr('Kata laluan baharu mesti sekurang-kurangnya 8 aksara.');
      if (baharu !== sah) return showErr('Pengesahan kata laluan tidak sepadan.');
      if (baharu === lama) return showErr('Kata laluan baharu mesti berbeza daripada yang lama.');
      btn.disabled = true; btn.textContent = 'Menyimpan...';
      api('changePassword', { lama: lama, baharu: baharu }).then(function (d) {
        saveSession(d);
        toast('Kata laluan ditukar.');
        go('/dashboard');
      }).catch(function (e) { showErr(e.message); btn.disabled = false; btn.textContent = 'Simpan kata laluan'; });
    });
    return h('div', { class: 'page narrow' }, [
      h('h1', { text: 'Tukar Kata Laluan' }),
      must ? h('div', { class: 'alert info', text: 'Ini log masuk pertama anda. Sila tukar kata laluan sementara sebelum meneruskan.' }) : null,
      h('div', { class: 'card' }, [errBox, form])
    ]);
  }

  /* ================= S-03 Dashboard (rangka; sebenar pada Fasa 4) ================= */
  function renderDashboard() {
    var u = session.user;
    var out = h('div', { class: 'out hidden', role: 'status', 'aria-live': 'polite' });
    var btn = h('button', { class: 'btn secondary', type: 'button', text: 'Uji sambungan', onclick: function () {
      btn.disabled = true; btn.textContent = 'Menguji...';
      var t0 = Date.now();
      api('me').then(function (d) {
        out.className = 'out ok';
        out.textContent = 'Sesi sah (' + (Date.now() - t0) + ' ms)\nNama: ' + d.nama + '\nRole: ' + d.role + '\nSekolah: ' + d.nama_sekolah + ' (' + d.tahun_akademik + ')';
      }).catch(function (e) { out.className = 'out err'; out.textContent = 'Gagal: ' + e.message; })
        .then(function () { btn.disabled = false; btn.textContent = 'Uji sambungan'; });
    } });
    return h('div', { class: 'page' }, [
      h('h1', { text: 'Dashboard' }),
      h('div', { class: 'card' }, [
        h('h2', { text: 'Selamat datang, ' + u.nama }),
        h('p', { class: 'muted', text: 'Anda log masuk sebagai ' + (u.role === 'Admin' ? 'Admin' : 'Guru') + '. Sesi tamat pada ' + new Date(session.exp * 1000).toLocaleTimeString('ms-MY', { hour: '2-digit', minute: '2-digit' }) + '.' }),
        h('p', { class: 'muted small', text: 'Jumlah hadir/tidak hadir seluruh sekolah akan dipaparkan di sini pada Fasa 4.' })
      ]),
      h('div', { class: 'card' }, [
        h('h3', { text: 'Diagnostik' }),
        h('dl', { class: 'info' }, [
          h('dt', { text: 'Versi app' }), h('dd', { text: APP_VERSION }),
          h('dt', { text: 'Rangkaian' }), h('dd', { text: navigator.onLine ? 'Online' : 'Offline' })
        ]),
        btn, out
      ])
    ]);
  }

  /* ================= Lagi, Placeholder, Tiada kebenaran ================= */
  function renderMore() {
    var items = NAV_ORDER.filter(function (p) { return ROUTES[p].more && allowed(ROUTES[p]); }).map(function (p) {
      return h('li', {}, [h('a', { href: '#' + p }, [icon(ROUTES[p].icon), h('span', { text: ROUTES[p].label })])]);
    });
    items.push(h('li', {}, [h('button', { type: 'button', onclick: logout }, [icon('logout'), h('span', { text: 'Log keluar' })])]));
    return h('div', { class: 'page narrow' }, [
      h('h1', { text: 'Lagi' }),
      h('div', { class: 'card', style: 'padding:0;overflow:hidden' }, [h('ul', { class: 'menulist' }, items)])
    ]);
  }

  function renderPlaceholder(route) {
    return h('div', { class: 'page' }, [
      h('h1', { text: route.label }),
      h('div', { class: 'card' }, [
        h('p', { text: 'Skrin ini belum dibina.' }),
        h('p', { class: 'muted', text: 'Dijadualkan pada Fasa ' + route.fasa + '.' })
      ])
    ]);
  }

  function renderForbidden() {
    return h('div', { class: 'page narrow' }, [
      h('h1', { text: 'Tiada kebenaran' }),
      h('div', { class: 'alert err', text: 'Anda tidak dibenarkan melihat halaman ini.' }),
      h('a', { class: 'btn auto', href: '#/dashboard', style: 'display:inline-flex;align-items:center;text-decoration:none', text: 'Ke Dashboard' })
    ]);
  }

  /* ================= Komponen kongsi (dipakai skrin admin) ================= */
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src; s.onload = resolve;
      s.onerror = function () { reject(new Error('Gagal memuatkan ' + src + '. Semak sambungan internet.')); };
      document.head.appendChild(s);
    });
  }

  // Modal: body ialah node. buttons: [{text, kind:'primary'|'secondary'|'danger', onclick(close, btn)}]
  function modal(opts) {
    var prev = document.activeElement;
    var overlay = h('div', { class: 'modal-overlay' });
    function close() {
      document.removeEventListener('keydown', onKey);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      if (prev && prev.focus) { try { prev.focus(); } catch (e) { /* abaikan */ } }
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    var btns = (opts.buttons || []).map(function (b) {
      var el = h('button', { type: 'button', class: 'btn auto ' + (b.kind === 'danger' ? 'danger' : b.kind === 'secondary' ? 'secondary' : ''), text: b.text });
      el.addEventListener('click', function () { b.onclick(close, el); });
      return el;
    });
    var box = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.title }, [
      h('h2', { text: opts.title }),
      h('div', { class: 'modal-body' }, [opts.body]),
      h('div', { class: 'modal-actions' }, btns)
    ]);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    document.addEventListener('keydown', onKey);
    var first = box.querySelector('input,select,textarea') || box.querySelector('button');
    if (first) first.focus();
    return { close: close, box: box };
  }

  function confirmDialog(message, opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      modal({
        title: opts.title || 'Pengesahan',
        body: h('p', { text: message }),
        buttons: [
          { text: 'Batal', kind: 'secondary', onclick: function (close) { close(); resolve(false); } },
          { text: opts.confirmText || 'Sahkan', kind: opts.danger ? 'danger' : 'primary', onclick: function (close) { close(); resolve(true); } }
        ]
      });
    });
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { toast('Disalin.'); }, function () { toast('Tidak dapat menyalin. Salin secara manual.', true); });
    }
    toast('Tidak dapat menyalin. Salin secara manual.', true);
    return Promise.resolve();
  }

  // Papar nilai rahsia sekali sahaja (kata laluan sementara / kod akses).
  function showSecret(title, items, note) {
    var body = h('div', {}, [
      h('div', { class: 'alert warn', text: note || 'Catat sekarang. Nilai ini tidak akan dipaparkan lagi.' })
    ].concat(items.map(function (it) {
      return h('div', { class: 'secret' }, [
        h('div', { class: 'small muted', text: it.label }),
        h('div', { class: 'secret-row' }, [
          h('code', { text: it.value }),
          h('button', { type: 'button', class: 'btn secondary auto', text: 'Salin', onclick: function () { copyText(it.value); } })
        ])
      ]);
    })));
    return modal({ title: title, body: body, buttons: [{ text: 'Selesai', onclick: function (close) { close(); } }] });
  }

  function field(label, input, hint) {
    var id = input.id || ('f' + Math.random().toString(36).slice(2, 8));
    input.id = id;
    return h('div', { class: 'field' }, [h('label', { for: id, text: label }), input, hint ? h('div', { class: 'small muted', text: hint }) : null]);
  }
  function selectEl(options, value, attrs) {
    var s = h('select', Object.assign({ class: 'input' }, attrs || {}), options.map(function (o) {
      return h('option', { value: o.value, text: o.label });
    }));
    if (value !== undefined && value !== null) s.value = String(value);
    return s;
  }
  function statusBadge(s) {
    var cls = s === 'Aktif' ? 'ok' : (s === 'Tidak aktif' || s === 'Arkib') ? 'off' : 'warn';
    return h('span', { class: 'badge ' + cls, text: s });
  }

  // Jadual (bertukar menjadi kad di telefon melalui CSS). cols: [{label, key | render(row)}]
  function table(cols, rows, emptyText) {
    if (!rows.length) return h('p', { class: 'muted', text: emptyText || 'Tiada data.' });
    var thead = h('thead', {}, [h('tr', {}, cols.map(function (c) { return h('th', { text: c.label }); }))]);
    var tbody = h('tbody', {}, rows.map(function (r) {
      return h('tr', {}, cols.map(function (c) {
        var v = c.render ? c.render(r) : r[c.key];
        return h('td', { 'data-label': c.label }, [v == null ? '' : (typeof v === 'object' ? v : String(v))]);
      }));
    }));
    return h('div', { class: 'tablewrap' }, [h('table', { class: 'dt' }, [thead, tbody])]);
  }

  function pager(state, onPage) {
    var pages = Math.max(1, Math.ceil(state.total / state.limit));
    return h('div', { class: 'pager' }, [
      h('button', { type: 'button', class: 'btn secondary auto', text: 'Sebelum', disabled: state.page <= 1, onclick: function () { onPage(state.page - 1); } }),
      h('span', { class: 'small muted', text: 'Halaman ' + state.page + ' / ' + pages + ' (' + state.total + ' rekod)' }),
      h('button', { type: 'button', class: 'btn secondary auto', text: 'Seterusnya', disabled: state.page >= pages, onclick: function () { onPage(state.page + 1); } })
    ]);
  }

  // Jalankan tindakan async pada butang: lumpuhkan + teks sibuk, toast ralat.
  function withBusy(btn, busyText, fn) {
    var orig = btn.textContent;
    btn.disabled = true; btn.textContent = busyText;
    return Promise.resolve().then(fn).catch(function (e) {
      toast(e && e.message ? e.message : 'Ralat', true);
    }).then(function (v) { btn.disabled = false; btn.textContent = orig; return v; });
  }

  function fmtDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return iso || '';
    var days = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return days[d.getUTCDay()] + ', ' + m[3] + '/' + m[2] + '/' + m[1];
  }

  /* ================= Eksport & mula ================= */
  window.SKBS = {
    query: query, h: h, icon: icon, toast: toast, api: api, ROUTES: ROUTES, go: go, render: render,
    session: function () { return session; },
    modal: modal, confirmDialog: confirmDialog, showSecret: showSecret, copyText: copyText,
    field: field, selectEl: selectEl, statusBadge: statusBadge, table: table, pager: pager,
    withBusy: withBusy, loadScript: loadScript, fmtDate: fmtDate,
    start: function () {
      render();
      if (window.SKBS.data) window.SKBS.data.start();
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('sw.js').catch(function () { /* abaikan */ });
      }
    }
  };
})();
