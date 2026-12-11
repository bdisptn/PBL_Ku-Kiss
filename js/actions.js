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
function add(id, buy, quantity = 1) {
    const productId = Number(id);
    const product = prod(productId);
    const itemQuantity = Math.max(0, Math.floor(Number(quantity) || 0));
    if (!product || itemQuantity === 0) return;
    const c = cart.find(x => Number(x.id) === productId);
    if (c) {
        c.qty = Math.max(0, Math.floor(Number(c.qty) || 0)) + itemQuantity;
        c.nama = product.nama;
        c.harga = product.harga;
    } else {
        cart.push({
            id: product.id,
            nama: product.nama,
            harga: product.harga,
            qty: itemQuantity,
            pick: true,
        });
    }
    clearMenuProductDraft(productId);
    save('cart', cart);
    updateCustomerCartBadge();
    flash('Ditambahkan ke keranjang');
    if (buy) location.hash = '#/keranjang';
}

function qty(id, d) {
    const productId = Number(id);
    const c = cart.find(x => Number(x.id) === productId);
    if (!c) return;
    const nextQuantity = Math.max(0, Math.floor(Number(c.qty) || 0) + Math.trunc(Number(d) || 0));
    if (nextQuantity === 0) cart = cart.filter(x => Number(x.id) !== productId);
    else c.qty = nextQuantity;
    clearMenuProductDraft(productId);
    save('cart', cart);
    updateCustomerCartBadge();
    render();
}

function setCartQuantity(id, value) {
    const rawQuantity = String(value ?? '').trim();
    const nextQuantity = Number(rawQuantity);
    if (!rawQuantity || !Number.isSafeInteger(nextQuantity) || nextQuantity < 0) {
        flash('Jumlah harus berupa angka bulat dan tidak boleh kosong atau negatif.');
        render();
        return;
    }
    if (nextQuantity === 0) return removeCartItem(id);
    const productId = Number(id);
    const item = cart.find(entry => Number(entry.id) === productId);
    if (!item) return;
    item.qty = nextQuantity;
    clearMenuProductDraft(productId);
    save('cart', cart);
    updateCustomerCartBadge();
    render();
}

function removeCartItem(id) {
    const productId = Number(id);
    if (!cart.some(item => Number(item.id) === productId)) return;
    cart = cart.filter(item => Number(item.id) !== productId);
    clearMenuProductDraft(productId);
    save('cart', cart);
    updateCustomerCartBadge();
    render();
}

function pick(id, v) {
    const item = cart.find(x => Number(x.id) === Number(id));
    if (!item) return;
    item.pick = Boolean(v);
    save('cart', cart);
    render();
}

const sub = () => cart.filter(c => c.pick).reduce((s, c) => s + prod(c.id).harga * c.qty, 0);

function toCheckout() {
    if (!cart.some(c => c.pick)) return flash('Pilih produk dulu');
    if (!user) {
        flash('Silakan masuk dulu');
        savePostLoginDestination('#/keranjang');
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
        items.forEach(item => clearMenuProductDraft(item.id));
        cart = cart.filter(item => !item.pick);
        save('cart', cart);
        updateCustomerCartBadge();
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

function customerFeedbackFileError(file) {
    if (!file) return '';
    const isImage = CUSTOMER_FEEDBACK_IMAGE_TYPES.includes(file.type);
    const isVideo = CUSTOMER_FEEDBACK_VIDEO_TYPES.includes(file.type);
    const maxSize = isVideo ? 2 * 1024 * 1024 : 1024 * 1024;
    return (!isImage && !isVideo) || file.size <= 0 || file.size > maxSize
        ? 'Pilih foto JPG/PNG/WebP (maks. 1 MB) atau video MP4/WebM/MOV (maks. 2 MB).'
        : '';
}

function toggleCustomerFeedbackDamage(event) {
    const checkbox = event.target;
    const mediaInput = checkbox.form.querySelector('input[type="file"]');
    mediaInput.required = checkbox.checked;
    checkbox.form.querySelector('[data-damage-required]').hidden = !checkbox.checked;
}

function previewCustomerFeedbackMedia(event) {
    const input = event.target;
    const file = input.files[0];
    if (!file) return;
    const fileError = customerFeedbackFileError(file);
    if (fileError) {
        input.value = '';
        return flash(fileError);
    }
    const isVideo = CUSTOMER_FEEDBACK_VIDEO_TYPES.includes(file.type);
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
    const damageReport = form.querySelector('input[type="checkbox"]').checked;
    if (button) button.disabled = true;
    try {
        const file = mediaInput.files[0];
        if (damageReport && !file) return flash('Lampirkan foto atau video sebagai bukti kerusakan.');
        const fileError = customerFeedbackFileError(file);
        if (fileError) return flash(fileError);
        const body = new FormData();
        body.set('order_id', orderId);
        body.set('message', comment);
        body.set('damage_report', damageReport ? '1' : '0');
        if (file) body.set('attachment', file);
        const result = await api('feedback-create', { method: 'POST', body });
        const order = orders.find(item => String(item.id) === String(orderId));
        if (order) order.has_feedback = true;
        delete customerFeedbackDrafts[orderId];
        let draftCleanupFailed = false;
        try {
            save('customerFeedbackDrafts', customerFeedbackDrafts);
        } catch (storageError) {
            draftCleanupFailed = true;
        }
        form.reset();
        form.querySelector('textarea').value = '';
        mediaInput.required = false;
        form.querySelector('[data-damage-required]').hidden = true;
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
        if (order) await render();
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
    const mediaInput = form.querySelector('input[type="file"]');
    const damageReport = form.querySelector('input[type="checkbox"]').checked;
    button.disabled = true;
    try {
        const file = mediaInput.files[0];
        if (damageReport && !file) return flash('Lampirkan foto atau video sebagai bukti kerusakan.');
        const fileError = customerFeedbackFileError(file);
        if (fileError) return flash(fileError);
        const body = new FormData();
        body.set('message', message);
        body.set('order_id', orderId);
        body.set('damage_report', damageReport ? '1' : '0');
        if (file) body.set('attachment', file);
        const result = await api('feedback-create', {
            method: 'POST',
            body,
        });
        const order = orderId ? orders.find(item => String(item.id) === String(orderId)) : null;
        if (order) order.has_feedback = true;
        form.reset();
        mediaInput.required = false;
        form.querySelector('[data-damage-required]').hidden = true;
        form.querySelectorAll('.customer-feedback-preview').forEach(preview => {
            preview.hidden = true;
            preview.removeAttribute('src');
            if (preview.tagName === 'VIDEO') preview.load();
        });
        flash(result.message || 'Feedback berhasil dikirim ke admin.');
        if (order) await render();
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
        const destination = takePostLoginDestination(user.role);
        const target = destination || (user.role === 'admin' ? '#/admin/dashboard' : '#/');
        if (location.hash === target) await render();
        else location.hash = target;
    } catch (error) {
        flash(error.message);
        button.disabled = false;
    }
}

async function doRegister(event) {
    event.preventDefault();
    const recoveryPin = val('regRecoveryPin');
    if (recoveryPin !== val('regRecoveryPinConfirm')) {
        flash('Konfirmasi PIN pemulihan tidak cocok.');
        return;
    }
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
                recovery_pin: recoveryPin,
            },
        });
        user = mapUser(result.user);
        csrf = result.csrf;
        customerNotificationItems = [];
        customerNotificationsLoaded = false;
        customerNotificationsRequest = null;
        ordersLoaded = false;
        flash(`Pendaftaran berhasil. Username Anda: ${user.username}`);
        location.hash = takePostLoginDestination('customer') || '#/';
    } catch (error) {
        flash(error.message);
        button.disabled = false;
    }
}

async function doPasswordRecovery(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('[type=submit]');
    const pin = val('recoveryPin');
    const password = val('recoveryPassword');
    if (password !== val('recoveryPasswordConfirm')) {
        flash('Konfirmasi password baru tidak cocok.');
        return;
    }
    button.disabled = true;
    try {
        const result = await api('password-recover', {
            method: 'POST',
            body: {
                username: val('recoveryUsername'),
                recovery_pin: pin,
                password,
            },
        });
        flash(result.message);
        location.hash = '#/login';
    } catch (error) {
        flash(error.message);
    } finally {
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

// Satu mode edit mengubah data profil pelanggan; email tetap hanya-baca.
function editProfile() {
    for (const field of ['Nama', 'Username', 'Telepon']) {
        const input = $('#profile' + field);
        const value = $('#profile' + field + 'Value');
        if (input) input.hidden = false;
        if (value) value.hidden = true;
    }
    $('#profileEditButton').hidden = true;
    $('#profileCancelButton').hidden = false;
    $('#profileSaveButton').hidden = false;
    $('#profileNama').focus();
}

function cancelProfileEdit() {
    render();
}

async function saveProfile(event) {
    event.preventDefault();
    const button = $('#profileSaveButton');
    button.disabled = true;
    try {
        const form = new FormData();
        form.set('name', $('#profileNama').value.trim());
        form.set('username', $('#profileUsername').value.trim());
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
    const actions = { outs: 'expense-delete' };
    try {
        await api(actions[kind], { method: 'POST', body: { id } });
        adminDataLoaded = false;
        await loadAdminData();
        await render();
    } catch (error) {
        flash(error.message);
    }
}

async function setProductAvailability(id, active) {
    const action = active ? 'tampilkan' : 'sembunyikan';
    if (!confirm(`Yakin ingin ${action} produk ini?`)) return;
    try {
        const result = await api('product-availability', {
            method: 'POST',
            body: { id, active },
        });
        adminDataLoaded = false;
        await loadAdminData();
        await render();
        flash(result.message);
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
        !confirm(
            `Tutup batch "${batch.nama}"? Stok bahan untuk pesanan lunas akan otomatis digunakan terlebih dahulu, dan sisa kebutuhannya masuk ke rekap belanja.`,
        )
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

async function finishBatch(id) {
    const batch = batches.find(value => value.id === Number(id));
    if (!batch || !confirm(`Tandai batch "${batch.nama}" selesai? Pastikan seluruh pesanan sudah selesai dikirim atau dibatalkan.`)) {
        return;
    }
    try {
        const result = await api('batch-finish', { method: 'POST', body: { id: batch.id } });
        flash(result.message);
        adminDataLoaded = false;
        await loadAdminData();
        await render();
    } catch (error) {
        flash(error.message);
    }
}

// Pengeluaran
const savedExpenseQuantity = expense => Number(expense?.quantity || 0);
const savedExpenseUnit = (expense, fallback = 'gram') =>
    BAHAN_UNITS.includes(expense?.unit) ? expense.unit : fallback;

function ingredientHasUnitHistory(ingredientId) {
    return (
        outs.some(expense => expense.ingredientId === ingredientId) ||
        recipes.some(recipe => recipe.ingredients.some(item => item.ingredientId === ingredientId))
    );
}

function syncExpenseUnit(ingredientId) {
    const ingredient = ingredients.find(item => item.id === Number(ingredientId));
    if (!ingredient) return;
    const unitSelect = $('#expenseUnit');
    unitSelect.value = ingredient.unit;
    unitSelect.disabled = true;
    syncExpenseQuantityStep(unitSelect.value);
}

function syncExpenseQuantityStep(unit) {
    const quantityInput = $('#expenseWeight');
    if (quantityInput) {
        quantityInput.min = unit === 'pcs' ? '1' : '0.01';
        quantityInput.step = unit === 'pcs' ? '1' : '0.01';
    }
}

function syncExpenseType() {
    const materialExpense = val('expenseType') === 'Bahan Baku';
    $('#expenseMaterialFields').hidden = !materialExpense;
    $('#expenseDescriptionField').hidden = materialExpense;
}

function outForm(id) {
    const expense = outs.find(value => value.id === id);
    if (!expense && batches[0]?.status === 'selesai') {
        return flash('Batch PO terbaru sudah selesai. Fitur tambah pengeluaran tidak tersedia.');
    }
    const activeExpenseBatches = batches.filter(batch =>
        ['dibuka', 'ditutup', 'diproduksi'].includes(batch.status),
    );
    if (!expense && !activeExpenseBatches.length) {
        return flash('Pengeluaran baru hanya dapat dicatat selama ada batch PO yang belum selesai.');
    }
    if (expense && !activeExpenseBatches.some(batch => batch.id === expense.batchId)) {
        return flash('Pengeluaran hanya dapat diedit selama batch PO terkait belum selesai.');
    }
    if (expense?.type === 'Refund' || expense?.orderId) {
        return flash('Catatan refund dibuat otomatis dan tidak dapat diedit.');
    }
    if (expense?.isBatchPurchase) {
        return flash('Catatan hasil Belanja sekarang tidak dapat diedit.');
    }
    const selectedType = expense?.type || 'Bahan Baku';
    const selectedIngredient = expense ? ingredients.find(ingredient => ingredient.id === expense.ingredientId) : null;
    const savedWeight = savedExpenseQuantity(expense);
    const selectedUnit = selectedIngredient?.unit || savedExpenseUnit(expense, 'gram');
    const ingredientOptions = ingredients
        .map(
            ingredient =>
                `<option value="${ingredient.id}" ${selectedIngredient?.id === ingredient.id ? 'selected' : ''}>${escapeHTML(ingredient.name)}</option>`,
        )
        .join('');
    const unitOptions = BAHAN_UNITS.map(
        unit => `<option value="${unit}" ${unit === selectedUnit ? 'selected' : ''}>${unit}</option>`,
    ).join('');
    const typeOptions = ['Operasional', 'Tenaga Kerja', 'Bahan Baku', 'Dana Darurat']
        .map(type => `<option value="${type}" ${type === selectedType ? 'selected' : ''}>${type}</option>`)
        .join('');
    const expenseBatchOptions = activeExpenseBatches;
    const selectedBatchId = expense?.batchId || activeExpenseBatches[0]?.id;
    const batchOptions = expenseBatchOptions
        .map(
            batch =>
                `<option value="${batch.id}" ${batch.id === selectedBatchId ? 'selected' : ''}>${escapeHTML(batch.nama)} (${batch.status})</option>`,
        )
        .join('');
    modal(
        expense ? 'Edit Pengeluaran' : 'Tambah Pengeluaran',
        `<label for="expenseBatch" class="small mt-2">Batch PO</label><select id="expenseBatch" class="form-select" ${expense ? 'disabled' : ''} required>${batchOptions}</select>
        ${expense && selectedType === 'Bahan Baku' && !selectedIngredient ? '<div class="alert alert-warning py-2">Bahan dari catatan lama tidak ada di daftar bahan baku. Pilih bahan yang terdaftar untuk melanjutkan.</div>' : ''}
        <label for="expenseType" class="small mt-2">Jenis pengeluaran</label>
        <select id="expenseType" class="form-select" onchange="syncExpenseType()" ${expense ? 'disabled' : ''}>${typeOptions}</select>
        <div id="expenseMaterialFields">
          ${!ingredients.length ? '<div class="alert alert-warning mt-2 mb-0">Tambahkan bahan baku terlebih dahulu untuk mencatat pengeluaran jenis Bahan Baku.</div>' : ''}
          <label for="expenseIngredient" class="small mt-2">Bahan baku</label><select id="expenseIngredient" class="form-select" onchange="syncExpenseUnit(this.value)" ${expense && selectedIngredient ? 'disabled' : ''}><option value="">Pilih bahan baku</option>${ingredientOptions}</select>
          <div class="row g-2"><div class="col"><label for="expenseWeight" class="small mt-2">Jumlah bahan</label><input id="expenseWeight" type="number" min="${selectedUnit === 'pcs' ? '1' : '0.01'}" step="${selectedUnit === 'pcs' ? '1' : '0.01'}" class="form-control" value="${savedWeight || ''}"></div><div class="col-auto"><label for="expenseUnit" class="small mt-2">Satuan</label><select id="expenseUnit" class="form-select" onchange="syncExpenseQuantityStep(this.value)" disabled>${unitOptions}</select></div></div>
          <small class="form-text text-muted">Satuan mengikuti bahan baku. Catatan pembelian bahan otomatis menambah stok; perubahan atau penghapusan ditolak bila membuat stok negatif.</small>
        </div>
        <div id="expenseDescriptionField" hidden><label for="expenseDescription" class="small mt-2">Keterangan</label><input id="expenseDescription" type="text" maxlength="150" class="form-control" value="${escapeHTML(selectedType === 'Bahan Baku' ? '' : expense?.keterangan || '')}" placeholder="Contoh: listrik, upah produksi, dana darurat"></div>
        <label for="expensePrice" class="small mt-2">Total biaya (Rp)</label><input id="expensePrice" type="number" min="1" step="1" class="form-control" value="${expense?.jumlah || ''}" required>`,
        async () => {
            const type = val('expenseType');
            const priceValue = val('expensePrice').trim();
            const price = Number(priceValue);
            if (!priceValue || !Number.isInteger(price) || price <= 0) {
                flash('Total biaya harus berupa angka positif dalam rupiah.');
                return false;
            }
            if (expense && type !== expense.type) {
                flash('Jenis pengeluaran yang sudah dicatat tidak dapat diubah.');
                return false;
            }

            let ingredient = null;
            let weight = 0;
            let unit = '';
            let description = val('expenseDescription')?.trim() || '';
            if (type === 'Bahan Baku') {
                const ingredientId = Number(val('expenseIngredient'));
                ingredient = ingredients.find(value => value.id === ingredientId);
                const weightValue = val('expenseWeight').trim();
                weight = Number(weightValue);
                unit = ingredient?.unit || '';
                if (
                    !ingredient ||
                    !weightValue ||
                    !Number.isFinite(weight) ||
                    weight <= 0 ||
                    !BAHAN_UNITS.includes(unit) ||
                    (unit === 'pcs' && !Number.isInteger(weight))
                ) {
                    flash('Pilih bahan, jumlah positif, dan satuan yang valid. Jumlah pcs harus bilangan bulat.');
                    return false;
                }
                if (expense?.ingredientId > 0 && expense.ingredientId !== ingredient.id) {
                    flash('Bahan baku pada catatan pengeluaran tidak dapat diganti.');
                    return false;
                }
                if (expense?.unit && expense.unit !== unit) {
                    flash('Satuan catatan lama tidak sesuai dengan satuan bahan baku.');
                    return false;
                }
                if (expense && price !== expense.jumlah && !confirm('Apakah Anda yakin ingin mengubah total biaya bahan baku ini?')) {
                    return false;
                }
                const updatedStock =
                    Number(ingredient.stockQuantity) + weight - (expense ? savedExpenseQuantity(expense) : 0);
                if (updatedStock < 0) {
                    flash('Perubahan jumlah pengeluaran tidak boleh membuat stok menjadi negatif.');
                    return false;
                }
            } else if (!description) {
                flash('Keterangan pengeluaran wajib diisi.');
                return false;
            }

            const date = expense?.tanggal || new Date().toLocaleDateString('sv-SE');
            await api('expense-save', {
                method: 'POST',
                body: {
                    id: expense?.id || 0,
                    batch_id: expense?.batchId || Number(val('expenseBatch')),
                    expense_date: date,
                    type,
                    description,
                    ingredient_id: ingredient?.id || null,
                    quantity: type === 'Bahan Baku' ? weight : null,
                    unit: type === 'Bahan Baku' ? unit : null,
                    amount: price,
                },
            });
            adminDataLoaded = false;
            await loadAdminData();
        },
    );
    syncExpenseType();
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

async function completeOrderRefund(id, resolution = 'refunded') {
    const order = orders.find(item => item.id === Number(id));
    const noRefund = resolution === 'no_refund';
    const canResolveNoRefund =
        order?.status === 'Dibatalkan' &&
        (order.refund_status === 'Menunggu' || order.refund_status === 'Tidak Ada');
    if (!order || (noRefund ? !canResolveNoRefund : order.refund_status !== 'Menunggu')) {
        return flash('Penyelesaian refund tidak tersedia untuk pesanan ini.');
    }
    if (
        !confirm(
            noRefund
                ? `Selesaikan pembatalan pesanan #${id} tanpa refund? Pastikan tidak ada dana yang perlu dikembalikan.`
                : `Pastikan dana refund pesanan #${id} sebesar ${rp(order.total)} sudah benar-benar dikembalikan. Tandai refund selesai?`,
        )
    )
        return;
    try {
        const result = await api('refund-complete', {
            method: 'POST',
            body: { id, resolution: noRefund ? 'no_refund' : 'refunded' },
        });
        flash(result.message);
        adminDataLoaded = false;
        await loadAdminData();
        await render();
    } catch (error) {
        flash(error.message);
    }
}

function showPaymentReason(id) {
    const order = orders.find(item => item.id === Number(id));
    if (!order) return flash('Pesanan tidak ditemukan.');
    const reason = order.payment_reason?.trim();
    modal(
        'Pembayaran ditolak',
        `<div class="order-reason-card order-reason-card--rejected"><span class="badge text-bg-danger mb-2"><i class="bi bi-exclamation-circle me-1"></i>Perlu ditindaklanjuti</span><strong class="d-block mb-1">Alasan penolakan</strong><p>${escapeHTML(reason || 'Alasan penolakan belum tersedia pada data pesanan.')}</p></div>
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
     <small class="form-text text-muted">Pelanggan mendapat satu notifikasi saat bukti akhir diunggah. Dari detail pesanan, pelanggan dapat melihat foto dan memberi feedback.</small>`,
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

// Menyesuaikan langkah input stok dengan satuan bahan yang dipilih.
function syncIngredientStockStep(unit) {
    const stockInput = $('#ingredientStockQuantity');
    if (stockInput) stockInput.step = unit === 'pcs' ? '1' : '0.0001';
    const stockLabel = document.querySelector('label[for="ingredientStockQuantity"]');
    if (stockLabel) stockLabel.textContent = `Stok saat ini (${unit})`;
}

function ingredientForm(id) {
    const ingredient = id ? ingredients.find(item => item.id === id) : null;
    if (id && !ingredient) return flash('Bahan baku tidak ditemukan.');
    const unitLocked =
        ingredient &&
        (Number(ingredient.stockQuantity) > 0 || ingredientHasUnitHistory(ingredient.id));
    const unitOptions = BAHAN_UNITS.map(
        unit => `<option value="${unit}" ${unit === (ingredient?.unit || 'gram') ? 'selected' : ''}>${unit}</option>`,
    ).join('');
    modal(
        ingredient ? 'Edit Bahan Baku' : 'Tambah Bahan Baku',
        `${fld('ingredientName', 'Nama bahan baku', escapeHTML(ingredient?.name || ''))}
    <label for="ingredientUnit" class="small mt-2">Satuan stok</label><select id="ingredientUnit" class="form-select" onchange="syncIngredientStockStep(this.value)" ${unitLocked ? 'disabled' : ''}>${unitOptions}</select>
    <label for="ingredientStockQuantity" class="small mt-2">Stok saat ini (${escapeHTML(ingredient?.unit || 'gram')})</label><input id="ingredientStockQuantity" class="form-control" type="number" min="0" step="${ingredient?.unit === 'pcs' ? '1' : '0.0001'}" value="${Number(ingredient?.stockQuantity || 0)}" required>
    <small class="form-text text-muted">${unitLocked ? 'Satuan tidak dapat diubah setelah bahan memiliki stok atau riwayat.' : 'Masukkan saldo fisik yang tersedia. Pembelian bahan melalui catatan pengeluaran juga menambah stok otomatis.'}</small>`,
        async () => {
            const name = val('ingredientName').trim();
            const unit = val('ingredientUnit');
            const stockString = val('ingredientStockQuantity').trim();
            const stockQuantity = Number(stockString);
            if (!name) {
                flash('Nama bahan baku wajib diisi.');
                return false;
            }
            if (!BAHAN_UNITS.includes(unit)) {
                flash('Pilih satuan bahan baku yang valid.');
                return false;
            }
            if (
                !/^[0-9]{1,10}(?:\.[0-9]{1,4})?$/.test(stockString) ||
                !Number.isFinite(stockQuantity) ||
                stockQuantity < 0 ||
                (unit === 'pcs' && !Number.isInteger(stockQuantity))
            ) {
                flash('Stok harus berupa angka nol atau lebih, maksimal empat angka desimal; satuan pcs harus bilangan bulat.');
                return false;
            }
            if (
                ingredients.some(item => item.id !== ingredient?.id && item.name.toLowerCase() === name.toLowerCase())
            ) {
                flash('Bahan baku dengan nama tersebut sudah ada.');
                return false;
            }
            if (
                ingredient &&
                unit !== ingredient.unit &&
                (Number(ingredient.stockQuantity) > 0 || ingredientHasUnitHistory(ingredient.id))
            ) {
                flash('Satuan tidak dapat diubah setelah bahan memiliki stok atau riwayat.');
                return false;
            }
            const result = await api('ingredient-save', {
                method: 'POST',
                body: {
                    id: ingredient?.id || 0,
                    name,
                    unit,
                    stock_quantity: stockString,
                    expected_stock_quantity: String(ingredient?.stockQuantity || 0),
                },
            });
            adminDataLoaded = false;
            await loadAdminData();
            flash(result.message);
        },
    );
}

function recipeIngredientRow(item = {}) {
    const selectedId = Number(item.ingredientId || ingredients[0]?.id || 0);
    const options = ingredients.map(ingredient => {
        const unit = ingredient.unit || 'gram';
        return `<option value="${ingredient.id}" ${ingredient.id === selectedId ? 'selected' : ''} data-unit="${unit}">${escapeHTML(ingredient.name)} (${unit})</option>`;
    }).join('');
    const selectedIngredient = ingredients.find(ingredient => ingredient.id === selectedId);
    const unit = selectedIngredient?.unit || item.unit || 'gram';
    const quantity = item.quantity ?? '';
    const batchCost = item.batchCost ?? '';
    return `<div class="row g-2 align-items-end mb-2 recipe-input-row">
        <div class="col-md-5"><label class="small">Nama bahan baku</label><select class="form-select recipe-ingredient" onchange="updateRecipeUnit(this)">${options}</select></div>
        <div class="col-md-3"><label class="small recipe-quantity-label">Jumlah (${unit})</label><input class="form-control recipe-quantity" type="number" min="0.01" step="${unit === 'pcs' ? '1' : '0.01'}" value="${quantity}" required></div>
        <div class="col-md-3"><label class="small">Harga bahan untuk batch (Rp)</label><input class="form-control recipe-cost" type="number" min="0" step="0.01" value="${batchCost}" required></div>
        <div class="col-md-1"><button type="button" class="btn btn-outline-danger" aria-label="Hapus bahan" onclick="this.closest('.recipe-input-row').remove()">&times;</button></div>
    </div>`;
}

function addRecipeIngredientRow() {
    const rows = $('#recipeIngredientRows');
    if (!rows) return;
    rows.insertAdjacentHTML('beforeend', recipeIngredientRow());
}

function updateRecipeUnit(select) {
    const row = select.closest('.recipe-input-row');
    const unit = select.selectedOptions[0]?.dataset.unit || 'gram';
    const quantity = row.querySelector('.recipe-quantity');
    row.querySelector('.recipe-quantity-label').textContent = `Jumlah (${unit})`;
    quantity.step = unit === 'pcs' ? '1' : '0.01';
}

function recipeForm(productId) {
    const product = products.find(item => item.id === Number(productId));
    if (!product) return flash('Produk tidak ditemukan.');
    if (!ingredients.length) {
        flash('Tambahkan bahan baku terlebih dahulu.');
        location.hash = '#/admin/bahan';
        return;
    }
    const recipe = recipes.find(item => item.productId === product.id);
    const rows = recipe?.ingredients.length
        ? recipe.ingredients.map(item => recipeIngredientRow(item)).join('')
        : recipeIngredientRow();
    modal(
        `${recipe ? 'Edit' : 'Tambah'} resep - ${escapeHTML(product.nama)}`,
        `<label for="recipeYieldCount" class="small">Hasil batch (jumlah cookies)</label>
         <input id="recipeYieldCount" class="form-control" type="number" min="1" max="100000" step="1" value="${recipe?.yieldCount || 12}" required>
         <div id="recipeIngredientRows" class="mt-3">${rows}</div>
         <button type="button" class="btn btn-info btn-sm text-white mt-2" onclick="addRecipeIngredientRow()"><i class="bi bi-plus-lg me-1"></i>Tambah bahan</button>
         <p class="small text-muted mt-2 mb-0">Harga yang diisi adalah biaya bahan untuk jumlah pada satu batch. Biaya per cookie dihitung otomatis.</p>`,
        async () => {
            const yieldCount = Number(val('recipeYieldCount'));
            const rows = [...document.querySelectorAll('#recipeIngredientRows .recipe-input-row')];
            if (!Number.isInteger(yieldCount) || yieldCount < 1 || yieldCount > 100000 || !rows.length || rows.length > 100) {
                flash('Isi hasil batch yang valid dan tambahkan 1 sampai 100 bahan.');
                return false;
            }
            const seen = new Set();
            const recipeIngredients = [];
            for (const row of rows) {
                const select = row.querySelector('.recipe-ingredient');
                const ingredientId = Number(select.value);
                const ingredient = ingredients.find(item => item.id === ingredientId);
                const quantityValue = row.querySelector('.recipe-quantity').value.trim();
                const costValue = row.querySelector('.recipe-cost').value.trim();
                const quantity = Number(quantityValue);
                const batchCost = Number(costValue);
                const unit = ingredient?.unit || select.selectedOptions[0]?.dataset.unit || 'gram';
                if (!ingredient || seen.has(ingredientId) || !quantityValue || !costValue ||
                    !Number.isFinite(quantity) || quantity <= 0 || quantity > 9999999999.99 ||
                    !Number.isFinite(batchCost) || batchCost < 0 || batchCost > 9999999999.99 ||
                    (unit === 'pcs' && !Number.isInteger(quantity))) {
                    flash('Periksa bahan, jumlah, dan harga. Bahan tidak boleh dipilih lebih dari sekali; jumlah pcs harus bilangan bulat.');
                    return false;
                }
                seen.add(ingredientId);
                recipeIngredients.push({ ingredient_id: ingredientId, unit, quantity, batch_cost: batchCost });
            }
            const result = await api('recipe-save', {
                method: 'POST',
                body: { product_id: product.id, yield_count: yieldCount, ingredients: recipeIngredients },
            });
            adminDataLoaded = false;
            await loadAdminData();
            flash(result.message);
        },
    );
}

function deleteRecipe(productId) {
    const product = products.find(item => item.id === Number(productId));
    if (!product) return flash('Produk tidak ditemukan.');
    modal(
        'Hapus resep',
        `<p>Hapus resep untuk <strong>${escapeHTML(product.nama)}</strong>? Tindakan ini tidak dapat dibatalkan.</p>`,
        async () => {
            const result = await api('recipe-delete', { method: 'POST', body: { product_id: product.id } });
            adminDataLoaded = false;
            await loadAdminData();
            flash(result.message);
        },
        'Hapus',
    );
}

function purchaseBatchIngredients(batchId) {
    const batch = batches.find(item => item.id === Number(batchId));
    if (!batch || !['dibuka', 'ditutup', 'diproduksi'].includes(batch.status)) {
        return flash('Belanja bahan hanya dapat dicatat selama batch PO belum selesai.');
    }
    if (batch.materialsPurchasedAt) {
        return flash('Belanja bahan untuk batch ini sudah pernah dicatat.');
    }
    const report = batchIngredientNeedSummary(batch.id);
    if (!report.hasInventorySnapshot) {
        return flash('Rekap stok per bahan belum tersedia untuk batch ini.');
    }
    if (report.usesDummy || report.missingRecipes.length || !report.materials.length) {
        return flash('Lengkapi semua resep asli dan pastikan batch memiliki pesanan sebelum mencatat belanja.');
    }
    const materialList = report.materials
        .map(
            item =>
                `<li>${escapeHTML(item.name)}: ${formatReportQuantity(item.purchaseQuantity)} ${escapeHTML(item.unit)} — ${formatReportCurrency(item.cost)}</li>`,
        )
        .join('');
    modal(
        'Konfirmasi Belanja Bahan',
        `<p>Belanja kebutuhan untuk <strong>${escapeHTML(batch.nama)}</strong>? Setelah dikonfirmasi, satu catatan pengeluaran ringkasan akan dibuat hari ini dengan keterangan <strong>Rekap Bahan Baku ${escapeHTML(batch.nama)}</strong>.</p>
        <ul class="mb-2">${materialList}</ul>
        <p class="mb-0"><strong>Total biaya: ${formatReportCurrency(report.totalCost)}</strong></p>
        <small class="text-muted">Resep dummy tidak dapat dibelanjakan. Konfirmasi hanya dapat dilakukan satu kali untuk setiap batch.</small>`,
        async () => {
            const result = await api('batch-ingredients-purchase', {
                method: 'POST',
                body: { batch_id: batch.id },
            });
            adminDataLoaded = false;
            await loadAdminData();
            flash(result.message);
        },
        'Belanja sekarang',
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
    const steps = orderStatusSteps(order);
    const current = normalizedOrderStatus(order);
    const next = steps[steps.indexOf(current) + 1];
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
        const expensesByBatch = monthBatches.map(batch => batchExpenses(batch));
        const profitByBatch = incomeByBatch.map((income, index) => income - expensesByBatch[index]);
        const incomeTotal = incomeByBatch.reduce((total, value) => total + value, 0);
        const expensesTotal = expensesByBatch.reduce((total, value) => total + value, 0);
        const profitTotal = incomeTotal - expensesTotal;
        const hasBatches = monthBatches.length > 0;
        labels = hasBatches ? [...monthBatches.map(batch => batch.nama), ''] : [];
        const paddedChartSeries = values => (hasBatches ? [...values, null] : values);
        const paddedPointRadius = values => (hasBatches ? [...values, 0] : values);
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
                data: paddedChartSeries(incomeByBatch),
                borderColor: '#00a884',
                pointBackgroundColor: '#00a884',
                pointRadius: paddedPointRadius(incomeByBatch.map(value => (value === 0 ? 0 : 3))),
                pointHoverRadius: 6,
                pointHitRadius: 8,
                borderWidth: 2,
                fill: false,
                tension: 0.65,
                cubicInterpolationMode: 'monotone',
            },
            {
                label: 'Pengeluaran',
                data: paddedChartSeries(expensesByBatch),
                borderColor: '#e15b64',
                pointBackgroundColor: '#e15b64',
                pointRadius: paddedPointRadius(expensesByBatch.map(value => (value === 0 ? 0 : 3))),
                pointHoverRadius: 6,
                pointHitRadius: 8,
                borderWidth: 2,
                fill: false,
                tension: 0.65,
                cubicInterpolationMode: 'monotone',
            },
            {
                label: 'Laba/rugi',
                data: paddedChartSeries(profitByBatch),
                borderColor: '#6b2a2c',
                segment: {
                    borderColor: context => (context.p1.parsed.y < 0 ? '#dc3545' : '#6b2a2c'),
                },
                pointBackgroundColor: profitByBatch.map(value => (value < 0 ? '#dc3545' : '#6b2a2c')),
                pointRadius: paddedPointRadius(profitByBatch.map(value => (value === 0 ? 0 : 4))),
                pointHoverRadius: 6,
                pointHitRadius: 8,
                borderWidth: 3,
                backgroundColor: 'rgba(107,42,44,.08)',
                fill: true,
                tension: 0.65,
                cubicInterpolationMode: 'monotone',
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
                    filter: context => !selectedMonth || context.dataIndex < labels.length - 1,
                    callbacks: {
                        title: context =>
                            selectedMonth ? `Batch: ${context[0].label}` : context[0].label,
                        label: context => `${context.dataset.label}: ${rp(context.parsed.y)}`,
                    },
                },
            },
            scales: {
                x: {
                    offset: false,
                    grid: { display: false },
                    ticks: selectedMonth
                        ? { autoSkip: false, maxRotation: 60, minRotation: 0, padding: 8 }
                        : { autoSkip: true, maxTicksLimit: 12, padding: 8 },
                    title: { display: Boolean(selectedMonth), text: 'Batch PO' },
                },
                y: {
                    beginAtZero: true,
                    ticks: {
                        maxTicksLimit: 7,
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
