/**
 * js/code128.js - Encoder barcode Code 128 buatan sendiri (tanpa CDN, tanpa internet), dipakai AZQIA Price Label.
 * Mendukung set B (ASCII 32-126) dan set C (pasangan angka) dengan pemilihan otomatis agar barcode angka lebih pendek.
 * encode(teks) -> { modules: [lebar bar, lebar spasi, ...] mulai dari BAR, total: jumlah modul } ; draw() menggambar bar utuh per modul (tajam di thermal).
 * Diuji dengan pembaca barcode OpenCV (docs/11-testing/tools/t_code128.py).
 */
(function (root) {
  var PAT = ['212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
    '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
    '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
    '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
    '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
    '114131', '311141', '411131', '211412', '211214', '211232', '2331112'];
  var START_B = 104, START_C = 105, CODE_B = 100, CODE_C = 99, STOP = 106;

  function isDigit(c) { return c >= 48 && c <= 57; }
  function digitRun(s, i) { var n = 0; while (i + n < s.length && isDigit(s.charCodeAt(i + n))) n++; return n; }

  /** Teks valid untuk Code 128 versi ini: 1-30 karakter ASCII cetak (32-126). */
  function isValid(text) { return typeof text === 'string' && /^[\x20-\x7E]{1,30}$/.test(text); }

  function codes(text) {
    if (!isValid(text)) throw new Error('Teks tidak dapat dibuat menjadi Code 128');
    var out = [], i = 0, mode;
    var run0 = digitRun(text, 0);
    // set C bila seluruh teks angka genap, atau diawali >= 4 angka
    if (run0 === text.length && run0 >= 2 && run0 % 2 === 0) mode = 'C';
    else if (run0 >= 4) mode = 'C';
    else mode = 'B';
    out.push(mode === 'C' ? START_C : START_B);
    while (i < text.length) {
      if (mode === 'C') {
        var run = digitRun(text, i);
        if (run >= 2) { out.push(parseInt(text.substr(i, 2), 10)); i += 2; continue; }
        out.push(CODE_B); mode = 'B'; continue;
      }
      var r = digitRun(text, i);
      // pindah ke C untuk deretan angka panjang (>=6 di tengah, >=4 di akhir teks)
      if (r >= 6 || (r >= 4 && i + r === text.length)) {
        if (r % 2 === 1) { out.push(text.charCodeAt(i) - 32); i++; }
        out.push(CODE_C); mode = 'C'; continue;
      }
      out.push(text.charCodeAt(i) - 32); i++;
    }
    var sum = out[0];
    for (var k = 1; k < out.length; k++) sum += out[k] * k;
    out.push(sum % 103);
    out.push(STOP);
    return out;
  }

  function encode(text) {
    var cs = codes(text), mods = [], total = 0;
    cs.forEach(function (c) { PAT[c].split('').forEach(function (d) { var n = +d; mods.push(n); total += n; }); });
    return { modules: mods, total: total, codes: cs };
  }

  /** Lebar total (titik) termasuk quiet zone 10 modul di kiri-kanan. */
  function widthDots(text, moduleDots, quietModules) {
    return (encode(text).total + 2 * (quietModules === undefined ? 10 : quietModules)) * moduleDots;
  }

  /** Gambar bar hitam (tanpa teks) pada ctx mulai x (setelah quiet zone dihitung pemanggil). Mengembalikan lebar bar dalam titik. */
  function draw(ctx, text, x, y, moduleDots, heightDots) {
    var e = encode(text), cx = x, bar = true;
    ctx.fillStyle = '#000';
    for (var i = 0; i < e.modules.length; i++) {
      var w = e.modules[i] * moduleDots;
      if (bar) ctx.fillRect(cx, y, w, heightDots);
      cx += w; bar = !bar;
    }
    return cx - x;
  }

  var api = { encode: encode, draw: draw, isValid: isValid, widthDots: widthDots, codes: codes };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Code128 = api;
})(typeof window !== 'undefined' ? window : this);
