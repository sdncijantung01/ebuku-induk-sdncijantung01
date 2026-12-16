import { useCallback, useEffect, useState } from 'react';
import { Search, ChevronLeft, ChevronRight, ShieldCheck } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useToast } from '@/contexts/ToastContext';
import { AuditLog, PaginationMeta } from '@/types';
import { Card } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';

export function AuditLogsPage() {
  const { toast } = useToast();
  const [items, setItems] = useState<AuditLog[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ total: 0, page: 1, per_page: 25, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [entity, setEntity] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), per_page: '25' });
      if (search) qs.set('search', search);
      if (entity) qs.set('entity', entity);
      const res = await api.get<{ items: AuditLog[]; meta: PaginationMeta }>(`/audit-logs?${qs.toString()}`);
      setItems(res.items || []);
      setMeta(res.meta || { total: 0, page: 1, per_page: 25, total_pages: 1 });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal memuat audit log.');
    } finally {
      setLoading(false);
    }
  }, [page, search, entity, toast]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const actionBadge = (action: string) => {
    if (action.includes('DELETE') || action.includes('FAILED')) return <Badge variant="danger">{action}</Badge>;
    if (action.includes('CREATE') || action.includes('RESTORE') || action === 'LOGIN')
      return <Badge variant="success">{action}</Badge>;
    if (action.includes('UPDATE') || action.includes('SAVE') || action.includes('IMPORT'))
      return <Badge variant="info">{action}</Badge>;
    return <Badge variant="default">{action}</Badge>;
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-brand-600" />
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Audit Log Aktivitas</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Rekam jejak otomatis seluruh login, perubahan data siswa, nilai, impor massal, dan akun.
          </p>
        </div>
      </div>

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari username, detail, atau IP..."
              className="pl-9"
            />
          </div>
          <Select
            value={entity}
            onChange={(e) => {
              setEntity(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Semua Entitas</option>
            <option value="auth">Autentikasi (auth)</option>
            <option value="siswa">Siswa (siswa)</option>
            <option value="nilai_semester">Nilai (nilai_semester)</option>
            <option value="mapel">Mapel (mapel)</option>
            <option value="users">Pengguna (users)</option>
          </Select>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3.5">Waktu</th>
                <th className="px-4 py-3.5">User</th>
                <th className="px-4 py-3.5">Aksi</th>
                <th className="px-4 py-3.5">Entitas</th>
                <th className="px-4 py-3.5">Detail</th>
                <th className="px-4 py-3.5">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={6} className="px-4 py-3">
                      <Skeleton className="h-8 w-full" />
                    </td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    Belum ada log aktivitas.
                  </td>
                </tr>
              ) : (
                items.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                      {new Date(log.created_at).toLocaleString('id-ID')}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-900 dark:text-white">
                      {log.username}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">{actionBadge(log.action)}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">
                      {log.entity}
                      {log.entity_id ? ` #${log.entity_id}` : ''}
                    </td>
                    <td className="max-w-md truncate px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {log.details || '-'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-500">
                      {log.ip_address || '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span>
            Total <strong>{meta.total}</strong> entri &bull; Halaman <strong>{meta.page}</strong> /{' '}
            <strong>{meta.total_pages}</strong>
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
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
    </div>
  );
}
