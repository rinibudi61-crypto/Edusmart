import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, AlertTriangle, CheckCircle2, Calendar, Shuffle } from 'lucide-react';
import {
  AcademicYear, Employee, Schedule, SchoolClass, Student, Subject, UserProfile,
} from '../types/edusmart.ts';
import {
  createDocument, deleteDocument, generateSafeId, getActiveUnitConfig, recordAuditLog, updateDocument,
} from '../lib/firebase.ts';
import type { SchoolUnitConfig } from '../lib/schoolUnits.ts';

export function AcademicsView({
  classes,
  subjects,
  schedules,
  academicYears,
  students,
  employees,
  unitConfig,
  userProfile,
  canWrite,
  onRefresh,
  notify,
}: {
  classes: SchoolClass[];
  subjects: Subject[];
  schedules: Schedule[];
  academicYears: AcademicYear[];
  students: Student[];
  employees: Employee[];
  unitConfig?: SchoolUnitConfig;
  userProfile: UserProfile;
  canWrite: boolean;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const effectiveUnit = unitConfig || getActiveUnitConfig();
  const [tab, setTab] = useState<'classes' | 'subjects' | 'schedules' | 'years' | 'distribution'>('classes');
  const [selectedClassFilter, setSelectedClassFilter] = useState('Semua');

  // Class Form
  const [clsName, setClsName] = useState('');
  const [clsLevel, setClsLevel] = useState(effectiveUnit.defaultGradeLevel);
  const [clsMajor, setClsMajor] = useState(effectiveUnit.defaultMajor);
  const [clsTeacher, setClsTeacher] = useState('');
  const [clsRoom, setClsRoom] = useState('');
  const [clsCap, setClsCap] = useState(36);

  // Subject Form
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subCat, setSubCat] = useState('Wajib');
  const [subTeacher, setSubTeacher] = useState('');
  const [subHours, setSubHours] = useState(4);
  const [subKkm, setSubKkm] = useState(75);

  // Schedule Form
  const [schClass, setSchClass] = useState('');
  const [schSub, setSchSub] = useState('');
  const [schTeacher, setSchTeacher] = useState('');
  const [schDay, setSchDay] = useState<Schedule['dayOfWeek']>('Senin');
  const [schStart, setSchStart] = useState('07:30');
  const [schEnd, setSchEnd] = useState('09:00');
  const [schRoom, setSchRoom] = useState('Ruang 101');
  const [conflictMsg, setConflictMsg] = useState('');

  // Academic Year Form
  const [ayName, setAyName] = useState('2026/2027');
  const [aySem, setAySem] = useState<'Ganjil' | 'Genap'>('Ganjil');
  const [ayStart, setAyStart] = useState('2026-07-13');
  const [ayEnd, setAyEnd] = useState('2026-12-19');
  const [ayHolidayInput, setAyHolidayInput] = useState('');

  // Auto Distribution
  const [distTargetLevel, setDistTargetLevel] = useState(effectiveUnit.defaultGradeLevel);
  const [distPreview, setDistPreview] = useState<{ studentId: string; name: string; targetClass: string }[]>([]);

  useEffect(() => {
    setClsLevel(effectiveUnit.defaultGradeLevel);
    setClsMajor(effectiveUnit.defaultMajor);
    setDistTargetLevel(effectiveUnit.defaultGradeLevel);
  }, [effectiveUnit.defaultGradeLevel, effectiveUnit.defaultMajor]);

  const teachers = employees.filter((e) => e.type === 'Guru');

  const checkScheduleConflict = (
    day: string,
    start: string,
    end: string,
    className: string,
    teacherName: string,
    room: string
  ): string => {
    for (const sc of schedules) {
      if (sc.dayOfWeek !== day) continue;
      const overlap = start < sc.endTime && end > sc.startTime;
      if (!overlap) continue;
      if (sc.teacherName === teacherName) {
        return `Bentrok Jadwal Guru: ${teacherName} sudah mengajar ${sc.subjectName} (${sc.className}) pukul ${sc.startTime}-${sc.endTime}.`;
      }
      if (sc.className === className) {
        return `Bentrok Jadwal Kelas: ${className} sudah ada pelajaran ${sc.subjectName} pukul ${sc.startTime}-${sc.endTime}.`;
      }
      if (sc.room.toLowerCase() === room.toLowerCase()) {
        return `Bentrok Ruangan: ${room} sedang dipakai kelas ${sc.className} pukul ${sc.startTime}-${sc.endTime}.`;
      }
    }
    return '';
  };

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clsName.trim()) return;
    try {
      const tObj = teachers.find((t) => t.fullName === clsTeacher);
      await createDocument('classes', generateSafeId('cls'), {
        name: clsName.trim(),
        level: clsLevel,
        major: clsMajor,
        homeroomTeacherId: tObj?.id || '',
        homeroomTeacherName: clsTeacher || teachers[0]?.fullName || '-',
        academicYear: academicYears.find((y) => y.isActive)?.name || '2026/2027',
        capacity: clsCap,
        room: clsRoom || 'Ruang Kelas',
      });
      setClsName('');
      notify('success', 'Kelas/Rombel baru ditambahkan.');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menambah kelas.');
    }
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subCode.trim() || !subName.trim()) return;
    try {
      const tObj = teachers.find((t) => t.fullName === subTeacher);
      await createDocument('subjects', generateSafeId('sub'), {
        code: subCode.trim().toUpperCase(),
        name: subName.trim(),
        category: subCat,
        teacherId: tObj?.id || '',
        teacherName: subTeacher || teachers[0]?.fullName || 'Guru Mapel',
        weeklyHours: subHours,
        kkm: subKkm,
      });
      setSubCode('');
      setSubName('');
      notify('success', 'Mata pelajaran berhasil ditambahkan.');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menambah mapel.');
    }
  };

  const handleAddSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    const cName = schClass || classes[0]?.name || '';
    const sName = schSub || subjects[0]?.name || '';
    const tName = schTeacher || teachers[0]?.fullName || '';
    if (!cName || !sName || !tName) {
      notify('error', 'Lengkapi kelas, mata pelajaran, dan guru pengampu.');
      return;
    }
    if (schStart >= schEnd) {
      setConflictMsg('Jam selesai harus lebih besar dari jam mulai.');
      return;
    }
    const conflict = checkScheduleConflict(schDay, schStart, schEnd, cName, tName, schRoom);
    if (conflict) {
      setConflictMsg(conflict);
      notify('error', conflict);
      return;
    }
    setConflictMsg('');
    try {
      const cObj = classes.find((c) => c.name === cName);
      const sObj = subjects.find((s) => s.name === sName);
      const tObj = teachers.find((t) => t.fullName === tName);
      await createDocument('schedules', generateSafeId('sch'), {
        classId: cObj?.id || cName,
        className: cName,
        subjectId: sObj?.id || '',
        subjectName: sName,
        teacherId: tObj?.id || '',
        teacherName: tName,
        dayOfWeek: schDay,
        startTime: schStart,
        endTime: schEnd,
        room: schRoom,
        academicYear: academicYears.find((y) => y.isActive)?.name || '2026/2027',
      });
      notify('success', 'Jadwal berhasil disimpan (bebas bentrok).');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan jadwal.');
    }
  };

  const handleAddAcademicYear = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const holidays = ayHolidayInput
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      await createDocument('academic_years', generateSafeId('ay'), {
        name: ayName,
        semester: aySem,
        isActive: true,
        startDate: ayStart,
        endDate: ayEnd,
        holidays,
      });
      setAyHolidayInput('');
      notify('success', 'Tahun ajaran & hari libur ditambahkan.');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menambah tahun ajaran.');
    }
  };

  const generateAutoDistribution = () => {
    const targetClasses = classes.filter((c) => c.level === distTargetLevel);
    const activeStudents = students.filter((s) => s.status === 'Aktif');
    if (targetClasses.length === 0 || activeStudents.length === 0) {
      notify('info', 'Pastikan terdapat kelas di tingkat tersebut dan siswa aktif.');
      return;
    }
    const preview = activeStudents.map((stu, idx) => ({
      studentId: stu.id || '',
      name: stu.fullName,
      targetClass: targetClasses[idx % targetClasses.length].name,
    }));
    setDistPreview(preview);
  };

  const approveAutoDistribution = async () => {
    try {
      for (const item of distPreview) {
        if (!item.studentId) continue;
        const cls = classes.find((c) => c.name === item.targetClass);
        await updateDocument('students', item.studentId, {
          className: item.targetClass,
          classId: cls?.id || '',
        }, true);
      }
      await recordAuditLog(userProfile.displayName, userProfile.role, 'APPROVE', 'Pembagian Kelas', `Menyetujui pembagian otomatis ${distPreview.length} siswa`);
      notify('success', 'Pembagian kelas otomatis telah disetujui dan diterapkan.');
      setDistPreview([]);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menerapkan pembagian kelas.');
    }
  };

  const filteredSchedules = useMemo(() => {
    return schedules.filter((s) => selectedClassFilter === 'Semua' || s.className === selectedClassFilter);
  }, [schedules, selectedClassFilter]);

  return (
    <div className="space-y-5">
      <div className="inline-flex flex-wrap p-1 bg-slate-100 dark:bg-slate-800 rounded-lg gap-1">
        {[
          { k: 'classes', label: 'Kelas & Rombel' },
          { k: 'subjects', label: 'Mata Pelajaran' },
          { k: 'schedules', label: 'Jadwal Anti-Bentrok' },
          { k: 'years', label: 'Tahun Ajaran & Libur' },
          { k: 'distribution', label: 'Pembagian Kelas Otomatis' },
        ].map((t) => (
          <button
            key={t.k}
            onClick={() => setTab(t.k as typeof tab)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              tab === t.k ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'classes' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {canWrite && (
            <form onSubmit={handleAddClass} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 h-fit">
              <h3 className="text-sm font-semibold">Tambah Kelas / Rombel ({effectiveUnit.shortLabel})</h3>
              <input required placeholder={`Nama Kelas (${effectiveUnit.exampleClassPlaceholder})`} value={clsName} onChange={(e) => setClsName(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              <div className="grid grid-cols-2 gap-2">
                <select value={clsLevel} onChange={(e) => setClsLevel(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                  {effectiveUnit.gradeLevels.map((lvl) => (
                    <option key={lvl} value={lvl}>Tingkat {lvl}</option>
                  ))}
                </select>
                <input list="academics-majors-list" placeholder={effectiveUnit.majorFieldLabel} value={clsMajor} onChange={(e) => setClsMajor(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                <datalist id="academics-majors-list">
                  {effectiveUnit.majors.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </div>
              <select value={clsTeacher} onChange={(e) => setClsTeacher(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="">-- Pilih Wali Kelas --</option>
                {teachers.map((t) => <option key={t.id} value={t.fullName}>{t.fullName}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input placeholder="Ruangan (cth: R.102)" value={clsRoom} onChange={(e) => setClsRoom(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                <input type="number" placeholder="Kapasitas" value={clsCap} onChange={(e) => setClsCap(Number(e.target.value))} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              </div>
              <button type="submit" className="w-full py-2 bg-brand hover:bg-brand-hover text-white text-sm font-medium rounded-lg inline-flex items-center justify-center gap-2">
                <Plus className="w-4 h-4" /> Simpan Kelas
              </button>
            </form>
          )}
          <div className={`${canWrite ? 'lg:col-span-2' : 'lg:col-span-3'} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden`}>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold">
                  <th className="py-3 px-4">Kelas / Rombel</th>
                  <th className="py-3 px-4">Wali Kelas</th>
                  <th className="py-3 px-4">Ruang & Kapasitas</th>
                  <th className="py-3 px-4 text-right">Siswa Aktif</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {classes.map((c) => {
                  const count = students.filter((s) => s.className === c.name && s.status === 'Aktif').length;
                  return (
                    <tr key={c.id}>
                      <td className="py-3 px-4">
                        <div className="font-medium">{c.name}</div>
                        <div className="text-xs text-slate-500">Tingkat {c.level} · {c.major}</div>
                      </td>
                      <td className="py-3 px-4 text-xs">{c.homeroomTeacherName}</td>
                      <td className="py-3 px-4 text-xs tabular-nums">{c.room} · Maks {c.capacity}</td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums font-semibold">{count} siswa</td>
                      <td className="py-3 px-4 text-right">
                        {canWrite && c.id && (
                          <button onClick={() => deleteDocument('classes', c.id!).then(onRefresh)} className="p-1.5 text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'subjects' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {canWrite && (
            <form onSubmit={handleAddSubject} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 h-fit">
              <h3 className="text-sm font-semibold">Tambah Mata Pelajaran</h3>
              <input required placeholder="Kode Mapel (cth: BIO-201)" value={subCode} onChange={(e) => setSubCode(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              <input required placeholder="Nama Mata Pelajaran" value={subName} onChange={(e) => setSubName(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              <input placeholder="Kelompok (Wajib/Peminatan)" value={subCat} onChange={(e) => setSubCat(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              <select value={subTeacher} onChange={(e) => setSubTeacher(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="">-- Pilih Guru Pengampu --</option>
                {teachers.map((t) => <option key={t.id} value={t.fullName}>{t.fullName}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="text-[11px] text-slate-500">JP / Minggu</label><input type="number" value={subHours} onChange={(e) => setSubHours(Number(e.target.value))} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" /></div>
                <div><label className="text-[11px] text-slate-500">KKM</label><input type="number" value={subKkm} onChange={(e) => setSubKkm(Number(e.target.value))} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" /></div>
              </div>
              <button type="submit" className="w-full py-2 bg-brand hover:bg-brand-hover text-white text-sm font-medium rounded-lg">Simpan Mapel</button>
            </form>
          )}
          <div className={`${canWrite ? 'lg:col-span-2' : 'lg:col-span-3'} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden`}>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold">
                  <th className="py-3 px-4">Kode</th>
                  <th className="py-3 px-4">Mata Pelajaran</th>
                  <th className="py-3 px-4">Guru Pengampu</th>
                  <th className="py-3 px-4 text-right">JP / KKM</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {subjects.map((sub) => (
                  <tr key={sub.id}>
                    <td className="py-3 px-4 font-mono text-xs">{sub.code}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium">{sub.name}</div>
                      <div className="text-xs text-slate-500">{sub.category}</div>
                    </td>
                    <td className="py-3 px-4 text-xs">{sub.teacherName}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">{sub.weeklyHours} JP · KKM {sub.kkm}</td>
                    <td className="py-3 px-4 text-right">
                      {canWrite && sub.id && (
                        <button onClick={() => deleteDocument('subjects', sub.id!).then(onRefresh)} className="p-1.5 text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'schedules' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {canWrite && (
            <form onSubmit={handleAddSchedule} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 h-fit">
              <h3 className="text-sm font-semibold">Tambah Jadwal Pelajaran</h3>
              <p className="text-xs text-slate-500">Validasi otomatis mencegah bentrok guru, kelas, dan ruangan.</p>
              {conflictMsg && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{conflictMsg}</span>
                </div>
              )}
              <select value={schClass} onChange={(e) => setSchClass(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="">-- Pilih Kelas --</option>
                {classes.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
              <select value={schSub} onChange={(e) => setSchSub(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="">-- Pilih Mata Pelajaran --</option>
                {subjects.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
              </select>
              <select value={schTeacher} onChange={(e) => setSchTeacher(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="">-- Pilih Guru --</option>
                {teachers.map((t) => <option key={t.id} value={t.fullName}>{t.fullName}</option>)}
              </select>
              <select value={schDay} onChange={(e) => setSchDay(e.target.value as Schedule['dayOfWeek'])} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                {['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'].map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input type="time" value={schStart} onChange={(e) => setSchStart(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                <input type="time" value={schEnd} onChange={(e) => setSchEnd(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              </div>
              <input placeholder="Ruangan (cth: Ruang 301)" value={schRoom} onChange={(e) => setSchRoom(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              <button type="submit" className="w-full py-2 bg-brand hover:bg-brand-hover text-white text-sm font-medium rounded-lg">Simpan & Cek Bentrok</button>
            </form>
          )}
          <div className={`${canWrite ? 'lg:col-span-2' : 'lg:col-span-3'} space-y-3`}>
            <div className="flex justify-end">
              <select value={selectedClassFilter} onChange={(e) => setSelectedClassFilter(e.target.value)} className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                <option value="Semua">Semua Kelas</option>
                {classes.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold">
                    <th className="py-3 px-4">Hari & Jam</th>
                    <th className="py-3 px-4">Kelas</th>
                    <th className="py-3 px-4">Mata Pelajaran</th>
                    <th className="py-3 px-4">Guru & Ruang</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {filteredSchedules.map((sc) => (
                    <tr key={sc.id}>
                      <td className="py-3 px-4 text-xs">
                        <div className="font-semibold">{sc.dayOfWeek}</div>
                        <div className="font-mono tabular-nums text-slate-500">{sc.startTime} - {sc.endTime}</div>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium">{sc.className}</td>
                      <td className="py-3 px-4 text-sm font-medium">{sc.subjectName}</td>
                      <td className="py-3 px-4 text-xs">
                        <div>{sc.teacherName}</div>
                        <div className="text-slate-500">{sc.room}</div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {canWrite && sc.id && (
                          <button onClick={() => deleteDocument('schedules', sc.id!).then(onRefresh)} className="p-1.5 text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'years' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {canWrite && (
            <form onSubmit={handleAddAcademicYear} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 h-fit">
              <h3 className="text-sm font-semibold">Tahun Ajaran & Hari Libur</h3>
              <input required placeholder="Tahun Ajaran (2026/2027)" value={ayName} onChange={(e) => setAyName(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              <select value={aySem} onChange={(e) => setAySem(e.target.value as 'Ganjil' | 'Genap')} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="Ganjil">Semester Ganjil</option>
                <option value="Genap">Semester Genap</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input type="date" value={ayStart} onChange={(e) => setAyStart(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                <input type="date" value={ayEnd} onChange={(e) => setAyEnd(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              </div>
              <textarea placeholder="Hari libur (pisahkan dengan koma)" rows={3} value={ayHolidayInput} onChange={(e) => setAyHolidayInput(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              <button type="submit" className="w-full py-2 bg-brand hover:bg-brand-hover text-white text-sm font-medium rounded-lg">Simpan Tahun Ajaran</button>
            </form>
          )}
          <div className={`${canWrite ? 'lg:col-span-2' : 'lg:col-span-3'} space-y-4`}>
            {academicYears.map((ay) => (
              <div key={ay.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-brand dark:text-brand-light" />
                    <h4 className="font-semibold text-base">Tahun Ajaran {ay.name} · Semester {ay.semester}</h4>
                  </div>
                  <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{ay.isActive ? 'Aktif' : 'Arsip'}</span>
                </div>
                <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">Periode: {ay.startDate} s/d {ay.endDate}</p>
                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Pengaturan Hari Libur Nasional & Sekolah:</div>
                  <ul className="text-xs text-slate-600 dark:text-slate-400 list-disc pl-4 space-y-0.5">
                    {(ay.holidays || []).map((h, i) => <li key={i}>{h}</li>)}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'distribution' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold">Pembagian Kelas Otomatis (Dengan Persetujuan Admin)</h3>
              <p className="text-xs text-slate-500">Distribusikan siswa aktif secara merata ke rombongan belajar pada tingkat kelas pilihan.</p>
            </div>
            <div className="flex items-center gap-2">
              <select value={distTargetLevel} onChange={(e) => setDistTargetLevel(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                {effectiveUnit.gradeLevels.map((lvl) => (
                  <option key={lvl} value={lvl}>Tingkat {lvl}</option>
                ))}
              </select>
              <button onClick={generateAutoDistribution} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-brand hover:bg-brand-hover text-white">
                <Shuffle className="w-3.5 h-3.5" /> Buat Simulasi Pembagian
              </button>
            </div>
          </div>

          {distPreview.length > 0 && (
            <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600">Pratinjau Penempatan {distPreview.length} Siswa:</span>
                {canWrite && (
                  <button onClick={approveAutoDistribution} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Setujui & Terapkan ke Database
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {distPreview.map((p) => (
                  <div key={p.studentId} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs flex justify-between">
                    <span className="font-medium">{p.name}</span>
                    <span className="font-semibold text-brand dark:text-brand-light">{p.targetClass}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
