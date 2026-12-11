// ============================================================
// 1. HELPER DAN STATE APLIKASI
// ============================================================
// Helper DOM, format rupiah, penyimpanan lokal, escaping teks, dan notifikasi UI.
const $ = s => document.querySelector(s),
    $$ = s => [...document.querySelectorAll(s)];
const toggleAuthPassword = (id, button) => {
    const input = document.getElementById(id);
    if (!input) return;
    input.type = input.type === 'password' ? 'text' : 'password';
    button.innerHTML = input.type === 'password' ? '<i class="bi bi-eye"></i>' : '<i class="bi bi-eye-slash"></i>';
    button.setAttribute('aria-label', input.type === 'password' ? 'Tampilkan password' : 'Sembunyikan password');
};
const rp = n =>
    'Rp ' +
    Number(n).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const load = (k, d) => JSON.parse(localStorage.getItem(k) || 'null') || d,
    save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const POST_LOGIN_DESTINATION_KEY = 'postLoginDestination';
const savePostLoginDestination = destination => {
    if (destination === '#/keranjang') sessionStorage.setItem(POST_LOGIN_DESTINATION_KEY, destination);
};
const takePostLoginDestination = role => {
    const destination = sessionStorage.getItem(POST_LOGIN_DESTINATION_KEY);
    sessionStorage.removeItem(POST_LOGIN_DESTINATION_KEY);
    return role === 'customer' && destination === '#/keranjang' ? destination : null;
};
const escapeHTML = value =>
    String(value ?? '').replace(
        /[&<>"']/g,
        char =>
            ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;',
            })[char],
    );
const EMPTY_PRODUCT_IMAGE =
    'data:image/svg+xml,' +
    encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="100%" height="100%" fill="#f3f1ef"/></svg>',
    );
const EMPTY_PROFILE_IMAGE =
    'data:image/svg+xml,' +
    encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128" fill="#e5e8eb"/><circle cx="64" cy="45" r="24" fill="#aeb6bf"/><path d="M17 128c2-30 20-47 47-47s45 17 47 47" fill="#aeb6bf"/></svg>',
    );
const productImage = image => {
    if (!image) return EMPTY_PRODUCT_IMAGE;
    if (image.startsWith('data:image/')) return image;

    const path = image.includes('/') ? image : `img/${image}`;
    return path.startsWith('img/') ? `${path}?v=product-cutout-20261211` : path;
};
const API_URL = 'api/index.php';
const SECURITY_QUESTIONS = {
    school: 'Apa nama sekolah pertama atau sekolah yang paling berkesan bagi Anda?',
    parent: 'Siapa nama panggilan orang tua/wali Anda?',
    pet: 'Siapa nama hewan peliharaan pertama Anda?',
    close_person: 'Siapa nama orang terdekat Anda saat kecil?',
    family_member: 'Siapa nama panggilan anggota keluarga yang dekat dengan Anda?',
};
const L =
    'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusod tempor incididunt ut labore et dolore magna aliqua. Quis ipsu msuspendisse';
const flash = m => {
    const old = document.querySelector('#flash');
    if (old) old.remove();
    const d = document.createElement('div');
    d.id = 'flash';
    d.innerHTML = `<span>${m}</span><button type="button" aria-label="Tutup notifikasi" onclick="this.parentElement.remove()">&times;</button>`;
    document.body.append(d);
    setTimeout(() => d.remove(), 2800);
};
const BULAN = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
];
const YM = new Date().toLocaleDateString('sv-SE').slice(0, 7);

// Data utama aplikasi disimpan di memori; keranjang dan draft feedback disimpan
// di browser agar tidak hilang ketika halaman dimuat ulang.
let products = [],
    popularProducts = [],
    cats = [],
    orders = [],
    activeBatch = null,
    hasStartedBatch = false,
    outs = [],
    batches = [],
    batchProductRecap = [],
    batchMaterialRecap = [],
    recipes = [],
    deliveryAreas = [];
let cart = load('cart', []),
    user = null,
    csrf = '',
    appReady = false,
    adminDataLoaded = false,
    ordersLoaded = false;
let ingredients = [];
const BAHAN_UNITS = ['gram', 'pcs', 'ml'];
let adminNotificationItems = [];
let adminFeedbackItems = [];
let q = '',
    mode = 'Pengantaran',
    bukti = false;
let deliveryArea = '',
    deliveryAddress = '';
let customerNotificationItems = [];
let customerNotificationsLoaded = false;
let customerNotificationsRequest = null;
let customerFeedbackDrafts = load('customerFeedbackDrafts', {});
const prod = id => products.find(p => p.id == id);
const go = id => (location.hash = '#/produk/' + id);
const formatDateTime = value => {
    const raw = String(value ?? '').trim();
    if (!raw) return '-';
    const normalized = /^\d{4}-\d{2}-\d{2} \d/.test(raw) ? raw.replace(' ', 'T') : raw;
    const date = new Date(normalized);
    if (!Number.isFinite(date.getTime())) return '-';
    const pad = number => String(number).padStart(2, '0');
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

// Semua permintaan ke backend melewati helper ini agar sesi, token CSRF,
// JSON/FormData, dan pesan error ditangani dengan cara yang konsisten.
async function api(action, options = {}) {
    const headers = new Headers(options.headers || {});
    if (csrf && options.method && options.method !== 'GET') headers.set('X-CSRF-Token', csrf);
    if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
    const response = await fetch(`${API_URL}?action=${encodeURIComponent(action)}${options.query || ''}`, {
        ...options,
        headers,
        credentials: 'same-origin',
        body: options.body && !(options.body instanceof FormData) ? JSON.stringify(options.body) : options.body,
    });
    const data = response.headers.get('Content-Type')?.includes('application/json') ? await response.json() : {};
    if (!response.ok) throw new Error(data.error || 'Permintaan gagal. Silakan coba lagi.');
    return data;
}

// Mengubah bentuk data API menjadi nama properti yang digunakan komponen UI.
const mapUser = value =>
    value ? { ...value, nama: value.name, telepon: value.phone, foto: value.photo_path || '' } : null;
const mapProduct = value => ({
    id: Number(value.id),
    kode: value.code,
    nama: value.name,
    desc: value.description || '',
    harga: Number(value.price),
    kat: value.category_name || '',
    category_id: Number(value.category_id || 0),
    img: value.image_path || '',
    active: value.active === true,
});
const mapPopularProduct = value => ({
    ...mapProduct(value),
    soldQuantity: Number(value.sold_quantity),
    batchId: Number(value.batch_id),
    batchName: value.batch_name,
});
const mapOrder = value => ({
    ...value,
    id: Number(value.id),
    batch_id: Number(value.batch_id || 0),
    nama: value.customer_name || '',
    telepon: value.customer_phone || '',
    payment_reason: value.payment_reason || value.rejection_reason || '',
    cancellation_reason: value.cancellation_reason || '',
    scheduled_date: value.scheduled_date || value.pickup_date || value.delivery_date || value.tanggal_ambil || '',
    cancellation_deadline: value.cancellation_deadline || '',
    evidence_before_path: value.evidence_before_path || value.before_delivery_evidence || '',
    evidence_after_path: value.evidence_after_path || value.after_delivery_evidence || '',
    has_feedback: Boolean(value.has_feedback),
    cancelled_by: value.cancelled_by || '',
    items: (value.items || []).map(item => ({
        nama: item.name,
        qty: Number(item.quantity),
        harga: Number(item.unit_price),
    })),
    subtotal: Number(value.subtotal),
    ongkir: Number(value.shipping_fee),
    total: Number(value.total),
    alamat: value.fulfillment === 'pickup' ? 'Pick Up' : value.address,
    tgl: value.created_at,
    bukti: Boolean(value.proof_path),
});

// Bootstrap memuat data publik dan sesi login saat aplikasi pertama dibuka.
async function loadBootstrap() {
    const data = await api('bootstrap');
    csrf = data.csrf;
    user = mapUser(data.user);
    products = data.products.map(mapProduct);
    popularProducts = (data.popular_products || []).map(mapPopularProduct);
    cats = data.categories.map(value => ({ id: Number(value.id), kode: value.code, nama: value.name }));
    activeBatch = data.active_batch
        ? {
              id: Number(data.active_batch.id),
              name: data.active_batch.name,
              startDate: data.active_batch.start_date,
              endDate: data.active_batch.end_date,
          }
        : null;
    hasStartedBatch = Boolean(data.has_started_batch);
    deliveryAreas = (data.delivery_areas || []).map(value => ({
        id: Number(value.id),
        name: value.name,
        shipping_fee: Number(value.shipping_fee),
    }));
    if (deliveryArea && !deliveryAreas.some(area => String(area.id) === String(deliveryArea))) deliveryArea = '';
    cart = cart
        .filter(item => products.some(product => product.id === Number(item.id)))
        .map(item => {
            const product = prod(item.id);
            return {
                ...item,
                id: product.id,
                nama: product.nama,
                harga: product.harga,
                qty: Math.max(0, Math.floor(Number(item.qty) || 0)),
                pick: item.pick !== false,
            };
        })
        .filter(item => item.qty > 0);
    save('cart', cart);
    appReady = true;
}

// Memuat riwayat pesanan milik pelanggan yang sedang login.
async function loadOrders() {
    const data = await api('orders');
    orders = data.orders.map(mapOrder);
    ordersLoaded = true;
}

// Memuat seluruh data operasional yang dibutuhkan halaman admin.
async function loadAdminData() {
    const data = await api('admin-data');
    const legacyExpenseMeasurements = load('mockExpenseStockWeights', {});
    orders = data.orders.map(mapOrder);
    products = data.products.map(mapProduct);
    popularProducts = (data.popular_products || []).map(mapPopularProduct);
    cats = data.categories.map(value => ({ id: Number(value.id), kode: value.code, nama: value.name }));
    outs = data.expenses.map(value => ({
        id: Number(value.id),
        batchId: Number(value.batch_id),
        orderId: value.order_id === null ? null : Number(value.order_id),
        type: value.type || 'Bahan Baku',
        isBatchPurchase: Boolean(value.batch_purchase),
        bulan: value.expense_date.slice(0, 7),
        tanggal: value.expense_date,
        ingredientId: Number(value.ingredient_id || 0),
        keterangan: value.description,
        jumlah: Number(value.amount),
        quantity:
            value.quantity !== null && value.quantity !== undefined
                ? Number(value.quantity)
                : Number(legacyExpenseMeasurements[value.id]?.quantity || 0) || null,
        unit:
            value.unit ||
            (BAHAN_UNITS.includes(legacyExpenseMeasurements[value.id]?.unit)
                ? legacyExpenseMeasurements[value.id].unit
                : ''),
    }));
    ingredients = data.ingredients.map(value => {
        const id = Number(value.id);
        const unit = BAHAN_UNITS.includes(value.unit) ? value.unit : 'gram';
        const stockQuantity = Number(value.stock_quantity ?? 0);
        return {
            id,
            name: value.name,
            stockQuantity,
            unit,
            available: stockQuantity > 0,
        };
    });
    recipes = (data.recipes || []).map(value => ({
        id: Number(value.id),
        productId: Number(value.product_id),
        productName: value.product_name,
        yieldCount: Number(value.yield_count),
        isDummy: Boolean(value.is_dummy),
        ingredients: (value.ingredients || []).map(item => ({
            ingredientId: Number(item.ingredient_id),
            ingredientName: item.ingredient_name,
            unit: item.unit || '',
            quantity: Number(item.quantity),
            batchCost: Number(item.batch_cost),
        })),
    }));
    batches = data.batches.map(value => ({
        id: Number(value.id),
        nama: value.name,
        mulai: value.start_date,
        selesai: value.end_date,
        status: value.status,
        materialsPurchasedAt: value.materials_purchased_at || '',
        inventoryProcessedAt: value.inventory_processed_at || '',
    }));
    const today = new Date().toLocaleDateString('sv-SE');
    const currentBatch = data.batches.find(
        batch => batch.status === 'dibuka' && batch.start_date <= today && batch.end_date >= today,
    );
    activeBatch = currentBatch
        ? {
              id: Number(currentBatch.id),
              name: currentBatch.name,
              startDate: currentBatch.start_date,
              endDate: currentBatch.end_date,
          }
        : null;
    batchProductRecap = data.batch_product_recap.map(value => ({
        batchId: Number(value.batch_id),
        productId: Number(value.product_id),
        nama: value.product_name,
        jumlah: Number(value.quantity),
    }));
    batchMaterialRecap = (data.batch_material_recap || []).map(value => ({
        batchId: Number(value.batch_id),
        ingredientId: Number(value.ingredient_id),
        requiredQuantity: Number(value.required_quantity),
        stockUsed: Number(value.stock_used),
        purchaseQuantity: Number(value.purchase_quantity),
        unitCost: Number(value.unit_cost),
        purchaseCost: Number(value.purchase_cost),
        unit: value.unit,
    }));
    syncAdminNotifications(data);
    adminDataLoaded = true;
}

// ============================================================
