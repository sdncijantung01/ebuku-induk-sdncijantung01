import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Edit, Trash2, BookOpen } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useToast } from '@/contexts/ToastContext';
import { Mapel } from '@/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';

export function MapelPage() {
  const { toast } = useToast();
  const [items, setItems] = useState<Mapel[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Mapel | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    kode: '',
    nama: '',
    singkatan: '',
    urutan: 1,
    is_active: true,
  });

  const fetchMapel = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<Mapel[]>('/mapel');
      setItems(res || []);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal memuat daftar mapel.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchMapel();
  }, [fetchMapel]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      kode: '',
      nama: '',
      singkatan: '',
      urutan: items.length + 1,
      is_active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (m: Mapel) => {
    setEditing(m);
    setForm({
      kode: m.kode,
      nama: m.nama,
      singkatan: m.singkatan,
      urutan: m.urutan,
      is_active: m.is_active,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/mapel/${editing.id}`, form);
        toast.success('Mata pelajaran berhasil diperbarui.');
      } else {
        await api.post('/mapel', form);
        toast.success('Mata pelajaran berhasil ditambahkan.');
      }
      setModalOpen(false);
      fetchMapel();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal menyimpan mapel.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (m: Mapel) => {
    if (!window.confirm(`Hapus atau nonaktifkan mata pelajaran "${m.nama}"?`)) return;
    try {
      await api.delete(`/mapel/${m.id}`);
      toast.success('Mata pelajaran diproses.');
      fetchMapel();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal menghapus mapel.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Master Mata Pelajaran</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Mengatur urutan kolom dan daftar mata pelajaran aktif pada Input Nilai & Cetak Induk.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          <span>Tambah Mapel</span>
        </Button>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3.5">Urutan</th>
                <th className="px-4 py-3.5">Kode</th>
                <th className="px-4 py-3.5">Nama Mata Pelajaran</th>
                <th className="px-4 py-3.5">Singkatan</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={6} className="px-4 py-3">
                      <Skeleton className="h-8 w-full" />
                    </td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    Belum ada mata pelajaran.
                  </td>
                </tr>
              ) : (
                items.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono font-semibold">{m.urutan}</td>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-brand-600 dark:text-brand-400">
                      {m.kode}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                      <div className="flex items-center gap-2">
                        <BookOpen className="h-4 w-4 text-slate-400" />
                        <span>{m.nama}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">{m.singkatan}</td>
                    <td className="px-4 py-3">
                      <Badge variant={m.is_active ? 'success' : 'default'}>
                        {m.is_active ? 'Aktif' : 'Nonaktif'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1">
                        <Button variant="ghost" size="icon" onClick={() => openEdit(m)} title="Edit">
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDelete(m)}
                          title="Hapus"
                          className="text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran'}
        size="sm"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Kode</label>
              <Input
                required
                value={form.kode}
                onChange={(e) => setForm({ ...form, kode: e.target.value.toUpperCase() })}
                placeholder="MTK"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Urutan</label>
              <Input
                type="number"
                min={1}
                required
                value={form.urutan}
                onChange={(e) => setForm({ ...form, urutan: parseInt(e.target.value || '1', 10) })}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Nama Mata Pelajaran
            </label>
            <Input
              required
              value={form.nama}
              onChange={(e) => setForm({ ...form, nama: e.target.value })}
              placeholder="Matematika"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Singkatan (untuk header tabel Grid & Cetak)
            </label>
            <Input
              required
              value={form.singkatan}
              onChange={(e) => setForm({ ...form, singkatan: e.target.value })}
              placeholder="MTK"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-brand-600"
            />
            <span>Aktif digunakan</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" loading={saving}>
              Simpan
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
