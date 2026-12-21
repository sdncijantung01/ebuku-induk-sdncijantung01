export type UserRole = 'operator' | 'guru' | 'kepsek';

export interface User {
  id: number;
  username: string;
  nama_lengkap: string;
  nip: string | null;
  role: UserRole;
  is_active?: boolean;
  created_at?: string;
}

export type StatusSiswa = 'Aktif' | 'Mutasi Keluar' | 'Lulus';

export interface Siswa {
  id: number;
  nis: string | null;
  nisn: string | null;
  nik: string | null;
  nama: string;
  jk: 'L' | 'P';
  tempat_lahir: string | null;
  tanggal_lahir: string | null;
  agama: string | null;
  alamat: string | null;
  ayah: string | null;
  ibu: string | null;
  pekerjaan_ortu: string | null;
  telp_ortu: string | null;
  goldar: string | null;
  fisik: string | null;
  asal_tk: string | null;
  tgl_masuk: string | null;
  tahun_masuk: string | null;
  kelas: string | null;
  status: StatusSiswa;
  foto_url: string | null;
  deleted_at: string | null;
  updated_at: string;
  created_at: string;
  jumlah_semester?: number;
  is_empty_slot?: boolean;
}

export interface Mapel {
  id: number;
  kode: string;
  nama: string;
  singkatan: string;
  urutan: number;
  is_active: boolean;
}

export interface NilaiSemesterData {
  id?: number;
  tahun_ajaran: string;
  sakit: number;
  izin: number;
  alpa: number;
  ekskul: string;
  catatan: string;
  updated_at?: string | null;
  scores: Record<number, number | null>;
}

export interface GridNilaiRow {
  siswa_id: number;
  nis: string | null;
  nisn: string | null;
  nama: string;
  jk: 'L' | 'P';
  kelas: string | null;
  status: StatusSiswa;
  tahun_ajaran: string;
  sakit: number;
  izin: number;
  alpa: number;
  ekskul: string;
  catatan: string;
  updated_at: string | null;
  scores: Record<number, number | null>;
}

export interface RombelRiwayat {
  id: number;
  siswa_id: number;
  tahun_ajaran: string;
  tingkat: string;
  nama_rombel: string;
  wali_kelas: string | null;
}

export interface KepsekInfo {
  nama_lengkap: string;
  nip: string | null;
}

export interface AuditLog {
  id: number;
  user_id: number | null;
  username: string;
  action: string;
  entity: string;
  entity_id: string | null;
  details: string | null;
  ip_address: string | null;
  created_at: string;
}

export interface DashboardCohort {
  tahun_masuk: string;
  total_siswa: number;
  aktif: number;
  laki: number;
  perempuan: number;
  siswa_punya_nilai: number;
  siswa_punya_nis: number;
  persen_nilai: number;
}

export interface DashboardData {
  stats: {
    total_aktif: number;
    aktif_l: number;
    aktif_p: number;
    total_mutasi: number;
    total_lulus: number;
    total_semua: number;
    total_sampah: number;
  };
  cohorts: DashboardCohort[];
  recent_logs: AuditLog[];
}

export interface PaginationMeta {
  total: number;
  page: number;
  per_page: number;
  total_pages: number;
}

export interface SessionPayload {
  authenticated: boolean;
  user: User | null;
  csrf_token: string;
  idle_timeout_seconds: number;
  remaining_seconds: number;
  expired: boolean;
}
