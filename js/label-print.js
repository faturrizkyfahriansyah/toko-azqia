/**
 * js/label-print.js - AZQIA PRICE LABEL: menyusun pekerjaan cetak (ESC/POS raster + dokumen browser) dari data label backend dan mengirimnya lewat
 * PrinterManager yang SUDAH ADA (aplikasi Bluetooth / Serial / Local Bridge / Browser). Tidak membuat jalur printer baru. Label mengikuti LEBAR struk (tinggi menyesuaikan isi), tidak diputar.
 *
 * KEJUJURAN STATUS: send() hanya tahu bahwa data TERKIRIM ke printer atau dialog cetak browser TERBUKA. Tidak ada yang bisa membuktikan label benar-benar keluar
 * dan terbaca; karena itu "tercetak" hanya boleh ditandai oleh pengguna setelah melihat hasilnya.
 */
window.LabelPrint = (function () {
  var PREFS_KEY = 'azqia_label_prefs';
  var BATCH = 10;                                   // label per kiriman di aplikasi: kemajuan terlihat, penyangga printer murah tidak kewalahan
  var GAP_DOTS = 16, END_DOTS = 48;                 // jarak antar label (2 mm) dan sisa kertas di akhir untuk disobek (6 mm)

  function dots() { return window.ReceiptBuilder.printDots(window.ReceiptBuilder.getReceiptSettings()); }
  function inApp() { return !!(window.PrinterNativeAdapter && window.PrinterNativeAdapter.isAvailable()); }
  function loadPrefs() { try { return JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function savePrefs(p) { try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch (e) {} }

  function feed(n) { return new Uint8Array([0x1B, 0x4A, n]); }
  function concat(chunks) {
    var len = 0, i, o, off = 0; chunks.forEach(function (c) { len += c.length; });
    o = new Uint8Array(len); for (i = 0; i < chunks.length; i++) { o.set(chunks[i], off); off += chunks[i].length; } return o;
  }

  /**
   * labels: array dari backend (tanpa yang blocked). opts: {template, barcode, cutLine, brand, calibration}.
   * Lebar gambar = lebar cetak printer (384 titik = 58 mm, 576 = 80 mm), tinggi mengikuti isi. Satu canvas per produk (qty hanya mengulang byte).
   */
  function build(labels, opts) {
    opts = opts || {}; var d = dots(), parts = [], warnings = [], total = 0;
    labels.forEach(function (lb) {
      var r = opts.calibration ? window.LabelRender.renderCalibration({ dots: d }) : window.LabelRender.renderLabel(lb, { template: opts.template, barcode: opts.barcode, cutLine: opts.cutLine, brand: opts.brand, dots: d });
      var raster = window.ReceiptBuilder.canvasToEscPosRaster(r.canvas, d);
      var name = lb.product_name || 'Label uji';
      if (r.meta.nameTruncated) warnings.push(name + ': nama terlalu panjang, dipotong dengan "..." pada label.');
      if (r.meta.barcode === 'small') warnings.push(name + ': barcode panjang dicetak dengan modul 1 titik (kecil); uji pindai dulu.');
      if (r.meta.barcode === 'skipped' && (opts.barcode || opts.template === 'BARCODE')) warnings.push(name + ': barcode tidak muat/tidak valid sehingga tidak dicetak.');
      parts.push({ label: lb, qty: lb.qty || 1, raster: raster, dataUrl: r.canvas.toDataURL('image/png'), meta: r.meta, height: r.canvas.height });
      total += lb.qty || 1;
    });
    var paperMm = d >= 576 ? 80 : 58;
    var flat = []; parts.forEach(function (p) { for (var i = 0; i < p.qty; i++) flat.push(p); });
    var job = { parts: parts, flat: flat, total: total, dots: d, paperMm: paperMm, imgMm: d / window.LabelRender.DPMM, warnings: warnings, opts: opts };
    job.dataFor = function (start, count) {
      var chunks = [new Uint8Array([0x1B, 0x40])], slice = flat.slice(start, start + count), imgs = [];
      slice.forEach(function (p) { chunks.push(p.raster); chunks.push(feed(GAP_DOTS)); imgs.push(p.dataUrl); });
      chunks.push(feed(END_DOTS));
      return { __raw: concat(chunks), __labelDoc: { paperMm: paperMm, imgMm: job.imgMm, images: imgs }, sale_number: 'LABEL' };
    };
    return job;
  }

  /**
   * Kirim lewat PrinterManager. PENTING: dipanggil LANGSUNG dari klik tombol (tanpa await sebelumnya) supaya jendela cetak browser tidak diblokir.
   * Resolve {adapter, sent, total}; reject dengan galat (properti .sent = jumlah label yang SUDAH terkirim sebelum gagal).
   */
  function send(job, onProgress, startAt) {
    startAt = startAt || 0;
    var PM = window.PrinterManager;
    function adapterUsed() { var h = PM.getJobHistory(); return h.length ? h[0].adapterId : ''; }
    if (!inApp()) {
      return PM.print(job.dataFor(startAt, job.total - startAt)).then(function () { if (onProgress) onProgress(job.total, job.total); return { adapter: adapterUsed(), sent: job.total, total: job.total }; })
        .catch(function (e) { e.sent = startAt; throw e; });
    }
    var sent = startAt;
    function next() {
      if (sent >= job.total) return Promise.resolve({ adapter: 'native', sent: sent, total: job.total });
      var n = Math.min(BATCH, job.total - sent);
      return PM.print(job.dataFor(sent, n)).then(function () { sent += n; if (onProgress) onProgress(sent, job.total); return next(); })
        .catch(function (e) { e.sent = sent; throw e; });
    }
    return next();
  }

  return { build: build, send: send, dots: dots, inApp: inApp, loadPrefs: loadPrefs, savePrefs: savePrefs, BATCH: BATCH };
})();
