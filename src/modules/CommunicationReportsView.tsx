import React, { useMemo, useState } from 'react';
import { Send, Trash2, Download, Printer } from 'lucide-react';
import {
  Admission, Announcement, Attendance, AuditLog, Book, Employee, FinanceRecord,
  GradeRecord, InventoryItem, SchoolClass, SchoolSettings, Student, UserProfile,
} from '../types/edusmart.ts';
import { createDocument, deleteDocument, generateSafeId } from '../lib/firebase.ts';
import { exportToExcelCSV, formatRupiah } from '../lib/exportUtils.ts';
import { PrintDocumentModal } from '../components/ToastAndModal.tsx';

export function CommunicationView({
  announcements,
  userProfile,
  canWrite,
  onRefresh,
  notify,
}: {
  announcements: Announcement[];
  userProfile: UserProfile;
  canWrite: boolean;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const [type, setType] = useState<Announcement['type']>('Pengumuman');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [audience, setAudience] = useState<Announcement['audience']>('Semua');
  const [eventDate, setEventDate] = useState(new Date().toISOString().slice(0, 10));
  const [channel, setChannel] = useState<Announcement['channel']>('Aplikasi');

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createDocument('announcements', generateSafeId('ann'), {
        type, title, content, audience, eventDate, channel, senderName: userProfile.displayName,
      });
      setTitle(''); setContent('');
      notify('success', `${type} berhasil dikirim melalui kanal ${channel}.`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mengirim pengumuman.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {canWrite && (
        <form onSubmit={handleSend} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 h-fit">
          <h3 className="text-sm font-semibold">Kirim Pengumuman, Pesan & Agenda</h3>
          <div className="grid grid-cols-2 gap-2">
            <select value={type} onChange={(e) => setType(e.target.value as Announcement['type'])} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="Pengumuman">Pengumuman Sekolah</option>
              <option value="Kegiatan">Kalender Kegiatan</option>
              <option value="Pesan">Pesan Wali Kelas / Guru</option>
            </select>
            <select value={audience} onChange={(e) => setAudience(e.target.value as Announcement['audience'])} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="Semua">Semua Warga Sekolah</option>
              <option value="Orang Tua">Orang Tua / Wali</option>
              <option value="Siswa">Siswa</option>
              <option value="Guru">Guru & Staff</option>
            </select>
          </div>
          <input required placeholder="Judul Pengumuman / Pesan" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
          <textarea required rows={4} placeholder="Isi pesan lengkap..." value={content} onChange={(e) => setContent(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
          <div className="grid grid-cols-2 gap-2">
            <input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            <select value={channel} onChange={(e) => setChannel(e.target.value as Announcement['channel'])} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="Aplikasi">Notifikasi Aplikasi</option>
              <option value="WhatsApp">Integrasi WhatsApp Gateway</option>
              <option value="Email">Integrasi Email Resmi</option>
            </select>
          </div>
          <button type="submit" className="w-full py-2 bg-brand hover:bg-brand-hover text-white text-sm font-medium rounded-lg inline-flex items-center justify-center gap-1.5">
            <Send className="w-4 h-4" /> Publikasikan
          </button>
        </form>
      )}
      <div className={`${canWrite ? 'lg:col-span-2' : 'lg:col-span-3'} space-y-3`}>
        {announcements.map((a) => (
          <div key={a.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs text-slate-500 mb-1">
                  {a.type} · Sasaran: {a.audience} · Kanal: {a.channel} · Tanggal: {a.eventDate || '-'}
                </div>
                <h4 className="text-base font-semibold text-slate-900 dark:text-white">{a.title}</h4>
              </div>
              {canWrite && a.id && <button onClick={() => deleteDocument('announcements', a.id!).then(onRefresh)} className="text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>}
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">{a.content}</p>
            <div className="text-xs text-slate-500 mt-3">Pengirim: {a.senderName}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

const REPORT_TYPES = [
  'Laporan Data Siswa',
  'Laporan Data Guru & Pegawai',
  'Laporan Absensi',
  'Laporan Nilai Akademik',
  'Laporan Rapor Tervalidasi',
  'Laporan Pembayaran SPP',
  'Laporan Tunggakan',
  'Laporan Keuangan Kas',
  'Laporan PPDB',
  'Laporan Perpustakaan',
  'Laporan Inventaris',
  'Laporan Aktivitas Pengguna',
] as const;

export function ReportsCenterView({
  settings,
  classes,
  students,
  employees,
  attendance,
  grades,
  financeRecords,
  admissions,
  books,
  inventory,
  auditLogs,
  notify,
}: {
  settings: SchoolSettings | null;
  classes: SchoolClass[];
  students: Student[];
  employees: Employee[];
  attendance: Attendance[];
  grades: GradeRecord[];
  financeRecords: FinanceRecord[];
  admissions: Admission[];
  books: Book[];
  inventory: InventoryItem[];
  auditLogs: AuditLog[];
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const [reportType, setReportType] = useState<(typeof REPORT_TYPES)[number]>('Laporan Data Siswa');
  const [filterClass, setFilterClass] = useState('Semua');
  const [filterDate, setFilterDate] = useState('');
  const [printOpen, setPrintOpen] = useState(false);

  const reportData = useMemo(() => {
    switch (reportType) {
      case 'Laporan Data Siswa':
        return {
          headers: ['NIS', 'NISN', 'Nama Lengkap', 'Kelas', 'Jurusan', 'Status'],
          rows: students
            .filter((s) => filterClass === 'Semua' || s.className === filterClass)
            .map((s) => [s.nis, s.nisn, s.fullName, s.className, s.major, s.status]),
        };
      case 'Laporan Data Guru & Pegawai':
        return {
          headers: ['NIP', 'Nama', 'Kategori', 'Jabatan', 'Status Kepegawaian', 'Gaji Pokok'],
          rows: employees.map((e) => [e.nip, e.fullName, e.type, e.position, e.employmentStatus, formatRupiah(e.baseSalary)]),
        };
      case 'Laporan Absensi':
        return {
          headers: ['Tanggal', 'Nama', 'Tipe', 'Kelas', 'Status', 'Metode'],
          rows: attendance
            .filter((a) => (!filterDate || a.date === filterDate) && (filterClass === 'Semua' || a.className === filterClass))
            .map((a) => [a.date, a.targetName, a.targetType, a.className, a.status, a.method]),
        };
      case 'Laporan Nilai Akademik':
        return {
          headers: ['NIS', 'Nama Siswa', 'Kelas', 'Mapel', 'UTS', 'UAS', 'Nilai Akhir', 'Predikat'],
          rows: grades
            .filter((g) => filterClass === 'Semua' || g.className === filterClass)
            .map((g) => [g.nis, g.studentName, g.className, g.subjectName, g.uts, g.uas, g.finalScore, g.predicate]),
        };
      case 'Laporan Rapor Tervalidasi':
        return {
          headers: ['Nama Siswa', 'Kelas', 'Mapel', 'Nilai Akhir', 'Predikat', 'Status Validasi'],
          rows: grades
            .filter((g) => g.validationStatus !== 'Draft')
            .map((g) => [g.studentName, g.className, g.subjectName, g.finalScore, g.predicate, g.validationStatus]),
        };
      case 'Laporan Pembayaran SPP':
        return {
          headers: ['No Kwitansi', 'Siswa', 'Kelas', 'Judul', 'Terbayar', 'Tanggal Bayar'],
          rows: financeRecords
            .filter((f) => f.recordType === 'Tagihan' && f.paidAmount > 0)
            .map((f) => [f.receiptNo, f.studentName, f.className, f.title, formatRupiah(f.paidAmount), f.paymentDate]),
        };
      case 'Laporan Tunggakan':
        return {
          headers: ['Siswa', 'Kelas', 'Tagihan', 'Total', 'Terbayar', 'Sisa Tunggakan'],
          rows: financeRecords
            .filter((f) => f.recordType === 'Tagihan' && f.status !== 'Lunas')
            .map((f) => [f.studentName, f.className, f.title, formatRupiah(f.amount), formatRupiah(f.paidAmount), formatRupiah(f.amount - f.paidAmount)]),
        };
      case 'Laporan Keuangan Kas':
        return {
          headers: ['Tipe', 'Kategori', 'Keterangan', 'Nominal', 'Status', 'Tanggal'],
          rows: financeRecords.map((f) => [f.recordType, f.category, f.title, formatRupiah(f.amount), f.status, f.paymentDate || f.dueDate]),
        };
      case 'Laporan PPDB':
        return {
          headers: ['No. Daftar', 'Calon Siswa', 'Asal Sekolah', 'Jurusan', 'Nilai Akademik', 'Status'],
          rows: admissions.map((a) => [a.registrationNo, a.fullName, a.originSchool, a.desiredMajor, a.academicScore, a.status]),
        };
      case 'Laporan Perpustakaan':
        return {
          headers: ['ISBN', 'Judul Buku', 'Penulis', 'Kategori', 'Stok Total', 'Tersedia'],
          rows: books.map((b) => [b.isbn, b.title, b.author, b.category, b.stock, b.availableStock]),
        };
      case 'Laporan Inventaris':
        return {
          headers: ['Kode', 'Nama Barang', 'Kategori', 'Jumlah', 'Kondisi', 'Lokasi', 'Nilai Aset'],
          rows: inventory.map((i) => [i.code, i.name, i.category, i.quantity, i.condition, i.location, formatRupiah(i.assetValue)]),
        };
      case 'Laporan Aktivitas Pengguna':
        return {
          headers: ['Aktor', 'Email', 'Peran', 'Aksi', 'Modul', 'Detail'],
          rows: auditLogs.map((l) => [l.actorName, l.actorEmail, l.actorRole, l.action, l.module, l.detail]),
        };
    }
  }, [reportType, filterClass, filterDate, students, employees, attendance, grades, financeRecords, admissions, books, inventory, auditLogs]);

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
          <div>
            <label className="block text-xs font-medium mb-1">Jenis Laporan</label>
            <select value={reportType} onChange={(e) => setReportType(e.target.value as (typeof REPORT_TYPES)[number])} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
              {REPORT_TYPES.map((rt) => <option key={rt} value={rt}>{rt}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Filter Kelas</label>
            <select value={filterClass} onChange={(e) => setFilterClass(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="Semua">Semua Kelas</option>
              {classes.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Filter Tanggal (Opsional)</label>
            <input type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => {
              exportToExcelCSV(`${reportType.toLowerCase().replace(/\s+/g, '_')}.csv`, reportData.headers, reportData.rows);
              notify('success', `${reportType} berhasil diekspor ke Excel/CSV.`);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="w-4 h-4" /> Export Excel
          </button>
          <button
            onClick={() => setPrintOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-brand hover:bg-brand-hover text-white"
          >
            <Printer className="w-4 h-4" /> Cetak PDF
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span className="font-semibold text-slate-900 dark:text-white">{reportType}</span>
          <span>Tahun Ajaran {settings?.activeAcademicYear} · {reportData.rows.length} Baris Data</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold">
                {reportData.headers.map((h) => <th key={h} className="py-3 px-4">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {reportData.rows.length === 0 ? (
                <tr><td colSpan={reportData.headers.length} className="py-8 text-center text-slate-500">Tidak ada data pada filter yang dipilih.</td></tr>
              ) : (
                reportData.rows.map((row, idx) => (
                  <tr key={idx}>
                    {row.map((cell, cIdx) => <td key={cIdx} className="py-2.5 px-4 tabular-nums">{cell}</td>)}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <PrintDocumentModal open={printOpen} title={reportType} onClose={() => setPrintOpen(false)}>
        <div className="space-y-4 text-slate-900">
          <div className="text-center border-b-2 border-brand pb-3">
            <div className="text-xs text-slate-600">{settings?.letterheadText}</div>
            <h2 className="text-lg font-bold text-brand mt-1">{reportType.toUpperCase()}</h2>
            <div className="text-xs text-slate-500">Tahun Ajaran {settings?.activeAcademicYear} · Semester {settings?.activeSemester}</div>
          </div>
          <table className="w-full border border-slate-300 text-xs">
            <thead className="bg-slate-100">
              <tr>{reportData.headers.map((h) => <th key={h} className="p-2 border border-slate-300 text-left">{h}</th>)}</tr>
            </thead>
            <tbody>
              {reportData.rows.map((row, idx) => (
                <tr key={idx}>{row.map((cell, cIdx) => <td key={cIdx} className="p-2 border border-slate-300 tabular-nums">{cell}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </PrintDocumentModal>
    </div>
  );
}
