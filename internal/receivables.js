/**
 * internal/receivables.js - Piutang Pelanggan, PER PELANGGAN.
 * Daftar utama: satu pelanggan = satu baris (apa pun tanggal transaksinya). Buka pelanggan -> semua transaksi piutang
 * lintas tanggal + riwayat pembayaran dalam satu halaman. Pembayaran dicatat sebagai transaksi pembayaran tersendiri
 * dan TIDAK mengubah nilai transaksi penjualan asli. Filter tanggal hanya penyaring opsional.
 * Alamat: #/internal/receivables (daftar)  |  #/internal/receivables?c=ID_PELANGGAN (detail)
 */
window.Modules = window.Modules || {};
Modules.receivables = (function () {
  var state = { status: 'BELUM_LUNAS', from: '', to: '', q: '' };
  var dState = { from: '', to: '' };

  function esc(s) { return Utils.escapeHtml(s); }
  function money(n) { return Utils.formatCurrency(Number(n) || 0); }
  function dateOnly(d) { return d ? Utils.formatDateOnly(d) : '-'; }
  function queryParam(name) {
    var h = location.hash || '', i = h.indexOf('?'); if (i === -1) return '';
    var m = new RegExp('(?:^|&)' + name + '=([^&]*)').exec(h.substring(i + 1));
    return m ? decodeURIComponent(m[1]) : '';
  }
  function badge(status, overdue) {
    if (status === 'LUNAS') return '<span class="badge green">Lunas</span>';
    if (overdue) return '<span class="badge red">Jatuh Tempo</span>';
    return status === 'SEBAGIAN' ? '<span class="badge gold">Sebagian</span>' : '<span class="badge grey">Belum Lunas</span>';
  }
  function newKey() { return 'rcv_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8); }

  function render(container) {
    var cid = queryParam('c');
    return cid ? renderDetail(container, cid) : renderList(container);
  }

  // ------------------------------------------------------------------ DAFTAR (satu baris per pelanggan)
  function renderList(container) {
    container.innerHTML =
      '<h1 class="page-title">Piutang Pelanggan</h1>' +
      '<div class="kpi-grid" id="rcv-kpi"><div class="kpi accent"><div class="label">Total Piutang Belum Lunas</div><div class="value">&hellip;</div></div></div>' +
      '<div class="search-box" style="margin-top:12px;"><input id="rcv-q" type="search" placeholder="Cari nama, nomor, atau WhatsApp pelanggan" autocomplete="off" value="' + esc(state.q) + '"></div>' +
      '<div class="chip-row" id="rcv-status">' + chip('BELUM_LUNAS', 'Belum lunas') + chip('LUNAS', 'Lunas') + chip('SEMUA', 'Semua') +
      '<button class="chip" id="rcv-datebtn" type="button">Filter tanggal' + ((state.from || state.to) ? ' •' : '') + '</button></div>' +
      '<div id="rcv-date" class="field-row" style="margin-top:8px;" hidden>' +
      '<div class="field"><label>Dari tanggal</label><input id="rcv-from" type="date" value="' + esc(state.from) + '"></div>' +
      '<div class="field"><label>Sampai tanggal</label><input id="rcv-to" type="date" value="' + esc(state.to) + '"></div>' +
      '<div class="field"><label>&nbsp;</label><button class="btn btn-secondary btn-block" id="rcv-apply" type="button">Terapkan</button></div>' +
      '<div class="field"><label>&nbsp;</label><button class="btn btn-ghost btn-block" id="rcv-clear" type="button">Hapus</button></div></div>' +
      '<div id="rcv-list" style="margin-top:12px;"></div>';
    if (state.from || state.to) container.querySelector('#rcv-date').hidden = false;

    var all = [];
    function drawList() {
      var box = container.querySelector('#rcv-list'); if (!box) return;
      var q = state.q.toLowerCase();
      var rows = all.filter(function (c) { return !q || String(c.customer_name).toLowerCase().indexOf(q) !== -1 || String(c.customer_number).toLowerCase().indexOf(q) !== -1 || String(c.whatsapp).indexOf(q) !== -1; });
      if (!rows.length) {
        box.innerHTML = '<div class="empty-state"><img src="assets/icons/tokoqia-empty-state.png" alt=""><div class="empty-title">' + (all.length ? 'Pelanggan tidak ditemukan' : (state.status === 'BELUM_LUNAS' ? 'Tidak ada piutang belum lunas' : 'Belum ada data piutang')) + '</div></div>';
        return;
      }
      box.innerHTML = '<div class="table-wrap"><table><thead><tr><th>No. Pelanggan</th><th>Pelanggan</th><th style="text-align:right;">Total Piutang</th><th style="text-align:right;">Total Bayar</th><th style="text-align:right;">Sisa</th>' +
        '<th style="text-align:center;">Belum Lunas</th><th>Transaksi Terakhir</th><th>Status</th></tr></thead><tbody>' +
        rows.map(function (c) {
          return '<tr class="rcv-row" data-nosheet="1" data-c="' + esc(c.customer_id) + '" tabindex="0" style="cursor:pointer;"><td>' + esc(c.customer_number) + '</td><td><strong>' + esc(c.customer_name) + '</strong></td>' +
            '<td style="text-align:right;">' + money(c.total_receivable) + '</td><td style="text-align:right;">' + money(c.total_paid) + '</td><td style="text-align:right;"><strong>' + money(c.remaining) + '</strong></td>' +
            '<td style="text-align:center;">' + (c.unpaid_count || 0) + ' transaksi</td><td>' + dateOnly(c.last_transaction_date) + '</td><td>' + badge(c.status, c.is_overdue) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<div class="hint" style="margin-top:6px;">Ketuk pelanggan untuk melihat semua transaksi, riwayat pembayaran, dan membayar.</div>';
      Utils.qsa('.rcv-row', box).forEach(function (tr) {
        var go = function () { location.hash = '#/internal/receivables?c=' + encodeURIComponent(tr.getAttribute('data-c')); };
        tr.addEventListener('click', go);
        tr.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
      });
    }
    function drawKpi(d) {
      var k = container.querySelector('#rcv-kpi'); if (!k) return;
      k.innerHTML = '<div class="kpi accent"><div class="label">Total Piutang Belum Lunas</div><div class="value">' + money(d.total_outstanding) + '</div></div>' +
        '<div class="kpi"><div class="label">Pelanggan</div><div class="value">' + (d.total_customers || 0) + '</div></div>' +
        '<div class="kpi"><div class="label">Jatuh Tempo</div><div class="value">' + (d.overdue_customers || 0) + ' pelanggan</div></div>';
    }
    function load() {
      var box = container.querySelector('#rcv-list');
      return Api.call('receivable.customers', { status: state.status, date_from: state.from || undefined, date_to: state.to || undefined, limit: 200 }).then(function (d) {
        if (!container.isConnected) return;
        all = d.customers || []; drawKpi(d); drawList();
        if (d.has_more) box.insertAdjacentHTML('beforeend', '<div class="hint">Menampilkan 200 pelanggan teratas. Gunakan pencarian atau filter tanggal untuk mempersempit.</div>');
      });
    }
    function chip(id, label) { return '<button class="chip' + (state.status === id ? ' active' : '') + '" data-st="' + id + '" type="button">' + label + '</button>'; }

    container.querySelector('#rcv-q').addEventListener('input', Utils.debounce(function (e) { state.q = e.target.value.trim(); drawList(); }, 120));   // cari di perangkat, tanpa permintaan server
    Utils.qsa('[data-st]', container).forEach(function (b) {
      b.addEventListener('click', function () {
        state.status = b.getAttribute('data-st');
        Utils.qsa('[data-st]', container).forEach(function (x) { x.classList.toggle('active', x === b); });
        load();
      });
    });
    container.querySelector('#rcv-datebtn').addEventListener('click', function () { var d = container.querySelector('#rcv-date'); d.hidden = !d.hidden; });
    container.querySelector('#rcv-apply').addEventListener('click', function () { state.from = container.querySelector('#rcv-from').value; state.to = container.querySelector('#rcv-to').value; Router.render(); });
    container.querySelector('#rcv-clear').addEventListener('click', function () { state.from = ''; state.to = ''; Router.render(); });
    return load();
  }

  // ------------------------------------------------------------------ DETAIL (semua transaksi pelanggan)
  function renderDetail(container, cid) {
    return Api.call('receivable.customerDetail', { customer_id: cid, date_from: dState.from || undefined, date_to: dState.to || undefined }).then(function (d) {
      if (!container.isConnected) return;
      var c = d.customer, recs = d.receivables || [], hist = d.history || [];
      var open = recs.filter(function (r) { return r.status !== 'LUNAS' && r.remaining > 0; });
      container.innerHTML =
        '<a href="#/internal/receivables" class="btn btn-ghost btn-sm" id="rcv-back">&larr; Semua pelanggan</a>' +
        '<div class="row" style="margin-top:8px;"><div><h1 class="page-title" style="margin:0;">' + esc(c.customer_name) + '</h1>' +
        '<div class="muted">No. ' + esc(c.customer_number) + (c.whatsapp ? ' &middot; ' + esc(Utils.formatPhoneId ? Utils.formatPhoneId(c.whatsapp) : c.whatsapp) : '') + '</div></div>' + badge(c.status, c.is_overdue) + '</div>' +
        '<div class="kpi-grid" style="margin-top:10px;">' +
        '<div class="kpi"><div class="label">Total Piutang</div><div class="value">' + money(c.total_receivable) + '</div></div>' +
        '<div class="kpi"><div class="label">Total Pembayaran</div><div class="value">' + money(c.total_paid) + '</div></div>' +
        '<div class="kpi accent"><div class="label">Sisa Piutang</div><div class="value">' + money(c.remaining) + '</div></div>' +
        '<div class="kpi"><div class="label">Belum Lunas</div><div class="value">' + (c.unpaid_count || 0) + ' transaksi</div></div></div>' +
        '<div class="hint" style="margin:6px 2px;">Transaksi terakhir: ' + dateOnly(c.last_transaction_date) + (c.last_payment_date ? ' &middot; Pembayaran terakhir: ' + dateOnly(c.last_payment_date) : '') + '</div>' +
        (c.remaining > 0 ? '<button class="btn btn-primary btn-block" id="rcv-pay" type="button" style="margin:8px 0;">Bayar Piutang</button>' : '') +
        '<div class="chip-row"><button class="chip" id="rcv-dbtn" type="button">Filter tanggal' + ((dState.from || dState.to) ? ' •' : '') + '</button></div>' +
        '<div id="rcv-ddate" class="field-row" style="margin-top:8px;" ' + ((dState.from || dState.to) ? '' : 'hidden') + '>' +
        '<div class="field"><label>Dari tanggal</label><input id="rcv-dfrom" type="date" value="' + esc(dState.from) + '"></div>' +
        '<div class="field"><label>Sampai tanggal</label><input id="rcv-dto" type="date" value="' + esc(dState.to) + '"></div>' +
        '<div class="field"><label>&nbsp;</label><button class="btn btn-secondary btn-block" id="rcv-dapply" type="button">Terapkan</button></div>' +
        '<div class="field"><label>&nbsp;</label><button class="btn btn-ghost btn-block" id="rcv-dclear" type="button">Hapus</button></div></div>' +
        '<h3 style="margin:14px 0 6px;">Transaksi Piutang</h3>' +
        (recs.length ? '<div class="table-wrap"><table><thead><tr><th>No. Penjualan</th><th>Tanggal</th><th>Jatuh Tempo</th><th style="text-align:right;">Total</th><th style="text-align:right;">Dibayar</th><th style="text-align:right;">Sisa</th><th>Status</th><th></th></tr></thead><tbody>' +
          recs.map(function (r) {
            return '<tr><td>' + esc(r.sale_number || r.receivable_number) + '</td><td>' + dateOnly(r.sale_date) + '</td><td>' + (r.due_date ? dateOnly(r.due_date) : '-') + '</td>' +
              '<td style="text-align:right;">' + money(r.total) + '</td><td style="text-align:right;">' + money(r.paid_amount) + '</td><td style="text-align:right;"><strong>' + money(r.remaining) + '</strong></td>' +
              '<td>' + badge(r.status, r.is_overdue) + '</td><td>' + (r.status !== 'LUNAS' ? '<button class="btn btn-secondary btn-sm" data-payrec="' + esc(r.receivable_id) + '" type="button">Bayar</button>' : '') + '</td></tr>';
          }).join('') + '</tbody></table></div>' : '<div class="empty-state"><div class="empty-title">Tidak ada transaksi pada filter ini</div></div>') +
        '<h3 style="margin:16px 0 6px;">Riwayat Transaksi &amp; Pembayaran</h3>' +
        (hist.length ? hist.map(function (x) {
          var pay = x.type === 'PEMBAYARAN';
          return '<div class="card" style="padding:9px 12px;"><div class="row"><span><span class="badge ' + (pay ? 'green' : 'grey') + '">' + (pay ? 'Pembayaran' : 'Penjualan Hutang') + '</span> <strong>' + esc(x.number || '') + '</strong></span>' +
            '<strong style="color:' + (pay ? 'var(--green, #16a34a)' : 'var(--red)') + ';">' + (pay ? '&minus; ' : '+ ') + money(x.amount) + '</strong></div>' +
            '<div class="muted" style="font-size:0.8rem;">' + Utils.formatDate(x.date) + (pay ? ' &middot; ' + esc(x.method || '') + (x.notes ? ' &middot; ' + esc(x.notes) : '') : '') + '</div></div>';
        }).join('') : '<div class="hint">Belum ada riwayat.</div>');

      container.querySelector('#rcv-dbtn').addEventListener('click', function () { var b = container.querySelector('#rcv-ddate'); b.hidden = !b.hidden; });
      container.querySelector('#rcv-dapply').addEventListener('click', function () { dState.from = container.querySelector('#rcv-dfrom').value; dState.to = container.querySelector('#rcv-dto').value; Router.render(); });
      container.querySelector('#rcv-dclear').addEventListener('click', function () { dState.from = ''; dState.to = ''; Router.render(); });
      var payBtn = container.querySelector('#rcv-pay');
      if (payBtn) payBtn.addEventListener('click', function () { openCustomerPay(c, open); });
      Utils.qsa('[data-payrec]', container).forEach(function (b) {
        b.addEventListener('click', function () { var r = recs.filter(function (x) { return x.receivable_id === b.getAttribute('data-payrec'); })[0]; if (r) openDocPay(r); });
      });
    });
  }

  /** Bayar per pelanggan: nominal dibagi ke transaksi TERLAMA dulu. Pratinjau pembagian ditampilkan sebelum disimpan. */
  function openCustomerPay(c, open) {
    var key = newKey();                                          // satu kunci per formulir: tekan dua kali / ulang kirim = satu pembayaran
    var m = Utils.openModal('<h3>Bayar Piutang ' + esc(c.customer_name) + '</h3>' +
      '<p class="muted">Sisa piutang: <strong>' + money(c.remaining) + '</strong> &middot; ' + (c.unpaid_count || 0) + ' transaksi belum lunas</p><form id="f">' +
      '<div class="field"><label>Nominal Dibayar (Rp)</label><input name="amount" id="rcv-amt" type="number" inputmode="numeric" max="' + c.remaining + '" min="1" value="' + c.remaining + '" required></div>' +
      '<div class="field"><label>Metode</label><select name="method"><option value="CASH">Tunai</option><option value="TRANSFER">Transfer</option><option value="QRIS">QRIS</option></select></div>' +
      '<div class="field"><label>Catatan</label><input name="notes"></div>' +
      '<div class="hint">Pembayaran dibagi otomatis ke transaksi yang paling lama dulu. Nilai transaksi penjualan tidak berubah.</div>' +
      '<div id="rcv-alloc" class="muted" style="font-size:0.82rem;margin:6px 0 10px;"></div>' +
      '<button class="btn btn-primary btn-block" id="rcv-save" type="submit">Simpan Pembayaran</button></form>');
    function preview() {
      var left = Number(m.querySelector('#rcv-amt').value) || 0, html = [];
      open.forEach(function (r) { if (left <= 0) return; var part = Math.min(left, r.remaining); html.push(esc(r.sale_number || r.receivable_number) + ': ' + money(part) + (part >= r.remaining ? ' (lunas)' : ' (sebagian)')); left -= part; });
      m.querySelector('#rcv-alloc').innerHTML = html.length ? 'Pembagian: ' + html.join(' &middot; ') : '';
    }
    m.querySelector('#rcv-amt').addEventListener('input', preview); preview();
    m.querySelector('#f').addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = m.querySelector('#rcv-save'); if (btn.disabled) return;
      var fd = Object.fromEntries(new FormData(e.target).entries());
      var amt = Number(fd.amount) || 0;
      if (amt <= 0 || amt > c.remaining) { Utils.toast('Nominal harus lebih dari 0 dan tidak melebihi sisa piutang.', 'error'); return; }
      btn.disabled = true; btn.textContent = 'Menyimpan...';
      Api.call('receivable.payCustomer', { customer_id: c.customer_id, amount: amt, method: fd.method, notes: fd.notes, idempotency_key: key }).then(function (r) {
        Utils.toast(r.status === 'LUNAS' ? 'Piutang lunas. Pembayaran dicatat.' : 'Pembayaran dicatat. Sisa ' + money(r.remaining_total) + '.', 'success'); Utils.closeModal(); Router.render();
      }).catch(function (err) { Utils.toast(err.message, 'error'); btn.disabled = false; btn.textContent = 'Simpan Pembayaran'; });
    });
  }

  /** Bayar satu transaksi piutang tertentu (jalur per dokumen). */
  function openDocPay(r) {
    var key = newKey();
    var m = Utils.openModal('<h3>Bayar ' + esc(r.sale_number || r.receivable_number) + '</h3>' +
      '<p class="muted">Sisa: ' + money(r.remaining) + '</p><form id="f">' +
      '<div class="field"><label>Nominal Dibayar (Rp)</label><input name="amount" type="number" inputmode="numeric" max="' + r.remaining + '" min="1" value="' + r.remaining + '" required></div>' +
      '<div class="field"><label>Metode</label><select name="method"><option value="CASH">Tunai</option><option value="TRANSFER">Transfer</option><option value="QRIS">QRIS</option></select></div>' +
      '<div class="field"><label>Catatan</label><input name="notes"></div>' +
      '<button class="btn btn-primary btn-block" id="rcv-save" type="submit">Simpan Pembayaran</button></form>');
    m.querySelector('#f').addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = m.querySelector('#rcv-save'); if (btn.disabled) return;
      var fd = Object.fromEntries(new FormData(e.target).entries());
      btn.disabled = true; btn.textContent = 'Menyimpan...';
      Api.call('receivable.payment', { receivable_id: r.receivable_id, amount: fd.amount, method: fd.method, notes: fd.notes, idempotency_key: key }).then(function () {
        Utils.toast('Pembayaran piutang dicatat.', 'success'); Utils.closeModal(); Router.render();
      }).catch(function (err) { Utils.toast(err.message, 'error'); btn.disabled = false; btn.textContent = 'Simpan Pembayaran'; });
    });
  }

  return { render: render };
})();
