/* Skrin kehadiran Fasa 3: S-04 Pilih Kelas, S-05 Borang, S-06 Ringkasan, S-07 Sejarah & Semak */
(function () {
  'use strict';
  var S = window.SKBS, h = S.h, api = S.api, toast = S.toast;

  /* ---------- Utiliti ---------- */
  function setContent(box, node) { box.textContent = ''; box.appendChild(node); }
  function loading() { return h('p', { class: 'muted', text: 'Memuatkan...' }); }
  function loadError(e, retry) {
    return h('div', { class: 'alert err' }, [
      h('div', { text: 'Gagal memuatkan data: ' + (e && e.message ? e.message : 'ralat') }),
      h('button', { type: 'button', class: 'btn secondary auto', style: 'margin-top:8px', text: 'Cuba lagi', onclick: retry })
    ]);
  }
  function isAdmin() { return S.session().user.role === 'Admin'; }
  function hhmm(ts) { return ts && ts.length >= 16 ? ts.slice(11, 16) : ''; }
  function addDays(iso, n) {
    var p = iso.split('-');
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]) + n * 86400000);
    function z(x) { return (x < 10 ? '0' : '') + x; }
    return d.getUTCFullYear() + '-' + z(d.getUTCMonth() + 1) + '-' + z(d.getUTCDate());
  }
  function weekday(iso) {
    var p = iso.split('-');
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay();
    return d === 0 ? 7 : d;
  }
  // null jika hari sekolah; jika tidak, sebab (sama seperti pelayan).
  function bukanHariSekolah(iso, settings) {
    var hol = (settings.holidays || []).filter(function (x) { return x.tarikh === iso; })[0];
    if (hol) return 'cuti: ' + hol.keterangan;
    if ((settings.hari_sekolah || []).indexOf(weekday(iso)) < 0) return 'bukan hari sekolah';
    return null;
  }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var s = '';
    for (var i = 0; i < 32; i++) s += Math.floor(Math.random() * 16).toString(16);
    return s;
  }
  function qs(obj) {
    return Object.keys(obj).filter(function (k) { return obj[k]; }).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(obj[k]); }).join('&');
  }
  function pageTitle(t, actions) {
    return h('div', { class: 'pagehead' }, [h('h1', { text: t }), actions ? h('div', { class: 'pagehead-actions' }, actions) : null]);
  }
  function link(text, href, kind) {
    return h('a', { class: 'btn auto linkbtn' + (kind === 'secondary' ? ' secondary' : ''), href: href, text: text });
  }

  /* ---------- Data kelas/murid: offline.js (IndexedDB) ---------- */
  function getBoot(force) { return S.data.getBoot(force); }
  function classById(b, id) { return b.classes.filter(function (c) { return c.class_id === id; })[0]; }

  var lastResult = null; // hasil hantaran terkini untuk S-06

  /* ================= S-04 Pilih Kelas ================= */
  function renderPilihKelas() {
    var q = S.query();
    var box = h('div');
    var dateBox = h('div');
    var root = h('div', { class: 'page' }, [pageTitle('Ambil Kehadiran', [
      h('button', { type: 'button', class: 'btn secondary auto', text: 'Muat semula', onclick: function () { load(true); } })
    ]), dateBox, box]);

    function load(force) {
      setContent(box, loading());
      getBoot(force).then(function (b) {
        var tarikh = isAdmin() && /^\d{4}-\d{2}-\d{2}$/.test(q.t || '') && q.t <= b.today ? q.t : b.today;
        drawDate(b, tarikh);
        function papar(rows, lama) {
          return S.data.queueAll().then(function (items) {
            var tunggu = {};
            items.forEach(function (i) { if (i.tarikh === tarikh && i.status !== 'Dihantar') tunggu[i.class_id] = i; });
            draw(b, tarikh, rows, tunggu, lama);
          });
        }
        function tersimpan() { return S.data.getDay(tarikh).then(function (rows) { return papar(rows || [], true); }); }
        if (b.offline) return tersimpan();
        return api('listRecords', { dari: tarikh, hingga: tarikh }).then(function (rec) {
          S.data.rememberDay(tarikh, rec.rows);
          return papar(rec.rows, false);
        }, function (e) { if (S.data.isNetErr(e)) return tersimpan(); throw e; });
      }).catch(function (e) { setContent(box, loadError(e, function () { load(true); })); });
    }

    function drawDate(b, tarikh) {
      dateBox.textContent = '';
      var kids = [h('p', { class: 'muted', text: S.fmtDate(tarikh) + (tarikh === b.today ? ' (hari ini)' : '') })];
      if (isAdmin()) {
        var inp = h('input', { class: 'input', type: 'date', id: 'tarikhpilih', value: tarikh, max: b.today });
        inp.addEventListener('change', function () {
          if (!inp.value) return;
          S.go('/kelas' + (inp.value === b.today ? '' : '?t=' + inp.value));
        });
        kids.push(S.field('Tarikh (admin boleh pilih tarikh lepas)', inp));
      }
      dateBox.appendChild(h('div', {}, kids));
    }

    function draw(b, tarikh, rows, tunggu, lama) {
      var byClass = {};
      rows.forEach(function (r) { byClass[r.class_id] = r; });
      Object.keys(tunggu).forEach(function (k) { byClass[k] = S.data.localSummary(tunggu[k]); });
      var wrap = h('div');
      if (lama) wrap.appendChild(h('div', { class: 'alert warn', text: 'Tiada sambungan. Menggunakan data tersimpan dalam peranti; status kelas lain mungkin tidak terkini.' }));
      var sebab = bukanHariSekolah(tarikh, b.settings);
      var blocked = !!sebab && !isAdmin();
      if (sebab) {
        wrap.appendChild(h('div', { class: 'alert warn', text: blocked
          ? 'Tarikh ini ' + sebab + '. Kehadiran tidak diambil.'
          : 'Tarikh ini ' + sebab + '. Sebagai admin anda masih boleh merekod.' }));
      }
      if (!b.classes.length) {
        wrap.appendChild(h('div', { class: 'card' }, [h('p', { text: 'Tiada kelas. Minta admin import data murid.' })]));
        return setContent(box, wrap);
      }
      var sudah = b.classes.filter(function (c) { return byClass[c.class_id]; }).length;
      wrap.appendChild(h('p', { class: 'small muted', text: sudah + ' daripada ' + b.classes.length + ' kelas sudah dihantar.' }));
      var counts = {};
      b.pupils.forEach(function (p) { counts[p.class_id] = (counts[p.class_id] || 0) + 1; });
      var tahun = null, grid = null;
      b.classes.forEach(function (c) {
        if (c.tahun !== tahun) {
          tahun = c.tahun;
          wrap.appendChild(h('h2', { class: 'yearhead', text: tahun ? 'Tahun ' + tahun : 'Lain-lain' }));
          grid = h('div', { class: 'classgrid' });
          wrap.appendChild(grid);
        }
        var r = byClass[c.class_id];
        var jumlah = counts[c.class_id] || 0;
        var status = r
          ? (r.pending ? h('span', { class: 'badge ' + (r.status === 'Gagal' ? 'bad' : 'warn'), text: r.status === 'Gagal' ? 'Gagal hantar' : 'Menunggu hantar' }) : h('span', { class: 'badge ok', text: 'Sudah' }))
          : h('span', { class: 'badge warn', text: 'Belum' });
        var detail = r
          ? h('div', { class: 'small' }, [
              h('div', { text: 'Hadir ' + r.hadir + ' · Tidak hadir ' + r.tidak_hadir }),
              h('div', { class: 'muted', text: (r.updated_by_nama ? 'Dikemas kini oleh ' + r.updated_by_nama + ' ' + hhmm(r.updated_at) : r.submitted_by_nama + ' · ' + hhmm(r.submitted_at)) })
            ])
          : h('div', { class: 'small muted', text: jumlah + ' murid' });
        var inner = [h('div', { class: 'classhead' }, [h('b', { text: c.nama_kelas }), status]), detail];
        if (blocked || !jumlah) {
          grid.appendChild(h('div', { class: 'classcard disabled', 'aria-disabled': 'true' }, inner.concat(!jumlah ? [h('div', { class: 'small muted', text: 'Tiada murid aktif' })] : [])));
        } else {
          grid.appendChild(h('a', { class: 'classcard', href: '#/borang?' + qs({ k: c.class_id, t: tarikh === b.today ? '' : tarikh }) }, inner));
        }
      });
      setContent(box, wrap);
    }

    load(false);
    return root;
  }

  /* ================= S-05 Borang Kehadiran ================= */
  function renderBorang() {
    var q = S.query();
    var box = h('div');
    var root = h('div', { class: 'page' }, [box]);
    setContent(box, loading());

    getBoot(false).then(function (b) {
      var tarikh = /^\d{4}-\d{2}-\d{2}$/.test(q.t || '') ? q.t : b.today;
      var cls = classById(b, q.k || '');
      if (!cls) { S.go('/kelas'); return; }
      function tersimpan() {
        return S.data.getRecord(tarikh, cls.class_id).then(function (r) { draw(b, cls, tarikh, { record: r || null, takPasti: !r }); });
      }
      return S.data.pendingFor(tarikh, cls.class_id).then(function (item) {
        if (item) return draw(b, cls, tarikh, { record: S.data.localSummary(item) });
        if (b.offline) return tersimpan();
        return api('getAttendance', { tarikh: tarikh, class_id: cls.class_id }).then(function (res) {
          S.data.rememberRecord(res.record);
          draw(b, cls, tarikh, res);
        }, function (e) { if (S.data.isNetErr(e)) return tersimpan(); throw e; });
      });
    }).catch(function (e) {
      setContent(box, h('div', {}, [pageTitle('Borang Kehadiran'), loadError(e, function () { S.render(); }), link('Kembali ke senarai kelas', '#/kelas', 'secondary')]));
    });

    function draw(b, cls, tarikh, res) {
      var rec = res.record;
      var pupils = b.pupils.filter(function (p) { return p.class_id === cls.class_id; }).map(function (p) { return { pupil_id: p.pupil_id, nama: p.nama, aktif: true }; });
      var known = {};
      pupils.forEach(function (p) { known[p.pupil_id] = true; });
      var absent = {};
      if (rec) {
        rec.absent.forEach(function (a) {
          absent[a.pupil_id] = true;
          if (!known[a.pupil_id]) pupils.push({ pupil_id: a.pupil_id, nama: a.nama, aktif: false }); // sudah dibuang tetapi kekal dalam rekod
        });
      }
      pupils.sort(function (a, b2) { return a.nama.localeCompare(b2.nama); });

      var sebab = bukanHariSekolah(tarikh, b.settings);
      var block = null;
      if (!isAdmin() && tarikh !== b.today) block = 'Hanya admin boleh betulkan tarikh lepas.';
      else if (!isAdmin() && sebab) block = 'Tarikh ini ' + sebab + '. Kehadiran tidak diambil.';
      else if (!pupils.some(function (p) { return p.aktif; })) block = 'Kelas ini tiada murid aktif.';

      var ref = null, refSig = null, sending = false;
      var errBox = h('div', { class: 'alert err hidden', role: 'alert' });
      var cH = h('b'), cT = h('b'), cJ = h('b');
      var label = rec ? 'Hantar kemas kini' : 'Hantar';
      var submit = h('button', { type: 'button', class: 'btn', text: label });
      var btnById = {};

      function nAbsent() { return pupils.filter(function (p) { return absent[p.pupil_id]; }).length; }
      function refresh() {
        var t = nAbsent();
        cH.textContent = String(pupils.length - t); cT.textContent = String(t); cJ.textContent = String(pupils.length);
        pupils.forEach(function (p) {
          var el = btnById[p.pupil_id], isA = !!absent[p.pupil_id];
          el.setAttribute('aria-pressed', isA ? 'true' : 'false');
          el.classList.toggle('absent', isA);
          el.lastChild.textContent = isA ? 'Tidak hadir' : 'Hadir';
        });
      }
      function toggle(id) {
        if (sending || block) return;
        if (absent[id]) delete absent[id]; else absent[id] = true;
        errBox.classList.add('hidden');
        refresh();
      }

      var list = h('div', { class: 'pupilgrid' }, pupils.map(function (p) {
        var el = h('button', { type: 'button', class: 'pupil', 'aria-pressed': 'false', disabled: !!block, onclick: function () { toggle(p.pupil_id); } }, [
          h('span', { class: 'pname', text: p.nama + (p.aktif ? '' : ' (tidak aktif)') }),
          h('span', { class: 'pstate', text: 'Hadir' })
        ]);
        btnById[p.pupil_id] = el;
        return el;
      }));

      function doSend() {
        var chosen = pupils.filter(function (p) { return absent[p.pupil_id]; });
        var ids = chosen.map(function (p) { return p.pupil_id; });
        var sig = ids.slice().sort().join(',');
        if (!ref || sig !== refSig) { ref = uuid(); refSig = sig; } // ref sama untuk cuba semula = idempotent
        sending = true; submit.disabled = true; submit.textContent = 'Menghantar...';
        errBox.classList.add('hidden');
        var ringkasanUrl = '/ringkasan?' + qs({ k: cls.class_id, t: tarikh === b.today ? '' : tarikh });
        function gagal(msg) {
          sending = false; submit.disabled = false; submit.textContent = label;
          errBox.textContent = msg; errBox.classList.remove('hidden');
        }
        function beratur() {
          S.data.enqueue({ client_ref: ref, tarikh: tarikh, class_id: cls.class_id, nama_kelas: cls.nama_kelas, absent: ids,
            absent_names: chosen.map(function (p) { return p.nama; }), jumlah: pupils.length })
            .then(function (item) {
              lastResult = S.data.localSummary(item);
              toast('Disimpan dalam peranti. Akan dihantar bila online.');
              S.go(ringkasanUrl);
            }, function () { gagal('Tidak dapat menyimpan dalam peranti. Jangan tutup skrin ini; cuba lagi bila ada sambungan.'); });
        }
        if (navigator.onLine === false) return beratur();
        api('submitAttendance', { tarikh: tarikh, class_id: cls.class_id, absent: ids, client_ref: ref }, { timeout: 45000 }).then(function (r) {
          S.data.removeFor(tarikh, cls.class_id); // item lama dalam baris gilir tidak boleh menimpa hantaran ini
          S.data.rememberRecord(r);
          lastResult = r;
          toast(r.duplicate ? 'Rekod ini sudah dihantar.' : (r.replaced ? 'Kehadiran dikemas kini.' : 'Kehadiran dihantar.'));
          S.go(ringkasanUrl);
        }).catch(function (e) {
          if (S.data.isNetErr(e)) return beratur();
          gagal(e.message);
        });
      }
      submit.disabled = !!block;
      submit.addEventListener('click', function () {
        if (sending) return;
        var t = nAbsent();
        S.confirmDialog(t ? t + ' murid tidak hadir daripada ' + pupils.length + '. Hantar?' : 'Semua ' + pupils.length + ' murid hadir. Hantar?', { title: 'Hantar kehadiran', confirmText: 'Ya, hantar' })
          .then(function (yes) { if (yes) doSend(); });
      });

      var info = null;
      if (res.takPasti) {
        info = h('div', { class: 'alert warn', text: 'Tiada sambungan, jadi rekod di pelayan tidak dapat disemak. Jika kelas ini sudah dihantar, hantaran anda akan menggantikannya.' });
      } else if (rec && rec.pending) {
        info = h('div', { class: 'alert warn', text: 'Ada hantaran belum sampai ke pelayan (disimpan ' + hhmm(rec.submitted_at) + '). Menghantar akan menggantikannya.' });
      } else if (rec) {
        info = h('div', { class: 'alert info', text: 'Sudah dihantar oleh ' + rec.submitted_by_nama + ' (' + hhmm(rec.submitted_at) + ').' +
          (rec.updated_by_nama ? ' Dikemas kini oleh ' + rec.updated_by_nama + ' (' + hhmm(rec.updated_at) + ').' : '') + ' Menghantar akan menggantikan rekod ini.' });
      }
      var allBtn = h('button', { type: 'button', class: 'btn secondary auto', text: 'Semua hadir', disabled: !!block, onclick: function () {
        if (sending) return; absent = {}; errBox.classList.add('hidden'); refresh();
      } });

      setContent(box, h('div', {}, [
        pageTitle(cls.nama_kelas, [link('Pilih kelas lain', '#/kelas', 'secondary')]),
        h('p', { class: 'muted', text: S.fmtDate(tarikh) + (tarikh === b.today ? ' (hari ini)' : '') + (isAdmin() && tarikh !== b.today ? ' · suntingan admin' : '') }),
        block ? h('div', { class: 'alert warn', text: block }) : null,
        info,
        h('p', { class: 'hint small muted', text: 'Semua murid dianggap hadir. Ketik nama murid yang TIDAK hadir.' }),
        h('div', { class: 'toolrow' }, [allBtn]),
        list,
        errBox,
        h('div', { class: 'actbar' }, [
          h('div', { class: 'counts', 'aria-live': 'polite' }, [
            h('span', {}, ['Hadir ', cH]), h('span', { class: 'sep' }, ['|']),
            h('span', {}, ['Tidak hadir ', cT]), h('span', { class: 'sep' }, ['|']),
            h('span', {}, ['Jumlah ', cJ])
          ]),
          submit
        ])
      ]));
      refresh();
    }
    return root;
  }

  /* ================= S-06 Ringkasan ================= */
  function renderRingkasan() {
    var q = S.query();
    var box = h('div');
    var root = h('div', { class: 'page narrow' }, [box]);
    setContent(box, loading());

    function show(b, rec, tarikh, namaKelas, bareru) {
      var editOk = isAdmin() || tarikh === b.today;
      var tidak = (rec.absent || []).slice().sort(function (a, c) { return a.nama.localeCompare(c.nama); });
      var kelasQ = (isAdmin() && tarikh !== b.today) ? '?t=' + tarikh : '';
      setContent(box, h('div', {}, [
        pageTitle('Ringkasan: ' + namaKelas),
        h('p', { class: 'muted', text: S.fmtDate(tarikh) }),
        rec.pending ? h('div', { class: 'alert warn', role: 'status', text: rec.status === 'Gagal'
          ? 'Hantaran ini ditolak pelayan: ' + rec.error + ' (lihat Status Sync).'
          : 'Menunggu hantar (offline). Disimpan dalam peranti dan akan dihantar bila online.' }) : null,
        bareru && !rec.pending ? h('div', { class: 'alert ok', text: rec.duplicate ? 'Rekod ini sudah dihantar sebelum ini (tiada perubahan).' : (rec.replaced ? 'Kehadiran dikemas kini.' : 'Kehadiran berjaya dihantar.') }) : null,
        h('div', { class: 'stats' }, [
          stat('Jumlah murid', rec.jumlah_murid, ''), stat('Hadir', rec.hadir, 'good'), stat('Tidak hadir', rec.tidak_hadir, rec.tidak_hadir ? 'bad' : ''),
          stat('Kehadiran', rec.peratus + '%', '')
        ]),
        h('div', { class: 'card' }, [
          h('h3', { text: 'Murid tidak hadir (' + tidak.length + ')' }),
          tidak.length
            ? h('ol', { class: 'namelist' }, tidak.map(function (a) { return h('li', { text: a.nama }); }))
            : h('p', { class: 'muted', text: 'Tiada. Semua murid hadir.' }),
          h('p', { class: 'small muted', text: (rec.pending ? 'Disimpan oleh ' : 'Dihantar oleh ') + rec.submitted_by_nama + ' (' + hhmm(rec.submitted_at) + ')' +
            (rec.updated_by_nama ? '. Dikemas kini oleh ' + rec.updated_by_nama + ' (' + hhmm(rec.updated_at) + ')' : '') + '.' })
        ]),
        h('div', { class: 'btnrow' }, [
          editOk ? link('Edit / murid datang lewat', '#/borang?' + qs({ k: rec.class_id, t: tarikh === b.today ? '' : tarikh }), 'secondary') : null,
          link('Kelas lain', '#/kelas' + kelasQ),
          link('Ke Dashboard', '#/dashboard', 'secondary')
        ])
      ]));
    }
    function stat(label, value, kind) {
      return h('div', { class: 'stat ' + kind }, [h('div', { class: 'statv', text: String(value) }), h('div', { class: 'small', text: label })]);
    }

    getBoot(false).then(function (b) {
      var tarikh = /^\d{4}-\d{2}-\d{2}$/.test(q.t || '') ? q.t : b.today;
      var cls = classById(b, q.k || '');
      if (!cls) { S.go('/kelas'); return; }
      if (lastResult && lastResult.record_id === tarikh + '_' + cls.class_id) {
        var r = lastResult; lastResult = null;
        return show(b, r, tarikh, cls.nama_kelas, true);
      }
      function tiada(teks) {
        setContent(box, h('div', {}, [pageTitle('Ringkasan: ' + cls.nama_kelas), h('div', { class: 'alert warn', text: teks }),
          link('Ambil kehadiran', '#/borang?' + qs({ k: cls.class_id, t: tarikh === b.today ? '' : tarikh }))]));
      }
      function tersimpan() {
        return S.data.getRecord(tarikh, cls.class_id).then(function (r) {
          if (r) return show(b, r, tarikh, cls.nama_kelas, false);
          tiada('Tiada sambungan dan tiada salinan rekod kelas ini dalam peranti.');
        });
      }
      return S.data.pendingFor(tarikh, cls.class_id).then(function (item) {
        if (item) return show(b, S.data.localSummary(item), tarikh, cls.nama_kelas, false);
        if (b.offline) return tersimpan();
        return api('getAttendance', { tarikh: tarikh, class_id: cls.class_id }).then(function (res) {
          if (!res.record) return tiada('Kehadiran kelas ini belum dihantar untuk ' + S.fmtDate(tarikh) + '.');
          S.data.rememberRecord(res.record);
          show(b, res.record, tarikh, cls.nama_kelas, false);
        }, function (e) { if (S.data.isNetErr(e)) return tersimpan(); throw e; });
      });
    }).catch(function (e) {
      setContent(box, h('div', {}, [pageTitle('Ringkasan'), loadError(e, function () { S.render(); })]));
    });
    return root;
  }

  /* ================= S-07 Sejarah & Semak ================= */
  function renderSejarah() {
    var box = h('div'), filters = h('div');
    var root = h('div', { class: 'page' }, [pageTitle('Sejarah & Semak Kehadiran'), h('div', { class: 'card' }, [filters, box])]);
    setContent(box, loading());

    getBoot(false).then(function (b) {
      var span = isAdmin() ? 6 : 13;
      var dari = h('input', { class: 'input', type: 'date', value: addDays(b.today, -span), max: b.today });
      var hingga = h('input', { class: 'input', type: 'date', value: b.today, max: b.today });
      if (!isAdmin()) { dari.min = addDays(b.today, -13); hingga.min = dari.min; }
      var kelas = S.selectEl([{ value: '', label: 'Semua kelas' }].concat(b.classes.map(function (c) { return { value: c.class_id, label: c.nama_kelas }; })), '');
      var note = isAdmin() ? null : h('p', { class: 'small muted', text: 'Guru boleh melihat 14 hari terkini dan membetulkan kehadiran hari ini sahaja. Untuk tarikh lepas, hubungi admin.' });
      setContent(filters, h('div', {}, [h('div', { class: 'filters' }, [S.field('Dari', dari), S.field('Hingga', hingga), S.field('Kelas', kelas)]), note]));

      function load() {
        if (!dari.value || !hingga.value) return;
        setContent(box, loading());
        api('listRecords', { dari: dari.value, hingga: hingga.value, class_id: kelas.value }).then(function (res) {
          var cols = [
            { label: 'Tarikh', render: function (r) { return S.fmtDate(r.tarikh); } },
            { label: 'Kelas', key: 'nama_kelas' },
            { label: 'Jumlah', key: 'jumlah_murid' },
            { label: 'Hadir', key: 'hadir' },
            { label: 'Tidak hadir', key: 'tidak_hadir' },
            { label: 'Dihantar / dikemas kini', render: function (r) {
              return r.updated_by_nama ? r.updated_by_nama + ' ' + hhmm(r.updated_at) : r.submitted_by_nama + ' ' + hhmm(r.submitted_at);
            } },
            { label: 'Tindakan', render: function (r) {
              var t = r.tarikh === b.today ? '' : r.tarikh;
              var canEdit = isAdmin() || r.tarikh === b.today;
              return h('span', { class: 'actions' }, [
                link('Lihat', '#/ringkasan?' + qs({ k: r.class_id, t: t }), 'secondary'),
                canEdit ? link('Edit', '#/borang?' + qs({ k: r.class_id, t: t }), 'secondary')
                  : h('button', { type: 'button', class: 'btn auto secondary', disabled: true, title: 'Hanya admin boleh betulkan tarikh lepas.', text: 'Edit' })
              ]);
            } }
          ];
          var kids = [h('p', { class: 'small muted', text: res.total + ' rekod' + (res.total > res.rows.length ? ' (dipaparkan ' + res.rows.length + ' pertama; sempitkan tarikh/kelas)' : '') + '.' }),
            S.table(cols, res.rows, 'Tiada rekod untuk pilihan ini.')];
          setContent(box, h('div', {}, kids));
        }).catch(function (e) { setContent(box, loadError(e, load)); });
      }
      [dari, hingga, kelas].forEach(function (el) { el.addEventListener('change', load); });
      load();
    }).catch(function (e) { setContent(box, loadError(e, function () { S.render(); })); });
    return root;
  }

  S.ROUTES['/kelas'].render = renderPilihKelas;
  S.ROUTES['/borang'].render = renderBorang;
  S.ROUTES['/ringkasan'].render = renderRingkasan;
  S.ROUTES['/sejarah'].render = renderSejarah;
})();
