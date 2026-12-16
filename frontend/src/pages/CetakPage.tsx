import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Printer, Search, Users, User } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useToast } from '@/contexts/ToastContext';
import { cn } from '@/lib/utils';
import { KepsekInfo, Mapel, NilaiSemesterData, Siswa } from '@/types';
import { Card } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { LembarIndukA4 } from '@/components/cetak/LembarIndukA4';

interface PrintableStudent {
  siswa: Siswa;
  semesters: Record<string, NilaiSemesterData>;
}

export function CetakPage() {
  const [searchParams] = useSearchParams();
  const { toast } = useToast();

  const [mode, setMode] = useState<'single' | 'massal'>('single');
  const [loading, setLoading] = useState(false);

  // Single mode
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Siswa[]>([]);
  const [singleData, setSingleData] = useState<PrintableStudent | null>(null);

  // Massal mode
  const [tahunList, setTahunList] = useState<string[]>([]);
  const [tahunMasuk, setTahunMasuk] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [massalList, setMassalList] = useState<PrintableStudent[]>([]);

  const [mapel, setMapel] = useState<Mapel[]>([]);
  const [kepsek, setKepsek] = useState<KepsekInfo | null>(null);

  const loadSingleById = useCallback(
    async (id: number) => {
      setLoading(true);
      try {
        const res = await api.get<{
          siswa: Siswa;
          mapel: Mapel[];
          semesters: Record<string, NilaiSemesterData>;
          kepsek: KepsekInfo | null;
        }>(`/nilai/siswa/${id}`);
        setSingleData({ siswa: res.siswa, semesters: res.semesters || {} });
        setMapel(res.mapel || []);
        setKepsek(res.kepsek || null);
      } catch (err) {
        toast.error(err instanceof ApiError ? err.message : 'Gagal memuat lembar induk.');
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    api
      .get<{ tahun_masuk: string[] }>('/siswa/filters')
      .then((res) => {
        const list = res.tahun_masuk || [];
        setTahunList(list);
        if (list.length > 0) setTahunMasuk(list[0]);
      })
      .catch(() => {});

    const paramId = Number(searchParams.get('siswa_id'));
    if (paramId > 0) {
      setMode('single');
      loadSingleById(paramId);
    }
  }, [searchParams, loadSingleById]);

  useEffect(() => {
    if (mode !== 'single' || searchQuery.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    const t = setTimeout(() => {
      api
        .get<{ items: Siswa[] }>(`/siswa?search=${encodeURIComponent(searchQuery.trim())}&per_page=8`)
        .then((res) => setSearchResults(res.items || []))
        .catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [mode, searchQuery]);

  const loadMassal = async () => {
    if (!tahunMasuk) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ tahun_masuk: tahunMasuk });
      if (statusFilter) qs.set('status', statusFilter);
      const res = await api.get<{
        mapel: Mapel[];
        siswa: (Siswa & { semesters: Record<string, NilaiSemesterData> })[];
        kepsek: KepsekInfo | null;
      }>(`/nilai/cetak-massal?${qs.toString()}`);

      setMapel(res.mapel || []);
      setKepsek(res.kepsek || null);
      setMassalList(
        (res.siswa || []).map((s) => ({
          siswa: s,
          semesters: s.semesters || {},
        }))
      );
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal memuat data cetak massal.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Controls (Hidden when printing) */}
      <div className="no-print space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode('single')}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition',
                mode === 'single'
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300'
              )}
            >
              <User className="h-4 w-4" />
              <span>Cetak Tunggal</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('massal')}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition',
                mode === 'massal'
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300'
              )}
            >
              <Users className="h-4 w-4" />
              <span>Cetak Massal per Angkatan</span>
            </button>
          </div>

          <Button
            onClick={() => window.print()}
            disabled={mode === 'single' ? !singleData : massalList.length === 0}
          >
            <Printer className="h-4 w-4" />
            <span>Cetak / Simpan PDF (A4)</span>
          </Button>
        </div>

        <Card className="p-4">
          {mode === 'single' ? (
            <div className="relative max-w-lg">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari siswa berdasarkan Nama / NIS / NISN..."
                className="pl-9"
              />
              {searchResults.length > 0 && (
                <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  {searchResults.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setSearchResults([]);
                        setSearchQuery(s.nama);
                        loadSingleById(s.id);
                      }}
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
          ) : (
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-48">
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
              <div className="w-48">
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Status Siswa
                </label>
                <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="">Semua Status</option>
                  <option value="Aktif">Aktif</option>
                  <option value="Lulus">Lulus</option>
                  <option value="Mutasi Keluar">Mutasi Keluar</option>
                </Select>
              </div>
              <Button onClick={loadMassal} loading={loading}>
                Muat Lembar Angkatan
              </Button>
              {massalList.length > 0 && (
                <span className="text-xs font-medium text-slate-500">
                  Siap cetak: <strong>{massalList.length}</strong> halaman A4
                </span>
              )}
            </div>
          )}
        </Card>
      </div>

      {/* Print Preview Area */}
      {loading ? (
        <Skeleton className="mx-auto h-[297mm] max-w-[210mm] rounded-xl" />
      ) : mode === 'single' ? (
        singleData ? (
          <LembarIndukA4
            siswa={singleData.siswa}
            mapel={mapel}
            semesters={singleData.semesters}
            kepsek={kepsek}
          />
        ) : (
          <div className="no-print rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
            Pilih siswa terlebih dahulu untuk melihat pratinjau cetak A4.
          </div>
        )
      ) : massalList.length > 0 ? (
        <div className="space-y-6 print:space-y-0">
          {massalList.map((item) => (
            <LembarIndukA4
              key={item.siswa.id}
              siswa={item.siswa}
              mapel={mapel}
              semesters={item.semesters}
              kepsek={kepsek}
            />
          ))}
        </div>
      ) : (
        <div className="no-print rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
          Pilih Angkatan lalu klik <strong>Muat Lembar Angkatan</strong> untuk mencetak massal.
        </div>
      )}
    </div>
  );
}
