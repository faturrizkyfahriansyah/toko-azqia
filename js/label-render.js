/**
 * js/label-render.js - AZQIA PRICE LABEL: menggambar label harga yang MENGIKUTI LEBAR KERTAS STRUK (384 titik = kertas 58 mm, 576 titik = 80 mm, 203 dpi = 8 titik/mm)
 * dengan TINGGI menyesuaikan isi (kertas gulungan, tanpa ukuran tetap, tanpa diputar). Satu gambar dipakai untuk pratinjau, cetak ESC/POS dan cetak browser.
 * Kepala label: logo toko kecil + tulisan TOKO AZQIA. Tidak mengubah data produk; hanya menggambar data dari backend (pricelabel.prepare).
 */
window.LabelRender = (function () {
  var DPMM = 8, STORE = 'TOKO AZQIA', LOGO_SRC = 'assets/icons/tokoqia-receipt-icon-black.png', SCRATCH_H = 1100;
  var FONT = '"Arial","Helvetica","DejaVu Sans",sans-serif';
  var logoImg = null, logoPromise = null;

  /** Muat logo toko yang SUDAH ADA (tidak membuat logo baru). Bila gagal, kepala label tetap tampil tanpa logo. */
  function preload() {
    if (logoPromise) return logoPromise;
    logoPromise = new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () { logoImg = img; resolve(true); };
      img.onerror = function () { logoImg = null; resolve(false); };
      img.src = LOGO_SRC;
    });
    return logoPromise;
  }

  function fmtNum(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function fmtPrice(p) {
    p = Number(p) || 0;
    if (Math.abs(p - Math.round(p)) < 0.005) return fmtNum(p);
    var parts = p.toFixed(2).split('.'); return fmtNum(Number(parts[0])) + ',' + parts[1];
  }
  function fmtDate(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
  function font(px, bold) { return (bold === false ? '' : 'bold ') + Math.round(px) + 'px ' + FONT; }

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
  function drawLines(ctx, f, x, y, gap, align) {
    ctx.font = font(f.px, true); ctx.textAlign = align || 'left'; ctx.textBaseline = 'top';
    f.lines.forEach(function (ln, i) { ctx.fillText(ln, x, y + i * (f.px + gap)); });
    return f.lines.length * (f.px + gap) - gap;
  }
  /** "Rp" kecil + angka besar, rata tengah; ukuran dikecilkan sampai muat lebar. Mengembalikan {px, h}. */
  function drawPrice(ctx, price, cx, y, maxW, maxPx, minPx, strike) {
    var num = fmtPrice(price), px = maxPx, gap = 6, nW, rW, total;
    for (; px >= minPx; px -= 2) {
      ctx.font = font(px, true); nW = ctx.measureText(num).width;
      ctx.font = font(px * 0.42, true); rW = ctx.measureText('Rp ').width;
      total = nW + rW + gap; if (total <= maxW) break;
    }
    if (px < minPx) px = minPx;
    ctx.font = font(px, true); nW = ctx.measureText(num).width;
    ctx.font = font(px * 0.42, true); rW = ctx.measureText('Rp ').width;
    total = nW + rW + gap; var x0 = Math.round(cx - total / 2);
    ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    ctx.font = font(px * 0.42, true); ctx.fillText('Rp ', x0, y + Math.round(px * 0.08));
    ctx.font = font(px, true); ctx.fillText(num, x0 + rW + gap, y);
    if (strike) ctx.fillRect(x0 - 4, y + Math.round(px * 0.52), total + 8, Math.max(3, Math.round(px * 0.07)));
    return { px: px, h: Math.round(px * 1.12) };
  }

  /** Barcode Code 128 di tengah. state: ok (modul 2 titik) | small (modul 1, peringatan) | skipped (tidak muat / tidak valid). Tinggi total dikembalikan di h. */
  function drawBarcode(ctx, W, M, value, yTop, barH) {
    var info = { state: 'skipped', moduleDots: 0, text: value, h: 0 };
    if (!value || !window.Code128 || !Code128.isValid(value)) return info;
    var total = Code128.encode(value).total, area = W - 2 * M, md = 2;
    if ((total + 20) * md > area) md = 1;
    if ((total + 20) * md > area) return info;
    var bw = total * md, x = Math.round((W - bw) / 2);
    Code128.draw(ctx, value, x, yTop, md, barH);
    ctx.fillStyle = '#000'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    var px = fitOneLine(ctx, value, area, 22, 14, false); ctx.font = font(px, false); ctx.fillText(value, W / 2, yTop + barH + 4);
    info.state = md === 2 ? 'ok' : 'small'; info.moduleDots = md; info.x = x; info.width = bw; info.y = yTop; info.barH = barH; info.h = barH + 4 + px + 2;
    return info;
  }

  /**
   * Gambar satu label selebar kertas. label = satu elemen labels[] dari backend. opts: {template, barcode, cutLine, brand, dots}.
   * Tinggi mengikuti isi. Mengembalikan {canvas, meta:{barcode, nameTruncated, template, barcodeInfo}}.
   */
  function renderLabel(label, opts) {
    opts = opts || {};
    var W = opts.dots || 384, s = W / 480, M = Math.round(14 * s), inner = W - 2 * M;
    var tpl = opts.template || 'STANDARD', wantBarcode = !!opts.barcode || tpl === 'BARCODE';
    var c = document.createElement('canvas'); c.width = W; c.height = SCRATCH_H;
    var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, SCRATCH_H); ctx.fillStyle = '#000';
    var meta = { template: tpl, barcode: 'none', nameTruncated: false };
    var bcValue = wantBarcode ? (label.barcode_value || '') : '';
    var promo = (tpl === 'PROMO' && label.promo) ? label.promo : null;
    var y = M;

    // ---- kepala: logo kecil + TOKO AZQIA
    if (opts.brand !== false) {
      var lh = Math.round(30 * s), tpx = Math.round(22 * s), lw = 0;
      ctx.font = font(tpx, true); var tw = ctx.measureText(STORE).width;
      if (logoImg) { lw = Math.round(lh * (logoImg.naturalWidth / logoImg.naturalHeight)); }
      var gap = lw ? Math.round(8 * s) : 0, x0 = Math.round((W - (lw + gap + tw)) / 2);
      if (logoImg) ctx.drawImage(logoImg, x0, y, lw, lh);
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(STORE, x0 + lw + gap, y + Math.round(lh / 2) + 1);
      y += lh + Math.round(8 * s);
      ctx.fillRect(M, y, inner, 2); y += Math.round(8 * s);                // garis tipis pemisah kepala
    }

    if (promo) {                                                            // ---- PROMO: pita hitam penuh lebar
      var bandH = Math.round(50 * s); ctx.fillRect(0, y, W, bandH);
      ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.font = font(32 * s, true); ctx.fillText('PROMO', M, y + bandH / 2 + 1);
      var pw = ctx.measureText('PROMO').width, nm = promo.name || '';
      if (nm) { var npx = fitOneLine(ctx, nm, inner - pw - 16, 24 * s, 14, true); ctx.font = font(npx, true); ctx.textAlign = 'right'; ctx.fillText(nm, W - M, y + bandH / 2 + 1); }
      ctx.fillStyle = '#000'; y += bandH + Math.round(10 * s);
    }

    // ---- nama produk
    var nameLines = tpl === 'MINIMAL' ? 4 : (tpl === 'BARCODE' || promo ? 2 : 3);
    var nameMax = (tpl === 'MINIMAL' ? 50 : (tpl === 'BARCODE' ? 30 : 40)) * s;
    var nf = fitText(ctx, label.product_name, inner, nameLines, Math.round(nameMax), Math.round(18 * s)); meta.nameTruncated = nf.truncated;
    y += drawLines(ctx, nf, W / 2, y, Math.round(4 * s), 'center') + Math.round(12 * s);

    // ---- harga
    if (promo) {
      var o = drawPrice(ctx, promo.normal_price, W / 2, y, inner, Math.round(28 * s), 16, true); y += o.h + Math.round(4 * s);
      var pp = drawPrice(ctx, promo.promo_price, W / 2, y, inner, Math.round(84 * s), 30, false); y += pp.h + Math.round(4 * s);
      if (promo.end_date) { ctx.textAlign = 'center'; ctx.font = font(20 * s, false); ctx.textBaseline = 'top'; ctx.fillText('Berlaku s/d ' + fmtDate(promo.end_date), W / 2, y); y += Math.round(26 * s); }
    } else {
      var pmax = tpl === 'MINIMAL' ? 110 : (tpl === 'BARCODE' ? 64 : (bcValue ? 70 : 92));
      var pr = drawPrice(ctx, label.price, W / 2, y, inner, Math.round(pmax * s), 28, false); y += pr.h + Math.round(6 * s);
    }

    // ---- barcode (nilai asli dari data; tidak pernah dikarang)
    if (tpl === 'BARCODE' || bcValue) {
      var barH = tpl === 'BARCODE' ? 80 : 56;
      if (bcValue) { var bi = drawBarcode(ctx, W, M, bcValue, y, barH); meta.barcode = bi.state; meta.barcodeInfo = bi; y += (bi.h || 0) + (bi.h ? Math.round(6 * s) : 0); }
      if (!bcValue || meta.barcode === 'skipped') { ctx.fillStyle = '#000'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.font = font(20 * s, false); ctx.fillText('(tanpa barcode)', W / 2, y); y += Math.round(26 * s); }
    }

    // ---- baris bawah STANDARD: satuan kiri, SKU kanan
    if (tpl === 'STANDARD' && !bcValue) {
      ctx.fillStyle = '#000'; ctx.textBaseline = 'top'; ctx.font = font(20 * s, false); ctx.textAlign = 'left'; ctx.fillText('/ ' + (label.unit_name || 'Pcs'), M, y);
      if (label.sku) { ctx.textAlign = 'right'; ctx.fillText(label.sku, W - M, y); }
      y += Math.round(26 * s);
    }

    // ---- garis potong (putus-putus) di bawah label + ruang sobek
    y += Math.round(4 * s);
    if (opts.cutLine) { for (var x = 0; x < W; x += 16) ctx.fillRect(x, y, 8, 2); y += 4; }
    var H = Math.max(40, Math.min(SCRATCH_H, y + Math.round(6 * s)));
    var out = document.createElement('canvas'); out.width = W; out.height = H;
    var oc = out.getContext('2d'); oc.fillStyle = '#fff'; oc.fillRect(0, 0, W, H); oc.drawImage(c, 0, 0, W, H, 0, 0, W, H);
    meta.height = H;
    return { canvas: out, meta: meta };
  }

  /** Label uji lebar cetak (tanpa data produk): bingkai selebar area cetak + penggaris 10 mm. Untuk memeriksa lebar & posisi di printer. */
  function renderCalibration(opts) {
    opts = opts || {}; var W = opts.dots || 384, H = 190, mm = Math.round(W / DPMM);
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, 4); ctx.fillRect(0, H - 4, W, 4); ctx.fillRect(0, 0, 4, H); ctx.fillRect(W - 4, 0, 4, H);
    for (var i = 1; i * 10 * DPMM < W; i++) ctx.fillRect(i * 10 * DPMM, 4, 2, 14 + (i % 2 ? 0 : 10));
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = font(34, true); ctx.fillText('LABEL UJI', W / 2, 70);
    ctx.font = font(22, false); ctx.fillText('Lebar bingkai = ' + mm + ' mm (' + W + ' titik)', W / 2, 108);
    ctx.fillText('Garis kecil = tiap 10 mm', W / 2, 138);
    ctx.font = font(18, false); ctx.fillText('TOKOQIA · AZQIA PRICE LABEL', W / 2, 168);
    return { canvas: c, meta: { template: 'KALIBRASI', barcode: 'none', nameTruncated: false, height: H } };
  }

  return { DPMM: DPMM, STORE: STORE, preload: preload, renderLabel: renderLabel, renderCalibration: renderCalibration, fmtPrice: fmtPrice, fitText: fitText };
})();
