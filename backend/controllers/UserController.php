<?php
declare(strict_types=1);

class UserController
{
    private const ALLOWED_ROLES = ['operator', 'guru', 'kepsek'];

    public static function index(PDO $pdo): void
    {
        Auth::requireRole(['operator']);

        $rows = $pdo->query(
            'SELECT id, username, nama_lengkap, nip, role, is_active, created_at
             FROM users
             ORDER BY FIELD(role, "kepsek", "operator", "guru"), nama_lengkap ASC'
        )->fetchAll();

        foreach ($rows as &$r) {
            $r['id'] = (int) $r['id'];
            $r['is_active'] = (int) $r['is_active'] === 1;
        }

        Response::success($rows);
    }

    public static function store(PDO $pdo): void
    {
        $actor = Auth::requireRole(['operator']);
        $body = Response::getJsonBody();

        $username = trim((string) ($body['username'] ?? ''));
        $password = (string) ($body['password'] ?? '');
        $namaLengkap = trim((string) ($body['nama_lengkap'] ?? ''));
        $nip = trim((string) ($body['nip'] ?? ''));
        $role = (string) ($body['role'] ?? 'guru');
        $isActive = isset($body['is_active']) ? ((bool) $body['is_active'] ? 1 : 0) : 1;

        if ($username === '' || strlen($password) < 6 || $namaLengkap === '') {
            Response::error('Username, nama lengkap, dan password (minimal 6 karakter) wajib diisi.', 422);
        }
        if (!in_array($role, self::ALLOWED_ROLES, true)) {
            Response::error('Role tidak valid.', 422);
        }

        $dup = $pdo->prepare('SELECT id FROM users WHERE username = :username LIMIT 1');
        $dup->execute(['username' => $username]);
        if ($dup->fetch()) {
            Response::error("Username '{$username}' sudah digunakan.", 409);
        }

        $hash = password_hash($password, PASSWORD_DEFAULT);
        $stmt = $pdo->prepare(
            'INSERT INTO users (username, password_hash, nama_lengkap, nip, role, is_active, created_at)
             VALUES (:username, :hash, :nama, :nip, :role, :is_active, NOW())'
        );
        $stmt->execute([
            'username'  => $username,
            'hash'      => $hash,
            'nama'      => $namaLengkap,
            'nip'       => $nip !== '' ? $nip : null,
            'role'      => $role,
            'is_active' => $isActive,
        ]);

        $newId = (int) $pdo->lastInsertId();
        AuditLogger::log($pdo, $actor['id'], $actor['username'], 'CREATE_USER', 'users', $newId, [
            'username' => $username,
            'role'     => $role,
        ]);

        Response::success(['id' => $newId], 'Akun pengguna berhasil dibuat.', 201);
    }

    public static function update(PDO $pdo, int $id): void
    {
        $actor = Auth::requireRole(['operator']);
        $body = Response::getJsonBody();

        $stmt = $pdo->prepare('SELECT * FROM users WHERE id = :id LIMIT 1');
        $stmt->execute(['id' => $id]);
        $current = $stmt->fetch();
        if (!$current) {
            Response::error('Akun pengguna tidak ditemukan.', 404);
        }

        $namaLengkap = trim((string) ($body['nama_lengkap'] ?? $current['nama_lengkap']));
        $nip = array_key_exists('nip', $body) ? trim((string) ($body['nip'] ?? '')) : (string) ($current['nip'] ?? '');
        $role = (string) ($body['role'] ?? $current['role']);
        $isActive = isset($body['is_active']) ? ((bool) $body['is_active'] ? 1 : 0) : (int) $current['is_active'];
        $newPassword = (string) ($body['password'] ?? '');

        if ($namaLengkap === '') {
            Response::error('Nama lengkap wajib diisi.', 422);
        }
        if (!in_array($role, self::ALLOWED_ROLES, true)) {
            Response::error('Role tidak valid.', 422);
        }
        if ($id === $actor['id'] && $isActive === 0) {
            Response::error('Anda tidak dapat menonaktifkan akun Anda sendiri.', 400);
        }

        if ($newPassword !== '') {
            if (strlen($newPassword) < 6) {
                Response::error('Password baru minimal 6 karakter.', 422);
            }
            $hash = password_hash($newPassword, PASSWORD_DEFAULT);
            $upd = $pdo->prepare(
                'UPDATE users SET nama_lengkap = :nama, nip = :nip, role = :role, is_active = :active, password_hash = :hash WHERE id = :id'
            );
            $upd->execute([
                'nama'   => $namaLengkap,
                'nip'    => $nip !== '' ? $nip : null,
                'role'   => $role,
                'active' => $isActive,
                'hash'   => $hash,
                'id'     => $id,
            ]);
        } else {
            $upd = $pdo->prepare(
                'UPDATE users SET nama_lengkap = :nama, nip = :nip, role = :role, is_active = :active WHERE id = :id'
            );
            $upd->execute([
                'nama'   => $namaLengkap,
                'nip'    => $nip !== '' ? $nip : null,
                'role'   => $role,
                'active' => $isActive,
                'id'     => $id,
            ]);
        }

        AuditLogger::log($pdo, $actor['id'], $actor['username'], 'UPDATE_USER', 'users', $id, [
            'username'       => $current['username'],
            'role'           => $role,
            'is_active'      => $isActive === 1,
            'password_reset' => $newPassword !== '',
        ]);

        Response::success(null, 'Akun pengguna berhasil diperbarui.');
    }

    public static function destroy(PDO $pdo, int $id): void
    {
        $actor = Auth::requireRole(['operator']);
        if ($id === $actor['id']) {
            Response::error('Anda tidak dapat menghapus akun Anda sendiri.', 400);
        }

        $stmt = $pdo->prepare('SELECT username FROM users WHERE id = :id LIMIT 1');
        $stmt->execute(['id' => $id]);
        $target = $stmt->fetch();
        if (!$target) {
            Response::error('Akun pengguna tidak ditemukan.', 404);
        }

        $del = $pdo->prepare('DELETE FROM users WHERE id = :id');
        $del->execute(['id' => $id]);

        AuditLogger::log($pdo, $actor['id'], $actor['username'], 'DELETE_USER', 'users', $id, [
            'username' => $target['username'],
        ]);

        Response::success(null, 'Akun pengguna berhasil dihapus.');
    }
}
