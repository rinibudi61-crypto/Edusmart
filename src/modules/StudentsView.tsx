import React, { useMemo, useState } from 'react';
import {
  Search, Plus, Upload, Download, Eye, Pencil, Trash2, IdCard, FileText, ArrowUpCircle, X,
} from 'lucide-react';
import { SchoolClass, SchoolSettings, Student, UserProfile } from '../types/edusmart.ts';
import {
  createDocument, deleteDocument, generateSafeId, getActiveUnitConfig, recordAuditLog, updateDocument,
} from '../lib/firebase.ts';
import { resolveEffectiveBrandingAssets } from '../lib/storageAssets.ts';
import { exportToExcelCSV, parseCsvImport } from '../lib/exportUtils.ts';
import { ConfirmModal, PrintDocumentModal } from '../components/ToastAndModal.tsx';

const EMPTY_STUDENT: Omit<Student, 'id' | 'schoolId' | 'createdBy' | 'createdAt' | 'updatedAt'> = {
  nis: '',
  nisn: '',
  fullName: '',
  gender: 'Laki-laki',
  birthPlace: '',
  birthDate: '',
  religion: 'Islam',
  address: '',
  phone: '',
  email: '',
  fatherName: '',
  motherName: '',
  guardianName: '',
  parentOccupation: '',
  parentPhone: '',
  parentUid: '',
  studentUid: '',
  entryYear: '2026',
  classId: '',
  className: '',
  major: 'Umum',
  status: 'Aktif',
  educationHistory: '',
};

export function StudentsView({
  students,
  classes,
  settings,
  userProfile,
  canWrite,
  onRefresh,
  notify,
}: {
  students: Student[];
  classes: SchoolClass[];
  settings: SchoolSettings | null;
  userProfile: UserProfile;
  canWrite: boolean;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const activeUnit = getActiveUnitConfig();
  const resolvedBranding = resolveEffectiveBrandingAssets(activeUnit, settings);
  const [search, setSearch] = useState('');
  const [filterClass, setFilterClass] = useState('Semua');
  const [filterStatus, setFilterStatus] = useState('Semua');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState(EMPTY_STUDENT);
  const [saving, setSaving] = useState(false);

  const [detailStudent, setDetailStudent] = useState<Student | null>(null);
  const [printMode, setPrintMode] = useState<'card' | 'biodata' | null>(null);
  const [printStudent, setPrintStudent] = useState<Student | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const [promoteOpen, setPromoteOpen] = useState(false);
  const [promoteFrom, setPromoteFrom] = useState('');
  const [promoteTo, setPromoteTo] = useState('');

  const filtered = useMemo(() => {
    return students.filter((s) => {
      const q = search.toLowerCase();
      const matchText =
        !q ||
        s.fullName.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        s.nisn.toLowerCase().includes(q);
      const matchClass = filterClass === 'Semua' || s.className === filterClass;
      const matchStatus = filterStatus === 'Semua' || s.status === filterStatus;
      return matchText && matchClass && matchStatus;
    });
  }, [students, search, filterClass, filterStatus]);

  const openCreate = () => {
    setEditingId(null);
    const defaultClass = classes[0];
    setFormData({
      ...EMPTY_STUDENT,
      classId: defaultClass?.id || '',
      className: defaultClass?.name || activeUnit.defaultClassFallback,
      major: defaultClass?.major || activeUnit.defaultMajor,
    });
    setFormOpen(true);
  };

  const openEdit = (stu: Student) => {
    setEditingId(stu.id || null);
    setFormData({
      nis: stu.nis,
      nisn: stu.nisn,
      fullName: stu.fullName,
      gender: stu.gender,
      birthPlace: stu.birthPlace,
      birthDate: stu.birthDate,
      religion: stu.religion,
      address: stu.address,
      phone: stu.phone,
      email: stu.email,
      fatherName: stu.fatherName,
      motherName: stu.motherName,
      guardianName: stu.guardianName,
      parentOccupation: stu.parentOccupation,
      parentPhone: stu.parentPhone,
      parentUid: stu.parentUid || '',
      studentUid: stu.studentUid || '',
      entryYear: stu.entryYear,
      classId: stu.classId,
      className: stu.className,
      major: stu.major,
      status: stu.status,
      educationHistory: stu.educationHistory,
    });
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.nis.trim() || !formData.nisn.trim() || !formData.fullName.trim()) {
      notify('error', 'NIS, NISN, dan Nama Lengkap wajib diisi.');
      return;
    }
    setSaving(true);
    try {
      const selectedCls = classes.find((c) => c.name === formData.className);
      const payload = {
        ...formData,
        classId: selectedCls?.id || formData.classId || '',
        guardianName: formData.guardianName || formData.fatherName || formData.motherName || '-',
      };
      if (editingId) {
        await updateDocument('students', editingId, payload, true);
        await recordAuditLog(userProfile.displayName, userProfile.role, 'UPDATE', 'Data Siswa', `Memperbarui siswa ${formData.fullName}`);
        notify('success', 'Data siswa berhasil diperbarui.');
      } else {
        const newId = generateSafeId('stu');
        await createDocument('students', newId, payload, true);
        await recordAuditLog(userProfile.displayName, userProfile.role, 'CREATE', 'Data Siswa', `Menambahkan siswa ${formData.fullName}`);
        notify('success', 'Siswa baru berhasil ditambahkan.');
      }
      setFormOpen(false);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan data siswa.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget?.id) return;
    try {
      await deleteDocument('students', deleteTarget.id);
      await recordAuditLog(userProfile.displayName, userProfile.role, 'DELETE', 'Data Siswa', `Menghapus data siswa ${deleteTarget.fullName}`);
      notify('success', 'Data siswa telah dihapus.');
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menghapus siswa.');
    }
  };

  const handleExport = () => {
    const headers = ['NIS', 'NISN', 'Nama Lengkap', 'Gender', 'Kelas', 'Jurusan', 'Status', 'Telepon', 'Orang Tua', 'No HP Ortu'];
    const rows = filtered.map((s) => [
      s.nis, s.nisn, s.fullName, s.gender, s.className, s.major, s.status, s.phone, s.fatherName || s.guardianName, s.parentPhone,
    ]);
    exportToExcelCSV('data_siswa_edusmart.csv', headers, rows);
    notify('success', `Berhasil mengekspor ${filtered.length} data siswa ke Excel/CSV.`);
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const rows = parseCsvImport(text);
      if (rows.length === 0) {
        notify('error', 'Format CSV tidak valid atau kosong.');
        return;
      }
      let imported = 0;
      for (const r of rows.slice(0, 50)) {
        const name = r['nama lengkap'] || r['nama'] || r['fullname'];
        const nis = r['nis'] || String(Date.now()).slice(-6);
        const nisn = r['nisn'] || `00${nis}`;
        if (!name) continue;
        await createDocument(
          'students',
          generateSafeId('stu'),
          {
            ...EMPTY_STUDENT,
            nis,
            nisn,
            fullName: name,
            gender: r['gender'] === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
            className: r['kelas'] || classes[0]?.name || activeUnit.defaultClassFallback,
            major: r['jurusan'] || activeUnit.defaultMajor,
            status: 'Aktif',
            fatherName: r['orang tua'] || '-',
            parentPhone: r['no hp ortu'] || '-',
          },
          true
        );
        imported++;
      }
      await recordAuditLog(userProfile.displayName, userProfile.role, 'IMPORT', 'Data Siswa', `Mengimpor ${imported} siswa dari CSV`);
      notify('success', `Berhasil mengimpor ${imported} data siswa.`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mengimpor file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleBulkPromote = async () => {
    if (!promoteFrom || !promoteTo) {
      notify('error', 'Pilih kelas asal dan tujuan.');
      return;
    }
    const targets = students.filter((s) => s.className === promoteFrom && s.status === 'Aktif');
    if (targets.length === 0) {
      notify('info', 'Tidak ada siswa aktif pada kelas asal.');
      return;
    }
    try {
      const toCls = classes.find((c) => c.name === promoteTo);
      for (const st of targets) {
        if (!st.id) continue;
        if (promoteTo === 'LULUS') {
          await updateDocument('students', st.id, { status: 'Lulus' }, true);
        } else {
          await updateDocument(
            'students',
            st.id,
            { className: promoteTo, classId: toCls?.id || '' },
            true
          );
        }
      }
      await recordAuditLog(userProfile.displayName, userProfile.role, 'PROMOTE', 'Data Siswa', `Kenaikan/Kelulusan ${targets.length} siswa dari ${promoteFrom} ke ${promoteTo}`);
      notify('success', `${targets.length} siswa berhasil diproses ke ${promoteTo}.`);
      setPromoteOpen(false);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memproses kenaikan kelas.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, NIS, atau NISN..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
          <select
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100"
          >
            <option value="Semua">Semua Kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100"
          >
            <option value="Semua">Semua Status</option>
            <option value="Aktif">Aktif</option>
            <option value="Tidak Aktif">Tidak Aktif</option>
            <option value="Mutasi">Mutasi</option>
            <option value="Lulus">Lulus</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Excel
          </button>
          {canWrite && (
            <>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Import CSV
                <input type="file" accept=".csv" onChange={handleImportCsv} className="hidden" />
              </label>
              <button
                onClick={() => setPromoteOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ArrowUpCircle className="w-3.5 h-3.5" />
                Kenaikan / Kelulusan
              </button>
              <button
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-brand hover:bg-brand-hover text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Siswa
              </button>
            </>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-3 px-4">NIS / NISN</th>
                <th className="py-3 px-4">Nama Lengkap</th>
                <th className="py-3 px-4">Kelas & Jurusan</th>
                <th className="py-3 px-4">Orang Tua / Wali</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500 text-sm">
                    Tidak ada data siswa yang sesuai filter.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                      <div className="font-semibold">{s.nis}</div>
                      <div className="text-slate-500">{s.nisn}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 dark:text-white">{s.fullName}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {s.gender} · {s.birthPlace || '-'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300">
                      <div className="font-medium">{s.className}</div>
                      <div className="text-slate-500">{s.major}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300">
                      <div>{s.fatherName || s.guardianName || '-'}</div>
                      <div className="text-slate-500 tabular-nums">{s.parentPhone || '-'}</div>
                    </td>
                    <td className="py-3 px-4 text-xs font-medium">
                      <span
                        className={
                          s.status === 'Aktif'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : s.status === 'Lulus'
                            ? 'text-blue-700 dark:text-blue-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => setDetailStudent(s)}
                          title="Detail Siswa"
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => {
                            setPrintStudent(s);
                            setPrintMode('card');
                          }}
                          title="Cetak Kartu Pelajar"
                          className="p-1.5 rounded-md text-slate-500 hover:text-brand dark:hover:text-brand-light hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <IdCard className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => {
                            setPrintStudent(s);
                            setPrintMode('biodata');
                          }}
                          title="Cetak Biodata Siswa"
                          className="p-1.5 rounded-md text-slate-500 hover:text-brand dark:hover:text-brand-light hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                        {canWrite && (
                          <>
                            <button
                              onClick={() => openEdit(s)}
                              title="Edit Siswa"
                              className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setDeleteTarget(s)}
                              title="Hapus Siswa"
                              className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Student Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-3xl w-full my-8 p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 mb-5">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                {editingId ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
              </h3>
              <button onClick={() => setFormOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">NIS *</label>
                  <input required value={formData.nis} onChange={(e) => setFormData({ ...formData, nis: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">NISN *</label>
                  <input required value={formData.nisn} onChange={(e) => setFormData({ ...formData, nisn: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Tahun Masuk</label>
                  <input value={formData.entryYear} onChange={(e) => setFormData({ ...formData, entryYear: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Nama Lengkap *</label>
                  <input required value={formData.fullName} onChange={(e) => setFormData({ ...formData, fullName: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Jenis Kelamin</label>
                  <select value={formData.gender} onChange={(e) => setFormData({ ...formData, gender: e.target.value as 'Laki-laki' | 'Perempuan' })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                    <option value="Laki-laki">Laki-laki</option>
                    <option value="Perempuan">Perempuan</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Tempat Lahir</label>
                  <input value={formData.birthPlace} onChange={(e) => setFormData({ ...formData, birthPlace: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Tanggal Lahir</label>
                  <input type="date" value={formData.birthDate} onChange={(e) => setFormData({ ...formData, birthDate: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Agama</label>
                  <input value={formData.religion} onChange={(e) => setFormData({ ...formData, religion: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Kelas *</label>
                  <select value={formData.className} onChange={(e) => setFormData({ ...formData, className: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                    {classes.map((c) => (
                      <option key={c.id} value={c.name}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">{activeUnit.majorFieldLabel}</label>
                  <input list="student-majors-list" value={formData.major} onChange={(e) => setFormData({ ...formData, major: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                  <datalist id="student-majors-list">
                    {activeUnit.majors.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Status Siswa</label>
                  <select value={formData.status} onChange={(e) => setFormData({ ...formData, status: e.target.value as Student['status'] })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                    <option value="Aktif">Aktif</option>
                    <option value="Tidak Aktif">Tidak Aktif</option>
                    <option value="Mutasi">Mutasi</option>
                    <option value="Lulus">Lulus</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">No. Telepon Siswa</label>
                  <input value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Email Siswa</label>
                  <input type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Alamat Lengkap</label>
                <input value={formData.address} onChange={(e) => setFormData({ ...formData, address: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Nama Ayah</label>
                  <input value={formData.fatherName} onChange={(e) => setFormData({ ...formData, fatherName: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Nama Ibu</label>
                  <input value={formData.motherName} onChange={(e) => setFormData({ ...formData, motherName: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">No. HP Orang Tua / Wali</label>
                  <input value={formData.parentPhone} onChange={(e) => setFormData({ ...formData, parentPhone: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Pekerjaan Orang Tua</label>
                  <input value={formData.parentOccupation} onChange={(e) => setFormData({ ...formData, parentOccupation: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Riwayat Pendidikan Sebelumnya</label>
                  <input value={formData.educationHistory} onChange={(e) => setFormData({ ...formData, educationHistory: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700">Batal</button>
                <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium rounded-lg bg-brand hover:bg-brand-hover text-white disabled:opacity-60">
                  {saving ? 'Menyimpan...' : 'Simpan Data Siswa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {detailStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-xl w-full p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Detail Biodata Siswa</h3>
              <button onClick={() => setDetailStudent(null)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-sm">
              <div className="text-slate-500">Nama Lengkap</div><div className="font-medium">{detailStudent.fullName}</div>
              <div className="text-slate-500">NIS / NISN</div><div className="font-mono tabular-nums">{detailStudent.nis} / {detailStudent.nisn}</div>
              <div className="text-slate-500">Kelas / Jurusan</div><div>{detailStudent.className} ({detailStudent.major})</div>
              <div className="text-slate-500">TTL / Agama</div><div>{detailStudent.birthPlace}, {detailStudent.birthDate} · {detailStudent.religion}</div>
              <div className="text-slate-500">Alamat</div><div>{detailStudent.address || '-'}</div>
              <div className="text-slate-500">Ayah / Ibu</div><div>{detailStudent.fatherName} / {detailStudent.motherName}</div>
              <div className="text-slate-500">Kontak Ortu</div><div>{detailStudent.parentPhone} ({detailStudent.parentOccupation})</div>
              <div className="text-slate-500">Riwayat Pendidikan</div><div>{detailStudent.educationHistory || '-'}</div>
              <div className="text-slate-500">Status</div><div className="font-semibold">{detailStudent.status}</div>
            </div>
          </div>
        </div>
      )}

      {/* Kenaikan Kelas / Kelulusan Modal */}
      {promoteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-semibold">Proses Kenaikan Kelas & Kelulusan</h3>
            <div>
              <label className="block text-xs font-medium mb-1">Dari Kelas</label>
              <select value={promoteFrom} onChange={(e) => setPromoteFrom(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="">-- Pilih Kelas Asal --</option>
                {classes.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Ke Kelas Tujuan / Kelulusan</label>
              <select value={promoteTo} onChange={(e) => setPromoteTo(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="">-- Pilih Tujuan --</option>
                {classes.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                <option value="LULUS">Tandai Lulus (Alumni)</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setPromoteOpen(false)} className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700">Batal</button>
              <button onClick={handleBulkPromote} className="px-4 py-2 text-sm font-medium rounded-lg bg-brand hover:bg-brand-hover text-white">Proses Sekarang</button>
            </div>
          </div>
        </div>
      )}

      {/* Print Kartu Pelajar / Biodata */}
      <PrintDocumentModal
        open={Boolean(printMode && printStudent)}
        title={printMode === 'card' ? 'Cetak Kartu Pelajar' : 'Cetak Biodata Siswa'}
        onClose={() => {
          setPrintMode(null);
          setPrintStudent(null);
        }}
      >
        {printStudent && printMode === 'card' && (
          <div className="max-w-md mx-auto border-2 border-brand rounded-xl overflow-hidden">
            <div className="bg-brand text-white p-4 flex items-center gap-3">
              <img
                src={resolvedBranding.logoUrl}
                alt={`Logo ${settings?.schoolName || activeUnit.defaultSchoolName}`}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const img = e.currentTarget;
                  if (!img.src.endsWith(activeUnit.defaultLogoPath)) {
                    img.src = activeUnit.defaultLogoPath;
                  }
                }}
                className="w-10 h-10 rounded-lg bg-white object-contain p-0.5"
              />
              <div>
                <div className="text-sm font-bold">{(settings?.schoolName || activeUnit.defaultSchoolName).toUpperCase()}</div>
                <div className="text-[11px] text-white/80">KARTU TANDA PELAJAR · NPSN {settings?.npsn || activeUnit.defaultNpsn}</div>
              </div>
            </div>
            <div className="p-5 flex gap-4 items-center bg-white text-slate-900">
              <div className="w-20 h-24 rounded-lg bg-slate-100 border border-slate-300 flex items-center justify-center text-xs font-semibold text-slate-500 shrink-0">
                FOTO 3x4
              </div>
              <div className="space-y-1 text-xs">
                <div className="text-base font-bold text-brand">{printStudent.fullName}</div>
                <div>NIS / NISN: <span className="font-mono font-semibold">{printStudent.nis} / {printStudent.nisn}</span></div>
                <div>Kelas / {activeUnit.majorFieldLabel}: <span className="font-medium">{printStudent.className} · {printStudent.major}</span></div>
                <div>TTL: {printStudent.birthPlace}, {printStudent.birthDate}</div>
                <div>Alamat: {printStudent.address}</div>
              </div>
            </div>
            <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-between items-center text-[11px] text-slate-600">
              <span>Berlaku selama berstatus siswa aktif</span>
              <span className="font-semibold">Kepala Sekolah: {settings?.principalName || activeUnit.defaultPrincipalName}</span>
            </div>
          </div>
        )}
        {printStudent && printMode === 'biodata' && (
          <div className="space-y-4 text-sm text-slate-900">
            <div className="text-center border-b-2 border-brand pb-3">
              <div className="text-xs font-semibold text-slate-600">{settings?.letterheadText}</div>
              <h2 className="text-lg font-bold text-brand mt-1">BIODATA INDUK PESERTA DIDIK</h2>
            </div>
            <table className="w-full text-sm border-collapse">
              <tbody className="divide-y divide-slate-200">
                <tr><td className="py-2 w-48 text-slate-600">Nama Lengkap</td><td className="py-2 font-semibold">{printStudent.fullName}</td></tr>
                <tr><td className="py-2 text-slate-600">NIS / NISN</td><td className="py-2 font-mono">{printStudent.nis} / {printStudent.nisn}</td></tr>
                <tr><td className="py-2 text-slate-600">Jenis Kelamin</td><td className="py-2">{printStudent.gender}</td></tr>
                <tr><td className="py-2 text-slate-600">Tempat, Tanggal Lahir</td><td className="py-2">{printStudent.birthPlace}, {printStudent.birthDate}</td></tr>
                <tr><td className="py-2 text-slate-600">Agama</td><td className="py-2">{printStudent.religion}</td></tr>
                <tr><td className="py-2 text-slate-600">Kelas & Jurusan</td><td className="py-2">{printStudent.className} ({printStudent.major})</td></tr>
                <tr><td className="py-2 text-slate-600">Tahun Masuk / Status</td><td className="py-2">{printStudent.entryYear} · {printStudent.status}</td></tr>
                <tr><td className="py-2 text-slate-600">Alamat</td><td className="py-2">{printStudent.address}</td></tr>
                <tr><td className="py-2 text-slate-600">Nama Ayah / Ibu</td><td className="py-2">{printStudent.fatherName} / {printStudent.motherName}</td></tr>
                <tr><td className="py-2 text-slate-600">Pekerjaan & Kontak Ortu</td><td className="py-2">{printStudent.parentOccupation} · {printStudent.parentPhone}</td></tr>
                <tr><td className="py-2 text-slate-600">Riwayat Pendidikan</td><td className="py-2">{printStudent.educationHistory}</td></tr>
              </tbody>
            </table>
          </div>
        )}
      </PrintDocumentModal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Data Siswa?"
        message={`Apakah Anda yakin ingin menghapus data siswa "${deleteTarget?.fullName}"? Tindakan ini tidak dapat dibatalkan.`}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
