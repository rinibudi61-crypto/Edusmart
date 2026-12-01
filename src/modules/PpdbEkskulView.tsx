import React, { useEffect, useState } from 'react';
import { Plus, UserCheck, Trash2, Trophy } from 'lucide-react';
import { Admission, Extracurricular, SchoolClass, UserProfile } from '../types/edusmart.ts';
import {
  createDocument, deleteDocument, generateSafeId, getActiveUnitConfig, recordAuditLog, updateDocument,
} from '../lib/firebase.ts';
import type { SchoolUnitConfig } from '../lib/schoolUnits.ts';

export function PpdbView({
  admissions,
  classes,
  unitConfig,
  userProfile,
  canWrite,
  onRefresh,
  notify,
}: {
  admissions: Admission[];
  classes: SchoolClass[];
  unitConfig?: SchoolUnitConfig;
  userProfile: UserProfile;
  canWrite: boolean;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const effectiveUnit = unitConfig || getActiveUnitConfig();
  const [fullName, setFullName] = useState('');
  const [nisn, setNisn] = useState('');
  const [gender, setGender] = useState<'Laki-laki' | 'Perempuan'>('Laki-laki');
  const [birthDate, setBirthDate] = useState(effectiveUnit.defaultBirthDateExample);
  const [originSchool, setOriginSchool] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [desiredMajor, setDesiredMajor] = useState(effectiveUnit.defaultMajor);
  const [documentStatus, setDocumentStatus] = useState<Admission['documentStatus']>('Lengkap');

  useEffect(() => {
    setBirthDate(effectiveUnit.defaultBirthDateExample);
    setDesiredMajor(effectiveUnit.defaultMajor);
  }, [effectiveUnit.defaultBirthDateExample, effectiveUnit.defaultMajor]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const regNo = `PPDB-2026-${String(admissions.length + 45).padStart(4, '0')}`;
    try {
      await createDocument('admissions', generateSafeId('ppdb'), {
        registrationNo: regNo,
        fullName, nisn, gender, birthDate, originSchool, parentName, parentPhone, parentEmail,
        desiredMajor, documentStatus, adminScore: 85, academicScore: 85, status: 'Pendaftar Baru',
      });
      setFullName(''); setNisn(''); setOriginSchool(''); setParentName(''); setParentPhone('');
      notify('success', `Pendaftaran PPDB berhasil. Nomor Pendaftaran: ${regNo}`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mendaftar PPDB.');
    }
  };

  const handleConvertToActiveStudent = async (adm: Admission) => {
    if (!adm.id) return;
    const defaultClass = classes[0];
    const nis = `2026${String(Date.now()).slice(-3)}`;
    try {
      await createDocument(
        'students',
        generateSafeId('stu'),
        {
          nis,
          nisn: adm.nisn || `011${nis}`,
          fullName: adm.fullName,
          gender: adm.gender,
          birthPlace: 'Indonesia',
          birthDate: adm.birthDate,
          religion: 'Islam',
          address: '-',
          phone: adm.parentPhone,
          email: adm.parentEmail,
          fatherName: adm.parentName,
          motherName: '-',
          guardianName: adm.parentName,
          parentOccupation: '-',
          parentPhone: adm.parentPhone,
          parentUid: '',
          studentUid: '',
          entryYear: '2026',
          classId: defaultClass?.id || '',
          className: defaultClass?.name || effectiveUnit.defaultClassFallback,
          major: adm.desiredMajor,
          status: 'Aktif',
          educationHistory: adm.originSchool,
        },
        true
      );
      await updateDocument('admissions', adm.id, { status: 'Diterima Aktif' });
      await recordAuditLog(userProfile.displayName, userProfile.role, 'CONVERT', 'PPDB', `Konversi ${adm.fullName} menjadi siswa aktif (NIS ${nis})`);
      notify('success', `${adm.fullName} resmi dikonversi menjadi Siswa Aktif (NIS ${nis}).`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mengonversi calon siswa.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <form onSubmit={handleRegister} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 h-fit">
        <h3 className="text-sm font-semibold">Formulir Pendaftaran Online (PPDB {effectiveUnit.shortLabel})</h3>
        <input required placeholder="Nama Lengkap Calon Siswa *" value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
        <div className="grid grid-cols-2 gap-2">
          <input required placeholder="NISN" value={nisn} onChange={(e) => setNisn(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
          <select value={gender} onChange={(e) => setGender(e.target.value as 'Laki-laki' | 'Perempuan')} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
            <option value="Laki-laki">Laki-laki</option>
            <option value="Perempuan">Perempuan</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
          <input list="ppdb-majors-list" placeholder={effectiveUnit.majorFieldLabel} value={desiredMajor} onChange={(e) => setDesiredMajor(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
          <datalist id="ppdb-majors-list">
            {effectiveUnit.majors.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </div>
        <input required placeholder={effectiveUnit.originSchoolPlaceholder} value={originSchool} onChange={(e) => setOriginSchool(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
        <input required placeholder="Nama Orang Tua / Wali *" value={parentName} onChange={(e) => setParentName(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
        <div className="grid grid-cols-2 gap-2">
          <input required placeholder="No. HP Orang Tua *" value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
          <input type="email" placeholder="Email Orang Tua" value={parentEmail} onChange={(e) => setParentEmail(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
        </div>
        <select value={documentStatus} onChange={(e) => setDocumentStatus(e.target.value as Admission['documentStatus'])} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
          <option value="Lengkap">Dokumen KK/Akta/Ijazah Lengkap</option>
          <option value="Belum Lengkap">Dokumen Belum Lengkap</option>
          <option value="Terverifikasi">Terverifikasi</option>
        </select>
        <button type="submit" className="w-full py-2 bg-brand hover:bg-brand-hover text-white text-sm font-medium rounded-lg inline-flex items-center justify-center gap-1.5">
          <Plus className="w-4 h-4" /> Daftar PPDB Sekarang
        </button>
      </form>

      <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold">
              <th className="py-3 px-4">No. Pendaftaran</th>
              <th className="py-3 px-4">Calon Siswa & Asal Sekolah</th>
              <th className="py-3 px-4">Seleksi & Status</th>
              <th className="py-3 px-4 text-right">Aksi Seleksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {admissions.map((adm) => (
              <tr key={adm.id}>
                <td className="py-3 px-4 font-mono text-xs">{adm.registrationNo}</td>
                <td className="py-3 px-4">
                  <div className="font-medium">{adm.fullName}</div>
                  <div className="text-xs text-slate-500">{adm.originSchool} · Jurusan {adm.desiredMajor}</div>
                  <div className="text-[11px] text-slate-500">Ortu: {adm.parentName} ({adm.parentPhone})</div>
                </td>
                <td className="py-3 px-4 text-xs">
                  <div className="font-semibold text-brand dark:text-brand-light">{adm.status}</div>
                  <div className="text-slate-500 tabular-nums">Adm: {adm.adminScore} · Akad: {adm.academicScore} · {adm.documentStatus}</div>
                </td>
                <td className="py-3 px-4 text-right">
                  {canWrite && adm.id && (
                    <div className="inline-flex flex-wrap justify-end gap-1">
                      {adm.status === 'Pendaftar Baru' && (
                        <button onClick={() => updateDocument('admissions', adm.id!, { status: 'Lulus Seleksi', documentStatus: 'Terverifikasi' }).then(onRefresh)} className="px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700">
                          Luluskan
                        </button>
                      )}
                      {(adm.status === 'Lulus Seleksi' || adm.status === 'Lolos Administrasi' || adm.status === 'Daftar Ulang') && (
                        <button onClick={() => handleConvertToActiveStudent(adm)} className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded bg-emerald-600 text-white">
                          <UserCheck className="w-3 h-3" /> Aktifkan Jadi Siswa
                        </button>
                      )}
                      <button onClick={() => deleteDocument('admissions', adm.id!).then(onRefresh)} className="p-1 text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ExtracurricularView({
  extracurriculars,
  canWrite,
  onRefresh,
  notify,
}: {
  extracurriculars: Extracurricular[];
  canWrite: boolean;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const [name, setName] = useState('');
  const [coachName, setCoachName] = useState('');
  const [scheduleDay, setScheduleDay] = useState('Sabtu');
  const [scheduleTime, setScheduleTime] = useState('09:00 - 11:00');
  const [location, setLocation] = useState('');
  const [memberCount, setMemberCount] = useState(20);
  const [achievements, setAchievements] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createDocument('extracurriculars', generateSafeId('eks'), {
        name, coachName, scheduleDay, scheduleTime, location, memberCount: Number(memberCount),
        membersNote: 'Anggota aktif terdaftar', achievements,
      });
      setName(''); setCoachName(''); setLocation(''); setAchievements('');
      notify('success', 'Data ekstrakurikuler ditambahkan.');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menambah ekskul.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {canWrite && (
        <form onSubmit={handleAdd} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 h-fit">
          <h3 className="text-sm font-semibold">Tambah Ekstrakurikuler & Prestasi</h3>
          <input required placeholder="Nama Ekstrakurikuler" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
          <input required placeholder="Nama Pembina" value={coachName} onChange={(e) => setCoachName(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
          <div className="grid grid-cols-2 gap-2">
            <input placeholder="Hari" value={scheduleDay} onChange={(e) => setScheduleDay(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            <input placeholder="Jam" value={scheduleTime} onChange={(e) => setScheduleTime(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input placeholder="Lokasi" value={location} onChange={(e) => setLocation(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            <input type="number" placeholder="Jml Anggota" value={memberCount} onChange={(e) => setMemberCount(Number(e.target.value))} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
          </div>
          <textarea rows={2} placeholder="Prestasi yang diraih siswa" value={achievements} onChange={(e) => setAchievements(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
          <button type="submit" className="w-full py-2 bg-brand hover:bg-brand-hover text-white text-sm font-medium rounded-lg">Simpan Ekskul</button>
        </form>
      )}
      <div className={`${canWrite ? 'lg:col-span-2' : 'lg:col-span-3'} grid grid-cols-1 md:grid-cols-2 gap-4 h-fit`}>
        {extracurriculars.map((eks) => (
          <div key={eks.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-brand dark:text-brand-light" />
                <h4 className="font-semibold text-base">{eks.name}</h4>
              </div>
              {canWrite && eks.id && <button onClick={() => deleteDocument('extracurriculars', eks.id!).then(onRefresh)} className="text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>}
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400">
              Pembina: {eks.coachName} · {eks.memberCount} Anggota
            </div>
            <div className="text-xs text-slate-500">
              Jadwal: {eks.scheduleDay}, {eks.scheduleTime} · {eks.location}
            </div>
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <span className="font-medium text-emerald-700 dark:text-emerald-400">Prestasi: </span>
              {eks.achievements || 'Belum tercatat'}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
