<?php
declare(strict_types=1);

class Csrf
{
    public static function getToken(): string
    {
        if (empty($_SESSION['csrf_token']) || !is_string($_SESSION['csrf_token'])) {
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        }
        return $_SESSION['csrf_token'];
    }

    public static function rotateToken(): string
    {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        return $_SESSION['csrf_token'];
    }

    public static function verify(): void
    {
        $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
        if (in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) {
            return;
        }

        $headerToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
        $sessionToken = $_SESSION['csrf_token'] ?? '';

        if (
            !is_string($headerToken) ||
            !is_string($sessionToken) ||
            $headerToken === '' ||
            $sessionToken === '' ||
            !hash_equals($sessionToken, $headerToken)
        ) {
            Response::error('CSRF token tidak valid atau kedaluwarsa. Muat ulang halaman.', 403);
        }
    }
}
