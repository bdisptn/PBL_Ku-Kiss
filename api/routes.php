<?php
$action = $_GET['action'] ?? '';
// Router API: memetakan action dan metode HTTP ke autentikasi, data pelanggan,
// aksi pesanan, fitur notifikasi, atau operasi admin.
try {
    if ($action !== 'batch-close') {
        close_expired_batches(db());
    }
    if ($action === 'proof') {
        payment_proof(require_user());
    }
    if ($action === 'bootstrap' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $user = current_user();
        if ($user) {
            $user = user_record((int) $user['id'], $user['role']);
            if (!$user) {
                $_SESSION = [];
                session_regenerate_id(true);
                $_SESSION['csrf'] = bin2hex(random_bytes(32));
            } else {
                $_SESSION['user'] = $user;
            }
        }
        json_response([
            'csrf' => $_SESSION['csrf'],
            'user' => $user,
            'products' => product_list(),
            'popular_products' => popular_product_list(true),
            'categories' => category_list(),
            'delivery_areas' => delivery_area_list(),
            'active_batch' => active_batch_info(),
            'has_started_batch' => has_started_batch(),
        ]);
    }

    if ($action === 'register' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        csrf_check();
        $data = request_data();
        $name = valid_text($data['name'] ?? '', 'Nama', 100);
        $email = strtolower(valid_text($data['email'] ?? '', 'Email', 100));
        $password = $data['password'] ?? '';
        $phone = valid_text($data['phone'] ?? '', 'Nomor handphone', 20);
        $recoveryPin = validated_recovery_pin($data['recovery_pin'] ?? null);
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            json_response(['error' => 'Format email tidak valid.'], 422);
        }
        if (!is_string($password) || strlen($password) < 10 || strlen($password) > 200) {
            json_response(['error' => 'Password harus terdiri dari 10 sampai 200 karakter.'], 422);
        }
        $baseUsername = substr(preg_replace('/[^a-z0-9._-]/i', '', strstr($email, '@', true)) ?: 'pelanggan', 0, 40);
        $username = $baseUsername;
        $suffix = 1;
        $usernameCheck = db()->prepare('SELECT 1 FROM pengguna WHERE role = \'customer\' AND username = ?');
        while (true) {
            $usernameCheck->execute([$username]);
            if (!$usernameCheck->fetchColumn()) {
                break;
            }
            $username = $baseUsername . '-' . $suffix++;
        }

        $passwordHash = password_hash($password, PASSWORD_DEFAULT);
        $recoveryPinHash = password_hash($recoveryPin, PASSWORD_DEFAULT);
        $pdo = db();
        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare(
                'INSERT INTO pengguna (username, email, password, nama, no_telp, role)
                 VALUES (?, ?, ?, ?, ?, \'customer\') RETURNING id_pengguna',
            );
            $stmt->execute([$username, $email, $passwordHash, $name, $phone]);
            $userId = (int) $stmt->fetchColumn();
            $pdo->prepare('INSERT INTO pin_pemulihan (id_pengguna, pin_hash) VALUES (?, ?)')
                ->execute([$userId, $recoveryPinHash]);
            $pdo->commit();
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            if ($error instanceof PDOException && $error->getCode() === '23505') {
                json_response(['error' => 'Email sudah terdaftar.'], 409);
            }
            throw $error;
        }
        session_regenerate_id(true);
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
        $_SESSION['user'] = user_record($userId, 'customer');
        json_response(['user' => $_SESSION['user'], 'csrf' => $_SESSION['csrf']], 201);
    }

    if ($action === 'password-recover' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        csrf_check();
        $data = request_data();
        $username = strtolower(valid_text($data['username'] ?? '', 'Username', 50));
        $recoveryPin = validated_recovery_pin($data['recovery_pin'] ?? null);
        $password = $data['password'] ?? '';
        if (!is_string($password) || strlen($password) < 10 || strlen($password) > 200) {
            json_response(['error' => 'Password harus terdiri dari 10 sampai 200 karakter.'], 422);
        }

        $pdo = db();
        $ip = pin_recovery_ip();
        $pdo->beginTransaction();
        try {
            lock_pin_recovery_attempts($username, $ip);
            if (pin_recovery_attempts_exceeded($username, $ip)) {
                $pdo->commit();
                json_response(['error' => 'Terlalu banyak percobaan PIN. Akun dikunci sementara selama 15 menit.'], 429);
            }

            $stmt = $pdo->prepare(
                'SELECT p.id_pengguna AS id, recovery.pin_hash
                 FROM pengguna p
                 LEFT JOIN pin_pemulihan recovery ON recovery.id_pengguna = p.id_pengguna
                 WHERE p.role = \'customer\' AND lower(p.username) = ?
                 FOR UPDATE OF p',
            );
            $stmt->execute([$username]);
            $account = $stmt->fetch();
            $pinHash = $account['pin_hash'] ?? '';
            $verified = $account && is_string($pinHash) && $pinHash !== '' && password_verify($recoveryPin, $pinHash);

            if (!$verified) {
                record_pin_recovery_attempt($username, $ip, false);
                $pdo->commit();
                json_response(['error' => 'Username atau PIN pemulihan tidak cocok.'], 400);
            }

            $pdo->prepare('UPDATE pengguna SET password = ? WHERE id_pengguna = ? AND role = \'customer\'')
                ->execute([password_hash($password, PASSWORD_DEFAULT), $account['id']]);
            record_pin_recovery_attempt($username, $ip, true);
            $pdo->commit();
            json_response(['message' => 'Password berhasil diperbarui. Silakan masuk dengan password baru.']);
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $error;
        }
    }

    if ($action === 'login' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        csrf_check();
        $data = request_data();
        $identifier = valid_text($data['email'] ?? '', 'Email atau username', 100);
        $password = $data['password'] ?? '';
        if (!is_string($password) || $password === '' || strlen($password) > 200) {
            record_login_attempt($identifier, false);
            json_response(['error' => 'Email atau password salah.'], 401);
        }
        $stmt = db()->prepare(
            'SELECT id_pengguna AS id, password FROM pengguna
       WHERE role = \'customer\' AND lower(email) = lower(?)',
        );
        $stmt->execute([$identifier]);
        $account = $stmt->fetch();
        $role = 'customer';
        if (!$account) {
            $stmt = db()->prepare(
                'SELECT id_pengguna AS id, password FROM pengguna
         WHERE role = \'admin\' AND username = ?',
            );
            $stmt->execute([$identifier]);
            $account = $stmt->fetch();
            $role = 'admin';
        }
        if (!$account) {
            $stmt = db()->prepare(
                'SELECT id_pengguna AS id, password FROM pengguna
         WHERE role = \'customer\' AND lower(username) = lower(?)',
            );
            $stmt->execute([$identifier]);
            $account = $stmt->fetch();
            $role = 'customer';
        }
        $authenticated = $account && password_verify($password, $account['password']);
        record_login_attempt($identifier, (bool) $authenticated);
        if (!$authenticated) {
            json_response(['error' => 'Email atau password salah.'], 401);
        }
        if (password_needs_rehash($account['password'], PASSWORD_DEFAULT)) {
            db()
                ->prepare('UPDATE pengguna SET password = ? WHERE id_pengguna = ? AND role = ?')
                ->execute([password_hash($password, PASSWORD_DEFAULT), $account['id'], $role]);
        }
        session_regenerate_id(true);
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
        $_SESSION['user'] = user_record((int) $account['id'], $role);
        json_response(['user' => $_SESSION['user'], 'csrf' => $_SESSION['csrf']]);
    }

    if ($action === 'logout' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        csrf_check();
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $params['path'], '', $params['secure'], $params['httponly']);
        }
        session_destroy();
        json_response(['message' => 'Anda sudah keluar.']);
    }

    if ($action === 'orders' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $user = require_user();
        json_response(['orders' => order_list($user['role'] === 'admin' ? null : (int) $user['id'])]);
    }
    if ($action === 'notifications' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        json_response(['notifications' => notification_list(require_user())]);
    }
    if ($action === 'notification-read' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        mark_notification_read(require_user());
    }
    if ($action === 'notification-read-all' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        mark_notification_read(require_user(), true);
    }
    if ($action === 'notification-read-section' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        mark_admin_section_notifications_read(require_admin());
    }
    if ($action === 'order-evidence' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        order_evidence(require_user());
    }
    if ($action === 'feedback-create' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        create_feedback(require_customer());
    }
    if ($action === 'order-cancel' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        cancel_order(require_customer());
    }
    if ($action === 'order-create' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        order_create(require_customer());
    }
    if ($action === 'profile-save' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        update_profile(require_user());
    }
    if ($action === 'profile-photo-delete' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        delete_profile_photo(require_user());
    }
    if ($action === 'password-change' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        change_password(require_user());
    }

    if (
        str_starts_with($action, 'admin-') ||
        in_array(
            $action,
            [
                'product-save',
                'product-availability',
                'category-save',
                'expense-save',
                'batch-create',
                'batch-close',
                'batch-finish',
                'batch-ingredients-purchase',
                'category-delete',
                'expense-delete',
                'order-payment',
                'order-status',
                'refund-complete',
                'order-evidence-save',
                'ingredient-save',
                'ingredient-delete',
                'recipe-save',
                'recipe-delete',
                'feedback-attachment',
            ],
            true,
        )
    ) {
        require_admin();
    }
    if ($action === 'admin-data' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        json_response(admin_summary(require_admin()));
    }
    if ($action === 'batch-create' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        create_batch(require_admin());
    }
    if ($action === 'batch-close' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        close_batch();
    }
    if ($action === 'batch-finish' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        finish_batch();
    }
    if ($action === 'batch-ingredients-purchase' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        purchase_batch_ingredients();
    }
    if ($action === 'product-save' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        save_product();
    }
    if ($action === 'product-availability' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        set_product_availability();
    }
    if ($action === 'category-save' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        save_category();
    }
    if ($action === 'category-delete' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        delete_record('category');
    }
    if ($action === 'expense-save' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        save_expense();
    }
    if ($action === 'expense-delete' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        delete_record('expense');
    }
    if ($action === 'ingredient-save' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        save_ingredient();
    }
    if ($action === 'ingredient-delete' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        delete_record('ingredient');
    }
    if ($action === 'recipe-save' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        save_recipe();
    }
    if ($action === 'recipe-delete' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        delete_recipe();
    }
    if ($action === 'order-payment' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        update_order('payment', require_admin());
    }
    if ($action === 'order-status' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        update_order('status', require_admin());
    }
    if ($action === 'refund-complete' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        update_order('refund', require_admin());
    }
    if ($action === 'order-evidence-save' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        save_order_evidence();
    }
    if ($action === 'feedback-attachment' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        feedback_attachment_view();
    }

    json_response(['error' => 'Aksi tidak ditemukan.'], 404);
} catch (ApiException $error) {
    json_response(['error' => $error->getMessage()], $error->status);
} catch (PDOException $error) {
    error_log('KU-KISS database error: ' . $error->getMessage());
    $status = in_array($error->getCode(), ['23503', '23505'], true) ? 409 : 500;
    $message =
        $status === 409
            ? 'Data tidak dapat disimpan karena kode/email duplikat atau masih digunakan.'
            : 'Terjadi kesalahan pada database. Periksa konfigurasi dan log server.';
    json_response(['error' => $message], $status);
} catch (Throwable $error) {
    error_log('KU-KISS API error: ' . $error);
    json_response(['error' => 'Terjadi kesalahan pada server. Coba lagi atau periksa log server.'], 500);
}
