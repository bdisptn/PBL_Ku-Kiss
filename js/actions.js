// 5. AKSI DAN FORM (tambah, edit, hapus, login, checkout, profil)
// ============================================================

// Modal umum dan helper formulir yang dipakai oleh berbagai fitur.
function modal(t, b, ok, confirmLabel = 'Simpan') {
    $('#mt').textContent = t;
    $('#mb').innerHTML = b;
    $('#mok').style.display = ok ? '' : 'none';
    $('#mok').textContent = confirmLabel;
    $('#mok').onclick = async () => {
        const button = $('#mok');
        button.disabled = true;
        try {
            if (ok && (await ok()) === false) return;
            bootstrap.Modal.getInstance($('#m')).hide();
            await render();
        } catch (error) {
            flash(error.message);
        } finally {
            button.disabled = false;
        }
    };
    bootstrap.Modal.getOrCreateInstance($('#m')).show();
}

const fld = (id, l, v = '', t = 'text') =>
    `<label class="small mt-2">${l}</label><input id="${id}" type="${t}" class="form-control" value="${v}">`;

const val = id => $('#' + id).value;

// Keranjang menyimpan pilihan lokal; checkout mengirim item dan bukti bayar ke API.
function add(id, buy) {
    const c = cart.find(x => x.id == id);
    c ? c.qty++ : cart.push({ id, qty: 1, pick: true });
    save('cart', cart);
    flash('Ditambahkan ke keranjang');
    if (buy) location.hash = '#/keranjang';
}

function qty(id, d) {
    const c = cart.find(x => x.id == id);
    c.qty += d;
    if (c.qty < 1) cart = cart.filter(x => x.id != id);
    save('cart', cart);
    render();
}

function pick(id, v) {
    cart.find(x => x.id == id).pick = v;
    save('cart', cart);
    render();
}

const sub = () => cart.filter(c => c.pick).reduce((s, c) => s + prod(c.id).harga * c.qty, 0);

function toCheckout() {
    if (!cart.some(c => c.pick)) return flash('Pilih produk dulu');
    if (!user) {
        flash('Silakan masuk dulu');
        return (location.hash = '#/login');
    }
    location.hash = '#/checkout';
}

async function order() {
    const items = cart.filter(item => item.pick);
    const proofInput = $('#bk');
    if (!items.length) return flash('Pilih produk terlebih dahulu.');
    if (!proofInput?.files?.length) return flash('Unggah bukti pembayaran terlebih dahulu.');
    const selectedArea = deliveryAreas.find(area => String(area.id) === String(deliveryArea));
    if (mode === 'Pengantaran' && !selectedArea) return flash('Pilih wilayah pengantaran yang tersedia.');
    const streetAddress = mode === 'Pengantaran' ? deliveryAddress.trim() : '';
    if (mode === 'Pengantaran' && !streetAddress) return flash('Alamat pengantaran wajib diisi.');
    if (streetAddress.length > 900) return flash('Alamat pengantaran terlalu panjang.');
    const button = $('button[onclick="order()"]');
    if (button?.disabled) return;
    if (button) button.disabled = true;
    const form = new FormData();
    form.set('items', JSON.stringify(items.map(item => ({ id: item.id, quantity: item.qty }))));
    form.set('mode', mode === 'Pengantaran' ? 'delivery' : 'pickup');
    form.set('district_id', mode === 'Pengantaran' ? selectedArea.id : '');
    form.set('address', mode === 'Pengantaran' ? streetAddress : '');
    form.set('proof', proofInput.files[0]);
    try {
        const result = await api('order-create', { method: 'POST', body: form });
        cart = cart.filter(item => !item.pick);
        save('cart', cart);
        deliveryArea = '';
        deliveryAddress = '';
        bukti = false;
        ordersLoaded = false;
        customerNotificationItems = [];
        customerNotificationsLoaded = false;
        customerNotificationsRequest = null;
        adminDataLoaded = false;
        flash(result.message);
        location.hash = '#/pesanan/' + result.order_id;
    } catch (error) {
        flash(error.message);
        if (button) button.disabled = false;
    }
}

// Feedback pelanggan: validasi lampiran, simpan draft sementara, lalu kirim ke API.
const CUSTOMER_FEEDBACK_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const CUSTOMER_FEEDBACK_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];

function previewCustomerFeedbackMedia(event) {
    const input = event.target;
    const file = input.files[0];
    if (!file) return;
    const isImage = CUSTOMER_FEEDBACK_IMAGE_TYPES.includes(file.type);
    const isVideo = CUSTOMER_FEEDBACK_VIDEO_TYPES.includes(file.type);
    const maxSize = isVideo ? 2 * 1024 * 1024 : 1024 * 1024;
    if ((!isImage && !isVideo) || file.size > maxSize) {
        input.value = '';
        return flash('Pilih foto JPG/PNG/WebP (maks. 1 MB) atau video MP4/WebM/MOV (maks. 2 MB).');
    }
    const reader = new FileReader();
    reader.onload = () => {
        if (isVideo) {
            const preview = $('#' + input.id.replace('feedbackMedia-', 'feedbackMediaVideo-'));
            preview.src = reader.result;
            preview.hidden = false;
            preview.load();
            preview.load();
            const image = $('#' + input.id.replace('feedbackMedia-', 'feedbackMediaImage-'));
            image.hidden = true;
            image.removeAttribute('src');
        } else {
            const preview = $('#' + input.id.replace('feedbackMedia-', 'feedbackMediaImage-'));
            preview.src = reader.result;
            preview.hidden = false;
            const video = $('#' + input.id.replace('feedbackMedia-', 'feedbackMediaVideo-'));
            video.hidden = true;
            video.removeAttribute('src');
            video.load();
        }
    };
    reader.onerror = () => flash('File gagal dibaca. Coba pilih file lain.');
    reader.readAsDataURL(file);
}

async function saveCustomerFeedback(event, orderId) {
    event.preventDefault();
    const form = event.currentTarget;
    const comment = form.querySelector('textarea').value.trim();
    if (!comment) return flash('Tulis komentar terlebih dahulu.');
    const button = form.querySelector('[type="submit"]');
    const mediaInput = form.querySelector('input[type="file"]');
    if (button) button.disabled = true;
    try {
        const file = mediaInput.files[0];
        if (file) {
            const isImage = CUSTOMER_FEEDBACK_IMAGE_TYPES.includes(file.type);
            const isVideo = CUSTOMER_FEEDBACK_VIDEO_TYPES.includes(file.type);
            const maxSize = isVideo ? 2 * 1024 * 1024 : 1024 * 1024;
            if ((!isImage && !isVideo) || file.size > maxSize) {
                return flash('Pilih foto JPG/PNG/WebP (maks. 1 MB) atau video MP4/WebM/MOV (maks. 2 MB).');
            }
        }
        const body = new FormData();
        body.set('order_id', orderId);
        body.set('message', comment);
        if (file) body.set('attachment', file);
        const result = await api('feedback-create', { method: 'POST', body });
        delete customerFeedbackDrafts[orderId];
        let draftCleanupFailed = false;
        try {
            save('customerFeedbackDrafts', customerFeedbackDrafts);
        } catch (storageError) {
            draftCleanupFailed = true;
        }
        form.reset();
        form.querySelector('textarea').value = '';
        form.querySelectorAll('.customer-feedback-preview').forEach(preview => {
            preview.hidden = true;
            preview.removeAttribute('src');
            if (preview.tagName === 'VIDEO') preview.load();
        });
        flash(
            draftCleanupFailed
                ? 'Feedback terkirim, tetapi draf lama di browser tidak dapat dibersihkan.'
                : result.message || 'Feedback berhasil dikirim ke admin.',
        );
    } catch (error) {
        flash(error.message);
    } finally {
        if (button) button.disabled = false;
    }
}

async function saveFeedback(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const message = $('#feedbackMessage').value.trim();
    const orderId = $('#feedbackOrder').value;
    if (!message) return flash('Tulis kritik, saran, atau masukan terlebih dahulu.');
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    try {
        const result = await api('feedback-create', {
            method: 'POST',
            body: { message, order_id: orderId || null },
        });
        form.reset();
        flash(result.message || 'Feedback berhasil dikirim ke admin.');
    } catch (error) {
        flash(error.message);
    } finally {
        button.disabled = false;
    }
}

// Pembatalan memeriksa batas waktu dan alasan terlebih dahulu. Jika pesanan sudah
// lunas, backend otomatis mencatat refund yang kemudian diselesaikan admin manual.
async function cancelCustomerOrder(id) {
    const order = orders.find(item => item.id === Number(id));
    if (!order) return flash('Pesanan tidak ditemukan.');
    const eligibility = orderCancellationEligibility(order);
    if (!eligibility.available)
        return flash('Tanggal pengantaran atau pengambilan belum tersedia. Hubungi admin untuk bantuan.');
    if (!eligibility.allowed)
        return flash(`Pesanan hanya dapat dibatalkan sampai H-3 (${formatDateTime(eligibility.deadline)}).`);
    const paidNotice =
        order.payment_status === 'Lunas'
            ? '<div class="alert alert-warning py-2 mt-3 mb-0">Pembayaran sudah lunas. Jika pesanan dibatalkan, refund akan otomatis tercatat dan diproses admin secara manual.</div>'
            : '';
    modal(
        'Alasan Pembatalan Pesanan',
        `<p>Pesanan #${order.id}. Pilih alasan pembatalan agar admin dapat menindaklanjuti.</p>
     <label for="orderCancelReason" class="form-label">Alasan pembatalan <span class="text-danger">*</span></label>
     <select id="orderCancelReason" class="form-select" onchange="$('#orderCancelCustomReason').hidden=this.value!=='__custom__'">
       <option value="">Pilih alasan</option>
       <option value="Pesanan dibuat secara tidak sengaja">Pesanan dibuat secara tidak sengaja</option>
       <option value="Salah memilih produk atau jumlah">Salah memilih produk atau jumlah</option>
       <option value="Alamat atau wilayah pengantaran tidak sesuai">Alamat atau wilayah pengantaran tidak sesuai</option>
       <option value="Jadwal pengantaran atau pengambilan tidak sesuai">Jadwal pengantaran atau pengambilan tidak sesuai</option>
       <option value="Pesanan terlalu lama diproses">Pesanan terlalu lama diproses</option>
       <option value="Ingin mengubah pesanan">Ingin mengubah pesanan</option>
       <option value="__custom__">Alasan lainnya</option>
     </select>
     <textarea id="orderCancelCustomReason" class="form-control mt-2" rows="3" maxlength="300" placeholder="Tuliskan alasan pembatalan..." hidden></textarea>
     ${paidNotice}`,
        async () => {
            const selectedReason = val('orderCancelReason');
            const reason = selectedReason === '__custom__' ? val('orderCancelCustomReason').trim() : selectedReason;
            if (!reason) {
                flash('Pilih atau tuliskan alasan pembatalan terlebih dahulu.');
                return false;
            }
            const result = await api('order-cancel', { method: 'POST', body: { id: order.id, reason } });
            ordersLoaded = false;
            await loadOrders();
            flash(result.message || 'Pesanan berhasil dibatalkan.');
            await render();
        },
        'Batalkan Pesanan',
    );
}

// Autentikasi mengelola login, pendaftaran, dan keluar serta menyegarkan state sesi.
async function doLogin(event) {
    event.preventDefault();
    const button = event.currentTarget.querySelector('[type=submit]');
    button.disabled = true;
    try {
        const result = await api('login', { method: 'POST', body: { email: val('em'), password: val('pw') } });
        csrf = result.csrf;
        user = mapUser(result.user);
        customerNotificationItems = [];
        customerNotificationsLoaded = false;
        customerNotificationsRequest = null;
        adminDataLoaded = false;
        ordersLoaded = false;
        location.hash = user.role === 'admin' ? '#/admin/dashboard' : '#/';
        if (location.hash === (user.role === 'admin' ? '#/admin/dashboard' : '#/')) await render();
    } catch (error) {
        flash(error.message);
        button.disabled = false;
    }
}

async function doRegister(event) {
    event.preventDefault();
    const button = event.currentTarget.querySelector('[type=submit]');
    button.disabled = true;
    try {
        const result = await api('register', {
            method: 'POST',
            body: {
                name: val('regNama'),
                email: val('regEmail'),
                password: val('regPw'),
                phone: val('regPhone'),
            },
        });
        user = mapUser(result.user);
        csrf = result.csrf;
        customerNotificationItems = [];
        customerNotificationsLoaded = false;
        customerNotificationsRequest = null;
        ordersLoaded = false;
        flash('Pendaftaran berhasil.');
        location.hash = '#/';
    } catch (error) {
        flash(error.message);
        button.disabled = false;
    }
}

async function logout() {
    try {
        await api('logout', { method: 'POST', body: {} });
        csrf = '';
        user = null;
        orders = [];
        customerNotificationItems = [];
        customerNotificationsLoaded = false;
        customerNotificationsRequest = null;
        adminDataLoaded = false;
        ordersLoaded = false;
        await loadBootstrap();
        location.hash = '#/';
        await render();
    } catch (error) {
        flash(error.message);
    }
}

// Profil dan pembayaran pelanggan
function showQris() {
    modal(
        'Kode QRIS',
        '<div class="qris-modal-content"><img src="img/qris.png" alt="Kode QRIS KU-KISS"><p class="text-muted small mb-0 mt-2">Pindai kode QRIS menggunakan aplikasi pembayaran Anda.</p></div>',
    );
}

// Profil pelanggan mencakup data kontak, foto, dan penggantian password.
function editProfileField(field) {
    const input = $('#profile' + field);
    const value = $('#profile' + field + 'Value');
    const button = document.querySelector(`.profile-edit-button[onclick="editProfileField('${field}')"]`);
    if (!input) return;
    input.hidden = false;
    if (value) value.hidden = true;
    if (button) button.hidden = true;
    const saveButton = $('#profileSaveButton');
    if (saveButton) saveButton.hidden = false;
    input.focus();
}

async function saveProfile(event) {
    event.preventDefault();
    const button = $('#profileSaveButton');
    button.disabled = true;
    try {
        const form = new FormData();
        form.set('name', $('#profileNama').value.trim());
        form.set('phone', $('#profileTelepon').value.trim());
        const result = await api('profile-save', { method: 'POST', body: form });
        user = mapUser(result.user);
        flash(result.message);
        await render();
    } catch (error) {
        flash(error.message);
        button.disabled = false;
    }
}

async function saveProfilePhoto(event) {
    const file = event.target.files[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
        event.target.value = '';
        return flash('Pilih gambar JPG, PNG, atau WebP dengan ukuran maksimal 8 MB.');
    }
    const form = new FormData();
    form.set('name', user.nama);
    form.set('phone', user.telepon);
    form.set('photo', file);
    try {
        const result = await api('profile-save', { method: 'POST', body: form });
        user = mapUser(result.user);
        flash(result.message);
        await render();
    } catch (error) {
        flash(error.message);
    }
}

async function removeProfilePhoto() {
    try {
        const result = await api('profile-photo-delete', { method: 'POST', body: {} });
        user = mapUser(result.user);
        flash(result.message);
        await render();
    } catch (error) {
        flash(error.message);
    }
}

function changePasswordDialog() {
    modal(
        'Ubah Password',
        fld('currentPassword', 'Password saat ini', '', 'password') +
            fld('newPassword', 'Password baru (minimal 10 karakter)', '', 'password') +
            fld('confirmPassword', 'Ulangi password baru', '', 'password'),
        async () => {
            const nextPassword = val('newPassword');
            if (nextPassword !== val('confirmPassword')) {
                flash('Konfirmasi password baru tidak sama.');
                return false;
            }
            const result = await api('password-change', {
                method: 'POST',
                body: {
                    current_password: val('currentPassword'),
                    new_password: nextPassword,
                },
            });
            csrf = result.csrf;
            flash(result.message);
        },
    );
}

// Pengelolaan data admin
async function del(kind, id) {
    if (!confirm('Hapus data ini?')) return;
    const actions = { products: 'product-delete', outs: 'expense-delete' };
    try {
        await api(actions[kind], { method: 'POST', body: { id } });
        adminDataLoaded = false;
        await loadAdminData();
        await render();
    } catch (error) {
        flash(error.message);
    }
}

// Produk
function prodForm(id) {
    const p = id ? prod(id) : { kode: '', nama: '', desc: '', category_id: cats[0]?.id || '', harga: '', img: '' };
    const categoryOptions = cats
        .map(
            category =>
                `<option value="${category.id}" ${Number(p.category_id) === category.id ? 'selected' : ''}>${category.nama}</option>`,
        )
        .join('');
    modal(
        id ? 'Edit Produk' : 'Tambah Produk',
        fld('f1', 'Kode Produk', p.kode) +
            fld('f2', 'Nama Produk', p.nama) +
            fld('f3', 'Deskripsi', p.desc) +
            fld('f4', 'Harga', p.harga, 'number') +
            `<label for="fCategory" class="small mt-2">Kategori</label><select id="fCategory" class="form-select" required>${categoryOptions}</select>
    <label for="f6" class="small mt-2">Foto Produk</label><input id="f6" type="file" class="form-control" accept="image/jpeg,image/png,image/webp" onchange="previewProductPhoto(event)">
    <small id="productPhotoStatus" class="form-text">JPG, PNG, atau WebP (maks. 8 MB).</small>
    <div><img id="productPhotoPreview" src="${productImage(p.img)}" alt="Pratinjau foto produk" class="mt-2" style="width:90px;height:90px;object-fit:cover" ${p.img ? '' : 'hidden'}></div>`,
        async () => {
            const form = new FormData();
            form.set('id', id || 0);
            form.set('code', val('f1'));
            form.set('name', val('f2'));
            form.set('description', val('f3'));
            form.set('price', val('f4'));
            form.set('category_id', val('fCategory'));
            if ($('#f6').files[0]) form.set('image', $('#f6').files[0]);
            await api('product-save', { method: 'POST', body: form });
            adminDataLoaded = false;
            await loadAdminData();
        },
    );
}

function previewProductPhoto(event) {
    const input = event.target;
    const file = input.files[0];
    const status = $('#productPhotoStatus');
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        input.value = '';
        status.textContent = 'Pilih foto berformat JPG, PNG, atau WebP.';
        flash('Format foto tidak didukung.');
        return;
    }
    if (file.size > 8 * 1024 * 1024) {
        input.value = '';
        status.textContent = 'Ukuran foto maksimal 8 MB.';
        flash('Ukuran foto maksimal 8 MB.');
        return;
    }
    const preview = $('#productPhotoPreview');
    preview.src = URL.createObjectURL(file);
    preview.hidden = false;
    status.textContent = 'Foto siap diunggah.';
}

// Batch PO
function batchForm() {
    const dateInput = date => {
        const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
        return localDate.toISOString().slice(0, 10);
    };
    const today = dateInput(new Date());
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + 30);
    modal(
        'Buat Batch PO',
        `<label for="batchName" class="small mt-2">Nama Batch</label><input id="batchName" type="text" maxlength="100" class="form-control" required>
     <label for="batchStart" class="small mt-2">Tanggal Buka</label><input id="batchStart" type="date" min="${today}" value="${today}" class="form-control" required>
     <label for="batchEnd" class="small mt-2">Tanggal Tutup</label><input id="batchEnd" type="date" min="${today}" value="${dateInput(endDate)}" class="form-control" required>`,
        async () => {
            const name = val('batchName').trim();
            const startDate = val('batchStart');
            const endDateValue = val('batchEnd');
            if (!name || !startDate || !endDateValue) {
                flash('Nama dan tanggal batch wajib diisi.');
                return false;
            }
            if (startDate < today || endDateValue < startDate) {
                flash('Tanggal buka tidak boleh sebelum hari ini dan tanggal tutup tidak boleh sebelum tanggal buka.');
                return false;
            }
            const result = await api('batch-create', {
                method: 'POST',
                body: {
                    name,
                    start_date: startDate,
                    end_date: endDateValue,
                },
            });
            flash(result.message);
            adminDataLoaded = false;
            await loadAdminData();
        },
    );
}

async function closeBatch(id) {
    const batch = batches.find(value => value.id === id);
    if (
        !batch ||
        !confirm(`Tutup batch "${batch.nama}"? Pelanggan tidak dapat membuat pesanan baru melalui batch ini.`)
    )
        return;
    try {
        const result = await api('batch-close', { method: 'POST', body: { id } });
        flash(result.message);
        adminDataLoaded = false;
        await loadAdminData();
        await render();
    } catch (error) {
        flash(error.message);
    }
}

// Pengeluaran
function outForm(id) {
    const expense = outs.find(value => value.id === id);
    if (!ingredients.length) {
        modal(
            'Pengeluaran belum dapat dicatat',
            '<div class="alert alert-warning mb-2">Tambahkan bahan baku terlebih dahulu. Pengeluaran hanya dapat dikaitkan dengan bahan yang terdaftar.</div><a href="#/admin/bahan" class="btn btn-outline-maroon btn-sm">Buka menu Bahan Baku</a>',
        );
        return;
    }
    const selectedIngredient = expense ? ingredients.find(ingredient => ingredient.id === expense.ingredientId) : null;
    const ingredientOptions = ingredients
        .map(
            ingredient =>
                `<option value="${ingredient.id}" ${selectedIngredient?.id === ingredient.id ? 'selected' : ''}>${escapeHTML(ingredient.name)}</option>`,
        )
        .join('');
    modal(
        expense ? 'Edit Pengeluaran' : 'Tambah Pengeluaran',
        `${expense && !selectedIngredient ? '<div class="alert alert-warning py-2">Bahan dari catatan lama tidak ada di daftar bahan baku. Pilih bahan yang terdaftar untuk melanjutkan.</div>' : ''}
    <label for="expenseDate" class="small mt-2">Tanggal</label><input id="expenseDate" type="date" class="form-control" value="${escapeHTML(expense?.tanggal || new Date().toLocaleDateString('sv-SE'))}" required>
    <label for="expenseIngredient" class="small mt-2">Bahan baku</label><select id="expenseIngredient" class="form-select" required><option value="">Pilih bahan baku</option>${ingredientOptions}</select>
    ${fld('expenseAmount', 'Jumlah pengeluaran (Rp)', expense?.jumlah || '', 'number')}`,
        async () => {
            const date = val('expenseDate');
            const ingredientId = Number(val('expenseIngredient'));
            const ingredient = ingredients.find(value => value.id === ingredientId);
            const amountValue = val('expenseAmount').trim();
            const amount = Number(amountValue);
            if (!date || !ingredient || !amountValue || !Number.isFinite(amount) || amount < 1) {
                flash('Tanggal, bahan baku terdaftar, dan jumlah pengeluaran wajib diisi dengan benar.');
                return false;
            }
            await api('expense-save', {
                method: 'POST',
                body: {
                    id: expense?.id || 0,
                    expense_date: date,
                    ingredient_id: ingredient.id,
                    amount,
                },
            });
            adminDataLoaded = false;
            await loadAdminData();
        },
    );
}

// Admin memverifikasi pembayaran, menyelesaikan refund manual, dan mengelola
// bukti bayar/bukti pengantaran untuk memastikan status pesanan akurat.
function showProof(id) {
    modal(
        'Bukti Pembayaran',
        `<div class="text-center"><img src="${API_URL}?action=proof&id=${encodeURIComponent(id)}" alt="Bukti pembayaran pesanan ${id}" class="img-fluid rounded"></div>`,
    );
}

async function orderPayment(id, decision) {
    if (decision === 'reject') {
        modal(
            'Tolak Pembayaran',
            `<p class="mb-2">Pilih atau tuliskan alasan penolakan. Alasan akan tersimpan dan terlihat oleh pelanggan.</p>
       <label for="paymentRejectReason" class="form-label small">Alasan penolakan</label>
       <select id="paymentRejectReason" class="form-select" onchange="$('#paymentRejectCustom').hidden=this.value!=='__custom__'">
         <option value="Rekening tidak ditemukan.">Rekening tidak ditemukan</option>
         <option value="Bukti pembayaran tidak sesuai.">Bukti pembayaran tidak sesuai</option>
         <option value="Jumlah pembayaran tidak sesuai.">Jumlah pembayaran tidak sesuai</option>
         <option value="__custom__">Alasan lainnya</option>
       </select>
       <textarea id="paymentRejectCustom" class="form-control mt-2" rows="3" maxlength="300" placeholder="Tuliskan alasan penolakan..." hidden></textarea>
       <small class="form-text text-muted">Alasan penolakan disimpan pada pesanan.</small>`,
            async () => {
                const selectedReason = val('paymentRejectReason');
                const reason = selectedReason === '__custom__' ? val('paymentRejectCustom').trim() : selectedReason;
                if (!reason) {
                    flash('Alasan penolakan wajib diisi.');
                    return false;
                }
                const result = await api('order-payment', { method: 'POST', body: { id, decision, reason } });
                flash(result.message);
                adminDataLoaded = false;
                await loadAdminData();
            },
        );
        return;
    }
    try {
        const result = await api('order-payment', { method: 'POST', body: { id, decision } });
        flash(result.message);
        adminDataLoaded = false;
        await loadAdminData();
        await render();
    } catch (error) {
        flash(error.message);
    }
}

async function completeOrderRefund(id) {
    const order = orders.find(item => item.id === Number(id));
    if (!order || order.refund_status !== 'Menunggu') return flash('Refund tidak sedang menunggu diproses.');
    if (
        !confirm(
            `Pastikan dana refund pesanan #${id} sebesar ${rp(order.total)} sudah benar-benar dikembalikan. Tandai refund selesai?`,
        )
    )
        return;
    try {
        const result = await api('refund-complete', { method: 'POST', body: { id } });
        flash(result.message);
        adminDataLoaded = false;
        await loadAdminData();
        await render();
    } catch (error) {
        flash(error.message);
    }
}

function showPaymentReason(id) {
    const reason = orders.find(order => order.id === id)?.payment_reason;
    if (!reason) return flash('Alasan penolakan belum tersedia pada data pesanan.');
    modal(
        'Pembayaran ditolak',
        `<div class="order-reason-card order-reason-card--rejected"><span class="badge text-bg-danger mb-2"><i class="bi bi-exclamation-circle me-1"></i>Perlu ditindaklanjuti</span><strong class="d-block mb-1">Alasan penolakan</strong><p>${escapeHTML(reason)}</p></div>
     <small class="text-muted d-block mt-2">Alasan ini berasal dari catatan pembayaran pesanan.</small>`,
    );
}

function uploadOrderEvidence(id, stage) {
    const labels = { before: 'Sebelum dikirim', after: 'Setelah selesai dikirim' };
    const order = orders.find(item => item.id === id);
    if (!order || !labels[stage]) return flash('Pesanan atau tahap bukti tidak valid.');
    modal(
        `Bukti ${labels[stage]}`,
        `<p>Pesanan #${id} · ${labels[stage]}</p>
     <label for="orderEvidenceFile" class="form-label small">Pilih foto bukti (JPG, PNG, WebP; maks. 1 MB)</label>
     <input id="orderEvidenceFile" type="file" class="form-control" accept="image/jpeg,image/png,image/webp">
     <small class="form-text text-muted">Foto yang berhasil diunggah akan ditampilkan pada detail pesanan pelanggan.</small>`,
        async () => {
            const file = $('#orderEvidenceFile').files[0];
            if (!file) {
                flash('Pilih foto bukti terlebih dahulu.');
                return false;
            }
            if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 1024 * 1024) {
                flash('Pilih foto JPG, PNG, atau WebP dengan ukuran maksimal 1 MB.');
                return false;
            }
            const form = new FormData();
            form.set('order_id', id);
            form.set('stage', stage);
            form.set('image', file);
            const result = await api('order-evidence-save', { method: 'POST', body: form });
            flash(result.message || 'Bukti foto berhasil diunggah.');
            adminDataLoaded = false;
            await loadAdminData();
        },
    );
}

function viewOrderEvidence(id, stage) {
    const order = orders.find(item => item.id === id);
    const imagePath = stage === 'before' ? order?.evidence_before_path : order?.evidence_after_path;
    if (!imagePath) {
        return flash('Foto bukti tidak tersedia atau formatnya tidak valid.');
    }
    const title = stage === 'before' ? 'Bukti sebelum dikirim' : 'Bukti setelah selesai dikirim';
    const imageUrl = `${API_URL}?action=order-evidence&id=${encodeURIComponent(id)}&stage=${encodeURIComponent(stage)}`;
    modal(
        title,
        `<div class="text-center"><img src="${imageUrl}" alt="${title} pesanan ${id}" class="img-fluid rounded order-evidence-preview"></div>`,
    );
}

// Bahan baku dikelola sebagai daftar ketersediaan yang dipakai saat mencatat biaya.
function ingredientForm(id) {
    const ingredient = id ? ingredients.find(item => item.id === id) : null;
    if (id && !ingredient) return flash('Bahan baku tidak ditemukan.');
    const isAvailable = ingredient ? ingredientStatus(ingredient) === 'tersedia' : true;
    modal(
        ingredient ? 'Edit Bahan Baku' : 'Tambah Bahan Baku',
        fld('ingredientName', 'Nama bahan baku', ingredient?.name || '') +
            `<label for="ingredientAvailability" class="form-label small mt-2">Ketersediaan</label>
     <select id="ingredientAvailability" class="form-select">
       <option value="true" ${isAvailable ? 'selected' : ''}>Tersedia</option>
       <option value="false" ${!isAvailable ? 'selected' : ''}>Tidak tersedia</option>
     </select>`,
        async () => {
            const name = val('ingredientName').trim();
            const availabilityValue = val('ingredientAvailability');
            if (!name || !['true', 'false'].includes(availabilityValue)) {
                flash('Isi nama bahan baku dan pilih ketersediaannya.');
                return false;
            }
            if (
                ingredients.some(item => item.id !== ingredient?.id && item.name.toLowerCase() === name.toLowerCase())
            ) {
                flash('Bahan baku dengan nama tersebut sudah ada.');
                return false;
            }
            const result = await api('ingredient-save', {
                method: 'POST',
                body: { id: ingredient?.id || 0, name, available: availabilityValue === 'true' },
            });
            adminDataLoaded = false;
            await loadAdminData();
            flash(result.message);
        },
    );
}

async function deleteIngredient(id) {
    const ingredient = ingredients.find(item => item.id === id);
    if (!ingredient || !confirm(`Hapus bahan baku "${ingredient.name}"?`)) return;
    try {
        const result = await api('ingredient-delete', { method: 'POST', body: { id } });
        adminDataLoaded = false;
        await loadAdminData();
        flash(result.message);
        await render();
    } catch (error) {
        flash(error.message);
    }
}

// Status proses pesanan bergerak berurutan setelah pembayaran diverifikasi lunas.
async function nextStatus(id) {
    const order = orders.find(value => value.id === id);
    if (!order) return flash('Pesanan tidak ditemukan.');
    const next = ST[ST.indexOf(order.status) + 1];
    if (!next) return;
    try {
        const result = await api('order-status', { method: 'POST', body: { id, status: next } });
        flash(result.message);
        adminDataLoaded = false;
        await loadAdminData();
        await render();
    } catch (error) {
        flash(error.message);
    }
}

// Grafik dashboard menampilkan tren tahunan dan rincian per batch pada bulan terpilih.
let chartDashboard = null;
let dashboardChartMonth = '';

function setDashboardChartMonth(month) {
    dashboardChartMonth = month;
    chart();
}

function chart() {
    const canvas = $('#ch');
    if (!canvas) {
        if (chartDashboard) {
            chartDashboard.destroy();
            chartDashboard = null;
        }
        return;
    }
    if (chartDashboard) chartDashboard.destroy();
    const monthSelector = $('#dashboardChartMonth');
    if (monthSelector) {
        monthSelector.value = dashboardChartMonth;
        if (monthSelector.value !== dashboardChartMonth) dashboardChartMonth = monthSelector.value;
    }
    const selectedMonth = dashboardChartMonth;
    const summary = $('#dashboardChartSummary');
    const caption = $('#dashboardChartCaption');
    const selectedMonthLabel = selectedMonth
        ? `${BULAN[Number(selectedMonth.slice(5, 7)) - 1]} ${selectedMonth.slice(0, 4)}`
        : '';
    const compactRupiah = value => {
        const amount = Number(value) || 0;
        const absoluteAmount = Math.abs(amount);
        const format = number => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(number);
        if (absoluteAmount >= 1_000_000_000) return `Rp ${format(amount / 1_000_000_000)} M`;
        if (absoluteAmount >= 1_000_000) return `Rp ${format(amount / 1_000_000)} jt`;
        if (absoluteAmount >= 1_000) return `Rp ${format(amount / 1_000)} rb`;
        return `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(amount)}`;
    };
    let type = 'line';
    let labels;
    let datasets;
    if (selectedMonth) {
        const monthBatches = batches
            .filter(batch => batch.mulai.slice(0, 7) === selectedMonth)
            .sort((a, b) => a.mulai.localeCompare(b.mulai) || a.id - b.id);
        const incomeByBatch = monthBatches.map(batch => paidOrderIncome(batchOrders(batch)));
        const expensesByBatch = monthBatches.map(batch =>
            outs
                .filter(expense => expense.batchId === batch.id)
                .reduce((total, expense) => total + expense.jumlah, 0),
        );
        const profitByBatch = incomeByBatch.map((income, index) => income - expensesByBatch[index]);
        const incomeTotal = incomeByBatch.reduce((total, value) => total + value, 0);
        const expensesTotal = expensesByBatch.reduce((total, value) => total + value, 0);
        const profitTotal = incomeTotal - expensesTotal;
        labels = monthBatches.map(batch => batch.nama);
        if (summary) {
            summary.hidden = false;
            $('#dashboardChartIncome').textContent = rp(incomeTotal);
            $('#dashboardChartExpenses').textContent = rp(expensesTotal);
            $('#dashboardChartProfit').textContent = rp(profitTotal);
            $('#dashboardChartProfit').classList.toggle('text-danger', profitTotal < 0);
        }
        if (caption) {
            caption.textContent = monthBatches.length
                ? `Pemasukan, pengeluaran, dan laba/rugi per batch yang dibuka pada ${selectedMonthLabel}.`
                : `Tidak ada batch yang dibuka pada ${selectedMonthLabel}.`;
        }
        datasets = [
            {
                label: 'Pemasukan',
                data: incomeByBatch,
                borderColor: '#00a884',
                pointBackgroundColor: '#00a884',
                pointRadius: incomeByBatch.map(value => (value === 0 ? 0 : 3)),
                pointHoverRadius: 6,
                pointHitRadius: 8,
                borderWidth: 2,
                fill: false,
                tension: 0.4,
            },
            {
                label: 'Pengeluaran',
                data: expensesByBatch,
                borderColor: '#e15b64',
                pointBackgroundColor: '#e15b64',
                pointRadius: expensesByBatch.map(value => (value === 0 ? 0 : 3)),
                pointHoverRadius: 6,
                pointHitRadius: 8,
                borderWidth: 2,
                fill: false,
                tension: 0.4,
            },
            {
                label: 'Laba/rugi',
                data: profitByBatch,
                borderColor: '#6b2a2c',
                segment: {
                    borderColor: context => (context.p1.parsed.y < 0 ? '#dc3545' : '#6b2a2c'),
                },
                pointBackgroundColor: profitByBatch.map(value => (value < 0 ? '#dc3545' : '#6b2a2c')),
                pointRadius: profitByBatch.map(value => (value === 0 ? 0 : 4)),
                pointHoverRadius: 6,
                pointHitRadius: 8,
                borderWidth: 3,
                backgroundColor: 'rgba(107,42,44,.08)',
                fill: true,
                tension: 0.4,
            },
        ];
    } else {
        if (summary) summary.hidden = true;
        if (caption) caption.textContent = 'Laba/rugi bersih per bulan pada tahun berjalan.';
        const year = Number(YM.slice(0, 4));
        const values = BULAN.map((_, index) => {
            const month = `${year}-${String(index + 1).padStart(2, '0')}`;
            return incomeForMonth(month) - expensesForMonth(month);
        });
        labels = BULAN;
        datasets = [
            {
                label: 'Keuntungan / Kerugian',
                data: values,
                borderColor: '#198754',
                segment: {
                    borderColor: context => (context.p1.parsed.y < 0 ? '#dc3545' : '#198754'),
                },
                backgroundColor: 'rgba(25,135,84,.10)',
                pointBackgroundColor: values.map(value => (value < 0 ? '#dc3545' : '#198754')),
                pointRadius: 4,
                pointHoverRadius: 7,
                borderWidth: 3,
                fill: true,
                tension: 0.4,
            },
        ];
    }

    chartDashboard = new Chart(canvas, {
        type,
        data: { labels, datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: selectedMonth ? 'index' : 'nearest', intersect: false },
            plugins: {
                legend: {
                    display: Boolean(selectedMonth),
                    position: 'bottom',
                    labels: { boxWidth: 12, boxHeight: 12, padding: 16 },
                },
                tooltip: {
                    backgroundColor: '#342a2a',
                    titleColor: '#fff',
                    bodyColor: '#fff',
                    padding: 12,
                    callbacks: {
                        title: context =>
                            selectedMonth ? `Batch: ${context[0].label}` : context[0].label,
                        label: context => `${context.dataset.label}: ${rp(context.parsed.y)}`,
                    },
                },
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: { autoSkip: true, maxTicksLimit: selectedMonth ? 8 : 12, padding: 8 },
                    title: { display: Boolean(selectedMonth), text: 'Batch PO' },
                },
                y: {
                    beginAtZero: true,
                    ticks: {
                        autoSkip: false,
                        stepSize: 30000,
                        callback: value => compactRupiah(value),
                    },
                    grid: { color: 'rgba(52,42,42,.08)' },
                },
            },
        },
    });
    const activeChart = chartDashboard;
    requestAnimationFrame(() => {
        if (chartDashboard === activeChart) activeChart.resize();
    });
}

// ============================================================
