import React, { useEffect, useState } from 'react';
import { Camera, Upload } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { compressImageToWebP } from '@/lib/imageCompress';
import { useToast } from '@/contexts/ToastContext';
import { Siswa, StatusSiswa } from '@/types';
import { Modal } from '@/components/ui/Modal';
import { Input, Select } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

interface SiswaFormModalProps {
  open: boolean;
  onClose: () => void;
  siswa: Siswa | null;
  initialNis?: string;
  onSaved: () => void;
}

const INITIAL_FORM = {
  nis: '',
  nisn: '',
  nik: '',
  nama: '',
  jk: 'L' as 'L' | 'P',
  tempat_lahir: '',
  tanggal_lahir: '',
  agama: 'Islam',
  alamat: '',
  ayah: '',
  ibu: '',
  pekerjaan_ortu: '',
  telp_ortu: '',
  goldar: '',
  fisik: '',
  asal_tk: '',
  tgl_masuk: '',
  tahun_masuk: String(new Date().getFullYear()),
  kelas: '',
  status: 'Aktif' as StatusSiswa,
};

export function SiswaFormModal({ open, onClose, siswa, initialNis, onSaved }: SiswaFormModalProps) {
  const { toast } = useToast();
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (siswa) {
      setForm({
        nis: siswa.nis || '',
        nisn: siswa.nisn || '',
        nik: siswa.nik || '',
        nama: siswa.nama || '',
        jk: siswa.jk || 'L',
        tempat_lahir: siswa.tempat_lahir || '',
        tanggal_lahir: siswa.tanggal_lahir || '',
        agama: siswa.agama || 'Islam',
        alamat: siswa.alamat || '',
        ayah: siswa.ayah || '',
        ibu: siswa.ibu || '',
        pekerjaan_ortu: siswa.pekerjaan_ortu || '',
        telp_ortu: siswa.telp_ortu || '',
        goldar: siswa.goldar || '',
        fisik: siswa.fisik || '',
        asal_tk: siswa.asal_tk || '',
        tgl_masuk: siswa.tgl_masuk || '',
        tahun_masuk: siswa.tahun_masuk || '',
        kelas: siswa.kelas || '',
        status: siswa.status || 'Aktif',
      });
      setPhotoPreview(siswa.foto_url || null);
    } else {
      setForm({
        ...INITIAL_FORM,
        nis: initialNis || '',
      });
      setPhotoPreview(null);
    }
    setPhotoFile(null);
  }, [open, siswa, initialNis]);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCompressing(true);
    try {
      const compressed = await compressImageToWebP(file, 150 * 1024, 600);
      setPhotoFile(compressed);
      const url = URL.createObjectURL(compressed);
      setPhotoPreview(url);
      toast.info(`Foto dikompres ke WebP (${Math.round(compressed.size / 1024)} KB).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memproses foto.');
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      let targetId = siswa?.id;
      if (siswa) {
        await api.put(`/siswa/${siswa.id}`, form);
      } else {
        const res = await api.post<{ id: number }>('/siswa', form);
        targetId = res.id;
      }

      if (photoFile && targetId) {
        const fd = new FormData();
        fd.append('foto', photoFile);
        await api.post(`/siswa/${targetId}/foto`, fd);
      }

      toast.success(siswa ? 'Data siswa berhasil diperbarui.' : 'Siswa baru berhasil ditambahkan.');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal menyimpan data siswa.');
    } finally {
      setSaving(false);
    }
  };

  const setField = (key: keyof typeof INITIAL_FORM, val: string) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        siswa
          ? `Edit Biodata: ${siswa.nama}`
          : initialNis
            ? `Isi Data Siswa (NIS ${initialNis})`
            : 'Tambah Siswa Baru'
      }
      description="Lengkapi biodata buku induk siswa. Pasfoto otomatis dikompres ke WebP (<150 KB)."
      size="xl"
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Pasfoto Upload Section */}
        <div className="flex flex-col items-start gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40 sm:flex-row sm:items-center">
          <div className="flex h-24 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900">
            {photoPreview ? (
              <img src={photoPreview} alt="Pasfoto" className="h-full w-full object-cover" />
            ) : (
              <Camera className="h-7 w-7 text-slate-400" />
            )}
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Pasfoto Siswa (3x4)
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Format JPG/PNG/WebP akan otomatis diubah ukurannya & dikompres ke WebP di bawah 150 KB.
            </p>
            <label className="mt-2.5 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
              <Upload className="h-3.5 w-3.5" />
              <span>{compressing ? 'Mengompres...' : 'Pilih Foto'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoSelect}
                disabled={compressing}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* Identitas Pokok */}
        <div>
          <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
            Identitas Siswa
          </h4>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Nama Lengkap <span className="text-rose-500">*</span>
              </label>
              <Input
                required
                value={form.nama}
                onChange={(e) => setField('nama', e.target.value)}
                placeholder="Nama lengkap sesuai akta"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Jenis Kelamin
              </label>
              <Select value={form.jk} onChange={(e) => setField('jk', e.target.value)}>
                <option value="L">Laki-laki (L)</option>
                <option value="P">Perempuan (P)</option>
              </Select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                NIS (Nomor Induk Sekolah)
              </label>
              <Input value={form.nis} onChange={(e) => setField('nis', e.target.value)} placeholder="Contoh: 2425001" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                NISN
              </label>
              <Input value={form.nisn} onChange={(e) => setField('nisn', e.target.value)} placeholder="10 digit NISN" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                NIK
              </label>
              <Input value={form.nik} onChange={(e) => setField('nik', e.target.value)} placeholder="16 digit NIK" />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Tempat Lahir
              </label>
              <Input value={form.tempat_lahir} onChange={(e) => setField('tempat_lahir', e.target.value)} placeholder="Jakarta" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Tanggal Lahir
              </label>
              <Input type="date" value={form.tanggal_lahir} onChange={(e) => setField('tanggal_lahir', e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Agama
              </label>
              <Select value={form.agama} onChange={(e) => setField('agama', e.target.value)}>
                <option value="Islam">Islam</option>
                <option value="Kristen">Kristen</option>
                <option value="Katolik">Katolik</option>
                <option value="Hindu">Hindu</option>
                <option value="Buddha">Buddha</option>
                <option value="Konghucu">Konghucu</option>
              </Select>
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Alamat Lengkap
              </label>
              <Input value={form.alamat} onChange={(e) => setField('alamat', e.target.value)} placeholder="Jl. ..." />
            </div>
          </div>
        </div>

        {/* Orang Tua & Kesehatan */}
        <div>
          <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
            Orang Tua / Wali & Kesehatan
          </h4>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Nama Ayah</label>
              <Input value={form.ayah} onChange={(e) => setField('ayah', e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Nama Ibu</label>
              <Input value={form.ibu} onChange={(e) => setField('ibu', e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Pekerjaan Ortu</label>
              <Input value={form.pekerjaan_ortu} onChange={(e) => setField('pekerjaan_ortu', e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">No. Telp / HP Ortu</label>
              <Input value={form.telp_ortu} onChange={(e) => setField('telp_ortu', e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Golongan Darah</label>
              <Input value={form.goldar} onChange={(e) => setField('goldar', e.target.value)} placeholder="A / B / AB / O" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Kondisi Fisik / Catatan</label>
              <Input value={form.fisik} onChange={(e) => setField('fisik', e.target.value)} placeholder="Baik" />
            </div>
          </div>
        </div>

        {/* Data Sekolah */}
        <div>
          <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
            Data Akademik & Masuk Sekolah
          </h4>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Asal TK / PAUD</label>
              <Input value={form.asal_tk} onChange={(e) => setField('asal_tk', e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Tanggal Masuk</label>
              <Input type="date" value={form.tgl_masuk} onChange={(e) => setField('tgl_masuk', e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Tahun Masuk (Angkatan)</label>
              <Input value={form.tahun_masuk} onChange={(e) => setField('tahun_masuk', e.target.value)} placeholder="2024" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Kelas Saat Ini</label>
              <Input value={form.kelas} onChange={(e) => setField('kelas', e.target.value)} placeholder="Contoh: 3 B" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Status</label>
              <Select value={form.status} onChange={(e) => setField('status', e.target.value)}>
                <option value="Aktif">Aktif</option>
                <option value="Mutasi Keluar">Mutasi Keluar</option>
                <option value="Lulus">Lulus</option>
              </Select>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <Button type="button" variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" loading={saving || compressing}>
            {siswa ? 'Simpan Perubahan' : 'Tambah Siswa'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
