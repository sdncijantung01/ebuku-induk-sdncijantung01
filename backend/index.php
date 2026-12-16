<?php
declare(strict_types=1);

require_once __DIR__ . '/config/env.php';
loadEnv(__DIR__ . '/.env');

date_default_timezone_set('Asia/Jakarta');

require_once __DIR__ . '/config/database.php';
require_once __DIR__ . '/core/Response.php';
require_once __DIR__ . '/core/Csrf.php';
require_once __DIR__ . '/core/Auth.php';
require_once __DIR__ . '/core/RateLimiter.php';
require_once __DIR__ . '/core/AuditLogger.php';

require_once __DIR__ . '/controllers/AuthController.php';
require_once __DIR__ . '/controllers/SiswaController.php';
require_once __DIR__ . '/controllers/MapelController.php';
require_once __DIR__ . '/controllers/NilaiController.php';
require_once __DIR__ . '/controllers/UserController.php';
require_once __DIR__ . '/controllers/AuditController.php';

try {
    Auth::startSession();

    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    if ($method === 'OPTIONS') {
        http_response_code(204);
        exit;
    }

    // Validasi CSRF untuk semua mutasi (POST, PUT, PATCH, DELETE)
    Csrf::verify();

    // Resolusi route dari .htaccess (?route=...) atau REQUEST_URI (/api/...)
    $route = (string) ($_GET['route'] ?? '');
    if ($route === '') {
        $uriPath = (string) parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
        $route = preg_replace('#^/api/?#', '', $uriPath) ?? '';
    }
    $route = trim($route, '/');

    // Health check ringan tanpa DB
    if ($method === 'GET' && $route === 'health') {
        Response::success(['status' => 'ok', 'time' => date('c')]);
    }

    // Session endpoint (juga berfungsi tanpa perlu koneksi DB jika belum login)
    if ($method === 'GET' && $route === 'auth/session') {
        AuthController::session();
    }

    $pdo = Database::getConnection();

    // --- AUTH ---
    if ($method === 'POST' && $route === 'auth/login') {
        AuthController::login($pdo);
    }
    if ($method === 'POST' && $route === 'auth/logout') {
        AuthController::logout($pdo);
    }
    if ($method === 'POST' && $route === 'auth/change-password') {
        AuthController::changePassword($pdo);
    }

    // --- DASHBOARD & SISWA ---
    if ($method === 'GET' && $route === 'siswa/dashboard') {
        SiswaController::dashboard($pdo);
    }
    if ($method === 'GET' && $route === 'siswa/filters') {
        SiswaController::filters($pdo);
    }
    if ($method === 'GET' && $route === 'siswa') {
        SiswaController::index($pdo);
    }
    if ($method === 'POST' && $route === 'siswa') {
        SiswaController::store($pdo);
    }
    if ($method === 'POST' && $route === 'siswa/import') {
        SiswaController::importBulk($pdo);
    }
    if ($method === 'GET' && preg_match('#^siswa/(\d+)$#', $route, $m)) {
        SiswaController::show($pdo, (int) $m[1]);
    }
    if ($method === 'PUT' && preg_match('#^siswa/(\d+)$#', $route, $m)) {
        SiswaController::update($pdo, (int) $m[1]);
    }
    if ($method === 'DELETE' && preg_match('#^siswa/(\d+)$#', $route, $m)) {
        SiswaController::softDelete($pdo, (int) $m[1]);
    }
    if ($method === 'POST' && preg_match('#^siswa/(\d+)/restore$#', $route, $m)) {
        SiswaController::restore($pdo, (int) $m[1]);
    }
    if ($method === 'DELETE' && preg_match('#^siswa/(\d+)/permanent$#', $route, $m)) {
        SiswaController::permanentDelete($pdo, (int) $m[1]);
    }
    if ($method === 'POST' && preg_match('#^siswa/(\d+)/foto$#', $route, $m)) {
        SiswaController::uploadFoto($pdo, (int) $m[1]);
    }

    // --- MAPEL ---
    if ($method === 'GET' && $route === 'mapel') {
        MapelController::index($pdo);
    }
    if ($method === 'POST' && $route === 'mapel') {
        MapelController::store($pdo);
    }
    if ($method === 'POST' && $route === 'mapel/reorder') {
        MapelController::reorder($pdo);
    }
    if ($method === 'PUT' && preg_match('#^mapel/(\d+)$#', $route, $m)) {
        MapelController::update($pdo, (int) $m[1]);
    }
    if ($method === 'DELETE' && preg_match('#^mapel/(\d+)$#', $route, $m)) {
        MapelController::destroy($pdo, (int) $m[1]);
    }

    // --- NILAI ---
    if ($method === 'GET' && $route === 'nilai/grid') {
        NilaiController::grid($pdo);
    }
    if ($method === 'POST' && $route === 'nilai/grid-row') {
        NilaiController::saveGridRow($pdo);
    }
    if ($method === 'GET' && $route === 'nilai/template-data') {
        NilaiController::templateData($pdo);
    }
    if ($method === 'POST' && $route === 'nilai/import') {
        NilaiController::importBulk($pdo);
    }
    if ($method === 'GET' && $route === 'nilai/export') {
        NilaiController::exportAll($pdo);
    }
    if ($method === 'GET' && $route === 'nilai/cetak-massal') {
        NilaiController::cetakMassal($pdo);
    }
    if ($method === 'GET' && preg_match('#^nilai/siswa/(\d+)$#', $route, $m)) {
        NilaiController::bySiswa($pdo, (int) $m[1]);
    }

    // --- USERS ---
    if ($method === 'GET' && $route === 'users') {
        UserController::index($pdo);
    }
    if ($method === 'POST' && $route === 'users') {
        UserController::store($pdo);
    }
    if ($method === 'PUT' && preg_match('#^users/(\d+)$#', $route, $m)) {
        UserController::update($pdo, (int) $m[1]);
    }
    if ($method === 'DELETE' && preg_match('#^users/(\d+)$#', $route, $m)) {
        UserController::destroy($pdo, (int) $m[1]);
    }

    // --- AUDIT LOGS ---
    if ($method === 'GET' && $route === 'audit-logs') {
        AuditController::index($pdo);
    }

    Response::error('Endpoint API tidak ditemukan.', 404);
} catch (Throwable $e) {
    $isLocal = env('APP_ENV', 'production') === 'local';
    $message = $isLocal
        ? 'Server Error: ' . $e->getMessage()
        : 'Terjadi kesalahan internal pada server.';
    Response::error($message, 500);
}
