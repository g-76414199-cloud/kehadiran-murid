/* Fasa 5 (F-07): storan peranti (IndexedDB), baris gilir hantaran, penghantar automatik dan S-08 Status Sync */
(function () {
  'use strict';
  var S = window.SKBS, h = S.h, api = S.api, toast = S.toast;
  var STORES = ['meta', 'classes', 'pupils', 'settings', 'queue', 'dashboardCache']; // BSD seksyen 9
  var SIMPAN_DIHANTAR_MS = 7 * 86400000;

  /* ---------- Storan: IndexedDB, dengan localStorage sebagai sandaran ---------- */
  var dbp = null;
  function openDb() {
    if (dbp) return dbp;
    dbp = new Promise(function (resolve) {
      try {
        var req = indexedDB.open('skbs', 1);
        req.onupgradeneeded = function () {
          STORES.forEach(function (n) { if (!req.result.objectStoreNames.contains(n)) req.result.createObjectStore(n); });
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { resolve(null); };
      } catch (e) { resolve(null); }
    });
    return dbp;
  }
  function lsKey(store, key) { return 'skbsdb:' + store + ':' + key; }
  function tx(store, mode, fn) {
    return openDb().then(function (db) {
      if (!db) return undefined;
      return new Promise(function (resolve, reject) {
        var t = db.transaction(store, mode), req = fn(t.objectStore(store));
        t.oncomplete = function () { resolve(req && req.result); };
        t.onerror = t.onabort = function () { reject(t.error); };
      });
    });
  }
  function put(store, key, val) {
    return openDb().then(function (db) {
      if (db) return tx(store, 'readwrite', function (s) { return s.put(val, key); });
      localStorage.setItem(lsKey(store, key), JSON.stringify(val));
    });
  }
  function get(store, key) {
    return openDb().then(function (db) {
      if (db) return tx(store, 'readonly', function (s) { return s.get(key); });
      var raw = localStorage.getItem(lsKey(store, key));
      return raw ? JSON.parse(raw) : undefined;
    }).catch(function () { return undefined; });
  }
  function del(store, key) {
    return openDb().then(function (db) {
      if (db) return tx(store, 'readwrite', function (s) { return s.delete(key); });
      localStorage.removeItem(lsKey(store, key));
    });
  }
  function all(store) {
    return openDb().then(function (db) {
      if (db) return tx(store, 'readonly', function (s) { return s.getAll(); });
      var out = [], p = lsKey(store, '');
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k.indexOf(p) === 0) out.push(JSON.parse(localStorage.getItem(k)));
      }
      return out;
    }).then(function (v) { return v || []; });
  }
  function quiet(p) { return p.catch(function () { /* cache sahaja: abaikan */ }); }

  /* ---------- Masa (zon Malaysia) ---------- */
  function klNow() {
    var parts = {};
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
      .formatToParts(new Date()).forEach(function (p) { parts[p.type] = p.value; });
    return parts.year + '-' + parts.month + '-' + parts.day + ' ' + parts.hour + ':' + parts.minute + ':' + parts.second;
  }
  function isNetErr(e) { return !!e && (e.reason === 'NETWORK' || e.code === 503); }
  function uid() { var s = S.session(); return s ? s.user.uid : ''; }

  /* ---------- Kelas/murid/tetapan ---------- */
  var boot = null; // { token, at, data }
  function saveBoot(d) {
    return quiet(Promise.all([
      put('classes', 'all', d.classes), put('pupils', 'all', d.pupils), put('settings', 'all', d.settings),
      put('meta', 'boot', { today: d.today, at: Date.now() })
    ]));
  }
  function cachedBoot() {
    return Promise.all([get('classes', 'all'), get('pupils', 'all'), get('settings', 'all'), get('meta', 'boot')]).then(function (r) {
      if (!r[0] || !r[1] || !r[2] || !r[3]) return null;
      return { classes: r[0], pupils: r[1], settings: r[2], today: klNow().slice(0, 10), offline: true, cached_at: r[3].at };
    });
  }
  function getBoot(force) {
    var tok = S.session() && S.session().token;
    function fromCache(err) {
      return cachedBoot().then(function (c) {
        if (c) return c;
        throw err || new Error('Data kelas belum disimpan dalam peranti ini. Sambung ke internet sekali untuk memuatkannya.');
      });
    }
    if (navigator.onLine === false) return fromCache();
    if (!force && boot && boot.token === tok && Date.now() - boot.at < 120000) return Promise.resolve(boot.data);
    return api('getBootstrap').then(function (d) {
      boot = { token: tok, at: Date.now(), data: d };
      saveBoot(d);
      return d;
    }, function (e) {
      if (isNetErr(e)) return fromCache(e);
      throw e;
    });
  }

  /* Rekod pelayan yang diketahui, supaya murid lewat boleh dibetulkan tanpa internet. */
  function rememberRecord(rec) {
    if (!rec || !rec.record_id || !rec.absent) return Promise.resolve();
    return quiet(put('meta', 'rec:' + rec.record_id, rec));
  }
  function getRecord(tarikh, classId) { return get('meta', 'rec:' + tarikh + '_' + classId); }
  function rememberDay(tarikh, rows) { return quiet(put('meta', 'day', { tarikh: tarikh, rows: rows })); }
  function getDay(tarikh) { return get('meta', 'day').then(function (d) { return d && d.tarikh === tarikh ? d.rows : null; }); }

  /* ---------- Baris gilir ---------- */
  function queueAll() {
    return all('queue').then(function (items) {
      return items.sort(function (a, b) { return a.queued_ms - b.queued_ms; });
    });
  }
  function pendingFor(tarikh, classId) {
    return queueAll().then(function (items) {
      return items.filter(function (i) { return i.tarikh === tarikh && i.class_id === classId && i.status !== 'Dihantar'; }).pop() || null;
    });
  }
  // Buang item belum dihantar bagi kelas+tarikh ini: hantaran yang lebih baharu menggantikannya.
  function removeFor(tarikh, classId) {
    return queueAll().then(function (items) {
      return Promise.all(items.filter(function (i) { return i.tarikh === tarikh && i.class_id === classId && i.status !== 'Dihantar'; })
        .map(function (i) { return del('queue', i.client_ref); }));
    }).then(paintBadge);
  }
  function enqueue(item) {
    var u = S.session().user;
    item.uid = u.uid; item.nama_user = u.nama; item.queued_at = klNow(); item.queued_ms = Date.now();
    item.status = 'Menunggu'; item.cubaan = 0; item.error = '';
    return removeFor(item.tarikh, item.class_id)
      .then(function () { return put('queue', item.client_ref, item); })
      .then(function () { paintBadge(); return item; });
  }
  // Ringkasan dikira di peranti untuk item yang belum dihantar.
  function localSummary(item) {
    var j = item.jumlah, t = item.absent.length;
    return { record_id: item.tarikh + '_' + item.class_id, tarikh: item.tarikh, class_id: item.class_id, nama_kelas: item.nama_kelas,
      jumlah_murid: j, hadir: j - t, tidak_hadir: t, peratus: j ? Math.round((j - t) * 1000 / j) / 10 : 0,
      submitted_by_nama: item.nama_user, submitted_at: item.queued_at, updated_by_nama: '', updated_at: '',
      absent: item.absent.map(function (id, n) { return { pupil_id: id, nama: item.absent_names[n] }; }),
      pending: true, status: item.status, error: item.error };
  }

  /* ---------- Penghantar: berturutan, idempotent melalui client_ref ---------- */
  var flushing = false;
  function flush() {
    if (flushing || !S.session() || navigator.onLine === false) return Promise.resolve();
    if (S.session().user.must_change) return Promise.resolve();
    flushing = true;
    var sent = 0, failed = 0;
    function next() {
      return queueAll().then(function (items) {
        var me = uid();
        var item = items.filter(function (i) { return i.status === 'Menunggu' && i.uid === me; })[0];
        if (!item) return;
        return api('submitAttendance', { tarikh: item.tarikh, class_id: item.class_id, absent: item.absent, client_ref: item.client_ref, sumber: 'Offline-sync' }, { timeout: 45000 })
          .then(function (r) {
            sent++;
            rememberRecord(r);
            return get('queue', item.client_ref).then(function (now) {
              if (!now) return; // digantikan oleh hantaran lebih baharu
              now.status = 'Dihantar'; now.sent_at = klNow(); now.sent_ms = Date.now(); now.error = '';
              return put('queue', now.client_ref, now);
            }).then(next);
          }, function (e) {
            return get('queue', item.client_ref).then(function (now) {
              if (!now) return next();
              now.cubaan++; now.error = e.message;
              // Rangkaian/sesi: kekal Menunggu dan berhenti. Ditolak pelayan: tanda Gagal dan teruskan item lain.
              var sementara = isNetErr(e) || e.code === 401 || e.reason === 'MUST_CHANGE';
              if (!sementara) { now.status = 'Gagal'; failed++; }
              return put('queue', now.client_ref, now).then(function () { if (!sementara) return next(); });
            });
          });
      });
    }
    function done() {
      flushing = false;
      paintBadge();
      if (sent) toast(sent + ' kehadiran dalam baris gilir telah dihantar.');
      if (failed) toast(failed + ' hantaran ditolak. Semak Status Sync.', true);
      if (sent || failed) window.dispatchEvent(new Event('skbs:synced'));
    }
    return next().then(done, done);
  }

  function purgeOld() {
    return queueAll().then(function (items) {
      return Promise.all(items.filter(function (i) { return i.status === 'Dihantar' && Date.now() - (i.sent_ms || 0) > SIMPAN_DIHANTAR_MS; })
        .map(function (i) { return del('queue', i.client_ref); }));
    });
  }

  /* ---------- Lencana di header ---------- */
  function paintBadge() {
    return queueAll().then(function (items) {
      var el = document.getElementById('syncbadge');
      if (!el) return;
      var tunggu = items.filter(function (i) { return i.status === 'Menunggu'; }).length;
      var gagal = items.filter(function (i) { return i.status === 'Gagal'; }).length;
      var baru = items.some(function (i) { return i.status === 'Dihantar' && Date.now() - i.sent_ms < 300000; });
      if (gagal) { el.textContent = gagal + ' gagal'; el.className = 'badge syncbadge bad'; }
      else if (tunggu) { el.textContent = tunggu + ' menunggu'; el.className = 'badge syncbadge warn'; }
      else if (baru) { el.textContent = 'Disegerakkan'; el.className = 'badge syncbadge ok'; }
      else { el.textContent = ''; el.className = 'badge syncbadge hidden'; }
    });
  }

  /* ================= S-08 Status Sync ================= */
  function renderSync() {
    var box = h('div');
    var root = h('div', { class: 'page' }, [
      h('div', { class: 'pagehead' }, [h('h1', { text: 'Status Sync' }), h('div', { class: 'pagehead-actions' }, [
        h('button', { type: 'button', class: 'btn auto', text: 'Hantar sekarang', onclick: function () {
          if (navigator.onLine === false) return toast('Peranti masih offline.', true);
          flush().then(draw);
        } })
      ])]),
      h('p', { class: 'muted', text: 'Kehadiran yang dibuat tanpa internet disimpan dalam peranti ini dan dihantar sendiri bila online. Jangan padam data pelayar selagi ada item Menunggu.' }),
      h('div', { class: 'card' }, [box])
    ]);
    function draw() {
      return queueAll().then(function (items) {
        var me = uid();
        var cols = [
          { label: 'Tarikh', render: function (i) { return S.fmtDate(i.tarikh); } },
          { label: 'Kelas', key: 'nama_kelas' },
          { label: 'Tidak hadir', render: function (i) { return i.absent.length + ' / ' + i.jumlah; } },
          { label: 'Oleh', render: function (i) { return i.nama_user + ' ' + i.queued_at.slice(11, 16); } },
          { label: 'Status', render: function (i) {
            var note = i.status !== 'Dihantar' && i.uid !== me ? 'Akan dihantar bila ' + i.nama_user + ' log masuk semula.' : (i.status === 'Dihantar' ? '' : i.error);
            return h('span', {}, [
              h('span', { class: 'badge ' + (i.status === 'Dihantar' ? 'ok' : i.status === 'Gagal' ? 'bad' : 'warn'), text: i.status }),
              note ? h('div', { class: 'small muted', text: note }) : null
            ]);
          } },
          { label: 'Tindakan', render: function (i) {
            if (i.status === 'Dihantar') return '';
            return h('span', { class: 'actions' }, [
              i.uid === me ? h('button', { type: 'button', class: 'btn secondary auto', text: 'Cuba semula', onclick: function () {
                if (navigator.onLine === false) return toast('Peranti masih offline.', true);
                i.status = 'Menunggu'; i.error = '';
                put('queue', i.client_ref, i).then(flush).then(draw);
              } }) : null,
              i.status === 'Gagal' ? h('button', { type: 'button', class: 'btn danger auto', text: 'Padam', onclick: function () {
                S.confirmDialog('Padam hantaran ' + i.nama_kelas + ' (' + S.fmtDate(i.tarikh) + ') daripada peranti ini? Kehadiran ini TIDAK akan dihantar.', { danger: true, confirmText: 'Padam' })
                  .then(function (yes) { if (yes) del('queue', i.client_ref).then(paintBadge).then(draw); });
              } }) : null
            ]);
          } }
        ];
        box.textContent = '';
        box.appendChild(S.table(cols, items.slice().reverse(), 'Tiada hantaran dalam baris gilir.'));
      });
    }
    function onSync() {
      if (!document.body.contains(root)) return window.removeEventListener('skbs:synced', onSync);
      draw();
    }
    window.addEventListener('skbs:synced', onSync);
    draw();
    return root;
  }

  /* ---------- Pencetus ---------- */
  function start() {
    if (!S.session()) return;
    flush().then(function () { getBoot(false).catch(function () { /* tiada data lagi */ }); });
  }
  window.addEventListener('online', function () { boot = null; flush(); });
  window.addEventListener('skbs:login', function () { boot = null; start(); });
  window.addEventListener('skbs:shell', paintBadge);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) flush(); });
  // Rangkaian lemah tidak selalu mencetuskan event "online": cuba juga setiap 60 saat.
  setInterval(flush, 60000);

  S.data = {
    getBoot: getBoot, klNow: klNow, isNetErr: isNetErr,
    rememberRecord: rememberRecord, getRecord: getRecord, rememberDay: rememberDay, getDay: getDay,
    queueAll: queueAll, pendingFor: pendingFor, removeFor: removeFor, enqueue: enqueue, localSummary: localSummary, flush: flush,
    dashPut: function (key, data) { return quiet(put('dashboardCache', key, { at: Date.now(), data: data })); },
    dashGet: function (key) { return get('dashboardCache', key); },
    start: function () { purgeOld().then(start, start); }
  };
  S.ROUTES['/sync'].render = renderSync;
})();
