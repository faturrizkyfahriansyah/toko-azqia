/**
 * js/layout.js — TOKOQIA Redesign v2.
 * Header edge-to-edge (hamburger + logo + "TOKOQIA" + bell, TANPA nama/role pengguna),
 * Navigation Drawer (slide-over, list navigation per grup, menggantikan "Lainnya"),
 * Bottom Navigation TEPAT 5 item (Ringkasan/Kasir/Produk/Pesan/Promo) dengan ikon SVG.
 * Identitas: TOKOQIA (aplikasi) > TOKO AZQIA (toko) > halaman > Profil Saya (pengguna).
 */
window.Layout = (function () {
  var LOGO = 'assets/icons/tokoqia-horizontal.png';
  var LOGO_WHITE = 'assets/icons/tokoqia-white.png';
  var LOGO_ICON = 'assets/icons/tokoqia-icon.png';

  // ---- Ikon SVG (bukan emoji) untuk header & bottom nav ----
  var ICONS = {
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 5-2 6-2 6h16s-2-1-2-6"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>',
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11.5 12 4l8 7.5"/><path d="M6 10v9h12v-9"/></svg>',
    pos: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="8" width="16" height="12" rx="1.5"/><path d="M8 8V6a4 4 0 0 1 8 0v2"/><line x1="8" y1="13" x2="16" y2="13"/></svg>',
    box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8 12 3 3 8l9 5 9-5Z"/><path d="M3 8v8l9 5 9-5V8"/><line x1="12" y1="13" x2="12" y2="21"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 1 1-3.3-6.5L21 4l-1 4.2A7.9 7.9 0 0 1 21 12Z"/></svg>',
    tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.6 12.6 12 21 3 12V3h9l8.6 8.6a1.9 1.9 0 0 1 0 2.8Z"/><circle cx="8" cy="8" r="1.4" fill="currentColor" stroke="none"/></svg>',
    receipt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-2.5-1.5L13 21l-1-1.5L11 21l-2.5-1.5L6 21V3Z"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="9" y1="12" x2="15" y2="12"/></svg>',
    truck: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="12" height="10" rx="1"/><path d="M14 10h4l3 3v4h-7z"/><circle cx="7" cy="19" r="1.6"/><circle cx="17.5" cy="19" r="1.6"/></svg>',
    inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h4l2 3h4l2-3h4"/><path d="M5 4h14l2 8v7a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-7l2-8Z"/></svg>',
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4V5"/><path d="M4 9c1.8-3 5-5 8.5-5A8.5 8.5 0 1 1 5 18"/></svg>',
    clipboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="12" height="17" rx="1.5"/><rect x="9" y="2.3" width="6" height="3" rx="1"/><line x1="9" y1="11" x2="15" y2="11"/><line x1="9" y1="15" x2="15" y2="15"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="10.5" cy="10.5" r="6.5"/><line x1="20" y1="20" x2="15.3" y2="15.3"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.5"/><path d="M4.5 20c1.4-3.8 4.4-6 7.5-6s6.1 2.2 7.5 6"/></svg>',
    card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5.5" width="18" height="13" rx="1.8"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="6" y1="14.5" x2="10" y2="14.5"/></svg>',
    invoice: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2.5h9l3 3V21a.5.5 0 0 1-.5.5h-11A.5.5 0 0 1 6 21Z"/><line x1="9" y1="10" x2="15" y2="10"/><line x1="9" y1="14" x2="15" y2="14"/><line x1="9" y1="18" x2="12.5" y2="18"/></svg>',
    wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/><circle cx="16.5" cy="14" r="1.2" fill="currentColor" stroke="none"/></svg>',
    trend: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 17 9 11 13 15 21 6"/><polyline points="15 6 21 6 21 12"/></svg>',
    usersGroup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3"/><path d="M2.5 20c1.1-3.3 3.6-5 6.5-5s5.4 1.7 6.5 5"/><circle cx="17.5" cy="8.5" r="2.3"/><path d="M15.8 20c.5-2.5 2-4 4.4-4.6"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 13.5a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.9 2.9l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6V20a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.9-2.9l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1H4a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.9-2.9l.1.1a1.7 1.7 0 0 0 1.9.3H10a1.7 1.7 0 0 0 1-1.6V4a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.9 2.9l-.1.1a1.7 1.7 0 0 0-.3 1.9V10a1.7 1.7 0 0 0 1.6 1H20a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4.5 6v6.3C4.5 16.7 7.7 20 12 21c4.3-1 7.5-4.3 7.5-8.7V6Z"/><polyline points="9 12 11 14 15.5 9.5"/></svg>',
    cloud: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18a4.5 4.5 0 0 1-.5-9 5.5 5.5 0 0 1 10.7-1.7A4 4 0 0 1 17 18Z"/></svg>',
    userCircle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="10" r="3"/><path d="M6.3 18.5c1.1-2.3 3.2-3.5 5.7-3.5s4.6 1.2 5.7 3.5"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5 2.8 19.5h18.4L12 3.5Z"/><line x1="12" y1="10" x2="12" y2="14"/><circle cx="12" cy="17" r="0.7" fill="currentColor"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 5 8 12 15 19"/></svg>',
    cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2.5 3.5H5l2.2 11h11.2l2-8.2H6"/></svg>',
    users2: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3"/><path d="M3 20c1-3.3 3.3-5 6-5s5 1.7 6 5"/><path d="M16 5.3a3 3 0 0 1 0 5.4"/><path d="M18 15c1.6.6 2.8 2.2 3.5 5"/></svg>',
    bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/></svg>',
    tagPromo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20.6 12.6 12 21 3 12V3h9l8.6 8.6a1.9 1.9 0 0 1 0 2.8Z"/><circle cx="8" cy="8" r="1.4"/></svg>',
    coin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M14.8 9.2C14.3 8.4 13.3 8 12 8c-1.7 0-2.8.8-2.8 2s1 1.7 2.8 2 2.8.8 2.8 2-1.1 2-2.8 2c-1.4 0-2.5-.5-3-1.4"/><line x1="12" y1="6.5" x2="12" y2="8"/><line x1="12" y1="16" x2="12" y2="17.5"/></svg>',
    logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
    register: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><rect x="7.5" y="6.5" width="9" height="4" rx="1"/><path d="M8 14.5h.01M12 14.5h.01M16 14.5h.01M8 17.5h.01M12 17.5h.01M16 17.5h.01"/></svg>',
    orders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12l2 4v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7l2-4Z"/><path d="M4 7h16"/><path d="M9 11a3 3 0 0 0 6 0"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>',
    camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-2h6l2 2h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    chevron: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 6 15 12 9 18"/></svg>',
  };

  var BOTTOM_NAV = [
    { path: '#/internal/dashboard', label: 'Beranda', icon: ICONS.home },
    { path: '#/internal/pos', label: 'Kasir', icon: ICONS.register },
    { path: '#/internal/products', label: 'Produk', icon: ICONS.box },
    { path: '#/internal/orders', label: 'Pesanan', icon: ICONS.orders },
    { path: '#/internal/menu', label: 'Menu', icon: ICONS.grid }
  ];

  var SHOP_NAV = [
    { path: '#/shop/home', label: 'Beranda', icon: ICONS.home },
    { path: '#/shop/categories', label: 'Kategori', icon: ICONS.grid },
    { path: '#/shop/cart', label: 'Keranjang', icon: ICONS.cart },
    { path: '#/shop/orders', label: 'Pesanan', icon: ICONS.orders },
    { path: '#/shop/account', label: 'Akun', icon: ICONS.userCircle }
  ];

  /** Navigasi bawah: peran penuh = bawaan; peran terbatas = 3-4 tujuan utamanya. */
  function bottomNavFor() {
    var r = window.Auth && Auth.role ? Auth.role() : '';
    var MENU = ['#/internal/menu', 'Menu', 'grid'];
    var map = {
      KASIR: [['#/internal/dashboard', 'Beranda', 'home'], ['#/internal/pos', 'Kasir', 'register'], ['#/internal/transactions', 'Riwayat', 'receipt'], ['#/internal/customers', 'Pelanggan', 'user'], MENU],
      PETUGAS_GUDANG: [['#/internal/dashboard', 'Beranda', 'home'], ['#/internal/products', 'Produk', 'box'], ['#/internal/inventory', 'Stok', 'clipboard'], ['#/internal/purchases', 'Masuk', 'inbox'], MENU],
      ADMIN_WA: [['#/internal/dashboard', 'Beranda', 'home'], ['#/internal/whatsapp', 'WhatsApp', 'chat'], ['#/internal/orders', 'Pesanan', 'orders'], ['#/internal/customers', 'Pelanggan', 'user'], MENU]
    };
    if (map[r]) return map[r].map(function (x) { return { path: x[0], label: x[1], icon: ICONS[x[2]] }; });
    if (r && r !== 'PEMILIK' && r !== 'PENGELOLA') return [{ path: '#/internal/profile', label: 'Profil', icon: ICONS.userCircle }];
    return BOTTOM_NAV;
  }

  function drawerGroups() {
    var pem = Auth.isPemilik();
    var groups = [
      { label: 'UTAMA', items: [
        { path: '#/internal/dashboard', label: 'Beranda', ic: ICONS.home },
        { path: '#/internal/pos', label: 'Kasir', ic: ICONS.register },
        { path: '#/internal/products', label: 'Produk', ic: ICONS.box },
        { path: '#/internal/orders', label: 'Pesanan Online', ic: ICONS.orders }
      ] },
      { label: 'STOK', items: [
        { path: '#/internal/inventory', label: 'Stok', ic: ICONS.clipboard },
        { path: '#/internal/opname', label: 'Stok Opname', ic: ICONS.search },
        { path: '#/internal/pricelabel', label: 'Label Harga', ic: ICONS.tag },
        { path: '#/internal/purchases', label: 'Barang Masuk', ic: ICONS.inbox },
        { path: '#/internal/returns', label: 'Retur', ic: ICONS.undo }
      ] },
      { label: 'PENJUALAN', items: [
        { path: '#/internal/transactions', label: 'Riwayat Transaksi', ic: ICONS.receipt },
        { path: '#/internal/customers', label: 'Pelanggan', ic: ICONS.user },
        { path: '#/internal/receivables', label: 'Piutang Pelanggan', ic: ICONS.card },
        { path: '#/internal/promos', label: 'Promo', ic: ICONS.tag },
        { path: '#/internal/prices', label: 'Harga & Satuan', ic: ICONS.coin }
      ] },
      { label: 'PEMBELIAN', items: [
        { path: '#/internal/suppliers', label: 'Supplier', ic: ICONS.truck },
        { path: '#/internal/payables', label: 'Hutang Supplier', ic: ICONS.invoice }
      ] },
      { label: 'KEUANGAN', items: [
        { path: '#/internal/cash', label: 'Kas', ic: ICONS.wallet },
        { path: '#/internal/expenses', label: 'Pengeluaran', ic: ICONS.receipt },
        { path: '#/internal/reports', label: 'Laporan', ic: ICONS.trend },
        { path: '#/internal/reconcile', label: 'Rekonsiliasi', ic: ICONS.shield }
      ] },
      { label: 'TOKO', items: [
        { path: '#/internal/whatsapp', label: 'WhatsApp', ic: ICONS.chat },
        { path: '#/internal/messages', label: 'Pesan', ic: ICONS.chat }
      ].concat(pem ? [
        { path: '#/internal/users', label: 'Pengguna', ic: ICONS.usersGroup },
        { path: '#/internal/settings', label: 'Pengaturan', ic: ICONS.gear },
        { path: '#/internal/audit', label: 'Audit Log', ic: ICONS.shield },
        { path: '#/internal/backup', label: 'Backup', ic: ICONS.cloud }
      ] : [{ path: '#/internal/settings', label: 'Pengaturan', ic: ICONS.gear }]) },
      { label: 'AKUN', items: [{ path: '#/internal/notifications', label: 'Notifikasi', ic: ICONS.bell }, { path: '#/internal/profile', label: 'Profil Saya', ic: ICONS.userCircle }] }
    ];
    return groups.map(function (g) { return { label: g.label, items: g.items.filter(function (i) { return !window.Auth || Auth.canAccess(i.path); }) }; })
      .filter(function (g) { return g.items.length > 0; });
  }

  function brandHtml(compact, white) {
    var src = white ? LOGO_WHITE : LOGO;
    // onerror pada KEDUA varian: kalau file gagal dimuat (404/salah path/belum ter-upload),
    // sembunyikan gambar & alt text-nya sepenuhnya (bukan biarkan browser menampilkan ikon
    // patah + teks alt "TOKOQIA" dobel bareng span nama aplikasi di sebelahnya).
    var onerrorHide = 'this.onerror=null;this.style.display=\'none\';';
    var fallback = white
      ? ' onerror="' + onerrorHide + 'this.style.display=\'\';this.src=\'' + LOGO + '\';this.classList.add(\'css-invert-fallback\');"'
      : ' onerror="' + onerrorHide + '"';
    return '<a href="#/shop/home" class="brand"><img src="' + src + '" alt=""' + fallback + '>' +
      (compact ? '' : '<span class="app-name">TOKOQIA</span>') + '</a>';
  }

  /** Header internal: logo (transparan, putih) + teks TOKO AZQIA (diketik, bukan gambar) + slogan di bawahnya. */
  function brandInternalHtml() {
    return '<a href="#/internal/dashboard" class="brand brand-internal" aria-label="TOKO AZQIA - Beranda">' +
      '<img class="brand-logo" src="' + LOGO_WHITE + '" alt="TOKOQIA" onerror="this.style.display=\'none\'">' +
      '<span class="brand-text"><span class="brand-name">TOKO AZQIA</span>' +
      '<span class="brand-tagline">Melayani Kebutuhan, Membangun Kepercayaan.</span></span></a>';
  }

  /** Kunci kerangka: selama area, peran, dan pengguna sama, kerangka (sidebar, header, menu bawah, laci) TIDAK digambar ulang saat pindah menu. */
  function shellKeyFor(area, path) {
    if (area === 'internal' && path === '/internal/login') return 'login';
    if (area === 'shop') return 'shop';
    var u = window.Auth && Auth.getUser ? Auth.getUser() : null;
    return 'internal|' + (window.Auth && Auth.role ? Auth.role() : '') + '|' + (u ? (u.user_id || u.id || u.username || '') : '');
  }
  function closeDrawerNow() {
    var o = document.getElementById('drawer-overlay'), p = document.getElementById('drawer-panel');
    if (o) { o.classList.remove('open'); o.style.display = 'none'; }
    if (p) p.classList.remove('open');
  }
  /** Mengembalikan true bila kerangka yang sudah ada dipakai ulang (tidak ada yang digambar ulang / diminta ke server). */
  function renderShell(appRoot, area, path) {
    var key = shellKeyFor(area, path);
    if (key !== 'login' && appRoot.__shellKey === key && document.getElementById('view-container') && appRoot.contains(document.getElementById('view-container'))) {
      closeDrawerNow();
      if (area === 'shop') updateCartBadge();
      return true;
    }
    appRoot.__shellKey = key;
    drawShell(appRoot, area, path);
    return false;
  }
  function drawShell(appRoot, area, path) {
    if (area === 'internal' && path === '/internal/login') {
      appRoot.className = '';
      appRoot.innerHTML = '<div class="topbar on-brand"><div class="brand brand-internal" aria-label="TOKO AZQIA"><img class="brand-logo" src="' + LOGO_WHITE + '" alt="TOKOQIA" onerror="this.style.display=\'none\'"><span class="brand-text"><span class="brand-name">TOKO AZQIA</span><span class="brand-tagline">Melayani Kebutuhan, Membangun Kepercayaan.</span></span></div></div><div id="view-container" class="content" style="max-width:400px;"></div>';
      return;
    }

    if (area === 'shop') {
      appRoot.className = '';
      var cartCount = (window.Cart ? window.Cart.count() : 0);
      appRoot.innerHTML =
        '<div class="topbar on-brand">' +
        '<a href="#/shop/home" class="brand brand-internal" aria-label="TOKO AZQIA - Beranda"><img class="brand-logo" src="' + LOGO_WHITE + '" alt="TOKOQIA" onerror="this.style.display=\'none\'"><span class="brand-text"><span class="brand-name">TOKO AZQIA</span><span class="brand-tagline">Melayani Kebutuhan, Membangun Kepercayaan.</span></span></a>' +
        '<div class="topbar-spacer"></div>' +
        '<a href="#/shop/cart" class="icon-btn" aria-label="Keranjang">' + ICONS.cart + (cartCount > 0 ? '<span class="bell-badge">' + cartCount + '</span>' : '') + '</a></div>' +
        '<div id="view-container" class="content"></div>' +
        '<div class="shop-foot" id="shop-foot">' + footerHtml('TOKOQIA SHOP') + '<div class="shop-foot-links"><span id="shop-foot-info"></span><a href="staff.html" id="link-staff-login">Staf</a></div></div>' +
        renderBottomNav(SHOP_NAV);
      setThemeColor('#d81324');
      fillShopFooter();
      return;
    }

    // internal (sudah login) - header baru: hamburger + logo + TOKOQIA + bell (tanpa nama/role)
    appRoot.className = 'internal-shell';
    var groups = drawerGroups();
    var sidebarHtml = groups.map(function (g) {
      return '<div class="group-label">' + g.label + '</div>' + g.items.map(function (it) {
        return '<a class="sidebar-link" href="' + it.path + '" data-path="' + it.path + '"><span class="dot"></span>' + it.label + '</a>';
      }).join('');
    }).join('');

    appRoot.innerHTML =
      '<div class="sidebar">' +
      '<div class="drawer-brand"><img src="' + LOGO_ICON + '" alt=""><div class="names"><span class="app-name">TOKOQIA</span><span class="store-name">TOKO AZQIA</span></div></div>' +
      sidebarHtml +
      '<div class="divider"></div>' +
      '<a class="sidebar-link desktop-profile" href="#/internal/profile" data-path="#/internal/profile"><span class="dot"></span>Profil Saya</a>' +
      '<a class="sidebar-link desktop-profile" href="#" id="btn-logout-side"><span class="dot"></span>Keluar</a>' +
      '</div>' +
      '<div style="flex:1;display:flex;flex-direction:column;min-width:0;">' +
      '<div class="topbar on-brand">' +
      '<button class="icon-btn" id="btn-drawer" aria-label="Menu">' + ICONS.menu + '</button>' +
      brandInternalHtml() +
      '<div class="topbar-spacer"></div>' +
      '<button class="icon-btn" id="btn-bell" aria-label="Notifikasi">' + ICONS.bell + '<span id="bell-badge" class="bell-badge" style="display:none;">0</span></button>' +
      '<a href="#/internal/profile" class="avatar-btn" aria-label="Profil">' + avatarInitial() + '</a>' +
      '</div>' +
      '<div id="view-container" class="content"></div>' +
      renderBottomNav(bottomNavFor()) +
      '</div>' +
      renderDrawer(groups);
    setThemeColor('#d81324');

    var logoutHandler = function (e) { e.preventDefault(); Auth.logout().then(function () { location.hash = '#/internal/login'; }); };
    var sideLogout = document.getElementById('btn-logout-side');
    if (sideLogout) sideLogout.addEventListener('click', logoutHandler);

    wireDrawer();
    wireNotificationBell();
  }

  /** Alamat, jam, dan kontak sebagai teks kecil di dasar halaman toko (data dari pengaturan toko). */
  /** Penutup halaman yang SAMA untuk Kasir dan Shop: nama toko + aplikasi, alamat 2 baris, pembuat aplikasi. */
  function footerHtml(appName) {
    return '<div class="app-credit"><strong>TOKO AZQIA \u2022 ' + Utils.escapeHtml(appName) + '</strong>' +
      '<span>Kp. Kecok, RT/RW 004/001, Ds. Jeungjing</span><span>Kec. Cisoka, Kab. Tangerang, Banten 15730</span>' +
      '<span class="dev">Developer by Fatur Rizky Fahriansyah</span></div>';
  }

  function fillShopFooter() {
    Api.call('public.storeInfo', {}).then(function (s) {
      var el = document.getElementById('shop-foot-info'); if (!el) return;
      var parts = [];
      if (s.store_hours) parts.push('Buka ' + Utils.escapeHtml(s.store_hours));
      if (s.store_contact) { var wa = Utils.waLink(s.store_contact); parts.push('WA <a href="' + wa + '" target="_blank" rel="noopener">' + Utils.formatPhoneId(s.store_contact) + '</a>'); }
      el.innerHTML = parts.join(' &middot; ') + (parts.length ? ' &middot; ' : '');
    }).catch(function () {});
  }

  function renderDrawer(groups) {
    var itemsHtml = groups.map(function (g) {
      return '<div class="drawer-group-label">' + g.label + '</div>' + g.items.map(function (it) {
        return '<a class="drawer-link" href="' + it.path + '" data-path="' + it.path + '"><span class="ic">' + it.ic + '</span>' + it.label + '</a>';
      }).join('');
    }).join('');
    return (
      '<div class="drawer-overlay" id="drawer-overlay"></div>' +
      '<div class="drawer-panel" id="drawer-panel">' +
      '<button class="drawer-close" id="drawer-close" aria-label="Tutup">' + ICONS.close + '</button>' +
      '<div class="drawer-brand"><img src="' + LOGO_ICON + '" alt=""><div class="names"><span class="app-name">TOKOQIA</span><span class="store-name">TOKO AZQIA</span></div></div>' +
      itemsHtml +
      '<div class="drawer-group-label">&nbsp;</div>' +
      '<a class="drawer-link danger" href="#" id="drawer-logout"><span class="ic">' + ICONS.logout + '</span>Keluar</a>' +
      '</div>'
    );
  }

  function wireDrawer() {
    var overlay = document.getElementById('drawer-overlay');
    var panel = document.getElementById('drawer-panel');
    var openBtn = document.getElementById('btn-drawer');
    var closeBtn = document.getElementById('drawer-close');
    function open() { overlay.classList.add('open'); panel.classList.add('open'); overlay.style.display = 'block'; }
    function close() { overlay.classList.remove('open'); panel.classList.remove('open'); setTimeout(function () { overlay.style.display = 'none'; }, 200); }
    overlay.style.display = 'none';
    if (openBtn) openBtn.addEventListener('click', open);
    if (closeBtn) closeBtn.addEventListener('click', close);
    overlay.addEventListener('click', close);
    Utils.qsa('.drawer-link', panel).forEach(function (a) { a.addEventListener('click', close); });
    var drawerLogout = document.getElementById('drawer-logout');
    if (drawerLogout) drawerLogout.addEventListener('click', function (e) {
      e.preventDefault();
      if (window.Offline && Offline.pendingCount() > 0 && !confirm('Ada ' + Offline.pendingCount() + ' transaksi offline yang BELUM terkirim. Jika keluar, data tetap tersimpan di perangkat ini dan dikirim saat Anda masuk lagi. Keluar sekarang?')) return;
      close(); Auth.logout().then(function () { location.hash = '#/internal/login'; }); });
  }

  function setBellCount(n) {
    var badge = document.getElementById('bell-badge'); if (!badge) return;
    if (n > 0) { badge.style.display = 'block'; badge.textContent = n > 99 ? '99+' : n; } else badge.style.display = 'none';
  }
  function wireNotificationBell() {
    var bell = document.getElementById('btn-bell');
    if (!bell) return;
    Api.call('notification.list', {}).then(function (d) {
      var badge = document.getElementById('bell-badge');
      if (d.unread_count > 0) { badge.style.display = 'block'; badge.textContent = d.unread_count > 99 ? '99+' : d.unread_count; }
    }).catch(function () {});
    bell.addEventListener('click', function () { location.hash = '#/internal/notifications'; });
  }

  function openNotificationPanel() {
    Api.call('notification.list', {}).then(function (d) {
      var listHtml = d.notifications.length === 0 ? '<div class="empty-state"><div class="empty-title">Belum ada notifikasi</div></div>' :
        d.notifications.map(function (n) {
          var isRead = String(n.read) === 'true' || n.read === true;
          return '<div class="card" style="' + (isRead ? 'opacity:0.6;' : '') + '"><div class="row"><strong>' + Utils.escapeHtml(n.title) + '</strong><span class="muted" style="font-size:0.72rem;">' + Utils.formatDate(n.created_at) + '</span></div>' +
            '<div class="muted">' + Utils.escapeHtml(n.message) + '</div></div>';
        }).join('');
      var m = Utils.openModal('<h3>Notifikasi</h3>' + listHtml +
        (d.notifications.length > 0 ? '<button class="btn btn-outline btn-block" id="mark-all-read" style="margin-top:10px;">Tandai Semua Terbaca</button>' : ''));
      var markBtn = m.querySelector('#mark-all-read');
      if (markBtn) markBtn.addEventListener('click', function () {
        Api.call('notification.markRead', {}).then(function () { Utils.closeModal(); wireNotificationBell(); Utils.toast('Semua notifikasi ditandai terbaca.', 'success'); });
      });
    });
  }

  function renderBottomNav(items) {
    var links = items.map(function (it) {
      return '<a href="' + it.path + '" data-path="' + it.path + '">' + it.icon + '<span>' + it.label + '</span></a>';
    }).join('');
    return '<nav class="bottom-nav">' + links + '</nav>';
  }

  function highlightActive(path) {
    Utils.qsa('[data-path]').forEach(function (a) {
      a.classList.toggle('active', a.getAttribute('data-path') === '#' + path);
    });
  }

  /** Inisial 1-2 huruf dari nama pengguna login, untuk avatar bulat di header (bukan foto - belum ada fitur upload foto profil). */
  function avatarInitial() {
    var user = Auth.getUser();
    var name = (user && (user.full_name || user.name)) ? String(user.full_name || user.name).trim() : '';
    if (!name) return '?';
    var parts = name.split(/\s+/);
    return (parts[0][0] + (parts[1] ? parts[1][0] : '')).toUpperCase();
  }

  /** Samakan warna status bar dengan background header saat ini (merah di internal, putih di toko). */
  function setThemeColor(hex) {
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', hex);
  }

  /** Perbarui lencana jumlah keranjang di header toko tanpa membangun ulang halaman. */
  function updateCartBadge() {
    var n = window.Cart ? window.Cart.count() : 0;
    Utils.qsa('.topbar a[href="#/shop/cart"], .bottom-nav a[href="#/shop/cart"]').forEach(function (a) {
      var b = a.querySelector('.bell-badge');
      if (n > 0) { if (!b) { b = document.createElement('span'); b.className = 'bell-badge'; a.appendChild(b); } b.textContent = n; } else if (b) b.remove();
    });
  }
  return { renderShell: renderShell, highlightActive: highlightActive, ICONS: ICONS, updateCartBadge: updateCartBadge, footerHtml: footerHtml, setBellCount: setBellCount, drawerGroups: drawerGroups };
})();
