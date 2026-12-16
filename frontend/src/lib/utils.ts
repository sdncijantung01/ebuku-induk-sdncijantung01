import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const SEMESTER_LIST = [
  { kode: 'K1S1', label: 'Kelas 1 — Smt 1', short: '1 / Ganjil', kelas: 1, smt: 1 },
  { kode: 'K1S2', label: 'Kelas 1 — Smt 2', short: '1 / Genap', kelas: 1, smt: 2 },
  { kode: 'K2S1', label: 'Kelas 2 — Smt 1', short: '2 / Ganjil', kelas: 2, smt: 1 },
  { kode: 'K2S2', label: 'Kelas 2 — Smt 2', short: '2 / Genap', kelas: 2, smt: 2 },
  { kode: 'K3S1', label: 'Kelas 3 — Smt 1', short: '3 / Ganjil', kelas: 3, smt: 1 },
  { kode: 'K3S2', label: 'Kelas 3 — Smt 2', short: '3 / Genap', kelas: 3, smt: 2 },
  { kode: 'K4S1', label: 'Kelas 4 — Smt 1', short: '4 / Ganjil', kelas: 4, smt: 1 },
  { kode: 'K4S2', label: 'Kelas 4 — Smt 2', short: '4 / Genap', kelas: 4, smt: 2 },
  { kode: 'K5S1', label: 'Kelas 5 — Smt 1', short: '5 / Ganjil', kelas: 5, smt: 1 },
  { kode: 'K5S2', label: 'Kelas 5 — Smt 2', short: '5 / Genap', kelas: 5, smt: 2 },
  { kode: 'K6S1', label: 'Kelas 6 — Smt 1', short: '6 / Ganjil', kelas: 6, smt: 1 },
  { kode: 'K6S2', label: 'Kelas 6 — Smt 2', short: '6 / Genap', kelas: 6, smt: 2 },
] as const;

export function computeTahunAjaran(tahunMasuk: string | null | undefined, kodeSemester: string): string {
  if (!tahunMasuk || !/^\d{4}$/.test(tahunMasuk.trim())) return '-';
  const start = parseInt(tahunMasuk.trim(), 10);
  const match = /^K([1-6])S([12])$/.exec(kodeSemester);
  if (!match) return '-';
  const kelas = parseInt(match[1], 10);
  const y1 = start + (kelas - 1);
  return `${y1}/${y1 + 1}`;
}

export function formatDateID(dateStr: string | null | undefined): string {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export function formatSecondsMMSS(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
