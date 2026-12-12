/* S-03 Dashboard (Fasa 4): jumlah hadir/tidak hadir seluruh sekolah, status setiap kelas, nama tidak hadir */
(function () {
  'use strict';
  var S = window.SKBS, h = S.h, api = S.api;
  var oldRender = S.ROUTES['/dashboard'].render; // rangka Fasa 1 (diagnostik) dikekalkan di bawah

  function hhmm(ts) { return ts && ts.length >= 16 ? ts.slice(11, 16) : ''; }
  function qs(o) { return Object.keys(o).filter(function (k) { return o[k]; }).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(o[k]); }).join('&'); }
  function stat(label, value, kind) {
    return h('div', { class: 'stat ' + kind }, [h('div', { class: 'statv', text: String(value) }), h('div', { class: 'small', text: label })]);
  }

  function renderDashboardBaru() {
    var u = S.session().user, admin = u.role === 'Admin';
    var q = S.query();
    var tarikhPilih = admin && /^\d{4}-\d{2}-\d{2}$/.test(q.t || '') ? q.t : '';
    var content = h('div');
    var stamp = h('span', { class: 'small muted' });
    var root = h('div', { class: 'page' });
    var cacheKey = u.uid + '|' + tarikhPilih;
    var timer = null, busy = false, segar = false;
    var note = h('div', { class: 'alert warn hidden', role: 'status' });

    function load(manual) {
      if (busy) return;
      busy = true;
      api('getDashboard', tarikhPilih ? { tarikh: tarikhPilih } : {}).then(function (d) {
        segar = true;
        S.data.dashPut(cacheKey, d);
        draw(d, null);
      }).catch(function (e) {
        return S.data.dashGet(cacheKey).then(function (c) {
          if (c) return draw(c.data, 'Tidak dapat dikemas kini (' + e.message + '). Papar data tersimpan pada ' + new Date(c.at).toLocaleString('ms-MY', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + '.');
          content.textContent = '';
          content.appendChild(h('div', { class: 'alert err' }, [h('div', { text: 'Gagal memuatkan dashboard: ' + e.message }),
            h('button', { type: 'button', class: 'btn secondary auto', style: 'margin-top:8px', text: 'Cuba lagi', onclick: function () { load(true); } })]));
        });
      }).then(function () { busy = false; return tandaBeratur(); });
    }
    function tandaBeratur() {
      return S.data.queueAll().then(function (items) {
        var n = items.filter(function (i) { return i.status !== 'Dihantar'; }).length;
        note.textContent = n ? n + ' hantaran dari peranti ini belum sampai ke pelayan dan belum dikira. Lihat Status Sync.' : '';
        note.classList.toggle('hidden', !n);
      });
    }

    function draw(d, warning) {
      var j = d.jumlah;
      var kids = [];
      if (warning) kids.push(h('div', { class: 'alert warn', role: 'status', text: warning }));
      if (!d.hari_sekolah) kids.push(h('div', { class: 'alert info', text: 'Tarikh ini ' + d.sebab + '. Tiada kelas ditanda "belum key in".' }));
      var cta = h('a', { class: 'btn linkbtn cta', href: '#/kelas' + (d.tarikh === d.today ? '' : '?t=' + d.tarikh), text: 'Ambil Kehadiran' });
      if (!d.classes.length) {
        kids.push(h('div', { class: 'card' }, [h('p', { text: 'Tiada kelas. Minta admin import data murid.' })]));
        return set(kids);
      }
      kids.push(cta);
      if (!j.kelas_sudah && d.hari_sekolah) kids.push(h('p', { class: 'muted', text: 'Belum ada kehadiran dihantar hari ini.' }));
      kids.push(h('div', { class: 'stats three' }, [
        stat('Jumlah murid', j.jumlah_murid, ''), stat('Hadir', j.hadir, 'good'), stat('Tidak hadir', j.tidak_hadir, j.tidak_hadir ? 'bad' : '')
      ]));
      kids.push(h('div', { class: 'card' }, [
        h('div', { class: 'progresshead' }, [h('b', { text: 'Kehadiran: ' + (j.kelas_sudah ? j.peratus + '%' : '-') }),
          h('span', { class: 'small muted', text: j.kelas_sudah + ' / ' + j.kelas_jumlah + ' kelas dihantar' })]),
        h('div', { class: 'bar', role: 'img', 'aria-label': 'Peratus kehadiran ' + j.peratus + ' peratus' }, [h('span', { style: 'width:' + Math.min(100, j.peratus) + '%;background:var(--success)' })])
      ]));
      var belum = d.classes.filter(function (c) { return c.status === 'Belum'; });
      if (belum.length) {
        kids.push(h('div', { class: 'alert warn' }, [h('b', { text: 'Belum key in: ' + belum.length + ' kelas' }),
          h('div', { class: 'chips' }, belum.map(function (c) {
            return h('a', { class: 'chip', href: '#/borang?' + qs({ k: c.class_id, t: d.tarikh === d.today ? '' : d.tarikh }), text: c.nama_kelas });
          }))]));
      }
      var tahun = null, grid = null;
      d.classes.forEach(function (c) {
        if (c.tahun !== tahun) {
          tahun = c.tahun;
          kids.push(h('h2', { class: 'yearhead', text: tahun ? 'Tahun ' + tahun : 'Lain-lain' }));
          grid = h('div', { class: 'classgrid' });
          kids.push(grid);
        }
        var sudah = c.status === 'Sudah';
        var badge = h('span', { class: 'badge ' + (sudah ? 'ok' : c.status === 'Belum' ? 'warn' : 'off'), text: c.status === 'Kosong' ? 'Tiada murid' : c.status });
        var canOpen = c.jumlah_murid > 0 && (admin || c.status !== 'Cuti') && (admin || d.tarikh === d.today);
        var nameEl = canOpen ? h('a', { class: 'clsname', href: '#/borang?' + qs({ k: c.class_id, t: d.tarikh === d.today ? '' : d.tarikh }), text: c.nama_kelas }) : h('b', { text: c.nama_kelas });
        var card = h('div', { class: 'classcard' }, [
          h('div', { class: 'classhead' }, [nameEl, badge]),
          sudah ? h('div', { class: 'bigline', text: c.hadir + '/' + c.jumlah_murid + ' hadir' }) : h('div', { class: 'small muted', text: c.jumlah_murid + ' murid' }),
          sudah ? h('div', { class: 'small muted', text: c.by + ' · ' + hhmm(c.at) }) : null
        ]);
        if (sudah && c.absent.length) {
          card.appendChild(h('details', { class: 'absentlist' }, [
            h('summary', { text: 'Tidak hadir (' + c.tidak_hadir + ')' }),
            h('ol', { class: 'namelist' }, c.absent.map(function (a) { return h('li', { text: a.nama }); }))
          ]));
        } else if (sudah) card.appendChild(h('div', { class: 'small', style: 'color:var(--success)', text: 'Semua hadir' }));
        grid.appendChild(card);
      });
      set(kids);
      stamp.textContent = 'Dikemas kini ' + hhmm(d.server_time) + (d.tarikh !== d.today ? ' · tarikh ' + d.tarikh : '');
    }
    function set(kids) { content.textContent = ''; kids.forEach(function (k) { content.appendChild(k); }); }

    var head = h('div', { class: 'pagehead' }, [
      h('h1', { text: 'Dashboard' }),
      h('div', { class: 'pagehead-actions' }, [stamp, h('button', { type: 'button', class: 'btn secondary auto', text: 'Muat semula', onclick: function () { load(true); } })])
    ]);
    root.appendChild(head);
    if (admin) {
      var inp = h('input', { class: 'input', type: 'date', value: tarikhPilih });
      inp.addEventListener('change', function () { S.go('/dashboard' + (inp.value ? '?t=' + inp.value : '')); });
      root.appendChild(h('div', { class: 'filters' }, [S.field('Tarikh (kosong = hari ini)', inp)]));
    }
    root.appendChild(h('p', { class: 'muted', text: 'Selamat datang, ' + u.nama + '.' }));
    root.appendChild(note);
    root.appendChild(content);
    var diag = h('details', { class: 'more' }, [h('summary', { text: 'Diagnostik' })]);
    try { diag.appendChild(oldRender().querySelector('.card:last-child') || document.createTextNode('')); } catch (e) { /* abaikan */ }
    root.appendChild(diag);

    content.appendChild(h('p', { class: 'muted', text: 'Memuatkan...' }));
    S.data.dashGet(cacheKey).then(function (c0) { if (c0 && !segar) draw(c0.data, null); });
    load(false);
    function onSync() {
      if (!document.body.contains(root)) return window.removeEventListener('skbs:synced', onSync);
      load(false);
    }
    window.addEventListener('skbs:synced', onSync);
    // Muat semula automatik setiap 60 saat selagi skrin ini terbuka dan tab kelihatan.
    timer = setInterval(function () {
      if (!document.body.contains(root)) { clearInterval(timer); return; }
      if (!document.hidden && navigator.onLine) load(false);
    }, 60000);
    return root;
  }

  S.ROUTES['/dashboard'].render = renderDashboardBaru;
})();
