<?php
declare(strict_types=1);

class AuthController
{
    public static function session(): void
    {
        $user = Auth::user();
        Response::success([
            'authenticated'        => $user !== null,
            'user'                 => $user,
            'csrf_token'           => Csrf::getToken(),
            'idle_timeout_seconds' => Auth::getIdleTimeout(),
            'remaining_seconds'    => Auth::getRemainingSeconds(),
            'expired'              => Auth::wasExpired(),
        ]);
    }

    public static function login(PDO $pdo): void
    {
        $body = Response::getJsonBody();
        $username = trim((string) ($body['username'] ?? ''));
        $password = (string) ($body['password'] ?? '');

        if ($username === '' || $password === '') {
            Response::error('Username dan password wajib diisi.', 422);
        }

        $ip = RateLimiter::getClientIp();
        $lockRemaining = RateLimiter::getLockRemainingSeconds($pdo, $ip, $username);
        if ($lockRemaining > 0) {
            $minutes = (int) ceil($lockRemaining / 60);
            Response::error(
                "Terlalu banyak percobaan login gagal. Akun dikunci sementara selama {$minutes} menit.",
                429,
                ['locked' => true, 'remaining_seconds' => $lockRemaining]
            );
        }

        $stmt = $pdo->prepare(
            'SELECT id, username, password_hash, nama_lengkap, nip, role, is_active
             FROM users
             WHERE username = :username
             LIMIT 1'
        );
        $stmt->execute(['username' => $username]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($password, (string) $user['password_hash'])) {
            $failInfo = RateLimiter::recordFailure($pdo, $ip, $username);
            AuditLogger::log($pdo, $user ? (int) $user['id'] : null, $username, 'LOGIN_FAILED', 'auth', null, [
                'attempts' => $failInfo['attempts'],
                'locked'   => $failInfo['locked'],
            ]);

            if ($failInfo['locked']) {
                Response::error(
                    'Login gagal 5 kali berturut-turut. Akses dikunci selama 15 menit.',
                    429,
                    $failInfo
                );
            }

            $sisa = RateLimiter::MAX_ATTEMPTS - $failInfo['attempts'];
            Response::error(
                "Username atau password salah. Sisa percobaan: {$sisa} kali.",
                401,
                $failInfo
            );
        }

        if ((int) $user['is_active'] !== 1) {
            Response::error('Akun Anda sedang dinonaktifkan. Hubungi Operator.', 403);
        }

        RateLimiter::reset($pdo, $ip, $username);
        $sessionUser = Auth::login($user);

        AuditLogger::log($pdo, $sessionUser['id'], $sessionUser['username'], 'LOGIN', 'auth', $sessionUser['id'], [
            'role' => $sessionUser['role'],
        ]);

        Response::success([
            'user'                 => $sessionUser,
            'csrf_token'           => Csrf::getToken(),
            'idle_timeout_seconds' => Auth::getIdleTimeout(),
            'remaining_seconds'    => Auth::getIdleTimeout(),
        ], 'Login berhasil.');
    }

    public static function logout(PDO $pdo): void
    {
        $user = Auth::user();
        if ($user !== null) {
            AuditLogger::log($pdo, $user['id'], $user['username'], 'LOGOUT', 'auth', $user['id']);
        }
        Auth::logout();
        Auth::startSession();

        Response::success([
            'csrf_token' => Csrf::getToken(),
        ], 'Logout berhasil.');
    }

    public static function changePassword(PDO $pdo): void
    {
        $sessionUser = Auth::requireAuth();
        $body = Response::getJsonBody();
        $currentPassword = (string) ($body['current_password'] ?? '');
        $newPassword = (string) ($body['new_password'] ?? '');

        if ($currentPassword === '' || strlen($newPassword) < 6) {
            Response::error('Password saat ini wajib diisi dan password baru minimal 6 karakter.', 422);
        }

        $stmt = $pdo->prepare('SELECT password_hash FROM users WHERE id = :id LIMIT 1');
        $stmt->execute(['id' => $sessionUser['id']]);
        $row = $stmt->fetch();

        if (!$row || !password_verify($currentPassword, (string) $row['password_hash'])) {
            Response::error('Password saat ini tidak sesuai.', 400);
        }

        $newHash = password_hash($newPassword, PASSWORD_DEFAULT);
        $upd = $pdo->prepare('UPDATE users SET password_hash = :hash WHERE id = :id');
        $upd->execute(['hash' => $newHash, 'id' => $sessionUser['id']]);

        AuditLogger::log($pdo, $sessionUser['id'], $sessionUser['username'], 'CHANGE_PASSWORD', 'users', $sessionUser['id']);
        Response::success(null, 'Password berhasil diperbarui.');
    }
}
