import React, { useMemo, useState } from 'react';
import { Plus, Printer, Download, CreditCard, Receipt } from 'lucide-react';
import { FinanceRecord, SchoolClass, SchoolSettings, Student, UserProfile } from '../types/edusmart.ts';
import { createDocument, generateSafeId, recordAuditLog, updateDocument } from '../lib/firebase.ts';
import { exportToExcelCSV, formatRupiah } from '../lib/exportUtils.ts';
import { PrintDocumentModal } from '../components/ToastAndModal.tsx';

export function FinanceView({
  financeRecords,
  students,
  classes,
  settings,
  userProfile,
  canWrite,
  onRefresh,
  notify,
}: {
  financeRecords: FinanceRecord[];
  students: Student[];
  classes: SchoolClass[];
  settings: SchoolSettings | null;
  userProfile: UserProfile;
  canWrite: boolean;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const [tab, setTab] = useState<'all' | 'Tagihan' | 'Pemasukan' | 'Pengeluaran' | 'Tunggakan'>('all');
  const [recordType, setRecordType] = useState<FinanceRecord['recordType']>('Tagihan');
  const [category, setCategory] = useState('SPP');
  const [title, setTitle] = useState('');
  const [studentId, setStudentId] = useState('');
  const [amount, setAmount] = useState(650000);
  const [dueDate, setDueDate] = useState('2026-12-10');
  const [paymentMethod, setPaymentMethod] = useState('Virtual Account BNI');

  // Auto bill modal
  const [autoBillClass, setAutoBillClass] = useState('');
  const [autoBillTitle, setAutoBillTitle] = useState('SPP Bulan Desember 2026');

  // Payment installment modal
  const [payModal, setPayModal] = useState<FinanceRecord | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [receiptDoc, setReceiptDoc] = useState<FinanceRecord | null>(null);

  const summary = useMemo(() => {
    const pemasukan = financeRecords
      .filter((f) => f.recordType === 'Tagihan' || f.recordType === 'Pemasukan')
      .reduce((s, f) => s + (f.paidAmount || 0), 0);
    const pengeluaran = financeRecords
      .filter((f) => f.recordType === 'Pengeluaran')
      .reduce((s, f) => s + (f.amount || 0), 0);
    const tunggakan = financeRecords
      .filter((f) => f.recordType === 'Tagihan' && f.status !== 'Lunas')
      .reduce((s, f) => s + Math.max(0, (f.amount || 0) - (f.paidAmount || 0)), 0);
    return { pemasukan, pengeluaran, saldoKas: pemasukan - pengeluaran, tunggakan };
  }, [financeRecords]);

  const filtered = useMemo(() => {
    if (tab === 'all') return financeRecords;
    if (tab === 'Tunggakan') return financeRecords.filter((f) => f.recordType === 'Tagihan' && f.status !== 'Lunas');
    return financeRecords.filter((f) => f.recordType === tab);
  }, [financeRecords, tab]);

  const handleAddRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === studentId);
    const isCash = recordType === 'Pemasukan' || recordType === 'Pengeluaran';
    const today = new Date().toISOString().slice(0, 10);
    try {
      await createDocument('finance_records', generateSafeId('fin'), {
        recordType,
        category,
        title: title.trim() || `${category} - ${stu?.fullName || 'Umum'}`,
        studentId: stu?.id || '',
        studentName: stu?.fullName || 'Transaksi Sekolah',
        className: stu?.className || 'Umum',
        amount: Number(amount),
        paidAmount: isCash ? Number(amount) : 0,
        status: isCash ? 'Tercatat' : 'Belum Lunas',
        dueDate,
        paymentDate: isCash ? today : '',
        paymentMethod: isCash ? paymentMethod : '',
        receiptNo: isCash ? `KAS/${Date.now().toString().slice(-6)}` : '',
        parentUid: stu?.parentUid || '',
        studentUid: stu?.studentUid || '',
      });
      await recordAuditLog(userProfile.displayName, userProfile.role, 'CREATE', 'Keuangan', `Mencatat ${recordType} ${category} (${formatRupiah(amount)})`);
      setTitle('');
      notify('success', `${recordType} berhasil dicatat.`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
    }
  };

  const handleAutoGenerateBills = async () => {
    const clsName = autoBillClass || classes[0]?.name;
    const targets = students.filter((s) => s.status === 'Aktif' && (!clsName || s.className === clsName));
    if (targets.length === 0) {
      notify('info', 'Tidak ada siswa aktif pada kelas terpilih.');
      return;
    }
    const fee = settings?.monthlyTuitionFee || 650000;
    try {
      for (const st of targets) {
        await createDocument('finance_records', generateSafeId('fin'), {
          recordType: 'Tagihan',
          category: 'SPP',
          title: autoBillTitle,
          studentId: st.id || '',
          studentName: st.fullName,
          className: st.className,
          amount: fee,
          paidAmount: 0,
          status: 'Belum Lunas',
          dueDate,
          paymentDate: '',
          paymentMethod: '',
          receiptNo: '',
          parentUid: st.parentUid || '',
          studentUid: st.studentUid || '',
        });
      }
      notify('success', `${targets.length} tagihan SPP otomatis berhasil dibuat.`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal membuat tagihan otomatis.');
    }
  };

  const handlePayInstallment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModal?.id || payAmount <= 0) return;
    const newPaid = Math.min(payModal.amount, (payModal.paidAmount || 0) + Number(payAmount));
    const newStatus = newPaid >= payModal.amount ? 'Lunas' : 'Cicilan';
    const today = new Date().toISOString().slice(0, 10);
    const receiptNo = payModal.receiptNo || `KW/${today.replace(/-/g, '')}/${Date.now().toString().slice(-4)}`;
    try {
      await updateDocument('finance_records', payModal.id, {
        paidAmount: newPaid,
        status: newStatus,
        paymentDate: today,
        paymentMethod,
        receiptNo,
      });
      await recordAuditLog(userProfile.displayName, userProfile.role, 'PAYMENT', 'Keuangan', `Pembayaran ${payModal.studentName} sebesar ${formatRupiah(payAmount)} (${newStatus})`);
      notify('success', `Pembayaran ${formatRupiah(payAmount)} berhasil (${newStatus}).`);
      setPayModal(null);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memproses pembayaran.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Kas Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Pemasukan & SPP</div>
          <div className="text-xl font-bold text-emerald-600 font-mono tabular-nums mt-1">{formatRupiah(summary.pemasukan)}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Pengeluaran Kas</div>
          <div className="text-xl font-bold text-red-600 font-mono tabular-nums mt-1">{formatRupiah(summary.pengeluaran)}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Saldo Kas Sekolah</div>
          <div className="text-xl font-bold text-brand dark:text-white font-mono tabular-nums mt-1">{formatRupiah(summary.saldoKas)}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Tunggakan Siswa</div>
          <div className="text-xl font-bold text-amber-600 font-mono tabular-nums mt-1">{formatRupiah(summary.tunggakan)}</div>
        </div>
      </div>

      {/* Filter Tabs + Auto Bill */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap p-1 bg-slate-100 dark:bg-slate-800 rounded-lg gap-1">
          {(['all', 'Tagihan', 'Tunggakan', 'Pemasukan', 'Pengeluaran'] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === t ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
              {t === 'all' ? 'Semua Transaksi' : t}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canWrite && (
            <>
              <select value={autoBillClass} onChange={(e) => setAutoBillClass(e.target.value)} className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="">Semua Kelas Aktif</option>
                {classes.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
              <input value={autoBillTitle} onChange={(e) => setAutoBillTitle(e.target.value)} className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 w-44" />
              <button onClick={handleAutoGenerateBills} className="px-3 py-1.5 text-xs font-medium rounded-lg bg-brand hover:bg-brand-hover text-white">
                Generate Tagihan SPP
              </button>
            </>
          )}
          <button
            onClick={() => exportToExcelCSV('laporan_keuangan_sekolah.csv', ['Tipe', 'Kategori', 'Judul', 'Siswa/Pihak', 'Nominal', 'Terbayar', 'Status', 'Tanggal Bayar', 'No Kwitansi'], filtered.map((f) => [f.recordType, f.category, f.title, f.studentName, f.amount, f.paidAmount, f.status, f.paymentDate, f.receiptNo]))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
          >
            <Download className="w-3.5 h-3.5" /> Export Kas Excel
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {canWrite && (
          <form onSubmit={handleAddRecord} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 h-fit">
            <h3 className="text-sm font-semibold">Catat Tagihan / Pemasukan / Pengeluaran</h3>
            <div className="grid grid-cols-2 gap-2">
              <select value={recordType} onChange={(e) => setRecordType(e.target.value as FinanceRecord['recordType'])} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="Tagihan">Tagihan Siswa</option>
                <option value="Pemasukan">Pemasukan Kas</option>
                <option value="Pengeluaran">Pengeluaran Kas</option>
              </select>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="SPP">SPP</option>
                <option value="Uang Pendaftaran">Uang Pendaftaran</option>
                <option value="Uang Gedung">Uang Gedung</option>
                <option value="Uang Kegiatan">Uang Kegiatan</option>
                <option value="Dana Lainnya">Dana Lainnya</option>
                <option value="Gaji Pegawai">Gaji Pegawai</option>
                <option value="Operasional">Operasional Sekolah</option>
                <option value="Perlengkapan">Pembelian Perlengkapan</option>
                <option value="Pemeliharaan">Pemeliharaan Fasilitas</option>
              </select>
            </div>
            <input required placeholder="Keterangan Transaksi / Tagihan" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            {recordType === 'Tagihan' && (
              <select value={studentId} onChange={(e) => setStudentId(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="">-- Pilih Siswa --</option>
                {students.map((s) => <option key={s.id} value={s.id}>{s.fullName} ({s.className})</option>)}
              </select>
            )}
            <div className="grid grid-cols-2 gap-2">
              <input type="number" min={0} required placeholder="Nominal (Rp)" value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono" />
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            </div>
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="Tunai Loket TU">Tunai Loket Tata Usaha</option>
              <option value="Virtual Account BNI">Payment Gateway — Virtual Account BNI</option>
              <option value="QRIS Sekolah">Payment Gateway — QRIS Sekolah</option>
              <option value="Transfer Bank">Transfer Bank</option>
            </select>
            <button type="submit" className="w-full py-2 bg-brand hover:bg-brand-hover text-white text-sm font-medium rounded-lg inline-flex items-center justify-center gap-1.5">
              <Plus className="w-4 h-4" /> Simpan Transaksi
            </button>
          </form>
        )}

        <div className={`${canWrite ? 'lg:col-span-2' : 'lg:col-span-3'} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold">
                  <th className="py-3 px-4">Keterangan</th>
                  <th className="py-3 px-4">Siswa / Pihak</th>
                  <th className="py-3 px-4 text-right">Tagihan / Nominal</th>
                  <th className="py-3 px-4 text-right">Terbayar</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filtered.map((f) => (
                  <tr key={f.id}>
                    <td className="py-3 px-4">
                      <div className="font-medium">{f.title}</div>
                      <div className="text-xs text-slate-500">{f.recordType} · {f.category}</div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div>{f.studentName}</div>
                      <div className="text-slate-500">{f.className}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">{formatRupiah(f.amount)}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">{formatRupiah(f.paidAmount)}</td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      <span className={f.status === 'Lunas' || f.status === 'Tercatat' ? 'text-emerald-600' : f.status === 'Cicilan' ? 'text-amber-600' : 'text-red-600'}>
                        {f.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        {canWrite && f.recordType === 'Tagihan' && f.status !== 'Lunas' && (
                          <button
                            onClick={() => {
                              setPayModal(f);
                              setPayAmount(Math.max(0, f.amount - (f.paidAmount || 0)));
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded bg-brand hover:bg-brand-hover text-white"
                          >
                            <CreditCard className="w-3 h-3" /> Bayar
                          </button>
                        )}
                        {f.paidAmount > 0 && (
                          <button
                            onClick={() => setReceiptDoc(f)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700"
                          >
                            <Receipt className="w-3 h-3" /> Kwitansi
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal Pembayaran / Cicilan */}
      {payModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-semibold">Pembayaran & Cicilan Tagihan</h3>
            <div className="text-xs text-slate-600 dark:text-slate-400">
              {payModal.studentName} · {payModal.title}<br />
              Sisa Tagihan: <span className="font-mono font-bold text-slate-900 dark:text-white">{formatRupiah(payModal.amount - (payModal.paidAmount || 0))}</span>
            </div>
            <form onSubmit={handlePayInstallment} className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Nominal Bayar (bisa cicilan sebagian)</label>
                <input type="number" min={1000} max={payModal.amount - (payModal.paidAmount || 0)} value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono" required />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Metode Pembayaran</label>
                <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                  <option value="Tunai Loket TU">Tunai Loket TU</option>
                  <option value="Virtual Account BNI">Virtual Account (Payment Gateway)</option>
                  <option value="QRIS Sekolah">QRIS (Payment Gateway)</option>
                  <option value="Transfer Bank">Transfer Bank</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPayModal(null)} className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700">Batal</button>
                <button type="submit" className="px-4 py-2 text-sm font-medium rounded-lg bg-brand hover:bg-brand-hover text-white">Konfirmasi Pembayaran</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Print Kwitansi */}
      <PrintDocumentModal open={Boolean(receiptDoc)} title="Cetak Kwitansi / Bukti Pembayaran" onClose={() => setReceiptDoc(null)}>
        {receiptDoc && (
          <div className="space-y-4 text-sm text-slate-900 border border-slate-300 p-6 rounded-lg">
            <div className="flex justify-between items-start border-b-2 border-brand pb-3">
              <div>
                <div className="font-bold text-base text-brand">{settings?.schoolName}</div>
                <div className="text-xs text-slate-600">{settings?.address}</div>
              </div>
              <div className="text-right">
                <div className="font-bold text-brand">KWITANSI PEMBAYARAN</div>
                <div className="font-mono text-xs">No: {receiptDoc.receiptNo || 'KW-RESMI'}</div>
              </div>
            </div>
            <div className="space-y-2 text-xs">
              <div>Telah diterima dari: <span className="font-semibold">{receiptDoc.studentName} ({receiptDoc.className})</span></div>
              <div>Untuk pembayaran: <span className="font-semibold">{receiptDoc.title} ({receiptDoc.category})</span></div>
              <div>Metode Pembayaran: <span className="font-semibold">{receiptDoc.paymentMethod || 'Tunai'}</span> · Tanggal: {receiptDoc.paymentDate || '-'}</div>
              <div className="pt-2 text-base font-bold font-mono text-brand">
                Jumlah Dibayar: {formatRupiah(receiptDoc.paidAmount)} ({receiptDoc.status})
              </div>
            </div>
            <div className="flex justify-end pt-6 text-xs">
              <div className="text-center">
                <div>Bendahara Sekolah</div>
                <div className="mt-10 font-semibold border-t border-slate-400 pt-1">{userProfile.displayName}</div>
              </div>
            </div>
          </div>
        )}
      </PrintDocumentModal>
    </div>
  );
}
