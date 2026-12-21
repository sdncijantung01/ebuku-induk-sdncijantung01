import React, { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  FileSpreadsheet,
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  FileDown,
  Award,
  Users,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useToast } from '@/contexts/ToastContext';
import { cn, SEMESTER_LIST } from '@/lib/utils';
import { Mapel, NilaiSemesterData, Siswa } from '@/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { ImporNilaiMassalTab } from '@/components/excel/ImporNilaiMassalTab';

interface ParsedRow {
  nis: string;
  nisn: string;
  nik: string;
  nama: string;
  jk: 'L' | 'P';
  tempat_lahir: string;
  tanggal_lahir: string;
  agama: string;
  alamat: string;
  ayah: string;
  ibu: string;
  pekerjaan_ortu: string;
  telp_ortu: string;
  goldar: string;
  fisik: string;
  asal_tk: string;
  tgl_masuk: string;
  tahun_masuk: string;
  kelas: string;
  status: 'Aktif' | 'Mutasi Keluar' | 'Lulus';
  isDuplicateDb?: boolean;
  isDuplicateFile?: boolean;
}

function parseExcelDate(val: unknown): string {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'number' && val > 10000) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/.exec(s);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return '';
}

function normalizeKelas(val: unknown): string {
  let s = String(val ?? '').trim();
  if (!s || s === '-') return '';

  // Hapus awalan "Kelas" atau "Rombel" jika ada
  s = s.replace(/^(kelas|rombel)\s+/i, '').trim();

  // Konversi angka romawi tingkat SD (VI -> 6, V -> 5, IV -> 4, III -> 3, II -> 2, I -> 1)
  const romanMap: Record<string, string> = {
    VI: '6',
    V: '5',
    IV: '4',
    III: '3',
    II: '2',
    I: '1',
  };
  const romanMatch = /^(VI|IV|III|II|I|V)[\s\-]*([A-Za-z])$/i.exec(s);
  if (romanMatch) {
    const num = romanMap[romanMatch[1].toUpperCase()];
    if (num) return `${num} ${romanMatch[2].toUpperCase()}`;
  }

  // Format angka + huruf (mis. "6A", "6-A", "6  A" -> "6 A")
  const m = /^(\d{1,2})[\s\-]*([A-Za-z])$/.exec(s);
  if (m) {
    return `${m[1]} ${m[2].toUpperCase()}`;
  }

  return s;
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, '');
}

type ExcelSubTab = 'nilai' | 'biodata' | 'ekspor';

export function ExcelPage() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<ExcelSubTab>('nilai');
  const [tahunList, setTahunList] = useState<string[]>([]);
  const [existingNisnSet, setExistingNisnSet] = useState<Set<string>>(new Set());

  // Import Biodata state
  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [duplicateMode, setDuplicateMode] = useState<'skip_duplicate' | 'update_duplicate'>('skip_duplicate');
  const [importing, setImporting] = useState(false);
  const [biodataImportSummary, setBiodataImportSummary] = useState<{
    inserted: number;
    updated: number;
    skipped: number;
    failed?: number;
    errors?: string[];
  } | null>(null);

  // Export state
  const [exportTahun, setExportTahun] = useState('');
  const [exportStatus, setExportStatus] = useState('');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    api
      .get<{ tahun_masuk: string[] }>('/siswa/filters')
      .then((res) => setTahunList(res.tahun_masuk || []))
      .catch(() => {});

    api
      .get<{ items: Siswa[] }>('/siswa?per_page=1000')
      .then((res) => {
        const set = new Set<string>();
        (res.items || []).forEach((s) => {
          if (s.nisn) set.add(s.nisn.trim());
        });
        setExistingNisnSet(set);
      })
      .catch(() => {});
  }, []);

  const handleDownloadTemplate = () => {
    const headers = [
      'NIS', 'NISN', 'NIK', 'Nama', 'JK', 'Tempat Lahir', 'Tanggal Lahir',
      'Agama', 'Alamat', 'Nama Ayah', 'Nama Ibu', 'Pekerjaan Ortu', 'Telp Ortu',
      'Goldar', 'Fisik', 'Asal TK', 'Tgl Masuk', 'Tahun Masuk', 'Kelas', 'Status',
    ];
    const sample = [
      '2425001', '0151234567', '3175010101170001', 'Ahmad Fauzi', 'L',
      'Jakarta', '2017-05-14', 'Islam', 'Jl. Raya Bogor Km. 24', 'Budi Santoso',
      'Siti Aminah', 'Wiraswasta', '081234567890', 'O', 'Baik', 'TK Pertiwi',
      '2024-07-15', '2024', '1 A', 'Aktif',
    ];
    const ws = XLSX.utils.aoa_to_sheet([headers, sample]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template Siswa');
    XLSX.writeFile(wb, 'Template-Impor-Siswa-SDN-Cijantung-01.xlsx');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array', cellDates: false });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });

      if (rawJson.length === 0) {
        toast.warning('File Excel/CSV kosong.');
        return;
      }

      const seenInFile = new Set<string>();
      const mapped: ParsedRow[] = rawJson.map((raw) => {
        const get = (...aliases: string[]): unknown => {
          for (const key of Object.keys(raw)) {
            if (aliases.includes(normalizeHeader(key))) return raw[key];
          }
          return '';
        };

        const nisn = String(get('nisn') || '').trim();
        const jkRaw = String(get('jk', 'jeniskelamin', 'kelamin') || 'L').trim().toUpperCase();
        const statusRaw = String(get('status') || 'Aktif').trim();
        const status: ParsedRow['status'] =
          statusRaw === 'Lulus' || statusRaw === 'Mutasi Keluar' ? statusRaw : 'Aktif';

        const isDuplicateDb = nisn !== '' && existingNisnSet.has(nisn);
        const isDuplicateFile = nisn !== '' && seenInFile.has(nisn);
        if (nisn) seenInFile.add(nisn);

        return {
          nis: String(get('nis', 'noinduk') || '').trim(),
          nisn,
          nik: String(get('nik') || '').trim(),
          nama: String(get('nama', 'namalengkap', 'namasiswa') || '').trim(),
          jk: jkRaw.startsWith('P') ? 'P' : 'L',
          tempat_lahir: String(get('tempatlahir', 'tmplahir') || '').trim(),
          tanggal_lahir: parseExcelDate(get('tanggallahir', 'tgllahir')),
          agama: String(get('agama') || 'Islam').trim(),
          alamat: String(get('alamat') || '').trim(),
          ayah: String(get('ayah', 'namaayah') || '').trim(),
          ibu: String(get('ibu', 'namaibu') || '').trim(),
          pekerjaan_ortu: String(get('pekerjaanortu', 'pekerjaan') || '').trim(),
          telp_ortu: String(get('telportu', 'notelp', 'hp', 'telepon') || '').trim(),
          goldar: String(get('goldar', 'golongandarah') || '').trim(),
          fisik: String(get('fisik', 'kondisifisik') || '').trim(),
          asal_tk: String(get('asaltk', 'tk') || '').trim(),
          tgl_masuk: parseExcelDate(get('tglmasuk', 'tanggalmasuk')),
          tahun_masuk: String(get('tahunmasuk', 'angkatan') || '').trim(),
          kelas: normalizeKelas(
            get(
              'kelas',
              'rombel',
              'kelassaatini',
              'rombelsaatini',
              'kelasrombel',
              'tingkatrombel',
              'namarombel'
            )
          ),
          status,
          isDuplicateDb,
          isDuplicateFile,
        };
      });

      setBiodataImportSummary(null);
      setParsedRows(mapped);
      toast.info(`${mapped.length} baris dibaca. Periksa pratinjau sebelum menyimpan.`);
    } catch {
      toast.error('Gagal membaca file Excel/CSV.');
    }
  };

  const handleCommitImport = async () => {
    if (parsedRows.length === 0) return;
    setImporting(true);
    setBiodataImportSummary(null);
    try {
      const res = await api.post<{
        inserted: number;
        updated: number;
        skipped: number;
        failed?: number;
        errors?: string[];
      }>('/siswa/import', { rows: parsedRows, mode: duplicateMode });
      setBiodataImportSummary(res);
      if ((res.failed || 0) > 0 || (res.errors && res.errors.length > 0)) {
        toast.warning(
          `Impor selesai dengan catatan: ${res.inserted} ditambah, ${res.updated} diperbarui, ${res.failed || 0} gagal.`
        );
      } else {
        toast.success(
          `Impor selesai: ${res.inserted} ditambah, ${res.updated} diperbarui, ${res.skipped} dilewati.`
        );
      }
      setParsedRows([]);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal mengimpor data.');
    } finally {
      setImporting(false);
    }
  };

  const handleExportXlsx = async () => {
    setExporting(true);
    try {
      const qs = new URLSearchParams();
      if (exportTahun) qs.set('tahun_masuk', exportTahun);
      if (exportStatus) qs.set('status', exportStatus);

      const res = await api.get<{
        mapel: Mapel[];
        siswa: (Siswa & { semesters: Record<string, NilaiSemesterData> })[];
      }>(`/nilai/export?${qs.toString()}`);

      const mapelList = res.mapel || [];
      const siswaList = res.siswa || [];

      const sheet1Rows = siswaList.map((s, idx) => ({
        No: idx + 1,
        NIS: s.nis || '',
        NISN: s.nisn || '',
        NIK: s.nik || '',
        Nama: s.nama,
        JK: s.jk,
        'Tempat Lahir': s.tempat_lahir || '',
        'Tanggal Lahir': s.tanggal_lahir || '',
        Agama: s.agama || '',
        Alamat: s.alamat || '',
        Ayah: s.ayah || '',
        Ibu: s.ibu || '',
        'Pekerjaan Ortu': s.pekerjaan_ortu || '',
        'Telp Ortu': s.telp_ortu || '',
        Goldar: s.goldar || '',
        Fisik: s.fisik || '',
        'Asal TK': s.asal_tk || '',
        'Tgl Masuk': s.tgl_masuk || '',
        'Tahun Masuk': s.tahun_masuk || '',
        Kelas: s.kelas || '',
        Status: s.status,
      }));

      const sheet2Rows = siswaList.map((s, idx) => {
        const row: Record<string, string | number> = {
          No: idx + 1,
          NIS: s.nis || '',
          NISN: s.nisn || '',
          Nama: s.nama,
          Angkatan: s.tahun_masuk || '',
        };
        SEMESTER_LIST.forEach((sem) => {
          const semData = s.semesters?.[sem.kode];
          if (semData && semData.scores) {
            const vals = Object.values(semData.scores).filter((v): v is number => v !== null);
            row[sem.kode] =
              vals.length > 0
                ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2))
                : '';
          } else {
            row[sem.kode] = '';
          }
        });
        return row;
      });

      const sheet3Rows: Record<string, string | number>[] = [];
      siswaList.forEach((s) => {
        SEMESTER_LIST.forEach((sem) => {
          const semData = s.semesters?.[sem.kode];
          if (!semData) return;
          const row: Record<string, string | number> = {
            NIS: s.nis || '',
            NISN: s.nisn || '',
            Nama: s.nama,
            Angkatan: s.tahun_masuk || '',
            Semester: sem.kode,
            'Tahun Ajaran': semData.tahun_ajaran || '',
          };
          mapelList.forEach((m) => {
            row[m.singkatan] = semData.scores?.[m.id] ?? '';
          });
          row['Sakit'] = semData.sakit ?? 0;
          row['Izin'] = semData.izin ?? 0;
          row['Alpa'] = semData.alpa ?? 0;
          row['Ekskul'] = semData.ekskul || '';
          row['Catatan'] = semData.catatan || '';
          sheet3Rows.push(row);
        });
      });

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheet1Rows), 'Biodata Pokok');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheet2Rows), 'Rekap Nilai 12 Semester');
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(sheet3Rows.length > 0 ? sheet3Rows : [{ Info: 'Belum ada nilai' }]),
        'Longitudinal'
      );

      const suffix = exportTahun || 'Semua-Angkatan';
      XLSX.writeFile(wb, `E-Buku-Induk-SDN-Cijantung-01-${suffix}.xlsx`);
      toast.success(`Berhasil mengekspor ${siswaList.length} data siswa ke Excel (.xlsx).`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal mengekspor data.');
    } finally {
      setExporting(false);
    }
  };

  const dupCount = parsedRows.filter((r) => r.isDuplicateDb || r.isDuplicateFile).length;

  return (
    <div className="space-y-6">
      {/* Sub-Tab Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('nilai')}
          className={cn(
            'inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition',
            activeTab === 'nilai'
              ? 'bg-brand-600 text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
          )}
        >
          <Award className="h-4 w-4" />
          <span>Impor Nilai Massal</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('biodata')}
          className={cn(
            'inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition',
            activeTab === 'biodata'
              ? 'bg-brand-600 text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
          )}
        >
          <Users className="h-4 w-4" />
          <span>Impor Biodata Siswa</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('ekspor')}
          className={cn(
            'inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition',
            activeTab === 'ekspor'
              ? 'bg-brand-600 text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
          )}
        >
          <Download className="h-4 w-4" />
          <span>Ekspor Buku Induk</span>
        </button>
      </div>

      {/* Tab 1: Impor Nilai Massal */}
      {activeTab === 'nilai' && <ImporNilaiMassalTab tahunList={tahunList} />}

      {/* Tab 2: Impor Biodata Siswa */}
      {activeTab === 'biodata' && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Upload className="h-5 w-5 text-brand-600" />
              <CardTitle>Impor Massal Biodata Siswa (.xlsx / .csv)</CardTitle>
            </div>
            <Button variant="outline" size="sm" onClick={handleDownloadTemplate}>
              <FileDown className="h-4 w-4" />
              <span>Unduh Template .xlsx</span>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-8 text-center dark:border-slate-700 dark:bg-slate-800/30">
              <FileSpreadsheet className="mb-2 h-10 w-10 text-brand-600" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Pilih file Excel (.xlsx / .xls) atau CSV
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Otomatis mendeteksi tanggal serial Excel, normalisasi kelas (mis. 3 B), dan validasi duplikat NISN.
              </p>
              <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-700">
                <Upload className="h-4 w-4" />
                <span>Pilih File</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

            {biodataImportSummary && (
              <div
                className={cn(
                  'rounded-xl border p-4 text-sm',
                  (biodataImportSummary.errors?.length || 0) > 0
                    ? 'border-amber-200 bg-amber-50/80 dark:border-amber-900/60 dark:bg-amber-950/30'
                    : 'border-emerald-200 bg-emerald-50/80 dark:border-emerald-900/60 dark:bg-emerald-950/30'
                )}
              >
                <p className="font-bold text-slate-900 dark:text-white">
                  Hasil Impor Biodata Siswa:
                </p>
                <p className="mt-1 text-slate-700 dark:text-slate-200">
                  Ditambah: <strong>{biodataImportSummary.inserted}</strong> &bull; Diperbarui:{' '}
                  <strong>{biodataImportSummary.updated}</strong> &bull; Dilewati:{' '}
                  <strong>{biodataImportSummary.skipped}</strong> &bull; Gagal:{' '}
                  <strong>{biodataImportSummary.failed || 0}</strong>
                </p>
                {biodataImportSummary.errors && biodataImportSummary.errors.length > 0 && (
                  <div className="mt-3 max-h-48 overflow-y-auto rounded-lg border border-rose-200 bg-white/80 p-3 dark:border-rose-900/50 dark:bg-slate-900/70">
                    <p className="mb-1 text-xs font-semibold text-rose-700 dark:text-rose-300">
                      Detail Baris Bermasalah ({biodataImportSummary.errors.length}):
                    </p>
                    <ul className="list-disc space-y-0.5 pl-4 text-xs text-rose-700 dark:text-rose-300">
                      {biodataImportSummary.errors.map((errMsg, idx) => (
                        <li key={idx}>{errMsg}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {parsedRows.length > 0 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="flex items-center gap-3 text-sm">
                    <Badge variant="info">{parsedRows.length} Baris</Badge>
                    {dupCount > 0 ? (
                      <Badge variant="warning">
                        <AlertTriangle className="mr-1 h-3.5 w-3.5" />
                        {dupCount} Duplikat NISN
                      </Badge>
                    ) : (
                      <Badge variant="success">
                        <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                        Tidak ada duplikat NISN
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="w-56">
                      <Select
                        value={duplicateMode}
                        onChange={(e) =>
                          setDuplicateMode(e.target.value as 'skip_duplicate' | 'update_duplicate')
                        }
                      >
                        <option value="skip_duplicate">Lewati Duplikat NISN</option>
                        <option value="update_duplicate">Perbarui Data Duplikat</option>
                      </Select>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => setParsedRows([])}>
                      Batal
                    </Button>
                    <Button onClick={handleCommitImport} loading={importing}>
                      Proses Impor ({parsedRows.length} Baris)
                    </Button>
                  </div>
                </div>

                <div className="max-h-96 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-100 font-semibold dark:bg-slate-800">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">NIS</th>
                        <th className="px-3 py-2">NISN</th>
                        <th className="px-3 py-2">Nama</th>
                        <th className="px-3 py-2">JK</th>
                        <th className="px-3 py-2">Tgl Lahir</th>
                        <th className="px-3 py-2">Angkatan</th>
                        <th className="px-3 py-2">Kelas</th>
                        <th className="px-3 py-2">Validasi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {parsedRows.slice(0, 100).map((r, i) => (
                        <tr key={i}>
                          <td className="px-3 py-2 font-mono">{i + 1}</td>
                          <td className="px-3 py-2 font-mono">{r.nis || '-'}</td>
                          <td className="px-3 py-2 font-mono">{r.nisn || '-'}</td>
                          <td className="px-3 py-2 font-semibold">{r.nama || <span className="text-rose-500">Kosong!</span>}</td>
                          <td className="px-3 py-2">{r.jk}</td>
                          <td className="px-3 py-2">{r.tanggal_lahir || '-'}</td>
                          <td className="px-3 py-2">{r.tahun_masuk || '-'}</td>
                          <td className="px-3 py-2">{r.kelas || '-'}</td>
                          <td className="px-3 py-2">
                            {r.isDuplicateDb ? (
                              <Badge variant="warning">Sudah ada di DB</Badge>
                            ) : r.isDuplicateFile ? (
                              <Badge variant="danger">Duplikat di File</Badge>
                            ) : (
                              <Badge variant="success">Siap Impor</Badge>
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
      )}

      {/* Tab 3: Ekspor Buku Induk */}
      {activeTab === 'ekspor' && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Download className="h-5 w-5 text-brand-600" />
              <CardTitle>Ekspor Buku Induk &amp; Nilai (.xlsx — 3 Sheet)</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="flex flex-wrap items-end gap-4">
            <div className="w-48">
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Filter Angkatan
              </label>
              <Select value={exportTahun} onChange={(e) => setExportTahun(e.target.value)}>
                <option value="">Semua Angkatan</option>
                {tahunList.map((y) => (
                  <option key={y} value={y}>
                    Angkatan {y}
                  </option>
                ))}
              </Select>
            </div>
            <div className="w-48">
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Filter Status
              </label>
              <Select value={exportStatus} onChange={(e) => setExportStatus(e.target.value)}>
                <option value="">Semua Status</option>
                <option value="Aktif">Aktif</option>
                <option value="Lulus">Lulus</option>
                <option value="Mutasi Keluar">Mutasi Keluar</option>
              </Select>
            </div>
            <Button onClick={handleExportXlsx} loading={exporting}>
              <FileSpreadsheet className="h-4 w-4" />
              <span>Unduh Excel (.xlsx)</span>
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
