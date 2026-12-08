// 4. HALAMAN ADMIN (dashboard, produk, batch, penjualan, laporan)
// ============================================================
// Ringkasan keuangan tidak menghitung pesanan yang refund-nya sudah selesai.
let adminSearchText = '';
let purchaseRankingPeriod = 'all';
let purchaseCustomerQuery = '';
let purchaseProductQuery = '';

const pendingPaymentOrders = () =>
    orders.filter(order => order.payment_status === 'Menunggu Verifikasi' && order.status !== 'Dibatalkan');
const orderUnits = list =>
    list.reduce((total, order) => total + order.items.reduce((quantity, item) => quantity + item.qty, 0), 0);
const paidOrderIncome = list =>
    list
        .filter(order => order.payment_status === 'Lunas' && order.refund_status !== 'Selesai')
        .reduce((total, order) => total + order.total, 0);
const paidOrderGrossIncome = list =>
    list.filter(order => order.payment_status === 'Lunas').reduce((total, order) => total + order.total, 0);
const orderBatch = order => {
    return batches.find(batch => batch.id === Number(order.batch_id)) || null;
};
const batchOrders = batch => orders.filter(order => orderBatch(order)?.id === batch.id);
const batchExpenses = batch =>
    outs
        .filter(expense => expense.batchId === batch.id)
        .reduce((total, expense) => total + expense.jumlah, 0);
const incomeForMonth = month => paidOrderGrossIncome(orders.filter(order => order.tgl.startsWith(month)));
const expensesForMonth = month =>
    outs.filter(expense => expense.bulan === month).reduce((total, expense) => total + expense.jumlah, 0);
const reportMonths = () =>
    [...new Set([YM, ...orders.map(order => order.tgl.slice(0, 7)), ...outs.map(expense => expense.bulan)])]
        .sort()
        .reverse();
const dashboardChartMonths = () => {
    const year = Number(YM.slice(0, 4));
    const monthsThisYear = Array.from(
        { length: 12 },
        (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`,
    );
    const batchMonths = batches.map(batch => batch.mulai.slice(0, 7));
    return [...new Set([...reportMonths(), ...monthsThisYear, ...batchMonths])].sort().reverse();
};

function purchaseRankingOrders() {
    const datePrefix =
        purchaseRankingPeriod === 'year' ? YM.slice(0, 4) : purchaseRankingPeriod === 'month' ? YM : '';
    return orders.filter(
        order =>
            order.payment_status === 'Lunas' &&
            order.refund_status !== 'Selesai' &&
            (!datePrefix || order.tgl.startsWith(datePrefix)),
    );
}

function rankedCustomers(paidOrders) {
    const customers = new Map();
    paidOrders.forEach(order => {
        const email = String(order.customer_email || '').trim().toLowerCase();
        const phone = String(order.telepon || '').trim();
        const name = String(order.nama || 'Pelanggan').trim();
        const key = email || phone || name.toLowerCase();
        const customer = customers.get(key) || {
            name,
            email,
            phone,
            orderCount: 0,
            total: 0,
            searchText: `${name} ${email} ${phone}`.toLocaleLowerCase(),
        };
        customer.orderCount += 1;
        customer.total += Number(order.total) || 0;
        customers.set(key, customer);
    });
    return [...customers.values()].sort(
        (a, b) => b.orderCount - a.orderCount || b.total - a.total || a.name.localeCompare(b.name),
    );
}

function rankedProducts(paidOrders) {
    const productsByName = new Map();
    paidOrders.forEach(order => {
        order.items.forEach(item => {
            const name = String(item.nama || 'Produk').trim();
            const key = name.toLocaleLowerCase();
            const product = productsByName.get(key) || { name, quantity: 0 };
            product.quantity += Number(item.qty) || 0;
            productsByName.set(key, product);
        });
    });
    return [...productsByName.values()].sort(
        (a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name),
    );
}

function filterPurchaseRankings() {
    const periodFilter = $('#purchaseRankingPeriod');
    if (!periodFilter) return;
    purchaseRankingPeriod = periodFilter.value;
    purchaseCustomerQuery = ($('#purchaseCustomerSearch')?.value || '').trim();
    purchaseProductQuery = ($('#purchaseProductSearch')?.value || '').trim();
    const customerSearch = purchaseCustomerQuery.toLocaleLowerCase();
    const productSearch = purchaseProductQuery.toLocaleLowerCase();

    const paidOrders = purchaseRankingOrders();
    const customers = rankedCustomers(paidOrders);
    const customerRows = customers
        .map((customer, index) => ({ ...customer, rank: index + 1 }))
        .filter(customer => customer.searchText.includes(customerSearch))
        .slice(0, 3)
        .map(
            customer =>
                `<article class="purchase-ranking-item">
                  <span class="purchase-ranking-position">${String(customer.rank).padStart(2, '0')}</span>
                  <div class="purchase-ranking-name"><strong>${batchHtml(customer.name)}</strong>${customer.phone ? `<small>${batchHtml(customer.phone)}</small>` : ''}</div>
                  <div class="purchase-ranking-metrics">
                    <div><small>Pesanan</small><strong>${customer.orderCount}</strong></div>
                    <div><small>Total belanja</small><strong>${rp(customer.total)}</strong></div>
                  </div>
                </article>`,
        );
    const products = rankedProducts(paidOrders);
    const productRows = products
        .map((product, index) => ({ ...product, rank: index + 1 }))
        .filter(product => product.name.toLocaleLowerCase().includes(productSearch))
        .slice(0, 3)
        .map(
            product =>
                `<article class="purchase-ranking-item purchase-ranking-product">
                  <span class="purchase-ranking-position">${String(product.rank).padStart(2, '0')}</span>
                  <div class="purchase-ranking-name"><strong>${batchHtml(product.name)}</strong></div>
                  <div class="purchase-ranking-metrics"><div><small>Unit terjual</small><strong>${product.quantity}</strong></div></div>
                </article>`,
        );

    $('#purchaseCustomerResults').innerHTML = customerRows.length
        ? customerRows.join('')
        : `<p class="purchase-ranking-empty">${customers.length ? 'Pelanggan tidak ditemukan.' : 'Belum ada pesanan lunas pada periode ini.'}</p>`;
    $('#purchaseProductResults').innerHTML = productRows.length
        ? productRows.join('')
        : `<p class="purchase-ranking-empty">${products.length ? 'Produk tidak ditemukan.' : 'Belum ada produk terjual pada periode ini.'}</p>`;
}

function purchaseRankingsMarkup() {
    const currentYear = YM.slice(0, 4);
    const currentMonth = `${BULAN[Number(YM.slice(5, 7)) - 1]} ${currentYear}`;
    return `<section class="purchase-rankings my-3">
      <div class="purchase-rankings-heading">
        <div><span class="purchase-ranking-eyebrow">ANALISIS PENJUALAN</span><h5 class="mb-1">Pelanggan &amp; produk terlaris</h5><p>Data berdasarkan pesanan lunas, tidak termasuk refund selesai.</p></div>
        <label for="purchaseRankingPeriod">Periode
          <select id="purchaseRankingPeriod" class="form-select form-select-sm" onchange="filterPurchaseRankings()">
            <option value="all" ${purchaseRankingPeriod === 'all' ? 'selected' : ''}>Semua waktu</option>
            <option value="year" ${purchaseRankingPeriod === 'year' ? 'selected' : ''}>Tahun ini · ${currentYear}</option>
            <option value="month" ${purchaseRankingPeriod === 'month' ? 'selected' : ''}>Bulan ini · ${currentMonth}</option>
          </select>
        </label>
      </div>
      <div class="row g-3">
        <div class="col-lg-6">
          <section class="purchase-ranking-panel">
            <div class="purchase-ranking-panel-heading"><span class="purchase-ranking-icon"><i class="bi bi-people"></i></span><div><h6>Pelanggan paling aktif</h6><p>Diurutkan dari jumlah pesanan</p></div></div>
            <input id="purchaseCustomerSearch" class="form-control form-control-sm purchase-ranking-search" type="search" aria-label="Cari pelanggan" placeholder="Cari nama, telepon, atau email" value="${batchHtml(purchaseCustomerQuery)}" oninput="filterPurchaseRankings()">
            <div id="purchaseCustomerResults" class="purchase-ranking-list"></div>
          </section>
        </div>
        <div class="col-lg-6">
          <section class="purchase-ranking-panel">
            <div class="purchase-ranking-panel-heading"><span class="purchase-ranking-icon purchase-ranking-icon-product"><i class="bi bi-bag-check"></i></span><div><h6>Produk paling banyak dibeli</h6><p>Diurutkan dari jumlah unit terjual</p></div></div>
            <input id="purchaseProductSearch" class="form-control form-control-sm purchase-ranking-search" type="search" aria-label="Cari produk" placeholder="Cari nama produk" value="${batchHtml(purchaseProductQuery)}" oninput="filterPurchaseRankings()">
            <div id="purchaseProductResults" class="purchase-ranking-list"></div>
          </section>
        </div>
      </div>
    </section>`;
}

const unreadAdminNotificationCount = () => adminNotificationItems.filter(item => !item.read_at).length;
const unreadAdminOrderNotificationCount = () =>
    adminNotificationItems.filter(item => !item.read_at && ['order_created', 'order_cancelled'].includes(item.type))
        .length;
const unreadAdminFeedbackCount = () => adminFeedbackItems.filter(item => item.notification_id && !item.read_at).length;

async function markAdminPageNotificationsRead(page) {
    const section = {
        penjualan: 'orders',
        feedback: 'feedback',
        notifikasi: 'notifications',
    }[page];
    if (!section) return;
    const hasUnread =
        section === 'orders'
            ? unreadAdminOrderNotificationCount() > 0
            : section === 'feedback'
              ? unreadAdminFeedbackCount() > 0
              : unreadAdminNotificationCount() > 0;
    if (!hasUnread) return;

    await api('notification-read-section', { method: 'POST', body: { section } });
    const types =
        section === 'orders' ? ['order_created', 'order_cancelled'] : section === 'feedback' ? ['feedback'] : null;
    const readAt = new Date().toISOString();
    const readIds = new Set(
        adminNotificationItems.filter(item => !types || types.includes(item.type)).map(item => item.id),
    );
    adminNotificationItems = adminNotificationItems.map(item =>
        readIds.has(item.id) ? { ...item, read_at: item.read_at || readAt } : item,
    );
    if (section === 'feedback' || section === 'notifications') {
        adminFeedbackItems = adminFeedbackItems.map(item =>
            readIds.has(Number(item.notification_id)) ? { ...item, read_at: item.read_at || readAt } : item,
        );
    }
}

function syncAdminNotifications(data) {
    adminNotificationItems = (data.notifications || []).map(item => ({
        ...item,
        id: Number(item.id),
        order_id: item.order_id === null ? null : Number(item.order_id),
        feedback_id: item.feedback_id === null ? null : Number(item.feedback_id),
        createdAt: item.created_at,
        icon: item.type === 'feedback' ? 'bi-chat-left-text' : 'bi-receipt',
    }));
    adminFeedbackItems = data.feedback || [];
}

function adminNotificationPanel() {
    const items = adminNotificationItems.slice(0, 10);
    return `<div class="admin-notifications-heading"><strong>Notifikasi terbaru</strong><div class="d-flex gap-2">
      <button type="button" class="btn btn-link btn-sm p-0" onclick="refreshAdminNotifications()">Perbarui</button>
      ${unreadAdminNotificationCount() ? '<button type="button" class="btn btn-link btn-sm p-0" onclick="markAllAdminNotificationsRead()">Tandai dibaca</button>' : ''}
    </div></div>
    ${
        items.length
            ? `<div class="admin-notification-list">${items
                  .map(item => {
                      const unread = !item.read_at;
                      const destination = item.feedback_id ? '#/admin/feedback' : '#/admin/penjualan';
                      return `<a class="admin-notification-item ${unread ? 'is-unread' : ''}" href="${destination}" onclick="openAdminNotification(${item.id},'${destination}');return false">
        <span class="admin-notification-dot" aria-hidden="true"></span><span class="admin-notification-copy">
          <strong>${batchHtml(item.title)}</strong><span>${batchHtml(item.message)}</span>
          <small>${batchHtml(item.createdAt ? formatDateTime(item.createdAt) : 'Waktu tidak tersedia')} · ${unread ? 'Belum dibaca' : 'Sudah dibaca'}</small>
        </span></a>`;
                  })
                  .join('')}</div>`
            : '<p class="text-muted small mb-0">Belum ada notifikasi admin.</p>'
    }`;
}

async function openAdminNotification(id, destination) {
    try {
        await api('notification-read', { method: 'POST', body: { id } });
        adminDataLoaded = false;
        await loadAdminData();
        location.hash = destination;
    } catch (error) {
        flash(`Notifikasi gagal diperbarui: ${error.message}`);
    }
}

async function markAdminNotificationRead(id) {
    try {
        await api('notification-read', { method: 'POST', body: { id } });
        adminDataLoaded = false;
        await loadAdminData();
        await render();
    } catch (error) {
        flash(`Notifikasi gagal diperbarui: ${error.message}`);
    }
}

async function markAllAdminNotificationsRead() {
    try {
        await api('notification-read-all', { method: 'POST', body: {} });
        adminDataLoaded = false;
        await loadAdminData();
        await render();
    } catch (error) {
        flash(`Notifikasi gagal diperbarui: ${error.message}`);
    }
}

async function refreshAdminNotifications() {
    adminDataLoaded = false;
    try {
        await loadAdminData();
        await render();
    } catch (error) {
        flash(`Notifikasi gagal diperbarui: ${error.message}`);
    }
}

let adminNotificationTimer = null;
let adminNotificationRefreshInFlight = false;
function startAdminNotificationPolling() {
    if (adminNotificationTimer) return;
    adminNotificationTimer = setInterval(async () => {
        if (user?.role !== 'admin' || !adminDataLoaded || adminNotificationRefreshInFlight) return;
        adminNotificationRefreshInFlight = true;
        adminDataLoaded = false;
        try {
            await loadAdminData();
            if (location.hash.startsWith('#/admin/')) {
                const page = location.hash.slice(2).split('/')[1];
                await markAdminPageNotificationsRead(page);
                await render();
            }
        } catch (error) {
            flash(`Notifikasi admin gagal diperbarui: ${error.message}`);
        } finally {
            adminNotificationRefreshInFlight = false;
        }
    }, 30000);
}

const adminEditButton = (action, label = 'Edit') =>
    `<button type="button" class="btn btn-sm btn-outline-primary" onclick="${action}"><i class="bi bi-pencil me-1"></i>${label}</button>`;
const adminAddButton = (action, label) =>
    `<button type="button" class="btn btn-info btn-sm text-white" onclick="${action}"><i class="bi bi-plus-lg me-1"></i>${label}</button>`;

function showBatchDetails(batchId) {
    const batch = batches.find(item => item.id === Number(batchId));
    if (!batch) return flash('Batch PO tidak ditemukan.');

    const productsInBatch = batchProductRecap.filter(item => item.batchId === batch.id);
    const rows = productsInBatch
        .map(
            (item, index) =>
                `<tr><td>${index + 1}</td><td>${batchHtml(item.nama)}</td><td>${item.jumlah}</td></tr>`,
        )
        .join('');
    const content = rows
        ? `<div class="table-responsive"><table class="table table-bordered table-striped align-middle mb-0"><thead><tr><th>No.</th><th>Nama Produk</th><th>Jumlah Pesanan Lunas</th></tr></thead><tbody>${rows}</tbody></table></div>`
        : '<p class="text-muted mb-0">Belum ada pesanan lunas untuk batch ini.</p>';
    modal(`Detail Batch PO: ${batchHtml(batch.nama)}`, content);
}

const A = {
    dashboard: () => {
        const pending = pendingPaymentOrders();
        const expenses = expensesForMonth(YM);
        const chartMonthOptions = dashboardChartMonths()
            .map(
                month =>
                    `<option value="${month}">${BULAN[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}</option>`,
            )
            .join('');
        const stats = [
            ['Pemasukan bulan ini', rp(incomeForMonth(YM)), '#00a884', 'Dari pesanan lunas'],
            ['Menunggu verifikasi', pending.length, '#ef9d22', 'Bukti pembayaran perlu diperiksa'],
            ['Pengeluaran bulan ini', rp(expenses), '#e15b64', 'Berdasarkan catatan pengeluaran'],
        ];
        return `<div class="d-flex justify-content-between align-items-start flex-wrap gap-2"><div><h4 class="mb-1">Dashboard Admin</h4><p class="text-muted mb-0">Ringkasan pesanan dan operasional KU-KISS.</p></div><a href="#/admin/penjualan" class="btn btn-outline-maroon btn-sm"><i class="bi bi-receipt me-1"></i>Kelola pesanan</a></div>
      <div class="admin-dashboard-batch-status">${batchStatusCard()}</div>
      <div class="row g-3 my-2">${stats.map(([title, value, color, note]) => `<div class="col-md-4"><div class="box3d stat h-100" style="border-color:${color}"><span class="text-muted small">${title}</span><b>${value}</b><small class="text-muted">${note}</small></div></div>`).join('')}</div>
      <div class="row g-3 mt-1"><div class="col-12"><section class="box3d p-3"><div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-1"><div><h5 class="mb-1">Tren keuangan</h5><p id="dashboardChartCaption" class="text-muted small mb-0" aria-live="polite">Laba/rugi per bulan pada tahun berjalan.</p></div><select id="dashboardChartMonth" class="form-select form-select-sm w-auto" aria-label="Pilih bulan pada grafik" onchange="setDashboardChartMonth(this.value)"><option value="">Tren tahun ini</option>${chartMonthOptions}</select></div><div id="dashboardChartSummary" class="dashboard-chart-summary" aria-live="polite" hidden><div class="dashboard-chart-summary-income"><small>Total pemasukan</small><strong id="dashboardChartIncome"></strong></div><div class="dashboard-chart-summary-expenses"><small>Total pengeluaran</small><strong id="dashboardChartExpenses"></strong></div><div class="dashboard-chart-summary-profit"><small>Total laba/rugi</small><strong id="dashboardChartProfit"></strong></div></div><div class="dashboard-chart-frame"><canvas id="ch" aria-label="Grafik tren keuntungan dan kerugian" role="img"></canvas></div><a href="#/admin/laporan" class="btn btn-outline-maroon btn-sm mt-2">Buka laporan pemasukan dan pengeluaran</a></section></div></div>
      ${purchaseRankingsMarkup()}`;
    },
    produk: () =>
        `<div class="d-flex justify-content-between"><h4>Produk</h4>${adminAddButton('prodForm()', 'Tambah Produk')}</div>${tbl(
            ['No.', 'Foto', 'Kode Produk', 'Nama Produk', 'Deskripsi', 'Harga', 'Status', 'Aksi'],
            products.map(
                (p, i) =>
                    `<tr><td>${i + 1}</td><td><img class="admin-product-thumbnail" src="${productImage(p.img)}" alt="${p.nama}"></td><td>${p.kode}</td><td>${p.nama}</td><td>${p.desc.slice(0, 70)}</td><td>${rp(p.harga)}</td><td><span class="badge ${p.active ? 'bg-success' : 'bg-secondary'}">${p.active ? 'Ready' : 'Tidak ready'}</span></td><td><button class="btn btn-sm ${p.active ? 'btn-outline-danger' : 'btn-outline-success'}" onclick="setProductAvailability(${p.id}, ${!p.active})">${p.active ? 'Sembunyikan' : 'Tampilkan'}</button> ${adminEditButton(`prodForm(${p.id})`)}</td></tr>`,
            ),
        '',
        true,
    )}`,
    batch: () => {
        const today = new Date().toLocaleDateString('sv-SE');
        return `<div class="d-flex justify-content-between align-items-center flex-wrap gap-2"><h4 class="mb-0">Batch PO</h4>${adminAddButton('batchForm()', 'Buat &amp; Buka Batch PO')}</div>
      <p class="text-muted mt-2">Pelanggan dapat checkout hanya selama tanggal batch yang berstatus dibuka.</p>
      ${batches.length ? tbl(
          ['No.', 'Nama Batch', 'Tanggal Buka', 'Tanggal Tutup', 'Status', 'Aksi', 'Detail'],
          batches.map((batch, i) => {
              const status =
                  batch.status === 'dibuka' && today < batch.mulai
                      ? 'Dibuka (terjadwal)'
                      : batch.status === 'dibuka' && today > batch.selesai
                        ? 'Dibuka (tanggal lewat)'
                        : batch.status === 'dibuka'
                          ? 'Dibuka'
                          : batch.status.charAt(0).toUpperCase() + batch.status.slice(1);
              const action =
                  batch.status === 'dibuka'
                      ? `<button class="btn btn-sm btn-danger" onclick="closeBatch(${batch.id})">Tutup Batch</button>`
                      : ['ditutup', 'diproduksi'].includes(batch.status)
                          ? `<button class="btn btn-sm btn-success" onclick="finishBatch(${batch.id})">Selesai</button>`
                          : '-';
              const details =
                  `<button type="button" class="btn btn-sm btn-outline-primary" onclick="showBatchDetails(${batch.id})" aria-label="Lihat detail pesanan ${batchHtml(batch.nama)}" title="Lihat detail pesanan"><i class="bi bi-eye"></i></button>`;
              return `<tr><td>${i + 1}</td><td>${batchHtml(batch.nama)}</td><td>${batchHtml(batch.mulai)}</td><td>${batchHtml(batch.selesai)}</td><td>${batchHtml(status)}</td><td>${action}</td><td>${details}</td></tr>`;
          }),
          '',
          true,
      ) : '<div class="box3d p-3 text-muted">Belum ada data batch PO.</div>'}`;
    },
    resep: () => recipesPage(),
    bahan: () => ingredientsPage(),
    feedback: () => {
        const rows = adminFeedbackItems.map((feedback, index) => {
            const id = Number(feedback.id);
            const unread = Boolean(feedback.notification_id && !feedback.read_at);
            const readStatus = feedback.notification_id ? (unread ? 'Belum dibaca' : 'Sudah dibaca') : 'Data lama';
            const attachment = feedback.has_attachment
                ? `<button class="btn btn-sm btn-outline-primary" onclick="viewFeedbackAttachment(${id},'${feedback.attachment_type}')">Lihat lampiran</button>`
                : '-';
            return `<tr><td>${index + 1}</td><td>${batchHtml(feedback.customer_name || feedback.name || 'Pelanggan')}</td>
        <td>${feedback.order_id ? `#${batchHtml(feedback.order_id)}` : '-'}</td><td>${feedback.damage_report ? '<span class="badge text-bg-danger me-1">Kerusakan</span>' : ''}${batchHtml(feedback.message || feedback.content || feedback.komentar || '')}</td>
        <td>${attachment}</td><td>${batchHtml(formatDateTime(feedback.created_at))}</td><td><span class="badge ${unread ? 'text-bg-warning' : feedback.notification_id ? 'text-bg-success' : 'text-bg-secondary'}">${readStatus}</span></td>
        </tr>`;
        });
        return `<h4>Feedback Pelanggan</h4><p class="text-muted">Kritik, saran, dan masukan dari pelanggan.</p>
     ${rows.length ? tbl(['No.', 'Pelanggan', 'Pesanan', 'Feedback', 'Lampiran', 'Waktu', 'Status'], rows, '', true) : '<div class="alert alert-info">Belum ada feedback yang diterima.</div>'}`;
    },
    notifikasi: () =>
        `<div class="admin-notifications-page"><div class="mb-3"><h4 class="mb-1">Notifikasi Admin</h4><p class="text-muted mb-0">Pemberitahuan pesanan, pembatalan, dan feedback terbaru.</p></div>${adminNotificationPanel()}</div>`,
    penjualan: () =>
        `<div class="d-flex justify-content-between align-items-center flex-wrap gap-2"><div><h4 class="mb-1">Daftar Pesanan</h4><p class="text-muted mb-0">Verifikasi pembayaran, pantau status, dan dokumentasikan pesanan.</p></div><select id="orderStatusFilter" class="form-select form-select-sm admin-filter" onchange="filterAdminOrders()"><option value="">Semua pembayaran</option><option value="Menunggu Verifikasi">Menunggu verifikasi</option><option value="Lunas">Lunas</option><option value="Ditolak">Ditolak</option><option value="Dibatalkan">Dibatalkan</option></select></div>${sales()}`,
    laporan: () => {
        const months = reportMonths();
        const latestBatch = batches[0];
        const latestBatchFinished = latestBatch?.status === 'selesai';
        const hasActiveExpenseBatch =
            !latestBatchFinished &&
            batches.some(batch => ['dibuka', 'ditutup', 'diproduksi'].includes(batch.status));
        const expenseActionMessage = latestBatchFinished
            ? 'Batch PO terbaru sudah selesai. Fitur tambah pengeluaran tidak tersedia.'
            : 'Pengeluaran baru hanya dapat ditambahkan selama ada batch PO yang belum selesai.';
        const monthRows = months.map((month, index) => {
            const income = incomeForMonth(month);
            const expenses = expensesForMonth(month);
            return `<tr><td>${index + 1}</td><td>${BULAN[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}</td><td>${rp(expenses)}</td><td>${rp(income)}</td><td>${rp(income - expenses)}</td><td><a class="btn btn-sm btn-success" href="#/admin/laporan/${month}" title="Lihat detail bulan"><i class="bi bi-eye"></i></a></td></tr>`;
        });
        const expenseRows = outs.map((expense, index) => {
            const batch = batches.find(item => item.id === expense.batchId);
            const batchName = batch?.nama || (expense.batchId ? `Batch ${expense.batchId}` : 'Tanpa Batch');
            const typeBadge =
                expense.type === 'Refund'
                    ? 'text-bg-danger'
                    : expense.type === 'Bahan Baku'
                      ? 'text-bg-primary'
                      : 'text-bg-secondary';
            const actions = expense.isBatchPurchase
                ? '<span class="badge text-bg-light">Dari belanja rekap</span>'
                : expense.type === 'Refund' || expense.orderId
                  ? '<span class="badge text-bg-light">Otomatis · Refund</span>'
                  : batch?.status === 'selesai'
                    ? '<span class="badge text-bg-light">Batch selesai</span>'
                  : acts(`outForm(${expense.id})`);
            return `<tr><td>${index + 1}</td><td>${batchHtml(batchName)}</td><td>${batchHtml(expense.tanggal)}</td>
                <td><span class="badge ${typeBadge}">${batchHtml(expense.type)}</span></td>
                <td>${batchHtml(expense.keterangan || '-')}</td>
                <td>${expense.quantity === null ? '-' : `${formatReportQuantity(expense.quantity)} ${batchHtml(expense.unit || '')}`}</td>
                <td>${rp(expense.jumlah)}</td><td>${actions}</td></tr>`;
        });
        const closedBatches = batches.filter(batch => ['ditutup', 'diproduksi', 'selesai'].includes(batch.status));
        const closedBatchRows = closedBatches.map((batch, index) =>
            `<tr><td>${index + 1}</td><td>${batchHtml(batch.nama)}</td><td><a class="btn btn-sm btn-maroon" href="#/admin/laporan/batch/${batch.id}">Lihat rekap kebutuhan</a></td></tr>`,
        );
        return `<h4>Laporan Pemasukan dan Pengeluaran</h4><p class="text-muted">Pemasukan dihitung dari pesanan lunas. Total keuntungan merupakan pemasukan dikurangi pengeluaran.</p>
      <section class="mt-4"><h5>Ringkasan bulanan</h5>${tbl(['No.', 'Periode', 'Total uang keluar', 'Total uang masuk', 'Total keuntungan', 'Detail'], monthRows, '', true)}</section>
      <section class="mt-4"><div class="d-flex justify-content-between align-items-center flex-wrap gap-2"><div><h5 class="mb-1">Catatan pengeluaran</h5><p class="text-muted small mb-0">Pilih batch PO yang belum selesai untuk mencatat pengeluaran baru.</p>${hasActiveExpenseBatch ? '' : `<p class="text-danger small mb-0">${batchHtml(expenseActionMessage)}</p>`}</div>${hasActiveExpenseBatch ? adminAddButton('outForm()', 'Tambah pengeluaran') : `<button type="button" class="btn btn-info btn-sm text-white" disabled title="${batchHtml(expenseActionMessage)}"><i class="bi bi-plus-lg me-1"></i>Tambah pengeluaran</button>`}</div>
      ${expenseRows.length ? tbl(['No.', 'Batch', 'Tanggal', 'Jenis', 'Keterangan', 'Jumlah bahan', 'Total (Rp)', 'Aksi'], expenseRows, '', true) : '<div class="box3d p-3 mt-2 text-muted">Belum ada catatan pengeluaran.</div>'}</section>
      <section class="mt-4"><h5>Laporan rekap kebutuhan bahan baku per batch tertutup</h5><p class="small text-muted">Kebutuhan dihitung dari jumlah pesanan lunas yang tidak dibatalkan atau refund selesai.</p>${closedBatchRows.length ? tbl(['No.', 'Batch PO', 'Laporan'], closedBatchRows, '', true) : '<div class="box3d p-3 text-muted">Belum ada batch tertutup.</div>'}</section>`;
    },
};

// Tampilan detail laporan untuk satu bulan
function reportDetail(bulan) {
    const periode = /^\d{4}-\d{2}$/.test(bulan || '') ? bulan : YM;
    const namaBulan = BULAN[Number(periode.slice(5, 7)) - 1] || 'Laporan';
    const daftar = orders.filter(order => order.tgl.startsWith(periode));
    const lunas = daftar.filter(order => order.payment_status === 'Lunas');
    const masuk = paidOrderGrossIncome(lunas);
    const keluar = expensesForMonth(periode);
    const expenseGroups = new Map();
    outs.filter(expense => expense.bulan === periode).forEach(expense => {
        const batchId = expense.batchId || 0;
        const batch = batches.find(item => item.id === batchId);
        const group = expenseGroups.get(batchId) || {
            batchName: batch?.nama || (batchId ? `Batch ${batchId}` : 'Tanpa Batch'),
            total: 0,
            details: [],
        };
        group.total += expense.jumlah;
        if (expense.isBatchPurchase) {
            const batchReport = batchIngredientNeedSummary(batchId);
            if (batchReport.materials.length) {
                batchReport.materials.forEach(item => {
                    group.details.push({
                        type: 'Bahan Baku',
                        name: item.name,
                        quantity: item.quantity,
                        unit: item.unit || '',
                        amount: item.cost,
                    });
                });
            } else {
                group.details.push({
                    type: 'Bahan Baku',
                    name: expense.keterangan || 'Rekap bahan belum tersedia',
                    quantity: null,
                    unit: '',
                    amount: expense.jumlah,
                });
            }
        } else {
            group.details.push({
                type: expense.type,
                name: expense.keterangan || '-',
                quantity: expense.quantity,
                unit: expense.unit || '',
                amount: expense.jumlah,
            });
        }
        expenseGroups.set(batchId, group);
    });
    let expenseRowNumber = 0;
    const expenseBreakdown = expenseGroups.size
        ? [...expenseGroups.values()]
              .map(group => {
                  const detailsByTypeAndName = new Map();
                  group.details.forEach(detail => {
                      const key = JSON.stringify([
                          String(detail.type).trim().toLocaleLowerCase(),
                          String(detail.name).trim().toLocaleLowerCase(),
                      ]);
                      const combined = detailsByTypeAndName.get(key) || {
                          type: detail.type,
                          name: detail.name,
                          quantities: new Map(),
                          amount: 0,
                      };
                      if (detail.quantity !== null && detail.quantity !== undefined) {
                          const unitKey = String(detail.unit || '').trim().toLocaleLowerCase();
                          const unitTotal = combined.quantities.get(unitKey) || {
                              unit: detail.unit || '',
                              quantity: 0,
                          };
                          unitTotal.quantity += detail.quantity;
                          combined.quantities.set(unitKey, unitTotal);
                      }
                      combined.amount += detail.amount;
                      detailsByTypeAndName.set(key, combined);
                  });
                  const rows = [...detailsByTypeAndName.values()]
                      .map(
                          detail => {
                              const quantity =
                                  [...detail.quantities.values()]
                                      .map(
                                          item =>
                                              `${formatReportQuantity(item.quantity)}${item.unit ? ` ${batchHtml(item.unit)}` : ''}`,
                                      )
                                      .join(', ') || '-';
                              return `<tr><td>${++expenseRowNumber}</td><td>${batchHtml(detail.type)}</td><td>${batchHtml(detail.name)}</td><td>${quantity}</td><td>${rp(detail.amount)}</td></tr>`;
                          },
                      )
                      .join('');
                  return `<section class="mb-3"><div class="d-flex justify-content-between align-items-center flex-wrap gap-2"><h6 class="mb-1">${batchHtml(group.batchName)}</h6><strong>Subtotal pengeluaran: ${rp(group.total)}</strong></div><div class="table-responsive mt-2"><table class="table table-bordered table-striped tbl align-middle"><thead><tr><th>No.</th><th>Jenis</th><th>Nama bahan</th><th>Jumlah kebutuhan</th><th>Biaya pembelian</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
              })
              .join('')
        : '<div class="box3d p-3 text-muted">Belum ada pengeluaran pada bulan ini.</div>';
    return `<div class="report-landscape">
    <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
      <div><h4>Laporan Pemasukan ${namaBulan} ${periode.slice(0, 4)}</h4><p class="text-muted mb-0">Pesanan lunas: ${lunas.length} · Refund selesai: ${lunas.filter(order => order.refund_status === 'Selesai').length} · Belum lunas: ${daftar.filter(order => order.payment_status !== 'Lunas').length}</p></div>
      <button class="btn btn-maroon btn-sm" onclick="window.print()"><i class="bi bi-download me-1"></i>Download / Cetak</button>
    </div>
    ${tbl(
        ['No.', 'Tanggal pesanan', 'Batch', 'Pelanggan', 'Item Dibeli', 'Pembayaran', 'Total'],
        daftar.map(
            (order, index) => {
                const paymentStatus =
                    order.payment_status === 'Lunas' && order.refund_status === 'Selesai'
                        ? 'Lunas · Refund'
                        : order.payment_status === 'Lunas' && order.refund_status === 'Menunggu'
                          ? 'Lunas · Refund menunggu'
                          : order.payment_status;
                return `<tr><td>${index + 1}</td><td>${formatDateTime(order.tgl)}</td><td>${batchHtml(order.batch_name || (order.batch_id ? `Batch ${order.batch_id}` : '-'))}</td><td>${batchHtml(order.nama)}</td><td>${order.items.map(item => `${item.qty}x ${batchHtml(item.nama)}`).join('<br>')}</td><td>${batchHtml(paymentStatus)}</td><td>${order.payment_status === 'Lunas' ? rp(order.total) : '<span class="text-muted">Belum masuk pemasukan</span>'}</td></tr>`;
            },
        ),
        '',
        true,
    )}
    <section class="mt-4"><h5>Rincian Pengeluaran per Batch dan Bahan — ${namaBulan} ${periode.slice(0, 4)}</h5>
      <p class="text-muted small">Rincian memakai snapshot pembelian bila tersedia; jika tidak, bahan, jumlah, dan perkiraan biayanya diambil dari rekap kebutuhan pesanan dan resep. Subtotal batch tetap memakai nilai pengeluaran aktual. Pengeluaran tanpa batch ditampilkan tersendiri.</p>
      ${expenseBreakdown}</section>
    <div class="table-responsive mt-3"><table class="table table-bordered tbl"><tbody>
      <tr><th class="report-total">Total uang masuk</th><td>${rp(masuk)}</td></tr>
      <tr><th class="report-total">Total uang keluar</th><td>${rp(keluar)}</td></tr>
      <tr><th class="report-total">Total keuntungan</th><td>${rp(masuk - keluar)}</td></tr>
    </tbody></table></div>
    <a href="#/admin/laporan" class="btn btn-outline-secondary btn-sm mt-2"><i class="bi bi-arrow-left me-1"></i>Kembali ke Laporan</a>
    </div>`;
}

const acts = editAction => adminEditButton(editAction);
const pager = (n, paginated = false, pageSize = 10, pageUnit = 'Data') =>
    `<div class="d-flex justify-content-between small my-2" ${paginated ? 'data-table-pager' : ''}><span class="pager-count" data-total="${n}">Menampilkan ${n ? 1 : 0} sampai ${n} dari ${n} ${pageUnit}</span><div class="pg">${paginated ? `<button type="button" onclick="changeTablePage(this,-1)" aria-label="Halaman sebelumnya" disabled>Sebelumnya</button><b class="pager-page" aria-live="polite">1 / ${Math.max(1, Math.ceil(n / pageSize))}</b><button type="button" onclick="changeTablePage(this,1)" aria-label="Halaman selanjutnya" ${n > pageSize ? '' : 'disabled'}>Selanjutnya</button>` : '<span>Sebelumnya</span><b>1</b><span>Selanjutnya</span>'}</div></div>`;
const tbl = (
    h,
    rows,
    tableClass = '',
    paginated = false,
    pageSize = 10,
    pageMode = 'rows',
    pageItemCount = rows.length,
) =>
    `<div class="table-responsive mt-2"><table class="table table-bordered table-striped tbl align-middle ${tableClass}" ${paginated ? `data-page-size="${pageSize}" data-page-mode="${pageMode}" data-current-page="1"` : ''}><thead><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>${pager(pageItemCount, paginated, pageSize, pageMode === 'groups' ? 'Batch' : 'Data')}`;
const DELIVERY_ST = ['Diproses', 'Disiapkan', 'Siap Diantar', 'Sedang Diantar', 'Telah Diterima', 'Selesai'];
const PICKUP_ST = ['Diproses', 'Disiapkan', 'Siap Diambil', 'Pesanan telah diambil', 'Selesai'];
const STC = ['secondary', 'primary', 'warning', 'info', 'success', 'success'];
const orderStatusSteps = order => order.fulfillment === 'delivery' ? DELIVERY_ST : PICKUP_ST;
const normalizedOrderStatus = order => {
    if (order.fulfillment === 'delivery' && order.status === 'Siap Diambil') return 'Siap Diantar';
    return order.status;
};
const sales = ({ limit } = {}) => {
    const list = limit ? orders.slice(0, limit) : orders;
    const rows = list.map((order, index) => {
        const proof = order.bukti
            ? `<button class="btn btn-sm btn-light border" onclick="showProof(${order.id})">Pembayaran</button>`
            : '<span class="text-muted">-</span>';
        const hasEvidence = stage =>
            Boolean(stage === 'before' ? order.evidence_before_path : order.evidence_after_path);
        const stageEvidence = stage =>
            hasEvidence(stage)
                ? `<button class="btn btn-sm btn-outline-success" onclick="viewOrderEvidence(${order.id},'${stage}')"><i class="bi bi-image"></i> Lihat</button>`
                : '<span class="text-muted">Belum ada</span>';
        const canUploadEvidence = order.status !== 'Dibatalkan' && order.payment_status !== 'Ditolak';
        const uploadEvidenceControl = stage =>
            canUploadEvidence
                ? `<button class="btn btn-sm btn-outline-maroon" onclick="uploadOrderEvidence(${order.id},'${stage}')">Unggah foto</button>`
                : '<span class="text-muted">Tidak dapat diunggah</span>';
        const customerCancelled = order.status === 'Dibatalkan' && order.payment_status === 'Menunggu Verifikasi';
        const payment = customerCancelled
            ? '<span class="badge text-bg-danger">Dibatalkan</span>'
            : order.payment_status === 'Menunggu Verifikasi'
              ? `<button class="btn btn-sm btn-success" onclick="orderPayment(${order.id},'approve')">Terima</button> <button class="btn btn-sm btn-danger" onclick="orderPayment(${order.id},'reject')">Tolak</button>`
              : `<span class="badge ${order.payment_status === 'Lunas' ? 'text-bg-success' : order.payment_status === 'Ditolak' ? 'text-bg-danger' : 'text-bg-warning'}">${batchHtml(order.payment_status)}</span>${order.payment_status === 'Ditolak' ? `<button type="button" class="order-reason-link order-payment-reason-link" onclick="showPaymentReason(${order.id})"><i class="bi bi-info-circle"></i><span>Lihat alasan<br>pembayaran</span></button>` : ''}`;
        const canResolveCancellation =
            order.status === 'Dibatalkan' && ['Menunggu', 'Tidak Ada'].includes(order.refund_status);
        const refund =
            canResolveCancellation
                ? `<div class="refund-resolution-actions"><button type="button" class="btn btn-sm btn-outline-success" onclick="completeOrderRefund(${order.id},'refunded')" ${order.payment_status !== 'Lunas' ? 'disabled title="Pesanan belum dibayar, tidak ada dana yang dapat direfund."' : ''}>Selesai</button><button type="button" class="btn btn-sm btn-outline-secondary" onclick="completeOrderRefund(${order.id},'no_refund')">Selesai tanpa refund</button></div>`
                : order.refund_status === 'Selesai'
                  ? '<span class="badge text-bg-success">Refund selesai</span>'
                  : order.refund_status === 'Tidak Perlu Refund'
                    ? '<span class="badge text-bg-secondary">Selesai tanpa refund</span>'
                    : '<span class="text-muted">-</span>';
        const steps = orderStatusSteps(order);
        const status =
            order.payment_status === 'Lunas' && !['Selesai', 'Dibatalkan'].includes(order.status)
                ? (() => {
                    const statusName = normalizedOrderStatus(order);
                    const nextStep = steps[steps.indexOf(statusName) + 1];
                    const needsFinalEvidence =
                        order.fulfillment === 'delivery'
                            ? ['Telah Diterima', 'Selesai'].includes(nextStep)
                            : nextStep === 'Pesanan telah diambil';
                    const missingEvidence = [];
                    if (needsFinalEvidence && !hasEvidence('before')) missingEvidence.push('sebelum dikirim');
                    if (needsFinalEvidence && order.fulfillment === 'delivery' && !hasEvidence('after')) {
                        missingEvidence.push('setelah dikirim');
                    }
                    const evidenceRequired = missingEvidence.length > 0;
                    const evidenceHint = evidenceRequired
                        ? `Unggah bukti ${missingEvidence.join(' dan ')} terlebih dahulu`
                        : `Lanjutkan ke ${nextStep}`;
                    return `<div class="order-status-actions"><span class="badge text-bg-${STC[steps.indexOf(statusName)] || 'secondary'}">${batchHtml(statusName)}</span><button class="btn btn-sm btn-outline-maroon" onclick="nextStatus(${order.id})" aria-label="${batchHtml(evidenceHint)}" title="${batchHtml(evidenceHint)}" ${evidenceRequired ? 'disabled' : ''}><i class="bi bi-arrow-right-circle me-1"></i>${batchHtml(nextStep)}</button>${evidenceRequired ? `<small class="text-muted text-center">${batchHtml(evidenceHint)}</small>` : ''}</div>`;
                })()
                : `<div class="order-status-actions"><span class="badge ${order.status === 'Dibatalkan' ? 'text-bg-danger' : 'text-bg-secondary'}">${batchHtml(order.status)}</span></div>`;
        const fulfillment =
            order.fulfillment === 'pickup' ? 'Pick Up' : order.fulfillment === 'delivery' ? 'Pengantaran' : '-';
        const address = order.fulfillment === 'pickup' ? '-' : order.alamat || '-';
        const paymentFilter = customerCancelled ? 'Dibatalkan' : order.payment_status;
        return `<tr data-payment-status="${batchHtml(paymentFilter)}"><td>${index + 1}</td><td><strong>#${order.id}</strong><br>${batchHtml(order.nama)}<small class="d-block text-muted">${batchHtml(order.telepon || '-')}</small></td>
      <td>${order.items.map(item => `${item.qty}x ${batchHtml(item.nama)}`).join('<br>')}</td><td>${rp(order.total)}</td><td>${fulfillment}</td><td class="order-address-cell">${batchHtml(String(address).replace(/^Wilayah:\s*/i, ''))}</td><td>${formatDateTime(order.tgl)}</td>
      <td>${payment}</td><td class="refund-resolution-cell">${refund}</td><td>${proof}</td><td>${status}${order.cancellation_reason ? `<button type="button" class="order-reason-link" onclick="showCancellationReason(${order.id})"><i class="bi bi-info-circle"></i><span>Lihat alasan<br>pembatalan</span></button>` : ''}</td><td>${stageEvidence('before')}<div class="mt-1">${uploadEvidenceControl('before')}</div></td>
      <td>${order.fulfillment === 'pickup' ? '<span class="text-muted">Tidak berlaku untuk Pick Up</span>' : `${stageEvidence('after')}<div class="mt-1">${uploadEvidenceControl('after')}</div>`}</td></tr>`;
    });
    return rows.length
        ? tbl(
              [
                  'No.',
                  'Pelanggan',
                  'Produk',
                  'Total',
                  'Metode pengambilan',
                  'Alamat',
                  'Tanggal',
                  'Pembayaran',
                  'Refund',
                  'Bukti bayar',
                  'Status pesanan',
                  'Bukti sebelum dikirim',
                  'Bukti setelah dikirim',
              ],
              rows,
              'admin-orders-table',
              true,
          )
        : '<div class="box3d p-4 mt-3 text-center text-muted">Belum ada pesanan pelanggan.</div>';
};
function showCancellationReason(id) {
    const reason = orders.find(order => order.id === Number(id))?.cancellation_reason;
    if (!reason) return flash('Alasan pembatalan tidak tersedia.');
    modal(
        'Alasan Pembatalan',
        `<div class="order-reason-card">
    <span class="badge text-bg-secondary mb-2"><i class="bi bi-info-circle me-1"></i>Catatan pelanggan</span>
    <strong class="d-block mb-1">Alasan pembatalan pesanan</strong>
    <p>${batchHtml(reason)}</p>
  </div>`,
    );
}
function viewFeedbackAttachment(id, type) {
    const url = `${API_URL}?action=feedback-attachment&id=${encodeURIComponent(id)}`;
    const content =
        type === 'video'
            ? `<video src="${url}" class="img-fluid rounded" controls playsinline></video>`
            : `<img src="${url}" class="img-fluid rounded" alt="Lampiran feedback">`;
    modal('Lampiran Feedback', `<div class="text-center">${content}</div>`);
}
const batchHtml = value =>
    String(value).replace(
        /[&<>"']/g,
        character =>
            ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;',
            })[character],
    );
const adminLayout = (
    r,
    c,
) => `<div class="admin-shell"><button class="admin-overlay" id="adminMenuOverlay" type="button" aria-label="Tutup menu" hidden></button><aside class="side" id="adminSidebar" aria-label="Navigasi admin" ${window.innerWidth <= 768 ? 'inert' : ''}><div class="side-brand">Admin KU-KISS</div>${[
    ['dashboard', 'house-door', 'Dashboard'],
    ['produk', 'tag', 'Produk'],
    ['batch', 'calendar-check', 'Batch PO'],
    ['resep', 'journal-bookmark', 'Resep'],
    ['bahan', 'boxes', 'Bahan Baku'],
    ['penjualan', 'cash-stack', 'Pesanan'],
    ['feedback', 'chat-left-text', 'Feedback'],
    ['laporan', 'graph-up-arrow', 'Laporan Keuangan'],
]
    .map(
        ([href, icon, title]) =>
            `<a class="${href === r ? 'on' : ''}" href="#/admin/${href}"${href === r ? ' aria-current="page"' : ''}><i class="bi bi-${icon} me-2"></i>${title}${href === 'penjualan' && unreadAdminOrderNotificationCount() ? `<span class="badge text-bg-danger ms-2">${unreadAdminOrderNotificationCount()}</span>` : ''}${href === 'feedback' && unreadAdminFeedbackCount() ? `<span class="badge text-bg-warning ms-2">${unreadAdminFeedbackCount()}</span>` : ''}</a>`,
    )
    .join('')}<a class="out" onclick="logout()"><i class="bi bi-box-arrow-right me-2" aria-hidden="true"></i>Keluar</a></aside>
<div class="admin-main"><div class="topbar"><button class="admin-menu-toggle" id="adminMenuToggle" type="button" aria-label="Buka menu" aria-controls="adminSidebar" aria-expanded="false"><i class="bi bi-list" aria-hidden="true"></i></button><div class="search"><i class="bi bi-search"></i><input placeholder="Cari pesanan, bahan baku, atau resep" value="${batchHtml(adminSearchText)}" oninput="adminGlobalSearch(this.value)"></div><span>Hi, Selamat Datang Admin</span></div><main class="admin-content"><div class="box3d admin-card">${c}</div></main></div></div>`;

function setAdminNavigationOpen(open) {
    document.body.classList.toggle('admin-menu-open', open);
    const toggle = document.getElementById('adminMenuToggle');
    const sidebar = document.getElementById('adminSidebar');
    const overlay = document.getElementById('adminMenuOverlay');
    if (!toggle || !sidebar || !overlay) return;

    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Tutup menu' : 'Buka menu');
    toggle.querySelector('i').className = open ? 'bi bi-x-lg' : 'bi bi-list';
    sidebar.classList.toggle('is-open', open);
    sidebar.inert = window.innerWidth <= 768 && !open;
    overlay.hidden = !open;
}

document.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    if (event.target.closest('#adminMenuToggle')) {
        const isOpen = document.getElementById('adminMenuToggle').getAttribute('aria-expanded') === 'true';
        setAdminNavigationOpen(!isOpen);
    } else if (event.target.closest('#adminMenuOverlay')) {
        setAdminNavigationOpen(false);
        document.getElementById('adminMenuToggle')?.focus();
    } else if (event.target.closest('#adminSidebar a')) {
        setAdminNavigationOpen(false);
    }
});

document.addEventListener('keydown', event => {
    const toggle = document.getElementById('adminMenuToggle');
    if (event.key === 'Escape' && toggle?.getAttribute('aria-expanded') === 'true') {
        setAdminNavigationOpen(false);
        toggle.focus();
    }
});

window.addEventListener('resize', () => {
    if (window.innerWidth > 768) setAdminNavigationOpen(false);
});

function filterAdminOrders() {
    const status = $('#orderStatusFilter')?.value || '';
    const query = adminSearchText.trim().toLowerCase();
    $$('.tbl tbody tr[data-payment-status]').forEach(row => {
        row.hidden =
            (status && row.dataset.paymentStatus !== status) ||
            (query && !row.textContent.toLowerCase().includes(query));
    });
    updateTableCounts();
}

function filterIngredients() {
    const filter = $('#ingredientStatusFilter')?.value || '';
    const query = adminSearchText.trim().toLowerCase();
    $$('#ingredientTable tbody tr[data-ingredient-name]').forEach(row => {
        row.hidden =
            (filter && row.dataset.ingredientStatus !== filter) ||
            (query && !row.dataset.ingredientName.includes(query));
    });
    updateTableCounts();
}

function updateTableCounts() {
    $$('.admin-card .tbl').forEach(table => {
        const countLabel = table.parentElement.nextElementSibling?.querySelector('.pager-count');
        if (!countLabel) return;
        const rows = [...table.querySelectorAll('tbody tr')];
        const visibleRows = rows.filter(row => !row.hidden);
        const visible = visibleRows.length;
        const pageSize = Number(table.dataset.pageSize);
        if (pageSize) {
            const isGroupPagination = table.dataset.pageMode === 'groups';
            const pageItems = isGroupPagination
                ? [...new Set(visibleRows.map(row => row.dataset.pageGroup))]
                : visibleRows;
            const itemCount = pageItems.length;
            const pageCount = Math.max(1, Math.ceil(itemCount / pageSize));
            const currentPage = Math.min(
                Math.max(1, Number(table.dataset.currentPage) || 1),
                pageCount,
            );
            const startIndex = (currentPage - 1) * pageSize;
            const currentItems = new Set(pageItems.slice(startIndex, startIndex + pageSize));
            const pageRows = isGroupPagination
                ? new Set(visibleRows.filter(row => currentItems.has(row.dataset.pageGroup)))
                : currentItems;
            table.dataset.currentPage = String(currentPage);
            rows.forEach(row => row.classList.toggle('d-none', !pageRows.has(row)));
            countLabel.dataset.total = String(itemCount);
            countLabel.textContent = `Menampilkan ${itemCount ? startIndex + 1 : 0} sampai ${Math.min(startIndex + pageSize, itemCount)} dari ${itemCount} ${isGroupPagination ? 'Batch' : 'Data'}`;
            const pagerElement = table.parentElement.nextElementSibling;
            const pageLabel = pagerElement.querySelector('.pager-page');
            const previousButton = pagerElement.querySelector('[aria-label="Halaman sebelumnya"]');
            const nextButton = pagerElement.querySelector('[aria-label="Halaman selanjutnya"]');
            if (pageLabel) pageLabel.textContent = `${currentPage} / ${pageCount}`;
            if (previousButton) previousButton.disabled = currentPage <= 1;
            if (nextButton) nextButton.disabled = currentPage >= pageCount;
            return;
        }
        const total = Number(countLabel.dataset.total);
        countLabel.textContent = `Menampilkan ${visible ? 1 : 0} sampai ${visible} dari ${total} Data`;
    });
}

function changeTablePage(button, direction) {
    const pagerElement = button.closest('[data-table-pager]');
    const table = pagerElement?.previousElementSibling?.querySelector('table[data-page-size]');
    if (!table) return;
    table.dataset.currentPage = String((Number(table.dataset.currentPage) || 1) + direction);
    updateTableCounts();
}

function adminGlobalSearch(value) {
    adminSearchText = value;
    const page = location.hash.slice(2).split('/')[1];
    if (page === 'penjualan') return filterAdminOrders();
    if (page === 'bahan') return filterIngredients();
    const query = value.trim().toLowerCase();
    if (page === 'resep') {
        const options = $$('.recipe-option');
        options.forEach(option => {
            option.hidden = query && !option.dataset.recipeName.includes(query);
        });
        const selectedOption = options.find(
            option => !option.hidden && option.getAttribute('aria-pressed') === 'true',
        );
        if (selectedOption) return;
        const firstVisibleOption = options.find(option => !option.hidden);
        if (firstVisibleOption) {
            selectRecipe(firstVisibleOption.dataset.productId);
        } else {
            $$('.recipe-card').forEach(card => {
                card.hidden = true;
            });
        }
        return;
    }
    $$('.admin-card tbody tr').forEach(row => {
        row.hidden = query && !row.textContent.toLowerCase().includes(query);
    });
    updateTableCounts();
}

function ingredientStatus(ingredient) {
    return Number(ingredient.stockQuantity) > 0 ? 'tersedia' : 'habis';
}

function selectRecipe(productId) {
    const selectedProductId = Number(productId);
    $$('.recipe-card').forEach(card => {
        card.hidden = Number(card.dataset.productId) !== selectedProductId;
    });
    $$('.recipe-option').forEach(option => {
        const selected = Number(option.dataset.productId) === selectedProductId;
        option.classList.toggle('btn-maroon', selected);
        option.classList.toggle('btn-outline-maroon', !selected);
        option.setAttribute('aria-pressed', String(selected));
    });
}

function recipesPage() {
    const defaultProduct = products.find(product => product.kode === 'COO-ORI-001') || products[0];
    const recipeProducts = defaultProduct
        ? [defaultProduct, ...products.filter(product => product.id !== defaultProduct.id)]
        : products;
    const recipeOptions = recipeProducts.map(product => {
        const selected = product.id === defaultProduct?.id;
        const label = product.nama.replace(/^Cookies Varian\s*/i, '');
        return `<button type="button" class="btn btn-sm ${selected ? 'btn-maroon' : 'btn-outline-maroon'} recipe-option" data-product-id="${product.id}" data-recipe-name="${batchHtml(product.nama.toLowerCase())}" aria-pressed="${selected}" onclick="selectRecipe(${product.id})">${batchHtml(label)}</button>`;
    });
    const productSections = recipeProducts.map(
        product => {
            const recipe = recipes.find(item => item.productId === product.id);
            const table = (perCookie) => {
                const rows = recipe?.ingredients || [];
                const factor = perCookie && recipe ? recipe.yieldCount : 1;
                const contents = rows.length
                    ? rows.map(item => `<tr>
                        <td>${batchHtml(item.ingredientName)}</td>
                        <td>${(item.quantity / factor).toLocaleString('id-ID', { maximumFractionDigits: 2 })} ${batchHtml(item.unit)}</td>
                        <td>${rp(item.batchCost / factor)}</td>
                    </tr>`).join('')
                    : '<tr><td colspan="3" class="text-muted text-center">Belum ada komposisi resep.</td></tr>';
                return `<div class="col-md-6"><h6>${perCookie ? 'Komposisi per 1 cookie' : `Resep satu batch${recipe ? ` (hasil ${recipe.yieldCount} cookies)` : ''}`}</h6>
                    <div class="table-responsive"><table class="table table-bordered table-striped tbl align-middle recipe-table mb-0">
                        <thead><tr>${['Nama bahan baku', 'Jumlah', 'Harga'].map(title => `<th>${title}</th>`).join('')}</tr></thead>
                        <tbody>${contents}</tbody>
                    </table></div></div>`;
            };
            const badge = recipe?.isDummy ? '<span class="badge text-bg-warning ms-2">Data dummy</span>' : '';
            const actions = recipe
                ? adminEditButton(`recipeForm(${product.id})`, 'Edit resep')
                : adminAddButton(`recipeForm(${product.id})`, 'Tambah resep');
            return `<section class="recipe-card box3d p-3 mt-3" data-product-id="${product.id}" data-recipe-name="${batchHtml(product.nama.toLowerCase())}" ${product.id === defaultProduct?.id ? '' : 'hidden'}>
                <div class="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
                    <h5 class="mb-0">${batchHtml(product.nama)}${badge}</h5><div class="d-flex gap-2">${actions}</div>
                </div>
                ${recipe?.isDummy ? '<p class="small text-warning-emphasis mb-3">Data ini hanya contoh dan belum merupakan resep asli. Simpan resep asli untuk menggantinya.</p>' : ''}
                <div class="row g-3">${table(false)}${table(true)}</div>
            </section>`;
        },
    );
    return `<div><h4 class="mb-1">Resep Kue</h4><p class="text-muted mb-0">Kelola jumlah bahan dan harga untuk satu batch serta untuk satu cookie. Data contoh ditandai sebagai dummy.</p></div>
    ${
        productSections.length
            ? `<div class="d-flex flex-wrap align-items-center gap-2 mt-3" role="group" aria-label="Pilih jenis resep"><span class="small fw-semibold">Jenis resep:</span>${recipeOptions.join('')}</div>${productSections.join('')}`
            : '<div class="box3d p-4 mt-3 text-center text-muted">Belum ada produk kue untuk ditampilkan.</div>'
    }`;
}

function batchIngredientNeedSummary(batchId) {
    const ordersByProduct = batchProductRecap
        .filter(item => item.batchId === Number(batchId) && Number.isFinite(item.jumlah) && item.jumlah > 0)
        .map(item => {
            const recipe = recipes.find(value => value.productId === item.productId);
            const hasRecipe = Boolean(recipe?.yieldCount > 0 && recipe.ingredients.length);
            return {
                ...item,
                recipe,
                hasRecipe,
            };
        });
    const missingRecipes = ordersByProduct.filter(item => !item.hasRecipe);
    const ingredientTotals = new Map();
    let totalCookies = 0;
    let usesDummy = false;

    ordersByProduct.forEach(item => {
        totalCookies += item.jumlah;
        if (!item.hasRecipe) return;
        const recipe = item.recipe;
        usesDummy = usesDummy || recipe.isDummy;
        recipe.ingredients.forEach(ingredient => {
            const ingredientId = ingredient.ingredientId;
            const totalQuantity = (ingredient.quantity / recipe.yieldCount) * item.jumlah;
            const totalCost = (ingredient.batchCost / recipe.yieldCount) * item.jumlah;
            const total = ingredientTotals.get(ingredientId) || {
                ingredientId,
                name: ingredient.ingredientName,
                unit: ingredient.unit,
                quantity: 0,
                recipeCost: 0,
            };
            total.quantity += totalQuantity;
            total.recipeCost += totalCost;
            ingredientTotals.set(ingredientId, total);
        });
    });

    let materials = [...ingredientTotals.values()]
        .map(item => {
            const purchaseQuantity =
                item.unit === 'pcs'
                    ? Math.ceil(item.quantity - 0.00000001)
                    : Math.round((item.quantity + Number.EPSILON) * 10000) / 10000;
            const costPerUnit = item.quantity > 0 ? item.recipeCost / item.quantity : 0;
            const cost =
                item.recipeCost + Math.max(0, purchaseQuantity - item.quantity) * costPerUnit;
            return {
                ...item,
                purchaseQuantity,
                cost: Math.round((cost + Number.EPSILON) * 100) / 100,
            };
        })
        .sort((left, right) => left.name.localeCompare(right.name, 'id'));
    const inventoryRecap = batchMaterialRecap.filter(item => item.batchId === Number(batchId));
    const hasInventorySnapshot = inventoryRecap.length > 0;
    if (hasInventorySnapshot) {
        materials = inventoryRecap
            .map(item => {
                const ingredient = ingredients.find(value => value.id === item.ingredientId);
                return {
                    ingredientId: item.ingredientId,
                    name: ingredient?.name || 'Bahan baku tidak ditemukan',
                    unit: item.unit,
                    quantity: item.requiredQuantity,
                    usedQuantity: item.stockUsed,
                    purchaseQuantity: item.purchaseQuantity,
                    cost: item.purchaseCost,
                    unitCost: item.unitCost,
                };
            })
            .sort((left, right) => left.name.localeCompare(right.name, 'id'));
    }
    return {
        ordersByProduct,
        missingRecipes,
        materials,
        totalCookies,
        totalCost: Math.round((materials.reduce((sum, item) => sum + item.cost, 0) + Number.EPSILON) * 100) / 100,
        usesDummy,
        hasInventorySnapshot,
    };
}

const formatReportQuantity = value =>
    Number(value).toLocaleString('id-ID', { maximumFractionDigits: 4 });
const formatReportQuantityTwoDecimals = value =>
    Number(value).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatReportCurrency = value =>
    `Rp ${Number(value).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function ingredientsPage() {
    const rows = ingredients.map((ingredient, index) => {
        const status = ingredientStatus(ingredient);
        const badge = status === 'tersedia' ? 'text-bg-success' : 'text-bg-danger';
        return `<tr data-ingredient-name="${batchHtml(ingredient.name.toLowerCase())}" data-ingredient-status="${status}">
      <td>${index + 1}</td><td>${batchHtml(ingredient.name)}</td>
      <td>${Number(ingredient.stockQuantity).toLocaleString('id-ID')} ${batchHtml(ingredient.unit)}</td>
      <td><span class="badge ${badge}">${status === 'tersedia' ? 'Tersedia' : 'Habis'}</span></td>
      <td>${adminEditButton(`ingredientForm(${ingredient.id})`)}</td></tr>`;
    });
    return `<div class="d-flex justify-content-between align-items-start flex-wrap gap-2"><div><h4 class="mb-1">Bahan Baku</h4><p class="text-muted mb-0">Kelola bahan baku dan lihat rekap kebutuhan berdasarkan pesanan per batch PO.</p></div>${adminAddButton('ingredientForm()', 'Tambah bahan')}</div>
    <div class="d-flex flex-wrap gap-2 mt-3"><select id="ingredientStatusFilter" class="form-select form-select-sm admin-filter" onchange="filterIngredients()"><option value="">Semua ketersediaan</option><option value="tersedia">Tersedia</option><option value="habis">Habis</option></select></div>
    <div id="ingredientTable">${rows.length ? tbl(['No.', 'Nama bahan', 'Stok', 'Status', 'Aksi'], rows, '', true) : '<div class="box3d p-4 mt-3 text-center text-muted">Belum ada data bahan baku.</div>'}</div>`;
}

function batchIngredientReportDetail(
    batchId,
    backHref = '#/admin/bahan',
    backLabel = 'Kembali ke Bahan Baku',
) {
    const batch = batches.find(item => item.id === Number(batchId));
    const backLink = `<a href="${backHref}" class="btn btn-outline-secondary btn-sm mt-2"><i class="bi bi-arrow-left me-1"></i>${backLabel}</a>`;
    if (!batch) {
        return `<div class="box3d p-3 text-muted">Batch PO tidak ditemukan.</div>${backLink}`;
    }
    const report = batchIngredientNeedSummary(batch.id);
    const productRows = report.ordersByProduct.map(
        (item, index) => `<tr><td>${index + 1}</td><td>${batchHtml(item.nama)}</td><td>${formatReportQuantity(item.jumlah)} cookies</td></tr>`,
    );
    const purchaseMaterials = report.materials;
    const materialRows = purchaseMaterials.map((item, index) => {
        const stockUsed = report.hasInventorySnapshot
            ? `${formatReportQuantityTwoDecimals(item.usedQuantity)} ${batchHtml(item.unit)}`
            : '<span class="text-muted">Belum tercatat</span>';
        const purchaseQuantity = report.hasInventorySnapshot
            ? `${formatReportQuantityTwoDecimals(item.purchaseQuantity)} ${batchHtml(item.unit)}`
            : `${formatReportQuantityTwoDecimals(item.purchaseQuantity)} ${batchHtml(item.unit)} <span class="text-muted">(kebutuhan awal)</span>`;
        return `<tr><td>${index + 1}</td><td>${batchHtml(item.name)}</td><td>${stockUsed}</td><td>${purchaseQuantity}</td><td>${formatReportCurrency(item.cost)}</td></tr>`;
    });
    const alerts = [
        report.usesDummy
            ? '<div class="alert alert-warning">Sebagian resep masih berupa data dummy; kebutuhan dan biaya pada laporan ini hanya perkiraan.</div>'
            : '',
        report.missingRecipes.length
            ? `<div class="alert alert-danger">Laporan belum lengkap. Produk berikut belum memiliki resep: ${report.missingRecipes.map(item => `${batchHtml(item.nama)} (${formatReportQuantity(item.jumlah)} cookies)`).join(', ')}.</div>`
            : '',
        !report.hasInventorySnapshot && ['ditutup', 'diproduksi', 'selesai'].includes(batch.status)
            ? '<div class="alert alert-warning">Pemakaian stok batch ini belum tersimpan. Data historis stok tidak dapat dipastikan dari saldo saat ini; kebutuhan pembelian yang ditampilkan masih kebutuhan awal.</div>'
            : '',
        !report.ordersByProduct.length
            ? '<div class="alert alert-info">Belum ada pesanan lunas yang memenuhi perhitungan untuk batch ini.</div>'
            : '',
    ].join('');
    const costLabel = report.hasInventorySnapshot
        ? 'Total biaya sisa pembelian'
        : report.missingRecipes.length
          ? 'Subtotal biaya dari resep yang tersedia'
          : 'Perkiraan biaya bahan dari rekap kebutuhan';
    const purchaseDisabled =
        report.missingRecipes.length > 0 ||
        report.usesDummy ||
        !report.hasInventorySnapshot ||
        report.materials.length === 0 ||
        (report.hasInventorySnapshot && !report.materials.some(item => item.purchaseQuantity > 0)) ||
        !['dibuka', 'ditutup', 'diproduksi'].includes(batch.status);
    const purchaseAction = batch.materialsPurchasedAt
        ? `<span class="badge text-bg-success">Belanja dicatat ${batchHtml(formatDateTime(batch.materialsPurchasedAt))}</span>`
        : ['dibuka', 'ditutup', 'diproduksi'].includes(batch.status)
          ? `<button class="btn btn-success btn-sm" onclick="purchaseBatchIngredients(${batch.id})" ${purchaseDisabled ? `disabled title="${report.hasInventorySnapshot ? 'Lengkapi resep asli dan pastikan ada kebutuhan belanja.' : 'Rekap stok per bahan belum tersedia untuk batch ini.'}"` : ''}><i class="bi bi-cart-check me-1"></i>Belanja sekarang</button>`
          : `<span class="badge text-bg-secondary">Batch selesai</span>`;
    return `<div class="report-landscape"><div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
      <div><h4 class="mb-1">Rekap Kebutuhan Bahan Baku</h4><p class="text-muted mb-0">Batch PO: ${batchHtml(batch.nama)} · ${batchHtml(batch.mulai || '-')} – ${batchHtml(batch.selesai || '-')}</p></div>
      <div class="d-flex gap-2">${purchaseAction}<button class="btn btn-maroon btn-sm" onclick="window.print()"><i class="bi bi-download me-1"></i>Download / Cetak</button></div>
    </div>
    <p class="text-muted small">${report.hasInventorySnapshot ? 'Stok yang tersedia saat batch ditutup digunakan terlebih dahulu. Tabel menampilkan jumlah stok yang digunakan dan sisa bahan yang perlu dibeli.' : 'Rekap kebutuhan dihitung dari jumlah pesanan × (jumlah bahan per batch ÷ hasil cookies per batch). Biaya adalah perkiraan jika snapshot stok batch tidak tersedia.'}</p>
    ${alerts}
    <div class="row g-3 mb-3">
      <div class="col-md-6"><div class="box3d p-3 h-100"><div class="small text-muted">Jumlah cookies dipesan</div><strong>${formatReportQuantity(report.totalCookies)}</strong></div></div>
      <div class="col-md-6"><div class="box3d p-3 h-100"><div class="small text-muted">${costLabel}</div><strong>${formatReportCurrency(report.totalCost)}</strong></div></div>
    </div>
    <h5>Rekap pesanan per produk</h5>
    ${productRows.length ? tbl(['No.', 'Produk', 'Jumlah pesanan'], productRows, '', true) : '<div class="box3d p-3 text-muted">Belum ada pesanan untuk direkap.</div>'}
    <h5 class="mt-4">${report.hasInventorySnapshot ? 'Rekap pemakaian stok dan kebutuhan pembelian' : 'Akumulasi kebutuhan bahan'}</h5>
    ${materialRows.length ? tbl(['No.', 'Nama bahan baku', 'Stok digunakan', report.hasInventorySnapshot ? 'Sisa perlu dibeli' : 'Jumlah kebutuhan', 'Biaya pembelian'], materialRows, '', true) : `<div class="box3d p-3 text-muted">${report.hasInventorySnapshot ? report.ordersByProduct.length ? 'Stok mencukupi seluruh kebutuhan bahan.' : 'Tidak ada kebutuhan bahan untuk batch ini.' : 'Belum ada kebutuhan bahan yang dapat dihitung.'}</div>`}
    ${backLink}</div>`;
}

// ============================================================
