import React, { useState } from 'react';
import { Plus, RotateCcw, IdCard, Trash2, Download } from 'lucide-react';
import { Book, BookLoan, InventoryItem, SchoolSettings, Student, UserProfile } from '../types/edusmart.ts';
import { createDocument, deleteDocument, generateSafeId, updateDocument } from '../lib/firebase.ts';
import { exportToExcelCSV, formatRupiah } from '../lib/exportUtils.ts';
import { PrintDocumentModal } from '../components/ToastAndModal.tsx';

export function LibraryView({
  books,
  loans,
  students,
  settings,
  canWrite,
  onRefresh,
  notify,
}: {
  books: Book[];
  loans: BookLoan[];
  students: Student[];
  settings: SchoolSettings | null;
  canWrite: boolean;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const [tab, setTab] = useState<'books' | 'loans'>('books');
  const [isbn, setIsbn] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Pelajaran');
  const [author, setAuthor] = useState('');
  const [publisher, setPublisher] = useState('');
  const [year, setYear] = useState(2025);
  const [stock, setStock] = useState(10);
  const [shelfCode, setShelfCode] = useState('RAK-A1');

  const [loanBookId, setLoanBookId] = useState('');
  const [loanMemberId, setLoanMemberId] = useState('');
  const [cardStudent, setCardStudent] = useState<Student | null>(null);

  const handleAddBook = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createDocument('books', generateSafeId('book'), {
        isbn, title, category, author, publisher, year: Number(year), stock: Number(stock), availableStock: Number(stock), shelfCode,
      });
      setIsbn(''); setTitle(''); setAuthor('');
      notify('success', 'Buku baru ditambahkan ke katalog.');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menambah buku.');
    }
  };

  const handleBorrow = async (e: React.FormEvent) => {
    e.preventDefault();
    const book = books.find((b) => b.id === loanBookId) || books[0];
    const stu = students.find((s) => s.id === loanMemberId) || students[0];
    if (!book?.id || !stu) return;
    if (book.availableStock <= 0) {
      notify('error', 'Stok buku tersedia habis.');
      return;
    }
    const today = new Date();
    const due = new Date(today.getTime() + 7 * 86400000);
    try {
      await createDocument('book_loans', generateSafeId('loan'), {
        bookId: book.id,
        bookTitle: book.title,
        memberId: stu.id || '',
        memberName: stu.fullName,
        memberClass: stu.className,
        loanDate: today.toISOString().slice(0, 10),
        dueDate: due.toISOString().slice(0, 10),
        returnDate: '',
        fineAmount: 0,
        status: 'Dipinjam',
      });
      await updateDocument('books', book.id, { availableStock: book.availableStock - 1 });
      notify('success', `Peminjaman buku "${book.title}" oleh ${stu.fullName} dicatat.`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mencatat peminjaman.');
    }
  };

  const handleReturn = async (loan: BookLoan) => {
    if (!loan.id) return;
    const todayStr = new Date().toISOString().slice(0, 10);
    const lateDays = Math.max(0, Math.floor((Date.now() - new Date(loan.dueDate).getTime()) / 86400000));
    const fine = lateDays * 2000;
    try {
      await updateDocument('book_loans', loan.id, { returnDate: todayStr, fineAmount: fine, status: 'Dikembalikan' });
      const b = books.find((x) => x.id === loan.bookId);
      if (b?.id) {
        await updateDocument('books', b.id, { availableStock: Math.min(b.stock, b.availableStock + 1) });
      }
      notify('success', fine > 0 ? `Buku dikembalikan. Denda keterlambatan: ${formatRupiah(fine)}.` : 'Buku berhasil dikembalikan tepat waktu.');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memproses pengembalian.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          <button onClick={() => setTab('books')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'books' ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
            Katalog Buku ({books.length})
          </button>
          <button onClick={() => setTab('loans')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'loans' ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
            Peminjaman & Denda ({loans.length})
          </button>
        </div>
        {students[0] && (
          <button onClick={() => setCardStudent(students[0])} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700">
            <IdCard className="w-3.5 h-3.5" /> Cetak Kartu Anggota Perpustakaan
          </button>
        )}
      </div>

      {tab === 'books' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {canWrite && (
            <form onSubmit={handleAddBook} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 h-fit">
              <h3 className="text-sm font-semibold">Tambah Koleksi Buku</h3>
              <input required placeholder="ISBN" value={isbn} onChange={(e) => setIsbn(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              <input required placeholder="Judul Buku" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              <div className="grid grid-cols-2 gap-2">
                <input required placeholder="Penulis" value={author} onChange={(e) => setAuthor(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                <input placeholder="Penerbit" value={publisher} onChange={(e) => setPublisher(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input placeholder="Kategori" value={category} onChange={(e) => setCategory(e.target.value)} className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                <input type="number" placeholder="Tahun" value={year} onChange={(e) => setYear(Number(e.target.value))} className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                <input type="number" placeholder="Stok" value={stock} onChange={(e) => setStock(Number(e.target.value))} className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              </div>
              <input placeholder="Kode Rak" value={shelfCode} onChange={(e) => setShelfCode(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              <button type="submit" className="w-full py-2 bg-brand hover:bg-brand-hover text-white text-sm font-medium rounded-lg">Simpan Buku</button>
            </form>
          )}
          <div className={`${canWrite ? 'lg:col-span-2' : 'lg:col-span-3'} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden`}>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold">
                  <th className="py-3 px-4">ISBN & Rak</th>
                  <th className="py-3 px-4">Judul & Penulis</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4 text-right">Tersedia / Total</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {books.map((b) => (
                  <tr key={b.id}>
                    <td className="py-3 px-4 font-mono text-xs"><div>{b.isbn}</div><div className="text-slate-500">{b.shelfCode}</div></td>
                    <td className="py-3 px-4"><div className="font-medium">{b.title}</div><div className="text-xs text-slate-500">{b.author} · {b.publisher} ({b.year})</div></td>
                    <td className="py-3 px-4 text-xs">{b.category}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">{b.availableStock} / {b.stock}</td>
                    <td className="py-3 px-4 text-right">
                      {canWrite && b.id && <button onClick={() => deleteDocument('books', b.id!).then(onRefresh)} className="p-1.5 text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'loans' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {canWrite && (
            <form onSubmit={handleBorrow} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 h-fit">
              <h3 className="text-sm font-semibold">Catat Peminjaman Buku (Durasi 7 Hari)</h3>
              <select value={loanBookId} onChange={(e) => setLoanBookId(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="">-- Pilih Buku --</option>
                {books.map((b) => <option key={b.id} value={b.id}>{b.title} (Sisa {b.availableStock})</option>)}
              </select>
              <select value={loanMemberId} onChange={(e) => setLoanMemberId(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="">-- Pilih Anggota Siswa --</option>
                {students.map((s) => <option key={s.id} value={s.id}>{s.fullName} ({s.className})</option>)}
              </select>
              <button type="submit" className="w-full py-2 bg-brand hover:bg-brand-hover text-white text-sm font-medium rounded-lg">Pinjam Buku</button>
            </form>
          )}
          <div className={`${canWrite ? 'lg:col-span-2' : 'lg:col-span-3'} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden`}>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold">
                  <th className="py-3 px-4">Peminjam</th>
                  <th className="py-3 px-4">Buku</th>
                  <th className="py-3 px-4">Pinjam / Tempo</th>
                  <th className="py-3 px-4">Status & Denda</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {loans.map((l) => (
                  <tr key={l.id}>
                    <td className="py-3 px-4"><div className="font-medium">{l.memberName}</div><div className="text-xs text-slate-500">{l.memberClass}</div></td>
                    <td className="py-3 px-4 text-xs font-medium">{l.bookTitle}</td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums">{l.loanDate} · Tempo {l.dueDate}</td>
                    <td className="py-3 px-4 text-xs">
                      <span className={l.status === 'Dikembalikan' ? 'text-emerald-600 font-semibold' : 'text-amber-600 font-semibold'}>{l.status}</span>
                      {l.fineAmount > 0 && <div className="text-red-600 font-mono">Denda: {formatRupiah(l.fineAmount)}</div>}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {canWrite && l.status !== 'Dikembalikan' && (
                        <button onClick={() => handleReturn(l)} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded bg-brand hover:bg-brand-hover text-white">
                          <RotateCcw className="w-3 h-3" /> Kembalikan
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <PrintDocumentModal open={Boolean(cardStudent)} title="Cetak Kartu Anggota Perpustakaan" onClose={() => setCardStudent(null)}>
        {cardStudent && (
          <div className="max-w-md mx-auto border-2 border-brand rounded-xl p-5 bg-white text-slate-900 space-y-2">
            <div className="font-bold text-brand text-sm border-b pb-2">KARTU ANGGOTA PERPUSTAKAAN · {settings?.schoolName}</div>
            <div className="text-base font-bold pt-1">{cardStudent.fullName}</div>
            <div className="text-xs font-mono">ID Anggota: LIB-{cardStudent.nis} · Kelas: {cardStudent.className}</div>
            <div className="text-[11px] text-slate-500 pt-3">Maksimal peminjaman 3 buku selama 7 hari kalender.</div>
          </div>
        )}
      </PrintDocumentModal>
    </div>
  );
}

export function InventoryView({
  inventory,
  userProfile,
  canWrite,
  onRefresh,
  notify,
}: {
  inventory: InventoryItem[];
  userProfile: UserProfile;
  canWrite: boolean;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Elektronik & IT');
  const [quantity, setQuantity] = useState(1);
  const [condition, setCondition] = useState<InventoryItem['condition']>('Baik');
  const [location, setLocation] = useState('');
  const [purchaseYear, setPurchaseYear] = useState(2026);
  const [assetValue, setAssetValue] = useState(5000000);
  const [maintenanceHistory, setMaintenanceHistory] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createDocument('inventory', generateSafeId('inv'), {
        code: code.toUpperCase(), name, category, quantity: Number(quantity), condition, location,
        purchaseYear: Number(purchaseYear), assetValue: Number(assetValue), maintenanceHistory,
      });
      setCode(''); setName(''); setLocation(''); setMaintenanceHistory('');
      notify('success', 'Aset inventaris berhasil ditambahkan.');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menambah inventaris.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <button
          onClick={() => exportToExcelCSV('laporan_inventaris_sekolah.csv', ['Kode', 'Nama Barang', 'Kategori', 'Jumlah', 'Kondisi', 'Lokasi', 'Tahun', 'Nilai Aset', 'Pemeliharaan'], inventory.map((i) => [i.code, i.name, i.category, i.quantity, i.condition, i.location, i.purchaseYear, i.assetValue, i.maintenanceHistory]))}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
        >
          <Download className="w-3.5 h-3.5" /> Export Laporan Inventaris
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {canWrite && (
          <form onSubmit={handleAdd} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 h-fit">
            <h3 className="text-sm font-semibold">Tambah Aset & Fasilitas</h3>
            <input required placeholder="Kode Inventaris (AST-001)" value={code} onChange={(e) => setCode(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            <input required placeholder="Nama Barang / Aset" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Kategori" value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              <select value={condition} onChange={(e) => setCondition(e.target.value as InventoryItem['condition'])} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="Baik">Baik</option>
                <option value="Rusak Ringan">Rusak Ringan</option>
                <option value="Rusak Berat">Rusak Berat</option>
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input type="number" placeholder="Jml" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              <input type="number" placeholder="Tahun" value={purchaseYear} onChange={(e) => setPurchaseYear(Number(e.target.value))} className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
              <input type="number" placeholder="Nilai Rp" value={assetValue} onChange={(e) => setAssetValue(Number(e.target.value))} className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            </div>
            <input required placeholder="Lokasi Barang" value={location} onChange={(e) => setLocation(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            <input placeholder="Riwayat Pemeliharaan" value={maintenanceHistory} onChange={(e) => setMaintenanceHistory(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            <button type="submit" className="w-full py-2 bg-brand hover:bg-brand-hover text-white text-sm font-medium rounded-lg inline-flex items-center justify-center gap-1.5">
              <Plus className="w-4 h-4" /> Simpan Inventaris
            </button>
          </form>
        )}

        <div className={`${canWrite ? 'lg:col-span-2' : 'lg:col-span-3'} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden`}>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold">
                <th className="py-3 px-4">Kode</th>
                <th className="py-3 px-4">Barang & Lokasi</th>
                <th className="py-3 px-4">Kondisi</th>
                <th className="py-3 px-4 text-right">Qty & Nilai Aset</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {inventory.map((inv) => (
                <tr key={inv.id}>
                  <td className="py-3 px-4 font-mono text-xs">{inv.code}</td>
                  <td className="py-3 px-4">
                    <div className="font-medium">{inv.name}</div>
                    <div className="text-xs text-slate-500">{inv.category} · {inv.location}</div>
                    {inv.maintenanceHistory && <div className="text-[11px] text-slate-500 mt-0.5">Pemeliharaan: {inv.maintenanceHistory}</div>}
                  </td>
                  <td className="py-3 px-4 text-xs font-medium">
                    <span className={inv.condition === 'Baik' ? 'text-emerald-600' : inv.condition === 'Rusak Ringan' ? 'text-amber-600' : 'text-red-600'}>
                      {inv.condition}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                    <div>{inv.quantity} unit ({inv.purchaseYear})</div>
                    <div className="font-semibold">{formatRupiah(inv.assetValue)}</div>
                  </td>
                  <td className="py-3 px-4 text-right">
                    {canWrite && inv.id && <button onClick={() => deleteDocument('inventory', inv.id!).then(onRefresh)} className="p-1.5 text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
