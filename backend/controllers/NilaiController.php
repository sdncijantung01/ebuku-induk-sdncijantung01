<?php
declare(strict_types=1);

class NilaiController
{
    public const VALID_SEMESTERS = [
        'K1S1', 'K1S2',
        'K2S1', 'K2S2',
        'K3S1', 'K3S2',
        'K4S1', 'K4S2',
        'K5S1', 'K5S2',
        'K6S1', 'K6S2',
    ];

    public static function grid(PDO $pdo): void
    {
        Auth::requireRole(['operator', 'guru', 'kepsek']);

        $tahunMasuk = trim((string) ($_GET['tahun_masuk'] ?? ''));
        $kodeSemester = strtoupper(trim((string) ($_GET['kode_semester'] ?? '')));

        if ($tahunMasuk === '' || !in_array($kodeSemester, self::VALID_SEMESTERS, true)) {
            Response::error('Parameter tahun_masuk dan kode_semester (K1S1..K6S2) wajib valid.', 422);
        }

        $mapelList = $pdo->query(
            'SELECT id, kode, nama, singkatan, urutan FROM mapel WHERE is_active = 1 ORDER BY urutan ASC, id ASC'
        )->fetchAll();
        foreach ($mapelList as &$m) {
            $m['id'] = (int) $m['id'];
            $m['urutan'] = (int) $m['urutan'];
        }

        $siswaStmt = $pdo->prepare(
            "SELECT id, nis, nisn, nama, jk, kelas, status, tahun_masuk
             FROM siswa
             WHERE deleted_at IS NULL AND tahun_masuk = :tahun_masuk
             ORDER BY nama ASC"
        );
        $siswaStmt->execute(['tahun_masuk' => $tahunMasuk]);
        $siswaList = $siswaStmt->fetchAll();

        $siswaIds = array_map(static fn($r) => (int) $r['id'], $siswaList);
        $nilaiBySiswa = [];

        if (count($siswaIds) > 0) {
            $placeholders = implode(',', array_fill(0, count($siswaIds), '?'));
            $nsStmt = $pdo->prepare(
                "SELECT * FROM nilai_semester
                 WHERE kode_semester = ? AND siswa_id IN ({$placeholders})"
            );
            $nsStmt->execute(array_merge([$kodeSemester], $siswaIds));
            $nsRows = $nsStmt->fetchAll();

            $nsIds = [];
            foreach ($nsRows as $ns) {
                $sid = (int) $ns['siswa_id'];
                $nsId = (int) $ns['id'];
                $nsIds[] = $nsId;
                $nilaiBySiswa[$sid] = [
                    'nilai_semester_id' => $nsId,
                    'tahun_ajaran'      => $ns['tahun_ajaran'] ?? '',
                    'sakit'             => (int) ($ns['sakit'] ?? 0),
                    'izin'              => (int) ($ns['izin'] ?? 0),
                    'alpa'              => (int) ($ns['alpa'] ?? 0),
                    'ekskul'            => $ns['ekskul'] ?? '',
                    'catatan'           => $ns['catatan'] ?? '',
                    'updated_at'        => $ns['updated_at'] ?? null,
                    'scores'            => [],
                ];
            }

            if (count($nsIds) > 0) {
                $ndPlaceholders = implode(',', array_fill(0, count($nsIds), '?'));
                $ndStmt = $pdo->prepare(
                    "SELECT nilai_semester_id, mapel_id, nilai
                     FROM nilai_detail
                     WHERE nilai_semester_id IN ({$ndPlaceholders})"
                );
                $ndStmt->execute($nsIds);
                $details = $ndStmt->fetchAll();

                $nsIdToSiswaId = [];
                foreach ($nilaiBySiswa as $sid => $info) {
                    $nsIdToSiswaId[$info['nilai_semester_id']] = $sid;
                }

                foreach ($details as $d) {
                    $nsId = (int) $d['nilai_semester_id'];
                    if (isset($nsIdToSiswaId[$nsId])) {
                        $sid = $nsIdToSiswaId[$nsId];
                        $nilaiBySiswa[$sid]['scores'][(int) $d['mapel_id']] = $d['nilai'] !== null ? (float) $d['nilai'] : null;
                    }
                }
            }
        }

        $defaultTahunAjaran = self::computeTahunAjaran($tahunMasuk, $kodeSemester);
        $items = [];
        foreach ($siswaList as $s) {
            $sid = (int) $s['id'];
            $existing = $nilaiBySiswa[$sid] ?? null;
            $items[] = [
                'siswa_id'     => $sid,
                'nis'          => $s['nis'],
                'nisn'         => $s['nisn'],
                'nama'         => $s['nama'],
                'jk'           => $s['jk'],
                'kelas'        => $s['kelas'],
                'status'       => $s['status'],
                'tahun_ajaran' => $existing['tahun_ajaran'] ?? $defaultTahunAjaran,
                'sakit'        => $existing['sakit'] ?? 0,
                'izin'         => $existing['izin'] ?? 0,
                'alpa'         => $existing['alpa'] ?? 0,
                'ekskul'       => $existing['ekskul'] ?? '',
                'catatan'      => $existing['catatan'] ?? '',
                'updated_at'   => $existing['updated_at'] ?? null,
                'scores'       => $existing['scores'] ?? new stdClass(),
            ];
        }

        Response::success([
            'tahun_masuk'   => $tahunMasuk,
            'kode_semester' => $kodeSemester,
            'tahun_ajaran'  => $defaultTahunAjaran,
            'mapel'         => $mapelList,
            'items'         => $items,
        ]);
    }

    public static function saveGridRow(PDO $pdo): void
    {
        $actor = Auth::requireRole(['operator', 'guru']);
        $body = Response::getJsonBody();

        $siswaId = (int) ($body['siswa_id'] ?? 0);
        $kodeSemester = strtoupper(trim((string) ($body['kode_semester'] ?? '')));
        $tahunAjaran = trim((string) ($body['tahun_ajaran'] ?? ''));
        $sakit = max(0, (int) ($body['sakit'] ?? 0));
        $izin = max(0, (int) ($body['izin'] ?? 0));
        $alpa = max(0, (int) ($body['alpa'] ?? 0));
        $ekskul = trim((string) ($body['ekskul'] ?? ''));
        $catatan = trim((string) ($body['catatan'] ?? ''));
        $scores = is_array($body['scores'] ?? null) ? $body['scores'] : [];

        if ($siswaId <= 0 || !in_array($kodeSemester, self::VALID_SEMESTERS, true)) {
            Response::error('siswa_id dan kode_semester wajib valid.', 422);
        }

        $siswaStmt = $pdo->prepare('SELECT id, nama, tahun_masuk FROM siswa WHERE id = :id AND deleted_at IS NULL LIMIT 1');
        $siswaStmt->execute(['id' => $siswaId]);
        $siswa = $siswaStmt->fetch();
        if (!$siswa) {
            Response::error('Siswa tidak ditemukan.', 404);
        }

        if ($tahunAjaran === '' && !empty($siswa['tahun_masuk'])) {
            $tahunAjaran = self::computeTahunAjaran((string) $siswa['tahun_masuk'], $kodeSemester);
        }

        $pdo->beginTransaction();
        try {
            $findNs = $pdo->prepare(
                'SELECT id FROM nilai_semester WHERE siswa_id = :siswa_id AND kode_semester = :kode LIMIT 1'
            );
            $findNs->execute(['siswa_id' => $siswaId, 'kode' => $kodeSemester]);
            $existingNs = $findNs->fetch();

            if ($existingNs) {
                $nsId = (int) $existingNs['id'];
                $updNs = $pdo->prepare(
                    'UPDATE nilai_semester
                     SET tahun_ajaran = :ta, sakit = :sakit, izin = :izin, alpa = :alpa,
                         ekskul = :ekskul, catatan = :catatan, updated_by = :updated_by, updated_at = NOW()
                     WHERE id = :id'
                );
                $updNs->execute([
                    'ta'         => $tahunAjaran,
                    'sakit'      => $sakit,
                    'izin'       => $izin,
                    'alpa'       => $alpa,
                    'ekskul'     => $ekskul !== '' ? $ekskul : null,
                    'catatan'    => $catatan !== '' ? $catatan : null,
                    'updated_by' => $actor['id'],
                    'id'         => $nsId,
                ]);
            } else {
                $insNs = $pdo->prepare(
                    'INSERT INTO nilai_semester (siswa_id, kode_semester, tahun_ajaran, sakit, izin, alpa, ekskul, catatan, updated_by, updated_at)
                     VALUES (:siswa_id, :kode, :ta, :sakit, :izin, :alpa, :ekskul, :catatan, :updated_by, NOW())'
                );
                $insNs->execute([
                    'siswa_id'   => $siswaId,
                    'kode'       => $kodeSemester,
                    'ta'         => $tahunAjaran,
                    'sakit'      => $sakit,
                    'izin'       => $izin,
                    'alpa'       => $alpa,
                    'ekskul'     => $ekskul !== '' ? $ekskul : null,
                    'catatan'    => $catatan !== '' ? $catatan : null,
                    'updated_by' => $actor['id'],
                ]);
                $nsId = (int) $pdo->lastInsertId();
            }

            $findDetail = $pdo->prepare(
                'SELECT id FROM nilai_detail WHERE nilai_semester_id = :ns_id AND mapel_id = :mapel_id LIMIT 1'
            );
            $insDetail = $pdo->prepare(
                'INSERT INTO nilai_detail (nilai_semester_id, mapel_id, nilai) VALUES (:ns_id, :mapel_id, :nilai)'
            );
            $updDetail = $pdo->prepare(
                'UPDATE nilai_detail SET nilai = :nilai WHERE id = :id'
            );
            $delDetail = $pdo->prepare(
                'DELETE FROM nilai_detail WHERE nilai_semester_id = :ns_id AND mapel_id = :mapel_id'
            );

            foreach ($scores as $mapelIdRaw => $val) {
                $mapelId = (int) $mapelIdRaw;
                if ($mapelId <= 0) {
                    continue;
                }

                if ($val === null || $val === '') {
                    $delDetail->execute(['ns_id' => $nsId, 'mapel_id' => $mapelId]);
                    continue;
                }

                $numVal = (float) $val;
                if ($numVal < 0 || $numVal > 100) {
                    $pdo->rollBack();
                    Response::error('Nilai harus berada di rentang 0 sampai 100.', 422);
                }

                $findDetail->execute(['ns_id' => $nsId, 'mapel_id' => $mapelId]);
                $det = $findDetail->fetch();
                if ($det) {
                    $updDetail->execute(['nilai' => $numVal, 'id' => $det['id']]);
                } else {
                    $insDetail->execute(['ns_id' => $nsId, 'mapel_id' => $mapelId, 'nilai' => $numVal]);
                }
            }

            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        AuditLogger::log($pdo, $actor['id'], $actor['username'], 'SAVE_NILAI', 'nilai_semester', $siswaId, [
            'nama'          => $siswa['nama'],
            'kode_semester' => $kodeSemester,
        ]);

        Response::success([
            'siswa_id'      => $siswaId,
            'kode_semester' => $kodeSemester,
            'updated_at'    => date('Y-m-d H:i:s'),
        ], 'Nilai berhasil disimpan.');
    }

    public static function bySiswa(PDO $pdo, int $siswaId): void
    {
        Auth::requireRole(['operator', 'guru', 'kepsek']);

        $stmt = $pdo->prepare('SELECT * FROM siswa WHERE id = :id LIMIT 1');
        $stmt->execute(['id' => $siswaId]);
        $siswa = $stmt->fetch();
        if (!$siswa) {
            Response::error('Siswa tidak ditemukan.', 404);
        }
        $siswa['id'] = (int) $siswa['id'];

        $mapelList = $pdo->query(
            'SELECT id, kode, nama, singkatan, urutan, is_active FROM mapel WHERE is_active = 1 ORDER BY urutan ASC, id ASC'
        )->fetchAll();
        foreach ($mapelList as &$m) {
            $m['id'] = (int) $m['id'];
            $m['urutan'] = (int) $m['urutan'];
            $m['is_active'] = (int) $m['is_active'] === 1;
        }

        $semesters = self::fetchSiswaSemesters($pdo, $siswaId);

        $rombelStmt = $pdo->prepare(
            'SELECT * FROM rombel_riwayat WHERE siswa_id = :id ORDER BY tahun_ajaran ASC, id ASC'
        );
        $rombelStmt->execute(['id' => $siswaId]);
        $rombel = $rombelStmt->fetchAll();

        $kepsek = SiswaController::getActiveKepsek($pdo);

        Response::success([
            'siswa'          => $siswa,
            'mapel'          => $mapelList,
            'semesters'      => $semesters,
            'rombel_riwayat' => $rombel,
            'kepsek'         => $kepsek,
        ]);
    }

    public static function exportAll(PDO $pdo): void
    {
        Auth::requireRole(['operator']);

        $tahunMasuk = trim((string) ($_GET['tahun_masuk'] ?? ''));
        $status = trim((string) ($_GET['status'] ?? ''));

        $where = ['deleted_at IS NULL'];
        $params = [];
        if ($tahunMasuk !== '') {
            $where[] = 'tahun_masuk = :tm';
            $params['tm'] = $tahunMasuk;
        }
        if ($status !== '') {
            $where[] = 'status = :st';
            $params['st'] = $status;
        }

        $stmt = $pdo->prepare('SELECT * FROM siswa WHERE ' . implode(' AND ', $where) . ' ORDER BY tahun_masuk DESC, nama ASC');
        $stmt->execute($params);
        $siswaList = $stmt->fetchAll();

        $mapelList = $pdo->query(
            'SELECT id, kode, nama, singkatan, urutan FROM mapel WHERE is_active = 1 ORDER BY urutan ASC, id ASC'
        )->fetchAll();
        foreach ($mapelList as &$m) {
            $m['id'] = (int) $m['id'];
            $m['urutan'] = (int) $m['urutan'];
        }

        $semestersBySiswa = self::fetchBulkSemesters($pdo, array_map(static fn($s) => (int) $s['id'], $siswaList));

        foreach ($siswaList as &$s) {
            $sid = (int) $s['id'];
            $s['id'] = $sid;
            $s['semesters'] = $semestersBySiswa[$sid] ?? new stdClass();
        }

        Response::success([
            'mapel' => $mapelList,
            'siswa' => $siswaList,
        ]);
    }

    public static function cetakMassal(PDO $pdo): void
    {
        Auth::requireRole(['operator', 'guru', 'kepsek']);

        $tahunMasuk = trim((string) ($_GET['tahun_masuk'] ?? ''));
        $status = trim((string) ($_GET['status'] ?? ''));

        if ($tahunMasuk === '') {
            Response::error('Parameter tahun_masuk wajib diisi untuk cetak massal.', 422);
        }

        $where = ['deleted_at IS NULL', 'tahun_masuk = :tm'];
        $params = ['tm' => $tahunMasuk];
        if ($status !== '') {
            $where[] = 'status = :st';
            $params['st'] = $status;
        }

        $stmt = $pdo->prepare('SELECT * FROM siswa WHERE ' . implode(' AND ', $where) . ' ORDER BY nama ASC');
        $stmt->execute($params);
        $siswaList = $stmt->fetchAll();

        $mapelList = $pdo->query(
            'SELECT id, kode, nama, singkatan, urutan FROM mapel WHERE is_active = 1 ORDER BY urutan ASC, id ASC'
        )->fetchAll();
        foreach ($mapelList as &$m) {
            $m['id'] = (int) $m['id'];
            $m['urutan'] = (int) $m['urutan'];
        }

        $semestersBySiswa = self::fetchBulkSemesters($pdo, array_map(static fn($s) => (int) $s['id'], $siswaList));
        foreach ($siswaList as &$s) {
            $sid = (int) $s['id'];
            $s['id'] = $sid;
            $s['semesters'] = $semestersBySiswa[$sid] ?? new stdClass();
        }

        $kepsek = SiswaController::getActiveKepsek($pdo);

        Response::success([
            'tahun_masuk' => $tahunMasuk,
            'mapel'       => $mapelList,
            'siswa'       => $siswaList,
            'kepsek'      => $kepsek,
        ]);
    }

    private static function fetchSiswaSemesters(PDO $pdo, int $siswaId): array
    {
        $bulk = self::fetchBulkSemesters($pdo, [$siswaId]);
        return $bulk[$siswaId] ?? [];
    }

    private static function fetchBulkSemesters(PDO $pdo, array $siswaIds): array
    {
        if (count($siswaIds) === 0) {
            return [];
        }

        $placeholders = implode(',', array_fill(0, count($siswaIds), '?'));
        $nsStmt = $pdo->prepare("SELECT * FROM nilai_semester WHERE siswa_id IN ({$placeholders})");
        $nsStmt->execute($siswaIds);
        $nsRows = $nsStmt->fetchAll();

        $result = [];
        $nsIdMap = [];
        $nsIds = [];

        foreach ($nsRows as $ns) {
            $sid = (int) $ns['siswa_id'];
            $nsId = (int) $ns['id'];
            $kode = (string) $ns['kode_semester'];
            $nsIds[] = $nsId;
            $nsIdMap[$nsId] = ['sid' => $sid, 'kode' => $kode];

            $result[$sid][$kode] = [
                'id'           => $nsId,
                'tahun_ajaran' => $ns['tahun_ajaran'] ?? '',
                'sakit'        => (int) ($ns['sakit'] ?? 0),
                'izin'         => (int) ($ns['izin'] ?? 0),
                'alpa'         => (int) ($ns['alpa'] ?? 0),
                'ekskul'       => $ns['ekskul'] ?? '',
                'catatan'      => $ns['catatan'] ?? '',
                'updated_at'   => $ns['updated_at'] ?? null,
                'scores'       => [],
            ];
        }

        if (count($nsIds) > 0) {
            $ndPlaceholders = implode(',', array_fill(0, count($nsIds), '?'));
            $ndStmt = $pdo->prepare(
                "SELECT nilai_semester_id, mapel_id, nilai FROM nilai_detail WHERE nilai_semester_id IN ({$ndPlaceholders})"
            );
            $ndStmt->execute($nsIds);
            foreach ($ndStmt->fetchAll() as $d) {
                $nsId = (int) $d['nilai_semester_id'];
                if (isset($nsIdMap[$nsId])) {
                    $sid = $nsIdMap[$nsId]['sid'];
                    $kode = $nsIdMap[$nsId]['kode'];
                    $result[$sid][$kode]['scores'][(int) $d['mapel_id']] = $d['nilai'] !== null ? (float) $d['nilai'] : null;
                }
            }
        }

        return $result;
    }

    public static function computeTahunAjaran(string $tahunMasuk, string $kodeSemester): string
    {
        if (!preg_match('/^\d{4}$/', $tahunMasuk)) {
            return '';
        }
        $startYear = (int) $tahunMasuk;
        if (preg_match('/^K([1-6])S([12])$/', $kodeSemester, $m)) {
            $kelasNum = (int) $m[1];
            $y1 = $startYear + ($kelasNum - 1);
            $y2 = $y1 + 1;
            return "{$y1}/{$y2}";
        }
        return '';
    }
}
