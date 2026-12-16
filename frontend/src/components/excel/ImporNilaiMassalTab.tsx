import React, { useCallback, useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  FileSpreadsheet,
  Upload,
  FileDown,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Save,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useToast } from '@/contexts/ToastContext';
import { SEMESTER_LIST } from '@/lib/utils';
import { Mapel, Siswa } from '@/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';

interface TemplateItem {
  siswa_id: number;
  nis: string;
  nisn: string;
  nama: string;
  tahun_masuk: string;
  kelas: string;
  kode_semester: string;
  tahun_ajaran: string;
  sakit: number | null;
  izin: number | null;
  alpa: number | null;
  ekskul: string;
  catatan: string;
  scores: Record<string, number | null>;
}

interface ParsedNilaiRow {
  rowNum: number;
  nis: string;
  nisn: string;
  namaSiswa: string;
  kode_semester: string;
  tahun_ajaran: string;
  scores: Record<string, number>;
  sakit: number | null;
  izin: number | null;
  alpa: number | null;
  ekskul: string;
  catatan: string;
  status: 'valid' | 'not_found' | 'invalid_score' | 'invalid_semester';
  invalidDetails: string[];
  scoreCount: number;
}

interface ImportResultSummary {
  processed_rows: number;
  updated_scores_count: number;
  skipped_rows: Array<{ row: number; nisn: string; nis: string; reason: string }>;
  errors: string[];
}

const VALID_SEMESTER_CODES = new Set<string>(SEMESTER_LIST.map((s) => s.kode));

function normHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function ImporNilaiMassalTab({ tahunList }: { tahunList: string[] }) {
  const { toast } = useToast();

  // Template generator state
  const [tplTahun, setTplTahun] = useState('ALL');
  const [tplSemester, setTplSemester] = useState('K1S1');
  const [includeExisting, setIncludeExisting] = useState(true);
  const [downloadingTpl, setDownloadingTpl] = useState(false);

  // Lookup data for staging validation
  const [activeMapel, setActiveMapel] = useState<Mapel[]>([]);
  const [nisnSet, setNisnSet] = useState<Set<string>>(new Set());
  const [nisSet, setNisSet] = useState<Set<string>>(new Set());
  const [siswaNameByKey, setSiswaNameByKey] = useState<Record<string, string>>({});

  // Staging & upload state
  const [stagedRows, setStagedRows] = useState<ParsedNilaiRow[]>([]);
  const [overwriteExisting, setOverwriteExisting] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResultSummary | null>(null);

  const loadLookupData = useCallback(async () => {
    try {
      const [mapelRes, siswaRes] = await Promise.all([
        api.get<Mapel[]>('/mapel?active_only=1'),
        api.get<{ items: Siswa[] }>('/siswa?per_page=1000'),
      ]);
      setActiveMapel(mapelRes || []);

      const nSet = new Set<string>();
      const sSet = new Set<string>();
      const nameMap: Record<string, string> = {};
      (siswaRes.items || []).forEach((s) => {
        if (s.nisn) {
          const k = s.nisn.trim();
          nSet.add(k);
          nameMap[`nisn:${k}`] = s.nama;
        }
        if (s.nis) {
          const k = s.nis.trim();
          sSet.add(k);
          nameMap[`nis:${k}`] = s.nama;
        }
      });
      setNisnSet(nSet);
      setNisSet(sSet);
      setSiswaNameByKey(nameMap);
    } catch {
      // silent fallback; backend will also validate
    }
  }, []);

  useEffect(() => {
    loadLookupData();
  }, [loadLookupData]);

  const handleDownloadTemplate = async () => {
    setDownloadingTpl(true);
    try {
      const res = await api.get<{
        mapel: Mapel[];
        items: TemplateItem[];
      }>(`/nilai/template-data?tahun_masuk=${encodeURIComponent(tplTahun)}&kode_semester=${tplSemester}`);

      const mapelList = res.mapel || [];
      const items = res.items || [];

      const headers = [
        'NIS',
        'NISN',
        'Nama_Siswa',
        'Kode_Semester',
        'Tahun_Ajaran',
        ...mapelList.map((m) => m.kode),
        'Sakit',
        'Izin',
        'Alpa',
        'Ekskul',
        'Catatan',
      ];

      const dataRows = items.map((item) => {
        const row: (string | number)[] = [
          item.nis || '',
          item.nisn || '',
          item.nama,
          item.kode_semester,
          item.tahun_ajaran || '',
        ];
        mapelList.forEach((m) => {
          const val = includeExisting ? item.scores?.[m.kode] : null;
          row.push(val !== null && val !== undefined ? val : '');
        });
        row.push(
          includeExisting && item.sakit !== null ? item.sakit : '',
          includeExisting && item.izin !== null ? item.izin : '',
          includeExisting && item.alpa !== null ? item.alpa : '',
          includeExisting ? item.ekskul || '' : '',
          includeExisting ? item.catatan || '' : ''
        );
        return row;
      });

      const wsInput = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
      const wsGuide = XLSX.utils.aoa_to_sheet([
        ['PETUNJUK PENGISIAN TEMPLATE IMPOR NILAI MASSAL'],
        [''],
        ['1. Kode Semester Valid', 'K1S1, K1S2, K2S1, K2S2, K3S1, K3S2, K4S1, K4S2, K5S1, K5S2, K6S1, K6S2'],
        ['2. Rentang Nilai', 'Angka 0 sampai 100.'],
        ['3. Kolom Mapel Kosong', 'Kolom mata pelajaran yang dikosongkan TIDAK akan menghapus nilai lama di database.'],
        ['4. Identitas Siswa', 'Pencocokan siswa menggunakan NISN terlebih dahulu, lalu NIS jika NISN kosong.'],
        [''],
        ['Daftar Kode Mata Pelajaran Aktif:'],
        ['Kode', 'Singkatan', 'Nama Mata Pelajaran'],
        ...mapelList.map((m) => [m.kode, m.singkatan, m.nama]),
      ]);

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, wsInput, 'Input_Nilai');
      XLSX.utils.book_append_sheet(wb, wsGuide, 'Petunjuk');

      const suffix = tplTahun === 'ALL' ? 'Semua-Angkatan' : tplTahun;
      XLSX.writeFile(wb, `Template-Nilai-${suffix}-${tplSemester}.xlsx`);
      toast.success(`Template nilai (${items.length} siswa) berhasil diunduh.`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal mengunduh template nilai.');
    } finally {
      setDownloadingTpl(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportResult(null);

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

      if (rawRows.length === 0) {
        toast.warning('File Excel/CSV kosong.');
        return;
      }

      // Petakan alias header ke kode mapel aktif
      const mapelAliasToKode: Record<string, string> = {};
      activeMapel.forEach((m) => {
        mapelAliasToKode[normHeader(m.kode)] = m.kode;
        mapelAliasToKode[normHeader(m.singkatan)] = m.kode;
        mapelAliasToKode[normHeader(m.nama)] = m.kode;
      });

      const parsed: ParsedNilaiRow[] = rawRows.map((raw, idx) => {
        const getCol = (...aliases: string[]): string => {
          for (const key of Object.keys(raw)) {
            if (aliases.includes(normHeader(key))) {
              return String(raw[key] ?? '').trim();
            }
          }
          return '';
        };

        const nis = getCol('nis', 'noinduk');
        const nisn = getCol('nisn');
        const namaCol = getCol('namasiswa', 'nama', 'namalengkap');
        const kodeSemester = getCol('kodesemester', 'semester').toUpperCase();
        const tahunAjaran = getCol('tahunajaran', 'ta');

        const sakitRaw = getCol('sakit', 's');
        const izinRaw = getCol('izin', 'i');
        const alpaRaw = getCol('alpa', 'alpha', 'a');
        const ekskul = getCol('ekskul', 'ekstrakurikuler');
        const catatan = getCol('catatan', 'catatanwalikelas');

        const scores: Record<string, number> = {};
        const invalidDetails: string[] = [];

        for (const key of Object.keys(raw)) {
          const mapelKode = mapelAliasToKode[normHeader(key)];
          if (!mapelKode) continue;
          const cellVal = raw[key];
          if (cellVal === '' || cellVal === null || cellVal === undefined) continue;

          const num = Number(cellVal);
          if (Number.isNaN(num) || num < 0 || num > 100) {
            invalidDetails.push(`${mapelKode}: ${String(cellVal)}`);
          } else {
            scores[mapelKode] = num;
          }
        }

        const matchedName =
          (nisn && siswaNameByKey[`nisn:${nisn}`]) ||
          (nis && siswaNameByKey[`nis:${nis}`]) ||
          namaCol ||
          '-';
        const studentExists =
          (nisn !== '' && nisnSet.has(nisn)) || (nis !== '' && nisSet.has(nis));

        let status: ParsedNilaiRow['status'] = 'valid';
        if (!studentExists && (nisnSet.size > 0 || nisSet.size > 0)) {
          status = 'not_found';
        } else if (!VALID_SEMESTER_CODES.has(kodeSemester)) {
          status = 'invalid_semester';
        } else if (invalidDetails.length > 0) {
          status = 'invalid_score';
        }

        return {
          rowNum: idx + 1,
          nis,
          nisn,
          namaSiswa: matchedName,
          kode_semester: kodeSemester,
          tahun_ajaran: tahunAjaran,
          scores,
          sakit: sakitRaw !== '' ? Math.max(0, parseInt(sakitRaw, 10) || 0) : null,
          izin: izinRaw !== '' ? Math.max(0, parseInt(izinRaw, 10) || 0) : null,
          alpa: alpaRaw !== '' ? Math.max(0, parseInt(alpaRaw, 10) || 0) : null,
          ekskul,
          catatan,
          status,
          invalidDetails,
          scoreCount: Object.keys(scores).length,
        };
      });

      setStagedRows(parsed);
      toast.info(`${parsed.length} baris nilai berhasil dibaca. Periksa tabel pratinjau di bawah.`);
    } catch {
      toast.error('Gagal membaca file Excel/CSV.');
    } finally {
      e.target.value = '';
    }
  };

  const validRows = stagedRows.filter((r) => r.status === 'valid');
  const problemCount = stagedRows.length - validRows.length;
  const totalScoreCells = validRows.reduce((acc, r) => acc + r.scoreCount, 0);

  const handleCommitImport = async () => {
    if (validRows.length === 0) return;
    setSubmitting(true);
    try {
      const payload = {
        rows: validRows.map((r) => ({
          nisn: r.nisn,
          nis: r.nis,
          kode_semester: r.kode_semester,
          tahun_ajaran: r.tahun_ajaran,
          scores: r.scores,
          sakit: r.sakit,
          izin: r.izin,
          alpa: r.alpa,
          ekskul: r.ekskul,
          catatan: r.catatan,
        })),
        overwrite_existing: overwriteExisting,
      };

      const res = await api.post<ImportResultSummary>('/nilai/import', payload);
      setImportResult(res);
      toast.success(
        `Impor nilai berhasil: ${res.processed_rows} baris diproses, ${res.updated_scores_count} nilai diperbarui.`
      );
      setStagedRows([]);
      loadLookupData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal mengimpor nilai massal.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Generator Template Excel */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <FileDown className="h-5 w-5 text-brand-600" />
            <CardTitle>1. Generator Template Nilai (.xlsx) Siap Isi</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Tahun Masuk (Angkatan)
              </label>
              <Select value={tplTahun} onChange={(e) => setTplTahun(e.target.value)}>
                <option value="ALL">Semua Angkatan</option>
                {tahunList.map((y) => (
                  <option key={y} value={y}>
                    Angkatan {y}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Semester
              </label>
              <Select value={tplSemester} onChange={(e) => setTplSemester(e.target.value)}>
                {SEMESTER_LIST.map((s) => (
                  <option key={s.kode} value={s.kode}>
                    {s.kode} — {s.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex items-end">
              <Button onClick={handleDownloadTemplate} loading={downloadingTpl} className="w-full sm:w-auto">
                <FileDown className="h-4 w-4" />
                <span>Unduh Template Nilai (.xlsx)</span>
              </Button>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={includeExisting}
              onChange={(e) => setIncludeExisting(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand-600"
            />
            <span>Sertakan nilai yang sudah ada di database (untuk edit massal offline)</span>
          </label>
        </CardContent>
      </Card>

      {/* 2. Upload & Staging Validation */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Upload className="h-5 w-5 text-brand-600" />
            <CardTitle>2. Unggah File Nilai (.xlsx / .csv) &amp; Validasi Pra-Impor</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-8 text-center dark:border-slate-700 dark:bg-slate-800/30">
            <FileSpreadsheet className="mb-2 h-10 w-10 text-brand-600" />
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Unggah File Nilai (.xlsx, .xls, atau .csv)
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Header kolom dicocokkan otomatis (kode mapel seperti MTK/BINDO atau nama mapel). Sel kosong tidak menimpa nilai lama.
            </p>
            <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-700">
              <Upload className="h-4 w-4" />
              <span>Pilih File Nilai</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>

          {/* Ringkasan Hasil Impor Terakhir */}
          {importResult && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 text-sm dark:border-emerald-900/60 dark:bg-emerald-950/30">
              <p className="font-bold text-emerald-800 dark:text-emerald-300">
                Hasil Impor Nilai Massal:
              </p>
              <p className="mt-1 text-emerald-700 dark:text-emerald-200">
                Baris diproses: <strong>{importResult.processed_rows}</strong> &bull; Total nilai mapel diperbarui:{' '}
                <strong>{importResult.updated_scores_count}</strong> &bull; Dilewati:{' '}
                <strong>{importResult.skipped_rows.length}</strong>
              </p>
              {importResult.skipped_rows.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-xs text-rose-700 dark:text-rose-300">
                  {importResult.skipped_rows.slice(0, 10).map((sk, idx) => (
                    <li key={idx}>
                      Baris {sk.row} ({sk.nisn || sk.nis || '-'}): {sk.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Staging Table */}
          {stagedRows.length > 0 && (
            <div className="space-y-4">
              {/* Summary Counters */}
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                  <p className="text-[11px] font-semibold uppercase text-slate-500">Total Baris Terbaca</p>
                  <p className="mt-1 text-xl font-bold">{stagedRows.length}</p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                  <p className="text-[11px] font-semibold uppercase text-emerald-700 dark:text-emerald-300">
                    Baris Siap Simpan
                  </p>
                  <p className="mt-1 text-xl font-bold text-emerald-700 dark:text-emerald-300">
                    {validRows.length}
                  </p>
                </div>
                <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 dark:border-rose-900/50 dark:bg-rose-950/30">
                  <p className="text-[11px] font-semibold uppercase text-rose-700 dark:text-rose-300">
                    Bermasalah / Dilewati
                  </p>
                  <p className="mt-1 text-xl font-bold text-rose-700 dark:text-rose-300">
                    {problemCount}
                  </p>
                </div>
                <div className="rounded-xl border border-brand-200 bg-brand-50/70 p-3 dark:border-brand-900/50 dark:bg-brand-950/30">
                  <p className="text-[11px] font-semibold uppercase text-brand-700 dark:text-brand-300">
                    Total Sel Nilai Diisi
                  </p>
                  <p className="mt-1 text-xl font-bold text-brand-700 dark:text-brand-300">
                    {totalScoreCells}
                  </p>
                </div>
              </div>

              {/* Overwrite Option & Commit */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center gap-3">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Mode Penulisan Nilai:
                  </label>
                  <div className="w-72">
                    <Select
                      value={overwriteExisting ? 'overwrite' : 'fill_empty'}
                      onChange={(e) => setOverwriteExisting(e.target.value === 'overwrite')}
                    >
                      <option value="overwrite">Timpa nilai lama jika sudah terisi</option>
                      <option value="fill_empty">Hanya isi nilai yang masih kosong</option>
                    </Select>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setStagedRows([])}>
                    Bersihkan
                  </Button>
                  <Button
                    onClick={handleCommitImport}
                    disabled={validRows.length === 0}
                    loading={submitting}
                  >
                    <Save className="h-4 w-4" />
                    <span>Simpan Nilai ke Database Server ({validRows.length} Baris)</span>
                  </Button>
                </div>
              </div>

              {/* Preview Table */}
              <div className="max-h-96 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-100 font-semibold dark:bg-slate-800">
                    <tr>
                      <th className="px-3 py-2.5">#</th>
                      <th className="px-3 py-2.5">NISN / NIS</th>
                      <th className="px-3 py-2.5">Nama Siswa</th>
                      <th className="px-3 py-2.5">Semester</th>
                      <th className="px-3 py-2.5 text-center">Jml Mapel</th>
                      <th className="px-3 py-2.5">Status Validasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {stagedRows.slice(0, 150).map((r) => (
                      <tr key={r.rowNum}>
                        <td className="px-3 py-2 font-mono">{r.rowNum}</td>
                        <td className="px-3 py-2 font-mono">
                          {r.nisn || '-'} / {r.nis || '-'}
                        </td>
                        <td className="px-3 py-2 font-semibold">{r.namaSiswa}</td>
                        <td className="px-3 py-2 font-mono">{r.kode_semester || '-'}</td>
                        <td className="px-3 py-2 text-center font-mono">{r.scoreCount}</td>
                        <td className="px-3 py-2">
                          {r.status === 'valid' && (
                            <Badge variant="success">
                              <CheckCircle2 className="mr-1 h-3 w-3" /> Valid
                            </Badge>
                          )}
                          {r.status === 'not_found' && (
                            <Badge variant="danger">
                              <XCircle className="mr-1 h-3 w-3" /> Siswa Tidak Ditemukan
                            </Badge>
                          )}
                          {r.status === 'invalid_semester' && (
                            <Badge variant="danger">
                              <XCircle className="mr-1 h-3 w-3" /> Semester Invalid
                            </Badge>
                          )}
                          {r.status === 'invalid_score' && (
                            <Badge variant="warning">
                              <AlertTriangle className="mr-1 h-3 w-3" /> Nilai Invalid ({r.invalidDetails.join(', ')})
                            </Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
