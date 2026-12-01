import React, { useMemo, useState } from 'react';
import { Plus, Printer, CheckCircle2, Download } from 'lucide-react';
import {
  GradeRecord, SchoolClass, SchoolSettings, Student, Subject, UserProfile,
} from '../types/edusmart.ts';
import { createDocument, generateSafeId, recordAuditLog, updateDocument } from '../lib/firebase.ts';
import { calculatePredicate, exportToExcelCSV } from '../lib/exportUtils.ts';
import { PrintDocumentModal } from '../components/ToastAndModal.tsx';

export function GradesReportView({
  grades,
  students,
  classes,
  subjects,
  settings,
  userProfile,
  canWrite,
  onRefresh,
  notify,
}: {
  grades: GradeRecord[];
  students: Student[];
  classes: SchoolClass[];
  subjects: Subject[];
  settings: SchoolSettings | null;
  userProfile: UserProfile;
  canWrite: boolean;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  // Configurable grading weights (%)
  const [weights, setWeights] = useState({
    tugas: 15, harian: 15, praktik: 15, proyek: 15, uts: 20, uas: 20,
  });

  const [studentId, setStudentId] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [scores, setScores] = useState({ tugas: 85, harian: 85, praktik: 85, proyek: 85, uts: 85, uas: 85 });
  const [competencyDesc, setCompetencyDesc] = useState('Menunjukkan penguasaan kompetensi dasar dengan sangat baik.');
  const [attitude, setAttitude] = useState('Sangat Baik');
  const [ekskulNote, setEkskulNote] = useState('Pramuka (A)');
  const [homeroomNote, setHomeroomNote] = useState('Pertahankan kedisiplinan dan semangat belajar.');

  const [filterClass, setFilterClass] = useState('Semua');
  const [raporStudent, setRaporStudent] = useState<Student | null>(null);

  const totalWeight = weights.tugas + weights.harian + weights.praktik + weights.proyek + weights.uts + weights.uas;
  const computedFinal = useMemo(() => {
    const w = totalWeight || 100;
    const raw =
      (scores.tugas * weights.tugas +
        scores.harian * weights.harian +
        scores.praktik * weights.praktik +
        scores.proyek * weights.proyek +
        scores.uts * weights.uts +
        scores.uas * weights.uas) /
      w;
    return Math.round(raw * 10) / 10;
  }, [scores, weights, totalWeight]);

  const handleSaveGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === studentId) || students[0];
    const subName = subjectName || subjects[0]?.name || 'Matematika';
    const subObj = subjects.find((s) => s.name === subName);
    if (!stu) return;

    const predicate = calculatePredicate(computedFinal);
    try {
      await createDocument('grades', generateSafeId('grd'), {
        studentId: stu.id || '',
        studentName: stu.fullName,
        nis: stu.nis,
        classId: stu.classId,
        className: stu.className,
        subjectId: subObj?.id || '',
        subjectName: subName,
        semester: settings?.activeSemester || 'Ganjil',
        academicYear: settings?.activeAcademicYear || '2026/2027',
        ...scores,
        finalScore: computedFinal,
        predicate,
        competencyDesc,
        attitude,
        extracurricularNote: ekskulNote,
        homeroomNote,
        validationStatus: 'Draft',
        parentUid: stu.parentUid || '',
        studentUid: stu.studentUid || '',
      });
      await recordAuditLog(userProfile.displayName, userProfile.role, 'CREATE', 'Nilai & Rapor', `Input nilai ${subName} untuk ${stu.fullName}: ${computedFinal}`);
      notify('success', `Nilai ${stu.fullName} (${computedFinal} / Predikat ${predicate}) tersimpan.`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan nilai.');
    }
  };

  const handleValidate = async (g: GradeRecord, nextStatus: GradeRecord['validationStatus']) => {
    if (!g.id) return;
    try {
      await updateDocument('grades', g.id, { validationStatus: nextStatus });
      notify('success', `Status rapor ${g.studentName} diperbarui menjadi "${nextStatus}".`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memvalidasi rapor.');
    }
  };

  const filtered = useMemo(() => {
    return grades.filter((g) => filterClass === 'Semua' || g.className === filterClass);
  }, [grades, filterClass]);

  const raporGrades = useMemo(() => {
    if (!raporStudent) return [];
    return grades.filter((g) => g.studentId === raporStudent.id || g.studentName === raporStudent.fullName);
  }, [grades, raporStudent]);

  return (
    <div className="space-y-5">
      {/* Weight Settings Bar */}
      {canWrite && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Pengaturan Bobot Pengolahan Nilai Otomatis (Total: {totalWeight}%)
            </h3>
            {totalWeight !== 100 && (
              <span className="text-xs text-amber-600 font-medium">Disarankan total bobot tepat 100%</span>
            )}
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs">
            {(['tugas', 'harian', 'praktik', 'proyek', 'uts', 'uas'] as const).map((k) => (
              <div key={k}>
                <label className="block text-[11px] text-slate-500 capitalize mb-1">{k.toUpperCase()} (%)</label>
                <input
                  type="number"
                  value={weights[k]}
                  onChange={(e) => setWeights({ ...weights, [k]: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono tabular-nums"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {canWrite && (
          <form onSubmit={handleSaveGrade} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 h-fit">
            <h3 className="text-sm font-semibold">Input Nilai Akademik Siswa</h3>
            <select value={studentId} onChange={(e) => setStudentId(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="">-- Pilih Siswa --</option>
              {students.map((s) => <option key={s.id} value={s.id}>{s.fullName} ({s.className})</option>)}
            </select>
            <select value={subjectName} onChange={(e) => setSubjectName(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="">-- Pilih Mata Pelajaran --</option>
              {subjects.map((sub) => <option key={sub.id} value={sub.name}>{sub.name}</option>)}
            </select>
            <div className="grid grid-cols-3 gap-2 text-xs">
              {(['tugas', 'harian', 'praktik', 'proyek', 'uts', 'uas'] as const).map((k) => (
                <div key={k}>
                  <label className="block text-[11px] text-slate-500 uppercase mb-0.5">{k}</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={scores[k]}
                    onChange={(e) => setScores({ ...scores, [k]: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
                  />
                </div>
              ))}
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 flex items-center justify-between text-xs">
              <span>Nilai Akhir & Predikat Otomatis:</span>
              <span className="font-mono font-bold text-base text-brand dark:text-brand-light tabular-nums">
                {computedFinal} ({calculatePredicate(computedFinal)})
              </span>
            </div>
            <input placeholder="Deskripsi Kompetensi" value={competencyDesc} onChange={(e) => setCompetencyDesc(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Sikap" value={attitude} onChange={(e) => setAttitude(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              <input placeholder="Ekstrakurikuler" value={ekskulNote} onChange={(e) => setEkskulNote(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            </div>
            <input placeholder="Catatan Wali Kelas" value={homeroomNote} onChange={(e) => setHomeroomNote(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            <button type="submit" className="w-full py-2 bg-brand hover:bg-brand-hover text-white text-sm font-medium rounded-lg inline-flex items-center justify-center gap-1.5">
              <Plus className="w-4 h-4" /> Simpan Nilai Rapor
            </button>
          </form>
        )}

        <div className={`${canWrite ? 'lg:col-span-2' : 'lg:col-span-3'} space-y-3`}>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <select value={filterClass} onChange={(e) => setFilterClass(e.target.value)} className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="Semua">Semua Kelas</option>
              {classes.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
            <button
              onClick={() => exportToExcelCSV('leger_nilai_siswa.csv', ['NIS', 'Nama Siswa', 'Kelas', 'Mapel', 'Tugas', 'Harian', 'Praktik', 'Proyek', 'UTS', 'UAS', 'Nilai Akhir', 'Predikat', 'Validasi'], filtered.map((g) => [g.nis, g.studentName, g.className, g.subjectName, g.tugas, g.harian, g.praktik, g.proyek, g.uts, g.uas, g.finalScore, g.predicate, g.validationStatus]))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
            >
              <Download className="w-3.5 h-3.5" /> Export Leger Nilai (Excel)
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold">
                    <th className="py-3 px-4">Siswa</th>
                    <th className="py-3 px-4">Mata Pelajaran</th>
                    <th className="py-3 px-4 text-right">Akhir / Predikat</th>
                    <th className="py-3 px-4">Validasi Rapor</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {filtered.map((g) => {
                    const stuObj = students.find((s) => s.id === g.studentId || s.fullName === g.studentName);
                    return (
                      <tr key={g.id}>
                        <td className="py-3 px-4">
                          <div className="font-medium">{g.studentName}</div>
                          <div className="text-xs text-slate-500">{g.className} · NIS {g.nis}</div>
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <div className="font-medium">{g.subjectName}</div>
                          <div className="text-slate-500">UTS {g.uts} · UAS {g.uas}</div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                          {g.finalScore} ({g.predicate})
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <span className={g.validationStatus === 'Disetujui Kepala Sekolah' ? 'text-emerald-600 font-semibold' : 'text-amber-600 font-medium'}>
                            {g.validationStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            {canWrite && g.validationStatus === 'Draft' && (
                              <button onClick={() => handleValidate(g, 'Disetujui Wali Kelas')} className="px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50">
                                Acc Wali
                              </button>
                            )}
                            {canWrite && g.validationStatus === 'Disetujui Wali Kelas' && (
                              <button onClick={() => handleValidate(g, 'Disetujui Kepala Sekolah')} className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded bg-emerald-600 text-white">
                                <CheckCircle2 className="w-3 h-3" /> Acc Kepsek
                              </button>
                            )}
                            {stuObj && (
                              <button onClick={() => setRaporStudent(stuObj)} className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-brand text-brand dark:border-brand-light dark:text-brand-light">
                                <Printer className="w-3 h-3" /> Rapor PDF
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Print Rapor PDF Modal */}
      <PrintDocumentModal open={Boolean(raporStudent)} title="Cetak Rapor Hasil Belajar Siswa" onClose={() => setRaporStudent(null)}>
        {raporStudent && (
          <div className="space-y-4 text-sm text-slate-900">
            <div className="text-center border-b-2 border-brand pb-3">
              <div className="text-xs text-slate-600">{settings?.letterheadText}</div>
              <h2 className="text-lg font-bold text-brand mt-1">LAPORAN HASIL BELAJAR (RAPOR PESERTA DIDIK)</h2>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>Nama Siswa: <span className="font-semibold">{raporStudent.fullName}</span></div>
              <div>Kelas: <span className="font-semibold">{raporStudent.className}</span></div>
              <div>NIS / NISN: <span className="font-mono">{raporStudent.nis} / {raporStudent.nisn}</span></div>
              <div>Tahun Ajaran / Semester: <span className="font-semibold">{settings?.activeAcademicYear} · {settings?.activeSemester}</span></div>
            </div>
            <table className="w-full border border-slate-300 text-xs">
              <thead className="bg-slate-100">
                <tr>
                  <th className="p-2 border border-slate-300 text-left">Mata Pelajaran</th>
                  <th className="p-2 border border-slate-300 text-right">Nilai Akhir</th>
                  <th className="p-2 border border-slate-300 text-center">Predikat</th>
                  <th className="p-2 border border-slate-300 text-left">Capaian Kompetensi</th>
                </tr>
              </thead>
              <tbody>
                {raporGrades.map((rg) => (
                  <tr key={rg.id}>
                    <td className="p-2 border border-slate-300 font-medium">{rg.subjectName}</td>
                    <td className="p-2 border border-slate-300 text-right font-mono">{rg.finalScore}</td>
                    <td className="p-2 border border-slate-300 text-center font-bold">{rg.predicate}</td>
                    <td className="p-2 border border-slate-300">{rg.competencyDesc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="grid grid-cols-2 gap-4 text-xs pt-2">
              <div className="border border-slate-300 p-3 rounded">
                <div className="font-semibold mb-1">Sikap & Ekstrakurikuler</div>
                <div>Sikap: {raporGrades[0]?.attitude || 'Baik'}</div>
                <div>Ekstrakurikuler: {raporGrades[0]?.extracurricularNote || '-'}</div>
              </div>
              <div className="border border-slate-300 p-3 rounded">
                <div className="font-semibold mb-1">Catatan Wali Kelas</div>
                <div>{raporGrades[0]?.homeroomNote || '-'}</div>
              </div>
            </div>
            <div className="flex justify-between text-xs pt-8">
              <div>Mengetahui,<br />Orang Tua / Wali</div>
              <div className="text-right">Mengetahui Kepala Sekolah,<br /><span className="font-semibold">{settings?.principalName}</span></div>
            </div>
          </div>
        )}
      </PrintDocumentModal>
    </div>
  );
}
