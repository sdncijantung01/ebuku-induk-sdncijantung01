import { Link } from 'react-router-dom';
import { Printer, User } from 'lucide-react';
import { formatDateID } from '@/lib/utils';
import { Siswa } from '@/types';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';

interface SiswaDetailModalProps {
  open: boolean;
  onClose: () => void;
  siswa: Siswa | null;
}

export function SiswaDetailModal({ open, onClose, siswa }: SiswaDetailModalProps) {
  if (!siswa) return null;

  const rows: [string, string][] = [
    ['NIS / NISN', `${siswa.nis || '-'} / ${siswa.nisn || '-'}`],
    ['NIK', siswa.nik || '-'],
    ['Jenis Kelamin', siswa.jk === 'L' ? 'Laki-laki' : 'Perempuan'],
    [
      'Tempat, Tanggal Lahir',
      `${siswa.tempat_lahir || '-'}, ${formatDateID(siswa.tanggal_lahir)}`,
    ],
    ['Agama', siswa.agama || '-'],
    ['Alamat', siswa.alamat || '-'],
    ['Nama Ayah / Ibu', `${siswa.ayah || '-'} / ${siswa.ibu || '-'}`],
    ['Pekerjaan Orang Tua', siswa.pekerjaan_ortu || '-'],
    ['Telp Orang Tua', siswa.telp_ortu || '-'],
    ['Golongan Darah / Fisik', `${siswa.goldar || '-'} / ${siswa.fisik || '-'}`],
    ['Asal TK / PAUD', siswa.asal_tk || '-'],
    ['Tanggal Masuk', formatDateID(siswa.tgl_masuk)],
    ['Tahun Masuk (Angkatan)', siswa.tahun_masuk || '-'],
    ['Kelas Saat Ini', siswa.kelas || '-'],
  ];

  return (
    <Modal open={open} onClose={onClose} title={siswa.nama} description="Detail Biodata Buku Induk" size="lg">
      <div className="space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-24 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
              {siswa.foto_url ? (
                <img src={siswa.foto_url} alt={siswa.nama} className="h-full w-full object-cover" />
              ) : (
                <User className="h-8 w-8 text-slate-400" />
              )}
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">{siswa.nama}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                NIS: {siswa.nis || '-'} &bull; NISN: {siswa.nisn || '-'}
              </p>
              <div className="mt-2 flex gap-2">
                <Badge
                  variant={
                    siswa.status === 'Aktif'
                      ? 'success'
                      : siswa.status === 'Lulus'
                        ? 'info'
                        : 'warning'
                  }
                >
                  {siswa.status}
                </Badge>
                {siswa.kelas && <Badge variant="default">Kelas {siswa.kelas}</Badge>}
              </div>
            </div>
          </div>

          <Link
            to={`/cetak?siswa_id=${siswa.id}`}
            onClick={onClose}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-700"
          >
            <Printer className="h-4 w-4" />
            <span>Cetak Lembar Induk</span>
          </Link>
        </div>

        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          {rows.map(([label, value]) => (
            <div key={label} className="grid grid-cols-1 gap-1 px-4 py-2.5 text-sm sm:grid-cols-3">
              <span className="font-medium text-slate-500 dark:text-slate-400">{label}</span>
              <span className="font-medium text-slate-900 dark:text-slate-100 sm:col-span-2">{value}</span>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}
