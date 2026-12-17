import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  UserCheck,
  Award,
  Trash2,
  TrendingUp,
  Activity,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { DashboardData } from '@/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';

export function DashboardPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .get<DashboardData>('/siswa/dashboard')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) toast.error(err instanceof ApiError ? err.message : 'Gagal memuat dasbor.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [toast]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-80 rounded-2xl lg:col-span-2" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      </div>
    );
  }

  const stats = data?.stats;
  const cohorts = data?.cohorts || [];
  const maxCohort = Math.max(1, ...cohorts.map((c) => c.total_siswa));

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-brand-500/20 bg-gradient-to-r from-brand-700 via-brand-600 to-sky-600 p-6 text-white shadow-lg shadow-brand-600/15 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-100">
            SDN Cijantung 01 Jakarta Timur
          </p>
          <h2 className="mt-1 text-xl font-bold sm:text-2xl">
            Selamat Datang, {user?.nama_lengkap}
          </h2>
          <p className="mt-1 text-sm text-brand-100">
            Ringkasan data buku induk siswa, kelengkapan nilai, dan aktivitas sistem.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/siswa"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-brand-700 shadow-sm transition hover:bg-brand-50"
          >
            <span>Buka Buku Induk</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-t-4 border-t-brand-500 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <CardContent className="flex items-start justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Siswa Aktif
              </p>
              <p className="mt-2 text-3xl font-extrabold text-slate-900 dark:text-white">
                {stats?.total_aktif ?? 0}
              </p>
              <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="rounded bg-sky-50 px-1.5 py-0.5 font-semibold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                  L: {stats?.aktif_l ?? 0}
                </span>
                <span className="rounded bg-rose-50 px-1.5 py-0.5 font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                  P: {stats?.aktif_p ?? 0}
                </span>
              </div>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
              <UserCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-t-4 border-t-emerald-500 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <CardContent className="flex items-start justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Lulus & Mutasi
              </p>
              <p className="mt-2 text-3xl font-extrabold text-slate-900 dark:text-white">
                {(stats?.total_lulus ?? 0) + (stats?.total_mutasi ?? 0)}
              </p>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Lulus: <strong className="text-emerald-700 dark:text-emerald-400">{stats?.total_lulus ?? 0}</strong> &bull; Mutasi:{' '}
                <strong className="text-amber-700 dark:text-amber-400">{stats?.total_mutasi ?? 0}</strong>
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <Award className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-t-4 border-t-sky-500 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <CardContent className="flex items-start justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Total Buku Induk
              </p>
              <p className="mt-2 text-3xl font-extrabold text-slate-900 dark:text-white">
                {stats?.total_semua ?? 0}
              </p>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Tercatat dalam <strong className="text-sky-700 dark:text-sky-400">{cohorts.length}</strong> angkatan
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-t-4 border-t-amber-500 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <CardContent className="flex items-start justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {user?.role === 'operator' ? 'Arsip Sampah' : 'Status Sistem'}
              </p>
              <p className="mt-2 text-3xl font-extrabold text-slate-900 dark:text-white">
                {user?.role === 'operator' ? stats?.total_sampah ?? 0 : 'Aman'}
              </p>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                {user?.role === 'operator'
                  ? 'Siswa soft-delete yang dapat dipulihkan'
                  : 'Koneksi & sesi terenkripsi'}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
              {user?.role === 'operator' ? (
                <Trash2 className="h-5 w-5" />
              ) : (
                <CheckCircle2 className="h-5 w-5" />
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Grid: Sebaran & Progres Nilai + Recent Logs */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Sebaran per Tahun Masuk */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-brand-600" />
              <CardTitle>Sebaran Siswa & Kelengkapan Nilai per Angkatan</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            {cohorts.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                Belum ada data siswa yang tercatat.
              </p>
            ) : (
              <div className="space-y-4">
                {cohorts.map((c) => {
                  const barPct = Math.round((c.total_siswa / maxCohort) * 100);
                  const lPct = c.total_siswa > 0 ? Math.round((c.laki / c.total_siswa) * 100) : 0;
                  return (
                    <div
                      key={c.tahun_masuk}
                      className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="rounded-lg bg-brand-600 px-2.5 py-1 text-xs font-bold text-white">
                            {c.tahun_masuk}
                          </span>
                          <span className="text-sm font-semibold text-slate-900 dark:text-white">
                            {c.total_siswa} Siswa
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            (L: {c.laki}, P: {c.perempuan} &bull; Aktif: {c.aktif})
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs">
                          <Badge variant={c.persen_nilai >= 80 ? 'success' : c.persen_nilai > 0 ? 'warning' : 'default'}>
                            Nilai: {c.siswa_punya_nilai}/{c.total_siswa} ({c.persen_nilai}%)
                          </Badge>
                        </div>
                      </div>

                      {/* Stacked L/P Distribution Bar */}
                      <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                        <div
                          className="flex h-full overflow-hidden rounded-full transition-all duration-500"
                          style={{ width: `${barPct}%` }}
                        >
                          <div
                            className="h-full bg-sky-500"
                            style={{ width: `${lPct}%` }}
                            title={`Laki-laki: ${c.laki}`}
                          />
                          <div
                            className="h-full bg-rose-500"
                            style={{ width: `${100 - lPct}%` }}
                            title={`Perempuan: ${c.perempuan}`}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Aktivitas Terbaru */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-brand-600" />
              <CardTitle>Aktivitas Terbaru</CardTitle>
            </div>
            {(user?.role === 'operator' || user?.role === 'kepsek') && (
              <Link
                to="/audit-logs"
                className="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400"
              >
                Lihat Semua
              </Link>
            )}
          </CardHeader>
          <CardContent>
            {user?.role === 'guru' ? (
              <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Log audit hanya tersedia untuk Operator dan Kepala Sekolah.
              </div>
            ) : (data?.recent_logs || []).length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500">
                Belum ada aktivitas tercatat.
              </div>
            ) : (
              <div className="space-y-3">
                {data?.recent_logs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start gap-3 border-b border-slate-100 pb-3 last:border-0 last:pb-0 dark:border-slate-800"
                  >
                    <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-brand-500" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {log.action}{' '}
                        <span className="font-normal text-slate-500">oleh {log.username}</span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {log.entity}
                        {log.entity_id ? ` #${log.entity_id}` : ''} &bull;{' '}
                        {new Date(log.created_at).toLocaleString('id-ID')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
