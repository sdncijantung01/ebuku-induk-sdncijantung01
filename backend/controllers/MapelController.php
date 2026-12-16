<?php
declare(strict_types=1);

class MapelController
{
    public static function index(PDO $pdo): void
    {
        Auth::requireRole(['operator', 'guru', 'kepsek']);
        $activeOnly = ($_GET['active_only'] ?? '') === '1';

        $sql = 'SELECT id, kode, nama, singkatan, urutan, is_active FROM mapel';
        if ($activeOnly) {
            $sql .= ' WHERE is_active = 1';
        }
        $sql .= ' ORDER BY urutan ASC, id ASC';

        $rows = $pdo->query($sql)->fetchAll();
        foreach ($rows as &$r) {
            $r['id'] = (int) $r['id'];
            $r['urutan'] = (int) $r['urutan'];
            $r['is_active'] = (int) $r['is_active'] === 1;
        }
        Response::success($rows);
    }

    public static function store(PDO $pdo): void
    {
        $actor = Auth::requireRole(['operator']);
        $body = Response::getJsonBody();

        $kode = strtoupper(trim((string) ($body['kode'] ?? '')));
        $nama = trim((string) ($body['nama'] ?? ''));
        $singkatan = trim((string) ($body['singkatan'] ?? ''));
        $urutan = (int) ($body['urutan'] ?? 10);
        $isActive = isset($body['is_active']) ? ((bool) $body['is_active'] ? 1 : 0) : 1;

        if ($kode === '' || $nama === '' || $singkatan === '') {
            Response::error('Kode, nama, dan singkatan mata pelajaran wajib diisi.', 422);
        }

        $dup = $pdo->prepare('SELECT id FROM mapel WHERE kode = :kode LIMIT 1');
        $dup->execute(['kode' => $kode]);
        if ($dup->fetch()) {
            Response::error("Kode mapel '{$kode}' sudah digunakan.", 409);
        }

        $stmt = $pdo->prepare(
            'INSERT INTO mapel (kode, nama, singkatan, urutan, is_active)
             VALUES (:kode, :nama, :singkatan, :urutan, :is_active)'
        );
        $stmt->execute([
            'kode'      => $kode,
            'nama'      => $nama,
            'singkatan' => $singkatan,
            'urutan'    => $urutan,
            'is_active' => $isActive,
        ]);

        $id = (int) $pdo->lastInsertId();
        AuditLogger::log($pdo, $actor['id'], $actor['username'], 'CREATE_MAPEL', 'mapel', $id, [
            'kode' => $kode,
            'nama' => $nama,
        ]);

        Response::success(['id' => $id], 'Mata pelajaran berhasil ditambahkan.', 201);
    }

    public static function update(PDO $pdo, int $id): void
    {
        $actor = Auth::requireRole(['operator']);
        $body = Response::getJsonBody();

        $existing = $pdo->prepare('SELECT * FROM mapel WHERE id = :id LIMIT 1');
        $existing->execute(['id' => $id]);
        $current = $existing->fetch();
        if (!$current) {
            Response::error('Mata pelajaran tidak ditemukan.', 404);
        }

        $kode = strtoupper(trim((string) ($body['kode'] ?? $current['kode'])));
        $nama = trim((string) ($body['nama'] ?? $current['nama']));
        $singkatan = trim((string) ($body['singkatan'] ?? $current['singkatan']));
        $urutan = isset($body['urutan']) ? (int) $body['urutan'] : (int) $current['urutan'];
        $isActive = isset($body['is_active']) ? ((bool) $body['is_active'] ? 1 : 0) : (int) $current['is_active'];

        if ($kode === '' || $nama === '' || $singkatan === '') {
            Response::error('Kode, nama, dan singkatan mata pelajaran wajib diisi.', 422);
        }

        $dup = $pdo->prepare('SELECT id FROM mapel WHERE kode = :kode AND id != :id LIMIT 1');
        $dup->execute(['kode' => $kode, 'id' => $id]);
        if ($dup->fetch()) {
            Response::error("Kode mapel '{$kode}' sudah digunakan.", 409);
        }

        $stmt = $pdo->prepare(
            'UPDATE mapel
             SET kode = :kode, nama = :nama, singkatan = :singkatan, urutan = :urutan, is_active = :is_active
             WHERE id = :id'
        );
        $stmt->execute([
            'kode'      => $kode,
            'nama'      => $nama,
            'singkatan' => $singkatan,
            'urutan'    => $urutan,
            'is_active' => $isActive,
            'id'        => $id,
        ]);

        AuditLogger::log($pdo, $actor['id'], $actor['username'], 'UPDATE_MAPEL', 'mapel', $id, [
            'kode' => $kode,
            'nama' => $nama,
            'is_active' => $isActive === 1,
        ]);

        Response::success(null, 'Mata pelajaran berhasil diperbarui.');
    }

    public static function destroy(PDO $pdo, int $id): void
    {
        $actor = Auth::requireRole(['operator']);

        $check = $pdo->prepare('SELECT COUNT(*) FROM nilai_detail WHERE mapel_id = :id');
        $check->execute(['id' => $id]);
        $usedCount = (int) $check->fetchColumn();

        if ($usedCount > 0) {
            // Nonaktifkan saja agar data nilai historis tidak rusak
            $upd = $pdo->prepare('UPDATE mapel SET is_active = 0 WHERE id = :id');
            $upd->execute(['id' => $id]);
            AuditLogger::log($pdo, $actor['id'], $actor['username'], 'DEACTIVATE_MAPEL', 'mapel', $id, [
                'reason' => 'Sudah memiliki nilai siswa',
            ]);
            Response::success(['deactivated' => true], 'Mapel sudah memiliki data nilai sehingga dinonaktifkan (bukan dihapus permanen).');
        }

        $del = $pdo->prepare('DELETE FROM mapel WHERE id = :id');
        $del->execute(['id' => $id]);
        if ($del->rowCount() === 0) {
            Response::error('Mata pelajaran tidak ditemukan.', 404);
        }

        AuditLogger::log($pdo, $actor['id'], $actor['username'], 'DELETE_MAPEL', 'mapel', $id);
        Response::success(null, 'Mata pelajaran berhasil dihapus.');
    }

    public static function reorder(PDO $pdo): void
    {
        $actor = Auth::requireRole(['operator']);
        $body = Response::getJsonBody();
        $orderedIds = $body['ordered_ids'] ?? [];

        if (!is_array($orderedIds) || count($orderedIds) === 0) {
            Response::error('Daftar urutan mapel (ordered_ids) wajib diisi.', 422);
        }

        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare('UPDATE mapel SET urutan = :urutan WHERE id = :id');
            foreach (array_values($orderedIds) as $index => $rawId) {
                $id = (int) $rawId;
                if ($id <= 0) {
                    continue;
                }
                $stmt->execute([
                    'urutan' => $index + 1,
                    'id'     => $id,
                ]);
            }
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        AuditLogger::log($pdo, $actor['id'], $actor['username'], 'REORDER_MAPEL', 'mapel', null, [
            'ordered_ids' => array_map('intval', $orderedIds),
        ]);

        Response::success(null, 'Urutan mata pelajaran berhasil diperbarui.');
    }
}
