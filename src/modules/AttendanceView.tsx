import React, { useMemo, useState } from 'react';
import { QrCode, Radio, Download, Plus, CheckCircle2 } from 'lucide-react';
import { Attendance, Employee, SchoolClass, Student, Subject, UserProfile } from '../types/edusmart.ts';
import { createDocument, generateSafeId, recordAuditLog } from '../lib/firebase.ts';
import { exportToExcelCSV } from '../lib/exportUtils.ts';

export function AttendanceView({
  attendance,
  students,
  employees,
  classes,
  subjects,
  userProfile,
  canWrite,
  onRefresh,
  notify,
}: {
  attendance: Attendance[];
  students: Student[];
  employees: Employee[];
  classes: SchoolClass[];
  subjects: Subject[];
  userProfile: UserProfile;
  canWrite: boolean;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const [targetType, setTargetType] = useState<'Siswa' | 'Guru'>('Siswa');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedClass, setSelectedClass] = useState('Semua');
  const [selectedSubject, setSelectedSubject] = useState('Harian');
  const [method, setMethod] = useState<'Manual' | 'QR Code' | 'RFID'>('Manual');
  const [targetId, setTargetId] = useState('');
  const [status, setStatus] = useState<Attendance['status']>('Hadir');
  const [notes, setNotes] = useState('');
  const [permitLetterName, setPermitLetterName] = useState('');
  const [notifyParent, setNotifyParent] = useState(true);
  const [scanCode, setScanCode] = useState('');

  const handleRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    let name = '';
    let clsId = '';
    let clsName = '';
    let parentUid = '';
    let studentUid = '';
    let chosenId = targetId;

    if (targetType === 'Siswa') {
      const stu = students.find((s) => s.id === chosenId) || students[0];
      if (!stu) return;
      chosenId = stu.id || '';
      name = stu.fullName;
      clsId = stu.classId;
      clsName = stu.className;
      parentUid = stu.parentUid || '';
      studentUid = stu.studentUid || '';
    } else {
      const emp = employees.find((e) => e.id === chosenId) || employees[0];
      if (!emp) return;
      chosenId = emp.id || '';
      name = emp.fullName;
      clsName = emp.position;
    }

    try {
      await createDocument('attendance', generateSafeId('att'), {
        targetType,
        targetId: chosenId,
        targetName: name,
        classId: clsId,
        className: clsName,
        subjectName: selectedSubject,
        date: selectedDate,
        status,
        notes,
        permitLetterName,
        method,
        parentUid,
        studentUid,
      });

      if (notifyParent && targetType === 'Siswa' && status !== 'Hadir') {
        await createDocument('announcements', generateSafeId('ann'), {
          type: 'Pesan',
          title: `Notifikasi Absensi: ${name} (${status})`,
          content: `Diinformasikan bahwa ananda ${name} (${clsName}) pada tanggal ${selectedDate} berstatus ${status}. Catatan: ${notes || '-'}`,
          audience: 'Orang Tua',
          eventDate: selectedDate,
          channel: 'WhatsApp',
          senderName: userProfile.displayName,
        });
      }

      await recordAuditLog(userProfile.displayName, userProfile.role, 'CREATE', 'Absensi', `Mencatat absensi ${name}: ${status} (${method})`);
      notify('success', `Absensi ${name} (${status}) berhasil dicatat.`);
      setNotes('');
      setPermitLetterName('');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan absensi.');
    }
  };

  const handleQuickScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanCode.trim()) return;
    const q = scanCode.trim().toLowerCase();
    const stu = students.find((s) => s.nis.toLowerCase() === q || s.nisn.toLowerCase() === q);
    const emp = employees.find((em) => em.nip.toLowerCase() === q);
    if (!stu && !emp) {
      notify('error', `Kode QR/RFID "${scanCode}" tidak ditemukan di database NIS/NIP.`);
      return;
    }
    try {
      if (stu) {
        await createDocument('attendance', generateSafeId('att'), {
          targetType: 'Siswa',
          targetId: stu.id || '',
          targetName: stu.fullName,
          classId: stu.classId,
          className: stu.className,
          subjectName: selectedSubject,
          date: selectedDate,
          status: 'Hadir',
          notes: `Scan ${method} otomatis`,
          permitLetterName: '',
          method,
          parentUid: stu.parentUid || '',
          studentUid: stu.studentUid || '',
        });
        notify('success', `${method} Terverifikasi: ${stu.fullName} (Hadir).`);
      } else if (emp) {
        await createDocument('attendance', generateSafeId('att'), {
          targetType: 'Guru',
          targetId: emp.id || '',
          targetName: emp.fullName,
          classId: '',
          className: emp.position,
          subjectName: emp.subjects || 'Harian',
          date: selectedDate,
          status: 'Hadir',
          notes: `Scan ${method} otomatis`,
          permitLetterName: '',
          method,
          parentUid: '',
          studentUid: '',
        });
        notify('success', `${method} Terverifikasi: ${emp.fullName} (Hadir).`);
      }
      setScanCode('');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mencatat scan.');
    }
  };

  const filtered = useMemo(() => {
    return attendance.filter((a) => {
      const matchClass = selectedClass === 'Semua' || a.className === selectedClass;
      return matchClass;
    });
  }, [attendance, selectedClass]);

  const summary = useMemo(() => {
    const total = filtered.length || 1;
    const hadir = filtered.filter((a) => a.status === 'Hadir').length;
    const izinSakit = filtered.filter((a) => a.status === 'Izin' || a.status === 'Sakit').length;
    const alpaTerlambat = filtered.filter((a) => a.status === 'Alpa' || a.status === 'Terlambat' || a.status === 'Pulang Awal').length;
    return {
      pct: Math.round((hadir / total) * 100),
      hadir,
      izinSakit,
      alpaTerlambat,
      total: filtered.length,
    };
  }, [filtered]);

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Persentase Kehadiran</div>
          <div className="text-2xl font-bold text-brand dark:text-white tabular-nums mt-1">{summary.pct}%</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Hadir</div>
          <div className="text-2xl font-bold text-emerald-600 tabular-nums mt-1">{summary.hadir}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Izin & Sakit</div>
          <div className="text-2xl font-bold text-amber-600 tabular-nums mt-1">{summary.izinSakit}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Alpa / Terlambat / Pulang Awal</div>
          <div className="text-2xl font-bold text-red-600 tabular-nums mt-1">{summary.alpaTerlambat}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {canWrite && (
          <div className="space-y-4">
            {/* QR / RFID Integration Card */}
            <form onSubmit={handleQuickScan} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  {method === 'RFID' ? <Radio className="w-4 h-4 text-brand dark:text-brand-light" /> : <QrCode className="w-4 h-4 text-brand dark:text-brand-light" />}
                  Terminal Scan QR Code / RFID
                </h3>
                <select value={method} onChange={(e) => setMethod(e.target.value as Attendance['method'])} className="text-xs px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  <option value="Manual">Manual</option>
                  <option value="QR Code">QR Code</option>
                  <option value="RFID">RFID</option>
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  value={scanCode}
                  onChange={(e) => setScanCode(e.target.value)}
                  placeholder="Masukkan NIS / NISN / NIP (cth: 2024001)"
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
                <button type="submit" className="px-3 py-2 text-xs font-medium bg-brand hover:bg-brand-hover text-white rounded-lg inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Scan
                </button>
              </div>
            </form>

            {/* Manual Input Form */}
            <form onSubmit={handleRecord} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold">Input Absensi Harian / Mapel</h3>
              <div className="grid grid-cols-2 gap-2">
                <select value={targetType} onChange={(e) => { setTargetType(e.target.value as 'Siswa' | 'Guru'); setTargetId(''); }} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                  <option value="Siswa">Siswa</option>
                  <option value="Guru">Guru</option>
                </select>
                <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              </div>
              <select value={targetId} onChange={(e) => setTargetId(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="">-- Pilih {targetType} --</option>
                {targetType === 'Siswa'
                  ? students.map((s) => <option key={s.id} value={s.id}>{s.fullName} ({s.className})</option>)
                  : employees.map((em) => <option key={em.id} value={em.id}>{em.fullName}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select value={selectedSubject} onChange={(e) => setSelectedSubject(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                  <option value="Harian">Absensi Harian</option>
                  {subjects.map((sub) => <option key={sub.id} value={sub.name}>{sub.name}</option>)}
                </select>
                <select value={status} onChange={(e) => setStatus(e.target.value as Attendance['status'])} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                  <option value="Hadir">Hadir</option>
                  <option value="Izin">Izin</option>
                  <option value="Sakit">Sakit</option>
                  <option value="Alpa">Alpa</option>
                  <option value="Terlambat">Terlambat</option>
                  <option value="Pulang Awal">Pulang Lebih Awal</option>
                </select>
              </div>
              <input placeholder="Catatan / keterangan absensi" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              <label className="block text-xs text-slate-500">
                Lampiran Surat Izin / Sakit (PDF/JPG)
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => setPermitLetterName(e.target.files?.[0]?.name || '')}
                  className="mt-1 block w-full text-xs text-slate-600"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input type="checkbox" checked={notifyParent} onChange={(e) => setNotifyParent(e.target.checked)} />
                Kirim notifikasi otomatis ke Orang Tua jika tidak hadir
              </label>
              <button type="submit" className="w-full py-2 bg-brand hover:bg-brand-hover text-white text-sm font-medium rounded-lg inline-flex items-center justify-center gap-1.5">
                <Plus className="w-4 h-4" /> Simpan Absensi
              </button>
            </form>
          </div>
        )}

        <div className={`${canWrite ? 'lg:col-span-2' : 'lg:col-span-3'} space-y-3`}>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <select value={selectedClass} onChange={(e) => setSelectedClass(e.target.value)} className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="Semua">Semua Kelas / Jabatan</option>
              {classes.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
            <button
              onClick={() => exportToExcelCSV('rekap_absensi.csv', ['Tanggal', 'Kategori', 'Nama', 'Kelas', 'Mapel', 'Status', 'Metode', 'Catatan'], filtered.map((a) => [a.date, a.targetType, a.targetName, a.className, a.subjectName, a.status, a.method, a.notes]))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
            >
              <Download className="w-3.5 h-3.5" /> Export Laporan Absensi
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold">
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Nama & Kelas</th>
                  <th className="py-3 px-4">Sesi</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Metode & Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filtered.map((a) => (
                  <tr key={a.id}>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums">{a.date}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium">{a.targetName}</div>
                      <div className="text-xs text-slate-500">{a.targetType} · {a.className}</div>
                    </td>
                    <td className="py-3 px-4 text-xs">{a.subjectName}</td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      <span className={a.status === 'Hadir' ? 'text-emerald-600' : a.status === 'Alpa' ? 'text-red-600' : 'text-amber-600'}>
                        {a.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                      <div>{a.method} · {a.notes || '-'}</div>
                      {a.permitLetterName && <div className="text-blue-600 dark:text-blue-400">Lampiran: {a.permitLetterName}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
