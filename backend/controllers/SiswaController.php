<?php
declare(strict_types=1);

class SiswaController
{
    private const ALLOWED_STATUS = ['Aktif', 'Mutasi Keluar', 'Lulus'];
    private const ALLOWED_JK = ['L', 'P'];

    public static function dashboard(PDO $pdo): void
    {
        $user = Auth::requireRole(['operator', 'guru', 'kepsek']);

        $summarySql = "
            SELECT
                COUNT(CASE WHEN deleted_at IS NULL AND status = 'Aktif' THEN 1 END) AS total_aktif,
                COUNT(CASE WHEN deleted_at IS NULL AND status = 'Aktif' AND jk = 'L' THEN 1 END) AS aktif_l,
                COUNT(CASE WHEN deleted_at IS NULL AND status = 'Aktif' AND jk = 'P' THEN 1 END) AS aktif_p,
                COUNT(CASE WHEN deleted_at IS NULL AND status = 'Mutasi Keluar' THEN 1 END) AS total_mutasi,
                COUNT(CASE WHEN deleted_at IS NULL AND status = 'Lulus' THEN 1 END) AS total_lulus,
                COUNT(CASE WHEN deleted_at IS NULL THEN 1 END) AS total_semua,
                COUNT(CASE WHEN deleted_at IS NOT NULL THEN 1 END) AS total_sampah
            FROM siswa
        ";
        $stats = $pdo->query($summarySql)->fetch() ?: [];
        foreach ($stats as $k => $v) {
            $stats[$k] = (int) $v;
        }
        if ($user['role'] !== 'operator') {
            $stats['total_sampah'] = 0;
        }

        // Sebaran per Tahun Masuk + progres kelengkapan nilai
        $cohortSql = "
            SELECT
                COALESCE(NULLIF(TRIM(s.tahun_masuk), ''), 'Tidak Diketahui') AS tahun_masuk,
                COUNT(DISTINCT s.id) AS total_siswa,
                COUNT(DISTINCT CASE WHEN s.status = 'Aktif' THEN s.id END) AS aktif,
                COUNT(DISTINCT CASE WHEN s.jk = 'L' THEN s.id END) AS laki,
                COUNT(DISTINCT CASE WHEN s.jk = 'P' THEN s.id END) AS perempuan,
                COUNT(DISTINCT ns.siswa_id) AS siswa_punya_nilai,
                COUNT(DISTINCT CASE WHEN s.nis IS NOT NULL AND TRIM(s.nis) != '' THEN s.id END) AS siswa_punya_nis
            FROM siswa s
            LEFT JOIN nilai_semester ns ON ns.siswa_id = s.id
            WHERE s.deleted_at IS NULL
            GROUP BY COALESCE(NULLIF(TRIM(s.tahun_masuk), ''), 'Tidak Diketahui')
            ORDER BY tahun_masuk DESC
        ";
        $cohorts = $pdo->query($cohortSql)->fetchAll();
        foreach ($cohorts as &$c) {
            $c['total_siswa'] = (int) $c['total_siswa'];
            $c['aktif'] = (int) $c['aktif'];
            $c['laki'] = (int) $c['laki'];
            $c['perempuan'] = (int) $c['perempuan'];
            $c['siswa_punya_nilai'] = (int) $c['siswa_punya_nilai'];
            $c['siswa_punya_nis'] = (int) $c['siswa_punya_nis'];
            $c['persen_nilai'] = $c['total_siswa'] > 0
                ? round(($c['siswa_punya_nilai'] / $c['total_siswa']) * 100, 1)
                : 0.0;
        }

        // Aktivitas terbaru hanya untuk operator & kepsek (sesuai RBAC)
        $recentLogs = [];
        if (in_array($user['role'], ['operator', 'kepsek'], true)) {
            $recentLogs = $pdo->query(
                'SELECT id, username, action, entity, entity_id, details, created_at
                 FROM audit_logs
                 ORDER BY id DESC
                 LIMIT 8'
            )->fetchAll();
        }

        Response::success([
            'stats'       => $stats,
            'cohorts'     => $cohorts,
            'recent_logs' => $recentLogs,
        ]);
    }

    public static function filters(PDO $pdo): void
    {
        Auth::requireRole(['operator', 'guru', 'kepsek']);

        $years = $pdo->query(
            "SELECT DISTINCT tahun_masuk
             FROM siswa
             WHERE deleted_at IS NULL AND tahun_masuk IS NOT NULL AND TRIM(tahun_masuk) != ''
             ORDER BY tahun_masuk DESC"
        )->fetchAll(PDO::FETCH_COLUMN);

        Response::success([
            'tahun_masuk' => array_values($years),
        ]);
    }

    public static function index(PDO $pdo): void
    {
        $user = Auth::requireRole(['operator', 'guru', 'kepsek']);

        $search = trim((string) ($_GET['search'] ?? ''));
        $tahunMasuk = trim((string) ($_GET['tahun_masuk'] ?? ''));
        $jk = trim((string) ($_GET['jk'] ?? ''));
        $status = trim((string) ($_GET['status'] ?? ''));
        $hasNis = trim((string) ($_GET['has_nis'] ?? ''));
        $hasNilai = trim((string) ($_GET['has_nilai'] ?? ''));
        $deleted = ($_GET['deleted'] ?? '0') === '1';
        $fillNis = ($_GET['fill_nis'] ?? '0') === '1';
        $onlyEmptyNis = ($_GET['only_empty_nis'] ?? '0') === '1';

        if ($deleted && $user['role'] !== 'operator') {
            Response::error('Hanya Operator yang dapat mengakses Arsip Sampah.', 403);
        }

        $page = max(1, (int) ($_GET['page'] ?? 1));
        $perPage = min(1000, max(1, (int) ($_GET['per_page'] ?? 20)));
        $offset = ($page - 1) * $perPage;

        $sortBy = (string) ($_GET['sort_by'] ?? 'nama');
        $sortDir = strtolower((string) ($_GET['sort_dir'] ?? 'asc')) === 'desc' ? 'DESC' : 'ASC';

        // Mode Urutan NIS Lengkap (mulai dari 3000 ke atas tanpa nomor yang terlewat)
        if (
            $fillNis &&
            !$deleted &&
            $search === '' &&
            $tahunMasuk === '' &&
            $jk === '' &&
            $status === '' &&
            $hasNis === '' &&
            $hasNilai === ''
        ) {
            self::respondWithNisSequence($pdo, $page, $perPage, $offset, $sortDir, $onlyEmptyNis);
        }

        $where = [];
        $params = [];

        $where[] = $deleted ? 's.deleted_at IS NOT NULL' : 's.deleted_at IS NULL';

        if ($search !== '') {
            $where[] = '(s.nama LIKE :q1 OR s.nis LIKE :q2 OR s.nisn LIKE :q3 OR s.nik LIKE :q4 OR s.ayah LIKE :q5 OR s.ibu LIKE :q6)';
            $like = '%' . $search . '%';
            $params['q1'] = $like;
            $params['q2'] = $like;
            $params['q3'] = $like;
            $params['q4'] = $like;
            $params['q5'] = $like;
            $params['q6'] = $like;
        }

        if ($tahunMasuk !== '') {
            $where[] = 's.tahun_masuk = :tahun_masuk';
            $params['tahun_masuk'] = $tahunMasuk;
        }

        if (in_array($jk, self::ALLOWED_JK, true)) {
            $where[] = 's.jk = :jk';
            $params['jk'] = $jk;
        }

        if (in_array($status, self::ALLOWED_STATUS, true)) {
            $where[] = 's.status = :status';
            $params['status'] = $status;
        }

        if ($hasNis === '1') {
            $where[] = "(s.nis IS NOT NULL AND TRIM(s.nis) != '')";
        } elseif ($hasNis === '0') {
            $where[] = "(s.nis IS NULL OR TRIM(s.nis) = '')";
        }

        if ($hasNilai === '1') {
            $where[] = 'EXISTS (SELECT 1 FROM nilai_semester ns WHERE ns.siswa_id = s.id)';
        } elseif ($hasNilai === '0') {
            $where[] = 'NOT EXISTS (SELECT 1 FROM nilai_semester ns WHERE ns.siswa_id = s.id)';
        }

        $whereSql = implode(' AND ', $where);

        $orderSql = match ($sortBy) {
            'nis'         => "(s.nis IS NULL OR TRIM(s.nis) = '') ASC, s.nis {$sortDir}, s.nama ASC",
            'nisn'        => "(s.nisn IS NULL OR TRIM(s.nisn) = '') ASC, s.nisn {$sortDir}, s.nama ASC",
            'tahun_masuk' => "s.tahun_masuk {$sortDir}, s.nama ASC",
            'kelas'       => "s.kelas {$sortDir}, s.nama ASC",
            'created_at'  => "s.created_at {$sortDir}",
            'updated_at'  => "s.updated_at {$sortDir}",
            default       => "s.nama {$sortDir}",
        };

        $countStmt = $pdo->prepare("SELECT COUNT(*) FROM siswa s WHERE {$whereSql}");
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();

        $sql = "
            SELECT
                s.*,
                (SELECT COUNT(*) FROM nilai_semester ns WHERE ns.siswa_id = s.id) AS jumlah_semester
            FROM siswa s
            WHERE {$whereSql}
            ORDER BY {$orderSql}
            LIMIT :limit OFFSET :offset
        ";

        $stmt = $pdo->prepare($sql);
        foreach ($params as $k => $v) {
            $stmt->bindValue(':' . $k, $v);
        }
        $stmt->bindValue(':limit', $perPage, PDO::PARAM_INT);
        $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
        $stmt->execute();

        $rows = $stmt->fetchAll();
        foreach ($rows as &$row) {
            $row['id'] = (int) $row['id'];
            $row['jumlah_semester'] = (int) $row['jumlah_semester'];
            $row['is_empty_slot'] = false;
        }

        // Jika mencari nomor NIS >= 3000 dalam mode fill_nis dan belum ada di DB, tampilkan slot kosongnya
        if (
            $fillNis &&
            !$deleted &&
            count($rows) === 0 &&
            preg_match('/^\d{4,6}$/', $search) &&
            (int) $search >= 3000
        ) {
            $rows = [self::buildEmptyNisSlot((int) $search)];
            $total = 1;
        }

        Response::success([
            'items' => $rows,
            'meta'  => [
                'total'       => $total,
                'page'        => $page,
                'per_page'    => $perPage,
                'total_pages' => max(1, (int) ceil($total / $perPage)),
            ],
        ]);
    }

    private static function respondWithNisSequence(
        PDO $pdo,
        int $page,
        int $perPage,
        int $offset,
        string $sortDir,
        bool $onlyEmptyNis = false
    ): never {
        $minNis = 3000;
        $maxStmt = $pdo->query(
            "SELECT MAX(CAST(TRIM(nis) AS UNSIGNED))
             FROM siswa
             WHERE deleted_at IS NULL
               AND TRIM(nis) REGEXP '^[0-9]+$'
               AND CAST(TRIM(nis) AS UNSIGNED) >= 3000"
        );
        $maxFound = (int) $maxStmt->fetchColumn();
        $maxNis = max($minNis, $maxFound);

        if ($onlyEmptyNis) {
            $existingNums = $pdo->query(
                "SELECT DISTINCT CAST(TRIM(nis) AS UNSIGNED)
                 FROM siswa
                 WHERE deleted_at IS NULL
                   AND TRIM(nis) REGEXP '^[0-9]+$'
                   AND CAST(TRIM(nis) AS UNSIGNED) >= 3000"
            )->fetchAll(PDO::FETCH_COLUMN);

            $existingSet = [];
            foreach ($existingNums as $n) {
                $existingSet[(int) $n] = true;
            }

            $missing = [];
            for ($n = $minNis; $n <= $maxNis; $n++) {
                if (!isset($existingSet[$n])) {
                    $missing[] = $n;
                }
            }
            if ($sortDir === 'DESC') {
                $missing = array_reverse($missing);
            }

            $total = count($missing);
            $slice = array_slice($missing, $offset, $perPage);
            $items = array_map(static fn(int $num) => self::buildEmptyNisSlot($num), $slice);

            Response::success([
                'items' => $items,
                'meta'  => [
                    'total'       => $total,
                    'page'        => $page,
                    'per_page'    => $perPage,
                    'total_pages' => max(1, (int) ceil($total / $perPage)),
                ],
            ]);
        }

        $total = ($maxNis - $minNis) + 1;

        $nisRange = [];
        if ($sortDir === 'DESC') {
            $start = $maxNis - $offset;
            if ($start >= $minNis) {
                $end = max($minNis, $start - $perPage + 1);
                $nisRange = range($start, $end, -1);
            }
        } else {
            $start = $minNis + $offset;
            if ($start <= $maxNis) {
                $end = min($maxNis, $start + $perPage - 1);
                $nisRange = range($start, $end);
            }
        }

        $byNis = [];
        if (count($nisRange) > 0) {
            $placeholders = implode(',', array_fill(0, count($nisRange), '?'));
            $stmt = $pdo->prepare(
                "SELECT s.*,
                        (SELECT COUNT(*) FROM nilai_semester ns WHERE ns.siswa_id = s.id) AS jumlah_semester
                 FROM siswa s
                 WHERE s.deleted_at IS NULL AND TRIM(s.nis) IN ({$placeholders})"
            );
            $stmt->execute(array_map('strval', $nisRange));
            foreach ($stmt->fetchAll() as $row) {
                $row['id'] = (int) $row['id'];
                $row['jumlah_semester'] = (int) $row['jumlah_semester'];
                $row['is_empty_slot'] = false;
                $byNis[trim((string) $row['nis'])] = $row;
            }
        }

        $items = [];
        foreach ($nisRange as $num) {
            $key = (string) $num;
            $items[] = $byNis[$key] ?? self::buildEmptyNisSlot($num);
        }

        Response::success([
            'items' => $items,
            'meta'  => [
                'total'       => $total,
                'page'        => $page,
                'per_page'    => $perPage,
                'total_pages' => max(1, (int) ceil($total / $perPage)),
            ],
        ]);
    }

    private static function buildEmptyNisSlot(int $nisNum): array
    {
        return [
            'id'              => null,
            'is_empty_slot'   => true,
            'nis'             => (string) $nisNum,
            'nisn'            => null,
            'nik'             => null,
            'nama'            => '',
            'jk'              => 'L',
            'tempat_lahir'    => null,
            'tanggal_lahir'   => null,
            'agama'           => null,
            'alamat'          => null,
            'ayah'            => null,
            'ibu'             => null,
            'pekerjaan_ortu'  => null,
            'telp_ortu'       => null,
            'goldar'          => null,
            'fisik'           => null,
            'asal_tk'         => null,
            'tgl_masuk'       => null,
            'tahun_masuk'     => null,
            'kelas'           => null,
            'status'          => 'Aktif',
            'foto_url'        => null,
            'deleted_at'      => null,
            'jumlah_semester' => 0,
        ];
    }

    public static function show(PDO $pdo, int $id): void
    {
        Auth::requireRole(['operator', 'guru', 'kepsek']);

        $stmt = $pdo->prepare('SELECT * FROM siswa WHERE id = :id LIMIT 1');
        $stmt->execute(['id' => $id]);
        $siswa = $stmt->fetch();

        if (!$siswa) {
            Response::error('Data siswa tidak ditemukan.', 404);
        }
        $siswa['id'] = (int) $siswa['id'];

        $rombelStmt = $pdo->prepare(
            'SELECT * FROM rombel_riwayat WHERE siswa_id = :id ORDER BY tahun_ajaran ASC, id ASC'
        );
        $rombelStmt->execute(['id' => $id]);
        $rombel = $rombelStmt->fetchAll();

        $kepsek = self::getActiveKepsek($pdo);

        Response::success([
            'siswa'          => $siswa,
            'rombel_riwayat' => $rombel,
            'kepsek'         => $kepsek,
        ]);
    }

    public static function store(PDO $pdo): void
    {
        $actor = Auth::requireRole(['operator']);
        $body = Response::getJsonBody();
        $data = self::sanitizeSiswaPayload($body, true);

        self::assertUniqueIdentifiers($pdo, $data['nis'], $data['nisn'], null);

        $sql = "
            INSERT INTO siswa (
                nis, nisn, nik, nama, jk, tempat_lahir, tanggal_lahir, agama, alamat,
                ayah, ibu, pekerjaan_ortu, telp_ortu, goldar, fisik, asal_tk,
                tgl_masuk, tahun_masuk, kelas, status, created_at, updated_at
            ) VALUES (
                :nis, :nisn, :nik, :nama, :jk, :tempat_lahir, :tanggal_lahir, :agama, :alamat,
                :ayah, :ibu, :pekerjaan_ortu, :telp_ortu, :goldar, :fisik, :asal_tk,
                :tgl_masuk, :tahun_masuk, :kelas, :status, NOW(), NOW()
            )
        ";

        $stmt = $pdo->prepare($sql);
        $stmt->execute($data);
        $newId = (int) $pdo->lastInsertId();

        AuditLogger::log($pdo, $actor['id'], $actor['username'], 'CREATE_SISWA', 'siswa', $newId, [
            'nama' => $data['nama'],
            'nisn' => $data['nisn'],
        ]);

        Response::success(['id' => $newId], 'Data siswa berhasil ditambahkan.', 201);
    }

    public static function update(PDO $pdo, int $id): void
    {
        $actor = Auth::requireRole(['operator']);

        $existing = $pdo->prepare('SELECT id FROM siswa WHERE id = :id LIMIT 1');
        $existing->execute(['id' => $id]);
        if (!$existing->fetch()) {
            Response::error('Data siswa tidak ditemukan.', 404);
        }

        $body = Response::getJsonBody();
        $data = self::sanitizeSiswaPayload($body, true);

        self::assertUniqueIdentifiers($pdo, $data['nis'], $data['nisn'], $id);

        $data['id'] = $id;
        $sql = "
            UPDATE siswa SET
                nis = :nis,
                nisn = :nisn,
                nik = :nik,
                nama = :nama,
                jk = :jk,
                tempat_lahir = :tempat_lahir,
                tanggal_lahir = :tanggal_lahir,
                agama = :agama,
                alamat = :alamat,
                ayah = :ayah,
                ibu = :ibu,
                pekerjaan_ortu = :pekerjaan_ortu,
                telp_ortu = :telp_ortu,
                goldar = :goldar,
                fisik = :fisik,
                asal_tk = :asal_tk,
                tgl_masuk = :tgl_masuk,
                tahun_masuk = :tahun_masuk,
                kelas = :kelas,
                status = :status,
                updated_at = NOW()
            WHERE id = :id
        ";

        $stmt = $pdo->prepare($sql);
        $stmt->execute($data);

        AuditLogger::log($pdo, $actor['id'], $actor['username'], 'UPDATE_SISWA', 'siswa', $id, [
            'nama' => $data['nama'],
            'nisn' => $data['nisn'],
        ]);

        Response::success(null, 'Data siswa berhasil diperbarui.');
    }

    public static function softDelete(PDO $pdo, int $id): void
    {
        $actor = Auth::requireRole(['operator']);

        $stmt = $pdo->prepare('SELECT id, nama FROM siswa WHERE id = :id AND deleted_at IS NULL LIMIT 1');
        $stmt->execute(['id' => $id]);
        $siswa = $stmt->fetch();
        if (!$siswa) {
            Response::error('Data siswa tidak ditemukan atau sudah berada di Arsip Sampah.', 404);
        }

        $upd = $pdo->prepare('UPDATE siswa SET deleted_at = NOW(), updated_at = NOW() WHERE id = :id');
        $upd->execute(['id' => $id]);

        AuditLogger::log($pdo, $actor['id'], $actor['username'], 'SOFT_DELETE_SISWA', 'siswa', $id, [
            'nama' => $siswa['nama'],
        ]);

        Response::success(null, 'Data siswa dipindahkan ke Arsip Sampah.');
    }

    public static function restore(PDO $pdo, int $id): void
    {
        $actor = Auth::requireRole(['operator']);

        $stmt = $pdo->prepare('SELECT id, nama FROM siswa WHERE id = :id AND deleted_at IS NOT NULL LIMIT 1');
        $stmt->execute(['id' => $id]);
        $siswa = $stmt->fetch();
        if (!$siswa) {
            Response::error('Data siswa tidak ditemukan di Arsip Sampah.', 404);
        }

        $upd = $pdo->prepare('UPDATE siswa SET deleted_at = NULL, updated_at = NOW() WHERE id = :id');
        $upd->execute(['id' => $id]);

        AuditLogger::log($pdo, $actor['id'], $actor['username'], 'RESTORE_SISWA', 'siswa', $id, [
            'nama' => $siswa['nama'],
        ]);

        Response::success(null, 'Data siswa berhasil dipulihkan.');
    }

    public static function permanentDelete(PDO $pdo, int $id): void
    {
        $actor = Auth::requireRole(['operator']);

        $stmt = $pdo->prepare('SELECT id, nama, foto_url, deleted_at FROM siswa WHERE id = :id LIMIT 1');
        $stmt->execute(['id' => $id]);
        $siswa = $stmt->fetch();
        if (!$siswa) {
            Response::error('Data siswa tidak ditemukan.', 404);
        }
        if ($siswa['deleted_at'] === null) {
            Response::error('Hapus permanen hanya diperbolehkan untuk data yang sudah berada di Arsip Sampah.', 400);
        }

        $pdo->beginTransaction();
        try {
            $pdo->prepare(
                'DELETE nd FROM nilai_detail nd
                 INNER JOIN nilai_semester ns ON ns.id = nd.nilai_semester_id
                 WHERE ns.siswa_id = :id'
            )->execute(['id' => $id]);
            $pdo->prepare('DELETE FROM nilai_semester WHERE siswa_id = :id')->execute(['id' => $id]);
            $pdo->prepare('DELETE FROM rombel_riwayat WHERE siswa_id = :id')->execute(['id' => $id]);
            $pdo->prepare('DELETE FROM siswa WHERE id = :id')->execute(['id' => $id]);
            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }

        if (!empty($siswa['foto_url'])) {
            self::deleteLocalFoto((string) $siswa['foto_url']);
        }

        AuditLogger::log($pdo, $actor['id'], $actor['username'], 'PERMANENT_DELETE_SISWA', 'siswa', $id, [
            'nama' => $siswa['nama'],
        ]);

        Response::success(null, 'Data siswa berhasil dihapus secara permanen.');
    }

    public static function uploadFoto(PDO $pdo, int $id): void
    {
        $actor = Auth::requireRole(['operator']);

        $stmt = $pdo->prepare('SELECT id, nama, foto_url FROM siswa WHERE id = :id LIMIT 1');
        $stmt->execute(['id' => $id]);
        $siswa = $stmt->fetch();
        if (!$siswa) {
            Response::error('Data siswa tidak ditemukan.', 404);
        }

        if (empty($_FILES['foto']) || !is_array($_FILES['foto'])) {
            Response::error('File foto tidak ditemukan.', 422);
        }

        $file = $_FILES['foto'];
        if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            Response::error('Gagal mengunggah file foto.', 400);
        }

        $maxSize = 512 * 1024; // 512 KB (browser sudah kompres ke WebP < 150 KB)
        if ((int) $file['size'] > $maxSize) {
            Response::error('Ukuran file foto maksimal 512 KB.', 422);
        }

        $finfo = new finfo(FILEINFO_MIME_TYPE);
        $mime = $finfo->file((string) $file['tmp_name']);
        $extMap = [
            'image/webp' => 'webp',
            'image/jpeg' => 'jpg',
            'image/png'  => 'png',
        ];
        if (!isset($extMap[$mime])) {
            Response::error('Format foto harus WebP, JPG, atau PNG.', 422);
        }

        $uploadDir = self::getUploadDir();
        if (!is_dir($uploadDir) && !mkdir($uploadDir, 0755, true) && !is_dir($uploadDir)) {
            Response::error('Gagal menyiapkan direktori penyimpanan foto.', 500);
        }

        $filename = sprintf('siswa_%d_%s.%s', $id, bin2hex(random_bytes(6)), $extMap[$mime]);
        $destPath = $uploadDir . DIRECTORY_SEPARATOR . $filename;

        if (!move_uploaded_file((string) $file['tmp_name'], $destPath)) {
            Response::error('Gagal menyimpan file foto di server.', 500);
        }

        $publicUrl = '/uploads/foto_siswa/' . $filename;
        $upd = $pdo->prepare('UPDATE siswa SET foto_url = :foto_url, updated_at = NOW() WHERE id = :id');
        $upd->execute(['foto_url' => $publicUrl, 'id' => $id]);

        if (!empty($siswa['foto_url'])) {
            self::deleteLocalFoto((string) $siswa['foto_url']);
        }

        AuditLogger::log($pdo, $actor['id'], $actor['username'], 'UPLOAD_FOTO_SISWA', 'siswa', $id, [
            'nama'     => $siswa['nama'],
            'foto_url' => $publicUrl,
        ]);

        Response::success(['foto_url' => $publicUrl], 'Pasfoto siswa berhasil diunggah.');
    }

    public static function importBulk(PDO $pdo): void
    {
        @set_time_limit(120);
        $actor = Auth::requireRole(['operator']);
        $body = Response::getJsonBody();
        $rows = $body['rows'] ?? [];

        $rawMode = $body['mode'] ?? $body['duplicate_mode'] ?? $body['dupMode'] ?? null;
        $overwriteFlag = $body['overwrite'] ?? $body['overwrite_existing'] ?? null;
        $isUpdateDuplicate = in_array($rawMode, ['update_duplicate', 'update', 'overwrite'], true)
            || $overwriteFlag === true
            || $overwriteFlag === 'true'
            || $overwriteFlag === 1;
        $mode = $isUpdateDuplicate ? 'update_duplicate' : 'skip_duplicate';

        if (!is_array($rows) || count($rows) === 0) {
            Response::error('Tidak ada data baris untuk diimpor.', 422);
        }
        if (count($rows) > 2000) {
            Response::error('Maksimal 2000 baris per sekali impor.', 422);
        }

        $inserted = 0;
        $updated = 0;
        $skipped = 0;
        $failed = 0;
        $errors = [];

        // Cek NISN tanpa filter deleted_at IS NULL agar data di Arsip Sampah tidak memicu duplicate key error
        $findByNisn = $pdo->prepare('SELECT id, deleted_at, tahun_masuk FROM siswa WHERE nisn = :nisn LIMIT 1');
        $insertStmt = $pdo->prepare("
            INSERT INTO siswa (
                nis, nisn, nik, nama, jk, tempat_lahir, tanggal_lahir, agama, alamat,
                ayah, ibu, pekerjaan_ortu, telp_ortu, goldar, fisik, asal_tk,
                tgl_masuk, tahun_masuk, kelas, status, created_at, updated_at
            ) VALUES (
                :nis, :nisn, :nik, :nama, :jk, :tempat_lahir, :tanggal_lahir, :agama, :alamat,
                :ayah, :ibu, :pekerjaan_ortu, :telp_ortu, :goldar, :fisik, :asal_tk,
                :tgl_masuk, :tahun_masuk, :kelas, :status, NOW(), NOW()
            )
        ");
        $updateStmt = $pdo->prepare("
            UPDATE siswa SET
                nis = COALESCE(:nis, nis),
                nik = COALESCE(:nik, nik),
                nama = :nama,
                jk = :jk,
                tempat_lahir = COALESCE(:tempat_lahir, tempat_lahir),
                tanggal_lahir = COALESCE(:tanggal_lahir, tanggal_lahir),
                agama = COALESCE(:agama, agama),
                alamat = COALESCE(:alamat, alamat),
                ayah = COALESCE(:ayah, ayah),
                ibu = COALESCE(:ibu, ibu),
                pekerjaan_ortu = COALESCE(:pekerjaan_ortu, pekerjaan_ortu),
                telp_ortu = COALESCE(:telp_ortu, telp_ortu),
                goldar = COALESCE(:goldar, goldar),
                fisik = COALESCE(:fisik, fisik),
                asal_tk = COALESCE(:asal_tk, asal_tk),
                tgl_masuk = COALESCE(:tgl_masuk, tgl_masuk),
                tahun_masuk = :tahun_masuk,
                kelas = COALESCE(:kelas, kelas),
                status = :status,
                deleted_at = NULL,
                updated_at = NOW()
            WHERE id = :id
        ");

        $pdo->beginTransaction();
        try {
            foreach ($rows as $idx => $rawRow) {
                $rowNum = $idx + 1;
                if (!is_array($rawRow)) {
                    $skipped++;
                    continue;
                }

                try {
                    $clean = self::sanitizeSiswaPayload($rawRow, false);
                    if ($clean['nama'] === '') {
                        $errors[] = "Baris {$rowNum}: Nama siswa kosong.";
                        $skipped++;
                        continue;
                    }

                    // Pastikan kolom NOT NULL lainnya tidak pernah null
                    $clean['nis'] = $clean['nis'] ?? '';
                    $clean['kelas'] = $clean['kelas'] ?? '-';

                    // Jika NISN kosong, buat ID sementara yang konsisten agar tidak melanggar UNIQUE key
                    if ($clean['nisn'] === null || $clean['nisn'] === '') {
                        if ($clean['nik'] !== null && $clean['nik'] !== '') {
                            $clean['nisn'] = 'NIK-' . substr($clean['nik'], 0, 26);
                        } elseif ($clean['nis'] !== '') {
                            $clean['nisn'] = 'NIS-' . substr($clean['nis'], 0, 26);
                        } else {
                            $seed = $clean['nama'] . '|' . ($clean['tanggal_lahir'] ?? '') . '|' . $rowNum;
                            $clean['nisn'] = 'TMP-' . substr(md5($seed), 0, 20);
                        }
                    }

                    $findByNisn->execute(['nisn' => $clean['nisn']]);
                    $found = $findByNisn->fetch();

                    if ($found) {
                        if ($mode === 'skip_duplicate') {
                            $skipped++;
                            continue;
                        }
                        $updateParams = $clean;
                        unset($updateParams['nisn']);
                        // Gunakan null di PHP saat kosong agar COALESCE(:col, col) mempertahankan nilai lama tanpa NULLIF SQL
                        if ($updateParams['nis'] === '') {
                            $updateParams['nis'] = null;
                        }
                        if ($updateParams['kelas'] === '-') {
                            $updateParams['kelas'] = null;
                        }
                        $updateParams['tahun_masuk'] = self::resolveTahunMasuk(
                            $rawRow['tahun_masuk'] ?? null,
                            $clean['tgl_masuk'],
                            $clean['kelas'],
                            isset($found['tahun_masuk']) ? (string) $found['tahun_masuk'] : null
                        );
                        $updateParams['id'] = (int) $found['id'];
                        $updateStmt->execute($updateParams);
                        $updated++;
                    } else {
                        $clean['tahun_masuk'] = self::resolveTahunMasuk(
                            $rawRow['tahun_masuk'] ?? null,
                            $clean['tgl_masuk'],
                            $clean['kelas']
                        );
                        $insertStmt->execute($clean);
                        $inserted++;
                    }
                } catch (Throwable $rowEx) {
                    $failed++;
                    $namaLabel = trim((string) ($rawRow['nama'] ?? 'Tanpa Nama'));
                    $errors[] = "Baris {$rowNum} ({$namaLabel}): " . $rowEx->getMessage();
                }
            }

            if ($pdo->inTransaction()) {
                $pdo->commit();
            }
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        try {
            AuditLogger::log($pdo, $actor['id'], $actor['username'], 'IMPORT_SISWA', 'siswa', null, [
                'inserted' => $inserted,
                'updated'  => $updated,
                'skipped'  => $skipped,
                'failed'   => $failed,
                'mode'     => $mode,
            ]);
        } catch (Throwable) {
            // Abaikan error logging agar tidak mengganggu respons impor
        }

        Response::success([
            'inserted' => $inserted,
            'updated'  => $updated,
            'skipped'  => $skipped,
            'failed'   => $failed,
            'errors'   => $errors,
        ], "Impor selesai: {$inserted} ditambah, {$updated} diperbarui, {$skipped} dilewati" . ($failed > 0 ? ", {$failed} gagal." : '.'));
    }

    public static function getActiveKepsek(PDO $pdo): ?array
    {
        $stmt = $pdo->query(
            "SELECT nama_lengkap, nip FROM users WHERE role = 'kepsek' AND is_active = 1 ORDER BY id DESC LIMIT 1"
        );
        $row = $stmt->fetch();
        return $row ?: null;
    }

    private static function sanitizeSiswaPayload(array $input, bool $requireNama = true): array
    {
        $nama = trim((string) ($input['nama'] ?? ''));
        if ($requireNama && $nama === '') {
            Response::error('Nama lengkap siswa wajib diisi.', 422);
        }

        $jkRaw = strtoupper(trim((string) ($input['jk'] ?? 'L')));
        $jk = in_array($jkRaw, self::ALLOWED_JK, true) ? $jkRaw : 'L';

        $statusRaw = trim((string) ($input['status'] ?? 'Aktif'));
        $status = in_array($statusRaw, self::ALLOWED_STATUS, true) ? $statusRaw : 'Aktif';

        $nullable = static function (mixed $val, ?int $maxLen = null): ?string {
            $s = trim((string) ($val ?? ''));
            if ($s === '' || $s === '-') {
                return null;
            }
            if ($maxLen !== null) {
                $s = function_exists('mb_substr') ? mb_substr($s, 0, $maxLen, 'UTF-8') : substr($s, 0, $maxLen);
            }
            return $s;
        };

        $dateOrNull = static function (mixed $val): ?string {
            if ($val === null || $val === '') {
                return null;
            }
            // Dukungan angka serial Excel
            if (is_numeric($val) && (float) $val > 10000 && (float) $val < 100000) {
                try {
                    $days = (int) floor((float) $val);
                    $dt = (new DateTimeImmutable('1899-12-30'))->modify("+{$days} days");
                    return $dt->format('Y-m-d');
                } catch (Throwable) {
                    return null;
                }
            }
            $s = trim((string) $val);
            if ($s === '' || $s === '-' || $s === '0000-00-00') {
                return null;
            }
            if (preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $s, $m)) {
                return checkdate((int) $m[2], (int) $m[3], (int) $m[1]) ? $s : null;
            }
            if (preg_match('/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/', $s, $m)) {
                $d = (int) $m[1];
                $mo = (int) $m[2];
                $y = (int) $m[3];
                return checkdate($mo, $d, $y) ? sprintf('%04d-%02d-%02d', $y, $mo, $d) : null;
            }
            $ts = strtotime($s);
            return $ts !== false ? date('Y-m-d', $ts) : null;
        };

        $tglMasuk = $dateOrNull($input['tgl_masuk'] ?? null);
        $kelasRaw = $nullable($input['kelas'] ?? null, 20);
        $kelas = self::normalizeKelas($kelasRaw);
        $tahunMasuk = self::resolveTahunMasuk($input['tahun_masuk'] ?? null, $tglMasuk, $kelas);

        return [
            'nis'            => $nullable($input['nis'] ?? null, 30),
            'nisn'           => $nullable($input['nisn'] ?? null, 30),
            'nik'            => $nullable($input['nik'] ?? null, 30),
            'nama'           => function_exists('mb_substr') ? mb_substr($nama, 0, 150, 'UTF-8') : substr($nama, 0, 150),
            'jk'             => $jk,
            'tempat_lahir'   => $nullable($input['tempat_lahir'] ?? null, 100),
            'tanggal_lahir'  => $dateOrNull($input['tanggal_lahir'] ?? null),
            'agama'          => $nullable($input['agama'] ?? null, 30),
            'alamat'         => $nullable($input['alamat'] ?? null),
            'ayah'           => $nullable($input['ayah'] ?? null, 100),
            'ibu'            => $nullable($input['ibu'] ?? null, 100),
            'pekerjaan_ortu' => $nullable($input['pekerjaan_ortu'] ?? null, 100),
            'telp_ortu'      => $nullable($input['telp_ortu'] ?? null, 30),
            'goldar'         => $nullable($input['goldar'] ?? null, 5),
            'fisik'          => $nullable($input['fisik'] ?? null, 60),
            'asal_tk'        => $nullable($input['asal_tk'] ?? null, 100),
            'tgl_masuk'      => $tglMasuk,
            'tahun_masuk'    => $tahunMasuk,
            'kelas'          => $kelas,
            'status'         => $status,
        ];
    }

    private static function resolveTahunMasuk(
        mixed $rawTahunMasuk,
        ?string $tglMasuk,
        ?string $kelas,
        ?string $existingTahunMasuk = null
    ): int {
        $raw = trim((string) ($rawTahunMasuk ?? ''));
        if (preg_match('/^\d{4}$/', $raw)) {
            $ym = (int) $raw;
            if ($ym >= 2000 && $ym <= 2099) {
                return $ym;
            }
        }

        if ($existingTahunMasuk !== null) {
            $ex = trim($existingTahunMasuk);
            if (preg_match('/^\d{4}$/', $ex)) {
                $ym = (int) $ex;
                if ($ym >= 2000 && $ym <= 2099) {
                    return $ym;
                }
            }
        }

        if ($tglMasuk !== null && preg_match('/^(\d{4})-\d{2}-\d{2}$/', $tglMasuk, $m)) {
            $ym = (int) $m[1];
            if ($ym >= 2000 && $ym <= 2099) {
                return $ym;
            }
        }

        $tahunAjaranAktif = ((int) date('n') >= 7) ? (int) date('Y') : (int) date('Y') - 1;
        if ($kelas !== null && preg_match('/([1-6])/', $kelas, $km)) {
            $tingkat = (int) $km[1];
            return $tahunAjaranAktif - ($tingkat - 1);
        }

        return $tahunAjaranAktif;
    }

    private static function normalizeKelas(?string $val): ?string
    {
        if ($val === null) {
            return null;
        }
        $s = trim($val);
        if ($s === '' || $s === '-') {
            return null;
        }

        $s = trim((string) preg_replace('/^(kelas|rombel)\s+/i', '', $s));

        $romanMap = [
            'VI'  => '6',
            'V'   => '5',
            'IV'  => '4',
            'III' => '3',
            'II'  => '2',
            'I'   => '1',
        ];
        if (preg_match('/^(VI|IV|III|II|I|V)[\s\-]*([A-Za-z])$/i', $s, $rm)) {
            $num = $romanMap[strtoupper($rm[1])] ?? null;
            if ($num !== null) {
                return $num . ' ' . strtoupper($rm[2]);
            }
        }

        if (preg_match('/^(\d{1,2})[\s\-]*([A-Za-z])$/', $s, $m)) {
            return $m[1] . ' ' . strtoupper($m[2]);
        }

        return function_exists('mb_substr') ? mb_substr($s, 0, 20, 'UTF-8') : substr($s, 0, 20);
    }

    private static function assertUniqueIdentifiers(PDO $pdo, ?string $nis, ?string $nisn, ?int $excludeId): void
    {
        if ($nis !== null) {
            $sql = 'SELECT id, nama FROM siswa WHERE nis = :nis AND deleted_at IS NULL';
            $params = ['nis' => $nis];
            if ($excludeId !== null) {
                $sql .= ' AND id != :id';
                $params['id'] = $excludeId;
            }
            $stmt = $pdo->prepare($sql . ' LIMIT 1');
            $stmt->execute($params);
            if ($row = $stmt->fetch()) {
                Response::error("NIS '{$nis}' sudah terdaftar pada siswa {$row['nama']}.", 409);
            }
        }

        if ($nisn !== null) {
            $sql = 'SELECT id, nama FROM siswa WHERE nisn = :nisn AND deleted_at IS NULL';
            $params = ['nisn' => $nisn];
            if ($excludeId !== null) {
                $sql .= ' AND id != :id';
                $params['id'] = $excludeId;
            }
            $stmt = $pdo->prepare($sql . ' LIMIT 1');
            $stmt->execute($params);
            if ($row = $stmt->fetch()) {
                Response::error("NISN '{$nisn}' sudah terdaftar pada siswa {$row['nama']}.", 409);
            }
        }
    }

    private static function getUploadDir(): string
    {
        $configured = (string) env('UPLOAD_DIR', '../uploads/foto_siswa');
        if (str_starts_with($configured, '/') || preg_match('/^[A-Za-z]:\\\\/', $configured)) {
            return rtrim($configured, '/\\');
        }
        return dirname(__DIR__) . DIRECTORY_SEPARATOR . ltrim($configured, './\\');
    }

    private static function deleteLocalFoto(string $fotoUrl): void
    {
        $basename = basename($fotoUrl);
        if ($basename === '' || str_contains($basename, '..')) {
            return;
        }
        $path = self::getUploadDir() . DIRECTORY_SEPARATOR . $basename;
        if (is_file($path)) {
            @unlink($path);
        }
    }
}
