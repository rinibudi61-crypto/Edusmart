import React, { useMemo, useState } from 'react';
import { GraduationCap, Calendar, ClipboardCheck, Award, Wallet, BookOpen, Megaphone, Printer } from 'lucide-react';
import {
  Announcement, Attendance, ElearningItem, FinanceRecord, GradeRecord,
  HelpFaq, ModuleKey, Schedule, SchoolSettings, Student, UserProfile,
} from '../types/edusmart.ts';
import { formatRupiah } from '../lib/exportUtils.ts';
import { PrintDocumentModal } from '../components/ToastAndModal.tsx';
import { HelpFaqPanel } from '../components/HelpFaqPanel.tsx';

export function ParentPortalView({
  userProfile,
  settings,
  students,
  schedules,
  attendance,
  grades,
  financeRecords,
  elearningItems,
  announcements,
  helpFaqs = [],
  allowedModules,
  onNavigate,
  onRefreshHelpFaqs,
  notify,
}: {
  userProfile: UserProfile;
  settings: SchoolSettings | null;
  students: Student[];
  schedules: Schedule[];
  attendance: Attendance[];
  grades: GradeRecord[];
  financeRecords: FinanceRecord[];
  elearningItems: ElearningItem[];
  announcements: Announcement[];
  helpFaqs?: HelpFaq[];
  allowedModules?: ModuleKey[];
  onNavigate?: (mod: ModuleKey) => void;
  onRefreshHelpFaqs?: () => Promise<void>;
  notify?: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const [printRapor, setPrintRapor] = useState(false);

  // Strictly restrict to linked child(ren) of this parent account
  const myChildren = useMemo(() => {
    return students.filter(
      (s) => s.parentUid === userProfile.uid || (userProfile.linkedStudentId && s.id === userProfile.linkedStudentId)
    );
  }, [students, userProfile]);

  const [selectedChildId, setSelectedChildId] = useState('');
  const activeChild = myChildren.find((c) => c.id === selectedChildId) || myChildren[0] || null;

  const childSchedules = useMemo(() => {
    if (!activeChild) return [];
    return schedules.filter((sc) => sc.className === activeChild.className);
  }, [schedules, activeChild]);

  const childAttendance = useMemo(() => {
    if (!activeChild) return [];
    return attendance.filter((a) => a.targetId === activeChild.id || a.targetName === activeChild.fullName);
  }, [attendance, activeChild]);

  const childGrades = useMemo(() => {
    if (!activeChild) return [];
    return grades.filter((g) => g.studentId === activeChild.id || g.studentName === activeChild.fullName);
  }, [grades, activeChild]);

  const childFinance = useMemo(() => {
    if (!activeChild) return [];
    return financeRecords.filter((f) => f.studentId === activeChild.id || f.studentName === activeChild.fullName);
  }, [financeRecords, activeChild]);

  const childTasks = useMemo(() => {
    if (!activeChild) return [];
    return elearningItems.filter((el) => el.className === activeChild.className && el.itemType !== 'Materi');
  }, [elearningItems, activeChild]);

  const parentMessages = useMemo(() => {
    return announcements.filter((a) => a.audience === 'Semua' || a.audience === 'Orang Tua');
  }, [announcements]);

  if (!activeChild) {
    return (
      <div className="space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center max-w-2xl mx-auto">
          <GraduationCap className="w-10 h-10 text-brand dark:text-brand-light mx-auto mb-3" />
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Belum Ada Data Anak Tertaut</h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
            Akun Orang Tua / Wali Murid Anda belum ditautkan ke data siswa. Demi privasi, Anda hanya dapat melihat data anak yang telah ditautkan oleh Admin Sekolah.
          </p>
        </div>

        <HelpFaqPanel
          helpFaqs={helpFaqs}
          activeRole="orang_tua"
          settings={settings}
          allowedModules={allowedModules}
          onNavigate={onNavigate}
          onRefreshHelpFaqs={onRefreshHelpFaqs}
          notify={notify}
          maxItems={6}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Child Profile Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-brand-secondary dark:text-brand-light">
            Portal Orang Tua / Wali Murid · {settings?.schoolName}
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-1">{activeChild.fullName}</h2>
          <div className="text-xs text-slate-600 dark:text-slate-400 mt-1 font-mono tabular-nums">
            NIS {activeChild.nis} · NISN {activeChild.nisn} · Kelas {activeChild.className} ({activeChild.major}) · Status {activeChild.status}
          </div>
        </div>
        <div className="flex items-center gap-3">
          {myChildren.length > 1 && (
            <select
              value={activeChild.id}
              onChange={(e) => setSelectedChildId(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {myChildren.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}
            </select>
          )}
          <button onClick={() => setPrintRapor(true)} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-brand hover:bg-brand-hover text-white">
            <Printer className="w-4 h-4" /> Lihat & Cetak Rapor
          </button>
        </div>
      </div>

      {/* 2-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Nilai & Rapor */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2 mb-3">
            <Award className="w-4 h-4 text-brand dark:text-brand-light" />
            Nilai & Capaian Akademik Anak
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {childGrades.map((g) => (
              <div key={g.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-sm">{g.subjectName}</div>
                  <div className="text-slate-500">{g.validationStatus} · {g.competencyDesc}</div>
                </div>
                <div className="text-right font-mono font-bold text-sm tabular-nums shrink-0">
                  {g.finalScore} ({g.predicate})
                </div>
              </div>
            ))}
            {childGrades.length === 0 && <p className="text-xs text-slate-500 py-4">Belum ada nilai diterbitkan.</p>}
          </div>
        </div>

        {/* Tagihan & Pembayaran */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2 mb-3">
            <Wallet className="w-4 h-4 text-brand dark:text-brand-light" />
            Tagihan Sekolah & Riwayat Pembayaran
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {childFinance.map((f) => (
              <div key={f.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-sm">{f.title}</div>
                  <div className="text-slate-500">Jatuh tempo: {f.dueDate} · Terbayar: {formatRupiah(f.paidAmount)}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono font-bold tabular-nums">{formatRupiah(f.amount)}</div>
                  <div className={f.status === 'Lunas' ? 'text-emerald-600 font-semibold' : 'text-amber-600 font-semibold'}>{f.status}</div>
                </div>
              </div>
            ))}
            {childFinance.length === 0 && <p className="text-xs text-slate-500 py-4">Tidak ada catatan tagihan.</p>}
          </div>
        </div>

        {/* Absensi Anak */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2 mb-3">
            <ClipboardCheck className="w-4 h-4 text-brand dark:text-brand-light" />
            Riwayat Kehadiran Anak
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {childAttendance.map((a) => (
              <div key={a.id} className="py-2.5 flex items-center justify-between">
                <div>
                  <div className="font-medium">{a.date} · {a.subjectName}</div>
                  <div className="text-slate-500">{a.method} · {a.notes || '-'}</div>
                </div>
                <span className={a.status === 'Hadir' ? 'text-emerald-600 font-semibold' : 'text-amber-600 font-semibold'}>{a.status}</span>
              </div>
            ))}
            {childAttendance.length === 0 && <p className="text-xs text-slate-500 py-4">Belum ada catatan absensi.</p>}
          </div>
        </div>

        {/* Jadwal & Tugas */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2 mb-2">
              <Calendar className="w-4 h-4 text-brand dark:text-brand-light" />
              Jadwal Pelajaran ({activeChild.className})
            </h3>
            <div className="space-y-1.5 text-xs">
              {childSchedules.map((sc) => (
                <div key={sc.id} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="font-medium">{sc.dayOfWeek} · {sc.subjectName}</span>
                  <span className="font-mono text-slate-500 tabular-nums">{sc.startTime}-{sc.endTime} ({sc.room})</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2 mb-2">
              <BookOpen className="w-4 h-4 text-brand dark:text-brand-light" />
              Tugas & Ujian Aktif
            </h3>
            <div className="space-y-1.5 text-xs">
              {childTasks.map((t) => (
                <div key={t.id} className="flex justify-between py-1">
                  <span className="font-medium">{t.title} ({t.subjectName})</span>
                  <span className="font-mono text-amber-600">Batas: {t.dueDate || '-'}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Pengumuman & Pesan Wali Kelas */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold flex items-center gap-2 mb-3">
          <Megaphone className="w-4 h-4 text-brand dark:text-brand-light" />
          Pengumuman Sekolah & Pesan Wali Kelas
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {parentMessages.map((m) => (
            <div key={m.id} className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-xs">
              <div className="font-semibold text-sm text-slate-900 dark:text-white">{m.title}</div>
              <p className="text-slate-600 dark:text-slate-400 mt-1">{m.content}</p>
              <div className="text-[11px] text-slate-500 mt-2">{m.senderName} · {m.eventDate}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Pusat Bantuan & FAQ Orang Tua */}
      <HelpFaqPanel
        helpFaqs={helpFaqs}
        activeRole="orang_tua"
        settings={settings}
        allowedModules={allowedModules}
        onNavigate={onNavigate}
        onRefreshHelpFaqs={onRefreshHelpFaqs}
        notify={notify}
        maxItems={5}
      />

      <PrintDocumentModal open={printRapor} title="Rapor Akademik Anak" onClose={() => setPrintRapor(false)}>
        <div className="space-y-4 text-slate-900 text-xs">
          <div className="text-center border-b-2 border-brand pb-3">
            <div className="font-semibold">{settings?.letterheadText}</div>
            <h2 className="text-lg font-bold text-brand mt-1">RAPOR SEMENTARA / RESMI PESERTA DIDIK</h2>
          </div>
          <div>Nama: <span className="font-semibold">{activeChild.fullName}</span> · Kelas: {activeChild.className} · NIS: {activeChild.nis}</div>
          <table className="w-full border border-slate-300">
            <thead className="bg-slate-100">
              <tr><th className="p-2 border">Mata Pelajaran</th><th className="p-2 border">Nilai Akhir</th><th className="p-2 border">Predikat</th><th className="p-2 border">Deskripsi</th></tr>
            </thead>
            <tbody>
              {childGrades.map((g) => (
                <tr key={g.id}><td className="p-2 border font-medium">{g.subjectName}</td><td className="p-2 border text-center font-mono">{g.finalScore}</td><td className="p-2 border text-center font-bold">{g.predicate}</td><td className="p-2 border">{g.competencyDesc}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </PrintDocumentModal>
    </div>
  );
}
