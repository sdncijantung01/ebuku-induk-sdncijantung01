import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  Search,
  Save,
  Grid3X3,
  UserCheck,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useToast } from '@/contexts/ToastContext';
import { cn, computeTahunAjaran, SEMESTER_LIST } from '@/lib/utils';
import { GridNilaiRow, Mapel, NilaiSemesterData, Siswa } from '@/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export function InputNilaiPage() {
  const { toast } = useToast();
  const [mode, setMode] = useState<'grid' | 'siswa'>('grid');

  // --- MODE GRID STATE ---
  const [tahunList, setTahunList] = useState<string[]>([]);
  const [tahunMasuk, setTahunMasuk] = useState('');
  const [kodeSemester, setKodeSemester] = useState<string>('K1S1');
  const [gridMapel, setGridMapel] = useState<Mapel[]>([]);
  const [gridRows, setGridRows] = useState<GridNilaiRow[]>([]);
  const [gridLoading, setGridLoading] = useState(false);
  const [rowStatus, setRowStatus] = useState<Record<number, SaveStatus>>({});
  const saveTimersRef = useRef<Record<number, number>>({});
  const cellRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // --- MODE PER-SISWA STATE ---
  const [siswaSearch, setSiswaSearch] = useState('');
  const [siswaResults, setSiswaResults] = useState<Siswa[]>([]);
  const [selectedSiswa, setSelectedSiswa] = useState<Siswa | null>(null);
  const [siswaMapel, setSiswaMapel] = useState<Mapel[]>([]);
  const [siswaSemesters, setSiswaSemesters] = useState<Record<string, NilaiSemesterData>>({});
  const [activeSmt, setActiveSmt] = useState<string>('K1S1');
  const [siswaLoading, setSiswaLoading] = useState(false);
  const [savingSingle, setSavingSingle] = useState(false);

  // Form untuk 1 semester aktif di Mode Per-Siswa
  const [smtForm, setSmtForm] = useState<NilaiSemesterData>({
    tahun_ajaran: '',
    sakit: 0,
    izin: 0,
    alpa: 0,
    ekskul: '',
    catatan: '',
    scores: {},
  });

  useEffect(() => {
    api
      .get<{ tahun_masuk: string[] }>('/siswa/filters')
      .then((res) => {
        const list = res.tahun_masuk || [];
        setTahunList(list);
        if (list.length > 0) setTahunMasuk(list[0]);
      })
      .catch(() => {});
  }, []);

  const loadGrid = useCallback(async () => {
    if (!tahunMasuk || !kodeSemester) return;
    setGridLoading(true);
    try {
      const res = await api.get<{
        mapel: Mapel[];
        items: GridNilaiRow[];
      }>(`/nilai/grid?tahun_masuk=${encodeURIComponent(tahunMasuk)}&kode_semester=${kodeSemester}`);
      setGridMapel(res.mapel || []);
      setGridRows(res.items || []);
      setRowStatus({});
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal memuat grid nilai.');
    } finally {
      setGridLoading(false);
    }
  }, [tahunMasuk, kodeSemester, toast]);

  useEffect(() => {
    if (mode === 'grid' && tahunMasuk) {
      loadGrid();
    }
  }, [mode, tahunMasuk, kodeSemester, loadGrid]);

  const persistGridRow = useCallback(
    async (row: GridNilaiRow) => {
      setRowStatus((prev) => ({ ...prev, [row.siswa_id]: 'saving' }));
      try {
        await api.post('/nilai/grid-row', {
          siswa_id: row.siswa_id,
          kode_semester: kodeSemester,
          tahun_ajaran: row.tahun_ajaran,
          sakit: row.sakit,
          izin: row.izin,
          alpa: row.alpa,
          ekskul: row.ekskul,
          catatan: row.catatan,
          scores: row.scores,
        });
        setRowStatus((prev) => ({ ...prev, [row.siswa_id]: 'saved' }));
      } catch (err) {
        setRowStatus((prev) => ({ ...prev, [row.siswa_id]: 'error' }));
        toast.error(
          err instanceof ApiError ? err.message : `Gagal menyimpan nilai ${row.nama}.`
        );
      }
    },
    [kodeSemester, toast]
  );

  const scheduleAutoSave = (updatedRow: GridNilaiRow) => {
    const sid = updatedRow.siswa_id;
    if (saveTimersRef.current[sid]) {
      window.clearTimeout(saveTimersRef.current[sid]);
    }
    setRowStatus((prev) => ({ ...prev, [sid]: 'saving' }));
    saveTimersRef.current[sid] = window.setTimeout(() => {
      persistGridRow(updatedRow);
    }, 650);
  };

  const updateGridScore = (rowIdx: number, mapelId: number, rawVal: string) => {
    const val = rawVal === '' ? null : Math.min(100, Math.max(0, Number(rawVal)));
    setGridRows((prev) => {
      const copy = [...prev];
      const target = {
        ...copy[rowIdx],
        scores: { ...copy[rowIdx].scores, [mapelId]: Number.isNaN(val) ? null : val },
      };
      copy[rowIdx] = target;
      scheduleAutoSave(target);
      return copy;
    });
  };

  const updateGridField = (
    rowIdx: number,
    field: 'sakit' | 'izin' | 'alpa' | 'catatan',
    rawVal: string
  ) => {
    setGridRows((prev) => {
      const copy = [...prev];
      const target = {
        ...copy[rowIdx],
        [field]: field === 'catatan' ? rawVal : Math.max(0, parseInt(rawVal || '0', 10) || 0),
      };
      copy[rowIdx] = target;
      scheduleAutoSave(target);
      return copy;
    });
  };

  // Navigasi cepat ala Excel (Enter / Panah)
  const totalCols = gridMapel.length + 4; // mapel + sakit, izin, alpa, catatan
  const handleGridKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, r: number, c: number) => {
    let nextR = r;
    let nextC = c;

    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      nextR = Math.min(gridRows.length - 1, r + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      nextR = Math.max(0, r - 1);
    } else if (e.key === 'ArrowRight' && e.currentTarget.selectionStart === e.currentTarget.value.length) {
      nextC = Math.min(totalCols - 1, c + 1);
    } else if (e.key === 'ArrowLeft' && e.currentTarget.selectionStart === 0) {
      nextC = Math.max(0, c - 1);
    } else {
      return;
    }

    const nextEl = cellRefs.current[`${nextR}:${nextC}`];
    if (nextEl) {
      nextEl.focus();
      nextEl.select();
    }
  };

  // --- MODE PER-SISWA LOGIC ---
  useEffect(() => {
    if (mode !== 'siswa' || siswaSearch.trim().length < 2) {
      setSiswaResults([]);
      return;
    }
    const t = setTimeout(() => {
      api
        .get<{ items: Siswa[] }>(`/siswa?search=${encodeURIComponent(siswaSearch.trim())}&per_page=8`)
        .then((res) => setSiswaResults(res.items || []))
        .catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [mode, siswaSearch]);

  const selectStudent = async (s: Siswa) => {
    setSelectedSiswa(s);
    setSiswaResults([]);
    setSiswaSearch(s.nama);
    setSiswaLoading(true);
    try {
      const res = await api.get<{
        siswa: Siswa;
        mapel: Mapel[];
        semesters: Record<string, NilaiSemesterData>;
      }>(`/nilai/siswa/${s.id}`);
      setSiswaMapel(res.mapel || []);
      setSiswaSemesters(res.semesters || {});
      loadSemesterToForm('K1S1', res.semesters || {}, s);
      setActiveSmt('K1S1');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal memuat nilai siswa.');
    } finally {
      setSiswaLoading(false);
    }
  };

  const loadSemesterToForm = (
    kode: string,
    semMap: Record<string, NilaiSemesterData>,
    siswaObj: Siswa | null
  ) => {
    const existing = semMap[kode];
    if (existing) {
      setSmtForm({
        tahun_ajaran: existing.tahun_ajaran || computeTahunAjaran(siswaObj?.tahun_masuk, kode),
        sakit: existing.sakit || 0,
        izin: existing.izin || 0,
        alpa: existing.alpa || 0,
        ekskul: existing.ekskul || '',
        catatan: existing.catatan || '',
        scores: { ...(existing.scores || {}) },
      });
    } else {
      setSmtForm({
        tahun_ajaran: computeTahunAjaran(siswaObj?.tahun_masuk, kode),
        sakit: 0,
        izin: 0,
        alpa: 0,
        ekskul: '',
        catatan: '',
        scores: {},
      });
    }
  };

  const handleSaveSingleSemester = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSiswa) return;
    setSavingSingle(true);
    try {
      await api.post('/nilai/grid-row', {
        siswa_id: selectedSiswa.id,
        kode_semester: activeSmt,
        ...smtForm,
      });
      setSiswaSemesters((prev) => ({
        ...prev,
        [activeSmt]: { ...smtForm },
      }));
      toast.success(`Nilai ${activeSmt} untuk ${selectedSiswa.nama} berhasil disimpan.`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal menyimpan nilai.');
    } finally {
      setSavingSingle(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode('grid')}
            className={cn(
              'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition',
              mode === 'grid'
                ? 'bg-brand-600 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            )}
          >
            <Grid3X3 className="h-4 w-4" />
            <span>Mode Grid (Massal Auto-Save)</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('siswa')}
            className={cn(
              'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition',
              mode === 'siswa'
                ? 'bg-brand-600 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            )}
          >
            <UserCheck className="h-4 w-4" />
            <span>Mode Per-Siswa (12 Semester)</span>
          </button>
        </div>
      </div>

      {mode === 'grid' ? (
        <>
          <Card className="p-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Angkatan (Tahun Masuk)
                </label>
                <Select value={tahunMasuk} onChange={(e) => setTahunMasuk(e.target.value)}>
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
                <Select value={kodeSemester} onChange={(e) => setKodeSemester(e.target.value)}>
                  {SEMESTER_LIST.map((s) => (
                    <option key={s.kode} value={s.kode}>
                      {s.kode} — {s.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex items-end">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Navigasi cepat: gunakan <strong>Enter</strong> / <strong>Tab</strong> /{' '}
                  <strong>Panah</strong>. Perubahan otomatis tersimpan per baris.
                </p>
              </div>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-600 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300">
                  <tr>
                    <th className="sticky left-0 z-10 bg-slate-50 px-3 py-3 dark:bg-slate-800">No</th>
                    <th className="sticky left-10 z-10 min-w-[180px] bg-slate-50 px-3 py-3 dark:bg-slate-800">
                      Nama Siswa
                    </th>
                    {gridMapel.map((m) => (
                      <th key={m.id} className="min-w-[68px] px-2 py-3 text-center" title={m.nama}>
                        {m.singkatan}
                      </th>
                    ))}
                    <th className="min-w-[54px] px-2 py-3 text-center">S</th>
                    <th className="min-w-[54px] px-2 py-3 text-center">I</th>
                    <th className="min-w-[54px] px-2 py-3 text-center">A</th>
                    <th className="min-w-[140px] px-2 py-3">Catatan</th>
                    <th className="px-3 py-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {gridLoading ? (
                    Array.from({ length: 6 }).map((_, i) => (
                      <tr key={i}>
                        <td colSpan={gridMapel.length + 7} className="p-3">
                          <Skeleton className="h-8 w-full" />
                        </td>
                      </tr>
                    ))
                  ) : gridRows.length === 0 ? (
                    <tr>
                      <td colSpan={gridMapel.length + 7} className="py-10 text-center text-sm text-slate-500">
                        Tidak ada siswa pada angkatan ini.
                      </td>
                    </tr>
                  ) : (
                    gridRows.map((row, rIdx) => {
                      const st = rowStatus[row.siswa_id] || 'idle';
                      return (
                        <tr key={row.siswa_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                          <td className="sticky left-0 bg-white px-3 py-2 font-mono text-slate-500 dark:bg-slate-900">
                            {rIdx + 1}
                          </td>
                          <td className="sticky left-10 bg-white px-3 py-2 font-semibold text-slate-900 dark:bg-slate-900 dark:text-white">
                            <p className="truncate max-w-[180px]">{row.nama}</p>
                            <p className="text-[10px] font-normal text-slate-400">
                              {row.kelas || '-'} &bull; {row.nis || 'No NIS'}
                            </p>
                          </td>

                          {gridMapel.map((m, cIdx) => (
                            <td key={m.id} className="px-1.5 py-1.5">
                              <input
                                ref={(el) => {
                                  cellRefs.current[`${rIdx}:${cIdx}`] = el;
                                }}
                                type="number"
                                min={0}
                                max={100}
                                value={row.scores[m.id] ?? ''}
                                onChange={(e) => updateGridScore(rIdx, m.id, e.target.value)}
                                onKeyDown={(e) => handleGridKeyDown(e, rIdx, cIdx)}
                                className="h-8 w-16 rounded-md border border-slate-200 bg-white px-1.5 text-center text-xs font-semibold text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                              />
                            </td>
                          ))}

                          {(['sakit', 'izin', 'alpa'] as const).map((att, aIdx) => {
                            const colIdx = gridMapel.length + aIdx;
                            return (
                              <td key={att} className="px-1 py-1.5">
                                <input
                                  ref={(el) => {
                                    cellRefs.current[`${rIdx}:${colIdx}`] = el;
                                  }}
                                  type="number"
                                  min={0}
                                  value={row[att]}
                                  onChange={(e) => updateGridField(rIdx, att, e.target.value)}
                                  onKeyDown={(e) => handleGridKeyDown(e, rIdx, colIdx)}
                                  className="h-8 w-12 rounded-md border border-slate-200 bg-white px-1 text-center text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                />
                              </td>
                            );
                          })}

                          <td className="px-1.5 py-1.5">
                            <input
                              ref={(el) => {
                                cellRefs.current[`${rIdx}:${gridMapel.length + 3}`] = el;
                              }}
                              type="text"
                              value={row.catatan}
                              onChange={(e) => updateGridField(rIdx, 'catatan', e.target.value)}
                              onKeyDown={(e) => handleGridKeyDown(e, rIdx, gridMapel.length + 3)}
                              placeholder="Catatan..."
                              className="h-8 w-36 rounded-md border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </td>

                          <td className="px-3 py-2 text-center">
                            {st === 'saving' && (
                              <Loader2 className="mx-auto h-4 w-4 animate-spin text-amber-500" />
                            )}
                            {st === 'saved' && (
                              <CheckCircle2 className="mx-auto h-4 w-4 text-emerald-500" />
                            )}
                            {st === 'error' && (
                              <AlertCircle className="mx-auto h-4 w-4 text-rose-500" />
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : (
        /* MODE PER-SISWA (12 SEMESTER) */
        <div className="space-y-5">
          <Card className="p-4">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
              Cari &amp; Pilih Siswa
            </label>
            <div className="relative max-w-lg">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={siswaSearch}
                onChange={(e) => setSiswaSearch(e.target.value)}
                placeholder="Ketik minimal 2 huruf nama / NIS / NISN..."
                className="pl-9"
              />
              {siswaResults.length > 0 && (
                <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  {siswaResults.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => selectStudent(s)}
                      className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <span className="font-semibold text-slate-900 dark:text-white">{s.nama}</span>
                      <span className="text-xs text-slate-500">
                        {s.nis || '-'} &bull; Angkatan {s.tahun_masuk || '-'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </Card>

          {siswaLoading ? (
            <Skeleton className="h-96 rounded-2xl" />
          ) : selectedSiswa ? (
            <>
              {/* Matriks 12 Tombol Semester */}
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle>{selectedSiswa.nama}</CardTitle>
                      <p className="text-xs text-slate-500">
                        NIS: {selectedSiswa.nis || '-'} &bull; Angkatan {selectedSiswa.tahun_masuk || '-'}
                      </p>
                    </div>
                    <Badge variant="info">
                      Tahun Ajaran {activeSmt}: {smtForm.tahun_ajaran || '-'}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {SEMESTER_LIST.map((s) => {
                      const hasData = Boolean(siswaSemesters[s.kode]);
                      const isActive = activeSmt === s.kode;
                      return (
                        <button
                          key={s.kode}
                          type="button"
                          onClick={() => {
                            setActiveSmt(s.kode);
                            loadSemesterToForm(s.kode, siswaSemesters, selectedSiswa);
                          }}
                          className={cn(
                            'flex flex-col items-center rounded-xl border p-2.5 text-center transition',
                            isActive
                              ? 'border-brand-600 bg-brand-50 text-brand-700 ring-2 ring-brand-500/20 dark:bg-brand-950/60 dark:text-brand-300'
                              : hasData
                                ? 'border-emerald-200 bg-emerald-50/60 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400'
                          )}
                        >
                          <span className="text-xs font-bold">{s.kode}</span>
                          <span className="text-[10px] opacity-80">{s.short}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Form Nilai Semester Aktif */}
                  <form onSubmit={handleSaveSingleSemester} className="space-y-4 border-t border-slate-100 pt-5 dark:border-slate-800">
                    <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
                      {siswaMapel.map((m) => (
                        <div key={m.id}>
                          <label className="mb-1 block truncate text-xs font-medium text-slate-700 dark:text-slate-300" title={m.nama}>
                            {m.singkatan} — {m.nama}
                          </label>
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            value={smtForm.scores[m.id] ?? ''}
                            onChange={(e) => {
                              const v = e.target.value === '' ? null : Math.min(100, Math.max(0, Number(e.target.value)));
                              setSmtForm((prev) => ({
                                ...prev,
                                scores: { ...prev.scores, [m.id]: v },
                              }));
                            }}
                          />
                        </div>
                      ))}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-4">
                      <div>
                        <label className="mb-1 block text-xs font-medium">Tahun Ajaran</label>
                        <Input
                          value={smtForm.tahun_ajaran}
                          onChange={(e) => setSmtForm({ ...smtForm, tahun_ajaran: e.target.value })}
                          placeholder="2024/2025"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium">Sakit</label>
                        <Input
                          type="number"
                          min={0}
                          value={smtForm.sakit}
                          onChange={(e) => setSmtForm({ ...smtForm, sakit: parseInt(e.target.value || '0', 10) })}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium">Izin</label>
                        <Input
                          type="number"
                          min={0}
                          value={smtForm.izin}
                          onChange={(e) => setSmtForm({ ...smtForm, izin: parseInt(e.target.value || '0', 10) })}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium">Alpa</label>
                        <Input
                          type="number"
                          min={0}
                          value={smtForm.alpa}
                          onChange={(e) => setSmtForm({ ...smtForm, alpa: parseInt(e.target.value || '0', 10) })}
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium">Ekstrakurikuler</label>
                        <Input
                          value={smtForm.ekskul}
                          onChange={(e) => setSmtForm({ ...smtForm, ekskul: e.target.value })}
                          placeholder="Contoh: Pramuka (Baik)"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium">Catatan Wali Kelas</label>
                        <Input
                          value={smtForm.catatan}
                          onChange={(e) => setSmtForm({ ...smtForm, catatan: e.target.value })}
                          placeholder="Catatan perkembangan siswa"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <Button type="submit" loading={savingSingle}>
                        <Save className="h-4 w-4" />
                        <span>Simpan Semester {activeSmt}</span>
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>

              {/* Tabel Rekap 12 Semester */}
              <Card className="overflow-hidden">
                <CardHeader>
                  <CardTitle>Rekapitulasi Nilai 12 Semester</CardTitle>
                </CardHeader>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 font-semibold dark:border-slate-800 dark:bg-slate-800/60">
                      <tr>
                        <th className="px-3 py-2.5">Mata Pelajaran</th>
                        {SEMESTER_LIST.map((s) => (
                          <th key={s.kode} className="px-2 py-2.5 text-center">
                            {s.kode}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {siswaMapel.map((m) => (
                        <tr key={m.id}>
                          <td className="px-3 py-2 font-medium">{m.nama}</td>
                          {SEMESTER_LIST.map((s) => {
                            const val = siswaSemesters[s.kode]?.scores?.[m.id];
                            return (
                              <td key={s.kode} className="px-2 py-2 text-center font-mono">
                                {val ?? '-'}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
