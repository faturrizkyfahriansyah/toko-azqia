/**
 * js/router.js - router hash sederhana, tanpa framework/bundler (sesuai arsitektur PWA statis).
 * Dua area: #/shop/... (publik, tanpa login) dan #/internal/... (staf, wajib login kecuali /login).
 */
window.Router = (function () {
  var routes = []; // {pattern: RegExp, keys: [...], area, publicRoute, render}

  function register(path, area, render, publicRoute) {
    var keys = [];
    var pattern = path.replace(/:[^/]+/g, function (m) { keys.push(m.substring(1)); return '([^/]+)'; });
    routes.push({ regex: new RegExp('^' + pattern + '$'), keys: keys, area: area, render: render, publicRoute: !!publicRoute, path: path, lazySrcs: render && render.__lazySrcs });
  }

  /** Jalur tanpa query (#/shop/catalog?category=C1 -> /shop/catalog). Query dibaca modul sendiri dari location.hash. */
  function currentPath() {
    var h = location.hash || '#/shop/home';
    return h.replace(/^#/, '').split('?')[0];
  }

  function navigate(path) { location.hash = path; }

  function matchRoute(path) {
    for (var i = 0; i < routes.length; i++) {
      var m = routes[i].regex.exec(path);
      if (m) {
        var params = {};
        routes[i].keys.forEach(function (k, idx) { params[k] = decodeURIComponent(m[idx + 1]); });
        return { route: routes[i], params: params };
      }
    }
    return null;
  }

  // ---- keadaan navigasi ----
  var prefetched = false, navSeq = 0, lastPath = null, perfMarks = [], lastInput = 0, softTimer = null;
  var SOFT_OK = ['/internal/dashboard', '/internal/transactions', '/internal/products', '/internal/customers', '/internal/receivables', '/internal/orders', '/internal/suppliers',
    '/internal/payables', '/internal/cash', '/internal/expenses', '/internal/reports', '/internal/promos', '/internal/purchases'];   // halaman daftar/baca-saja; halaman berisi isian/keranjang TIDAK diperbarui otomatis
  ['pointerdown', 'keydown', 'input'].forEach(function (ev) { document.addEventListener(ev, function () { lastInput = Date.now(); }, true); });

  /** Pemuat modul malas: skrip modul diambil HANYA saat menu pertama kali dibuka (sekali), lalu dipakai ulang. */
  var scripts = {};
  function loadScript(src) {
    if (scripts[src]) return scripts[src];
    scripts[src] = new Promise(function (resolve, reject) {
      var el = document.createElement('script');
      el.src = src; el.async = false;
      el.onload = function () { resolve(); };
      el.onerror = function () { delete scripts[src]; el.remove(); reject(new Error('Modul belum bisa dimuat. Periksa koneksi internet lalu coba lagi.')); };
      document.head.appendChild(el);
    });
    return scripts[src];
  }
  /** lazy('internal/x.js' | [..], fn) -> fungsi render yang memuat skrip dulu (bila belum) lalu menjalankan fn(container, params). */
  function lazy(srcs, fn) {
    var list = [].concat(srcs);
    var f = function (container, params) {
      return Promise.all(list.map(loadScript)).then(function () { return fn(container, params); });
    };
    f.__lazySrcs = list;
    return f;
  }
  /** Muat modul di waktu senggang (setelah aplikasi terbuka) agar saat dibuka pertama kali sudah ada di cache peramban. Tidak di koneksi hemat data. */
  function prefetch(srcs) {
    var c = navigator.connection;
    if (c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ''))) return;
    var list = [].concat(srcs).filter(function (x) { return !scripts[x]; }), i = 0;
    function next() { if (i >= list.length) return; var x = list[i++]; loadScript(x).catch(function () {}).then(function () { setTimeout(next, 400); }); }
    var run = function () { next(); };
    if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 6000 }); else setTimeout(run, 3000);
  }

  function render() {
    var seq = ++navSeq;
    var path = currentPath();
    var matched = matchRoute(path);
    var appRoot = document.getElementById('app');
    var t0 = (window.performance && performance.now) ? performance.now() : Date.now();

    if (!matched) {
      appRoot.innerHTML = '<div class="content"><div class="empty-state"><h2>Halaman tidak ditemukan</h2><p>URL tidak dikenal.</p><a class="btn btn-primary" href="#/shop/home">Kembali ke Beranda</a></div></div>';
      appRoot.__shellKey = '';
      return;
    }

    var isInternal = matched.route.area === 'internal';
    document.body.className = isInternal ? 'area-internal' : 'area-shop';

    if (isInternal && !matched.route.publicRoute) {
      if (!Auth.requireInternalAuth()) return;
    }

    var samePage = (path === lastPath);
    var oldBox = document.getElementById('view-container');
    var keepH = (samePage && oldBox) ? oldBox.offsetHeight : 0, keepY = window.pageYOffset || 0;
    var reused = window.Layout ? (window.Layout.renderShell(appRoot, matched.route.area, path) === true) : false;
    var container = document.getElementById('view-container') || appRoot;
    // Kerangka dipakai ulang -> hanya ISI halaman diganti, dengan wadah baru: hasil permintaan lama yang datang terlambat jatuh ke wadah lama (sudah lepas) & diabaikan.
    if (reused && container !== appRoot) { var fresh = container.cloneNode(false); container.parentNode.replaceChild(fresh, container); container = fresh; }
    if (!samePage && container !== appRoot && container.classList) container.classList.add('route-enter');   // gerakan masuk halus (CSS; mati bila HP 'kurangi gerakan')
    if (keepH) container.style.minHeight = keepH + 'px';       // render ulang halaman yang sama: tinggi & posisi gulir dipertahankan
    if (isInternal && window.Auth && Auth.isLoggedIn()) { if (window.Offline) Offline.start(); if (window.Notify) Notify.start(); }
    if (isInternal && !matched.route.publicRoute && window.Auth && Auth.canAccess && !Auth.canAccess('#' + path)) {
      container.innerHTML = '<div class="empty-state"><h2>Tidak ada akses</h2><p>Halaman ini tidak tersedia untuk peran Anda.</p><a class="btn btn-primary" href="' + Auth.homePath() + '">Kembali</a></div>';
      if (window.Layout) window.Layout.highlightActive(path);
      lastPath = path;
      return;
    }
    // Tanpa spinner global: indikator lokal baru muncul bila halaman belum menampilkan apa-apa setelah 150 ms (data di cache -> tidak pernah terlihat).
    var spin = setTimeout(function () { if (seq === navSeq && container.isConnected && !container.firstChild) Utils.showLoading(container); }, 150);
    function settle(err) {
      clearTimeout(spin);
      if (container.style) container.style.minHeight = '';
      if (seq !== navSeq) return;                              // pengguna sudah pindah halaman: hasil lama diabaikan
      var ms = ((window.performance && performance.now) ? performance.now() : Date.now()) - t0;
      perfMarks.push({ path: path, ms: Math.round(ms), shellReused: reused, ok: !err });
      if (perfMarks.length > 60) perfMarks.shift();
      if (!samePage) window.scrollTo(0, 0); else if (keepY) window.scrollTo(0, keepY);
      if (!prefetched && !err && window.Auth && Auth.isLoggedIn() && isInternal) {   // setelah halaman pertama tampil: siapkan modul menu lain di waktu senggang
        prefetched = true;
        var want = [];
        routes.forEach(function (r) { if (r.area === 'internal' && r.lazySrcs && !r.publicRoute && Auth.canAccess && Auth.canAccess('#' + r.path)) r.lazySrcs.forEach(function (x) { if (want.indexOf(x) === -1) want.push(x); }); });
        prefetch(want);
      }
    }
    try {
      Promise.resolve(matched.route.render(container, matched.params)).then(function () { settle(); }, function (err) {
        console.error(err);
        settle(err);
        if (seq === navSeq && container.isConnected) errorView(container, err);
      });
    } catch (err) {
      settle(err);
      errorView(container, err);
    }
    lastPath = path;
    if (window.Layout) window.Layout.highlightActive(path);
  }

  /**
   * Perbarui halaman aktif diam-diam setelah data di belakang layar ternyata berubah. Dilewati bila pengguna sedang bekerja:
   * modal terbuka, sedang mengetik/fokus di isian, isian sudah diubah, atau baru menyentuh layar (<2,5 dtk).
   */
  function softRefresh() {
    clearTimeout(softTimer);
    softTimer = setTimeout(function () {
      var path = currentPath();
      if (SOFT_OK.indexOf(path) === -1) return;
      if (document.visibilityState === 'hidden') return;
      if (document.querySelector('.modal-backdrop')) return;
      var ae = document.activeElement;
      if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) || (ae && ae.isContentEditable)) return;
      if (Date.now() - lastInput < 2500) { softRefresh(); return; }
      var box = document.getElementById('view-container');
      if (box) {
        var dirty = Array.prototype.some.call(box.querySelectorAll('input, textarea, select'), function (el) {
          if (el.type === 'checkbox' || el.type === 'radio') return el.checked !== el.defaultChecked;
          return el.value !== (el.defaultValue === undefined ? '' : el.defaultValue) && el.type !== 'search' && el.type !== 'hidden';
        });
        if (dirty) return;
      }
      render();
    }, 250);
  }
  if (window.Api && Api.onBackgroundUpdate) Api.onBackgroundUpdate(function (info) { if (info.seq === navSeq) softRefresh(); });

  /** Kesalahan memuat halaman: pesan jelas + tombol Coba lagi (tidak pernah spinner tanpa akhir). */
  function errorView(container, err) {
    var net = err && (err.code === 'TIMEOUT' || err.code === 'NETWORK_ERROR');
    container.innerHTML = '<div class="empty-state"><h2>' + (net ? 'Tidak dapat memuat data' : 'Terjadi kesalahan') + '</h2><p>' + Utils.escapeHtml((err && err.message) || String(err)) + '</p>' +
      '<button class="btn btn-primary" id="route-retry">Coba lagi</button></div>';
    var b = container.querySelector('#route-retry');
    if (b) b.addEventListener('click', function () { render(); });
  }

  /** Banner koneksi: pengguna tahu kapan offline (tidak menunggu tanpa penjelasan). */
  function connBanner(show) {
    var b = document.getElementById('conn-banner');
    if (!b) { b = document.createElement('div'); b.id = 'conn-banner'; b.setAttribute('role', 'status'); b.textContent = 'Tidak ada koneksi internet. Data mungkin tidak terbaru.'; document.body.appendChild(b); }
    b.hidden = !show;
  }
  window.addEventListener('offline', function () { connBanner(true); });
  window.addEventListener('online', function () { connBanner(false); if (window.Utils && Utils.toast) Utils.toast('Koneksi kembali.', 'success'); });
  window.addEventListener('DOMContentLoaded', function () { if (navigator.onLine === false) connBanner(true); });

  window.addEventListener('hashchange', render);
  window.addEventListener('DOMContentLoaded', render);

  return {
    register: register, navigate: navigate, render: render, currentPath: currentPath, lazy: lazy, prefetch: prefetch, softRefresh: softRefresh,
    seq: function () { return navSeq; },
    /** Untuk pengujian & pengukuran: waktu render tiap perpindahan halaman (ms), dan apakah kerangka dipakai ulang. */
    perf: function () { return perfMarks.slice(); }
  };
})();
