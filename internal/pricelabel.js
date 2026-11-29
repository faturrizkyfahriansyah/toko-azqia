/**
 * internal/pricelabel.js - AZQIA PRICE LABEL: cetak label harga rak 60 x 42 mm dari data produk yang SUDAH ADA.
 * Modul ini BACA-SAJA terhadap produk: tidak mengubah nama, harga, stok, atau barcode. Riwayat cetak disimpan di sheet PRICE_LABEL_JOBS (backend 75_PriceLabel.gs).
 * Alur cetak sengaja DUA LANGKAH: (1) "Siapkan" = hitung ulang harga di server + gambar label; (2) "Cetak sekarang" = langsung kirim ke printer dari klik itu
 * (supaya jendela cetak browser tidak diblokir). Status memakai kata jujur: dialog dibuka / terkirim ke printer / gagal; "tercetak" hanya atas konfirmasi pengguna.
 */
window.Modules = window.Modules || {};
Modules.pricelabel = (function () {
  var TEMPLATES = [['STANDARD', 'Standar (nama, harga, satuan, SKU)'], ['MINIMAL', 'Minimal (nama + harga besar)'], ['BARCODE', 'Barcode (barcode jadi fokus)'], ['PROMO', 'Promo (harga coret + harga promo)']];
  var STATUS = { DIMINTA: ['Diminta, belum dikirim', 'grey'], DIALOG_DIBUKA: ['Dialog cetak dibuka', 'blue'], TERKIRIM_KE_PRINTER: ['Terkirim ke printer', 'blue'], GAGAL: ['Gagal', 'red'], DIKONFIRMASI_PENGGUNA: ['Dikonfirmasi tercetak oleh pengguna', 'green'] };
  var SHOW = 40, MAX_QTY = 200, MAX_TOTAL = 500, MAX_PRODUCTS = 100;
  var S;

  function esc(s) { return Utils.escapeHtml(String(s === undefined || s === null ? '' : s)); }
  function $(id) { return document.getElementById(id); }
  function rid() { return 'PL' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function rp(n) { return 'Rp ' + window.LabelRender.fmtPrice(n); }
  function fresh() {
    var pr = LabelPrint.loadPrefs();
    return { tab: 'print', products: null, categories: [], byId: {}, sel: [], search: '', cat: '', activeOnly: true, shown: SHOW, previewId: '', promoCache: {},
      opts: { template: pr.template || 'STANDARD', barcode: false, skuFallback: false, orientation: pr.orientation || LabelPrint.defaultOrientation(), rotateDir: pr.rotateDir || 'CW', cutLine: pr.cutLine !== false },
      priceMode: 'LATEST', fromJob: '', fromJobNote: '', ready: null, rid: '', busy: false };
  }
  function total() { return S.sel.reduce(function (a, x) { return a + (Number(x.qty) || 0); }, 0); }
  function validQty(q) { q = Number(q); return isFinite(q) && q === Math.floor(q) && q >= 1 && q <= MAX_QTY; }
  function invalidateReady() { S.ready = null; S.rid = ''; var r = $('pl-ready'); if (r) r.innerHTML = ''; var g = $('pl-go'); if (g) g.remove(); }

  // ---------- data produk (satu kali, pencarian di perangkat) ----------
  function loadProducts(force) {
    return Api.call('pricelabel.products', { refresh: !!force }, { timeoutMs: 30000 }).then(function (d) {
      S.products = d.products; S.categories = d.categories; S.byId = {}; d.products.forEach(function (p) { S.byId[p.product_id] = p; });
    });
  }
  function matches() {
    var q = S.search.toLowerCase();
    return S.products.filter(function (p) {
      if (S.activeOnly && !p.active) return false;
      if (S.cat && p.category_id !== S.cat) return false;
      if (!q) return true;
      return p.product_name.toLowerCase().indexOf(q) !== -1 || p.sku.toLowerCase().indexOf(q) !== -1 || p.barcode.toLowerCase().indexOf(q) !== -1;
    });
  }
  function indexOfSel(id) { for (var i = 0; i < S.sel.length; i++) if (S.sel[i].product_id === id) return i; return -1; }
  function addProduct(id, qty) {
    var i = indexOfSel(id);
    if (i !== -1) { S.sel[i].qty = Math.min(MAX_QTY, (Number(S.sel[i].qty) || 0) + (qty || 1)); }
    else if (S.sel.length >= MAX_PRODUCTS) { Utils.toast('Maksimal ' + MAX_PRODUCTS + ' produk per cetak.', 'error'); return; }
    else S.sel.push({ product_id: id, qty: qty || 1 });
    S.previewId = id; invalidateReady(); paintSelected(); paintResults(); paintPreview();
  }
  function removeProduct(id) { var i = indexOfSel(id); if (i !== -1) S.sel.splice(i, 1); if (S.previewId === id) S.previewId = S.sel.length ? S.sel[0].product_id : ''; invalidateReady(); paintSelected(); paintResults(); paintPreview(); }

  // ---------- gambar pratinjau (data lokal; promo ditanyakan ke server hanya untuk template PROMO) ----------
  function bcFor(p) {
    var bc = p.barcode ? String(p.barcode).trim() : '';
    if (bc && Code128.isValid(bc)) return bc;
    if (!bc && S.opts.skuFallback && p.sku && Code128.isValid(p.sku)) return p.sku;
    return '';
  }
  function labelFor(p) {
    return { product_id: p.product_id, product_name: p.product_name, sku: p.sku, unit_name: p.unit_name, price: p.selling_price, barcode_value: bcFor(p), promo: (S.promoCache[p.product_id] || {}).promo || null };
  }
  function paintPreview() {
    var box = $('pl-preview'); if (!box) return;
    var p = S.byId[S.previewId];
    if (!p) { box.innerHTML = '<div class="empty-state"><div class="empty-title">Pilih produk untuk melihat pratinjau</div></div>'; return; }
    if (S.opts.template === 'PROMO' && !S.promoCache[p.product_id]) {
      S.promoCache[p.product_id] = { loading: true };
      Api.call('pricelabel.prepare', { items: [{ product_id: p.product_id, qty: 1 }], template: 'PROMO' }).then(function (d) { S.promoCache[p.product_id] = { promo: d.labels[0] && d.labels[0].promo || null }; paintPreview(); })
        .catch(function () { S.promoCache[p.product_id] = { promo: null }; paintPreview(); });
    }
    var r = LabelRender.renderLabel(labelFor(p), { template: S.opts.template, barcode: S.opts.barcode, cutLine: S.opts.cutLine });
    r.canvas.className = 'pl-canvas'; r.canvas.setAttribute('aria-label', 'Pratinjau label ' + p.product_name);
    var notes = [];
    if (p.selling_price <= 0) notes.push('<div class="pl-warn">Harga jual belum diisi - label ini tidak bisa dicetak.</div>');
    if (!p.active) notes.push('<div class="pl-warn">Produk nonaktif.</div>');
    if (S.opts.barcode || S.opts.template === 'BARCODE') {
      if (r.meta.barcode === 'none' || r.meta.barcode === 'skipped') notes.push('<div class="pl-warn">' + (p.barcode ? 'Barcode produk tidak dapat dicetak sebagai Code 128.' : 'Produk belum punya barcode' + (S.opts.skuFallback ? ' (dan SKU tidak dapat dipakai).' : '.')) + '</div>');
      else if (!p.barcode) notes.push('<div class="pl-warn">Yang tercetak adalah SKU, bukan barcode produk.</div>');
      if (r.meta.barcode === 'small') notes.push('<div class="pl-warn">Barcode panjang: dicetak kecil, uji pindai dulu.</div>');
    }
    if (S.opts.template === 'PROMO' && !((S.promoCache[p.product_id] || {}).promo) && !(S.promoCache[p.product_id] || {}).loading) notes.push('<div class="pl-warn">Tidak ada promo aktif untuk produk ini; dicetak dengan harga normal.</div>');
    if (r.meta.nameTruncated) notes.push('<div class="pl-warn">Nama terlalu panjang, dipotong pada label.</div>');
    box.innerHTML = '';
    box.appendChild(r.canvas);
    var cap = document.createElement('div'); cap.className = 'muted pl-cap';
    cap.textContent = 'Ukuran asli 60 × 42 mm.' + (S.opts.orientation === 'ROTATED' ? ' Di kertas 58 mm label dicetak diputar 90° (sisi 42 mm melintang kertas).' : '');
    box.appendChild(cap); box.insertAdjacentHTML('beforeend', notes.join(''));
  }

  // ---------- daftar hasil & terpilih ----------
  function paintResults() {
    var host = $('pl-results'); if (!host || !S.products) return;
    var list = matches(), part = list.slice(0, S.shown);
    $('pl-count').textContent = list.length + ' produk ditemukan' + (S.sel.length ? ' · ' + S.sel.length + ' dipilih' : '');
    if (!list.length) { host.innerHTML = '<div class="empty-state"><div class="empty-title">Produk tidak ditemukan</div></div>'; $('pl-more').innerHTML = ''; return; }
    host.innerHTML = part.map(function (p) {
      var inSel = indexOfSel(p.product_id) !== -1;
      return '<div class="pl-row" data-id="' + esc(p.product_id) + '"><div class="pl-info"><div class="pl-name">' + esc(p.product_name) + '</div><div class="muted pl-sub">' + esc(p.sku) + (p.category_name ? ' · ' + esc(p.category_name) : '') + ' · ' +
        (p.selling_price > 0 ? rp(p.selling_price) : '<span class="pl-bad">harga kosong</span>') + (p.active ? '' : ' · <span class="pl-bad">nonaktif</span>') + (p.stock === 'habis' ? ' · stok habis' : '') + '</div></div>' +
        '<button type="button" class="btn ' + (inSel ? 'btn-secondary' : 'btn-primary') + ' btn-sm pl-add" aria-label="Tambah ' + esc(p.product_name) + '">' + (inSel ? '✓ +1' : '+ Tambah') + '</button></div>';
    }).join('');
    Utils.qsa('.pl-add', host).forEach(function (b) { b.addEventListener('click', function () { addProduct(b.closest('.pl-row').getAttribute('data-id'), 1); }); });
    $('pl-more').innerHTML = list.length > S.shown ? '<button type="button" class="btn btn-secondary btn-block" id="pl-more-btn">Tampilkan lebih banyak (' + (list.length - S.shown) + ')</button>' : '';
    var mb = $('pl-more-btn'); if (mb) mb.addEventListener('click', function () { S.shown += SHOW; paintResults(); });
  }
  function paintSelected() {
    var host = $('pl-sel'); if (!host) return;
    var t = total();
    $('pl-sel-title').textContent = 'Dipilih: ' + S.sel.length + ' produk · ' + t + ' label';
    $('pl-clear').style.display = S.sel.length ? '' : 'none';
    $('pl-prep').disabled = !S.sel.length;
    if (!S.sel.length) { host.innerHTML = '<div class="muted" style="padding:6px 0;">Belum ada produk dipilih. Cari produk lalu tekan + Tambah.</div>'; return; }
    host.innerHTML = S.sel.map(function (x) {
      var p = S.byId[x.product_id]; var bad = !p ? 'Produk tidak ditemukan' : (p.selling_price <= 0 ? 'Harga kosong - tidak bisa dicetak' : '');
      return '<div class="pl-row' + (x.product_id === S.previewId ? ' pl-cur' : '') + '" data-id="' + esc(x.product_id) + '"><div class="pl-info pl-pick"><div class="pl-name">' + esc(p ? p.product_name : x.product_id) + '</div>' +
        '<div class="muted pl-sub">' + (p ? rp(p.selling_price) : '') + (bad ? ' · <span class="pl-bad">' + bad + '</span>' : '') + '</div></div>' +
        '<div class="pl-qty"><button type="button" class="btn btn-secondary btn-sm pl-m" aria-label="Kurangi">−</button><input type="number" inputmode="numeric" min="1" max="' + MAX_QTY + '" class="pl-q" value="' + esc(x.qty) + '" aria-label="Jumlah label">' +
        '<button type="button" class="btn btn-secondary btn-sm pl-p" aria-label="Tambah">+</button><button type="button" class="btn btn-outline btn-sm pl-x" aria-label="Hapus">×</button></div></div>';
    }).join('');
    Utils.qsa('.pl-row', host).forEach(function (row) {
      var id = row.getAttribute('data-id'), i = indexOfSel(id), q = row.querySelector('.pl-q');
      function set(v) { S.sel[i].qty = v; invalidateReady(); $('pl-sel-title').textContent = 'Dipilih: ' + S.sel.length + ' produk · ' + total() + ' label'; }
      row.querySelector('.pl-pick').addEventListener('click', function () { S.previewId = id; paintSelected(); paintPreview(); });
      row.querySelector('.pl-m').addEventListener('click', function () { var v = Math.max(1, (Number(S.sel[i].qty) || 1) - 1); q.value = v; set(v); });
      row.querySelector('.pl-p').addEventListener('click', function () { var v = Math.min(MAX_QTY, (Number(S.sel[i].qty) || 0) + 1); q.value = v; set(v); });
      row.querySelector('.pl-x').addEventListener('click', function () { removeProduct(id); });
      q.addEventListener('input', function () { set(q.value === '' ? '' : Number(q.value)); q.classList.toggle('pl-invalid', !validQty(q.value)); });
      q.addEventListener('change', function () { if (!validQty(q.value)) { Utils.toast('Jumlah label harus bilangan bulat 1-' + MAX_QTY + '.', 'error'); } });
    });
  }

  // ---------- siapkan (langkah 1) ----------
  function problems() {
    var out = [];
    if (!S.sel.length) out.push('Pilih minimal satu produk.');
    S.sel.forEach(function (x) { if (!validQty(x.qty)) out.push('Jumlah label "' + ((S.byId[x.product_id] || {}).product_name || x.product_id) + '" tidak valid (bilangan bulat 1-' + MAX_QTY + ').'); });
    if (total() > MAX_TOTAL) out.push('Maksimal ' + MAX_TOTAL + ' label per cetak (sekarang ' + total() + ').');
    return out;
  }
  function payloadBase() {
    return { items: S.sel.map(function (x) { return { product_id: x.product_id, qty: Number(x.qty) }; }), template: S.opts.template, barcode_enabled: S.opts.barcode, sku_fallback: S.opts.skuFallback, orientation: S.opts.orientation, price_mode: S.priceMode, from_job_id: S.fromJob };
  }
  function prepare() {
    var pr = problems(), out = $('pl-ready');
    if (pr.length) { out.innerHTML = '<div class="pl-err">' + pr.map(esc).join('<br>') + '</div>'; return; }
    if (S.busy) return; S.busy = true;
    var btn = $('pl-prep'); btn.disabled = true; btn.innerHTML = '<span class="spinner-inline"></span> Menyiapkan...'; out.innerHTML = '';
    var base = payloadBase();
    Api.call('pricelabel.prepare', base, { timeoutMs: 45000 }).then(function (d) {
      var blocked = d.labels.filter(function (l) { return l.blocked; });
      if (blocked.length) {
        out.innerHTML = '<div class="pl-err"><b>Tidak bisa dicetak:</b><br>' + blocked.map(function (l) { var p = S.byId[l.product_id]; return '• ' + esc(p ? p.product_name : l.product_id) + ': ' + esc(l.error); }).join('<br>') + '<br>Hapus produk ini dari pilihan, atau perbaiki datanya di menu Produk, lalu coba lagi.</div>';
        return;
      }
      if (!S.rid) S.rid = rid();
      var shown = {}; d.labels.forEach(function (l) { var p = S.byId[l.product_id]; if (p) shown[l.product_id] = p.selling_price; });
      var req = Object.assign({}, base, { request_id: S.rid, client_printed: shown });
      return Api.call('pricelabel.job.create', req, { timeoutMs: 45000 }).then(function (c) {
        var job = LabelPrint.build(c.labels, { template: S.opts.template, barcode: S.opts.barcode, orientation: S.opts.orientation, rotateDir: S.opts.rotateDir, cutLine: S.opts.cutLine });
        S.ready = { server: c, job: job, status: c.status };
        LabelPrint.savePrefs({ template: S.opts.template, orientation: S.opts.orientation, rotateDir: S.opts.rotateDir, cutLine: S.opts.cutLine });
        showReady(d.warnings || []);
      });
    }).catch(function (e) { out.innerHTML = '<div class="pl-err">' + esc(e.message || 'Gagal menyiapkan label') + '</div>'; })
      .then(function () { S.busy = false; var b = $('pl-prep'); if (b) { b.disabled = !S.sel.length; b.textContent = 'Siapkan cetak'; } });
  }
  function showReady(srvWarn) {
    var r = S.ready, c = r.server, job = r.job, out = $('pl-ready'), warns = [];
    c.labels.forEach(function (l) { (l.warnings || []).forEach(function (w) { warns.push(l.product_name + ': ' + w); }); if (l.price_differs) warns.push(l.product_name + ': harga saat itu ' + rp(l.price) + ' berbeda dari harga sekarang ' + rp(l.current_price) + '.'); });
    warns = (srvWarn || []).concat(warns, job.warnings);
    if (c.mismatch) warns.push('Harga berubah sejak daftar dimuat (' + (c.mismatch_products || []).join(', ') + '). Label memakai harga TERBARU dari Sheets.');
    var lines = c.labels.map(function (l) { return '<div class="pl-sumrow"><span>' + esc(l.product_name) + '</span><span>' + l.qty + ' × ' + rp(l.price) + '</span></div>'; }).join('');
    out.innerHTML = '<div class="card pl-ready"><h3 style="margin-top:0;">Siap dicetak: ' + job.total + ' label (' + c.labels.length + ' produk)</h3>' + lines +
      (warns.length ? '<div class="pl-warnbox">' + warns.map(function (w) { return '<div>⚠ ' + esc(w) + '</div>'; }).join('') + '</div>' : '') +
      '<p class="hint">Harga di atas adalah ' + (S.priceMode === 'HISTORICAL' ? 'harga SAAT cetak lama (dari riwayat)' : 'harga terbaru dari Sheets') + '. Cetak lewat ' + (LabelPrint.inApp() ? 'Bluetooth aplikasi' : 'jalur printer yang dipilih di Pengaturan (otomatis: Serial/Bridge/Browser)') + '.</p>' +
      '<button type="button" class="btn btn-primary btn-block" id="pl-go">Cetak sekarang</button><div id="pl-status" class="pl-status"></div></div>';
    $('pl-go').addEventListener('click', go);
    out.scrollIntoView && out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  // ---------- cetak (langkah 2: harus langsung dari klik) ----------
  function setStatus(html) { var s = $('pl-status'); if (s) s.innerHTML = html; }
  function updateServer(status, method, note) {
    if (!S.ready) return Promise.resolve();
    S.ready.status = status;
    return Api.call('pricelabel.job.update', { job_id: S.ready.server.job_id, status: status, method: method || '', note: note || '' }).catch(function (e) { Utils.toast('Status cetak belum tersimpan di riwayat: ' + e.message, 'error'); });
  }
  function go(startAt) {
    var r = S.ready; if (!r) return; startAt = typeof startAt === 'number' ? startAt : 0;
    var btn = $('pl-go'); if (btn) btn.disabled = true;
    setStatus('<span class="spinner-inline"></span> Mengirim ke printer...');
    var p = LabelPrint.send(r.job, function (n, t) { setStatus('<span class="spinner-inline"></span> Terkirim ' + n + ' dari ' + t + ' label...'); }, startAt);   // dipanggil sinkron dari klik
    p.then(function (res) {
      var browser = res.adapter === 'browser';
      var st = browser ? 'DIALOG_DIBUKA' : 'TERKIRIM_KE_PRINTER';
      updateServer(st, res.adapter, '');
      setStatus('<div class="pl-ok">' + (browser ? '<b>Dialog cetak dibuka.</b> Pilih printer dan ukuran kertas label di dialog, lalu cetak. Aplikasi tidak bisa memastikan label sudah keluar.' :
        '<b>Data ' + res.total + ' label terkirim ke printer</b> (jalur: ' + esc(res.adapter) + '). Aplikasi tidak bisa memastikan label sudah keluar dengan benar.') + '</div>' +
        '<p class="hint">Lihat hasil di printer. Jika sudah benar, tekan tombol di bawah. Jika belum keluar / salah, tekan Cetak ulang.</p>' +
        '<div class="field-row"><button type="button" class="btn btn-primary" id="pl-confirm">Tandai sudah tercetak</button><button type="button" class="btn btn-outline" id="pl-again">Cetak ulang</button></div>');
      $('pl-confirm').addEventListener('click', function () { this.disabled = true; updateServer('DIKONFIRMASI_PENGGUNA', '', '').then(function () { setStatus('<div class="pl-ok"><b>Dikonfirmasi tercetak oleh Anda.</b> Tersimpan di Riwayat.</div>'); }); });
      $('pl-again').addEventListener('click', function () { go(0); });
    }).catch(function (e) {
      var sent = e && e.sent || 0, msg = (e && e.message) || 'Printer tidak merespons';
      updateServer('GAGAL', '', msg + (sent ? ' (terkirim ' + sent + ' dari ' + r.job.total + ')' : ''));
      setStatus('<div class="pl-err"><b>Gagal mencetak:</b> ' + esc(msg) + (sent ? '<br>Sebelum gagal sudah terkirim ' + sent + ' dari ' + r.job.total + ' label (sebagian mungkin sudah keluar).' : '<br>Belum ada label yang terkirim.') + '</div>' +
        '<div class="field-row">' + (sent ? '<button type="button" class="btn btn-primary" id="pl-resume">Lanjutkan dari label ke-' + (sent + 1) + '</button>' : '') + '<button type="button" class="btn btn-outline" id="pl-retry">Ulangi dari awal</button></div>');
      var rs = $('pl-resume'); if (rs) rs.addEventListener('click', function () { go(sent); });
      $('pl-retry').addEventListener('click', function () { go(0); });
    }).then(function () { var b = $('pl-go'); if (b) b.disabled = false; });
  }
  function printCalibration() {
    var out = $('pl-ready');
    try {
      var job = LabelPrint.build([{ product_name: 'Label uji', qty: 1 }], { orientation: S.opts.orientation, rotateDir: S.opts.rotateDir, calibration: true });
      out.innerHTML = '<div class="card"><div id="pl-status" class="pl-status"><span class="spinner-inline"></span> Mengirim label uji...</div></div>';
      LabelPrint.send(job).then(function (res) { setStatus('<div class="pl-ok">' + (res.adapter === 'browser' ? 'Dialog cetak label uji dibuka.' : 'Label uji terkirim ke printer.') + ' Ukur bingkai hasilnya: harus 60 × 42 mm.</div>'); })
        .catch(function (e) { setStatus('<div class="pl-err">Gagal mencetak label uji: ' + esc(e.message) + '</div>'); });
    } catch (e) { out.innerHTML = '<div class="pl-err">' + esc(e.message) + '</div>'; }
  }

  // ---------- riwayat ----------
  function badge(st) { var s = STATUS[st] || [st, 'grey']; return '<span class="badge ' + s[1] + '">' + esc(s[0]) + '</span>'; }
  function loadHistory() {
    var host = $('pl-hist'); if (!host) return Promise.resolve(); Utils.showLoading(host);
    return Api.call('pricelabel.history.list', { limit: 40 }).then(function (d) {
      if (!d.jobs.length) { host.innerHTML = '<div class="empty-state"><div class="empty-title">Belum ada riwayat cetak label</div></div>'; return; }
      host.innerHTML = d.jobs.map(function (j) {
        return '<div class="pl-hrow" data-id="' + esc(j.job_id) + '"><div><div class="pl-name">' + esc(Utils.formatDate(j.created_at)) + '</div><div class="muted pl-sub">' + esc(j.user_name) + ' · ' + esc(j.template) + (j.barcode_enabled ? ' + barcode' : '') + ' · ' + j.product_count + ' produk · ' + j.total_labels + ' label</div></div><div>' + badge(j.status) + '</div></div><div class="pl-hdet" id="pld-' + esc(j.job_id) + '"></div>';
      }).join('');
      Utils.qsa('.pl-hrow', host).forEach(function (r) { r.addEventListener('click', function () { openJob(r.getAttribute('data-id')); }); });
    }).catch(function (e) { host.innerHTML = '<div class="empty-state"><h2>Tidak dapat memuat riwayat</h2><p>' + esc(e.message) + '</p></div>'; });
  }
  function openJob(id) {
    var box = $('pld-' + id); if (!box) return;
    if (box.innerHTML) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="muted" style="padding:8px;">Memuat...</div>';
    Api.call('pricelabel.history.get', { job_id: id }).then(function (j) {
      var diff = j.items.filter(function (i) { return i.exists && i.current_price !== i.price; }).length;
      box.innerHTML = '<div class="pl-det">' + j.items.map(function (i) {
        return '<div class="pl-sumrow"><span>' + esc(i.product_name) + (i.exists ? '' : ' <span class="pl-bad">(sudah dihapus)</span>') + '</span><span>' + i.qty + ' × ' + rp(i.price) + (i.exists && i.current_price !== i.price ? ' <span class="pl-bad">(sekarang ' + rp(i.current_price) + ')</span>' : '') + '</span></div>';
      }).join('') + (j.note ? '<div class="muted">Catatan: ' + esc(j.note) + '</div>' : '') +
        '<div class="field-row" style="margin-top:8px;"><button type="button" class="btn btn-primary btn-sm" data-m="LATEST">Cetak ulang (harga terbaru)</button>' + (diff ? '<button type="button" class="btn btn-secondary btn-sm" data-m="HISTORICAL">Cetak ulang (harga saat itu)</button>' : '') + '</div></div>';
      Utils.qsa('button[data-m]', box).forEach(function (b) { b.addEventListener('click', function (ev) { ev.stopPropagation(); reload(j, b.getAttribute('data-m')); }); });
    }).catch(function (e) { box.innerHTML = '<div class="pl-err">' + esc(e.message) + '</div>'; });
  }
  function reload(j, mode) {
    S.sel = []; j.items.forEach(function (i) { if (i.exists && S.byId[i.product_id]) S.sel.push({ product_id: i.product_id, qty: i.qty }); });
    var lost = j.items.length - S.sel.length;
    S.opts.template = j.template; S.opts.barcode = !!j.barcode_enabled; S.priceMode = mode; S.fromJob = mode === 'HISTORICAL' ? j.job_id : '';
    S.fromJobNote = mode === 'HISTORICAL' ? 'Mode cetak ulang: HARGA SAAT ITU (dari riwayat), bukan harga sekarang.' : '';
    S.previewId = S.sel.length ? S.sel[0].product_id : ''; invalidateReady(); S.tab = 'print'; draw();
    if (lost) Utils.toast(lost + ' produk dari riwayat sudah tidak ada dan dilewati.', 'error');
  }

  // ---------- kerangka ----------
  function optsHtml() {
    var o = S.opts;
    return '<div class="card"><h3 style="margin-top:0;">Pengaturan label</h3>' +
      '<div class="field"><label for="pl-tpl">Template</label><select id="pl-tpl">' + TEMPLATES.map(function (t) { return '<option value="' + t[0] + '"' + (o.template === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select></div>' +
      '<label class="pl-check"><input type="checkbox" id="pl-bc"' + (o.barcode ? ' checked' : '') + '> Cetak barcode (Code 128) <span class="muted">- bawaan mati</span></label>' +
      '<label class="pl-check" id="pl-skuw" style="' + (o.barcode ? '' : 'display:none;') + '"><input type="checkbox" id="pl-sku"' + (o.skuFallback ? ' checked' : '') + '> Pakai SKU bila produk belum punya barcode <span class="muted">(bukan barcode produk)</span></label>' +
      '<div class="field"><label for="pl-ori">Arah cetak</label><select id="pl-ori"><option value="ROTATED"' + (o.orientation === 'ROTATED' ? ' selected' : '') + '>Diputar 90° (kertas 58 mm)</option><option value="LANDSCAPE"' + (o.orientation === 'LANDSCAPE' ? ' selected' : '') + '>Mendatar (kertas 80 mm)</option></select></div>' +
      '<div class="field" id="pl-dirw" style="' + (o.orientation === 'ROTATED' ? '' : 'display:none;') + '"><label for="pl-dir">Putaran</label><select id="pl-dir"><option value="CW"' + (o.rotateDir === 'CW' ? ' selected' : '') + '>Searah jarum jam</option><option value="CCW"' + (o.rotateDir === 'CCW' ? ' selected' : '') + '>Berlawanan jarum jam</option></select></div>' +
      '<label class="pl-check"><input type="checkbox" id="pl-cut"' + (o.cutLine ? ' checked' : '') + '> Garis potong di tepi label <span class="muted">(kertas gulungan tanpa celah)</span></label></div>';
  }
  function wireOpts() {
    function chg() { invalidateReady(); paintPreview(); }
    $('pl-tpl').addEventListener('change', function () { S.opts.template = this.value; chg(); });
    $('pl-bc').addEventListener('change', function () { S.opts.barcode = this.checked; $('pl-skuw').style.display = this.checked ? '' : 'none'; if (!this.checked) { S.opts.skuFallback = false; $('pl-sku').checked = false; } chg(); });
    $('pl-sku').addEventListener('change', function () { S.opts.skuFallback = this.checked; chg(); });
    $('pl-ori').addEventListener('change', function () { S.opts.orientation = this.value; $('pl-dirw').style.display = this.value === 'ROTATED' ? '' : 'none'; chg(); });
    $('pl-dir').addEventListener('change', function () { S.opts.rotateDir = this.value; chg(); });
    $('pl-cut').addEventListener('change', function () { S.opts.cutLine = this.checked; chg(); });
  }
  function printTabHtml() {
    return (S.fromJobNote ? '<div class="pl-warnbox">' + esc(S.fromJobNote) + ' <button type="button" class="btn btn-outline btn-sm" id="pl-latest">Pakai harga terbaru</button></div>' : '') +
      '<div class="card"><h3 style="margin-top:0;">1. Pilih produk</h3><div class="search-box"><input id="pl-search" type="search" placeholder="Cari nama, SKU, atau barcode" autocomplete="off" value="' + esc(S.search) + '"></div>' +
      '<div class="field-row"><select id="pl-cat" aria-label="Kategori"><option value="">Semua kategori</option>' + S.categories.map(function (c) { return '<option value="' + esc(c.category_id) + '"' + (S.cat === c.category_id ? ' selected' : '') + '>' + esc(c.category_name) + '</option>'; }).join('') + '</select>' +
      '<label class="pl-check" style="margin:0;"><input type="checkbox" id="pl-act"' + (S.activeOnly ? ' checked' : '') + '> Aktif saja</label></div>' +
      '<div id="pl-count" class="muted"></div><div id="pl-results"></div><div id="pl-more"></div>' +
      '<div class="field-row" style="margin-top:8px;"><button type="button" class="btn btn-outline btn-sm" id="pl-all">Tambahkan semua hasil (maks ' + MAX_PRODUCTS + ')</button></div></div>' +
      '<div class="card"><div class="pl-selhead"><h3 id="pl-sel-title" style="margin:0;">Dipilih</h3><button type="button" class="btn btn-outline btn-sm" id="pl-clear">Kosongkan</button></div><div id="pl-sel"></div></div>' +
      optsHtml() +
      '<div class="card"><h3 style="margin-top:0;">Pratinjau</h3><div id="pl-preview"></div></div>' +
      '<button type="button" class="btn btn-primary btn-block" id="pl-prep" disabled>Siapkan cetak</button>' +
      '<div class="field-row" style="margin-top:8px;"><button type="button" class="btn btn-outline btn-sm" id="pl-cal">Cetak label uji (cek ukuran)</button></div><div id="pl-ready" style="margin-top:12px;"></div>';
  }
  function draw() {
    var host = $('pl-body'); if (!host) return;
    Utils.qsa('.tabs button', document).forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-t') === S.tab); });
    if (S.tab === 'hist') { host.innerHTML = '<div id="pl-hist"></div>'; loadHistory(); return; }
    host.innerHTML = printTabHtml();
    wireOpts(); paintResults(); paintSelected(); paintPreview();
    $('pl-search').addEventListener('input', Utils.debounce(function (e) { S.search = e.target.value.trim(); S.shown = SHOW; paintResults(); }, 200));
    $('pl-cat').addEventListener('change', function () { S.cat = this.value; S.shown = SHOW; paintResults(); });
    $('pl-act').addEventListener('change', function () { S.activeOnly = this.checked; S.shown = SHOW; paintResults(); });
    $('pl-all').addEventListener('click', function () {
      var list = matches(), added = 0; list.forEach(function (p) { if (S.sel.length < MAX_PRODUCTS && indexOfSel(p.product_id) === -1) { S.sel.push({ product_id: p.product_id, qty: 1 }); added++; } });
      if (list.length > added + 0 && S.sel.length >= MAX_PRODUCTS) Utils.toast('Dibatasi ' + MAX_PRODUCTS + ' produk per cetak.', 'error');
      if (added && !S.previewId) S.previewId = S.sel[0].product_id; invalidateReady(); paintSelected(); paintResults(); paintPreview();
    });
    $('pl-clear').addEventListener('click', function () { S.sel = []; S.previewId = ''; invalidateReady(); paintSelected(); paintResults(); paintPreview(); });
    $('pl-prep').addEventListener('click', prepare);
    $('pl-cal').addEventListener('click', printCalibration);
    var lt = $('pl-latest'); if (lt) lt.addEventListener('click', function () { S.priceMode = 'LATEST'; S.fromJob = ''; S.fromJobNote = ''; invalidateReady(); draw(); });
  }
  function render(container) {
    S = fresh();
    container.innerHTML = '<h1 class="page-title">Label Harga</h1><p class="muted" style="margin-top:-6px;">Label rak 60 × 42 mm. Hanya membaca data produk; tidak mengubah harga atau stok.</p>' +
      '<div class="tabs"><button type="button" data-t="print" class="active">Cetak</button><button type="button" data-t="hist">Riwayat</button></div><div id="pl-body"></div>';
    Utils.qsa('.tabs button', container).forEach(function (b) { b.addEventListener('click', function () { S.tab = b.getAttribute('data-t'); draw(); }); });
    var host = $('pl-body'); Utils.showLoading(host);
    return loadProducts(false).then(draw).catch(function (e) {
      host.innerHTML = '<div class="empty-state"><h2>Tidak dapat memuat produk</h2><p>' + esc(e.message) + '</p><button class="btn btn-primary" id="pl-retry-load">Coba lagi</button></div>';
      $('pl-retry-load').addEventListener('click', function () { render(container); });
    });
  }
  return { render: render };
})();
