import React, { useMemo, useState } from 'react';
import { Plus, Search, Pencil, Trash2, Printer, Check, X, Download } from 'lucide-react';
import {
  Attendance, Employee, PayrollLeave, Schedule, SchoolSettings, UserProfile,
} from '../types/edusmart.ts';
import {
  createDocument, deleteDocument, generateSafeId, recordAuditLog, updateDocument,
} from '../lib/firebase.ts';
import { exportToExcelCSV, formatRupiah } from '../lib/exportUtils.ts';
import { ConfirmModal, PrintDocumentModal } from '../components/ToastAndModal.tsx';

const EMPTY_EMP: Omit<Employee, 'id' | 'schoolId' | 'createdBy' | 'createdAt'> = {
  nip: '',
  type: 'Guru',
  fullName: '',
  position: '',
  subjects: '',
  lastEducation: '',
  employmentStatus: 'PNS',
  phone: '',
  email: '',
  address: '',
  workHistory: '',
  baseSalary: 4500000,
  allowance: 1000000,
  leaveDaysRemaining: 12,
  status: 'Aktif',
  employeeUid: '',
};

export function EmployeesView({
  employees,
  schedules,
  attendance,
  payrollLeaves,
  settings,
  userProfile,
  canWrite,
  onRefresh,
  notify,
}: {
  employees: Employee[];
  schedules: Schedule[];
  attendance: Attendance[];
  payrollLeaves: PayrollLeave[];
  settings: SchoolSettings | null;
  userProfile: UserProfile;
  canWrite: boolean;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const [tab, setTab] = useState<'directory' | 'payroll' | 'leave'>('directory');
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('Semua');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState(EMPTY_EMP);
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);
  const [slipDoc, setSlipDoc] = useState<PayrollLeave | null>(null);

  // Leave modal
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveEmpId, setLeaveEmpId] = useState('');
  const [leaveStart, setLeaveStart] = useState('');
  const [leaveEnd, setLeaveEnd] = useState('');
  const [leaveReason, setLeaveReason] = useState('');

  const filtered = useMemo(() => {
    return employees.filter((e) => {
      const q = search.toLowerCase();
      const matchQ = !q || e.fullName.toLowerCase().includes(q) || e.nip.toLowerCase().includes(q) || e.position.toLowerCase().includes(q);
      const matchType = filterType === 'Semua' || e.type === filterType;
      return matchQ && matchType;
    });
  }, [employees, search, filterType]);

  const payrollList = payrollLeaves.filter((p) => p.docType === 'Gaji');
  const leaveList = payrollLeaves.filter((p) => p.docType === 'Cuti');

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.nip.trim() || !formData.fullName.trim()) {
      notify('error', 'NIP/NUPTK dan Nama Lengkap wajib diisi.');
      return;
    }
    try {
      if (editingId) {
        await updateDocument('employees', editingId, formData);
        await recordAuditLog(userProfile.displayName, userProfile.role, 'UPDATE', 'Guru & Pegawai', `Memperbarui pegawai ${formData.fullName}`);
        notify('success', 'Data guru/pegawai diperbarui.');
      } else {
        await createDocument('employees', generateSafeId('emp'), formData);
        await recordAuditLog(userProfile.displayName, userProfile.role, 'CREATE', 'Guru & Pegawai', `Menambahkan pegawai ${formData.fullName}`);
        notify('success', 'Pegawai baru berhasil ditambahkan.');
      }
      setFormOpen(false);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan pegawai.');
    }
  };

  const handleDeleteEmployee = async () => {
    if (!deleteTarget?.id) return;
    try {
      await deleteDocument('employees', deleteTarget.id);
      notify('success', 'Data pegawai dihapus.');
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menghapus.');
    }
  };

  const handleGeneratePayroll = async (emp: Employee) => {
    const period = new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
    const netSalary = (emp.baseSalary || 0) + (emp.allowance || 0);
    try {
      await createDocument('payroll_leaves', generateSafeId('pay'), {
        docType: 'Gaji',
        employeeId: emp.id || '',
        employeeName: emp.fullName,
        position: emp.position,
        period,
        baseSalary: emp.baseSalary || 0,
        allowance: emp.allowance || 0,
        deduction: 0,
        netSalary,
        leaveStart: '',
        leaveEnd: '',
        leaveReason: '',
        status: 'Dibayarkan',
      });
      await recordAuditLog(userProfile.displayName, userProfile.role, 'CREATE', 'Penggajian', `Menerbitkan slip gaji ${emp.fullName} (${period})`);
      notify('success', `Slip gaji ${emp.fullName} periode ${period} diterbitkan.`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menerbitkan slip gaji.');
    }
  };

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === leaveEmpId);
    if (!emp || !leaveStart || !leaveEnd) {
      notify('error', 'Lengkapi data pengajuan cuti.');
      return;
    }
    try {
      await createDocument('payroll_leaves', generateSafeId('cuti'), {
        docType: 'Cuti',
        employeeId: emp.id || '',
        employeeName: emp.fullName,
        position: emp.position,
        period: leaveStart.slice(0, 7),
        baseSalary: 0,
        allowance: 0,
        deduction: 0,
        netSalary: 0,
        leaveStart,
        leaveEnd,
        leaveReason,
        status: 'Menunggu',
      });
      notify('success', 'Pengajuan cuti berhasil dikirim.');
      setLeaveOpen(false);
      setLeaveReason('');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mengajukan cuti.');
    }
  };

  const handleLeaveStatus = async (docItem: PayrollLeave, status: 'Disetujui' | 'Ditolak') => {
    if (!docItem.id) return;
    try {
      await updateDocument('payroll_leaves', docItem.id, { status });
      notify('success', `Pengajuan cuti ${docItem.employeeName} ${status.toLowerCase()}.`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memperbarui status cuti.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          <button onClick={() => setTab('directory')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'directory' ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
            Data Guru & Pegawai ({employees.length})
          </button>
          <button onClick={() => setTab('payroll')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'payroll' ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
            Penggajian & Slip Gaji ({payrollList.length})
          </button>
          <button onClick={() => setTab('leave')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'leave' ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
            Data Cuti Pegawai ({leaveList.length})
          </button>
        </div>

        {tab === 'directory' && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => exportToExcelCSV('data_guru_pegawai.csv', ['NIP', 'Tipe', 'Nama', 'Jabatan', 'Mapel', 'Status Kepegawaian', 'HP', 'Gaji Pokok'], employees.map((e) => [e.nip, e.type, e.fullName, e.position, e.subjects, e.employmentStatus, e.phone, e.baseSalary]))}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
            >
              <Download className="w-3.5 h-3.5" /> Export Excel
            </button>
            {canWrite && (
              <button
                onClick={() => { setEditingId(null); setFormData(EMPTY_EMP); setFormOpen(true); }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-brand hover:bg-brand-hover text-white"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Pegawai
              </button>
            )}
          </div>
        )}
        {tab === 'leave' && canWrite && (
          <button
            onClick={() => { setLeaveEmpId(employees[0]?.id || ''); setLeaveOpen(true); }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-brand hover:bg-brand-hover text-white"
          >
            <Plus className="w-3.5 h-3.5" /> Ajukan Cuti
          </button>
        )}
      </div>

      {tab === 'directory' && (
        <>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama, NIP, jabatan..." className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </div>
            <select value={filterType} onChange={(e) => setFilterType(e.target.value)} className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="Semua">Semua Kategori</option>
              <option value="Guru">Guru</option>
              <option value="Tenaga Kependidikan">Tenaga Kependidikan</option>
            </select>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <th className="py-3 px-4">NIP / NUPTK</th>
                    <th className="py-3 px-4">Nama & Pendidikan</th>
                    <th className="py-3 px-4">Jabatan & Mapel</th>
                    <th className="py-3 px-4">Beban Mengajar / Hadir</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {filtered.map((emp) => {
                    const teachCount = schedules.filter((sc) => sc.teacherName === emp.fullName).length;
                    const attCount = attendance.filter((a) => a.targetType === 'Guru' && a.targetId === emp.id).length;
                    return (
                      <tr key={emp.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-mono text-xs tabular-nums">
                          <div>{emp.nip}</div>
                          <div className="text-slate-500">{emp.employmentStatus}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900 dark:text-white">{emp.fullName}</div>
                          <div className="text-xs text-slate-500">{emp.lastEducation} · {emp.phone}</div>
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <div className="font-medium">{emp.position}</div>
                          <div className="text-slate-500">{emp.subjects || emp.type}</div>
                        </td>
                        <td className="py-3 px-4 text-xs tabular-nums">
                          <div>{teachCount} sesi jadwal</div>
                          <div className="text-slate-500">{attCount} log absensi · Sisa cuti {emp.leaveDaysRemaining}h</div>
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          {emp.status}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            {canWrite && (
                              <>
                                <button onClick={() => handleGeneratePayroll(emp)} title="Terbitkan Gaji Bulan Ini" className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
                                  Bayar Gaji
                                </button>
                                <button
                                  onClick={() => {
                                    setEditingId(emp.id || null);
                                    setFormData({
                                      nip: emp.nip,
                                      type: emp.type,
                                      fullName: emp.fullName,
                                      position: emp.position,
                                      subjects: emp.subjects || '',
                                      lastEducation: emp.lastEducation || '',
                                      employmentStatus: emp.employmentStatus,
                                      phone: emp.phone || '',
                                      email: emp.email || '',
                                      address: emp.address || '',
                                      workHistory: emp.workHistory || '',
                                      baseSalary: emp.baseSalary || 0,
                                      allowance: emp.allowance || 0,
                                      leaveDaysRemaining: emp.leaveDaysRemaining ?? 12,
                                      status: emp.status,
                                      employeeUid: emp.employeeUid || '',
                                    });
                                    setFormOpen(true);
                                  }}
                                  className="p-1.5 text-slate-500 hover:text-blue-600"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button onClick={() => setDeleteTarget(emp)} className="p-1.5 text-slate-500 hover:text-red-600">
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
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
        </>
      )}

      {tab === 'payroll' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold">
                <th className="py-3 px-4">Nama Pegawai</th>
                <th className="py-3 px-4">Periode</th>
                <th className="py-3 px-4 text-right">Gaji Pokok</th>
                <th className="py-3 px-4 text-right">Tunjangan</th>
                <th className="py-3 px-4 text-right">Total Diterima</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Slip Gaji</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {payrollList.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 px-4">
                    <div className="font-medium">{p.employeeName}</div>
                    <div className="text-xs text-slate-500">{p.position}</div>
                  </td>
                  <td className="py-3 px-4 text-xs">{p.period}</td>
                  <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">{formatRupiah(p.baseSalary)}</td>
                  <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">{formatRupiah(p.allowance)}</td>
                  <td className="py-3 px-4 text-right font-mono font-semibold text-xs tabular-nums">{formatRupiah(p.netSalary)}</td>
                  <td className="py-3 px-4 text-xs font-medium text-emerald-700 dark:text-emerald-400">{p.status}</td>
                  <td className="py-3 px-4 text-right">
                    <button onClick={() => setSlipDoc(p)} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800">
                      <Printer className="w-3.5 h-3.5" /> Cetak Slip
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'leave' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold">
                <th className="py-3 px-4">Pegawai</th>
                <th className="py-3 px-4">Tanggal Cuti</th>
                <th className="py-3 px-4">Alasan</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Persetujuan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {leaveList.map((lv) => (
                <tr key={lv.id}>
                  <td className="py-3 px-4">
                    <div className="font-medium">{lv.employeeName}</div>
                    <div className="text-xs text-slate-500">{lv.position}</div>
                  </td>
                  <td className="py-3 px-4 text-xs font-mono tabular-nums">{lv.leaveStart} s/d {lv.leaveEnd}</td>
                  <td className="py-3 px-4 text-xs">{lv.leaveReason}</td>
                  <td className="py-3 px-4 text-xs font-medium">{lv.status}</td>
                  <td className="py-3 px-4 text-right">
                    {canWrite && lv.status === 'Menunggu' && (
                      <div className="inline-flex items-center gap-1.5">
                        <button onClick={() => handleLeaveStatus(lv, 'Disetujui')} className="p-1.5 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100"><Check className="w-3.5 h-3.5" /></button>
                        <button onClick={() => handleLeaveStatus(lv, 'Ditolak')} className="p-1.5 rounded bg-red-50 text-red-700 hover:bg-red-100"><X className="w-3.5 h-3.5" /></button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Employee Form Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full p-6 my-8">
            <h3 className="text-lg font-semibold mb-4">{editingId ? 'Edit Data Pegawai' : 'Tambah Guru / Tenaga Kependidikan'}</h3>
            <form onSubmit={handleSaveEmployee} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">NIP / NUPTK *</label>
                  <input required value={formData.nip} onChange={(e) => setFormData({ ...formData, nip: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Kategori</label>
                  <select value={formData.type} onChange={(e) => setFormData({ ...formData, type: e.target.value as Employee['type'] })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                    <option value="Guru">Guru</option>
                    <option value="Tenaga Kependidikan">Tenaga Kependidikan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Status Kepegawaian</label>
                  <select value={formData.employmentStatus} onChange={(e) => setFormData({ ...formData, employmentStatus: e.target.value as Employee['employmentStatus'] })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                    <option value="PNS">PNS</option>
                    <option value="PPPK">PPPK</option>
                    <option value="GTY">GTY</option>
                    <option value="GTT">GTT</option>
                    <option value="Tetap Yayasan">Tetap Yayasan</option>
                    <option value="Honorer">Honorer</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Nama Lengkap & Gelar *</label>
                  <input required value={formData.fullName} onChange={(e) => setFormData({ ...formData, fullName: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Jabatan *</label>
                  <input required value={formData.position} onChange={(e) => setFormData({ ...formData, position: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Mata Pelajaran / Bidang</label>
                  <input value={formData.subjects} onChange={(e) => setFormData({ ...formData, subjects: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Pendidikan Terakhir</label>
                  <input value={formData.lastEducation} onChange={(e) => setFormData({ ...formData, lastEducation: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">No. HP</label>
                  <input value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Email</label>
                  <input type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Gaji Pokok (IDR)</label>
                  <input type="number" min={0} value={formData.baseSalary} onChange={(e) => setFormData({ ...formData, baseSalary: Number(e.target.value) })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Tunjangan (IDR)</label>
                  <input type="number" min={0} value={formData.allowance} onChange={(e) => setFormData({ ...formData, allowance: Number(e.target.value) })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Riwayat Pekerjaan</label>
                <input value={formData.workHistory} onChange={(e) => setFormData({ ...formData, workHistory: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700">Batal</button>
                <button type="submit" className="px-4 py-2 text-sm font-medium rounded-lg bg-brand hover:bg-brand-hover text-white">Simpan</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Leave Modal */}
      {leaveOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6">
            <h3 className="text-lg font-semibold mb-4">Pengajuan Cuti Pegawai</h3>
            <form onSubmit={handleSubmitLeave} className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Pegawai</label>
                <select value={leaveEmpId} onChange={(e) => setLeaveEmpId(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                  {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.fullName}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Tanggal Mulai</label>
                  <input type="date" required value={leaveStart} onChange={(e) => setLeaveStart(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Tanggal Selesai</label>
                  <input type="date" required value={leaveEnd} onChange={(e) => setLeaveEnd(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Alasan Cuti</label>
                <textarea required rows={3} value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setLeaveOpen(false)} className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700">Batal</button>
                <button type="submit" className="px-4 py-2 text-sm font-medium rounded-lg bg-brand hover:bg-brand-hover text-white">Kirim Pengajuan</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Print Slip Gaji */}
      <PrintDocumentModal open={Boolean(slipDoc)} title="Cetak Slip Gaji Pegawai" onClose={() => setSlipDoc(null)}>
        {slipDoc && (
          <div className="space-y-4 text-sm text-slate-900">
            <div className="border-b-2 border-brand pb-3 text-center">
              <div className="text-xs text-slate-600">{settings?.letterheadText}</div>
              <h2 className="text-lg font-bold text-brand mt-1">SLIP GAJI PEGAWAI · {slipDoc.period.toUpperCase()}</h2>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>Nama: <span className="font-semibold">{slipDoc.employeeName}</span></div>
              <div>Jabatan: <span className="font-semibold">{slipDoc.position}</span></div>
            </div>
            <table className="w-full border border-slate-300 text-sm">
              <tbody>
                <tr className="border-b border-slate-200"><td className="p-2.5">Gaji Pokok</td><td className="p-2.5 text-right font-mono">{formatRupiah(slipDoc.baseSalary)}</td></tr>
                <tr className="border-b border-slate-200"><td className="p-2.5">Tunjangan Jabatan & Fungsional</td><td className="p-2.5 text-right font-mono">{formatRupiah(slipDoc.allowance)}</td></tr>
                <tr className="border-b border-slate-200"><td className="p-2.5">Potongan</td><td className="p-2.5 text-right font-mono">-{formatRupiah(slipDoc.deduction)}</td></tr>
                <tr className="bg-slate-50 font-bold"><td className="p-2.5">Total Gaji Bersih (Take Home Pay)</td><td className="p-2.5 text-right font-mono text-brand">{formatRupiah(slipDoc.netSalary)}</td></tr>
              </tbody>
            </table>
            <div className="text-right text-xs pt-6">
              Bendahara Sekolah · {settings?.schoolName}
            </div>
          </div>
        )}
      </PrintDocumentModal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Data Pegawai?"
        message={`Yakin ingin menghapus data "${deleteTarget?.fullName}"?`}
        onConfirm={handleDeleteEmployee}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
