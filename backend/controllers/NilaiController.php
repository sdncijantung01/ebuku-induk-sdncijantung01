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

    public static function templateData(PDO $pdo): void
    {
        Auth::requireRole(['operator']);

        $tahunMasuk = trim((string) ($_GET['tahun_masuk'] ?? 'ALL'));
        $kodeSemester = strtoupper(trim((string) ($_GET['kode_semester'] ?? 'K1S1')));

        if (!in_array($kodeSemester, self::VALID_SEMESTERS, true)) {
            Response::error('Parameter kode_semester (K1S1..K6S2) tidak valid.', 422);
        }

        $mapelList = $pdo->query(
            'SELECT id, kode, nama, singkatan, urutan FROM mapel WHERE is_active = 1 ORDER BY urutan ASC, id ASC'
        )->fetchAll();
        $mapelKodeById = [];
        foreach ($mapelList as &$m) {
            $m['id'] = (int) $m['id'];
            $m['urutan'] = (int) $m['urutan'];
            $mapelKodeById[$m['id']] = (string) $m['kode'];
        }

        $where = ['deleted_at IS NULL'];
        $params = [];
        if ($tahunMasuk !== '' && strtoupper($tahunMasuk) !== 'ALL') {
            $where[] = 'tahun_masuk = :tm';
            $params['tm'] = $tahunMasuk;
        }

        $stmt = $pdo->prepare(
            'SELECT id, nis, nisn, nama, tahun_masuk, kelas, status
             FROM siswa
             WHERE ' . implode(' AND ', $where) . '
             ORDER BY tahun_masuk DESC, nama ASC'
        );
        $stmt->execute($params);
        $siswaList = $stmt->fetchAll();

        $siswaIds = array_map(static fn($s) => (int) $s['id'], $siswaList);
        $existingBySiswa = [];

        if (count($siswaIds) > 0) {
            $placeholders = implode(',', array_fill(0, count($siswaIds), '?'));
            $nsStmt = $pdo->prepare(
                "SELECT * FROM nilai_semester WHERE kode_semester = ? AND siswa_id IN ({$placeholders})"
            );
            $nsStmt->execute(array_merge([$kodeSemester], $siswaIds));
            $nsRows = $nsStmt->fetchAll();

            $nsIds = [];
            $nsIdToSid = [];
            foreach ($nsRows as $ns) {
                $sid = (int) $ns['siswa_id'];
                $nsId = (int) $ns['id'];
                $nsIds[] = $nsId;
                $nsIdToSid[$nsId] = $sid;
                $existingBySiswa[$sid] = [
                    'tahun_ajaran' => $ns['tahun_ajaran'] ?? '',
                    'sakit'        => $ns['sakit'] !== null ? (int) $ns['sakit'] : null,
                    'izin'         => $ns['izin'] !== null ? (int) $ns['izin'] : null,
                    'alpa'         => $ns['alpa'] !== null ? (int) $ns['alpa'] : null,
                    'ekskul'       => $ns['ekskul'] ?? '',
                    'catatan'      => $ns['catatan'] ?? '',
                    'scores'       => [],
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
                foreach ($ndStmt->fetchAll() as $d) {
                    $nsId = (int) $d['nilai_semester_id'];
                    $mid = (int) $d['mapel_id'];
                    if (isset($nsIdToSid[$nsId], $mapelKodeById[$mid])) {
                        $sid = $nsIdToSid[$nsId];
                        $kode = $mapelKodeById[$mid];
                        $existingBySiswa[$sid]['scores'][$kode] = $d['nilai'] !== null ? (float) $d['nilai'] : null;
                    }
                }
            }
        }

        $items = [];
        foreach ($siswaList as $s) {
            $sid = (int) $s['id'];
            $ex = $existingBySiswa[$sid] ?? null;
            $items[] = [
                'siswa_id'     => $sid,
                'nis'          => $s['nis'] ?? '',
                'nisn'         => $s['nisn'] ?? '',
                'nama'         => $s['nama'],
                'tahun_masuk'  => $s['tahun_masuk'] ?? '',
                'kelas'        => $s['kelas'] ?? '',
                'kode_semester'=> $kodeSemester,
                'tahun_ajaran' => ($ex && $ex['tahun_ajaran'] !== '')
                    ? $ex['tahun_ajaran']
                    : self::computeTahunAjaran((string) ($s['tahun_masuk'] ?? ''), $kodeSemester),
                'sakit'        => $ex['sakit'] ?? null,
                'izin'         => $ex['izin'] ?? null,
                'alpa'         => $ex['alpa'] ?? null,
                'ekskul'       => $ex['ekskul'] ?? '',
                'catatan'      => $ex['catatan'] ?? '',
                'scores'       => $ex ? $ex['scores'] : new stdClass(),
            ];
        }

        Response::success([
            'tahun_masuk'   => $tahunMasuk,
            'kode_semester' => $kodeSemester,
            'mapel'         => $mapelList,
            'items'         => $items,
        ]);
    }

    public static function importBulk(PDO $pdo): void
    {
        $actor = Auth::requireRole(['operator']);
        $body = Response::getJsonBody();
        $rows = $body['rows'] ?? [];
        $overwrite = array_key_exists('overwrite_existing', $body) ? (bool) $body['overwrite_existing'] : true;

        if (!is_array($rows) || count($rows) === 0) {
            Response::error('Tidak ada baris data nilai untuk diimpor.', 422);
        }
        if (count($rows) > 3000) {
            Response::error('Maksimal 3000 baris per sekali impor nilai.', 422);
        }

        // Petakan kode mapel aktif -> mapel_id
        $mapelRows = $pdo->query('SELECT id, kode FROM mapel WHERE is_active = 1')->fetchAll();
        $mapelByKode = [];
        foreach ($mapelRows as $m) {
            $mapelByKode[strtoupper(trim((string) $m['kode']))] = (int) $m['id'];
        }

        // Cek apakah kolom ringkasan lama (nilai_agama s.d. nilai_plbj) ada di tabel nilai_semester
        $nsColumns = $pdo->query('SHOW COLUMNS FROM nilai_semester')->fetchAll(PDO::FETCH_COLUMN);
        $legacyMap = [
            'PAI'       => 'nilai_agama',
            'PANCASILA' => 'nilai_pancasila',
            'BINDO'     => 'nilai_bindo',
            'MTK'       => 'nilai_mtk',
            'IPAS'      => 'nilai_ipas',
            'SENI'      => 'nilai_seni',
            'PJOK'      => 'nilai_pjok',
            'BING'      => 'nilai_bing',
            'PLBJ'      => 'nilai_plbj',
        ];
        $activeLegacyCols = [];
        foreach ($legacyMap as $kode => $colName) {
            if (in_array($colName, $nsColumns, true) && isset($mapelByKode[$kode])) {
                $activeLegacyCols[$kode] = $colName;
            }
        }

        $findByNisn = $pdo->prepare('SELECT id, tahun_masuk FROM siswa WHERE nisn = :nisn AND deleted_at IS NULL LIMIT 1');
        $findByNis = $pdo->prepare('SELECT id, tahun_masuk FROM siswa WHERE nis = :nis AND deleted_at IS NULL LIMIT 1');
        $findNs = $pdo->prepare('SELECT * FROM nilai_semester WHERE siswa_id = :sid AND kode_semester = :kode LIMIT 1');
        $findDetail = $pdo->prepare('SELECT id, nilai FROM nilai_detail WHERE nilai_semester_id = :ns_id AND mapel_id = :mid LIMIT 1');
        $insDetail = $pdo->prepare('INSERT INTO nilai_detail (nilai_semester_id, mapel_id, nilai) VALUES (:ns_id, :mid, :nilai)');
        $updDetail = $pdo->prepare('UPDATE nilai_detail SET nilai = :nilai WHERE id = :id');

        $processedRows = 0;
        $updatedScoresCount = 0;
        $skippedRows = [];
        $errors = [];

        $pdo->beginTransaction();
        try {
            foreach ($rows as $idx => $row) {
                $rowNum = $idx + 1;
                if (!is_array($row)) {
                    $skippedRows[] = ['row' => $rowNum, 'nisn' => '', 'nis' => '', 'reason' => 'Format baris tidak valid.'];
                    continue;
                }

                $nisn = trim((string) ($row['nisn'] ?? ''));
                $nis = trim((string) ($row['nis'] ?? ''));
                $kodeSemester = strtoupper(trim((string) ($row['kode_semester'] ?? '')));

                if (!in_array($kodeSemester, self::VALID_SEMESTERS, true)) {
                    $skippedRows[] = [
                        'row'    => $rowNum,
                        'nisn'   => $nisn,
                        'nis'    => $nis,
                        'reason' => "Kode semester '{$kodeSemester}' tidak valid (harus K1S1..K6S2).",
                    ];
                    continue;
                }

                // Cari siswa: NISN dulu, lalu NIS
                $siswa = null;
                if ($nisn !== '') {
                    $findByNisn->execute(['nisn' => $nisn]);
                    $siswa = $findByNisn->fetch();
                }
                if (!$siswa && $nis !== '') {
                    $findByNis->execute(['nis' => $nis]);
                    $siswa = $findByNis->fetch();
                }

                if (!$siswa) {
                    $skippedRows[] = [
                        'row'    => $rowNum,
                        'nisn'   => $nisn,
                        'nis'    => $nis,
                        'reason' => 'Siswa tidak ditemukan (NISN/NIS tidak cocok atau sudah dihapus).',
                    ];
                    continue;
                }

                $siswaId = (int) $siswa['id'];
                $scores = is_array($row['scores'] ?? null) ? $row['scores'] : [];

                // Validasi seluruh skor 0-100 sebelum menulis
                $validScores = [];
                $rowHasInvalidScore = false;
                foreach ($scores as $kodeRaw => $valRaw) {
                    if ($valRaw === null || $valRaw === '') {
                        continue;
                    }
                    if (!is_numeric($valRaw)) {
                        $errors[] = "Baris {$rowNum} ({$kodeRaw}): Nilai '{$valRaw}' bukan angka.";
                        $rowHasInvalidScore = true;
                        continue;
                    }
                    $num = (float) $valRaw;
                    if ($num < 0 || $num > 100) {
                        $errors[] = "Baris {$rowNum} ({$kodeRaw}): Nilai {$num} di luar rentang 0-100.";
                        $rowHasInvalidScore = true;
                        continue;
                    }
                    $kodeUpper = strtoupper(trim((string) $kodeRaw));
                    if (isset($mapelByKode[$kodeUpper])) {
                        $validScores[$kodeUpper] = $num;
                    }
                }

                if ($rowHasInvalidScore && count($validScores) === 0) {
                    $skippedRows[] = [
                        'row'    => $rowNum,
                        'nisn'   => $nisn,
                        'nis'    => $nis,
                        'reason' => 'Seluruh nilai pada baris ini di luar rentang 0-100.',
                    ];
                    continue;
                }

                $tahunAjaran = trim((string) ($row['tahun_ajaran'] ?? ''));
                if ($tahunAjaran === '' && !empty($siswa['tahun_masuk'])) {
                    $tahunAjaran = self::computeTahunAjaran((string) $siswa['tahun_masuk'], $kodeSemester);
                }

                $hasSakit = array_key_exists('sakit', $row) && $row['sakit'] !== null && $row['sakit'] !== '';
                $hasIzin = array_key_exists('izin', $row) && $row['izin'] !== null && $row['izin'] !== '';
                $hasAlpa = array_key_exists('alpa', $row) && $row['alpa'] !== null && $row['alpa'] !== '';
                $hasEkskul = array_key_exists('ekskul', $row) && trim((string) $row['ekskul']) !== '';
                $hasCatatan = array_key_exists('catatan', $row) && trim((string) $row['catatan']) !== '';

                $findNs->execute(['sid' => $siswaId, 'kode' => $kodeSemester]);
                $existingNs = $findNs->fetch();

                if ($existingNs) {
                    $nsId = (int) $existingNs['id'];
                    $updNs = $pdo->prepare(
                        'UPDATE nilai_semester
                         SET tahun_ajaran = :ta,
                             sakit = :sakit,
                             izin = :izin,
                             alpa = :alpa,
                             ekskul = :ekskul,
                             catatan = :catatan,
                             updated_by = :updated_by,
                             updated_at = NOW()
                         WHERE id = :id'
                    );
                    $updNs->execute([
                        'ta'         => $tahunAjaran !== '' ? $tahunAjaran : ($existingNs['tahun_ajaran'] ?? ''),
                        'sakit'      => $hasSakit ? max(0, (int) $row['sakit']) : (int) ($existingNs['sakit'] ?? 0),
                        'izin'       => $hasIzin ? max(0, (int) $row['izin']) : (int) ($existingNs['izin'] ?? 0),
                        'alpa'       => $hasAlpa ? max(0, (int) $row['alpa']) : (int) ($existingNs['alpa'] ?? 0),
                        'ekskul'     => $hasEkskul ? trim((string) $row['ekskul']) : ($existingNs['ekskul'] ?? null),
                        'catatan'    => $hasCatatan ? trim((string) $row['catatan']) : ($existingNs['catatan'] ?? null),
                        'updated_by' => $actor['id'],
                        'id'         => $nsId,
                    ]);
                } else {
                    $insNs = $pdo->prepare(
                        'INSERT INTO nilai_semester (siswa_id, kode_semester, tahun_ajaran, sakit, izin, alpa, ekskul, catatan, updated_by, updated_at)
                         VALUES (:sid, :kode, :ta, :sakit, :izin, :alpa, :ekskul, :catatan, :updated_by, NOW())'
                    );
                    $insNs->execute([
                        'sid'        => $siswaId,
                        'kode'       => $kodeSemester,
                        'ta'         => $tahunAjaran,
                        'sakit'      => $hasSakit ? max(0, (int) $row['sakit']) : 0,
                        'izin'       => $hasIzin ? max(0, (int) $row['izin']) : 0,
                        'alpa'       => $hasAlpa ? max(0, (int) $row['alpa']) : 0,
                        'ekskul'     => $hasEkskul ? trim((string) $row['ekskul']) : null,
                        'catatan'    => $hasCatatan ? trim((string) $row['catatan']) : null,
                        'updated_by' => $actor['id'],
                    ]);
                    $nsId = (int) $pdo->lastInsertId();
                }

                // Upsert nilai_detail secara parsial & aman
                $legacyUpdates = [];
                foreach ($validScores as $kodeUpper => $numVal) {
                    $mapelId = $mapelByKode[$kodeUpper];
                    $findDetail->execute(['ns_id' => $nsId, 'mid' => $mapelId]);
                    $det = $findDetail->fetch();

                    if ($det) {
                        if ($overwrite) {
                            $updDetail->execute(['nilai' => $numVal, 'id' => $det['id']]);
                            $updatedScoresCount++;
                            if (isset($activeLegacyCols[$kodeUpper])) {
                                $legacyUpdates[$activeLegacyCols[$kodeUpper]] = $numVal;
                            }
                        }
                    } else {
                        $insDetail->execute(['ns_id' => $nsId, 'mid' => $mapelId, 'nilai' => $numVal]);
                        $updatedScoresCount++;
                        if (isset($activeLegacyCols[$kodeUpper])) {
                            $legacyUpdates[$activeLegacyCols[$kodeUpper]] = $numVal;
                        }
                    }
                }

                // Sinkronkan kolom ringkasan lama di nilai_semester jika tersedia di skema
                if (count($legacyUpdates) > 0) {
                    $setParts = [];
                    $legParams = ['id' => $nsId];
                    foreach ($legacyUpdates as $col => $val) {
                        $setParts[] = "{$col} = :{$col}";
                        $legParams[$col] = $val;
                    }
                    $legStmt = $pdo->prepare('UPDATE nilai_semester SET ' . implode(', ', $setParts) . ' WHERE id = :id');
                    $legStmt->execute($legParams);
                }

                $processedRows++;
            }

            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        AuditLogger::log($pdo, $actor['id'], $actor['username'], 'IMPORT_NILAI_MASSAL', 'nilai_semester', null, [
            'processed_rows'       => $processedRows,
            'updated_scores_count' => $updatedScoresCount,
            'skipped_count'        => count($skippedRows),
            'overwrite_existing'   => $overwrite,
        ]);

        Response::success([
            'processed_rows'       => $processedRows,
            'updated_scores_count' => $updatedScoresCount,
            'skipped_rows'         => $skippedRows,
            'errors'               => $errors,
        ], "Impor nilai selesai: {$processedRows} baris diproses, {$updatedScoresCount} nilai diperbarui.");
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
