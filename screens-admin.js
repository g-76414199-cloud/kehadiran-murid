/* Skrin admin Fasa 2: S-09 Kelas, S-10 Murid & Import, S-11 Admin/Guru/Kod Akses, S-12 Tetapan & Cuti, S-13 Log */
(function () {
  'use strict';
  var S = window.SKBS, h = S.h, api = S.api, toast = S.toast;

  function loading() { return h('p', { class: 'muted', text: 'Memuatkan...' }); }
  function loadError(e, retry) {
    return h('div', { class: 'alert err' }, [
      h('div', { text: 'Gagal memuatkan data: ' + (e && e.message ? e.message : 'ralat') }),
      h('button', { type: 'button', class: 'btn secondary auto', style: 'margin-top:8px', text: 'Cuba lagi', onclick: retry })
    ]);
  }
  function setContent(box, node) { box.textContent = ''; box.appendChild(node); }
  function pageWrap(title, kids, actions) {
    return h('div', { class: 'page' }, [
      h('div', { class: 'pagehead' }, [h('h1', { text: title }), actions ? h('div', { class: 'pagehead-actions' }, actions) : null])
    ].concat(kids));
  }
  function btn(text, onclick, kind, extra) {
    return h('button', Object.assign({ type: 'button', class: 'btn auto' + (kind === 'secondary' ? ' secondary' : kind === 'danger' ? ' danger' : ''), text: text, onclick: onclick }, extra || {}));
  }
  function tabsBar(items, current, onPick) {
    return h('div', { class: 'tabs', role: 'tablist' }, items.map(function (it) {
      return h('button', { type: 'button', class: 'tab', role: 'tab', 'aria-selected': it.id === current ? 'true' : 'false', text: it.label, onclick: function () { onPick(it.id); } });
    }));
  }
  function formErr() { return h('div', { class: 'alert err hidden', role: 'alert' }); }
  function showFormErr(el, msg) { el.textContent = msg; el.classList.remove('hidden'); }
  function myUid() { return S.session().user.uid; }

  /* ================= S-11 Admin, Guru & Kod Akses ================= */
  function renderAkses() {
    var tab = 'guru';
    var tabsBox = h('div'), content = h('div');
    var root = pageWrap('Admin, Guru & Kod Akses', [tabsBox, content]);

    function draw() {
      setContent(tabsBox, tabsBar([{ id: 'guru', label: 'Guru' }, { id: 'admin', label: 'Admin' }, { id: 'kod', label: 'Kod Akses' }], tab, function (t) { tab = t; draw(); }));
      if (tab === 'guru') guruTab(content);
      else if (tab === 'admin') adminTab(content);
      else kodTab(content);
    }

    function guruTab(box) {
      setContent(box, loading());
      api('listTeachers').then(function (list) {
        var filter = '';
        var listBox = h('div');
        var aktif = list.filter(function (g) { return g.status === 'Aktif'; }).length;
        function drawList() {
          var rows = list.filter(function (g) { return !filter || g.nama.toLowerCase().indexOf(filter) >= 0; });
          rows.sort(function (a, b) { return a.nama.localeCompare(b.nama); });
          setContent(listBox, S.table([
            { label: 'Nama', key: 'nama' },
            { label: 'Status', render: function (g) { return S.statusBadge(g.status); } },
            { label: 'Tindakan', render: function (g) {
              return h('span', { class: 'actions' }, [
                btn('Ubah nama', function () { editTeacher(g); }, 'secondary'),
                btn(g.status === 'Aktif' ? 'Nyahaktifkan' : 'Aktifkan', function (ev) { toggleTeacher(g, ev.currentTarget); }, g.status === 'Aktif' ? 'danger' : 'secondary')
              ]);
            } }
          ], rows, 'Tiada guru. Tambah nama guru di atas.'));
        }
        function reload() { guruTab(box); }

        var single = h('input', { class: 'input', type: 'text', maxlength: '80', placeholder: 'Nama guru' });
        var bulk = h('textarea', { class: 'input', rows: '6', placeholder: 'Satu nama setiap baris' });
        var errS = formErr();
        var addBtn = btn('Tambah', function (ev) {
          errS.classList.add('hidden');
          if (!single.value.trim()) return showFormErr(errS, 'Sila isi nama guru.');
          S.withBusy(ev.currentTarget, 'Menambah...', function () {
            return api('saveTeacher', { nama: single.value }).then(function () { toast('Guru ditambah.'); reload(); }, function (e) { showFormErr(errS, e.message); });
          });
        });
        var bulkBtn = btn('Tambah semua', function (ev) {
          var names = bulk.value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
          if (!names.length) return toast('Sila isi sekurang-kurangnya satu nama.', true);
          S.withBusy(ev.currentTarget, 'Menambah...', function () {
            return api('saveTeacher', { names: names }).then(function (r) {
              toast(r.ditambah + ' guru ditambah' + (r.dilangkau.length ? ', ' + r.dilangkau.length + ' dilangkau (sudah wujud)' : '') + '.');
              reload();
            });
          });
        });
        var search = h('input', { class: 'input', type: 'search', placeholder: 'Cari nama guru', oninput: function (e) { filter = e.target.value.trim().toLowerCase(); drawList(); } });
        setContent(box, h('div', {}, [
          h('div', { class: 'card' }, [
            h('h2', { text: 'Tambah guru' }),
            errS,
            S.field('Nama guru', single),
            addBtn,
            h('details', { class: 'more' }, [
              h('summary', { text: 'Tambah ramai sekali gus' }),
              S.field('Senarai nama (satu setiap baris, maksimum 100)', bulk),
              bulkBtn
            ])
          ]),
          h('div', { class: 'card' }, [
            h('h2', { text: 'Senarai guru' }),
            h('p', { class: 'muted small', text: aktif + ' guru aktif daripada ' + list.length + '. Hanya guru aktif muncul pada skrin login.' }),
            S.field('Cari', search),
            listBox
          ])
        ]));
        drawList();

        function editTeacher(g) {
          var inp = h('input', { class: 'input', type: 'text', maxlength: '80', value: g.nama });
          var er = formErr();
          S.modal({ title: 'Ubah nama guru', body: h('div', {}, [er, S.field('Nama guru', inp)]), buttons: [
            { text: 'Batal', kind: 'secondary', onclick: function (c) { c(); } },
            { text: 'Simpan', onclick: function (c, b) {
              S.withBusy(b, 'Menyimpan...', function () {
                return api('saveTeacher', { guru_id: g.guru_id, nama: inp.value, status: g.status }).then(function () { c(); toast('Disimpan.'); reload(); }, function (e) { showFormErr(er, e.message); });
              });
            } }
          ] });
        }
        function toggleTeacher(g, b) {
          var to = g.status === 'Aktif' ? 'Tidak aktif' : 'Aktif';
          var msg = to === 'Tidak aktif' ? g.nama + ' tidak lagi boleh log masuk dan nama dibuang daripada senarai login. Teruskan?' : 'Aktifkan semula ' + g.nama + '?';
          S.confirmDialog(msg, { danger: to === 'Tidak aktif', confirmText: to === 'Tidak aktif' ? 'Nyahaktifkan' : 'Aktifkan' }).then(function (yes) {
            if (!yes) return;
            S.withBusy(b, '...', function () {
              return api('saveTeacher', { guru_id: g.guru_id, nama: g.nama, status: to }).then(function () { toast('Dikemas kini.'); reload(); });
            });
          });
        }
      }, function (e) { setContent(box, loadError(e, function () { guruTab(box); })); });
    }

    function adminTab(box) {
      setContent(box, loading());
      api('listUsers').then(function (list) {
        function reload() { adminTab(box); }
        var user = h('input', { class: 'input', type: 'text', maxlength: '30', autocapitalize: 'none', placeholder: 'cth gpk.satu' });
        var nama = h('input', { class: 'input', type: 'text', maxlength: '80' });
        var er = formErr();
        var addBtn = btn('Tambah admin', function (ev) {
          er.classList.add('hidden');
          if (!user.value.trim() || !nama.value.trim()) return showFormErr(er, 'Sila isi nama pengguna dan nama penuh.');
          S.withBusy(ev.currentTarget, 'Menambah...', function () {
            return api('saveUser', { username: user.value, nama: nama.value }).then(function (r) {
              S.showSecret('Admin baharu dicipta', [
                { label: 'Nama pengguna', value: r.username }, { label: 'Kata laluan sementara', value: r.temp_password }
              ], 'Beri kepada ' + r.nama + '. Beliau mesti menukar kata laluan semasa log masuk pertama. Nilai ini tidak akan dipaparkan lagi.');
              reload();
            }, function (e) { showFormErr(er, e.message); });
          });
        });
        var aktif = list.filter(function (u) { return u.status === 'Aktif'; }).length;
        setContent(box, h('div', {}, [
          h('div', { class: 'card' }, [h('h2', { text: 'Tambah admin' }), er, S.field('Nama pengguna', user, 'Huruf kecil, nombor, titik atau garis bawah (3-30 aksara).'), S.field('Nama penuh', nama), addBtn]),
          h('div', { class: 'card' }, [
            h('h2', { text: 'Senarai admin' }),
            h('p', { class: 'muted small', text: aktif + ' admin aktif. Disyorkan sekurang-kurangnya dua admin.' }),
            S.table([
              { label: 'Nama', key: 'nama' },
              { label: 'Pengguna', key: 'username' },
              { label: 'Status', render: function (u) { return S.statusBadge(u.status); } },
              { label: 'Log masuk terakhir', render: function (u) { return u.last_login || '-'; } },
              { label: 'Tindakan', render: function (u) {
                var self = u.user_id === myUid();
                return h('span', { class: 'actions' }, [
                  btn('Reset kata laluan', function (ev) {
                    S.confirmDialog('Jana kata laluan sementara baharu untuk ' + u.nama + '? Kata laluan lama tidak sah lagi.', { confirmText: 'Reset' }).then(function (yes) {
                      if (!yes) return;
                      S.withBusy(ev.target, '...', function () {
                        return api('resetPassword', { user_id: u.user_id }).then(function (r) {
                          S.showSecret('Kata laluan sementara', [{ label: r.username, value: r.temp_password }], 'Beri kepada pemilik akaun. Beliau mesti menukarnya semasa log masuk. Tidak akan dipaparkan lagi.');
                        });
                      });
                    });
                  }, 'secondary', { disabled: self, title: self ? 'Guna menu Tukar Kata Laluan' : null }),
                  btn(u.status === 'Aktif' ? 'Nyahaktifkan' : 'Aktifkan', function (ev) {
                    var to = u.status === 'Aktif' ? 'Tidak aktif' : 'Aktif';
                    S.confirmDialog((to === 'Aktif' ? 'Aktifkan semula ' : 'Nyahaktifkan ') + u.nama + '?', { danger: to === 'Tidak aktif' }).then(function (yes) {
                      if (!yes) return;
                      S.withBusy(ev.target, '...', function () {
                        return api('saveUser', { user_id: u.user_id, nama: u.nama, status: to }).then(function () { toast('Dikemas kini.'); reload(); });
                      });
                    });
                  }, u.status === 'Aktif' ? 'danger' : 'secondary', { disabled: self && u.status === 'Aktif', title: self ? 'Anda tidak boleh menyahaktifkan akaun sendiri' : null })
                ]);
              } }
            ], list)
          ])
        ]));
      }, function (e) { setContent(box, loadError(e, function () { adminTab(box); })); });
    }

    function kodTab(box) {
      var own = h('input', { class: 'input', type: 'text', autocomplete: 'off', placeholder: 'Minimum 6 aksara, tanpa ruang' });
      var er = formErr();
      setContent(box, h('div', { class: 'card' }, [
        h('h2', { text: 'Kod akses guru' }),
        h('p', { text: 'Semua guru log masuk dengan satu kod akses sekolah yang sama. Kod disimpan sebagai hash, jadi tidak boleh dilihat semula; jika terlupa, jana kod baharu.' }),
        h('div', { class: 'alert warn', text: 'Menukar kod akan menamatkan sesi SEMUA guru. Mereka perlu log masuk semula dengan kod baharu. Beritahu mereka dahulu.' }),
        h('h3', { text: 'Jana kod rawak (disyorkan)' }),
        btn('Jana kod baharu', function (ev) {
          S.confirmDialog('Jana kod akses baharu? Semua guru akan dilog keluar.', { confirmText: 'Jana kod', danger: true }).then(function (yes) {
            if (!yes) return;
            S.withBusy(ev.target, 'Menjana...', function () {
              return api('saveAccessCode', {}).then(function (r) {
                S.showSecret('Kod akses guru baharu', [{ label: 'Kod akses', value: r.kod }], 'Catat dan kongsi kepada guru. Kod ini tidak akan dipaparkan lagi.');
              });
            });
          });
        }),
        h('hr'),
        h('h3', { text: 'Atau tetapkan kod sendiri' }),
        er,
        S.field('Kod akses baharu', own),
        btn('Simpan kod', function (ev) {
          er.classList.add('hidden');
          var v = own.value.trim();
          if (v.length < 6 || /\s/.test(v)) return showFormErr(er, 'Kod akses minimum 6 aksara tanpa ruang.');
          S.confirmDialog('Tukar kod akses guru? Semua guru akan dilog keluar.', { confirmText: 'Tukar', danger: true }).then(function (yes) {
            if (!yes) return;
            S.withBusy(ev.target, 'Menyimpan...', function () {
              return api('saveAccessCode', { kod: v }).then(function () { own.value = ''; toast('Kod akses ditukar. Beritahu guru kod baharu.'); }, function (e) { showFormErr(er, e.message); });
            });
          });
        }, 'secondary')
      ]));
    }

    draw();
    return root;
  }

  /* ================= S-09 Kelas ================= */
  function renderKelas() {
    var box = h('div');
    var root = pageWrap('Kelas', [box], [btn('Tambah kelas', function () { editClass(null); })]);

    function load() {
      setContent(box, loading());
      api('listClasses').then(function (list) {
        var total = list.filter(function (c) { return c.status === 'Aktif'; }).reduce(function (a, c) { return a + c.jumlah_murid; }, 0);
        setContent(box, h('div', { class: 'card' }, [
          h('p', { class: 'muted', text: list.filter(function (c) { return c.status === 'Aktif'; }).length + ' kelas aktif, ' + total + ' murid aktif.' }),
          S.table([
            { label: 'Kelas', key: 'nama_kelas' },
            { label: 'Tahun', key: 'tahun' },
            { label: 'Guru kelas', render: function (c) { return c.guru_kelas || '-'; } },
            { label: 'Murid aktif', key: 'jumlah_murid' },
            { label: 'Status', render: function (c) { return S.statusBadge(c.status); } },
            { label: 'Tindakan', render: function (c) { return btn('Edit', function () { editClass(c); }, 'secondary'); } }
          ], list, 'Belum ada kelas. Tambah kelas atau import murid (kelas dicipta automatik).')
        ]));
      }, function (e) { setContent(box, loadError(e, load)); });
    }

    function editClass(c) {
      var nama = h('input', { class: 'input', type: 'text', maxlength: '30', value: c ? c.nama_kelas : '', placeholder: 'cth 1 Amanah' });
      var tahun = S.selectEl([{ value: '', label: 'Auto (dari nombor pada nama)' }].concat([1, 2, 3, 4, 5, 6].map(function (n) { return { value: String(n), label: 'Tahun ' + n }; })), c ? String(c.tahun) : '');
      var guru = h('input', { class: 'input', type: 'text', maxlength: '80', value: c ? c.guru_kelas : '' });
      var status = c ? S.selectEl([{ value: 'Aktif', label: 'Aktif' }, { value: 'Tidak aktif', label: 'Tidak aktif' }], c.status) : null;
      var er = formErr();
      S.modal({ title: c ? 'Edit kelas' : 'Tambah kelas', body: h('div', {}, [
        er, S.field('Nama kelas', nama, 'Mesti bermula dengan nombor tahun, contoh "1 Amanah".'), S.field('Tahun', tahun), S.field('Guru kelas (maklumat sahaja)', guru),
        status ? S.field('Status', status, 'Kelas yang masih ada murid aktif tidak boleh dinyahaktifkan.') : null
      ]), buttons: [
        { text: 'Batal', kind: 'secondary', onclick: function (close) { close(); } },
        { text: 'Simpan', onclick: function (close, b) {
          var p = { nama_kelas: nama.value, tahun: tahun.value, guru_kelas: guru.value };
          if (c) { p.class_id = c.class_id; p.status = status.value; }
          S.withBusy(b, 'Menyimpan...', function () {
            return api('saveClass', p).then(function () { close(); toast('Disimpan.'); load(); }, function (e) { showFormErr(er, e.message); });
          });
        } }
      ] });
    }
    load();
    return root;
  }

  /* ================= S-10 Murid & Import ================= */
  var state = { class_id: '', status: 'Aktif', q: '', page: 1 };

  function renderMurid() {
    var host = h('div');
    var classes = [];

    function showList() {
      var listBox = h('div'), summary = h('p', { class: 'muted' });
      var search = h('input', { class: 'input', type: 'search', placeholder: 'Cari nama murid', value: state.q });
      var timer;
      search.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(function () { state.q = search.value; state.page = 1; load(); }, 300); });
      var classSel = S.selectEl([{ value: '', label: 'Semua kelas' }], state.class_id);
      var statusSel = S.selectEl([{ value: 'Aktif', label: 'Aktif' }, { value: 'Berpindah', label: 'Berpindah' }, { value: 'Tamat', label: 'Tamat' }, { value: 'Arkib', label: 'Arkib' }, { value: 'semua', label: 'Semua status' }], state.status);
      classSel.addEventListener('change', function () { state.class_id = classSel.value; state.page = 1; load(); });
      statusSel.addEventListener('change', function () { state.status = statusSel.value; state.page = 1; load(); });

      setContent(host, pageWrap('Murid & Import', [
        h('div', { class: 'card' }, [
          h('div', { class: 'filters' }, [S.field('Kelas', classSel), S.field('Status', statusSel), S.field('Cari', search)]),
          summary, listBox
        ])
      ], [btn('Tambah murid', function () { editPupil(null); }, 'secondary'), btn('Import Excel', showImport)]));

      api('listClasses').then(function (list) {
        classes = list;
        list.forEach(function (c) { classSel.appendChild(h('option', { value: c.class_id, text: c.nama_kelas + (c.status === 'Aktif' ? '' : ' (tidak aktif)') })); });
        classSel.value = state.class_id;
        var tot = list.reduce(function (a, c) { return a + (c.status === 'Aktif' ? c.jumlah_murid : 0); }, 0);
        summary.textContent = 'Jumlah murid aktif: ' + tot + ' dalam ' + list.filter(function (c) { return c.status === 'Aktif'; }).length + ' kelas.';
      }, function () { /* ditunjuk melalui senarai */ });

      function load() {
        setContent(listBox, loading());
        api('listPupils', { class_id: state.class_id, status: state.status, q: state.q, page: state.page, limit: 25 }).then(function (r) {
          setContent(listBox, h('div', {}, [
            S.table([
              { label: 'Bil', render: function (p) { return String((r.page - 1) * r.limit + r.rows.indexOf(p) + 1); } },
              { label: 'Nama', key: 'nama' },
              { label: 'Kelas', key: 'kelas' },
              { label: 'Jantina', render: function (p) { return p.jantina || '-'; } },
              { label: 'Status', render: function (p) { return S.statusBadge(p.status); } },
              { label: 'Tindakan', render: function (p) { return btn('Edit', function () { editPupil(p); }, 'secondary'); } }
            ], r.rows, state.q || state.class_id ? 'Tiada murid sepadan.' : 'Tiada murid. Guna Import Excel untuk memuatkan senarai murid.'),
            r.total > r.limit ? S.pager(r, function (pg) { state.page = pg; load(); }) : null
          ]));
        }, function (e) { setContent(listBox, loadError(e, load)); });
      }
      load();
    }

    function editPupil(p) {
      var nama = h('input', { class: 'input', type: 'text', maxlength: '100', value: p ? p.nama : '' });
      var kelas = S.selectEl([{ value: '', label: '-- Pilih kelas --' }].concat(classes.filter(function (c) { return c.status === 'Aktif' || (p && c.class_id === p.class_id); }).map(function (c) { return { value: c.class_id, label: c.nama_kelas }; })), p ? p.class_id : state.class_id);
      var jan = S.selectEl([{ value: '', label: '-' }, { value: 'L', label: 'Lelaki (L)' }, { value: 'P', label: 'Perempuan (P)' }], p ? p.jantina : '');
      var status = p ? S.selectEl([{ value: 'Aktif', label: 'Aktif' }, { value: 'Berpindah', label: 'Berpindah' }, { value: 'Tamat', label: 'Tamat' }, { value: 'Arkib', label: 'Arkib' }], p.status) : null;
      var er = formErr();
      S.modal({ title: p ? 'Edit murid' : 'Tambah murid', body: h('div', {}, [
        er, S.field('Nama murid', nama), S.field('Kelas', kelas), S.field('Jantina', jan),
        status ? S.field('Status', status, 'Murid yang tidak "Aktif" dikeluarkan daripada senarai kehadiran. Rekod lama kekal.') : null
      ]), buttons: [
        { text: 'Batal', kind: 'secondary', onclick: function (close) { close(); } },
        { text: 'Simpan', onclick: function (close, b) {
          if (!kelas.value) return showFormErr(er, 'Sila pilih kelas.');
          var payload = { nama: nama.value, class_id: kelas.value, jantina: jan.value };
          if (p) { payload.pupil_id = p.pupil_id; payload.status = status.value; }
          var go = function () {
            return S.withBusy(b, 'Menyimpan...', function () {
              return api('savePupil', payload).then(function () { close(); toast('Disimpan.'); showList(); }, function (e) { showFormErr(er, e.message); });
            });
          };
          if (p && p.status === 'Aktif' && payload.status !== 'Aktif') {
            S.confirmDialog('Buang ' + p.nama + ' daripada senarai kehadiran (status ' + payload.status + ')?', { danger: true, confirmText: 'Buang' }).then(function (y) { if (y) go(); });
          } else go();
        } }
      ] });
    }

    /* ----- Wizard import ----- */
    function showImport() {
      var wb = null, sheets = [], parsed = null, mode = 'tambah';
      var stepBox = h('div');
      setContent(host, pageWrap('Import Murid dari Excel', [stepBox], [btn('Kembali', showList, 'secondary')]));

      function stepFile() {
        var file = h('input', { class: 'input', type: 'file', accept: '.xlsx,.xls,.csv' });
        var er = formErr();
        file.addEventListener('change', function () {
          er.classList.add('hidden');
          var f = file.files && file.files[0];
          if (!f) return;
          if (f.size > 8 * 1024 * 1024) return showFormErr(er, 'Fail terlalu besar (maksimum 8 MB).');
          setContent(stepBox, loading());
          S.loadScript('vendor/xlsx.mini.min.js').then(function () {
            return f.arrayBuffer();
          }).then(function (buf) {
            wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
            sheets = wb.SheetNames.map(function (name) {
              var rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '' });
              var d = ImportLib.detectHeader(rows);
              return { name: name, rows: rows, det: d, include: !!d, map: d ? { nama: d.map.nama, jantina: d.map.jantina, kelas: d.map.kelas } : null };
            });
            stepMap();
          }).catch(function (e) { setContent(stepBox, h('div', {}, [h('div', { class: 'alert err', text: 'Fail tidak dapat dibaca: ' + e.message }), btn('Cuba fail lain', stepFile)])); });
        });
        setContent(stepBox, h('div', { class: 'card' }, [
          h('h2', { text: '1. Pilih fail' }),
          h('p', { text: 'Fail Excel (.xlsx) atau CSV dengan lajur nama murid, jantina dan kelas. Lajur BIL diabaikan. Fail boleh mengandungi beberapa helaian (contoh satu helaian setiap tahun).' }),
          h('div', { class: 'alert info', text: 'Jika senarai murid anda dalam beberapa fail (cth Tahap 1 dan Tahap 2), import setiap fail dengan mod "Tambah". Mod "Ganti semua" memadam senarai aktif sedia ada, gunakannya hanya sekali untuk awal tahun baharu.' }),
          er, S.field('Fail Excel / CSV', file)
        ]));
      }

      function colSelect(sh, key, required) {
        var opts = [{ value: '-1', label: required ? '-- pilih lajur --' : '(tiada)' }].concat(sh.det.headers.map(function (hd, i) { return { value: String(i), label: (hd || '(lajur ' + (i + 1) + ')') }; }));
        var sel = S.selectEl(opts, String(sh.map[key]));
        sel.addEventListener('change', function () { sh.map[key] = parseInt(sel.value, 10); recompute(); });
        return sel;
      }

      var summaryBox = h('div');
      function recompute() {
        var items = [];
        sheets.forEach(function (sh) {
          if (!sh.include || !sh.det || sh.map.nama < 0) return;
          items = items.concat(ImportLib.extract(sh.rows, sh.det.headerRow, sh.map, sh.name));
        });
        parsed = ImportLib.validate(items);
        var counts = ImportLib.classCounts(parsed.valid);
        var tooMany = parsed.valid.length > 1500;
        var go = btn('Semak dengan pelayan', stepCheck, null, { disabled: !parsed.valid.length || tooMany });
        setContent(summaryBox, h('div', { class: 'card' }, [
          h('h2', { text: '3. Pratonton' }),
          h('p', {}, [h('b', { text: String(parsed.valid.length) }), ' baris sah, ', h('b', { text: String(parsed.errors.length) }), ' ralat, ', h('b', { text: String(parsed.duplicates.length) }), ' duplikat dalam fail (dilangkau), ', h('b', { text: String(counts.length) }), ' kelas.']),
          tooMany ? h('div', { class: 'alert err', text: 'Melebihi had 1500 baris sekali import. Asingkan fail.' }) : null,
          (parsed.errors.length || parsed.duplicates.length) ? h('details', { class: 'more' }, [
            h('summary', { text: 'Lihat ralat dan duplikat' }),
            h('ul', { class: 'errlist' }, parsed.errors.slice(0, 50).map(function (e) { return h('li', { text: e.loc + ': ' + e.msg }); })
              .concat(parsed.duplicates.slice(0, 50).map(function (e) { return h('li', { text: e.loc + ': ' + e.msg }); })))
          ]) : null,
          counts.length ? S.table([{ label: 'Kelas', key: 'kelas' }, { label: 'Bilangan murid', key: 'jumlah' }], counts) : null,
          h('div', { class: 'field' }, [h('label', { text: 'Mod import' }),
            h('label', { class: 'radio' }, [h('input', { type: 'radio', name: 'mode', value: 'tambah', checked: mode === 'tambah', onchange: function () { mode = 'tambah'; } }), ' Tambah murid baharu (murid sedia ada dikekalkan, duplikat dilangkau)']),
            h('label', { class: 'radio' }, [h('input', { type: 'radio', name: 'mode', value: 'ganti', checked: mode === 'ganti', onchange: function () { mode = 'ganti'; } }), ' Ganti semua (tahun baharu: semua murid aktif sedia ada diarkib dahulu)'])
          ]),
          go
        ]));
      }

      function stepMap() {
        var rows = sheets.map(function (sh) {
          if (!sh.det) return h('div', { class: 'card sheetcard' }, [h('b', { text: sh.name }), h('div', { class: 'alert warn', text: 'Lajur nama murid tidak dikenali (cari tajuk "NAMA MURID" atau "NAMA"). Helaian ini dilangkau.' })]);
          var chk = h('input', { type: 'checkbox', checked: sh.include, onchange: function () { sh.include = chk.checked; recompute(); } });
          var dataRows = sh.rows.length - sh.det.headerRow - 1;
          return h('div', { class: 'card sheetcard' }, [
            h('label', { class: 'radio' }, [chk, ' ', h('b', { text: sh.name }), h('span', { class: 'muted', text: ' (' + dataRows + ' baris)' })]),
            sh.det.suggestedKelas ? h('div', { class: 'alert info', text: 'Lajur kelas dicadangkan secara automatik daripada lajur "' + (sh.det.headers[sh.map.kelas] || '') + '". Sila sahkan.' }) : null,
            h('div', { class: 'filters' }, [S.field('Nama murid', colSelect(sh, 'nama', true)), S.field('Jantina', colSelect(sh, 'jantina', false)), S.field('Kelas', colSelect(sh, 'kelas', true))])
          ]);
        });
        setContent(stepBox, h('div', {}, [
          h('div', { class: 'card' }, [h('h2', { text: '2. Semak pemetaan lajur' }), h('p', { class: 'muted', text: 'Sistem mengesan lajur secara automatik. Betulkan jika perlu dan nyahtanda helaian yang tidak mahu diimport.' }), btn('Tukar fail', stepFile, 'secondary')]),
          h('div', {}, rows), summaryBox
        ]));
        recompute();
      }

      function toBatches(valid) {
        var out = [];
        for (var i = 0; i < valid.length; i += 300) out.push(valid.slice(i, i + 300).map(function (v) { return { nama: v.nama, kelas: v.kelas, jantina: v.jantina }; }));
        return out;
      }

      var dryResult = null;
      function stepCheck() {
        var batches = toBatches(parsed.valid);
        var prog = h('p', { class: 'muted', text: 'Menyemak dengan pelayan (0/' + batches.length + ')...' });
        setContent(stepBox, h('div', { class: 'card' }, [h('h2', { text: 'Menyemak...' }), prog]));
        var agg = { ditambah: 0, duplikat: 0, ralat: [], kelas_baharu: [], diarkib: 0 };
        var i = 0;
        (function next() {
          if (i >= batches.length) { dryResult = agg; return stepConfirm(batches); }
          api('importPupils', { rows: batches[i], mode: mode, first: i === 0, dry_run: true }).then(function (r) {
            agg.ditambah += r.ditambah; agg.duplikat += r.duplikat; agg.diarkib += r.diarkib;
            r.ralat.forEach(function (x) { agg.ralat.push({ index: i * 300 + x.index, msg: x.msg }); });
            r.kelas_baharu.forEach(function (k) { if (agg.kelas_baharu.indexOf(k) < 0) agg.kelas_baharu.push(k); });
            i++; prog.textContent = 'Menyemak dengan pelayan (' + i + '/' + batches.length + ')...'; next();
          }, function (e) {
            setContent(stepBox, h('div', {}, [h('div', { class: 'alert err', text: 'Semakan gagal: ' + e.message }), btn('Kembali', stepMap, 'secondary')]));
          });
        })();
      }

      function stepConfirm(batches) {
        var go = btn('Import sekarang', function () {
          var msg = mode === 'ganti'
            ? 'AMARAN: ' + dryResult.diarkib + ' murid aktif sedia ada akan DIARKIB, kemudian ' + dryResult.ditambah + ' murid dimuatkan. Teruskan?'
            : dryResult.ditambah + ' murid akan ditambah. Teruskan?';
          S.confirmDialog(msg, { danger: mode === 'ganti', confirmText: 'Import' }).then(function (y) { if (y) stepRun(batches); });
        });
        setContent(stepBox, h('div', {}, [
          h('div', { class: 'card' }, [
            h('h2', { text: '4. Sedia untuk import' }),
            h('p', { class: 'muted', text: 'Mod: ' + (mode === 'ganti' ? 'Ganti semua' : 'Tambah murid baharu') }),
            h('dl', { class: 'info' }, [
              h('dt', { text: 'Akan ditambah' }), h('dd', { text: String(dryResult.ditambah) }),
              h('dt', { text: 'Sudah wujud (dilangkau)' }), h('dd', { text: String(dryResult.duplikat) }),
              h('dt', { text: 'Ditolak pelayan' }), h('dd', { text: String(dryResult.ralat.length) }),
              h('dt', { text: 'Kelas baharu' }), h('dd', { text: dryResult.kelas_baharu.length ? dryResult.kelas_baharu.join(', ') : '-' }),
              mode === 'ganti' ? h('dt', { text: 'Akan diarkib' }) : null, mode === 'ganti' ? h('dd', { text: String(dryResult.diarkib) }) : null
            ]),
            dryResult.ralat.length ? h('div', { class: 'alert warn', text: dryResult.ralat.length + ' baris ditolak pelayan dan tidak akan diimport.' }) : null,
            h('div', { class: 'actions' }, [btn('Kembali', stepMap, 'secondary'), go])
          ])
        ]));
      }

      function stepRun(batches) {
        var done = { ditambah: 0, duplikat: 0, ralat: 0, kelas_baharu: [], diarkib: 0 };
        var i = 0;
        var bar = h('div', { class: 'bar' }, [h('span')]);
        var label = h('p', { class: 'muted' });
        var errBox = h('div');
        function paint() { bar.firstChild.style.width = Math.round(i / batches.length * 100) + '%'; label.textContent = 'Kelompok ' + i + ' / ' + batches.length + ' selesai. Jangan tutup halaman ini.'; }
        setContent(stepBox, h('div', { class: 'card' }, [h('h2', { text: 'Mengimport...' }), bar, label, errBox]));
        paint();
        (function next() {
          if (i >= batches.length) return stepDone(done);
          api('importPupils', { rows: batches[i], mode: mode, first: i === 0 }).then(function (r) {
            done.ditambah += r.ditambah; done.duplikat += r.duplikat; done.ralat += r.ralat.length; done.diarkib += r.diarkib;
            r.kelas_baharu.forEach(function (k) { if (done.kelas_baharu.indexOf(k) < 0) done.kelas_baharu.push(k); });
            i++; paint(); next();
          }, function (e) {
            setContent(errBox, h('div', {}, [
              h('div', { class: 'alert err', text: 'Kelompok ' + (i + 1) + ' gagal: ' + e.message + '. ' + i + ' kelompok sebelum ini sudah disimpan. Tekan "Sambung" untuk cuba semula (murid yang sudah ada dilangkau, tiada pendua).' }),
              btn('Sambung', function () { errBox.textContent = ''; next(); })
            ]));
          });
        })();
      }

      function stepDone(done) {
        setContent(stepBox, h('div', { class: 'card' }, [
          h('h2', { text: 'Import selesai' }),
          h('div', { class: 'alert ok', text: done.ditambah + ' murid berjaya ditambah.' }),
          h('dl', { class: 'info' }, [
            h('dt', { text: 'Dilangkau (sudah wujud)' }), h('dd', { text: String(done.duplikat) }),
            h('dt', { text: 'Ditolak' }), h('dd', { text: String(done.ralat) }),
            h('dt', { text: 'Kelas dicipta' }), h('dd', { text: done.kelas_baharu.length ? done.kelas_baharu.join(', ') : '-' }),
            done.diarkib ? h('dt', { text: 'Diarkib' }) : null, done.diarkib ? h('dd', { text: String(done.diarkib) }) : null
          ]),
          h('p', { class: 'muted', text: 'Semak bilangan murid setiap kelas pada menu Kelas.' }),
          h('div', { class: 'actions' }, [btn('Import fail lain', function () { stepFile(); }, 'secondary'), btn('Lihat senarai murid', function () { state.page = 1; showList(); })])
        ]));
      }

      stepFile();
    }

    // Kelas diperlukan untuk dropdown "Tambah murid"; muat dahulu kemudian papar senarai.
    api('listClasses').then(function (l) { classes = l; showList(); }, function () { showList(); });
    setContent(host, loading());
    return host;
  }

  /* ================= S-12 Tetapan & Hari Cuti ================= */
  var HARI = [[1, 'Isnin'], [2, 'Selasa'], [3, 'Rabu'], [4, 'Khamis'], [5, 'Jumaat'], [6, 'Sabtu'], [7, 'Ahad']];

  function renderTetapan() {
    var box = h('div');
    function load() {
      setContent(box, loading());
      api('getSettings').then(function (s) { draw(s); }, function (e) { setContent(box, loadError(e, load)); });
    }
    function draw(s) {
      var tahun = h('input', { class: 'input', type: 'text', inputmode: 'numeric', maxlength: '4', value: s.tahun_akademik });
      var skolah = h('input', { class: 'input', type: 'text', maxlength: '100', value: s.nama_sekolah });
      var checks = HARI.map(function (d) { return h('input', { type: 'checkbox', value: String(d[0]), checked: s.hari_sekolah.indexOf(d[0]) >= 0 }); });
      var er = formErr();

      var mula = h('input', { class: 'input', type: 'date' });
      var hingga = h('input', { class: 'input', type: 'date' });
      var ket = h('input', { class: 'input', type: 'text', maxlength: '100', placeholder: 'cth Cuti Hari Deepavali' });
      var jenis = S.selectEl([{ value: 'Cuti Umum', label: 'Cuti Umum' }, { value: 'Cuti Sekolah', label: 'Cuti Sekolah' }, { value: 'Lain', label: 'Lain' }], 'Cuti Umum');
      var er2 = formErr();

      setContent(box, h('div', {}, [
        h('div', { class: 'card' }, [
          h('h2', { text: 'Tetapan sekolah' }), er,
          S.field('Nama sekolah', skolah),
          S.field('Tahun akademik', tahun, 'Dipakai untuk murid yang diimport/ditambah.'),
          h('div', { class: 'field' }, [h('label', { text: 'Hari sekolah' }), h('div', { class: 'daychecks' }, HARI.map(function (d, i) { return h('label', { class: 'radio' }, [checks[i], ' ' + d[1]]); }))]),
          btn('Simpan tetapan', function (ev) {
            er.classList.add('hidden');
            var hari = checks.filter(function (c) { return c.checked; }).map(function (c) { return parseInt(c.value, 10); });
            S.withBusy(ev.target, 'Menyimpan...', function () {
              return api('saveSettings', { nama_sekolah: skolah.value, tahun_akademik: tahun.value, hari_sekolah: hari }).then(function () { toast('Tetapan disimpan.'); }, function (e) { showFormErr(er, e.message); });
            });
          })
        ]),
        h('div', { class: 'card' }, [
          h('h2', { text: 'Tambah hari cuti' }),
          h('p', { class: 'muted small', text: 'Pada hari cuti, kelas tidak dikira "belum key in" di Dashboard. Isi "Hingga" untuk cuti beberapa hari (maksimum 60 hari sekali).' }),
          er2,
          h('div', { class: 'filters' }, [S.field('Tarikh mula', mula), S.field('Hingga (pilihan)', hingga)]),
          S.field('Keterangan', ket), S.field('Jenis', jenis),
          btn('Tambah cuti', function (ev) {
            er2.classList.add('hidden');
            if (!mula.value) return showFormErr(er2, 'Sila pilih tarikh mula.');
            if (!ket.value.trim()) return showFormErr(er2, 'Sila isi keterangan.');
            S.withBusy(ev.target, 'Menambah...', function () {
              return api('saveHoliday', { tarikh: mula.value, hingga: hingga.value || undefined, keterangan: ket.value, jenis: jenis.value }).then(function (r) { toast('Hari cuti disimpan.'); draw(r); }, function (e) { showFormErr(er2, e.message); });
            });
          })
        ]),
        h('div', { class: 'card' }, [
          h('h2', { text: 'Senarai hari cuti' }),
          S.table([
            { label: 'Tarikh', render: function (x) { return S.fmtDate(x.tarikh); } },
            { label: 'Keterangan', key: 'keterangan' },
            { label: 'Jenis', key: 'jenis' },
            { label: 'Tindakan', render: function (x) {
              return btn('Padam', function (ev) {
                S.confirmDialog('Padam hari cuti ' + S.fmtDate(x.tarikh) + '?', { danger: true, confirmText: 'Padam' }).then(function (y) {
                  if (!y) return;
                  S.withBusy(ev.target, '...', function () { return api('deleteHoliday', { tarikh: x.tarikh }).then(function (r) { toast('Dipadam.'); draw(r); }); });
                });
              }, 'danger');
            } }
          ], s.holidays, 'Belum ada hari cuti.')
        ])
      ]));
    }
    load();
    return pageWrap('Tetapan & Hari Cuti', [box]);
  }

  /* ================= S-13 Log Aktiviti ================= */
  var AKSI = ['LOGIN', 'LOGIN_GAGAL', 'TUKAR_KATA_LALUAN', 'SAVE_USER', 'RESET_KATA_LALUAN', 'SAVE_GURU', 'TUKAR_KOD_AKSES', 'SAVE_KELAS', 'SAVE_MURID', 'IMPORT_MURID', 'SAVE_TETAPAN', 'SAVE_CUTI', 'PADAM_CUTI', 'HANTAR_KEHADIRAN', 'EDIT_KEHADIRAN', 'SETUP'];

  function renderLog() {
    var st = { aksi: '', page: 1 };
    var box = h('div');
    var sel = S.selectEl([{ value: '', label: 'Semua aktiviti' }].concat(AKSI.map(function (a) { return { value: a, label: a }; })), '');
    sel.addEventListener('change', function () { st.aksi = sel.value; st.page = 1; load(); });
    function load() {
      setContent(box, loading());
      api('listAudit', { aksi: st.aksi, page: st.page, limit: 25 }).then(function (r) {
        setContent(box, h('div', {}, [
          S.table([
            { label: 'Masa', key: 'ts' },
            { label: 'Pelaku', render: function (x) { return x.nama || x.user_id; } },
            { label: 'Aktiviti', key: 'aksi' },
            { label: 'Objek', render: function (x) { return x.objek || '-'; } },
            { label: 'Butiran', render: function (x) { return x.butiran || '-'; } }
          ], r.rows, 'Tiada rekod.'),
          r.total > r.limit ? S.pager(r, function (pg) { st.page = pg; load(); }) : null
        ]));
      }, function (e) { setContent(box, loadError(e, load)); });
    }
    load();
    return pageWrap('Log Aktiviti', [h('div', { class: 'card' }, [h('div', { class: 'filters' }, [S.field('Tapis', sel)]), box])], [btn('Muat semula', load, 'secondary')]);
  }

  S.ROUTES['/akses'].render = renderAkses;
  S.ROUTES['/urus-kelas'].render = renderKelas;
  S.ROUTES['/murid'].render = renderMurid;
  S.ROUTES['/tetapan'].render = renderTetapan;
  S.ROUTES['/log'].render = renderLog;
})();
