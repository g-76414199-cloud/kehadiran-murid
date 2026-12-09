/* Logik import murid yang bebas DOM: kesan lajur, ekstrak baris, semak dalam fail.
   Dipakai oleh skrin Murid & Import (pelayar) dan ujian (Node). */
(function (root) {
  'use strict';

  var ALIAS = {
    nama: ['NAMAMURID', 'NAMA', 'NAMAPENUH', 'NAMAPELAJAR', 'NAMAMURIDPENUH'],
    jantina: ['JANTINA', 'JAN', 'JANT', 'JNT', 'GENDER', 'LP'],
    kelas: ['KELAS', 'NAMAKELAS', 'CLASS']
  };

  function norm(v) { return String(v == null ? '' : v).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function text(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }
  function keyName(s) { return text(s).toLowerCase(); }

  // Cari baris tajuk dalam 10 baris pertama (baris yang mengandungi lajur nama).
  function detectHeader(rows) {
    for (var r = 0; r < Math.min(rows.length, 10); r++) {
      var cols = (rows[r] || []).map(norm);
      var iNama = -1;
      cols.forEach(function (c, i) { if (iNama < 0 && ALIAS.nama.indexOf(c) >= 0) iNama = i; });
      if (iNama < 0) continue;
      var map = { nama: iNama, jantina: -1, kelas: -1 };
      cols.forEach(function (c, i) {
        if (map.jantina < 0 && ALIAS.jantina.indexOf(c) >= 0) map.jantina = i;
        if (map.kelas < 0 && ALIAS.kelas.indexOf(c) >= 0) map.kelas = i;
      });
      var suggested = false;
      if (map.kelas < 0) {
        var guess = suggestKelas(rows, r, cols, map);
        if (guess >= 0) { map.kelas = guess; suggested = true; }
      }
      return { headerRow: r, map: map, suggestedKelas: suggested, headers: (rows[r] || []).map(text) };
    }
    return null;
  }

  // Jika tiada lajur KELAS, cadang lajur lain yang nilainya kelihatan seperti nama kelas ("1 Jati").
  function suggestKelas(rows, headerRow, cols, map) {
    var best = -1, bestRatio = 0.8;
    var data = rows.slice(headerRow + 1).filter(function (r) { return r && r.some(function (c) { return text(c) !== ''; }); });
    if (!data.length) return -1;
    cols.forEach(function (c, i) {
      if (i === map.nama || i === map.jantina || c === 'BIL') return;
      var hit = 0;
      data.forEach(function (r) { if (/^[1-6]\s*\S+/.test(text(r[i]))) hit++; });
      var ratio = hit / data.length;
      if (ratio >= bestRatio) { best = i; bestRatio = ratio; }
    });
    return best;
  }

  // Ambil baris data mengikut pemetaan. Baris kosong sepenuhnya dilangkau.
  function extract(rows, headerRow, map, sheetName) {
    var out = [];
    for (var r = headerRow + 1; r < rows.length; r++) {
      var row = rows[r] || [];
      if (!row.some(function (c) { return text(c) !== ''; })) continue;
      out.push({
        sheet: sheetName || '', rowNo: r + 1,
        nama: text(row[map.nama]),
        kelas: map.kelas >= 0 ? text(row[map.kelas]) : '',
        jantina: map.jantina >= 0 ? text(row[map.jantina]) : ''
      });
    }
    return out;
  }

  // Semakan dalam fail: nama/kelas kosong dan duplikat (nama + kelas).
  function validate(items) {
    var seen = {}, valid = [], errors = [], dups = [];
    items.forEach(function (it) {
      var loc = (it.sheet ? it.sheet + ', ' : '') + 'baris ' + it.rowNo;
      if (!it.nama) return errors.push({ loc: loc, msg: 'Nama kosong', item: it });
      if (it.nama.length > 100) return errors.push({ loc: loc, msg: 'Nama melebihi 100 aksara', item: it });
      if (!it.kelas) return errors.push({ loc: loc, msg: 'Kelas kosong', item: it });
      if (!/^[1-6]/.test(it.kelas)) return errors.push({ loc: loc, msg: 'Kelas "' + it.kelas + '" tidak bermula dengan nombor tahun 1-6', item: it });
      var k = keyName(it.nama) + '|' + keyName(it.kelas);
      if (seen[k]) return dups.push({ loc: loc, msg: 'Duplikat: ' + it.nama + ' (' + it.kelas + ')', item: it });
      seen[k] = true;
      valid.push(it);
    });
    return { valid: valid, errors: errors, duplicates: dups };
  }

  function classCounts(valid) {
    var c = {}, names = {};
    valid.forEach(function (v) { var k = keyName(v.kelas); c[k] = (c[k] || 0) + 1; if (!names[k]) names[k] = v.kelas; });
    return Object.keys(c).sort().map(function (k) { return { kelas: names[k], jumlah: c[k] }; });
  }

  var api = { detectHeader: detectHeader, extract: extract, validate: validate, classCounts: classCounts, norm: norm };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ImportLib = api;
})(typeof window !== 'undefined' ? window : this);
