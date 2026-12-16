import { formatDateID, SEMESTER_LIST } from '@/lib/utils';
import { KepsekInfo, Mapel, NilaiSemesterData, Siswa } from '@/types';

interface LembarIndukA4Props {
  siswa: Siswa;
  mapel: Mapel[];
  semesters: Record<string, NilaiSemesterData>;
  kepsek: KepsekInfo | null;
}

export function LembarIndukA4({ siswa, mapel, semesters, kepsek }: LembarIndukA4Props) {
  const todayStr = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="print-page mx-auto w-full max-w-[210mm] bg-white p-6 text-black shadow-sm print:m-0 print:max-w-none print:p-0 print:shadow-none">
      {/* KOP RESMI */}
      <div className="border-b-[3px] border-double border-black pb-2 text-center">
        <p className="text-[11px] font-bold uppercase tracking-wide">
          Pemerintah Provinsi Daerah Khusus Ibukota Jakarta
        </p>
        <p className="text-[11px] font-bold uppercase">Dinas Pendidikan</p>
        <h1 className="text-[15px] font-extrabold uppercase tracking-wider">
          SD Negeri Cijantung 01
        </h1>
        <p className="text-[9.5px]">
          Jl. Raya Bogor Km. 24, Cijantung, Kec. Pasar Rebo, Kota Jakarta Timur 13770
        </p>
      </div>

      {/* JUDUL */}
      <div className="my-2.5 text-center">
        <h2 className="text-[12px] font-bold uppercase underline underline-offset-4">
          Lembar Buku Induk Peserta Didik
        </h2>
      </div>

      {/* BIODATA + PASFOTO 3x4 KANAN ATAS */}
      <div className="mb-3 flex items-start gap-3">
        <table className="flex-1 text-[10px] leading-snug">
          <tbody>
            <tr>
              <td className="w-32 py-0.5 font-semibold">Nomor Induk / NISN</td>
              <td className="w-2">:</td>
              <td className="font-semibold">
                {siswa.nis || '-'} / {siswa.nisn || '-'}
              </td>
              <td className="w-24 py-0.5 font-semibold">NIK</td>
              <td className="w-2">:</td>
              <td>{siswa.nik || '-'}</td>
            </tr>
            <tr>
              <td className="py-0.5 font-semibold">Nama Peserta Didik</td>
              <td>:</td>
              <td className="font-bold uppercase">{siswa.nama}</td>
              <td className="py-0.5 font-semibold">Jenis Kelamin</td>
              <td>:</td>
              <td>{siswa.jk === 'L' ? 'Laki-laki' : 'Perempuan'}</td>
            </tr>
            <tr>
              <td className="py-0.5 font-semibold">Tempat, Tgl Lahir</td>
              <td>:</td>
              <td>
                {siswa.tempat_lahir || '-'}, {formatDateID(siswa.tanggal_lahir)}
              </td>
              <td className="py-0.5 font-semibold">Agama</td>
              <td>:</td>
              <td>{siswa.agama || '-'}</td>
            </tr>
            <tr>
              <td className="py-0.5 font-semibold">Alamat</td>
              <td>:</td>
              <td colSpan={4}>{siswa.alamat || '-'}</td>
            </tr>
            <tr>
              <td className="py-0.5 font-semibold">Nama Ayah / Ibu</td>
              <td>:</td>
              <td>
                {siswa.ayah || '-'} / {siswa.ibu || '-'}
              </td>
              <td className="py-0.5 font-semibold">Pekerjaan Ortu</td>
              <td>:</td>
              <td>{siswa.pekerjaan_ortu || '-'}</td>
            </tr>
            <tr>
              <td className="py-0.5 font-semibold">No. Telp Ortu</td>
              <td>:</td>
              <td>{siswa.telp_ortu || '-'}</td>
              <td className="py-0.5 font-semibold">Goldar / Fisik</td>
              <td>:</td>
              <td>
                {siswa.goldar || '-'} / {siswa.fisik || '-'}
              </td>
            </tr>
            <tr>
              <td className="py-0.5 font-semibold">Asal TK / PAUD</td>
              <td>:</td>
              <td>{siswa.asal_tk || '-'}</td>
              <td className="py-0.5 font-semibold">Tgl / Thn Masuk</td>
              <td>:</td>
              <td>
                {formatDateID(siswa.tgl_masuk)} ({siswa.tahun_masuk || '-'})
              </td>
            </tr>
            <tr>
              <td className="py-0.5 font-semibold">Kelas / Status</td>
              <td>:</td>
              <td colSpan={4}>
                {siswa.kelas || '-'} &bull; Status: <strong>{siswa.status}</strong>
              </td>
            </tr>
          </tbody>
        </table>

        {/* Pasfoto 3x4 */}
        <div className="flex h-[36mm] w-[27mm] shrink-0 items-center justify-center overflow-hidden border border-black bg-slate-50 text-center text-[8px] text-slate-500">
          {siswa.foto_url ? (
            <img
              src={siswa.foto_url}
              alt={siswa.nama}
              className="h-full w-full object-cover"
            />
          ) : (
            <span>Pasfoto<br />3 x 4</span>
          )}
        </div>
      </div>

      {/* TABEL NILAI 12 SEMESTER */}
      <div className="mb-3">
        <p className="mb-1 text-[10px] font-bold uppercase">
          Daftar Nilai Hasil Belajar (Kelas I s.d. Kelas VI)
        </p>
        <table className="w-full border-collapse border border-black text-[9px]">
          <thead>
            <tr className="bg-slate-100">
              <th rowSpan={2} className="w-6 border border-black px-1 py-1 text-center">
                No
              </th>
              <th rowSpan={2} className="border border-black px-1.5 py-1 text-left">
                Mata Pelajaran
              </th>
              {[1, 2, 3, 4, 5, 6].map((k) => (
                <th key={k} colSpan={2} className="border border-black px-1 py-0.5 text-center">
                  Kelas {k}
                </th>
              ))}
            </tr>
            <tr className="bg-slate-100">
              {SEMESTER_LIST.map((s) => (
                <th key={s.kode} className="w-7 border border-black px-0.5 py-0.5 text-center">
                  S{s.smt}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {mapel.map((m, idx) => (
              <tr key={m.id}>
                <td className="border border-black px-1 py-0.5 text-center">{idx + 1}</td>
                <td className="border border-black px-1.5 py-0.5 font-medium">{m.nama}</td>
                {SEMESTER_LIST.map((s) => {
                  const val = semesters?.[s.kode]?.scores?.[m.id];
                  return (
                    <td key={s.kode} className="border border-black px-0.5 py-0.5 text-center">
                      {val !== null && val !== undefined ? val : '-'}
                    </td>
                  );
                })}
              </tr>
            ))}

            {/* Ringkasan Ketidakhadiran */}
            <tr className="bg-slate-50 font-semibold">
              <td colSpan={2} className="border border-black px-1.5 py-0.5 text-right">
                Sakit (S)
              </td>
              {SEMESTER_LIST.map((s) => (
                <td key={s.kode} className="border border-black px-0.5 py-0.5 text-center">
                  {semesters?.[s.kode]?.sakit ?? '-'}
                </td>
              ))}
            </tr>
            <tr className="bg-slate-50 font-semibold">
              <td colSpan={2} className="border border-black px-1.5 py-0.5 text-right">
                Izin (I)
              </td>
              {SEMESTER_LIST.map((s) => (
                <td key={s.kode} className="border border-black px-0.5 py-0.5 text-center">
                  {semesters?.[s.kode]?.izin ?? '-'}
                </td>
              ))}
            </tr>
            <tr className="bg-slate-50 font-semibold">
              <td colSpan={2} className="border border-black px-1.5 py-0.5 text-right">
                Tanpa Keterangan (A)
              </td>
              {SEMESTER_LIST.map((s) => (
                <td key={s.kode} className="border border-black px-0.5 py-0.5 text-center">
                  {semesters?.[s.kode]?.alpa ?? '-'}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      {/* BLOK TTD KANAN BAWAH (KEPALA SEKOLAH DINAMIS) */}
      <div className="mt-4 flex justify-end">
        <div className="w-64 text-[10px] leading-snug">
          <p>Jakarta, {todayStr}</p>
          <p className="font-semibold">Kepala SDN Cijantung 01,</p>
          <div className="h-14" />
          <p className="font-bold underline underline-offset-2">
            {kepsek?.nama_lengkap || '............................................'}
          </p>
          <p>NIP. {kepsek?.nip || '.................................'}</p>
        </div>
      </div>
    </div>
  );
}
