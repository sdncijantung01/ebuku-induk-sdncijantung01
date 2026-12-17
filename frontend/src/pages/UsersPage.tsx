import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Edit, Trash2, Shield, Eye, EyeOff } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { User, UserRole } from '@/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const { toast } = useToast();
  const [items, setItems] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [saving, setSaving] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<number, boolean>>({});
  const [sessionPasswords, setSessionPasswords] = useState<Record<number, string>>({});
  const [showModalPwd, setShowModalPwd] = useState(false);

  const [form, setForm] = useState({
    username: '',
    password: '',
    nama_lengkap: '',
    nip: '',
    role: 'guru' as UserRole,
    is_active: true,
  });

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<User[]>('/users');
      setItems(res || []);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal memuat daftar akun.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      username: '',
      password: '',
      nama_lengkap: '',
      nip: '',
      role: 'guru',
      is_active: true,
    });
    setShowModalPwd(false);
    setModalOpen(true);
  };

  const openEdit = (u: User) => {
    setEditing(u);
    setForm({
      username: u.username,
      password: '',
      nama_lengkap: u.nama_lengkap,
      nip: u.nip || '',
      role: u.role,
      is_active: u.is_active ?? true,
    });
    setShowModalPwd(false);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/users/${editing.id}`, {
          nama_lengkap: form.nama_lengkap,
          nip: form.nip,
          role: form.role,
          is_active: form.is_active,
          ...(form.password ? { password: form.password } : {}),
        });
        if (form.password) {
          setSessionPasswords((prev) => ({ ...prev, [editing.id]: form.password }));
        }
        toast.success('Akun pengguna berhasil diperbarui.');
      } else {
        const res = await api.post<{ id: number }>('/users', form);
        if (res?.id && form.password) {
          setSessionPasswords((prev) => ({ ...prev, [res.id]: form.password }));
        }
        toast.success('Akun pengguna baru berhasil dibuat.');
      }
      setModalOpen(false);
      fetchUsers();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal menyimpan akun.');
    } finally {
      setSaving(false);
    }
  };

  const toggleRevealPassword = (id: number) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleDelete = async (u: User) => {
    if (!window.confirm(`Hapus permanen akun "${u.username}" (${u.nama_lengkap})?`)) return;
    try {
      await api.delete(`/users/${u.id}`);
      toast.success('Akun berhasil dihapus.');
      fetchUsers();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal menghapus akun.');
    }
  };

  const roleBadge = (r: UserRole) => {
    if (r === 'kepsek') return <Badge variant="purple">Kepala Sekolah</Badge>;
    if (r === 'operator') return <Badge variant="info">Operator</Badge>;
    return <Badge variant="success">Guru</Badge>;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Kelola Akun Pengguna</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Nama Lengkap &amp; NIP akun ber-role <strong>Kepala Sekolah</strong> digunakan otomatis pada blok tanda tangan cetak A4.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          <span>Tambah Akun</span>
        </Button>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3.5">Username</th>
                <th className="px-4 py-3.5">Password</th>
                <th className="px-4 py-3.5">Nama Lengkap</th>
                <th className="px-4 py-3.5">NIP</th>
                <th className="px-4 py-3.5">Role</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={7} className="px-4 py-3">
                      <Skeleton className="h-8 w-full" />
                    </td>
                  </tr>
                ))
              ) : (
                items.map((u) => {
                  const isRevealed = Boolean(revealedIds[u.id]);
                  const knownPwd = sessionPasswords[u.id];
                  return (
                  <tr key={u.id} className="transition-colors hover:bg-brand-50/40 dark:hover:bg-brand-950/20">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 dark:text-white">
                      {u.username}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
                          {isRevealed
                            ? knownPwd || 'Terenkripsi (bcrypt)'
                            : '••••••••'}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleRevealPassword(u.id)}
                          title={isRevealed ? 'Sembunyikan password' : 'Lihat password'}
                          className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-brand-600 dark:hover:bg-slate-800 dark:hover:text-brand-400"
                        >
                          {isRevealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                      {u.nama_lengkap}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{u.nip || '-'}</td>
                    <td className="px-4 py-3">{roleBadge(u.role)}</td>
                    <td className="px-4 py-3">
                      <Badge variant={u.is_active ? 'success' : 'danger'}>
                        {u.is_active ? 'Aktif' : 'Nonaktif'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1">
                        <Button variant="ghost" size="icon" onClick={() => openEdit(u)} title="Edit / Reset Password">
                          <Edit className="h-4 w-4" />
                        </Button>
                        {u.id !== currentUser?.id && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDelete(u)}
                            title="Hapus Akun"
                            className="text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Akun: ${editing.username}` : 'Tambah Akun Baru'}
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {!editing && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Username
              </label>
              <Input
                required
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                placeholder="contoh: guru_kelas1"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Nama Lengkap (beserta gelar jika Kepala Sekolah)
            </label>
            <Input
              required
              value={form.nama_lengkap}
              onChange={(e) => setForm({ ...form, nama_lengkap: e.target.value })}
              placeholder="Contoh: Dra. Siti Aminah, M.Pd."
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                NIP
              </label>
              <Input
                value={form.nip}
                onChange={(e) => setForm({ ...form, nip: e.target.value })}
                placeholder="19700101..."
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Role Akses
              </label>
              <Select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
              >
                <option value="operator">Operator</option>
                <option value="guru">Guru</option>
                <option value="kepsek">Kepala Sekolah</option>
              </Select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              {editing ? 'Reset Password (kosongkan jika tidak diubah)' : 'Password (min. 6 karakter)'}
            </label>
            <div className="relative">
              <Input
                type={showModalPwd ? 'text' : 'password'}
                required={!editing}
                minLength={editing ? 0 : 6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder={editing ? 'Biarkan kosong jika tetap' : 'Minimal 6 karakter'}
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowModalPwd((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                {showModalPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-brand-600"
            />
            <span>Akun Aktif</span>
          </label>

          <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
            <span className="inline-flex items-center gap-1 text-xs text-slate-400">
              <Shield className="h-3.5 w-3.5" /> Password di-hash bcrypt
            </span>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
                Batal
              </Button>
              <Button type="submit" loading={saving}>
                Simpan
              </Button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
