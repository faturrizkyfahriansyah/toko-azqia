/**
 * js/printer/receiptBuilder.js
 * Mengubah receiptData (dari backend 51_Printer.gs buildReceiptData) menjadi:
 *  - baris teks polos 32 kolom (kertas 58mm) untuk thermal
 *  - HTML untuk preview/fallback browser print
 * Format mengikuti Bagian 11 Master Specification PERSIS (header toko+alamat, No/Tanggal/Kasir,
 * item, TOTAL menonjol, blok pembayaran per metode termasuk Mixed, footer tanpa nama developer).
 * Tidak tahu apa pun soal printer fisik - itu tugas adapter (thermalAdapter.js / browserAdapter.js).
 */
window.ReceiptBuilder = (function () {
  var WIDTH = 32;

  // ================================================================================
  // PENGATURAN STRUK (bisa diubah di Pengaturan -> Printer -> Pengaturan Struk, tanpa
  // perlu ubah kode). Dibuat karena hasil cetak fisik ke RPP02N menunjukkan baris teks
  // menempel tanpa jeda (mis. nomor transaksi langsung nempel ke tanggal) - indikasi kuat
  // printer/driver ini butuh CRLF, bukan LF saja, untuk pindah baris. Sengaja dibuat bisa
  // diatur (bukan ditebak sekali lalu di-hardcode) supaya bisa diuji coba sampai pas.
  // ================================================================================
  var SETTINGS_KEY = 'azqia_receipt_settings';
  var DEFAULT_RECEIPT_SETTINGS = {
    lineEnding: 'CRLF',   // 'LF' atau 'CRLF' - akhir baris yang dikirim ke printer (ESC/POS)
    charWidth: 32,        // karakter per baris untuk mode teks ESC/POS normal (Font A)
    condensedWidth: 42,   // karakter per baris untuk teks kecil/rapat (Font B)
    feedLines: 4,         // jumlah baris feed kosong di akhir sebelum dirobek manual
    // --- Bagian Logo ---
    logoShow: true,
    logoSize: 'medium',   // 'small' (150px) / 'medium' (200px) / 'large' (260px) - lebar raster sebelum dikirim
    // --- Bagian Header (nama toko, tagline, alamat) ---
    headerShowTagline: true,
    headerShowAddress: true,
    headerFontSize: 'condensed', // 'normal' atau 'condensed' (font kecil bawaan printer)
    // --- Bagian Info Transaksi (No./Tanggal/Kasir) ---
    infoShowCashier: true,
    infoFontSize: 'normal',
    // --- Bagian Footer (ucapan terima kasih, nama toko, copyright) ---
    footerShowThanks: true,
    footerShowStoreName: true,
    footerShowCopyright: true,
    footerFontSize: 'condensed'
  };
  function getReceiptSettings() {
    try {
      var raw = localStorage.getItem(SETTINGS_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      var out = {};
      for (var k in DEFAULT_RECEIPT_SETTINGS) out[k] = (parsed[k] !== undefined) ? parsed[k] : DEFAULT_RECEIPT_SETTINGS[k];
      return out;
    } catch (e) { return Object.assign({}, DEFAULT_RECEIPT_SETTINGS); }
  }
  function setReceiptSettings(patch) {
    var updated = Object.assign({}, getReceiptSettings(), patch);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(updated));
    return updated;
  }

  function padCenter(text) {
    text = String(text);
    if (text.length >= WIDTH) return text.substring(0, WIDTH);
    var left = Math.floor((WIDTH - text.length) / 2);
    return ' '.repeat(left) + text;
  }
  function line(char) { return (char || '-').repeat(WIDTH); }
  function twoCol(left, right) {
    left = String(left); right = String(right);
    var space = WIDTH - left.length - right.length;
    if (space < 1) { left = left.substring(0, WIDTH - right.length - 1); space = 1; }
    return left + ' '.repeat(space) + right;
  }
  function wrap(text, width) {
    text = String(text);
    var out = [];
    while (text.length > width) {
      var cut = text.lastIndexOf(' ', width);
      if (cut <= 0) cut = width;
      out.push(text.substring(0, cut));
      text = text.substring(cut).replace(/^\s+/, '');
    }
    out.push(text);
    return out;
  }
  function rupiah(n) { return 'Rp' + Math.round(n).toLocaleString('id-ID'); }

  function paymentLines(data) {
    var L = [];
    if (data.payments.length > 1) {
      data.payments.forEach(function (pay) { L.push(twoCol(methodLabel(pay.method), rupiah(pay.amount))); });
      L.push(line('-'));
      L.push(twoCol('Status', data.status === 'VOID' ? 'DIBATALKAN' : 'LUNAS'));
      return L;
    }
    var pay = data.payments[0] || {};
    if (pay.method === 'CASH') {
      L.push(twoCol('Tunai', rupiah(pay.amount)));
      L.push(twoCol('Kembali', rupiah(pay.change || 0)));
    } else if (pay.method === 'HUTANG') {
      L.push(twoCol('Hutang', rupiah(pay.amount)));
      if (data.customer_name) L.push('Pelanggan: ' + data.customer_name);
      L.push(twoCol('Sisa Piutang', rupiah(pay.amount)));
    } else {
      L.push(twoCol(methodLabel(pay.method), rupiah(pay.amount)));
      L.push(twoCol('Status', pay.status === 'PENDING' ? 'MENUNGGU' : 'LUNAS'));
    }
    return L;
  }
  function methodLabel(method) {
    return { CASH: 'Tunai', QRIS: 'QRIS', TRANSFER: 'Transfer', HUTANG: 'Hutang' }[method] || method;
  }

  /** Teks polos (jalur cetak teks adapter tanpa Font B): lebar tunggal, perilaku LAMA dipertahankan. */
  function buildTextLines(data) {
    WIDTH = getReceiptSettings().charWidth || 32;
    var L = [];
    L.push(padCenter(data.store_name));
    wrap(data.store_tagline, WIDTH).forEach(function (l) { L.push(padCenter(l)); });
    L.push('');
    if (data.store_address) wrap(data.store_address, WIDTH).forEach(function (l) { L.push(padCenter(l)); });
    L.push(line('-'));
    L.push('No. ' + data.sale_number);
    L.push(Utils.formatDate(data.date));
    if (data.cashier_name) L.push('Kasir: ' + data.cashier_name);
    L.push(line('-'));
    data.items.forEach(function (it) {
      wrap(it.name, WIDTH).forEach(function (l) { L.push(l); });
      L.push(twoCol(it.qty + ' ' + (it.unit || '') + ' x ' + rupiah(it.unit_price), rupiah(it.subtotal)));
    });
    L.push(line('-'));
    L.push(twoCol('Subtotal', rupiah(data.subtotal)));
    if (data.discount) L.push(twoCol('Diskon', '-' + rupiah(data.discount)));
    L.push(line('-'));
    L.push(twoCol('TOTAL', rupiah(data.total)));
    L.push(line('-'));
    paymentLines(data).forEach(function (l) { L.push(l); });
    L.push(line('-'));
    L.push('');
    L.push(padCenter(data.footer_line1));
    L.push(padCenter(data.footer_line2));
    L.push(padCenter(data.store_name));
    L.push('');
    L.push(padCenter(data.copyright));
    return L;
  }

  /** Pratinjau (K-15): mencerminkan persis susunan & lebar byte ESC/POS (K-15) - tanpa kode kontrol & tanpa feed akhir. */
  function buildPreviewLines(data) {
    var s = getReceiptSettings(), normalW = s.charWidth || 32, condW = s.condensedWidth || 42;
    function w(key) { return key === 'condensed' ? condW : normalW; }
    var L = [];
    WIDTH = normalW; L.push(padCenter(data.store_name));
    WIDTH = w(s.headerFontSize);
    if (s.headerShowTagline) wrap(data.store_tagline, WIDTH).forEach(function (l) { L.push(padCenter(l)); });
    if (s.headerShowAddress && data.store_address) wrap(data.store_address, WIDTH).forEach(function (l) { L.push(padCenter(l)); });
    WIDTH = normalW; L.push(line('-'));
    WIDTH = w(s.infoFontSize);
    L.push('No. ' + data.sale_number);
    L.push(Utils.formatDate(data.date));
    if (s.infoShowCashier && data.cashier_name) L.push('Kasir: ' + data.cashier_name);
    WIDTH = normalW; L.push(line('-'));
    data.items.forEach(function (it) {
      wrap(it.name, WIDTH).forEach(function (l) { L.push(l); });
      L.push(twoCol(it.qty + ' ' + (it.unit || '') + ' x ' + rupiah(it.unit_price), rupiah(it.subtotal)));
    });
    L.push(line('-'));
    L.push(twoCol('Subtotal', rupiah(data.subtotal)));
    if (data.discount) L.push(twoCol('Diskon', '-' + rupiah(data.discount)));
    L.push(line('-'));
    L.push(twoCol('TOTAL', rupiah(data.total)));
    L.push(line('-'));
    paymentLines(data).forEach(function (l) { L.push(l); });
    L.push(line('-'));
    L.push('');
    WIDTH = w(s.footerFontSize);
    if (s.footerShowThanks) { L.push(padCenter(data.footer_line1)); L.push(padCenter(data.footer_line2)); }
    WIDTH = normalW;
    if (s.footerShowStoreName) L.push(padCenter(data.store_name));
    L.push('');
    WIDTH = w(s.footerFontSize);
    if (s.footerShowCopyright) L.push(padCenter(data.copyright));
    WIDTH = normalW;
    return L.map(ascSafe);
  }

  function buildHtml(data) {
    var settings = getReceiptSettings();
    var itemsHtml = data.items.map(function (it) {
      return '<div class="r-item"><div>' + Utils.escapeHtml(it.name) + '</div>' +
        '<div class="r-row"><span>' + it.qty + ' ' + Utils.escapeHtml(it.unit || '') + ' x ' + Utils.formatCurrency(it.unit_price) + '</span><span class="amt">' + Utils.formatCurrency(it.subtotal) + '</span></div></div>';
    }).join('');
    var paymentHtml = data.payments.length > 1
      ? data.payments.map(function (pay) { return '<div class="r-row"><span>' + methodLabel(pay.method) + '</span><span class="amt">' + Utils.formatCurrency(pay.amount) + '</span></div>'; }).join('') +
        '<div class="r-row r-bold"><span>Status</span><span class="amt">LUNAS</span></div>'
      : (function () {
          var pay = data.payments[0] || {};
          if (pay.method === 'CASH') return '<div class="r-row"><span>Tunai</span><span class="amt">' + Utils.formatCurrency(pay.amount) + '</span></div><div class="r-row"><span>Kembali</span><span class="amt">' + Utils.formatCurrency(pay.change || 0) + '</span></div>';
          if (pay.method === 'HUTANG') return '<div class="r-row"><span>Hutang</span><span class="amt">' + Utils.formatCurrency(pay.amount) + '</span></div>' + (data.customer_name ? '<div>Pelanggan: ' + Utils.escapeHtml(data.customer_name) + '</div>' : '') + '<div class="r-row"><span>Sisa Piutang</span><span class="amt">' + Utils.formatCurrency(pay.amount) + '</span></div>';
          return '<div class="r-row"><span>' + methodLabel(pay.method) + '</span><span class="amt">' + Utils.formatCurrency(pay.amount) + '</span></div><div class="r-row"><span>Status</span><span class="amt">' + (pay.status === 'PENDING' ? 'MENUNGGU' : 'LUNAS') + '</span></div>';
        })();
    return (
      '<div class="receipt">' +
      (settings.logoShow ? '<img class="r-logo" src="assets/icons/tokoqia-receipt-icon-black.png" alt="">' : '') +
      '<div class="r-center r-store-name">' + Utils.escapeHtml(data.store_name) + '</div>' +
      (settings.headerShowTagline ? '<div class="r-center">' + Utils.escapeHtml(data.store_tagline) + '</div>' : '') +
      (settings.headerShowAddress && data.store_address ? '<div class="r-center r-small">' + Utils.escapeHtml(data.store_address) + '</div>' : '') +
      '<div class="r-hr"></div>' +
      '<div class="r-info"><span class="lbl">No.</span><span class="val">: ' + Utils.escapeHtml(data.sale_number) + '</span></div>' +
      '<div class="r-info"><span class="lbl">Tanggal</span><span class="val">: ' + Utils.formatDate(data.date) + '</span></div>' +
      (settings.infoShowCashier && data.cashier_name ? '<div class="r-info"><span class="lbl">Kasir</span><span class="val">: ' + Utils.escapeHtml(data.cashier_name) + '</span></div>' : '') +
      '<div class="r-hr"></div>' +
      itemsHtml +
      '<div class="r-hr"></div>' +
      '<div class="r-row"><span>Subtotal</span><span class="amt">' + Utils.formatCurrency(data.subtotal) + '</span></div>' +
      (data.discount ? '<div class="r-row"><span>Diskon</span><span class="amt">-' + Utils.formatCurrency(data.discount) + '</span></div>' : '') +
      '<div class="r-hr"></div>' +
      '<div class="r-row r-bold r-total"><span>TOTAL</span><span class="amt">' + Utils.formatCurrency(data.total) + '</span></div>' +
      paymentHtml +
      '<div class="r-hr"></div>' +
      '<div class="r-footer r-center">' +
      (settings.footerShowThanks ? '<div>' + Utils.escapeHtml(data.footer_line1) + '</div><div>' + Utils.escapeHtml(data.footer_line2) + '</div>' : '') +
      (settings.footerShowStoreName ? '<div class="r-bold">' + Utils.escapeHtml(data.store_name) + '</div>' : '') +
      (settings.footerShowCopyright ? '<div class="r-small" style="margin-top:6px;">' + Utils.escapeHtml(data.copyright) + '</div>' : '') +
      '</div>' +
      '</div>'
    );
  }

  // ================================================================================
  // ESC/POS RAW BYTES (dipakai thermalAdapter.js / serialAdapter.js - transport nyata
  // ke printer, BUKAN dialog print browser). Target referensi: PUTIAN POS RPP02N,
  // firmware YC-6002, codepage default PC850, lebar cetak 384 dot (48mm @ 203dpi).
  //
  // PENTING - kejujuran command: ESC @ (init), ESC t 2 (pilih PC850), ESC a (align),
  // ESC E (bold), dan GS v 0 (raster bitmap) adalah command ESC/POS standar Epson yang
  // dipakai luas oleh printer kompatibel termasuk klon murah - risiko tidak-didukung
  // RENDAH. Command native barcode (GS k) dan QR (GS ( k) TIDAK dipakai di sini karena
  // sintaksnya berbeda-beda antar firmware dan BELUM terverifikasi ke YC-6002 - barcode/
  // QR karena itu dikirim sebagai BITMAP (GS v 0), bukan command native, sesuai fallback
  // yang diminta. TIDAK ADA command cutter (GS V) dikirim - printer ini tidak terkonfirmasi
  // punya auto-cutter; struk diakhiri feed kertas untuk dirobek manual.
  // ================================================================================
  var ESC_CODEPAGE_PC850 = [0x1B, 0x74, 0x02]; // ESC t 2 - umum untuk PC850 di printer kompatibel Epson, PERLU VERIFIKASI fisik ke RPP02N
  var ESC_FONT_A = [0x1B, 0x4D, 0x00]; // ESC M 0 - font normal (dipakai nama toko, item, TOTAL - bagian penting)
  var ESC_FONT_B = [0x1B, 0x4D, 0x01]; // ESC M 1 - font kecil/rapat, standar Epson - dipakai tagline/alamat/footer
                                        // supaya muat 1 baris & tidak terpotong ganjil, PERLU VERIFIKASI rasio lebar ke RPP02N

  /** Normalisasi karakter yang TIDAK aman dikirim mentah ke codepage PC850 (mis. simbol Unicode/emoji). */
  function ascSafe(str) {
    if (str === null || str === undefined) return '';
    var map = { '\u00A9': '(c)', '\u2713': 'OK', '\u2192': '->', '\u2013': '-', '\u2014': '-', '\u2018': "'", '\u2019': "'", '\u201C': '"', '\u201D': '"' };
    str = String(str);
    if (str.normalize) str = str.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); // K-14: huruf beraksen -> huruf biasa (mis. Cafe), bukan dibuang
    str = str.replace(/[\u00A9\u2713\u2192\u2013\u2014\u2018\u2019\u201C\u201D]/g, function (c) { return map[c] || ''; });
    // PENTING: \n dan \r HARUS tetap dipertahankan (jangan ikut kena buang) - bug sebelumnya
    // di sini menghapus SEMUA karakter di bawah 0x20 termasuk \n, menyebabkan seluruh baris
    // struk menempel jadi satu string panjang tanpa jeda baris sama sekali saat dicetak fisik.
    return str.replace(/[^\x20-\x7E\n\r]/g, ''); // buang sisa non-ASCII/emoji yang tidak dipetakan, TAPI simpan \n \r
  }

  function ByteBuf() {
    var arr = [];
    var useCRLF = getReceiptSettings().lineEnding === 'CRLF';
    return {
      raw: function () { var a = Array.prototype.slice.call(arguments); arr = arr.concat(a); },
      text: function (s) {
        s = ascSafe(s);
        if (useCRLF) s = s.replace(/\n/g, '\r\n');
        for (var i = 0; i < s.length; i++) arr.push(s.charCodeAt(i) & 0xFF);
      },
      bytes: function (u8) { for (var i = 0; i < u8.length; i++) arr.push(u8[i]); },
      toUint8Array: function () { return new Uint8Array(arr); }
    };
  }

  /**
   * Membangun struk transaksi sebagai RAW ESC/POS bytes dengan formatting sesungguhnya
   * (bold pada nama toko & TOTAL, rata tengah header/footer, tanpa command cutter).
   * Mengembalikan Promise<Uint8Array> (async karena logo perlu dimuat & dikonversi dulu).
   * includeLogo: default true - set false jika ingin lebih cepat/tanpa logo.
   */
  function buildEscPosBytes(data, includeLogo) {
    if (data && data.__raw) return Promise.resolve(data.__raw);   // AZQIA Price Label: byte ESC/POS sudah jadi (gambar label), tidak dibangun sebagai struk
    var settings = getReceiptSettings();
    WIDTH = settings.charWidth || 32;
    var condensedW = settings.condensedWidth || 42;
    if (includeLogo === undefined) includeLogo = settings.logoShow;
    var buf = ByteBuf();
    function align(n) { buf.raw(0x1B, 0x61, n); }
    function bold(on) { buf.raw(0x1B, 0x45, on ? 1 : 0); }
    function font(small) { buf.raw.apply(null, small ? ESC_FONT_B : ESC_FONT_A); }
    function feed(n) { for (var i = 0; i < n; i++) buf.text('\n'); }
    function setFont(sizeKey) { font(sizeKey === 'condensed'); WIDTH = sizeKey === 'condensed' ? condensedW : (settings.charWidth || 32); }

    buf.raw(0x1B, 0x40); // ESC @ init
    buf.raw.apply(null, ESC_CODEPAGE_PC850);

    var logoPromise = includeLogo ? loadLogoRaster(settings.logoSize).catch(function () { return null; }) : Promise.resolve(null);

    return logoPromise.then(function (logoRaster) {
      align(1);
      if (logoRaster) { align(0); buf.bytes(logoRaster); align(1); }
      bold(true); buf.text(padCenter(data.store_name) + '\n'); bold(false);
      setFont(settings.headerFontSize);
      if (settings.headerShowTagline) wrap(data.store_tagline, WIDTH).forEach(function (l) { buf.text(padCenter(l) + '\n'); });
      if (settings.headerShowAddress && data.store_address) wrap(data.store_address, WIDTH).forEach(function (l) { buf.text(padCenter(l) + '\n'); });
      setFont('normal');
      align(0);
      buf.text(line('-') + '\n');
      setFont(settings.infoFontSize);
      buf.text('No. ' + data.sale_number + '\n');
      buf.text(ascSafe(Utils.formatDate(data.date)) + '\n');
      if (settings.infoShowCashier && data.cashier_name) buf.text('Kasir: ' + data.cashier_name + '\n');
      setFont('normal');
      buf.text(line('-') + '\n');
      data.items.forEach(function (it) {
        wrap(it.name, WIDTH).forEach(function (l) { buf.text(l + '\n'); });
        buf.text(twoCol(it.qty + ' ' + (it.unit || '') + ' x ' + rupiah(it.unit_price), rupiah(it.subtotal)) + '\n');
      });
      buf.text(line('-') + '\n');
      buf.text(twoCol('Subtotal', rupiah(data.subtotal)) + '\n');
      if (data.discount) buf.text(twoCol('Diskon', '-' + rupiah(data.discount)) + '\n');
      buf.text(line('-') + '\n');
      bold(true); buf.text(twoCol('TOTAL', rupiah(data.total)) + '\n'); bold(false);
      buf.text(line('-') + '\n');
      paymentLines(data).forEach(function (l) { buf.text(l + '\n'); });
      buf.text(line('-') + '\n');
      align(1);
      feed(1);
      setFont(settings.footerFontSize);
      if (settings.footerShowThanks) {
        buf.text(padCenter(data.footer_line1) + '\n');
        buf.text(padCenter(data.footer_line2) + '\n');
      }
      setFont('normal');
      if (settings.footerShowStoreName) { bold(true); buf.text(padCenter(data.store_name) + '\n'); bold(false); }
      feed(1);
      setFont(settings.footerFontSize);
      if (settings.footerShowCopyright) buf.text(padCenter(data.copyright) + '\n');
      setFont('normal');
      align(0);
      feed(settings.feedLines); // TIDAK ADA command cutter - feed untuk robek manual (lihat KNOWN_LIMITATIONS.md)
      return buf.toUint8Array();
    });
  }

  /**
   * Konversi <canvas> menjadi bytes raster ESC/POS (GS v 0), monokrom 1-bit, diresize agar
   * lebar tidak melebihi maxWidthDots (default 384 dot = lebar cetak RPP02N pada 203dpi/48mm).
   */
  function canvasToEscPosRaster(canvas, maxWidthDots) {
    maxWidthDots = maxWidthDots || 384;
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    if (w > maxWidthDots) {
      var ratio = maxWidthDots / w;
      var newW = maxWidthDots, newH = Math.max(1, Math.round(h * ratio));
      var tmp = document.createElement('canvas');
      tmp.width = newW; tmp.height = newH;
      tmp.getContext('2d').drawImage(canvas, 0, 0, newW, newH);
      canvas = tmp; ctx = canvas.getContext('2d'); w = newW; h = newH;
    }
    var widthBytes = Math.ceil(w / 8);
    var img = ctx.getImageData(0, 0, w, h).data;
    var raster = new Uint8Array(widthBytes * h);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var idx = (y * w + x) * 4;
        var r = img[idx], g = img[idx + 1], b = img[idx + 2], a = img[idx + 3];
        var lum = r * 0.299 + g * 0.587 + b * 0.114;
        var dark = a > 40 && lum < 150;
        if (dark) raster[y * widthBytes + (x >> 3)] |= (0x80 >> (x % 8));
      }
    }
    var xL = widthBytes & 0xFF, xH = (widthBytes >> 8) & 0xFF;
    var yL = h & 0xFF, yH = (h >> 8) & 0xFF;
    var out = new Uint8Array(8 + raster.length);
    out.set([0x1D, 0x76, 0x30, 0x00, xL, xH, yL, yH], 0);
    out.set(raster, 8);
    return out;
  }

  /** Lebar area cetak dalam dot: 384 untuk kertas 58mm (32 karakter), 576 untuk 80mm (48 karakter). */
  function printDots(settings) { return (settings && settings.charWidth >= 44) ? 576 : 384; }

  /**
   * Gambar (logo/barcode/QR) dibuat SELEBAR AREA CETAK dengan isi tepat di tengah, lalu dikirim rata kiri.
   * Alasan: printer thermal murah memusatkan bitmap memakai lebar bawaan pabrik (80mm) bukan 58mm, sehingga logo/QR
   * bergeser ke kanan di foto uji RPP02N. Dengan bitmap selebar penuh, posisi tidak bergantung pada printer.
   */
  function centerOnCanvas(source, targetDots, maxContentDots, scaleToWidth) {
    var sw = source.naturalWidth || source.width, sh = source.naturalHeight || source.height;
    var cw = scaleToWidth ? Math.min(sw, scaleToWidth) : sw;
    if (cw > (maxContentDots || targetDots)) cw = (maxContentDots || targetDots);
    if (cw > targetDots) cw = targetDots;
    var ch = Math.max(1, Math.round(sh * cw / sw));
    var c = document.createElement('canvas'); c.width = targetDots; c.height = ch;
    c.getContext('2d').drawImage(source, Math.floor((targetDots - cw) / 2), 0, cw, ch);
    return c;
  }

  /** Muat logo TOKOQIA yang SUDAH ADA di project (tidak membuat/generate logo baru) dan konversi ke raster. */
  var LOGO_SIZE_PX = { small: 150, medium: 200, large: 260 };
  var logoRasterCacheBySize = {};
  function loadLogoRaster(sizeKey) {
    var px = LOGO_SIZE_PX[sizeKey] || LOGO_SIZE_PX.medium;
    var dots = printDots(getReceiptSettings());
    var key = px + '_' + dots;
    if (logoRasterCacheBySize[key]) return Promise.resolve(logoRasterCacheBySize[key]);
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        // dibuat lebih kecil dari lebar penuh agar struk tidak didominasi logo, lalu ditaruh di tengah kanvas selebar area cetak
        logoRasterCacheBySize[key] = canvasToEscPosRaster(centerOnCanvas(img, dots, dots, px), dots);
        resolve(logoRasterCacheBySize[key]);
      };
      img.onerror = function () { reject(new Error('Logo tidak ditemukan')); };
      img.src = 'assets/icons/tokoqia-receipt-icon-black.png';
    });
  }

  /** Bangun test print lengkap (dipakai tombol "Test Print" di Pengaturan → Printer). */
  function buildTestPrintBytes() {
    var settings = getReceiptSettings();
    WIDTH = settings.charWidth || 32;
    var buf = ByteBuf();
    function align(n) { buf.raw(0x1B, 0x61, n); }
    function bold(on) { buf.raw(0x1B, 0x45, on ? 1 : 0); }
    buf.raw(0x1B, 0x40);
    buf.raw.apply(null, ESC_CODEPAGE_PC850);

    var logoPromise = settings.logoShow ? loadLogoRaster(settings.logoSize).catch(function () { return null; }) : Promise.resolve(null);
    return logoPromise.then(function (logoRaster) {
      align(1);
      if (logoRaster) { align(0); buf.bytes(logoRaster); align(1); }
      bold(true); buf.text('TOKOQIA\n'); bold(false);
      buf.text('TOKO AZQIA\n\n');
      buf.text('Printer Test\n\n');
      align(0);
      buf.text(line('-') + '\n');
      buf.text(padCenter('58mm / 48mm printable') + '\n');
      buf.text(padCenter('384 dots') + '\n');
      buf.text(padCenter('PC850') + '\n');
      buf.text(padCenter('ESC/POS') + '\n');
      buf.text(padCenter('Akhir baris: ' + settings.lineEnding) + '\n');
      buf.text(padCenter('Lebar: ' + WIDTH + ' karakter') + '\n');
      buf.text(line('-') + '\n\n');
      buf.text('ABCDEFGHIJKLMNOPQRSTUVWXYZ\n');
      buf.text('0123456789\n\n');

      return BarcodeTools.renderBarcodeToCanvas('CODE128TEST', 50).then(function (canvas) {
        var dots = printDots(settings);
        align(1);
        buf.text('CODE128 TEST\n');
        align(0); buf.bytes(canvasToEscPosRaster(centerOnCanvas(canvas, dots, dots), dots)); align(1);
        buf.text('\n');
        return BarcodeTools.renderQrToCanvas('TOKOQIA-TEST-' + Date.now(), 160);
      }).then(function (qrCanvas) {
        buf.text('QR TEST\n');
        var d2 = printDots(settings);
        align(0); buf.bytes(canvasToEscPosRaster(centerOnCanvas(qrCanvas, d2, 200), d2)); align(1);
        buf.text('\n');
        align(0);
        buf.text(line('-') + '\n');
        for (var i = 0; i < settings.feedLines; i++) buf.text('\n'); // feed - tanpa command cutter
        return buf.toUint8Array();
      });
    });
  }

  /** Data contoh (bukan transaksi asli) khusus untuk Pratinjau di Pengaturan -> Printer. */
  function buildSampleReceiptData() {
    var now = new Date();
    return {
      store_name: 'TOKO AZQIA',
      store_tagline: 'Melayani Kebutuhan, Membangun Kepercayaan.',
      store_address: 'Kp. Kecok RT/RW 004/001 Des Jeungjing Kec Cisoka Kab Tangerang Banten 15730',
      sale_number: 'TRX-CONTOH-0000', date: now.toISOString(), cashier_name: 'Nama Kasir',
      items: [
        { name: 'Contoh Produk A', qty: 2, unit: 'pcs', unit_price: 15000, subtotal: 30000 },
        { name: 'Contoh Produk B dengan Nama Agak Panjang', qty: 1, unit: 'pcs', unit_price: 25000, subtotal: 25000 }
      ],
      subtotal: 55000, discount: 5000, total: 50000,
      payments: [{ method: 'CASH', amount: 50000, change: 0 }],
      footer_line1: 'TERIMA KASIH', footer_line2: 'TELAH BERBELANJA', copyright: '(c) ' + now.getFullYear() + ' TOKO AZQIA'
    };
  }

  return {
    buildTextLines: buildTextLines, buildPreviewLines: buildPreviewLines, buildHtml: buildHtml, WIDTH: WIDTH,
    buildEscPosBytes: buildEscPosBytes, buildTestPrintBytes: buildTestPrintBytes,
    canvasToEscPosRaster: canvasToEscPosRaster, centerOnCanvas: centerOnCanvas, printDots: printDots, ascSafe: ascSafe,
    getReceiptSettings: getReceiptSettings, setReceiptSettings: setReceiptSettings, buildSampleReceiptData: buildSampleReceiptData
  };
})();
