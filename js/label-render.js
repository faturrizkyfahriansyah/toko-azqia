/**
 * js/label-render.js - AZQIA PRICE LABEL: menggambar label rak 60 x 42 mm SATU kali (canvas, 203 dpi = 8 titik/mm => 480 x 336 titik).
 * Gambar yang sama dipakai untuk pratinjau, cetak ESC/POS (printer thermal Bluetooth) dan cetak lewat browser, sehingga yang dilihat = yang dicetak.
 * Kertas 58 mm hanya punya ~48 mm area cetak (384 titik): label 60 mm TIDAK muat mendatar, jadi gambar DIPUTAR 90 derajat (sisi 42 mm melintang kertas, 336 titik).
 * Tidak mengubah data produk; hanya menerima data label dari backend (pricelabel.prepare) dan menggambar.
 */
window.LabelRender = (function () {
  var DPMM = 8, W = 60 * DPMM, H = 42 * DPMM, M = 16;       // 480 x 336 titik, margin aman 2 mm
  var FONT = '"Arial","Helvetica","DejaVu Sans",sans-serif';

  function fmtNum(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function fmtPrice(p) {
    p = Number(p) || 0;
    if (Math.abs(p - Math.round(p)) < 0.005) return fmtNum(p);
    var parts = p.toFixed(2).split('.'); return fmtNum(Number(parts[0])) + ',' + parts[1];
  }
  function fmtDate(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }

  function font(px, bold) { return (bold === false ? '' : 'bold ') + px + 'px ' + FONT; }

  /** Pecah teks per kata sesuai lebar; kata yang lebih panjang dari baris dipotong per huruf. */
  function wrap(ctx, text, maxW) {
    var words = String(text || '').replace(/\s+/g, ' ').trim().split(' '), lines = [], cur = '';
    function push() { if (cur) lines.push(cur); cur = ''; }
    words.forEach(function (w) {
      if (!w) return;
      var test = cur ? cur + ' ' + w : w;
      if (ctx.measureText(test).width <= maxW) { cur = test; return; }
      push();
      if (ctx.measureText(w).width <= maxW) { cur = w; return; }
      var piece = '';
      for (var i = 0; i < w.length; i++) {
        if (ctx.measureText(piece + w[i]).width > maxW && piece) { lines.push(piece); piece = ''; }
        piece += w[i];
      }
      cur = piece;
    });
    push();
    return lines.length ? lines : [''];
  }
  /** Cari ukuran huruf terbesar (maxPx..minPx) yang muat dalam maxLines baris; bila tetap tidak muat, baris terakhir dipotong dengan "...". */
  function fitText(ctx, text, maxW, maxLines, maxPx, minPx) {
    var px, lines;
    for (px = maxPx; px >= minPx; px -= 2) {
      ctx.font = font(px, true); lines = wrap(ctx, text, maxW);
      if (lines.length <= maxLines) return { px: px, lines: lines, truncated: false };
    }
    px = minPx; ctx.font = font(px, true); lines = wrap(ctx, text, maxW);
    var cut = lines.slice(0, maxLines), last = cut[maxLines - 1];
    while (last.length > 1 && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
    cut[maxLines - 1] = last + '…';
    return { px: px, lines: cut, truncated: true };
  }
  function fitOneLine(ctx, text, maxW, maxPx, minPx, bold) {
    for (var px = maxPx; px >= minPx; px -= 2) { ctx.font = font(px, bold); if (ctx.measureText(text).width <= maxW) return px; }
    return minPx;
  }
  function drawLines(ctx, f, x, y, lineGap, align) {
    ctx.font = font(f.px, true); ctx.textAlign = align || 'left'; ctx.textBaseline = 'top';
    f.lines.forEach(function (ln, i) { ctx.fillText(ln, x, y + i * (f.px + lineGap)); });
    return f.lines.length * (f.px + lineGap) - lineGap;
  }
  /** "Rp" kecil + angka besar, rata tengah pada lebar area. Mengembalikan tinggi yang dipakai. */
  function drawPrice(ctx, price, cx, y, maxW, maxPx, minPx, strike, areaH) {
    var num = fmtPrice(price), px = maxPx, rp = 'Rp ', gap = 6, total;
    for (; px >= minPx; px -= 2) {
      ctx.font = font(px, true); var nw = ctx.measureText(num).width;
      ctx.font = font(Math.round(px * 0.42), true); var rw = ctx.measureText(rp).width;
      total = nw + rw + gap; if (total <= maxW) break;
    }
    ctx.font = font(px, true); var nW = ctx.measureText(num).width;
    ctx.font = font(Math.round(px * 0.42), true); var rW = ctx.measureText(rp).width;
    total = nW + rW + gap; var x0 = Math.round(cx - total / 2);
    if (areaH) y += Math.max(0, Math.round((areaH - px) / 2));            // harga di tengah ruang yang tersedia
    ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    ctx.font = font(Math.round(px * 0.42), true); ctx.fillText(rp, x0, y + Math.round(px * 0.08));
    ctx.font = font(px, true); ctx.fillText(num, x0 + rW + gap, y);
    if (strike) { ctx.fillRect(x0 - 4, y + Math.round(px * 0.52), total + 8, Math.max(3, Math.round(px * 0.07))); }
    return px;
  }

  /** Barcode Code 128 di tengah area. Mengembalikan {state, y2}: ok (modul 2 titik) | small (modul 1 titik, peringatan) | skipped (tidak muat). */
  function drawBarcode(ctx, value, yTop, barH, withText) {
    var info = { state: 'skipped', moduleDots: 0, text: value };
    if (!value || !window.Code128 || !Code128.isValid(value)) return info;
    var total = Code128.encode(value).total, area = W - 2 * M, md = 2;
    if ((total + 20) * md > area) md = 1;
    if ((total + 20) * md > area) return info;
    var bw = total * md, x = Math.round((W - bw) / 2);
    Code128.draw(ctx, value, x, yTop, md, barH);
    info.state = md === 2 ? 'ok' : 'small'; info.moduleDots = md; info.x = x; info.width = bw; info.y = yTop; info.h = barH;
    if (withText) {
      ctx.fillStyle = '#000'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      var px = fitOneLine(ctx, value, area, 24, 16, false); ctx.font = font(px, false); ctx.fillText(value, W / 2, yTop + barH + 4);
    }
    return info;
  }

  function cutLine(ctx) {
    ctx.save(); ctx.fillStyle = '#000';
    var d = 6, x, y;
    for (x = 2; x < W - 2; x += d * 2) { ctx.fillRect(x, 1, d, 2); ctx.fillRect(x, H - 3, d, 2); }
    for (y = 2; y < H - 2; y += d * 2) { ctx.fillRect(1, y, 2, d); ctx.fillRect(W - 3, y, 2, d); }
    ctx.restore();
  }

  /**
   * Gambar satu label (landscape 480x336). label = satu elemen labels[] dari backend. opts: {template, barcode, cutLine}.
   * Mengembalikan {canvas, meta:{barcode, nameTruncated, template}}.
   */
  function renderLabel(label, opts) {
    opts = opts || {};
    var tpl = opts.template || 'STANDARD', wantBarcode = !!opts.barcode || tpl === 'BARCODE';
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#000';
    var inner = W - 2 * M, meta = { template: tpl, barcode: 'none', nameTruncated: false };
    var bcValue = wantBarcode ? (label.barcode_value || '') : '';
    var promo = (tpl === 'PROMO' && label.promo) ? label.promo : null;
    var y = M;

    if (opts.cutLine) cutLine(ctx);
    ctx.fillStyle = '#000';

    if (promo) {                                              // ---- PROMO: pita hitam di atas
      var bandH = 56; ctx.fillRect(0, 0, W, bandH);
      ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.font = font(36, true); ctx.fillText('PROMO', M, bandH / 2 + 1);
      var pw = ctx.measureText('PROMO').width, nm = promo.name || '';
      if (nm) { var npx = fitOneLine(ctx, nm, inner - pw - 24, 26, 16, true); ctx.font = font(npx, true); ctx.textAlign = 'right'; ctx.fillText(nm, W - M, bandH / 2 + 1); }
      ctx.fillStyle = '#000'; y = bandH + 10;
    }

    var bottomReserve = 0, barH = 0;
    if (bcValue || tpl === 'BARCODE') { barH = tpl === 'BARCODE' ? 76 : 56; bottomReserve = barH + 30; }
    var areaBottom = H - M - bottomReserve;

    // ---- nama produk
    var nameLines = tpl === 'MINIMAL' ? 4 : (tpl === 'BARCODE' || bcValue || promo ? 2 : 3);
    var nameMax = tpl === 'MINIMAL' ? 50 : (tpl === 'BARCODE' ? 30 : (bcValue || promo ? 34 : 44)), nameMin = tpl === 'BARCODE' ? 18 : 20;
    var nf = fitText(ctx, label.product_name, inner, nameLines, nameMax, nameMin); meta.nameTruncated = nf.truncated;
    var nh = drawLines(ctx, nf, W / 2, y, 4, 'center'); y += nh + 10;

    // ---- harga
    var priceMax = tpl === 'MINIMAL' ? 120 : (bcValue ? 64 : (tpl === 'BARCODE' ? 76 : 92));
    var footerH = (tpl === 'STANDARD' && !bcValue) ? 30 : 0;
    if (promo) {
      ctx.textAlign = 'center'; ctx.font = font(26, true); ctx.fillStyle = '#000';
      var oldPx = 30; drawPrice(ctx, promo.normal_price, W / 2, y, inner, oldPx, 18, true); y += oldPx + 6;
      var left = areaBottom - y - footerH - (promo.end_date ? 24 : 0);
      var pp = drawPrice(ctx, promo.promo_price, W / 2, y, inner, Math.min(priceMax, Math.max(40, left)), 36, false); y += pp + 4;
      if (promo.end_date) { ctx.textAlign = 'center'; ctx.font = font(20, false); ctx.textBaseline = 'top'; ctx.fillText('Berlaku s/d ' + fmtDate(promo.end_date), W / 2, y); }
    } else {
      var avail = areaBottom - y - footerH;
      var ppx = drawPrice(ctx, label.price, W / 2, y, inner, Math.min(priceMax, Math.max(36, avail)), 30, false, avail);
      y += ppx + 4;
    }

    // ---- barcode (nilai asli dari data; tidak pernah dikarang)
    if (tpl === 'BARCODE' || bcValue) {
      var by = H - M - barH - 28;
      if (bcValue) { var bi = drawBarcode(ctx, bcValue, by, barH, true); meta.barcode = bi.state; meta.barcodeInfo = bi; }
      else { ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.font = font(22, false); ctx.fillText('(tanpa barcode)', W / 2, by + Math.round(barH / 2)); meta.barcode = 'none'; }
    }

    // ---- baris bawah STANDARD: satuan kiri, SKU kanan
    if (footerH) {
      ctx.textBaseline = 'alphabetic'; ctx.font = font(22, false); ctx.textAlign = 'left'; ctx.fillText('/ ' + (label.unit_name || 'Pcs'), M, H - M);
      if (label.sku) { ctx.textAlign = 'right'; ctx.fillText(label.sku, W - M, H - M); }
    } else if (tpl === 'MINIMAL') { /* hanya nama + harga */ }
    return { canvas: c, meta: meta };
  }

  /** Label uji kalibrasi (tanpa data produk): bingkai ukuran sebenarnya, penggaris 10 mm, dan teks ukuran. Untuk memeriksa posisi/pemotongan di printer. */
  function renderCalibration(opts) {
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, 4); ctx.fillRect(0, H - 4, W, 4); ctx.fillRect(0, 0, 4, H); ctx.fillRect(W - 4, 0, 4, H);
    var i; for (i = 1; i < 6; i++) ctx.fillRect(i * 10 * DPMM, 4, 2, 16 + (i % 2 ? 0 : 10));
    for (i = 1; i < 4; i++) ctx.fillRect(4, i * 10 * DPMM, 16 + (i % 2 ? 0 : 10), 2);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = font(44, true); ctx.fillText('LABEL UJI 60 x 42 mm', W / 2, 120);
    ctx.font = font(26, false); ctx.fillText('Ukur bingkai: harus 60 mm x 42 mm', W / 2, 176);
    ctx.fillText('Garis kecil = tiap 10 mm', W / 2, 212);
    ctx.font = font(22, false); ctx.fillText('TOKOQIA · AZQIA PRICE LABEL', W / 2, 270);
    return { canvas: c, meta: { template: 'KALIBRASI', barcode: 'none', nameTruncated: false } };
  }

  /** Putar untuk kertas 58 mm (42 mm melintang) lalu taruh di tengah lebar cetak printer. dir: 'CW' | 'CCW'. */
  function toPrintCanvas(master, orientation, dir, dots, centered) {
    var src = master;
    if (orientation === 'ROTATED') {
      var r = document.createElement('canvas'); r.width = H; r.height = W;
      var rc = r.getContext('2d'); rc.fillStyle = '#fff'; rc.fillRect(0, 0, r.width, r.height);
      if (dir === 'CCW') { rc.translate(0, W); rc.rotate(-Math.PI / 2); } else { rc.translate(H, 0); rc.rotate(Math.PI / 2); }
      rc.drawImage(master, 0, 0); src = r;
    }
    if (!centered) return src;
    if (src.width > dots) throw new Error('Label ' + (src.width / DPMM) + ' mm tidak muat pada lebar cetak ' + Math.round(dots / DPMM) + ' mm.');
    var out = document.createElement('canvas'); out.width = dots; out.height = src.height;
    var oc = out.getContext('2d'); oc.fillStyle = '#fff'; oc.fillRect(0, 0, out.width, out.height); oc.drawImage(src, Math.floor((dots - src.width) / 2), 0);
    return out;
  }

  return { W: W, H: H, DPMM: DPMM, renderLabel: renderLabel, renderCalibration: renderCalibration, toPrintCanvas: toPrintCanvas, fmtPrice: fmtPrice, fitText: fitText };
})();
