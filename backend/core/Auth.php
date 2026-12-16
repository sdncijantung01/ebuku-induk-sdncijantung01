<?php
declare(strict_types=1);

class Auth
{
    public const IDLE_TIMEOUT_SECONDS = 900; // 15 menit
    private static bool $sessionExpiredOnRequest = false;

    public static function isHttps(): bool
    {
        if (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off') {
            return true;
        }
        if ((int) ($_SERVER['SERVER_PORT'] ?? 80) === 443) {
            return true;
        }
        if (strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https') {
            return true;
        }
        return false;
    }

    public static function startSession(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            return;
        }

        $timeout = (int) env('SESSION_LIFETIME', self::IDLE_TIMEOUT_SECONDS);
        if ($timeout <= 0) {
            $timeout = self::IDLE_TIMEOUT_SECONDS;
        }

        ini_set('session.use_strict_mode', '1');
        ini_set('session.use_only_cookies', '1');
        ini_set('session.gc_maxlifetime', (string) max($timeout, 1800));

        session_name('EBUKU_SESSID');
        session_set_cookie_params([
            'lifetime' => 0,
            'path'     => '/',
            'domain'   => '',
            'secure'   => self::isHttps(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);

        session_start();

        // Cek idle timeout jika user sedang login
        if (!empty($_SESSION['user'])) {
            $lastActivity = (int) ($_SESSION['last_activity'] ?? 0);
            if ($lastActivity > 0 && (time() - $lastActivity) > $timeout) {
                self::$sessionExpiredOnRequest = true;
                $_SESSION = [];
                session_regenerate_id(true);
                Csrf::rotateToken();
                return;
            }
            $_SESSION['last_activity'] = time();
        }
    }

    public static function wasExpired(): bool
    {
        return self::$sessionExpiredOnRequest;
    }

    public static function getIdleTimeout(): int
    {
        $timeout = (int) env('SESSION_LIFETIME', self::IDLE_TIMEOUT_SECONDS);
        return $timeout > 0 ? $timeout : self::IDLE_TIMEOUT_SECONDS;
    }

    public static function getRemainingSeconds(): int
    {
        if (empty($_SESSION['user']) || empty($_SESSION['last_activity'])) {
            return 0;
        }
        $elapsed = time() - (int) $_SESSION['last_activity'];
        return max(0, self::getIdleTimeout() - $elapsed);
    }

    public static function user(): ?array
    {
        return $_SESSION['user'] ?? null;
    }

    public static function requireAuth(): array
    {
        $user = self::user();
        if ($user === null) {
            $msg = self::$sessionExpiredOnRequest
                ? 'Sesi berakhir karena tidak ada aktivitas selama 15 menit. Silakan login kembali.'
                : 'Autentikasi diperlukan. Silakan login.';
            Response::error($msg, 401);
        }
        return $user;
    }

    public static function requireRole(array $allowedRoles): array
    {
        $user = self::requireAuth();
        if (!in_array($user['role'], $allowedRoles, true)) {
            Response::error('Anda tidak memiliki izin untuk mengakses fitur ini.', 403);
        }
        return $user;
    }

    public static function login(array $userRow): array
    {
        session_regenerate_id(true);

        $sessionUser = [
            'id'           => (int) $userRow['id'],
            'username'     => (string) $userRow['username'],
            'nama_lengkap' => (string) $userRow['nama_lengkap'],
            'nip'          => $userRow['nip'] ?? null,
            'role'         => (string) $userRow['role'],
        ];

        $_SESSION['user'] = $sessionUser;
        $_SESSION['last_activity'] = time();
        Csrf::rotateToken();

        return $sessionUser;
    }

    public static function logout(): void
    {
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(
                session_name(),
                '',
                [
                    'expires'  => time() - 42000,
                    'path'     => $params['path'],
                    'domain'   => $params['domain'],
                    'secure'   => $params['secure'],
                    'httponly' => $params['httponly'],
                    'samesite' => $params['samesite'] ?? 'Lax',
                ]
            );
        }
        session_destroy();
    }
}
