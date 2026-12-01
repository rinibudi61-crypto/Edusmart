import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  PieChart, Pie, Cell, Legend,
} from 'recharts';
import {
  Users, UserCheck, School, ClipboardCheck, Wallet, AlertCircle, Calendar, Megaphone,
  ArrowUpRight, ArrowLeftRight, TrendingUp, TrendingDown, Minus,
  CalendarRange, RefreshCw, AlertTriangle, BookOpen, Boxes, CheckCircle2, Settings,
} from 'lucide-react';
import {
  AcademicYear, Announcement, Attendance, Book, Employee, FinanceRecord, HelpFaq, InventoryItem,
  ModuleKey, ROLE_LABELS, SchoolClass, SchoolSettings, Student, UserProfile, UserRole,
} from '../types/edusmart.ts';
import { formatRupiah } from '../lib/exportUtils.ts';
import { BrandThemeId, getBrandThemePreset } from '../lib/themes.ts';
import {
  buildTimeSeriesTrend,
  computeAcademicYearComparison,
  DashboardLiveData,
  DateRangePreset,
  extractIsoDateFromUnknown,
  fetchDashboardLiveSnapshot,
  formatIndonesianDate,
  getPreviousAcademicYearLabel,
  isDateInRange,
  resolvePresetDateRange,
  toLocalDateString,
} from '../lib/dashboardAnalytics.ts';
import { computeStockAlerts } from '../lib/stockAlerts.ts';
import { HelpFaqPanel } from '../components/HelpFaqPanel.tsx';

const PRESET_OPTIONS: { id: DateRangePreset; label: string }[] = [
  { id: 'this_month', label: 'Bulan Ini' },
  { id: 'last_30_days', label: '30 Hari Terakhir' },
  { id: 'academic_year', label: 'Tahun Ajaran Ini' },
  { id: 'all', label: 'Semua Periode' },
  { id: 'custom', label: 'Rentang Kustom' },
];

export function DashboardView({
  activeRole,
  userProfile,
  allowedModules,
  settings,
  academicYears = [],
  students,
  employees,
  classes,
  attendance,
  financeRecords,
  announcements,
  books = [],
  inventory = [],
  helpFaqs = [],
  onNavigate,
  onSeedData,
  onRefreshHelpFaqs,
  seeding,
  brandTheme = 'navy',
  notify,
}: {
  activeRole: UserRole;
  userProfile?: UserProfile | null;
  allowedModules?: ModuleKey[];
  settings: SchoolSettings | null;
  academicYears?: AcademicYear[];
  students: Student[];
  employees: Employee[];
  classes: SchoolClass[];
  attendance: Attendance[];
  financeRecords: FinanceRecord[];
  announcements: Announcement[];
  books?: Book[];
  inventory?: InventoryItem[];
  helpFaqs?: HelpFaq[];
  onNavigate: (mod: ModuleKey) => void;
  onSeedData: () => void;
  onRefreshHelpFaqs?: () => Promise<void>;
  seeding: boolean;
  brandTheme?: BrandThemeId;
  notify?: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const activePreset = getBrandThemePreset(brandTheme);

  const [liveData, setLiveData] = useState<DashboardLiveData>({
    students,
    employees,
    classes,
    academicYears,
    attendance,
    financeRecords,
    announcements,
    books,
    inventory,
  });

  useEffect(() => {
    setLiveData({
      students,
      employees,
      classes,
      academicYears,
      attendance,
      financeRecords,
      announcements,
      books,
      inventory,
    });
  }, [students, employees, classes, academicYears, attendance, financeRecords, announcements, books, inventory]);

  const now = new Date();
  const defaultCustomStart = toLocalDateString(new Date(now.getFullYear(), now.getMonth(), 1));
  const defaultCustomEnd = toLocalDateString(now);

  const [preset, setPreset] = useState<DateRangePreset>('academic_year');
  const [customStartInput, setCustomStartInput] = useState(defaultCustomStart);
  const [customEndInput, setCustomEndInput] = useState(defaultCustomEnd);
  const [appliedCustomRange, setAppliedCustomRange] = useState({
    start: defaultCustomStart,
    end: defaultCustomEnd,
  });
  const [syncingFirestore, setSyncingFirestore] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const [rangeError, setRangeError] = useState('');
  const [compCurrentYear, setCompCurrentYear] = useState('');
  const [compPreviousYear, setCompPreviousYear] = useState('');
  const [compChartMetric, setCompChartMetric] = useState<'revenue' | 'attendance'>('revenue');

  const syncFromFirestore = useCallback(async () => {
    if (!userProfile) return;
    setSyncingFirestore(true);
    try {
      const fresh = await fetchDashboardLiveSnapshot(userProfile);
      setLiveData(fresh);
      setLastSyncedAt(
        new Intl.DateTimeFormat('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }).format(new Date())
      );
    } catch (err) {
      notify?.('error', err instanceof Error ? err.message : 'Gagal menyinkronkan data Firestore.');
    } finally {
      setSyncingFirestore(false);
    }
  }, [userProfile, notify]);

  const handleSelectPreset = (nextPreset: DateRangePreset) => {
    setRangeError('');
    setPreset(nextPreset);
    if (nextPreset !== 'custom') {
      void syncFromFirestore();
    }
  };

  const handleApplyCustomRange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customStartInput || !customEndInput) {
      setRangeError('Silakan isi tanggal awal dan tanggal akhir.');
      return;
    }
    if (customStartInput > customEndInput) {
      setRangeError('Tanggal awal tidak boleh lebih besar daripada tanggal akhir.');
      return;
    }
    setRangeError('');
    setPreset('custom');
    setAppliedCustomRange({ start: customStartInput, end: customEndInput });
    void syncFromFirestore();
  };

  const activeRange = useMemo(
    () =>
      resolvePresetDateRange(
        preset,
        settings,
        liveData.academicYears,
        appliedCustomRange.start,
        appliedCustomRange.end
      ),
    [preset, settings, liveData.academicYears, appliedCustomRange]
  );

  const activeRangeSummaryText = useMemo(() => {
    if (activeRange.preset === 'all' || (!activeRange.startDate && !activeRange.endDate)) {
      return 'Semua riwayat data tersimpan';
    }
    return `${formatIndonesianDate(activeRange.startDate)} – ${formatIndonesianDate(activeRange.endDate)}`;
  }, [activeRange]);

  // Filter Firestore datasets by active date range
  const filteredAttendance = useMemo(
    () =>
      liveData.attendance.filter((a) => {
        const ymd = a.date || extractIsoDateFromUnknown(a.createdAt);
        return isDateInRange(ymd, activeRange.startDate, activeRange.endDate);
      }),
    [liveData.attendance, activeRange]
  );

  const filteredFinance = useMemo(
    () =>
      liveData.financeRecords.filter((f) => {
        const ymd = f.paymentDate || f.dueDate || extractIsoDateFromUnknown(f.createdAt);
        return isDateInRange(ymd, activeRange.startDate, activeRange.endDate);
      }),
    [liveData.financeRecords, activeRange]
  );

  const filteredStudents = useMemo(() => {
    if (activeRange.preset === 'all') return liveData.students;
    return liveData.students.filter((s) => {
      const createdYmd = extractIsoDateFromUnknown(s.createdAt);
      if (createdYmd) {
        return isDateInRange(createdYmd, activeRange.startDate, activeRange.endDate);
      }
      if (s.entryYear && activeRange.startDate && activeRange.endDate) {
        const startYear = activeRange.startDate.slice(0, 4);
        const endYear = activeRange.endDate.slice(0, 4);
        return s.entryYear >= startYear && s.entryYear <= endYear;
      }
      return true;
    });
  }, [liveData.students, activeRange]);

  const stats = useMemo(() => {
    const activeStudents = filteredStudents.filter((s) => s.status === 'Aktif').length;
    const inactiveStudents = filteredStudents.length - activeStudents;
    const teachersCount = liveData.employees.filter((e) => e.type === 'Guru').length;
    const staffCount = liveData.employees.filter((e) => e.type === 'Tenaga Kependidikan').length;

    const studentAtt = filteredAttendance.filter((a) => a.targetType === 'Siswa');
    const presentCount = studentAtt.filter((a) => a.status === 'Hadir' || a.status === 'Terlambat').length;
    const attendancePct = studentAtt.length ? Math.round((presentCount / studentAtt.length) * 100) : 0;

    const sppPaid = filteredFinance
      .filter((f) => f.recordType === 'Tagihan' || f.recordType === 'Pemasukan')
      .reduce((sum, f) => sum + (f.paidAmount || 0), 0);

    const arrears = filteredFinance
      .filter((f) => f.recordType === 'Tagihan' && f.status !== 'Lunas')
      .reduce((sum, f) => sum + Math.max(0, (f.amount || 0) - (f.paidAmount || 0)), 0);

    return {
      totalStudents: filteredStudents.length,
      overallStudents: liveData.students.length,
      activeStudents,
      inactiveStudents,
      teachersCount,
      staffCount,
      classesCount: liveData.classes.length,
      attendancePct,
      studentAttCount: studentAtt.length,
      sppPaid,
      arrears,
    };
  }, [filteredStudents, liveData.students.length, liveData.employees, liveData.classes.length, filteredAttendance, filteredFinance]);

  const studentsPerClassChart = useMemo(() => {
    const counts: Record<string, number> = {};
    liveData.classes.forEach((c) => {
      counts[c.name] = 0;
    });
    filteredStudents.forEach((s) => {
      const k = s.className || 'Lainnya';
      counts[k] = (counts[k] || 0) + 1;
    });
    return Object.entries(counts).map(([name, jumlah]) => ({ name, jumlah }));
  }, [liveData.classes, filteredStudents]);

  const attendancePieChart = useMemo(() => {
    const statuses = ['Hadir', 'Izin', 'Sakit', 'Alpa', 'Terlambat', 'Pulang Awal'];
    return statuses
      .map((st) => ({
        name: st,
        value: filteredAttendance.filter((a) => a.status === st).length,
      }))
      .filter((item) => item.value > 0);
  }, [filteredAttendance]);

  const financeChartData = useMemo(() => {
    const income = filteredFinance
      .filter((f) => f.recordType === 'Pemasukan' || f.recordType === 'Tagihan')
      .reduce((s, f) => s + (f.paidAmount || 0), 0);
    const expense = filteredFinance
      .filter((f) => f.recordType === 'Pengeluaran')
      .reduce((s, f) => s + (f.amount || 0), 0);
    const pending = filteredFinance
      .filter((f) => f.recordType === 'Tagihan' && f.status !== 'Lunas')
      .reduce((s, f) => s + Math.max(0, (f.amount || 0) - (f.paidAmount || 0)), 0);

    return [
      { kategori: 'Pemasukan & SPP', nominal: income },
      { kategori: 'Pengeluaran Kas', nominal: expense },
      { kategori: 'Tunggakan Tagihan', nominal: pending },
    ];
  }, [filteredFinance]);

  const periodTrend = useMemo(
    () =>
      buildTimeSeriesTrend(
        filteredAttendance,
        filteredFinance,
        activeRange.startDate,
        activeRange.endDate
      ),
    [filteredAttendance, filteredFinance, activeRange]
  );

  const upcomingEvents = useMemo(
    () =>
      liveData.announcements.filter((a) => {
        if (a.type !== 'Kegiatan' && !a.eventDate) return false;
        const ymd = a.eventDate || extractIsoDateFromUnknown(a.createdAt);
        return isDateInRange(ymd, activeRange.startDate, activeRange.endDate);
      }),
    [liveData.announcements, activeRange]
  );

  const stockAlerts = useMemo(
    () => computeStockAlerts(liveData.books, liveData.inventory, settings),
    [liveData.books, liveData.inventory, settings]
  );

  const defaultComparisonCurrentYear =
    settings?.activeAcademicYear ||
    liveData.academicYears.find((ay) => ay.isActive)?.name ||
    '2026/2027';
  const effectiveCurrentCompYear = compCurrentYear || defaultComparisonCurrentYear;
  const effectivePreviousCompYear =
    compPreviousYear || getPreviousAcademicYearLabel(effectiveCurrentCompYear);

  const yearComparison = useMemo(
    () =>
      computeAcademicYearComparison(
        liveData,
        settings,
        effectiveCurrentCompYear,
        effectivePreviousCompYear
      ),
    [liveData, settings, effectiveCurrentCompYear, effectivePreviousCompYear]
  );

  const comparisonYearSelectOptions = useMemo(() => {
    const merged = new Set([
      ...yearComparison.availableYearOptions,
      effectiveCurrentCompYear,
      effectivePreviousCompYear,
    ]);
    return Array.from(merged).sort((a, b) => b.localeCompare(a));
  }, [yearComparison.availableYearOptions, effectiveCurrentCompYear, effectivePreviousCompYear]);

  const canAccessModule = (mod: ModuleKey) =>
    !allowedModules || allowedModules.includes(mod);

  return (
    <div className="space-y-6">
      {/* Header Summary Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-brand-secondary dark:text-brand-light">
            {settings?.schoolName || 'SMA Panca Moral - Cikampek'} · Tahun Ajaran {settings?.activeAcademicYear || '2026/2027'} · Semester {settings?.activeSemester || 'Ganjil'}
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mt-1">
            Ringkasan Eksekutif — {ROLE_LABELS[activeRole]}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Pantau statistik akademik, kehadiran, arus kas SPP, dan agenda kegiatan sekolah secara dinamis dari Firestore.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {liveData.students.length === 0 && (
            <button
              onClick={onSeedData}
              disabled={seeding}
              className="px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-sm font-medium disabled:opacity-60 cursor-pointer"
            >
              {seeding ? 'Menginisialisasi...' : 'Muat Data Sekolah Awal'}
            </button>
          )}
          <button
            onClick={() => onNavigate('reports')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Pusat Laporan
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Pusat Bantuan & FAQ Pengguna Baru (khusus Siswa & Orang Tua di Dashboard Utama) */}
      {(activeRole === 'siswa' || activeRole === 'orang_tua') && (
        <HelpFaqPanel
          helpFaqs={helpFaqs}
          activeRole={activeRole}
          settings={settings}
          allowedModules={allowedModules}
          onNavigate={onNavigate}
          onRefreshHelpFaqs={onRefreshHelpFaqs}
          notify={notify}
          maxItems={5}
        />
      )}

      {/* Notifikasi Sistem: Peringatan Stok Buku Perpustakaan & Inventaris Barang */}
      {stockAlerts.totalAlerts > 0 ? (
        <div
          className={`rounded-xl border p-5 space-y-4 ${
            stockAlerts.emptyCount > 0
              ? 'bg-red-50/80 dark:bg-red-950/25 border-red-200 dark:border-red-900'
              : 'bg-amber-50/80 dark:bg-amber-950/25 border-amber-200 dark:border-amber-900'
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  stockAlerts.emptyCount > 0
                    ? 'bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300'
                    : 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300'
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3
                  className={`text-sm font-bold ${
                    stockAlerts.emptyCount > 0
                      ? 'text-red-900 dark:text-red-200'
                      : 'text-amber-900 dark:text-amber-200'
                  }`}
                >
                  Notifikasi Sistem: {stockAlerts.totalAlerts} Item Stok Perpustakaan / Inventaris Hampir Habis
                </h3>
                <p
                  className={`text-xs mt-0.5 ${
                    stockAlerts.emptyCount > 0
                      ? 'text-red-800/90 dark:text-red-300/90'
                      : 'text-amber-800/90 dark:text-amber-300/90'
                  }`}
                >
                  Ambang batas aktif: Buku &le; {stockAlerts.thresholds.bookMinStock} eksemplar · Inventaris &le; {stockAlerts.thresholds.inventoryMinStock} unit
                  {stockAlerts.emptyCount > 0 ? ` · ${stockAlerts.emptyCount} item stok kosong (0)` : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canAccessModule('library') && stockAlerts.lowStockBooks.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('library')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" /> Kelola Perpustakaan
                </button>
              )}
              {canAccessModule('inventory') && stockAlerts.lowStockInventory.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('inventory')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Boxes className="w-3.5 h-3.5" /> Kelola Inventaris
                </button>
              )}
              {canAccessModule('settings') && (
                <button
                  type="button"
                  onClick={() => onNavigate('settings')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-brand hover:bg-brand-hover text-white cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" /> Atur Ambang Batas
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {stockAlerts.lowStockBooks.length > 0 && (
              <div className="bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-lg p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-white">
                  <span className="flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-brand dark:text-brand-light" />
                    Stok Buku Perpustakaan ({stockAlerts.lowStockBooks.length})
                  </span>
                  <span className="text-[11px] font-normal text-slate-500">Min. {stockAlerts.thresholds.bookMinStock} eks</span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-40 overflow-y-auto">
                  {stockAlerts.lowStockBooks.map((book) => (
                    <div key={book.id} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 dark:text-white truncate">{book.title}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Rak {book.shelfCode} · {book.category}
                        </div>
                      </div>
                      <span
                        className={`font-mono font-semibold whitespace-nowrap ${
                          book.severity === 'empty'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {book.availableStock}/{book.totalStock} eks {book.severity === 'empty' ? '(Habis)' : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {stockAlerts.lowStockInventory.length > 0 && (
              <div className="bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-lg p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-white">
                  <span className="flex items-center gap-1.5">
                    <Boxes className="w-3.5 h-3.5 text-brand dark:text-brand-light" />
                    Stok Inventaris Barang ({stockAlerts.lowStockInventory.length})
                  </span>
                  <span className="text-[11px] font-normal text-slate-500">Min. {stockAlerts.thresholds.inventoryMinStock} unit</span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-40 overflow-y-auto">
                  {stockAlerts.lowStockInventory.map((item) => (
                    <div key={item.id} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 dark:text-white truncate">{item.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {item.code} · {item.location}
                        </div>
                      </div>
                      <span
                        className={`font-mono font-semibold whitespace-nowrap ${
                          item.severity === 'empty'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {item.quantity} unit {item.severity === 'empty' ? '(Habis)' : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              <strong className="text-slate-900 dark:text-white">Notifikasi Sistem:</strong> Stok buku perpustakaan ({liveData.books.length} judul) &amp; inventaris barang ({liveData.inventory.length} aset) aman di atas ambang batas minimum (Buku &gt; {stockAlerts.thresholds.bookMinStock} eks · Inventaris &gt; {stockAlerts.thresholds.inventoryMinStock} unit).
            </span>
          </div>
          {canAccessModule('settings') && (
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-brand dark:text-brand-light hover:underline cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" /> Atur Ambang Batas
            </button>
          )}
        </div>
      )}

      {/* Filter Rentang Tanggal Statistik Dinamis */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-brand/10 dark:bg-brand/20 text-brand dark:text-brand-light flex items-center justify-center shrink-0">
              <CalendarRange className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Filter Rentang Tanggal Statistik
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Periode aktif: <span className="font-semibold text-brand dark:text-brand-light">{activeRange.label}</span> ({activeRangeSummaryText})
                {lastSyncedAt && ` · Diperbarui ${lastSyncedAt}`}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex flex-wrap p-1 bg-slate-100 dark:bg-slate-800 rounded-lg gap-1">
              {PRESET_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectPreset(opt.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    preset === opt.id
                      ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void syncFromFirestore()}
              disabled={syncingFirestore || !userProfile}
              title="Muat ulang statistik langsung dari Firestore"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingFirestore ? 'animate-spin' : ''}`} />
              <span>{syncingFirestore ? 'Menyinkronkan...' : 'Segarkan'}</span>
            </button>
          </div>
        </div>

        {preset === 'custom' && (
          <form
            onSubmit={handleApplyCustomRange}
            className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-end gap-3"
          >
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Dari Tanggal
              </label>
              <input
                type="date"
                value={customStartInput}
                onChange={(e) => setCustomStartInput(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Sampai Tanggal
              </label>
              <input
                type="date"
                value={customEndInput}
                onChange={(e) => setCustomEndInput(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={syncingFirestore}
              className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-50 text-white cursor-pointer"
            >
              {syncingFirestore ? 'Memuat...' : 'Terapkan Rentang'}
            </button>
            {rangeError && (
              <span className="text-xs text-red-600 dark:text-red-400 font-medium">{rangeError}</span>
            )}
          </form>
        )}
      </div>

      {/* 6 KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium mb-2">
            <span>Peserta Didik ({activeRange.label})</span>
            <Users className="w-4 h-4 text-brand dark:text-brand-light" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {stats.totalStudents} Siswa
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
            {stats.activeStudents} Aktif · {stats.inactiveStudents} Tidak Aktif (Total sekolah: {stats.overallStudents})
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium mb-2">
            <span>Guru & Tenaga Kependidikan</span>
            <UserCheck className="w-4 h-4 text-brand dark:text-brand-light" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {stats.teachersCount + stats.staffCount} Pegawai
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
            {stats.teachersCount} Guru · {stats.staffCount} Tenaga Kependidikan
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium mb-2">
            <span>Kelas & Rombongan Belajar</span>
            <School className="w-4 h-4 text-brand dark:text-brand-light" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {stats.classesCount} Rombel
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Terdistribusi di semua tingkat kelas
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium mb-2">
            <span>Kehadiran pada Periode</span>
            <ClipboardCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {stats.attendancePct}%
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
            Dari {stats.studentAttCount} catatan absensi siswa
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium mb-2">
            <span>Penerimaan SPP & Kas Masuk</span>
            <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatRupiah(stats.sppPaid)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            {activeRangeSummaryText}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium mb-2">
            <span>Tunggakan Pembayaran</span>
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatRupiah(stats.arrears)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Tagihan belum lunas pada periode terpilih
          </div>
        </div>
      </div>

      {/* Perbandingan Statistik Tahun Ajaran (Side-by-Side) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-brand/10 dark:bg-brand/20 text-brand dark:text-brand-light flex items-center justify-center shrink-0">
              <ArrowLeftRight className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Perbandingan Statistik Antar Tahun Ajaran
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Komparasi berdampingan antara TA {yearComparison.previous.yearLabel} ({formatIndonesianDate(yearComparison.previous.startDate)} – {formatIndonesianDate(yearComparison.previous.endDate)}) dan TA {yearComparison.current.yearLabel} ({formatIndonesianDate(yearComparison.current.startDate)} – {formatIndonesianDate(yearComparison.current.endDate)}) dari Firestore.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="comp-prev-year"
                className="text-[11px] font-medium text-slate-500 dark:text-slate-400"
              >
                TA Pembanding:
              </label>
              <select
                id="comp-prev-year"
                value={effectivePreviousCompYear}
                onChange={(e) => setCompPreviousYear(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
              >
                {comparisonYearSelectOptions.map((yr) => (
                  <option key={`prev-${yr}`} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            <span className="text-xs text-slate-400 font-medium">vs</span>

            <div className="flex items-center gap-1.5">
              <label
                htmlFor="comp-curr-year"
                className="text-[11px] font-medium text-slate-500 dark:text-slate-400"
              >
                TA Utama:
              </label>
              <select
                id="comp-curr-year"
                value={effectiveCurrentCompYear}
                onChange={(e) => {
                  const nextCurr = e.target.value;
                  setCompCurrentYear(nextCurr);
                  if (!compPreviousYear) {
                    setCompPreviousYear(getPreviousAcademicYearLabel(nextCurr));
                  }
                }}
                className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-brand/30 bg-brand/5 dark:bg-brand/15 text-brand dark:text-brand-light"
              >
                {comparisonYearSelectOptions.map((yr) => (
                  <option key={`curr-${yr}`} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {yearComparison.previous.attendanceTotalRecords === 0 &&
          yearComparison.previous.incomeTransactionCount === 0 && (
            <div className="rounded-lg border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
              Catatan absensi &amp; transaksi keuangan untuk TA {yearComparison.previous.yearLabel} belum tercatat di Firestore sehingga nilainya tampil 0. Data akan otomatis terhitung ketika arsip tahun ajaran tersebut ditambahkan.
            </div>
          )}

        {/* 3 Side-by-Side Primary Comparison Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Card 1: Total Siswa */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <Users className="w-4 h-4 text-brand dark:text-brand-light" />
                <span>Total Siswa</span>
              </div>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold tabular-nums ${
                  yearComparison.deltas.studentsDiff > 0
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                    : yearComparison.deltas.studentsDiff < 0
                    ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                    : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {yearComparison.deltas.studentsDiff > 0 ? (
                  <TrendingUp className="w-3 h-3" />
                ) : yearComparison.deltas.studentsDiff < 0 ? (
                  <TrendingDown className="w-3 h-3" />
                ) : (
                  <Minus className="w-3 h-3" />
                )}
                {yearComparison.deltas.studentsDiff > 0 ? '+' : ''}
                {yearComparison.deltas.studentsDiff} siswa
                {yearComparison.deltas.studentsPct !== null
                  ? ` (${yearComparison.deltas.studentsPct > 0 ? '+' : ''}${yearComparison.deltas.studentsPct}%)`
                  : ''}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 p-3">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  TA {yearComparison.previous.yearLabel}
                </div>
                <div className="text-xl font-bold text-slate-800 dark:text-slate-100 mt-1 tabular-nums">
                  {yearComparison.previous.totalStudents}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {yearComparison.previous.activeStudents} aktif · {yearComparison.previous.newIntakeStudents} baru
                </div>
              </div>

              <div className="rounded-lg bg-brand/5 dark:bg-brand/15 border border-brand/25 dark:border-brand/40 p-3">
                <div className="text-[11px] font-semibold text-brand dark:text-brand-light">
                  TA {yearComparison.current.yearLabel}
                </div>
                <div className="text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {yearComparison.current.totalStudents}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
                  {yearComparison.current.activeStudents} aktif · {yearComparison.current.newIntakeStudents} baru
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Tingkat Kehadiran */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <ClipboardCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Tingkat Kehadiran</span>
              </div>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold tabular-nums ${
                  yearComparison.deltas.attendancePointsDiff > 0
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                    : yearComparison.deltas.attendancePointsDiff < 0
                    ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                    : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {yearComparison.deltas.attendancePointsDiff > 0 ? (
                  <TrendingUp className="w-3 h-3" />
                ) : yearComparison.deltas.attendancePointsDiff < 0 ? (
                  <TrendingDown className="w-3 h-3" />
                ) : (
                  <Minus className="w-3 h-3" />
                )}
                {yearComparison.deltas.attendancePointsDiff > 0 ? '+' : ''}
                {yearComparison.deltas.attendancePointsDiff}% poin
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 p-3">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  TA {yearComparison.previous.yearLabel}
                </div>
                <div className="text-xl font-bold text-slate-800 dark:text-slate-100 mt-1 tabular-nums">
                  {yearComparison.previous.attendancePct}%
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {yearComparison.previous.attendancePresentCount}/{yearComparison.previous.attendanceTotalRecords} hadir
                </div>
              </div>

              <div className="rounded-lg bg-brand/5 dark:bg-brand/15 border border-brand/25 dark:border-brand/40 p-3">
                <div className="text-[11px] font-semibold text-brand dark:text-brand-light">
                  TA {yearComparison.current.yearLabel}
                </div>
                <div className="text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {yearComparison.current.attendancePct}%
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
                  {yearComparison.current.attendancePresentCount}/{yearComparison.current.attendanceTotalRecords} hadir
                </div>
              </div>
            </div>
          </div>

          {/* Card 3: Pendapatan Keuangan */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Pendapatan Keuangan</span>
              </div>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold tabular-nums ${
                  yearComparison.deltas.revenueDiff > 0
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                    : yearComparison.deltas.revenueDiff < 0
                    ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                    : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {yearComparison.deltas.revenueDiff > 0 ? (
                  <TrendingUp className="w-3 h-3" />
                ) : yearComparison.deltas.revenueDiff < 0 ? (
                  <TrendingDown className="w-3 h-3" />
                ) : (
                  <Minus className="w-3 h-3" />
                )}
                {yearComparison.deltas.revenuePct !== null
                  ? `${yearComparison.deltas.revenuePct > 0 ? '+' : ''}${yearComparison.deltas.revenuePct}%`
                  : formatRupiah(yearComparison.deltas.revenueDiff)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 p-3 min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  TA {yearComparison.previous.yearLabel}
                </div>
                <div
                  className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100 mt-1 tabular-nums truncate"
                  title={formatRupiah(yearComparison.previous.revenue)}
                >
                  {formatRupiah(yearComparison.previous.revenue)}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {yearComparison.previous.incomeTransactionCount} transaksi lunas
                </div>
              </div>

              <div className="rounded-lg bg-brand/5 dark:bg-brand/15 border border-brand/25 dark:border-brand/40 p-3 min-w-0">
                <div className="text-[11px] font-semibold text-brand dark:text-brand-light">
                  TA {yearComparison.current.yearLabel}
                </div>
                <div
                  className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-1 tabular-nums truncate"
                  title={formatRupiah(yearComparison.current.revenue)}
                >
                  {formatRupiah(yearComparison.current.revenue)}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
                  {yearComparison.current.incomeTransactionCount} transaksi lunas
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Side-by-Side Grouped Chart + Summary Table */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-1">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                  Tren Bulanan Tahun Ajaran (Jul – Jun)
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Perbandingan bulanan TA {yearComparison.previous.yearLabel} vs TA {yearComparison.current.yearLabel}
                </p>
              </div>
              <div className="inline-flex p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg gap-0.5">
                <button
                  type="button"
                  onClick={() => setCompChartMetric('revenue')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                    compChartMetric === 'revenue'
                      ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Pendapatan (Juta Rp)
                </button>
                <button
                  type="button"
                  onClick={() => setCompChartMetric('attendance')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                    compChartMetric === 'attendance'
                      ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Kehadiran (%)
                </button>
              </div>
            </div>

            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={yearComparison.monthlySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="monthLabel" tick={{ fontSize: 11 }} />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    domain={compChartMetric === 'attendance' ? [0, 100] : undefined}
                    tickFormatter={(v) =>
                      compChartMetric === 'revenue' ? `${v}jt` : `${v}%`
                    }
                  />
                  <Tooltip
                    formatter={(val) => {
                      const num = Number(val ?? 0);
                      return compChartMetric === 'revenue'
                        ? formatRupiah(num * 1_000_000)
                        : `${num}%`;
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar
                    dataKey={
                      compChartMetric === 'revenue'
                        ? 'prevRevenueJuta'
                        : 'prevAttendancePct'
                    }
                    name={`TA ${yearComparison.previous.yearLabel}`}
                    fill="#94a3b8"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey={
                      compChartMetric === 'revenue'
                        ? 'currRevenueJuta'
                        : 'currAttendancePct'
                    }
                    name={`TA ${yearComparison.current.yearLabel}`}
                    fill={activePreset.primary}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white mb-1">
              Ringkasan Komparasi Metrik
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
              Selisih performa antar kedua tahun ajaran
            </p>
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-2 font-semibold">Metrik</th>
                    <th className="py-2 px-2 font-semibold text-right">{yearComparison.previous.yearLabel}</th>
                    <th className="py-2 px-2 font-semibold text-right text-brand dark:text-brand-light">{yearComparison.current.yearLabel}</th>
                    <th className="py-2 pl-2 font-semibold text-right">Selisih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  <tr>
                    <td className="py-2.5 pr-2 font-medium text-slate-700 dark:text-slate-200">Total Siswa</td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                      {yearComparison.previous.totalStudents}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums font-semibold text-slate-900 dark:text-white">
                      {yearComparison.current.totalStudents}
                    </td>
                    <td className={`py-2.5 pl-2 text-right tabular-nums font-semibold ${
                      yearComparison.deltas.studentsDiff >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}>
                      {yearComparison.deltas.studentsDiff > 0 ? '+' : ''}
                      {yearComparison.deltas.studentsDiff}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-2 font-medium text-slate-700 dark:text-slate-200">Siswa Aktif</td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                      {yearComparison.previous.activeStudents}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums font-semibold text-slate-900 dark:text-white">
                      {yearComparison.current.activeStudents}
                    </td>
                    <td className="py-2.5 pl-2 text-right tabular-nums font-semibold text-slate-700 dark:text-slate-200">
                      {yearComparison.current.activeStudents - yearComparison.previous.activeStudents > 0 ? '+' : ''}
                      {yearComparison.current.activeStudents - yearComparison.previous.activeStudents}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-2 font-medium text-slate-700 dark:text-slate-200">Siswa Baru</td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                      {yearComparison.previous.newIntakeStudents}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums font-semibold text-slate-900 dark:text-white">
                      {yearComparison.current.newIntakeStudents}
                    </td>
                    <td className="py-2.5 pl-2 text-right tabular-nums font-semibold text-slate-700 dark:text-slate-200">
                      {yearComparison.current.newIntakeStudents - yearComparison.previous.newIntakeStudents > 0 ? '+' : ''}
                      {yearComparison.current.newIntakeStudents - yearComparison.previous.newIntakeStudents}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-2 font-medium text-slate-700 dark:text-slate-200">Kehadiran</td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                      {yearComparison.previous.attendancePct}%
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums font-semibold text-slate-900 dark:text-white">
                      {yearComparison.current.attendancePct}%
                    </td>
                    <td className={`py-2.5 pl-2 text-right tabular-nums font-semibold ${
                      yearComparison.deltas.attendancePointsDiff >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}>
                      {yearComparison.deltas.attendancePointsDiff > 0 ? '+' : ''}
                      {yearComparison.deltas.attendancePointsDiff}%
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-2 font-medium text-slate-700 dark:text-slate-200">Pendapatan</td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatRupiah(yearComparison.previous.revenue)}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {formatRupiah(yearComparison.current.revenue)}
                    </td>
                    <td className={`py-2.5 pl-2 text-right tabular-nums font-semibold whitespace-nowrap ${
                      yearComparison.deltas.revenueDiff >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}>
                      {yearComparison.deltas.revenueDiff > 0 ? '+' : ''}
                      {formatRupiah(yearComparison.deltas.revenueDiff)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-2 font-medium text-slate-700 dark:text-slate-200">Pengeluaran</td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatRupiah(yearComparison.previous.expense)}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {formatRupiah(yearComparison.current.expense)}
                    </td>
                    <td className="py-2.5 pl-2 text-right tabular-nums font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      {yearComparison.current.expense - yearComparison.previous.expense > 0 ? '+' : ''}
                      {formatRupiah(yearComparison.current.expense - yearComparison.previous.expense)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-2 font-medium text-slate-700 dark:text-slate-200">Arus Kas Bersih</td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatRupiah(yearComparison.previous.netCashflow)}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {formatRupiah(yearComparison.current.netCashflow)}
                    </td>
                    <td className={`py-2.5 pl-2 text-right tabular-nums font-semibold whitespace-nowrap ${
                      yearComparison.deltas.netCashflowDiff >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}>
                      {yearComparison.deltas.netCashflowDiff > 0 ? '+' : ''}
                      {formatRupiah(yearComparison.deltas.netCashflowDiff)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Recharts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
            Distribusi Siswa per Kelas
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Siswa tercatat pada {activeRangeSummaryText}
          </p>
          <div className="h-60">
            {filteredStudents.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500 text-center px-4">
                Tidak ada pendaftaran siswa tercatat pada rentang tanggal ini.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={studentsPerClassChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="jumlah" name="Jumlah Siswa" fill={activePreset.primary} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
            Komposisi Kehadiran
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Absensi siswa &amp; guru ({filteredAttendance.length} catatan)
          </p>
          <div className="h-60">
            {attendancePieChart.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500 text-center px-4">
                Tidak ada data absensi pada rentang tanggal ini.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={attendancePieChart}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={75}
                    paddingAngle={2}
                  >
                    {attendancePieChart.map((_, idx) => (
                      <Cell key={idx} fill={activePreset.chartPalette[idx % activePreset.chartPalette.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
            Pemasukan, Pengeluaran &amp; Tunggakan
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Arus kas pada rentang terpilih ({filteredFinance.length} transaksi)
          </p>
          <div className="h-60">
            {filteredFinance.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500 text-center px-4">
                Tidak ada transaksi keuangan pada rentang tanggal ini.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={financeChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="kategori" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => `${Math.round(v / 1000000)}jt`} />
                  <Tooltip formatter={(val) => formatRupiah(Number(val ?? 0))} />
                  <Bar dataKey="nominal" name="Nominal" fill={activePreset.accent} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Tren Arus Keuangan & Kehadiran Berdasarkan Rentang Tanggal */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Tren Arus Kas &amp; Aktivitas Periode ({periodTrend.granularity === 'daily' ? 'Harian' : 'Bulanan'})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Visualisasi pemasukan dan pengeluaran sekolah dari Firestore untuk {activeRangeSummaryText}
            </p>
          </div>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {periodTrend.points.length} titik waktu
          </span>
        </div>
        <div className="h-64">
          {periodTrend.points.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-500">
              Belum ada aktivitas keuangan atau absensi pada rentang tanggal yang dipilih.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={periodTrend.points}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `${v}jt`} />
                <Tooltip
                  formatter={(val, name) => {
                    if (name === 'Pemasukan' || name === 'Pengeluaran') {
                      return formatRupiah(Number(val ?? 0) * 1_000_000);
                    }
                    return `${val}%`;
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="pemasukanJuta" name="Pemasukan" fill={activePreset.primary} radius={[4, 4, 0, 0]} />
                <Bar dataKey="pengeluaranJuta" name="Pengeluaran" fill={activePreset.accent} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Announcements & School Calendar */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-brand dark:text-brand-light" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Pengumuman Terbaru</h3>
            </div>
            <button
              onClick={() => onNavigate('communication')}
              className="text-xs font-medium text-brand dark:text-brand-light hover:underline cursor-pointer"
            >
              Kelola Pengumuman
            </button>
          </div>
          {liveData.announcements.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">Belum ada pengumuman sekolah.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {liveData.announcements.slice(0, 4).map((ann) => (
                <div key={ann.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-white">{ann.title}</div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">{ann.content}</p>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                    {ann.senderName} · Sasaran: {ann.audience} · Kanal: {ann.channel}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-brand dark:text-brand-light" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Agenda Kegiatan ({activeRange.label})
              </h3>
            </div>
            <button
              onClick={() => onNavigate('academics')}
              className="text-xs font-medium text-brand dark:text-brand-light hover:underline cursor-pointer"
            >
              Kalender Akademik
            </button>
          </div>
          {upcomingEvents.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              Tidak ada jadwal kegiatan sekolah pada rentang tanggal terpilih.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {upcomingEvents.slice(0, 5).map((ev) => (
                <div key={ev.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-white">{ev.title}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {ev.type} · {ev.senderName}
                    </div>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-brand dark:text-brand-light whitespace-nowrap">
                    {ev.eventDate || '-'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
