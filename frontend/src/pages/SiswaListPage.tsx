import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Plus,
  Edit,
  Trash2,
  RotateCcw,
  Eye,
  Printer,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  User as UserIcon,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { cn } from '@/lib/utils';
import { PaginationMeta, Siswa } from '@/types';
import { Card } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { SiswaFormModal } from '@/components/siswa/SiswaFormModal';
import { SiswaDetailModal } from '@/components/siswa/SiswaDetailModal';

export function SiswaListPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isOperator = user?.role === 'operator';

  const [tab, setTab] = useState<'active' | 'trash'>('active');
  const [items, setItems] = useState<Siswa[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ total: 0, page: 1, per_page: 20, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [tahunList, setTahunList] = useState<string[]>([]);

  // Filters & Sort
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [tahunMasuk, setTahunMasuk] = useState('');
  const [jk, setJk] = useState('');
  const [status, setStatus] = useState('');
  const [hasNis, setHasNis] = useState('');
  const [hasNilai, setHasNilai] = useState('');
  const [fillNis, setFillNis] = useState(true);
  const [onlyEmptyNis, setOnlyEmptyNis] = useState(false);
  const [sortBy, setSortBy] = useState('nis');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingSiswa, setEditingSiswa] = useState<Siswa | null>(null);
  const [prefillNis, setPrefillNis] = useState<string | undefined>(undefined);
  const [detailSiswa, setDetailSiswa] = useState<Siswa | null>(null);

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    api
      .get<{ tahun_masuk: string[] }>('/siswa/filters')
      .then((res) => setTahunList(res.tahun_masuk || []))
      .catch(() => {});
  }, []);

  const fetchSiswa = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        per_page: '20',
        sort_by: sortBy,
        sort_dir: sortDir,
        deleted: tab === 'trash' ? '1' : '0',
        fill_nis: fillNis && tab === 'active' ? '1' : '0',
        only_empty_nis: fillNis && onlyEmptyNis && tab === 'active' ? '1' : '0',
      });
      if (search) qs.set('search', search);
      if (tahunMasuk) qs.set('tahun_masuk', tahunMasuk);
      if (jk) qs.set('jk', jk);
      if (status) qs.set('status', status);
      if (hasNis) qs.set('has_nis', hasNis);
      if (hasNilai) qs.set('has_nilai', hasNilai);

      const res = await api.get<{ items: Siswa[]; meta: PaginationMeta }>(`/siswa?${qs.toString()}`);
      setItems(res.items || []);
      setMeta(res.meta || { total: 0, page: 1, per_page: 20, total_pages: 1 });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal memuat daftar siswa.');
    } finally {
      setLoading(false);
    }
  }, [page, sortBy, sortDir, tab, fillNis, onlyEmptyNis, search, tahunMasuk, jk, status, hasNis, hasNilai, toast]);

  useEffect(() => {
    fetchSiswa();
  }, [fetchSiswa]);

  const toggleSort = (col: string) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
    setPage(1);
  };

  const handleSoftDelete = async (s: Siswa) => {
    if (!window.confirm(`Pindahkan "${s.nama}" ke Arsip Sampah?`)) return;
    try {
      await api.delete(`/siswa/${s.id}`);
      toast.success(`"${s.nama}" dipindahkan ke Arsip Sampah.`);
      fetchSiswa();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal menghapus siswa.');
    }
  };

  const handleRestore = async (s: Siswa) => {
    try {
      await api.post(`/siswa/${s.id}/restore`);
      toast.success(`"${s.nama}" berhasil dipulihkan.`);
      fetchSiswa();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal memulihkan siswa.');
    }
  };

  const handlePermanentDelete = async (s: Siswa) => {
    if (
      !window.confirm(
        `HAPUS PERMANEN "${s.nama}"?\nSeluruh biodata, foto, dan nilai 12 semester akan dihapus permanen dan tidak bisa dikembalikan!`
      )
    ) {
      return;
    }
    try {
      await api.delete(`/siswa/${s.id}/permanent`);
      toast.success(`"${s.nama}" dihapus permanen.`);
      fetchSiswa();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal menghapus permanen.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Tabs */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTab('active');
              setPage(1);
            }}
            className={cn(
              'rounded-xl px-4 py-2 text-sm font-semibold transition',
              tab === 'active'
                ? 'bg-brand-600 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            )}
          >
            Daftar Buku Induk
          </button>
          {isOperator && (
            <button
              type="button"
              onClick={() => {
                setTab('trash');
                setPage(1);
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition',
                tab === 'trash'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              )}
            >
              <Trash2 className="h-4 w-4" />
              <span>Arsip Sampah</span>
            </button>
          )}
        </div>

        {isOperator && tab === 'active' && (
          <Button
            onClick={() => {
              setEditingSiswa(null);
              setPrefillNis(undefined);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Siswa</span>
          </Button>
        )}
      </div>

      {/* Filter Toolbar */}
      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari Nama, NIS, NISN, NIK, Ortu..."
              className="pl-9"
            />
          </div>

          <Select
            value={tahunMasuk}
            onChange={(e) => {
              setTahunMasuk(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Semua Angkatan</option>
            {tahunList.map((y) => (
              <option key={y} value={y}>
                Angkatan {y}
              </option>
            ))}
          </Select>

          <Select
            value={jk}
            onChange={(e) => {
              setJk(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Semua JK</option>
            <option value="L">Laki-laki (L)</option>
            <option value="P">Perempuan (P)</option>
          </Select>

          <Select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Semua Status</option>
            <option value="Aktif">Aktif</option>
            <option value="Mutasi Keluar">Mutasi Keluar</option>
            <option value="Lulus">Lulus</option>
          </Select>

          <Select
            value={`${sortBy}:${sortDir}`}
            onChange={(e) => {
              const [col, dir] = e.target.value.split(':');
              setSortBy(col);
              setSortDir(dir as 'asc' | 'desc');
              setPage(1);
            }}
          >
            <option value="nama:asc">Urut: Nama (A-Z)</option>
            <option value="nama:desc">Urut: Nama (Z-A)</option>
            <option value="nis:asc">Urut: NIS (Kecil-Besar)</option>
            <option value="nis:desc">Urut: NIS (Besar-Kecil)</option>
            <option value="tahun_masuk:desc">Urut: Angkatan Terbaru</option>
            <option value="kelas:asc">Urut: Kelas (A-Z)</option>
          </Select>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <div className="w-44">
            <Select
              value={hasNis}
              onChange={(e) => {
                setHasNis(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Kelengkapan NIS: Semua</option>
              <option value="1">Sudah Ada NIS</option>
              <option value="0">Belum Ada NIS</option>
            </Select>
          </div>
          <div className="w-48">
            <Select
              value={hasNilai}
              onChange={(e) => {
                setHasNilai(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Kelengkapan Nilai: Semua</option>
              <option value="1">Sudah Ada Nilai</option>
              <option value="0">Belum Ada Nilai</option>
            </Select>
          </div>
          {tab === 'active' && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={fillNis}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setFillNis(checked);
                    if (checked) {
                      setSortBy('nis');
                    } else {
                      setOnlyEmptyNis(false);
                    }
                    setPage(1);
                  }}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-brand-600"
                />
                <span>Urutan NIS Lengkap (3000+)</span>
              </label>

              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-xs font-medium text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-300">
                <input
                  type="checkbox"
                  checked={onlyEmptyNis}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setOnlyEmptyNis(checked);
                    if (checked) {
                      setFillNis(true);
                      setSortBy('nis');
                    }
                    setPage(1);
                  }}
                  className="h-3.5 w-3.5 rounded border-amber-300 text-amber-600"
                />
                <span>Hanya Slot Kosong</span>
              </label>
            </div>
          )}
          <span className="ml-auto text-xs font-medium text-slate-500 dark:text-slate-400">
            Total: <strong>{meta.total}</strong> baris
          </span>
        </div>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3.5">
                  <button type="button" onClick={() => toggleSort('nis')} className="inline-flex items-center gap-1 hover:text-brand-600">
                    NIS <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3.5">
                  <button type="button" onClick={() => toggleSort('nisn')} className="inline-flex items-center gap-1 hover:text-brand-600">
                    NISN <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3.5">
                  <button type="button" onClick={() => toggleSort('nama')} className="inline-flex items-center gap-1 hover:text-brand-600">
                    Nama Siswa <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3.5">JK</th>
                <th className="px-4 py-3.5">
                  <button type="button" onClick={() => toggleSort('tahun_masuk')} className="inline-flex items-center gap-1 hover:text-brand-600">
                    Angkatan <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3.5">
                  <button type="button" onClick={() => toggleSort('kelas')} className="inline-flex items-center gap-1 hover:text-brand-600">
                    Kelas <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Nilai</th>
                <th className="px-4 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={9} className="px-4 py-3">
                      <Skeleton className="h-9 w-full" />
                    </td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-sm text-slate-500">
                    {tab === 'trash'
                      ? 'Arsip Sampah kosong.'
                      : 'Tidak ada data siswa yang sesuai dengan filter.'}
                  </td>
                </tr>
              ) : (
                items.map((s) => (
                  <tr
                    key={s.is_empty_slot ? `empty-${s.nis}` : s.id}
                    className={
                      s.is_empty_slot
                        ? 'bg-slate-50/50 transition-colors hover:bg-amber-50/40 dark:bg-slate-900/40 dark:hover:bg-amber-950/20'
                        : 'transition-colors hover:bg-brand-50/40 dark:hover:bg-brand-950/20'
                    }
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-slate-900 dark:text-white">
                      {s.nis ? (
                        s.is_empty_slot ? (
                          <span className="rounded bg-amber-50 px-2 py-0.5 text-amber-700 ring-1 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-800/60">
                            {s.nis}
                          </span>
                        ) : (
                          s.nis
                        )
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {s.nisn || '-'}
                    </td>
                    <td className="px-4 py-3">
                      {s.is_empty_slot ? (
                        <span className="text-xs italic text-slate-400">
                          Slot NIS kosong — Klik ikon pensil untuk mengisi data siswa
                        </span>
                      ) : (
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            {s.foto_url ? (
                              <img src={s.foto_url} alt={s.nama} className="h-full w-full object-cover" />
                            ) : (
                              <UserIcon className="h-4 w-4 text-slate-400" />
                            )}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-white">{s.nama}</p>
                            <p className="text-xs text-slate-500">
                              Ortu: {s.ayah || s.ibu || '-'}
                            </p>
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium">
                      {s.is_empty_slot ? '-' : s.jk}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {s.is_empty_slot ? '-' : s.tahun_masuk || '-'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {s.is_empty_slot ? '-' : s.kelas || '-'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {s.is_empty_slot ? (
                        <Badge variant="warning">Kosong</Badge>
                      ) : (
                        <Badge
                          variant={
                            s.status === 'Aktif'
                              ? 'success'
                              : s.status === 'Lulus'
                                ? 'info'
                                : 'warning'
                          }
                        >
                          {s.status}
                        </Badge>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {s.is_empty_slot ? (
                        '-'
                      ) : (
                        <Badge variant={(s.jumlah_semester || 0) > 0 ? 'purple' : 'default'}>
                          {s.jumlah_semester || 0}/12 Smt
                        </Badge>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {tab === 'active' ? (
                          s.is_empty_slot ? (
                            isOperator && (
                              <Button
                                variant="ghost"
                                size="icon"
                                title={`Isi data siswa untuk NIS ${s.nis}`}
                                onClick={() => {
                                  setEditingSiswa(null);
                                  setPrefillNis(s.nis || undefined);
                                  setFormOpen(true);
                                }}
                                className="text-brand-600 hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-950/40"
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                            )
                          ) : (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Lihat Detail"
                                onClick={() => setDetailSiswa(s)}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Link
                                to={`/cetak?siswa_id=${s.id}`}
                                title="Cetak Lembar Induk"
                                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-brand-600 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                <Printer className="h-4 w-4" />
                              </Link>
                              {isOperator && (
                                <>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    title="Edit Biodata"
                                    onClick={() => {
                                      setEditingSiswa(s);
                                      setPrefillNis(undefined);
                                      setFormOpen(true);
                                    }}
                                  >
                                    <Edit className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    title="Pindahkan ke Arsip Sampah"
                                    onClick={() => handleSoftDelete(s)}
                                    className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </>
                              )}
                            </>
                          )
                        ) : (
                          isOperator && (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleRestore(s)}
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                <span>Pulihkan</span>
                              </Button>
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={() => handlePermanentDelete(s)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Hapus Permanen</span>
                              </Button>
                            </>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span>
            Halaman <strong>{meta.page}</strong> dari <strong>{meta.total_pages}</strong>
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Sebelumnya</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= meta.total_pages}
              onClick={() => setPage((p) => p + 1)}
            >
              <span>Berikutnya</span>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Card>

      <SiswaFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        siswa={editingSiswa}
        initialNis={prefillNis}
        onSaved={fetchSiswa}
      />

      <SiswaDetailModal
        open={detailSiswa !== null}
        onClose={() => setDetailSiswa(null)}
        siswa={detailSiswa}
      />
    </div>
  );
}
