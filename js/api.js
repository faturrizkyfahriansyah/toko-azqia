/**
 * js/api.js - satu titik komunikasi ke backend Apps Script Web App.
 * BASE URL diisi di config.js setelah deploy (docs/DEPLOYMENT.md TAHAP 11).
 */
window.Api = (function () {
  function baseUrl() {
    var url = (window.TOKO_AZQIA_CONFIG && window.TOKO_AZQIA_CONFIG.apiBaseUrl) || '';
    if (!url) throw new Error('API belum dikonfigurasi. Isi apiBaseUrl di js/config.js (lihat docs/DEPLOYMENT.md TAHAP 11).');
    return url;
  }

  function ApiClientError(code, message) {
    this.code = code; this.message = message; this.name = 'ApiClientError';
  }
  ApiClientError.prototype = Object.create(Error.prototype);

  // ---- Pengukuran performa (di memori, tanpa data pribadi) ----
  var perfLog = [], perfFail = 0, perfTimeout = 0;
  function record(action, ms, ok, code) {
    perfLog.push({ a: action, ms: ms, ok: ok });
    if (perfLog.length > 200) perfLog.shift();
    if (!ok) { perfFail++; if (code === 'TIMEOUT') perfTimeout++; }
  }
  function perf() {
    var ms = perfLog.map(function (x) { return x.ms; }).sort(function (x, y) { return x - y; });
    var pick = function (q) { return ms.length ? ms[Math.min(ms.length - 1, Math.floor(q * ms.length))] : 0; };
    return { calls: perfLog.length, p50: pick(0.5), p95: pick(0.95), failures: perfFail, timeouts: perfTimeout };
  }
  /** Batas waktu permintaan (bawaan 25 dtk; dapat diubah lewat config apiTimeoutMs atau opts.timeoutMs). Tidak ada loading tanpa akhir. */
  function timeoutMs(opts) { return (opts && opts.timeoutMs) || (window.TOKO_AZQIA_CONFIG && window.TOKO_AZQIA_CONFIG.apiTimeoutMs) || 25000; }

  function rawCall(action, payload, opts) {
    var token = (window.Auth && window.Auth.getToken()) || '';
    var started = Date.now(), timer = null, ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    // Promise.resolve().then(...) memastikan call() SELALU mengembalikan Promise, termasuk saat
    // baseUrl() throw (belum dikonfigurasi) - supaya pemanggil yang pakai .catch() selalu bisa
    // menangkap errornya dan menampilkan pesan yang jelas, bukan membuat UI macet diam-diam
    // (mis. tombol tetap tertulis "Memproses..." selamanya karena exception tidak pernah ditangkap).
    var work = Promise.resolve().then(function () {
      return fetch(baseUrl(), {
        signal: ctl ? ctl.signal : undefined,
        method: 'POST',
        // text/plain menghindari CORS preflight OPTIONS yang tidak didukung Apps Script Web App.
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: action, token: token, payload: payload || {} })
      });
    })
      .then(function (res) { return res.json(); })
      .then(function (json) {
        if (!json.success) {
          if (json.errorCode === 'SESSION_EXPIRED' && window.Auth) {
            window.Auth.clearSession();
            location.hash = '#/internal/login';
          }
          throw new ApiClientError(json.errorCode, json.message);
        }
        return json.data;
      })
      .catch(function (err) {
        if (err instanceof ApiClientError) throw err;
        // Pertahankan pesan asli untuk error konfigurasi (bukan masalah jaringan) supaya tidak
        // menyesatkan - hanya error fetch/network sungguhan yang dijadikan pesan generik di bawah.
        if (err && /apiBaseUrl belum diisi|API belum dikonfigurasi/.test(err.message || '')) {
          throw new ApiClientError('CONFIG_ERROR', err.message);
        }
        throw new ApiClientError('NETWORK_ERROR', 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.');
      });
    var limit = new Promise(function (resolve, reject) {
      timer = setTimeout(function () {
        if (ctl) { try { ctl.abort(); } catch (e) {} }
        reject(new ApiClientError('TIMEOUT', 'Server terlalu lama menjawab. Periksa koneksi lalu coba lagi.'));
      }, timeoutMs(opts));
    });
    return Promise.race([work, limit]).then(function (v) {
      clearTimeout(timer); record(action, Date.now() - started, true); if (window.Offline) Offline.noteOk(); return v;
    }, function (err) {
      clearTimeout(timer); record(action, Date.now() - started, false, err && err.code);
      if (window.Offline && err && (err.code === 'NETWORK_ERROR' || err.code === 'TIMEOUT')) Offline.noteFail();
      throw err;
    });
  }

  // ---- Cache pintar: stale-while-revalidate + gabungan permintaan + pencegahan permintaan ganda ----
  // POLICY[aksi] = [detik "segar" (tanpa jaringan sama sekali), detik "boleh ditampilkan dulu" (tampil langsung, diperbarui di belakang)].
  // HANYA bacaan yang aman. Yang WAJIB divalidasi langsung (pos.*, pembayaran, stok kasir, notifikasi, chat, opname, pengaturan harga) TIDAK ada di sini.
  var POLICY = {
    // jarang berubah
    'public.categories': [120, 3600], 'public.storeInfo': [300, 3600], 'category.list': [120, 3600], 'unit.list': [300, 3600], 'bankAccount.list': [120, 3600], 'delivery.get': [120, 3600], 'productUnit.list': [60, 600],
    // daftar kerja harian
    'product.list': [20, 600], 'supplier.list': [30, 600], 'customer.list': [20, 600], 'promo.list': [20, 600], 'settings.get': [60, 600], 'user.list': [60, 600], 'public.products': [30, 600],
    // angka yang bergerak: segar singkat, lalu tampil dulu + perbarui di belakang
    'dashboard.summary': [15, 300], 'dashboard.charts': [60, 600], 'receivable.list': [10, 300], 'receivable.customers': [10, 300], 'receivable.customerDetail': [10, 300], 'payable.list': [10, 300],
    'sale.list': [10, 300], 'sale.detail': [60, 600], 'order.list': [8, 120], 'cash.list': [10, 300], 'expense.list': [20, 300], 'purchase.list': [20, 300],
    'report.sales': [30, 600], 'report.productsSold': [30, 600], 'report.grossProfit': [30, 600], 'stock.ledger': [15, 300], 'audit.log.list': [30, 300]
  };
  // Boleh digabung dalam satu permintaan 'api.batch' (daftar yang sama ada di backend: BATCHABLE_ACTIONS).
  var BATCHABLE = { 'dashboard.summary': 1, 'dashboard.charts': 1, 'product.list': 1, 'productUnit.list': 1, 'category.list': 1, 'unit.list': 1, 'supplier.list': 1, 'customer.list': 1, 'promo.list': 1, 'settings.get': 1, 'user.list': 1,
    'receivable.list': 1, 'receivable.customers': 1, 'receivable.customerDetail': 1, 'payable.list': 1, 'sale.list': 1, 'sale.detail': 1, 'order.list': 1, 'cash.list': 1, 'expense.list': 1, 'purchase.list': 1,
    'report.sales': 1, 'report.productsSold': 1, 'report.grossProfit': 1, 'stock.ledger': 1, 'bankAccount.list': 1, 'delivery.get': 1, 'audit.log.list': 1 };
  var STATIC_KEEP = { 'public.categories': 1, 'public.storeInfo': 1, 'category.list': 1, 'unit.list': 1, 'bankAccount.list': 1, 'delivery.get': 1, 'productUnit.list': 1, 'public.products': 1 };
  var INVALIDATE = { 'category.': 'category.list', 'unit.': 'unit.list', 'bankAccount.': 'bankAccount.list', 'delivery.': 'delivery.get', 'productUnit.': 'productUnit.list', 'public.checkout': 'public.products', 'product.': 'public.products' };
  var READ_RE = /\.(list|get|detail|summary|threads|messages|stats|status|preview|ledger|info|charts|customers|customerDetail|snapshot|track|me|products|categories|storeInfo|qrisInfo|orders|statusBatch|monitor|productsSold|sales|grossProfit|stock|lowStock)$/;
  var NOT_A_WRITE = { 'notify.flush': 1, 'notification.markRead': 1, 'auth.refresh': 1, 'profile.verifyPin': 1, 'public.customer.otp': 1, 'public.customer.login': 1, 'system.reconcile': 0 };
  function isRead(action) { return !!POLICY[action] || READ_RE.test(action) || NOT_A_WRITE[action] === 1; }
  var MAX_ENTRIES = 80, MAX_BYTES = 1500000;
  var cache = {}, order = [], inflight = {}, staleServed = {}, bgListeners = [];
  var cacheHits = 0, staleHits = 0, dedupHits = 0, batchCalls = 0, batchedActions = 0, batchOff = false, lastOfflineToast = 0;
  function keyOf(action, payload) { return action + '|' + JSON.stringify(payload || {}); }
  function clone(v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); }
  function dropCache(listAction) { Object.keys(cache).forEach(function (k) { if (k.indexOf(listAction + '|') === 0) forget(k); }); }
  function forget(k) { delete cache[k]; var i = order.indexOf(k); if (i !== -1) order.splice(i, 1); }
  function dropAllExceptStatic() { Object.keys(cache).forEach(function (k) { if (!STATIC_KEEP[k.split('|')[0]]) forget(k); }); }
  function store(k, data) {
    var json = JSON.stringify(data);
    if (json.length > MAX_BYTES) { forget(k); return; }
    if (!cache[k]) order.push(k);
    cache[k] = { v: JSON.parse(json), j: json, t: Date.now() };    // salinan milik cache: pemanggil tidak bisa mengubah isi cache
    while (order.length > MAX_ENTRIES) forget(order[0]);
  }
  function seqNow() { return (window.Router && window.Router.seq) ? window.Router.seq() : 0; }

  // ---- gabungan permintaan: bacaan yang dipicu dalam satu "tick" dikirim sebagai SATU permintaan api.batch ----
  var queue = [], flushTimer = null;
  function netRead(action, payload, opts) {
    if (!BATCHABLE[action] || batchOff) return rawCall(action, payload, opts);
    return new Promise(function (resolve, reject) {
      queue.push({ action: action, payload: payload || {}, opts: opts, resolve: resolve, reject: reject });
      if (!flushTimer) flushTimer = setTimeout(flush, 0);
    });
  }
  function individually(items) { items.forEach(function (it) { rawCall(it.action, it.payload, it.opts).then(it.resolve, it.reject); }); }
  function flush() {
    flushTimer = null;
    var q = queue; queue = [];
    if (!q.length) return;
    if (q.length === 1) { individually(q); return; }
    batchCalls++; batchedActions += q.length;
    var t = 0; q.forEach(function (it) { t = Math.max(t, timeoutMs(it.opts)); });
    rawCall('api.batch', { calls: q.map(function (it) { return { action: it.action, payload: it.payload }; }) }, { timeoutMs: t }).then(function (data) {
      if (!data || !Array.isArray(data.results) || data.results.length !== q.length) { batchOff = true; individually(q); return; }   // jawaban tidak dikenali (server lama): kirim satu per satu
      var res = data.results;
      q.forEach(function (it, i) {
        var r = res[i];
        if (r && r.ok) it.resolve(r.data); else it.reject(new ApiClientError((r && r.code) || 'INTERNAL_ERROR', (r && r.message) || 'Terjadi kesalahan pada sistem.'));
      });
    }, function (err) {
      // Backend lama (belum ada api.batch) -> matikan penggabungan & kirim satu per satu; aplikasi tetap jalan.
      if (err && (err.code === 'NOT_FOUND' || err.code === 'FORBIDDEN')) { batchOff = true; individually(q); return; }
      q.forEach(function (it) { it.reject(err); });
    });
  }

  function notifyUpdated(k, action) {
    var seq = staleServed[k];
    delete staleServed[k];
    bgListeners.forEach(function (fn) { try { fn({ key: k, action: action, seq: seq }); } catch (e) {} });
  }
  /** Perbarui di belakang (tanpa mengganggu layar); hanya bila datanya berbeda, pemakai diberi tahu. Gagal = data lama tetap dipakai. */
  function revalidate(action, payload, k) {
    if (inflight[k]) return;
    var p = netRead(action, payload).then(function (data) {
      var old = cache[k], json = JSON.stringify(data), changed = !old || old.j !== json;
      store(k, data);
      if (changed) notifyUpdated(k, action); else delete staleServed[k];
      return data;
    });
    inflight[k] = p;
    var done = function () { if (inflight[k] === p) delete inflight[k]; };
    p.then(done, done);
    p.catch(function () {});
  }

  /**
   * call(): (1) bacaan aman: data segar langsung dari cache tanpa jaringan; data agak lama ditampilkan DULU lalu diperbarui di belakang;
   * (2) permintaan identik yang masih berjalan dipakai bersama; (3) bacaan yang dipicu bersamaan digabung jadi satu permintaan;
   * (4) tulis yang sukses membersihkan cache terkait; (5) jaringan gagal -> data terakhir yang pernah dimuat tetap ditampilkan (bacaan saja).
   * opts.fresh = true memaksa ambil dari server.
   */
  function call(action, payload, opts) {
    var k = keyOf(action, payload), pol = POLICY[action], fresh = opts && opts.fresh;
    if (pol && !fresh) {
      var e = cache[k];
      if (e) {
        var age = (Date.now() - e.t) / 1000;
        if (age < pol[0]) { cacheHits++; return Promise.resolve(clone(e.v)); }
        if (age < pol[1]) { staleHits++; staleServed[k] = seqNow(); revalidate(action, payload, k); return Promise.resolve(clone(e.v)); }
      }
    }
    if (inflight[k]) { dedupHits++; return inflight[k].then(clone); }
    var p = (pol ? netRead(action, payload, opts) : rawCall(action, payload, opts)).then(function (data) {
      if (pol) { store(k, data); delete staleServed[k]; }
      else if (!isRead(action)) {
        dropAllExceptStatic();
        Object.keys(INVALIDATE).forEach(function (pre) { if (action.indexOf(pre) === 0) dropCache(INVALIDATE[pre]); });
        if (action === 'auth.login' || action === 'auth.logout') { cache = {}; order = []; staleServed = {}; }
      }
      return data;
    });
    if (pol) {                                                   // jaringan putus/lambat: tampilkan data terakhir yang pernah dimuat
      p = p.catch(function (err) {
        var old = cache[k];
        if (old && err && (err.code === 'NETWORK_ERROR' || err.code === 'TIMEOUT') && (Date.now() - old.t) < 86400000) {
          if (Date.now() - lastOfflineToast > 30000 && window.Utils && Utils.toast) { lastOfflineToast = Date.now(); Utils.toast('Koneksi bermasalah. Menampilkan data terakhir yang tersimpan.', 'info'); }
          return clone(old.v);
        }
        throw err;
      });
    }
    inflight[k] = p;
    var done = function () { if (inflight[k] === p) delete inflight[k]; };
    p.then(done, done);
    return p;
  }

  return {
    call: call, ApiClientError: ApiClientError,
    /** Dipanggil bila data yang tadi ditampilkan dari cache ternyata berubah di server ({key, action, seq}). */
    onBackgroundUpdate: function (fn) { bgListeners.push(fn); },
    /** Buang cache tertentu (awalan nama aksi) atau semuanya. */
    invalidate: function (prefix) { Object.keys(cache).forEach(function (k) { if (!prefix || k.indexOf(prefix) === 0) forget(k); }); },
    perf: function () { var r = perf(); r.cacheHits = cacheHits; r.staleHits = staleHits; r.dedupHits = dedupHits; r.batchCalls = batchCalls; r.batchedActions = batchedActions; r.batchOff = batchOff; return r; },
    /** Untuk pengujian: catatan nama aksi yang benar-benar dikirim ke server. */
    _wire: function () { return perfLog.map(function (x) { return x.a; }); }
  };
})();
