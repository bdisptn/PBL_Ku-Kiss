// 2. KOMPONEN TAMPILAN PELANGGAN (navbar, footer, pencarian)
// ============================================================
// Navigasi menyesuaikan sesi pelanggan, termasuk tautan riwayat dan notifikasi.
const unreadCustomerNotificationCount = () => customerNotificationItems.filter(item => !item.read_at).length;
const customerCartItemCount = () => cart.reduce((total, item) => total + Math.max(0, Number(item.qty) || 0), 0);
function updateCustomerCartBadge() {
    const badge = $('#customerCartCount');
    if (!badge) return;
    const count = customerCartItemCount();
    badge.textContent = String(count);
    badge.classList.toggle('d-none', count === 0);
    badge.closest('a')?.setAttribute('aria-label', `Keranjang, ${count} pcs`);
}
const customerNavRoute = () => {
    const route = location.hash.slice(2).split('/')[0] || '';
    if (route === 'produk') return 'menu';
    if (['pesanan', 'riwayat', 'feedback'].includes(route)) return 'riwayat';
    return route;
};
const nav = () => {
    const activeRoute = customerNavRoute();
    return `<nav class="navbar navbar-expand-lg bg-white nav-3d sticky-top"><div class="container">
<a class="navbar-brand brand" href="#/"><img src="img/logo.png" class="logo">KU-KISS</a>
<div class="d-flex align-items-center gap-2 ms-auto d-lg-none">
${user?.role === 'customer' ? `<a class="mobile-notification-link${activeRoute === 'notifikasi' ? ' is-active' : ''}" href="#/notifikasi" title="Notifikasi" aria-label="Notifikasi, ${unreadCustomerNotificationCount()} belum dibaca"${activeRoute === 'notifikasi' ? ' aria-current="page"' : ''}><span class="notification-bell"><i class="bi bi-bell"></i>${unreadCustomerNotificationCount() ? `<span class="notification-count">${unreadCustomerNotificationCount() > 99 ? '99+' : unreadCustomerNotificationCount()}</span>` : ''}</span></a>` : ''}
<a href="${user ? '#/profil' : '#/login'}" class="nav-profile-link${activeRoute === 'profil' ? ' is-active' : ''}" title="Profil" aria-label="Profil"${activeRoute === 'profil' ? ' aria-current="page"' : ''}><img src="${user?.foto ? productImage(user.foto) : EMPTY_PROFILE_IMAGE}" alt="Foto profil" class="nav-profile-avatar"></a>
<button class="navbar-toggler" data-bs-toggle="collapse" data-bs-target="#nv"><span class="navbar-toggler-icon"></span></button>
</div>
<div id="nv" class="collapse navbar-collapse"><ul class="navbar-nav ms-auto align-items-lg-center gap-lg-4">
${[
    ['', 'house', 'Home'],
    ['menu', 'journal-text', 'Menu'],
    ['keranjang', 'cart-fill', 'Keranjang'],
]
    .map(([h, i, t]) => {
        const active = activeRoute === h;
        const cartBadge =
            h === 'keranjang'
                ? `<span id="customerCartCount" class="notification-count${customerCartItemCount() ? '' : ' d-none'}" aria-live="polite">${customerCartItemCount()}</span>`
                : '';
        const icon =
            h === 'keranjang'
                ? `<span class="cart-icon-badge-anchor"><i class="bi bi-${i}"></i>${cartBadge}</span>`
                : `<i class="bi bi-${i}"></i>`;
        return `<li><a class="nav-link${active ? ' active' : ''}" href="#/${h}"${active ? ' aria-current="page"' : ''}${h === 'keranjang' ? ` aria-label="Keranjang, ${customerCartItemCount()} pcs"` : ''}>${icon} ${t}</a></li>`;
    })
    .join('')}
${user?.role === 'customer' ? `<li><a class="nav-link${activeRoute === 'riwayat' ? ' active' : ''}" href="#/riwayat"${activeRoute === 'riwayat' ? ' aria-current="page"' : ''}><i class="bi bi-receipt"></i> Pesanan Saya</a></li>` : ''}
${
    user?.role === 'customer'
        ? `<li class="d-none d-lg-block"><a class="nav-link notification-link${activeRoute === 'notifikasi' ? ' active' : ''}" href="#/notifikasi" title="Notifikasi" aria-label="Notifikasi, ${unreadCustomerNotificationCount()} belum dibaca"${activeRoute === 'notifikasi' ? ' aria-current="page"' : ''}>
  <span class="notification-bell"><i class="bi bi-bell"></i>${unreadCustomerNotificationCount() ? `<span class="notification-count">${unreadCustomerNotificationCount() > 99 ? '99+' : unreadCustomerNotificationCount()}</span>` : ''}</span>
</a></li>`
        : ''
}
${user?.role !== 'admin' ? `<li class="d-none d-lg-block"><a href="${user ? '#/profil' : '#/login'}" class="nav-profile-link${activeRoute === 'profil' ? ' is-active' : ''}" title="Profil"${activeRoute === 'profil' ? ' aria-current="page"' : ''}><img src="${user?.foto ? productImage(user.foto) : EMPTY_PROFILE_IMAGE}" alt="Foto profil" class="nav-profile-avatar"></a></li>` : ''}
<li class="mt-2 mt-lg-0">${user ? `<button class="btn btn-sm btn-keluar" onclick="logout()"><i class="bi bi-box-arrow-left"></i> Keluar</button>` : `<a class="btn btn-sm btn-masuk" href="#/login" onclick="savePostLoginDestination(location.hash)"><i class="bi bi-box-arrow-in-right"></i> Masuk</a>`}</li>
</ul></div></div></nav>`;
};
const foot =
    () => `<footer class="py-4"><div class="container row mx-auto g-3"><div class="col-md-8"><div class="brand fs-5"><img src="img/logo.png" class="logo">KU- KISS</div>
<small class="text-muted d-block mt-2">${PICKUP_ADDRESS}</small></div>
<div class="col-md-4"><h6 class="text-maroon">Informasi</h6><div class="text-muted small lh-lg"><i class="bi bi-telephone"></i> 0816 5442 005<br><i class="bi bi-envelope"></i> kukiss@gmail.com<br><i class="bi bi-instagram"></i> houseof.kukiss<br><i class="bi bi-facebook"></i> kukiss.official</div></div></div></footer>`;
const PICKUP_ADDRESS = 'Jl. Arumba No.13, Tunggulwulung, Kec. Lowokwaru, Kota Malang, Jawa Timur 65143';
const formatBatchDate = value => {
    const [year, month, day] = String(value || '').split('-').map(Number);
    if (!year || !month || !day) return '';
    return new Date(year, month - 1, day).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });
};
const batchStatusCard = () => {
    if (!activeBatch) {
        return `<section class="batch-status-card is-closed" aria-live="polite"><span class="batch-status-icon"><i class="bi bi-calendar-x"></i></span><span><strong>Open PO sedang ditutup</strong><small>Belum ada batch pemesanan yang dibuka saat ini.</small></span></section>`;
    }
    return `<section class="batch-status-card is-open" aria-live="polite"><span class="batch-status-icon"><i class="bi bi-calendar-check"></i></span><span><strong>Open PO sedang dibuka</strong><small>${escapeHTML(activeBatch.name)} · ${formatBatchDate(activeBatch.startDate)}–${formatBatchDate(activeBatch.endDate)}</small></span></section>`;
};
const PICKUP_MAP_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(PICKUP_ADDRESS)}`;
function orderCancellationEligibility(order) {
    const scheduledValue = order.cancellation_deadline || order.scheduled_date;
    if (!scheduledValue) return { available: false, allowed: false, deadline: null };
    const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(scheduledValue);
    const normalized = /^\d{4}-\d{2}-\d{2} \d/.test(scheduledValue) ? scheduledValue.replace(' ', 'T') : scheduledValue;
    const scheduledDate = new Date(normalized);
    if (!Number.isFinite(scheduledDate.getTime())) return { available: false, allowed: false, deadline: null };
    const deadline = order.cancellation_deadline
        ? scheduledDate
        : new Date(scheduledDate.getTime() - 3 * 24 * 60 * 60 * 1000);
    if (!order.cancellation_deadline && isDateOnly) deadline.setHours(23, 59, 59, 999);
    const active = !['Pesanan telah diambil', 'Selesai', 'Dibatalkan'].includes(order.status);
    return { available: true, allowed: active && Date.now() <= deadline.getTime(), deadline };
}

// Notifikasi dimuat berkala; helper ini juga menentukan izin memberi feedback
// dan URL aman untuk bukti pengantaran yang dilayani oleh endpoint privat.
const customerOrderEvidenceUrl = (id, stage) =>
    `${API_URL}?action=order-evidence&id=${encodeURIComponent(id)}&stage=${encodeURIComponent(stage)}`;
const isEligibleForOrderFeedback = order =>
    Boolean(order.fulfillment === 'pickup' ? order.evidence_before_path : order.evidence_after_path);
const canLeaveOrderFeedback = order => isEligibleForOrderFeedback(order) && !order.has_feedback;

function loadCustomerNotifications() {
    if (customerNotificationsLoaded) return Promise.resolve();
    if (customerNotificationsRequest) return customerNotificationsRequest;
    customerNotificationsRequest = api('notifications')
        .then(data => {
            customerNotificationItems = (data.notifications || []).map(item => ({
                ...item,
                id: Number(item.order_id || 0),
                notificationId: Number(item.id),
                createdAt: item.created_at,
                icon:
                    item.type === 'payment_rejected'
                        ? 'bi-exclamation-circle'
                        : item.type === 'order_cancelled'
                          ? 'bi-x-circle'
                          : item.type === 'order_evidence_uploaded'
                            ? 'bi-camera'
                            : item.type.startsWith('batch_')
                              ? 'bi-calendar-check'
                              : 'bi-receipt',
            }));
            customerNotificationsLoaded = true;
        })
        .finally(() => {
            customerNotificationsRequest = null;
        });
    return customerNotificationsRequest;
}
let customerNotificationTimer = null;
let customerNotificationRefreshInFlight = false;
function startCustomerNotificationPolling() {
    if (customerNotificationTimer) return;
    customerNotificationTimer = setInterval(async () => {
        if (user?.role !== 'customer' || customerNotificationRefreshInFlight) return;
        customerNotificationRefreshInFlight = true;
        customerNotificationsLoaded = false;
        try {
            await loadCustomerNotifications();
            if (user?.role === 'customer') await render();
        } catch (error) {
            flash(`Notifikasi gagal diperbarui: ${error.message}`);
        } finally {
            customerNotificationRefreshInFlight = false;
        }
    }, 30000);
}
async function openCustomerNotification(notificationId, orderId) {
    try {
        await api('notification-read', { method: 'POST', body: { id: notificationId } });
        customerNotificationsLoaded = false;
        await loadCustomerNotifications();
        if (orderId && user?.role === 'customer') {
            ordersLoaded = false;
            await loadOrders();
        }
        const destination = orderId ? `#/pesanan/${encodeURIComponent(orderId)}` : '#/menu';
        if (location.hash === destination) await render();
        else location.hash = destination;
    } catch (error) {
        flash(`Notifikasi atau detail pesanan gagal diperbarui: ${error.message}`);
    }
}
async function markNotificationsRead() {
    try {
        await api('notification-read-all', { method: 'POST', body: {} });
        customerNotificationsLoaded = false;
        await loadCustomerNotifications();
        await render();
    } catch (error) {
        flash(`Notifikasi gagal diperbarui: ${error.message}`);
    }
}
async function refreshCustomerNotifications() {
    customerNotificationsLoaded = false;
    try {
        await loadCustomerNotifications();
        await render();
    } catch (error) {
        flash(`Notifikasi gagal dimuat: ${error.message}`);
    }
}
const pickupLocation = () => `<section class="pickup-location mt-3" aria-labelledby="pickupLocationTitle">
  <h6 id="pickupLocationTitle" class="text-maroon"><i class="bi bi-geo-alt-fill me-1"></i>Lokasi Pengambilan KU-KISS</h6>
  <p class="small mb-2">${PICKUP_ADDRESS}</p>
  <div class="pickup-map mb-2"><iframe src="https://maps.google.com/maps?q=${encodeURIComponent(PICKUP_ADDRESS)}&amp;output=embed" title="Peta lokasi pengambilan KU-KISS" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe></div>
  <a class="btn btn-outline-maroon btn-sm" href="${PICKUP_MAP_URL}" target="_blank" rel="noopener noreferrer"><i class="bi bi-map me-1"></i>Buka petunjuk arah di Google Maps</a>
</section>`;
const fulfillmentOptions = () => `<div class="fulfillment-options" role="group" aria-label="Pilih metode pengambilan">
  <button type="button" class="fulfillment-option ${mode === 'Pengantaran' ? 'is-selected' : ''}" aria-pressed="${mode === 'Pengantaran'}" onclick="mode='Pengantaran';render()">
    <i class="bi bi-truck"></i><span>Pengantaran</span>
  </button>
  <button type="button" class="fulfillment-option ${mode === 'Pick Up' ? 'is-selected' : ''}" aria-pressed="${mode === 'Pick Up'}" onclick="mode='Pick Up';render()">
    <i class="bi bi-shop"></i><span>Pick Up</span>
  </button>
</div>`;
const site = c =>
    `<div class="d-flex flex-column min-vh-100">${nav()}<main class="container py-4 flex-grow-1">${c}</main>${foot()}</div>`;
const searchBox = (ph, cls = 'mx-auto') =>
    `<div class="search ${cls} mb-4"><i class="bi bi-search"></i><input placeholder="${ph}" value="${q}" onkeydown="if(event.key=='Enter'){q=this.value;location.hash='#/menu';render()}"></div>`;
let expandedMenuProductId = null;
const menuProductQuantities = {};
localStorage.removeItem('menuProductQuantities');
const menuProductQuantity = id => {
    const cartItem = cart.find(item => Number(item.id) === Number(id));
    if (cartItem) return Math.max(0, Math.floor(Number(cartItem.qty) || 0));
    const quantity = Number(menuProductQuantities[id]);
    return Number.isInteger(quantity) ? Math.max(0, Math.min(100, quantity)) : 0;
};
function clearMenuProductDraft(id) {
    delete menuProductQuantities[Number(id)];
    updateMenuProductQuantity(id);
}
const menuProductCard = product => {
    const id = Number(product.id);
    const expanded = expandedMenuProductId === id;
    const alreadyInCart = cart.some(item => Number(item.id) === id);
    const quantity = menuProductQuantity(id);
    const description = String(product.desc || '');
    const shortDescription =
        description.length > 120 ? `${description.slice(0, 117).trimEnd()}...` : description;
    return `<article id="menu-product-${id}" class="box3d menu-product-card${expanded ? ' is-expanded' : ''}">
      <button type="button" class="menu-product-summary" onclick="toggleMenuProduct(${id})" aria-expanded="${expanded}">
        <img class="ri-img${/double\s*choco/i.test(product.nama) ? ' double-choco-image' : ''}" src="${productImage(product.img)}" alt="${escapeHTML(product.nama)}">
        <span class="menu-product-copy">
          <strong>${escapeHTML(product.nama)}</strong>
          <span class="menu-product-description">${escapeHTML(expanded ? description : shortDescription)}</span>
          <span class="menu-product-price">${rp(product.harga)}</span>
        </span>
      </button>
      <div class="menu-product-cart-control">
        <button type="button" class="round-btn" onclick="toggleMenuProduct(${id})" aria-label="${expanded ? 'Tutup detail' : 'Atur jumlah ' + escapeHTML(product.nama)}" aria-expanded="${expanded}"><i class="bi ${expanded ? 'bi-x-lg' : 'bi-cart-fill'}"></i></button>
      </div>
      ${
          expanded
              ? `<div class="menu-product-expanded">
          <div class="menu-product-quantity">
            <span class="menu-product-quantity-label">Jumlah</span>
            <div class="menu-quantity-stepper" aria-label="Jumlah ${escapeHTML(product.nama)}">
              <button type="button" aria-label="Kurangi jumlah" onclick="adjustMenuProductQuantity(${id},-1)" ${quantity <= 0 ? 'disabled' : ''}>−</button>
              <span aria-live="polite">${quantity}</span>
              <button type="button" aria-label="Tambah jumlah" onclick="adjustMenuProductQuantity(${id},1)" ${!alreadyInCart && quantity >= 100 ? 'disabled' : ''}>+</button>
            </div>
          </div>
          <button type="button" class="btn btn-maroon menu-product-add" onclick="addMenuProductToCart(${id})" ${quantity === 0 ? 'disabled' : ''}><i class="bi bi-cart-plus me-1"></i>${alreadyInCart ? 'Lihat Keranjang' : 'Tambah ke Keranjang'}</button>
        </div>`
              : ''
      }
    </article>`;
};
function menuProductCardBounds() {
    return new Map(
        [...document.querySelectorAll('.menu-product-card')].map(card => [
            card.id,
            {
                card: card.getBoundingClientRect(),
                boxShadow: getComputedStyle(card).boxShadow,
                image: card.querySelector('.ri-img')?.getBoundingClientRect(),
                copy: card.querySelector('.menu-product-copy')?.getBoundingClientRect(),
                cartButton: card.querySelector('.menu-product-cart-control button')?.getBoundingClientRect(),
                expandedPanel: card.querySelector('.menu-product-expanded'),
                expandedPanelBounds: card.querySelector('.menu-product-expanded')?.getBoundingClientRect(),
            },
        ]),
    );
}
function refreshMenuProductCard(id, previousBounds = null) {
    const product = prod(id);
    const card = document.getElementById(`menu-product-${id}`);
    if (!product || !card) return;
    const cardId = card.id;
    card.outerHTML = menuProductCard(product);
    if (!previousBounds) return;
    const updatedCard = document.getElementById(cardId);
    if (!updatedCard) return;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const duration = reducedMotion ? 0 : 520;
    const easing = 'cubic-bezier(0.22, 1, 0.36, 1)';
    const updatedCardBounds = updatedCard.getBoundingClientRect();
    if (!duration) return;
    if (Math.abs(previousBounds.card.height - updatedCardBounds.height) > 1 && updatedCard.animate) {
        updatedCard.animate(
            [
                {
                    height: `${previousBounds.card.height}px`,
                    boxShadow: previousBounds.boxShadow,
                    opacity: 0.94,
                },
                {
                    height: `${updatedCardBounds.height}px`,
                    boxShadow: getComputedStyle(updatedCard).boxShadow,
                    opacity: 1,
                },
            ],
            { duration, easing, fill: 'both' },
        );
    }

    const nextExpandedPanel = updatedCard.querySelector('.menu-product-expanded');
    if (previousBounds.expandedPanel && !nextExpandedPanel && previousBounds.expandedPanelBounds) {
        const panel = previousBounds.expandedPanel;
        panel.setAttribute('aria-hidden', 'true');
        panel.inert = true;
        panel.querySelectorAll('button').forEach(button => {
            button.tabIndex = -1;
        });
        panel.style.position = 'absolute';
        panel.style.left = `${previousBounds.expandedPanelBounds.left - previousBounds.card.left}px`;
        panel.style.top = `${previousBounds.expandedPanelBounds.top - previousBounds.card.top}px`;
        panel.style.width = `${previousBounds.expandedPanelBounds.width}px`;
        panel.style.height = `${previousBounds.expandedPanelBounds.height}px`;
        panel.style.margin = '0';
        panel.style.pointerEvents = 'none';
        panel.style.zIndex = '2';
        updatedCard.append(panel);
        if (panel.animate) {
            const exitAnimation = panel.animate(
                [
                    { opacity: 1, transform: 'translateY(0)' },
                    { opacity: 0, transform: 'translateY(-8px)' },
                ],
                { duration: 220, easing, fill: 'forwards' },
            );
            exitAnimation.onfinish = () => panel.remove();
        } else {
            panel.remove();
        }
    } else if (nextExpandedPanel && !previousBounds.expandedPanel && nextExpandedPanel.animate) {
        nextExpandedPanel.animate(
            [
                { opacity: 0, transform: 'translateY(10px)' },
                { opacity: 1, transform: 'translateY(0)' },
            ],
            { duration: 320, delay: 80, easing, fill: 'both' },
        );
    }

    const animateMenuProductElement = (previousElementBounds, selector) => {
        const element = updatedCard.querySelector(selector);
        if (!previousElementBounds || !element || !element.animate) return;
        const nextBounds = element.getBoundingClientRect();
        if (!nextBounds.width || !nextBounds.height) return;
        const translateX =
            previousElementBounds.left -
            previousBounds.card.left -
            (nextBounds.left - updatedCardBounds.left);
        const translateY =
            previousElementBounds.top -
            previousBounds.card.top -
            (nextBounds.top - updatedCardBounds.top);
        const scaleX = previousElementBounds.width / nextBounds.width;
        const scaleY = previousElementBounds.height / nextBounds.height;
        if (
            Math.abs(translateX) > 1 ||
            Math.abs(translateY) > 1 ||
            Math.abs(scaleX - 1) > 0.01 ||
            Math.abs(scaleY - 1) > 0.01
        ) {
            element.style.transformOrigin = 'top left';
            element.animate(
                [
                    {
                        transform: `translate(${translateX}px, ${translateY}px) scale(${scaleX}, ${scaleY})`,
                        opacity: 0.72,
                    },
                    { transform: 'none', opacity: 1 },
                ],
                { duration, easing, fill: 'both' },
            );
        }
    };
    animateMenuProductElement(previousBounds.image, '.ri-img');
    animateMenuProductElement(previousBounds.copy, '.menu-product-copy');
    animateMenuProductElement(previousBounds.cartButton, '.menu-product-cart-control button');
}
function toggleMenuProduct(id) {
    const productId = Number(id);
    const previousProductId = expandedMenuProductId;
    const scrollPosition = window.scrollY;
    const previousBounds = menuProductCardBounds();
    const switchingProducts = previousProductId !== null && previousProductId !== productId;
    expandedMenuProductId = expandedMenuProductId === productId ? null : productId;
    if (switchingProducts) {
        refreshMenuProductCard(previousProductId, previousBounds.get(`menu-product-${previousProductId}`));
    }
    refreshMenuProductCard(productId, previousBounds.get(`menu-product-${productId}`));
    window.scrollTo(0, scrollPosition);
}
function updateMenuProductQuantity(id) {
    const quantity = menuProductQuantity(id);
    const card = document.getElementById(`menu-product-${id}`);
    const value = card?.querySelector('.menu-quantity-stepper span');
    const decrement = card?.querySelector('.menu-quantity-stepper button:first-child');
    const increment = card?.querySelector('.menu-quantity-stepper button:last-child');
    const addButton = card?.querySelector('.menu-product-add');
    if (value) value.textContent = String(quantity);
    if (decrement) decrement.disabled = quantity <= 0;
    if (increment) increment.disabled = quantity >= 100;
    if (addButton) addButton.disabled = quantity === 0;
}
function adjustMenuProductQuantity(id, amount) {
    const productId = Number(id);
    const cartItem = cart.find(item => Number(item.id) === productId);
    if (cartItem) {
        qty(productId, amount);
        return;
    }
    menuProductQuantities[productId] = Math.max(
        0,
        Math.min(100, menuProductQuantity(productId) + Math.trunc(Number(amount) || 0)),
    );
    updateMenuProductQuantity(productId);
}
function addMenuProductToCart(id) {
    const productId = Number(id);
    if (cart.some(item => Number(item.id) === productId)) {
        location.hash = '#/keranjang';
        return;
    }
    const quantity = menuProductQuantity(productId);
    if (quantity === 0) return flash('Pilih jumlah produk terlebih dahulu.');
    add(productId, false, quantity);
    updateMenuProductQuantity(productId);
}
const list = (ps, btn) =>
    ps
        .map(
            p =>
                `<div class="box3d ri hov d-flex align-items-center mb-4" onclick="go(${p.id})"><img class="ri-img${/double\s*choco/i.test(p.nama) ? ' double-choco-image' : ''}" src="${productImage(p.img)}" alt="${p.nama}"><div class="p-3 flex-grow-1 align-self-start"><h6>${p.nama}</h6><p class="text-muted small mb-2">${p.desc}</p><div class="fw-medium">${rp(p.harga)}</div></div>${btn ? `<button class="round-btn me-4" onclick="event.stopPropagation();add(${p.id})"><i class="bi bi-cart-fill"></i></button>` : ''}</div>`,
        )
        .join('');

// ============================================================
// 3. HALAMAN PELANGGAN (home, menu, produk, keranjang, checkout)
// ============================================================
// Komponen di bawah merender katalog, keranjang, checkout, pesanan, dan halaman akun.
const P = {
    home: () => {
        const latestProduct = products.reduce(
            (latest, product) => (!latest || product.id > latest.id ? product : latest),
            null,
        );
        const homePopularProducts = popularProducts.length
            ? popularProducts.slice(0, 3)
            : !hasStartedBatch
              ? ['COO-MAT-001', 'COO-RED-001', 'COO-MON-001']
                    .map(code => products.find(product => product.kode === code))
                    .filter(Boolean)
              : [];
        return `<div class="customer-home">${searchBox('Cari Disini', 'home-search')}${batchStatusCard()}
        <div class="home-feature-grid">
            <section class="box3d home-hero-card" aria-labelledby="homeHeroTitle">
                <div class="home-hero-visual">
                    ${latestProduct ? `<img src="${productImage(latestProduct.img)}" class="hero-img home-hero-image" alt="${escapeHTML(latestProduct.nama)}">` : ''}
                </div>
                <div class="home-hero-copy">
                    <h1 id="homeHeroTitle">Produk Terbaru</h1>
                    <p>${latestProduct ? `<strong>${escapeHTML(latestProduct.nama)}</strong>${latestProduct.desc ? `<span class="home-product-description">${escapeHTML(latestProduct.desc)}</span>` : ''}` : '<span class="home-product-description">Belum ada produk terbaru.</span>'}</p>
                    ${latestProduct ? `<button class="btn btn-maroon" onclick="go(${latestProduct.id})">Beli Sekarang</button>` : ''}
                </div>
            </section>
            <section class="box3d home-popular-panel" aria-labelledby="bestSellerTitle">
                <div class="home-popular-heading">
                    <h2 id="bestSellerTitle">Best Seller</h2>
                </div>
                ${homePopularProducts.length
                    ? `<div class="popular-list">${homePopularProducts.map(product => `<button type="button" class="popular-card hov" onclick="go(${product.id})" aria-label="Lihat ${escapeHTML(product.nama)}"><img class="pop mb-2" src="${productImage(product.img)}" alt="${escapeHTML(product.nama)}"><span class="popular-name">${escapeHTML(product.nama)}</span></button>`).join('')}</div>`
                    : '<p class="text-muted small mb-0">Belum ada penjualan produk pada batch PO yang sudah ditutup.</p>'}
            </section>
        </div>
    <div class="pill mx-auto my-4 catalog-heading">Catalog Menu</div><div class="d-flex gap-4 overflow-auto p-3 catalog-row">${products.map(p => `<div class="box3d cat hov"><img class="${/double\s*choco/i.test(p.nama) ? 'double-choco-image' : ''}" src="${productImage(p.img)}" alt="${p.nama}"><h6 class="my-3 cat-name">${p.nama}</h6><button class="btn btn-maroon btn-sm w-100" onclick="go(${p.id})">Beli Sekarang</button></div>`).join('')}</div>
    <div id="about" class="row g-3 mt-3"><div class="col-12"><section class="box3d p-3 p-md-4 text-center"><h6>ABOUT US</h6><p class="text-muted small about-description">KU-KISS menghadirkan soft-baked cookies rumahan dengan tekstur renyah di luar dan lembut di dalam. Dibuat dari bahan pilihan dan dipanggang fresh untuk menghadirkan rasa lezat di setiap gigitan. Tersedia dalam berbagai varian rasa yang cocok untuk menemani waktu santai, berkumpul bersama teman, maupun berbagi momen spesial dengan orang terdekat.</p></section></div><div class="col-12"><div class="about-highlights" aria-label="Informasi KU-KISS"><div class="about-highlight"><i class="bi bi-house-heart" aria-hidden="true"></i><span>Homemade</span></div><div class="about-highlight"><i class="bi bi-heart-fill" aria-hidden="true"></i><span>Made with Love</span></div><div class="about-highlight"><i class="bi bi-calendar-heart" aria-hidden="true"></i><span>Since 2024</span></div></div></div></div></div>`;
    },
    // Penjelasan about us

    menu: () =>
        searchBox('Cari Menu', 'ms-auto') +
        (products.filter(p => p.nama.toLowerCase().includes(q.toLowerCase())).map(menuProductCard).join('') ||
            '<div class="box3d p-4 text-center text-muted">Menu tidak ditemukan.</div>'),

    produk: id => {
        const product = prod(id);
        if (!product) return P.menu();
        expandedMenuProductId = Number(product.id);
        return P.menu();
    },

    keranjang: () =>
        !cart.length
            ? `<div class="box3d p-5 text-center"><h5 class="text-maroon">Keranjang masih kosong</h5><p class="text-muted mb-0">Total Item: ${customerCartItemCount()} pcs</p><a href="#/menu" class="btn btn-maroon mt-2">Lihat Menu</a></div>`
            : `<div class="bg-white p-3 mb-3 rounded-3 box3d"><strong>Total Item: ${customerCartItemCount()} pcs</strong></div>` +
              cart
                  .map(c => {
                      const p = prod(c.id);
                      return `<div class="box3d p-4 mb-4 d-flex gap-3 align-items-center"><input type="checkbox" class="form-check-input mt-0" style="width:20px;height:20px" ${c.pick ? 'checked' : ''} onchange="pick(${c.id},this.checked)">
      <div class="flex-grow-1"><h6>${escapeHTML(p.nama)}</h6><p class="text-muted small mb-2">${escapeHTML(p.desc)}</p><div>${rp(p.harga)}</div></div><div class="text-center"><img src="${productImage(p.img)}" alt="${escapeHTML(p.nama)}" style="width:110px;height:100px;object-fit:cover"><div class="stepper"><i class="bi bi-dash-circle" role="button" tabindex="0" aria-label="Kurangi jumlah ${escapeHTML(p.nama)}" onclick="qty(${c.id},-1)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();qty(${c.id},-1)}"></i><input class="cart-quantity-input" type="number" min="0" step="1" inputmode="numeric" value="${c.qty}" aria-label="Jumlah ${escapeHTML(p.nama)}" onchange="setCartQuantity(${c.id},this.value)" onkeydown="if(event.key==='Enter'){this.blur()}"><i class="bi bi-plus-circle" role="button" tabindex="0" aria-label="Tambah jumlah ${escapeHTML(p.nama)}" onclick="qty(${c.id},1)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();qty(${c.id},1)}"></i></div><button type="button" class="btn btn-sm btn-outline-maroon mt-2" onclick="removeCartItem(${c.id})"><i class="bi bi-trash3 me-1"></i>Hapus</button></div></div>`;
                  })
                  .join('') +
              `<div class="bg-white p-4 rounded-3 box3d"><div class="d-flex justify-content-between mb-3"><span>Total Harga</span><span>${rp(sub())}</span></div><button class="btn btn-maroon w-100 py-2" onclick="toCheckout()">Pesan</button></div>`,

    checkout: () => {
        const items = cart.filter(c => c.pick);
        if (!items.length) return P.keranjang();
        const selectedArea = deliveryAreas.find(area => String(area.id) === String(deliveryArea));
        const ongkir = mode === 'Pengantaran' ? selectedArea?.shipping_fee || 0 : 0;
        const areaOptions = deliveryAreas
            .map(
                area =>
                    `<option value="${area.id}" ${String(deliveryArea) === String(area.id) ? 'selected' : ''}>${escapeHTML(area.name)}</option>`,
            )
            .join('');
        return `<div class="box3d p-4 mx-auto checkout-card">
      <h5 class="text-maroon">Checkout</h5><h6>Ringkasan Pemesanan</h6>
      ${items
          .map(c => {
              const p = prod(c.id);
              return `<div class="d-flex gap-3 align-items-center my-3">
          <img src="${productImage(p.img)}" alt="${escapeHTML(p.nama)}" class="checkout-product-image">
          <div class="flex-grow-1"><h6>${escapeHTML(p.nama)}</h6><p class="text-muted small mb-0">${escapeHTML(p.desc.slice(0, 90))}${p.desc.length > 90 ? '...' : ''}</p></div>
          <div class="text-end"><div class="fw-medium">${rp(p.harga)}</div><div class="stepper"><i class="bi bi-dash-circle" onclick="qty(${c.id},-1)"></i>${c.qty}<i class="bi bi-plus-circle" onclick="qty(${c.id},1)"></i></div></div>
        </div>`;
          })
          .join('')}
      <div class="sec">
        <div class="d-flex justify-content-between mb-2"><span class="chip">Subtotal</span><span class="chip-m">${rp(sub())}</span></div>
        <div class="d-flex justify-content-between"><span class="chip">Ongkos Kirim</span><span class="chip-m">${rp(ongkir)}</span></div>
      </div>
      <div class="sec">
        <h6 class="text-maroon">Metode pengambilan</h6>${fulfillmentOptions()}
        ${
            mode === 'Pengantaran'
                ? `
          <label for="deliveryArea" class="form-label fw-medium delivery-area-label">Wilayah pengantaran</label>
          <select id="deliveryArea" class="form-select mb-2" onchange="deliveryArea=this.value;render()" required>
            <option value="">Pilih wilayah</option>${areaOptions}
            <option value="__outside__" ${deliveryArea === '__outside__' ? 'selected' : ''}>Di luar wilayah layanan</option>
          </select>
          ${deliveryAreas.length ? '' : '<div class="alert alert-warning py-2">Tarif wilayah belum tersedia. Silakan hubungi admin.</div>'}
          ${deliveryArea === '__outside__' ? '<div class="alert alert-warning py-2">Layanan pengantaran belum tersedia untuk wilayah tersebut. Pilih Pick Up atau wilayah layanan.</div>' : ''}
          <label for="alamat" class="form-label fw-medium mt-2">Alamat lengkap</label>
          <textarea id="alamat" class="form-control" rows="3" maxlength="900" placeholder="Nama jalan, nomor rumah, RT/RW, dan patokan" oninput="deliveryAddress=this.value">${escapeHTML(deliveryAddress)}</textarea>
          <div class="alert alert-info py-2 mt-3 mb-0"><strong class="checkout-shipping-fee">Ongkir: ${selectedArea ? rp(ongkir) : 'Pilih wilayah untuk melihat tarif'}</strong>${selectedArea ? `<br><small>Tarif wilayah ${escapeHTML(selectedArea.name)}.</small>` : ''}</div>`
                : `<small class="text-muted">Ambil sendiri di lokasi KU-KISS sesuai jadwal PO.</small>${pickupLocation()}`
        }
      </div>
      <div class="sec">
        <section class="payment-method-section" aria-labelledby="paymentMethodTitle">
          <h6 id="paymentMethodTitle" class="text-maroon payment-method-title">Metode Pembayaran</h6>
          <div class="payment-method-content">
            <div class="payment-qris-row">
              <label class="form-label fw-medium payment-qris-label">QRIS</label>
              <button type="button" class="btn btn-maroon btn-sm" onclick="showQris()"><i class="bi bi-eye"></i> Lihat Kode QRIS</button>
            </div>
            <div class="payment-proof-upload">
              <label for="bk" class="form-label fw-medium payment-proof-label">Upload Bukti Pembayaran</label>
              <input type="file" id="bk" class="form-control" accept="image/jpeg,image/png,image/webp" aria-describedby="paymentProofHelp bkl" onchange="bukti=Boolean(this.files.length);$('#bkl').textContent=this.files.length ? this.files[0].name : ''">
            </div>
            <small id="paymentProofHelp" class="form-text text-muted">Format JPG, PNG, atau WebP.</small>
            <small id="bkl" class="form-text text-muted d-block" aria-live="polite"></small>
          </div>
        </section>
      </div>
      <div class="d-flex justify-content-between my-3 fw-semibold"><span>Total Pembayaran</span><span>${rp(sub() + ongkir)}</span></div>
      <button class="btn btn-maroon w-100 py-2" onclick="order()" ${mode === 'Pengantaran' && !selectedArea ? 'disabled' : ''}>Buat Pesanan</button>
    </div>`;
    },

    pesanan: id => {
        if (!user)
            return `<div class="box3d p-5 text-center"><h5>Masuk untuk melihat detail pesanan.</h5><a href="#/login" class="btn btn-maroon mt-2">Masuk</a></div>`;
        const pesanan = orders.find(item => String(item.id) === String(id));
        if (!pesanan)
            return `<div class="box3d p-5 text-center"><h5 class="text-maroon">Pesanan tidak ditemukan</h5><a href="#/menu" class="btn btn-maroon mt-2">Kembali ke Menu</a></div>`;

        const ongkir = Number(pesanan.ongkir || 0);
        const subtotal = Number(pesanan.subtotal ?? pesanan.total - ongkir);
        const delivery = pesanan.fulfillment === 'delivery' || (pesanan.fulfillment !== 'pickup' && pesanan.alamat !== 'Pick Up');
        const tahap = delivery
            ? ['Verifikasi Pembayaran', 'Disiapkan', 'Siap diantar', 'Sedang diantar', 'Telah diterima', 'Selesai']
            : ['Verifikasi Pembayaran', 'Disiapkan', 'Siap diambil', 'Pesanan telah diambil', 'Selesai'];
        const deliveryStatusIndex = {
            Diproses: 1,
            Disiapkan: 1,
            'Siap Diantar': 2,
            'Sedang Diantar': 3,
            'Telah Diterima': 4,
            Selesai: 5,
            'Siap Diambil': 2,
        };
        const pickupStatusIndex = {
            Diproses: 1,
            Disiapkan: 1,
            'Siap Diambil': 2,
            'Pesanan telah diambil': 3,
            Selesai: 4,
        };
        const statusIndex = pesanan.status === 'Dibatalkan'
            ? -1
            : pesanan.payment_status !== 'Lunas'
              ? 0
              : (delivery ? deliveryStatusIndex : pickupStatusIndex)[pesanan.status] ?? 1;
        const statusLabel = pesanan.payment_status === 'Menunggu Verifikasi'
            ? 'Verifikasi Pembayaran'
            : tahap[statusIndex] || pesanan.status;
        const cancellation = orderCancellationEligibility(pesanan);
        const canOfferCancellation = !['Pesanan telah diambil', 'Selesai', 'Dibatalkan'].includes(pesanan.status);
        const cancellationControl = !canOfferCancellation
            ? ''
            : !cancellation.available
              ? '<div class="alert alert-info mt-3 mb-0">Tanggal atau jadwal pengantaran/pengambilan belum tersedia. Pembatalan belum dapat dihitung; silakan hubungi admin.</div>'
              : cancellation.allowed
                ? `<div class="order-cancel-panel"><p class="small text-muted mb-2">Pembatalan hanya dapat dilakukan paling lambat H-3 sebelum jadwal pesanan (${formatDateTime(cancellation.deadline)}).</p><button type="button" class="btn btn-outline-danger btn-sm" onclick="cancelCustomerOrder(${pesanan.id})"><i class="bi bi-x-circle me-1"></i>Batalkan pesanan</button></div>`
                : `<div class="order-cancel-panel"><button type="button" class="btn btn-outline-secondary btn-sm" disabled><i class="bi bi-lock me-1"></i>Batas pembatalan terlewati</button><p class="small text-muted mt-2 mb-0">Pembatalan hanya dapat dilakukan sampai H-3 sebelum jadwal (${formatDateTime(cancellation.deadline)}).</p></div>`;
        const feedbackDraft = customerFeedbackDrafts[pesanan.id];
        const feedbackComment = typeof feedbackDraft === 'string' ? feedbackDraft : feedbackDraft?.comment || '';
        const feedbackMedia =
            typeof feedbackDraft === 'object' && feedbackDraft ? feedbackDraft.media || feedbackDraft.photo || '' : '';
        const feedbackIsVideo = feedbackMedia.startsWith('data:video/');
        return `<section class="order-page">
      <div class="d-flex justify-content-between align-items-center gap-2 mb-3 flex-wrap">
        <h4 class="mb-0">Progress Pesanan #${pesanan.id}</h4>
        <a href="#/riwayat" class="btn btn-outline-maroon btn-sm"><i class="bi bi-arrow-left"></i> Riwayat Pesanan</a>
      </div>
      ${
          pesanan.payment_status === 'Ditolak'
              ? `<div class="payment-rejection-reason customer-payment-rejection"><span class="badge text-bg-danger mb-2"><i class="bi bi-exclamation-circle me-1"></i>Pembayaran ditolak</span><strong class="d-block mb-1">Alasan</strong><p class="mb-0">${escapeHTML(pesanan.payment_reason || 'Alasan penolakan belum tersedia. Silakan hubungi admin.')}</p></div>`
              : pesanan.payment_status
                ? `<div class="alert ${pesanan.payment_status === 'Lunas' ? 'alert-success' : 'alert-warning'}">${pesanan.payment_status === 'Lunas' ? 'Pembayaran sudah diverifikasi' : pesanan.payment_status === 'Menunggu Verifikasi' ? 'Verifikasi Pembayaran' : `Pembayaran: <strong>${escapeHTML(pesanan.payment_status)}</strong>`}</div>`
                : ''
      }
      ${pesanan.status === 'Dibatalkan' ? `<div class="alert alert-danger">Pesanan dibatalkan. Periksa status pembayaran untuk informasi lebih lanjut.${pesanan.cancellation_reason ? `<br><strong>Alasan:</strong> ${escapeHTML(pesanan.cancellation_reason)}` : ''}</div>` : ''}
      ${
          pesanan.refund_status && pesanan.refund_status !== 'Tidak Ada'
              ? `<div class="alert ${pesanan.refund_status === 'Selesai' ? 'alert-success' : pesanan.refund_status === 'Tidak Perlu Refund' ? 'alert-secondary' : 'alert-info'}">
          <strong><i class="bi bi-arrow-counterclockwise me-1"></i>${pesanan.refund_status === 'Selesai' ? 'Refund selesai' : pesanan.refund_status === 'Tidak Perlu Refund' ? 'Pembatalan selesai tanpa refund' : 'Refund menunggu diproses'}</strong>
          <div>${
              pesanan.refund_status === 'Selesai'
                  ? `Admin telah mengonfirmasi pengembalian dana sebesar ${rp(pesanan.total)}${pesanan.refund_completed_at ? ` pada ${formatDateTime(pesanan.refund_completed_at)}` : ''}.`
                  : pesanan.refund_status === 'Tidak Perlu Refund'
                    ? `Admin telah menyelesaikan pembatalan tanpa pengembalian dana${pesanan.refund_completed_at ? ` pada ${formatDateTime(pesanan.refund_completed_at)}` : ''}.`
                    : `Permintaan refund sebesar ${rp(pesanan.total)} sudah tercatat dan akan diproses admin secara manual.`
          }</div>
        </div>`
              : ''
      }
      <ol class="order-progress" style="--progress-count: ${tahap.length}" aria-label="Progres pesanan">
        ${tahap
            .map(
                (
                    label,
                    index,
                ) => `<li class="${index <= statusIndex ? 'is-active' : ''} ${index < statusIndex ? 'is-complete' : ''}">
          <span class="order-progress-number">${index < statusIndex ? '<i class="bi bi-check-lg"></i>' : index + 1}</span>
          <span class="order-progress-label">${label}</span>
        </li>`,
            )
            .join('')}
      </ol>
      <div class="order-summary box3d">
        <div class="order-items">
          ${pesanan.items.map(item => `<div class="order-item"><span>${escapeHTML(item.nama)}</span><span class="order-quantity">${item.qty}x</span><span class="order-item-price">${rp(Number(item.harga || 0) * item.qty)}</span></div>`).join('')}
        </div>
        <div class="order-totals">
          <div><span>Total Harga</span><span>${rp(subtotal)}</span></div>
          <div><span>Ongkos Kirim</span><span>${rp(ongkir)}</span></div>
          <div class="order-grand-total"><span>Total Pembayaran</span><span>${rp(pesanan.total)}</span></div>
        </div>
      </div>
      ${
          delivery
              ? `<div class="order-delivery-address box3d"><h6 class="text-maroon">Alamat Pengantaran</h6><p class="mb-0">${escapeHTML(String(pesanan.alamat || 'Alamat belum tersedia.').replace(/^Wilayah:\s*/i, ''))}</p></div>`
              : `<div class="box3d p-3 p-md-4 mt-3">${pickupLocation()}</div>`
      }
      ${
          pesanan.evidence_before_path || pesanan.evidence_after_path
              ? `<section class="box3d order-shipping-evidence mt-3"><h6 class="text-maroon">Bukti proses pesanan</h6><div class="order-evidence-gallery">
        ${pesanan.evidence_before_path ? `<figure class="order-evidence-card"><figcaption>${delivery ? 'Pesanan disiapkan sebelum dikirim' : 'Pesanan sebelum diterima'}</figcaption><img class="order-shipping-evidence-image" src="${customerOrderEvidenceUrl(pesanan.id, 'before')}" alt="${delivery ? `Bukti pesanan ${pesanan.id} sebelum dikirim` : `Bukti pesanan ${pesanan.id} sebelum diterima`}" loading="lazy"></figure>` : ''}
        ${delivery && pesanan.evidence_after_path ? `<figure class="order-evidence-card"><figcaption>Pesanan selesai dikirim</figcaption><img class="order-shipping-evidence-image" src="${customerOrderEvidenceUrl(pesanan.id, 'after')}" alt="Bukti pesanan ${pesanan.id} setelah dikirim" loading="lazy"></figure>` : ''}
      </div></section>`
              : ''
      }
      ${cancellationControl}
      ${
          canLeaveOrderFeedback(pesanan)
              ? `<form class="box3d customer-feedback mt-3" onsubmit="saveCustomerFeedback(event, '${escapeHTML(pesanan.id)}')">
        <h6 class="text-maroon"><i class="bi bi-chat-left-text me-1"></i>Kritik, saran, atau komplain</h6>
        <label for="feedback-${escapeHTML(pesanan.id)}" class="form-label small">Ceritakan tanggapan Anda mengenai pesanan ini.</label>
        <textarea id="feedback-${escapeHTML(pesanan.id)}" class="form-control" rows="4" maxlength="2000" placeholder="Tulis komentar..." required>${escapeHTML(feedbackComment)}</textarea>
        <div class="form-check mt-3">
          <input id="feedbackDamage-${escapeHTML(pesanan.id)}" class="form-check-input" type="checkbox" onchange="toggleCustomerFeedbackDamage(event)">
          <label for="feedbackDamage-${escapeHTML(pesanan.id)}" class="form-check-label">Ada kerusakan pada barang yang diantar</label>
        </div>
        <small class="form-text text-danger" data-damage-required hidden>Untuk laporan kerusakan, foto atau video bukti wajib dilampirkan.</small>
        <label for="feedbackMedia-${escapeHTML(pesanan.id)}" class="form-label small mt-3">Foto atau video pendukung</label>
        <input id="feedbackMedia-${escapeHTML(pesanan.id)}" class="form-control" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" onchange="previewCustomerFeedbackMedia(event)" aria-describedby="feedbackMediaHelp-${escapeHTML(pesanan.id)}">
        <small id="feedbackMediaHelp-${escapeHTML(pesanan.id)}" class="form-text text-muted">Foto JPG/PNG/WebP maks. 1 MB; video MP4/WebM/MOV maks. 2 MB.</small>
        <img id="feedbackMediaImage-${escapeHTML(pesanan.id)}" class="customer-feedback-preview" src="${feedbackIsVideo ? '' : escapeHTML(feedbackMedia)}" alt="Pratinjau foto pendukung" ${feedbackMedia && !feedbackIsVideo ? '' : 'hidden'}>
        <video id="feedbackMediaVideo-${escapeHTML(pesanan.id)}" class="customer-feedback-preview" src="${feedbackIsVideo ? escapeHTML(feedbackMedia) : ''}" controls playsinline ${feedbackIsVideo ? '' : 'hidden'}></video>
        <div class="customer-feedback-note">Masukan akan dikirim ke admin setelah berhasil tersimpan.</div>
        <button type="submit" class="btn btn-outline-maroon btn-sm mt-2">Kirim feedback</button>
      </form>`
              : isEligibleForOrderFeedback(pesanan) && pesanan.has_feedback
                ? '<div class="alert alert-success mt-3 mb-0"><i class="bi bi-check-circle me-1"></i>Feedback untuk pesanan ini sudah dikirim. Anda tidak dapat mengirimkannya kembali.</div>'
                : ''
      }
      <div class="order-aftercare">
        <span class="text-muted small">Status: <strong>${statusLabel}</strong> · Pesanan #${pesanan.id}</span>
        <a href="#/menu" class="btn btn-outline-maroon btn-sm">Kembali ke Menu</a>
      </div>
    </section>`;
    },

    notifikasi: () =>
        !user || user.role !== 'customer'
            ? `<div class="box3d p-5 text-center"><h5>Masuk sebagai pelanggan untuk melihat notifikasi.</h5><a href="#/login" class="btn btn-maroon mt-2">Masuk</a></div>`
            : `<section class="customer-notifications-page">
        <div class="d-flex justify-content-between align-items-center gap-2 flex-wrap mb-3">
          <div><h4 class="mb-1">Notifikasi</h4><p class="text-muted small mb-0">Pembaruan pembayaran, status pesanan, dan bukti proses pesanan Anda.</p></div>
          <div class="d-flex gap-2 flex-wrap">
            <button type="button" class="btn btn-outline-maroon btn-sm" onclick="refreshCustomerNotifications()"><i class="bi bi-arrow-clockwise"></i> Perbarui</button>
            ${unreadCustomerNotificationCount() ? '<button type="button" class="btn btn-outline-maroon btn-sm" onclick="markNotificationsRead()">Tandai semua dibaca</button>' : ''}
          </div>
        </div>
        ${
            customerNotificationItems.length
                ? `<div class="notification-list">
          ${customerNotificationItems
              .map(item => {
                  const destination = item.id ? `#/pesanan/${encodeURIComponent(item.id)}` : '#/menu';
                  const content = `<span class="notification-item-icon"><i class="bi ${item.icon}"></i></span>
              <span class="customer-notification-copy">
                <strong>${escapeHTML(item.title)}</strong>
                <span>${escapeHTML(item.message)}</span>
                <small>${item.id ? `Pesanan #${escapeHTML(item.id)} · ` : ''}${escapeHTML(formatDateTime(item.createdAt))}</small>
              </span>
              <i class="bi bi-chevron-right notification-chevron" aria-hidden="true"></i>`;
                  const classes = `customer-notification-item box3d ${item.read_at ? '' : 'is-unread'}`;
                  return `<a class="${classes}" href="${destination}" onclick="openCustomerNotification(${item.notificationId},${item.id});return false">${content}</a>`;
              })
              .join('')}
        </div>`
                : '<div class="box3d p-4 text-center text-muted">Belum ada pembaruan pesanan.</div>'
        }
        <div class="notification-integrations box3d mt-4">
              <p class="mb-0"><i class="bi bi-info-circle me-1"></i>Notifikasi tersimpan di akun Anda dan ditampilkan di aplikasi ini.</p>
        </div>
      </section>`,

    feedback: () =>
        !user || user.role !== 'customer'
            ? `<div class="box3d p-5 text-center"><h5>Masuk sebagai pelanggan untuk mengirim feedback.</h5><a href="#/login" class="btn btn-maroon mt-2">Masuk</a></div>`
            : `<section class="box3d customer-feedback-page p-4 p-md-5">
        <div class="mb-4"><h4 class="text-maroon">Kritik, Saran, dan Masukan</h4><p class="text-muted mb-0">Bantu kami meningkatkan layanan KU-KISS.</p></div>
        <form onsubmit="saveFeedback(event)">
          <label for="feedbackOrder" class="form-label">Pesanan terkait <span class="text-muted">(opsional)</span></label>
          <select id="feedbackOrder" class="form-select mb-3"><option value="">Masukan umum</option>${orders
              .filter(canLeaveOrderFeedback)
              .map(order => `<option value="${order.id}">Pesanan #${order.id} · ${formatDateTime(order.tgl)}</option>`)
              .join('')}</select>
          <label for="feedbackMessage" class="form-label">Pesan</label>
          <textarea id="feedbackMessage" class="form-control" rows="6" maxlength="2000" placeholder="Tuliskan kritik, saran, atau masukan..." required></textarea>
          <div class="form-check mt-3">
            <input id="feedbackDamage-general" class="form-check-input" type="checkbox" onchange="toggleCustomerFeedbackDamage(event)">
            <label for="feedbackDamage-general" class="form-check-label">Ada kerusakan pada barang yang diantar</label>
          </div>
          <small class="form-text text-danger" data-damage-required hidden>Untuk laporan kerusakan, foto atau video bukti wajib dilampirkan.</small>
          <label for="feedbackMedia-general" class="form-label mt-3">Foto atau video pendukung</label>
          <input id="feedbackMedia-general" class="form-control" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" onchange="previewCustomerFeedbackMedia(event)" aria-describedby="feedbackMediaHelp-general">
          <small id="feedbackMediaHelp-general" class="form-text text-muted">Foto JPG/PNG/WebP maks. 1 MB; video MP4/WebM/MOV maks. 2 MB.</small>
          <img id="feedbackMediaImage-general" class="customer-feedback-preview" alt="Pratinjau foto pendukung" hidden>
          <video id="feedbackMediaVideo-general" class="customer-feedback-preview" controls playsinline hidden></video>
          <div class="d-flex justify-content-between align-items-center gap-2 flex-wrap mt-3"><small class="text-muted">Maksimal 2.000 karakter.</small><button type="submit" class="btn btn-maroon"><i class="bi bi-send me-1"></i>Kirim feedback</button></div>
        </form>
      </section>`,

    riwayat: () =>
        !user
            ? `<div class="box3d p-5 text-center"><h5>Masuk untuk melihat riwayat pesanan.</h5><a href="#/login" class="btn btn-maroon mt-2">Masuk</a></div>`
            : `<div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3"><h4>Riwayat Pesanan</h4><a href="#/menu" class="btn btn-outline-maroon btn-sm">Belanja lagi</a></div>
    ${
        orders.length
            ? orders
                  .map(
                      order => `<article class="box3d p-3 p-md-4 mb-3">
      <div class="d-flex justify-content-between align-items-start gap-2 flex-wrap">
        <div><strong>Pesanan #${order.id}</strong><div class="text-muted small">${formatDateTime(order.tgl)}</div></div>
        <span class="badge ${order.payment_status === 'Lunas' ? 'text-bg-success' : order.payment_status === 'Ditolak' ? 'text-bg-danger' : 'text-bg-warning'}">${order.payment_status === 'Menunggu Verifikasi' ? 'Verifikasi Pembayaran' : order.payment_status || order.status}</span>
      </div>
      <div class="my-3">${order.items.map(item => `<div class="d-flex justify-content-between gap-2"><span>${item.nama} × ${item.qty}</span><span>${rp(item.harga * item.qty)}</span></div>`).join('')}</div>
      <div class="d-flex justify-content-between align-items-center border-top pt-3 gap-2 flex-wrap">
        <div><strong>Total ${rp(order.total)}</strong>${order.refund_status && order.refund_status !== 'Tidak Ada' ? `<span class="badge ${order.refund_status === 'Selesai' ? 'text-bg-success' : order.refund_status === 'Tidak Perlu Refund' ? 'text-bg-secondary' : 'text-bg-info'} ms-2">${order.refund_status === 'Selesai' ? 'Refund selesai' : order.refund_status === 'Tidak Perlu Refund' ? 'Selesai tanpa refund' : 'Refund menunggu'}</span>` : ''}</div><a href="#/pesanan/${order.id}" class="btn btn-maroon btn-sm">Lihat Detail Pesanan</a>
      </div>
    </article>`,
                  )
                  .join('')
            : '<div class="box3d p-5 text-center text-muted">Belum ada pesanan.</div>'
    }`,

    login: () => `<section class="auth-card box3d">
    <div class="auth-brand">
      <img src="img/logo.png" alt="Logo cookies KU-KISS" class="auth-illustration">
      <h2>KU-KISS</h2>
    </div>
    <div class="auth-form-wrap">
      <h1 class="auth-title">Masuk</h1>
      <form onsubmit="doLogin(event)" class="auth-form">
        <label for="em" class="fw-medium">Email atau Username</label>
        <input id="em" type="text" class="form-control auth-input" placeholder="Masukkan Email atau Username" autocomplete="username" required>
        <label for="pw" class="fw-medium mt-3">Password</label>
        <div class="input-group auth-password">
          <input id="pw" type="password" class="form-control auth-input" placeholder="Masukkan Password" autocomplete="current-password" required>
          <button type="button" class="btn auth-eye" aria-label="Tampilkan password" onclick="toggleAuthPassword('pw', this)"><i class="bi bi-eye"></i></button>
        </div>
        <button class="btn btn-maroon auth-submit mt-3" type="submit">Login</button>
        <p class="text-center auth-switch mt-3"><a href="#/lupa-password" class="text-maroon text-decoration-none">Lupa password?</a></p>
        <p class="text-center auth-switch">Belum punya akun? <a href="#/daftar" class="text-maroon text-decoration-none">Daftar</a></p>
      </form>
    </div>
  </section>`,

    'lupa-password': () => `<section class="auth-card box3d">
    <div class="auth-brand">
      <img src="img/logo.png" alt="Logo cookies KU-KISS" class="auth-illustration">
      <h2>KU-KISS</h2>
    </div>
    <div class="auth-form-wrap">
      <h1 class="auth-title">Pulihkan Akun</h1>
      <p class="text-muted">Masukkan username dan PIN pemulihan 6 digit Anda.</p>
      <form onsubmit="doPasswordRecovery(event)" class="auth-form">
        <label for="recoveryUsername" class="fw-medium">Username</label>
        <input id="recoveryUsername" type="text" class="form-control auth-input" maxlength="50" autocomplete="username" required>
        <label for="recoveryPin" class="fw-medium mt-3">PIN Pemulihan</label>
        <input id="recoveryPin" type="password" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" class="form-control auth-input" autocomplete="off" required>
        <label for="recoveryPassword" class="fw-medium mt-3">Password Baru</label>
        <input id="recoveryPassword" type="password" minlength="10" maxlength="200" class="form-control auth-input" autocomplete="new-password" required>
        <label for="recoveryPasswordConfirm" class="fw-medium mt-3">Ulangi Password Baru</label>
        <input id="recoveryPasswordConfirm" type="password" minlength="10" maxlength="200" class="form-control auth-input" autocomplete="new-password" required>
        <button class="btn btn-maroon auth-submit mt-3" type="submit">Atur Ulang Password</button>
        <p class="text-center auth-switch"><a href="#/login" class="text-maroon text-decoration-none">Kembali ke Login</a></p>
      </form>
    </div>
  </section>`,

    daftar: () => `<section class="auth-card box3d">
    <div class="auth-brand">
      <img src="img/logo.png" alt="Logo cookies KU-KISS" class="auth-illustration">
      <h2>KU-KISS</h2>
    </div>
    <div class="auth-form-wrap">
      <h1 class="auth-title">Daftar</h1>
      <form onsubmit="doRegister(event)" class="auth-form auth-register-form">
        <label for="regNama" class="fw-medium">Nama Lengkap</label>
        <input id="regNama" type="text" class="form-control auth-input" placeholder="Masukkan Nama Lengkap" autocomplete="name" required>
        <label for="regEmail" class="fw-medium mt-3">Email</label>
        <input id="regEmail" type="email" class="form-control auth-input" placeholder="Masukkan Email" autocomplete="email" required>
        <label for="regPw" class="fw-medium mt-3">Password</label>
        <div class="input-group auth-password">
          <input id="regPw" type="password" minlength="10" class="form-control auth-input" placeholder="Masukkan Password (min. 10 karakter)" autocomplete="new-password" required>
          <button type="button" class="btn auth-eye" aria-label="Tampilkan password" onclick="toggleAuthPassword('regPw', this)"><i class="bi bi-eye"></i></button>
        </div>
        <label for="regPhone" class="fw-medium mt-3">Nomor Handphone</label>
        <input id="regPhone" type="tel" class="form-control auth-input" placeholder="Masukkan Nomor Handphone" autocomplete="tel" required>
        <label for="regRecoveryPin" class="fw-medium mt-3">PIN Pemulihan (6 digit)</label>
        <input id="regRecoveryPin" type="password" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" class="form-control auth-input" autocomplete="off" required>
        <label for="regRecoveryPinConfirm" class="fw-medium mt-3">Ulangi PIN Pemulihan</label>
        <input id="regRecoveryPinConfirm" type="password" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" class="form-control auth-input" autocomplete="off" required>
        <p class="small text-muted mt-2">Simpan PIN ini dengan aman. PIN akan digunakan untuk memulihkan akun.</p>
        <button class="btn btn-maroon auth-submit mt-3" type="submit">Daftar</button>
        <p class="text-center auth-switch">Sudah punya akun? <a href="#/login" class="text-maroon text-decoration-none">Masuk</a></p>
      </form>
    </div>
  </section>`,

    profil: () => {
        if (user?.role !== 'customer') {
            return user?.role === 'admin'
                ? `<div class="box3d p-5 text-center"><h5>Halaman profil ini khusus pelanggan.</h5><a href="#/admin/dashboard" class="btn btn-maroon mt-2">Kembali ke Dashboard Admin</a></div>`
                : `<div class="box3d p-5 text-center"><h5>Silakan masuk terlebih dahulu.</h5><a href="#/login" class="btn btn-maroon mt-2">Masuk</a></div>`;
        }
        return `<div class="box3d profile-card">
      <form class="profile-form" onsubmit="saveProfile(event)">
        <header class="profile-hero">
          <div class="profile-identity">
            <img src="${user.foto ? productImage(user.foto) : EMPTY_PROFILE_IMAGE}" alt="Foto profil ${escapeHTML(user.nama || '')}" class="profile-avatar">
            <div class="profile-identity-copy">
              <span class="profile-eyebrow">AKUN PELANGGAN</span>
              <h1>${escapeHTML(user.nama || 'Nama belum diatur')}</h1>
              <span class="profile-username"><i class="bi bi-person"></i> ${escapeHTML(user.username || '-')}</span>
            </div>
          </div>
          <div class="profile-edit-actions">
            <button id="profileEditButton" class="btn btn-profile-edit" type="button" onclick="editProfile()"><i class="bi bi-pencil me-1"></i>Edit Profil</button>
            <button id="profileCancelButton" class="btn btn-profile-cancel" type="button" onclick="cancelProfileEdit()" hidden>Batal</button>
            <button id="profileSaveButton" class="btn btn-profile-save" type="submit" hidden><i class="bi bi-check2 me-1"></i>Simpan</button>
          </div>
        </header>
        <div class="profile-content">
          <section class="profile-info-panel">
            <div class="profile-panel-heading">
              <div><span class="profile-eyebrow">DETAIL AKUN</span><h2>Informasi profil</h2><p>Kelola informasi yang digunakan pada akun Anda.</p></div>
              <span class="profile-heading-icon"><i class="bi bi-person-vcard"></i></span>
            </div>
            <div class="profile-info-grid">
              <label class="profile-info-item">
                <span class="profile-info-label">Nama lengkap</span>
                <span class="profile-info-value" id="profileNamaValue">${escapeHTML(user.nama || '-')}</span>
                <input class="form-control profile-edit-input" id="profileNama" value="${escapeHTML(user.nama || '')}" autocomplete="name" placeholder="Masukkan nama lengkap" required hidden>
              </label>
              <label class="profile-info-item">
                <span class="profile-info-label">Username</span>
                <span class="profile-info-value" id="profileUsernameValue">${escapeHTML(user.username || '-')}</span>
                <input class="form-control profile-edit-input" id="profileUsername" value="${escapeHTML(user.username || '')}" autocomplete="username" maxlength="50" pattern="[A-Za-z0-9._-]+" autocapitalize="off" spellcheck="false" placeholder="Masukkan username" required hidden>
              </label>
              <div class="profile-info-item">
                <span class="profile-info-label">Email</span>
                <span class="profile-info-value">${escapeHTML(user.email || '-')}</span>
                <span class="profile-info-note"><i class="bi bi-lock-fill me-1"></i>Email tidak dapat diubah</span>
              </div>
              <label class="profile-info-item">
                <span class="profile-info-label">Nomor handphone</span>
                <span class="profile-info-value" id="profileTeleponValue">${escapeHTML(user.telepon || '-')}</span>
                <input class="form-control profile-edit-input" id="profileTelepon" type="tel" value="${escapeHTML(user.telepon || '')}" autocomplete="tel" placeholder="Masukkan nomor handphone" hidden>
              </label>
            </div>
          </section>
          <aside class="profile-side-panels">
            <section class="profile-photo-panel">
              <div class="profile-panel-heading compact">
                <div><span class="profile-eyebrow">PERSONALISASI</span><h2>Foto profil</h2></div>
                <span class="profile-heading-icon"><i class="bi bi-camera"></i></span>
              </div>
              <img id="profilePreview" src="${user.foto ? productImage(user.foto) : EMPTY_PROFILE_IMAGE}" alt="Pratinjau foto profil" class="profile-photo-preview">
              <p>Gunakan foto JPG, PNG, atau WebP (maks. 8 MB).</p>
              <label class="btn btn-profile-photo"><i class="bi bi-upload me-2"></i>Ganti foto<input id="profileFoto" type="file" accept="image/jpeg,image/png,image/webp" hidden onchange="saveProfilePhoto(event)"></label>
              ${user.foto ? '<button type="button" class="btn btn-profile-remove" onclick="removeProfilePhoto()"><i class="bi bi-trash3 me-1"></i>Hapus foto</button>' : ''}
            </section>
            <section class="profile-security-panel">
              <span class="profile-security-icon"><i class="bi bi-shield-lock"></i></span>
              <div><h2>Keamanan akun</h2><p>Perbarui kata sandi secara berkala untuk menjaga akun Anda.</p></div>
              <button class="btn btn-profile-password" type="button" onclick="changePasswordDialog()">Ubah password<i class="bi bi-arrow-right ms-2"></i></button>
            </section>
          </aside>
        </div>
      </form>
    </div>`;
    },
};

// ============================================================
