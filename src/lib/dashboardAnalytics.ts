import { fetchCollectionSafe, getActiveSchoolId, where } from './firebase.ts';
import type {
  AcademicYear,
  Announcement,
  Attendance,
  Book,
  Employee,
  FinanceRecord,
  InventoryItem,
  SchoolClass,
  SchoolSettings,
  Student,
  UserProfile,
} from '../types/edusmart.ts';

const BOOTSTRAP_ADMIN_EMAIL = 'alianahtkit@gmail.com';
const STAFF_ROLES = new Set([
  'super_admin',
  'admin_sekolah',
  'kepala_sekolah',
  'wakil_kepala',
  'guru',
  'wali_kelas',
  'bendahara',
  'staff_tu',
]);

export type DateRangePreset =
  | 'this_month'
  | 'last_30_days'
  | 'academic_year'
  | 'all'
  | 'custom';

export interface DateRangeSelection {
  preset: DateRangePreset;
  startDate: string; // YYYY-MM-DD or '' when preset === 'all'
  endDate: string;   // YYYY-MM-DD or '' when preset === 'all'
  label: string;
}

export interface DashboardLiveData {
  students: Student[];
  employees: Employee[];
  classes: SchoolClass[];
  academicYears: AcademicYear[];
  attendance: Attendance[];
  financeRecords: FinanceRecord[];
  announcements: Announcement[];
  books: Book[];
  inventory: InventoryItem[];
}

export interface DashboardTrendPoint {
  period: string;
  hadirPct: number;
  pemasukanJuta: number;
  pengeluaranJuta: number;
  pemasukan: number;
  pengeluaran: number;
}

export function toLocalDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function extractIsoDateFromUnknown(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const ms = Date.parse(trimmed);
    if (!Number.isNaN(ms)) return toLocalDateString(new Date(ms));
    return '';
  }
  if (value instanceof Date) {
    return toLocalDateString(value);
  }
  if (typeof value === 'object') {
    const obj = value as { toDate?: () => Date; seconds?: number };
    if (typeof obj.toDate === 'function') {
      try {
        return toLocalDateString(obj.toDate());
      } catch {
        return '';
      }
    }
    if (typeof obj.seconds === 'number') {
      return toLocalDateString(new Date(obj.seconds * 1000));
    }
  }
  return '';
}

export function formatIndonesianDate(ymd: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd || '-';
  const [y, m, d] = ymd.split('-').map(Number);
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(y, m - 1, d));
}

export function resolveAcademicYearBounds(
  settings: SchoolSettings | null,
  academicYears: AcademicYear[]
): { startDate: string; endDate: string; label: string } {
  const activeAy =
    academicYears.find((ay) => ay.isActive) ||
    academicYears.find((ay) => ay.name === settings?.activeAcademicYear) ||
    academicYears[0];

  if (activeAy?.startDate && activeAy?.endDate) {
    return {
      startDate: activeAy.startDate,
      endDate: activeAy.endDate,
      label: `TA ${activeAy.name} (${activeAy.semester})`,
    };
  }

  const yearMatch = (settings?.activeAcademicYear || '').match(/(\d{4})\s*\/\s*(\d{4})/);
  if (yearMatch) {
    return {
      startDate: `${yearMatch[1]}-07-01`,
      endDate: `${yearMatch[2]}-06-30`,
      label: `TA ${yearMatch[1]}/${yearMatch[2]}`,
    };
  }

  const now = new Date();
  const yr = now.getFullYear();
  const startYr = now.getMonth() >= 6 ? yr : yr - 1;
  return {
    startDate: `${startYr}-07-01`,
    endDate: `${startYr + 1}-06-30`,
    label: `TA ${startYr}/${startYr + 1}`,
  };
}

export function resolvePresetDateRange(
  preset: DateRangePreset,
  settings: SchoolSettings | null,
  academicYears: AcademicYear[],
  customStart = '',
  customEnd = ''
): DateRangeSelection {
  const now = new Date();
  const todayStr = toLocalDateString(now);

  if (preset === 'this_month') {
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return {
      preset,
      startDate: toLocalDateString(first),
      endDate: toLocalDateString(last),
      label: 'Bulan Ini',
    };
  }

  if (preset === 'last_30_days') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
    return {
      preset,
      startDate: toLocalDateString(start),
      endDate: todayStr,
      label: '30 Hari Terakhir',
    };
  }

  if (preset === 'academic_year') {
    const bounds = resolveAcademicYearBounds(settings, academicYears);
    return {
      preset,
      startDate: bounds.startDate,
      endDate: bounds.endDate,
      label: bounds.label,
    };
  }

  if (preset === 'custom') {
    const firstOfMonth = toLocalDateString(new Date(now.getFullYear(), now.getMonth(), 1));
    const start = customStart || firstOfMonth;
    const end = customEnd || todayStr;
    return {
      preset,
      startDate: start <= end ? start : end,
      endDate: start <= end ? end : start,
      label: 'Rentang Kustom',
    };
  }

  return {
    preset: 'all',
    startDate: '',
    endDate: '',
    label: 'Semua Periode',
  };
}

export function isDateInRange(
  ymd: string,
  startDate: string,
  endDate: string
): boolean {
  if (!startDate && !endDate) return true;
  if (!ymd) return false;
  if (startDate && ymd < startDate) return false;
  if (endDate && ymd > endDate) return false;
  return true;
}

export async function fetchDashboardLiveSnapshot(
  userProfile: UserProfile
): Promise<DashboardLiveData> {
  const activeSchoolId = getActiveSchoolId();
  const schoolFilter = [where('schoolId', '==', activeSchoolId)];
  const isBootstrapAdmin = userProfile.email === BOOTSTRAP_ADMIN_EMAIL;
  const isStaff = isBootstrapAdmin || STAFF_ROLES.has(userProfile.role);

  const piiFilter = isBootstrapAdmin
    ? schoolFilter
    : userProfile.role === 'orang_tua'
    ? [where('parentUid', '==', userProfile.uid)]
    : userProfile.role === 'siswa'
    ? [where('studentUid', '==', userProfile.uid)]
    : isStaff
    ? [where('createdBy', '==', userProfile.uid)]
    : [where('createdBy', '==', userProfile.uid)];

  const [
    academicYears,
    classes,
    announcements,
    books,
    inventory,
    students,
    employees,
    attendance,
    financeRecords,
  ] = await Promise.all([
    fetchCollectionSafe<AcademicYear>('academic_years', schoolFilter),
    fetchCollectionSafe<SchoolClass>('classes', schoolFilter),
    fetchCollectionSafe<Announcement>('announcements', schoolFilter),
    fetchCollectionSafe<Book>('books', schoolFilter),
    fetchCollectionSafe<InventoryItem>('inventory', schoolFilter),
    fetchCollectionSafe<Student>('students', piiFilter),
    fetchCollectionSafe<Employee>(
      'employees',
      isBootstrapAdmin ? schoolFilter : [where('createdBy', '==', userProfile.uid)]
    ),
    fetchCollectionSafe<Attendance>('attendance', piiFilter),
    fetchCollectionSafe<FinanceRecord>('finance_records', piiFilter),
  ]);

  const bySchool = <T extends { schoolId?: string }>(rows: T[]) =>
    rows.filter((r) => r.schoolId === activeSchoolId);

  return {
    academicYears,
    classes,
    announcements,
    books,
    inventory,
    students: bySchool(students),
    employees: bySchool(employees),
    attendance: bySchool(attendance),
    financeRecords: bySchool(financeRecords),
  };
}

export function buildTimeSeriesTrend(
  attendance: Attendance[],
  financeRecords: FinanceRecord[],
  startDate: string,
  endDate: string
): { granularity: 'daily' | 'monthly'; points: DashboardTrendPoint[] } {
  let daySpan = 90;
  if (startDate && endDate) {
    const [sy, sm, sd] = startDate.split('-').map(Number);
    const [ey, em, ed] = endDate.split('-').map(Number);
    const sMs = new Date(sy, sm - 1, sd).getTime();
    const eMs = new Date(ey, em - 1, ed).getTime();
    daySpan = Math.max(1, Math.round((eMs - sMs) / 86_400_000) + 1);
  }

  const granularity: 'daily' | 'monthly' = daySpan <= 45 ? 'daily' : 'monthly';
  const bucketMap = new Map<
    string,
    { label: string; present: number; totalAtt: number; income: number; expense: number }
  >();

  const toBucket = (ymd: string): { key: string; label: string } | null => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
    const [y, m, d] = ymd.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    if (granularity === 'daily') {
      return {
        key: ymd,
        label: new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short' }).format(dt),
      };
    }
    const ym = ymd.slice(0, 7);
    return {
      key: ym,
      label: new Intl.DateTimeFormat('id-ID', { month: 'short', year: '2-digit' }).format(dt),
    };
  };

  const ensureBucket = (key: string, label: string) => {
    const existing = bucketMap.get(key);
    if (existing) return existing;
    const created = { label, present: 0, totalAtt: 0, income: 0, expense: 0 };
    bucketMap.set(key, created);
    return created;
  };

  for (const att of attendance) {
    const ymd = att.date || extractIsoDateFromUnknown(att.createdAt);
    const b = toBucket(ymd);
    if (!b) continue;
    const entry = ensureBucket(b.key, b.label);
    entry.totalAtt += 1;
    if (att.status === 'Hadir' || att.status === 'Terlambat') {
      entry.present += 1;
    }
  }

  for (const fin of financeRecords) {
    const ymd = fin.paymentDate || fin.dueDate || extractIsoDateFromUnknown(fin.createdAt);
    const b = toBucket(ymd);
    if (!b) continue;
    const entry = ensureBucket(b.key, b.label);
    if (fin.recordType === 'Pemasukan' || fin.recordType === 'Tagihan') {
      entry.income += fin.paidAmount || 0;
    } else if (fin.recordType === 'Pengeluaran') {
      entry.expense += fin.amount || 0;
    }
  }

  const sortedKeys = Array.from(bucketMap.keys()).sort();
  const points: DashboardTrendPoint[] = sortedKeys.map((key) => {
    const item = bucketMap.get(key)!;
    return {
      period: item.label,
      hadirPct: item.totalAtt > 0 ? Math.round((item.present / item.totalAtt) * 100) : 0,
      pemasukan: item.income,
      pengeluaran: item.expense,
      pemasukanJuta: Number((item.income / 1_000_000).toFixed(2)),
      pengeluaranJuta: Number((item.expense / 1_000_000).toFixed(2)),
    };
  });

  return { granularity, points };
}

export interface AcademicYearSnapshotMetrics {
  yearLabel: string;
  startDate: string;
  endDate: string;
  totalStudents: number;
  activeStudents: number;
  newIntakeStudents: number;
  attendancePct: number;
  attendancePresentCount: number;
  attendanceTotalRecords: number;
  revenue: number;
  expense: number;
  netCashflow: number;
  incomeTransactionCount: number;
}

export interface AcademicYearMonthlyComparisonPoint {
  monthLabel: string; // Jul, Agu, ..., Jun
  prevRevenueJuta: number;
  currRevenueJuta: number;
  prevAttendancePct: number;
  currAttendancePct: number;
}

export interface AcademicYearComparisonResult {
  availableYearOptions: string[];
  current: AcademicYearSnapshotMetrics;
  previous: AcademicYearSnapshotMetrics;
  deltas: {
    studentsDiff: number;
    studentsPct: number | null;
    attendancePointsDiff: number;
    revenueDiff: number;
    revenuePct: number | null;
    netCashflowDiff: number;
  };
  monthlySeries: AcademicYearMonthlyComparisonPoint[];
}

export function parseAcademicYearStartEnd(
  yearName: string
): { startYear: number; endYear: number } | null {
  const match = (yearName || '').match(/(\d{4})\s*\/\s*(\d{4})/);
  if (!match) return null;
  const startYear = Number(match[1]);
  const endYear = Number(match[2]);
  if (Number.isNaN(startYear) || Number.isNaN(endYear)) return null;
  return { startYear, endYear };
}

export function getPreviousAcademicYearLabel(yearName: string): string {
  const parsed = parseAcademicYearStartEnd(yearName);
  if (parsed) {
    return `${parsed.startYear - 1}/${parsed.endYear - 1}`;
  }
  const nowYr = new Date().getFullYear();
  return `${nowYr - 1}/${nowYr}`;
}

export function collectAvailableAcademicYearLabels(
  settings: SchoolSettings | null,
  academicYears: AcademicYear[]
): string[] {
  const set = new Set<string>();
  const activeName = settings?.activeAcademicYear?.trim();
  if (activeName) {
    set.add(activeName);
    set.add(getPreviousAcademicYearLabel(activeName));
  }
  for (const ay of academicYears) {
    if (ay.name?.trim()) {
      set.add(ay.name.trim());
      set.add(getPreviousAcademicYearLabel(ay.name.trim()));
    }
  }
  if (set.size === 0) {
    const now = new Date();
    const startYr = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
    const curr = `${startYr}/${startYr + 1}`;
    set.add(curr);
    set.add(getPreviousAcademicYearLabel(curr));
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

function resolveAcademicYearFullBounds(
  yearLabel: string,
  academicYears: AcademicYear[]
): { startDate: string; endDate: string; startYear: number } {
  const parsed = parseAcademicYearStartEnd(yearLabel);
  if (parsed) {
    return {
      startDate: `${parsed.startYear}-07-01`,
      endDate: `${parsed.endYear}-06-30`,
      startYear: parsed.startYear,
    };
  }
  const matched = academicYears.filter((ay) => ay.name === yearLabel);
  if (matched.length > 0) {
    const starts = matched.map((m) => m.startDate).filter(Boolean).sort();
    const ends = matched.map((m) => m.endDate).filter(Boolean).sort();
    const start = starts[0] || '';
    const end = ends[ends.length - 1] || '';
    const yr = start ? Number(start.slice(0, 4)) : new Date().getFullYear();
    return { startDate: start, endDate: end, startYear: yr };
  }
  const nowYr = new Date().getFullYear();
  return {
    startDate: `${nowYr}-07-01`,
    endDate: `${nowYr + 1}-06-30`,
    startYear: nowYr,
  };
}

function computeSnapshotForAcademicYear(
  yearLabel: string,
  data: Pick<DashboardLiveData, 'academicYears' | 'students' | 'attendance' | 'financeRecords'>
): AcademicYearSnapshotMetrics {
  const bounds = resolveAcademicYearFullBounds(yearLabel, data.academicYears);
  const startYr = bounds.startYear;

  // Determine enrolled students for this academic year based on 3-year cohort window or createdAt
  const yearStudents = data.students.filter((s) => {
    const entryYrNum = Number(s.entryYear);
    if (!Number.isNaN(entryYrNum) && entryYrNum >= 1990) {
      return entryYrNum <= startYr && entryYrNum >= startYr - 2;
    }
    const createdYmd = extractIsoDateFromUnknown(s.createdAt);
    if (createdYmd) {
      return isDateInRange(createdYmd, bounds.startDate, bounds.endDate);
    }
    return false;
  });

  const activeStudents = yearStudents.filter((s) => s.status === 'Aktif').length;
  const newIntakeStudents = yearStudents.filter(
    (s) => Number(s.entryYear) === startYr
  ).length;

  const yearAttendance = data.attendance.filter((a) => {
    if (a.targetType !== 'Siswa') return false;
    const ymd = a.date || extractIsoDateFromUnknown(a.createdAt);
    return isDateInRange(ymd, bounds.startDate, bounds.endDate);
  });
  const attendancePresentCount = yearAttendance.filter(
    (a) => a.status === 'Hadir' || a.status === 'Terlambat'
  ).length;
  const attendancePct =
    yearAttendance.length > 0
      ? Number(((attendancePresentCount / yearAttendance.length) * 100).toFixed(1))
      : 0;

  const yearFinance = data.financeRecords.filter((f) => {
    const ymd = f.paymentDate || f.dueDate || extractIsoDateFromUnknown(f.createdAt);
    return isDateInRange(ymd, bounds.startDate, bounds.endDate);
  });

  const incomeRecords = yearFinance.filter(
    (f) => f.recordType === 'Tagihan' || f.recordType === 'Pemasukan'
  );
  const revenue = incomeRecords.reduce((sum, f) => sum + (f.paidAmount || 0), 0);
  const expense = yearFinance
    .filter((f) => f.recordType === 'Pengeluaran')
    .reduce((sum, f) => sum + (f.amount || 0), 0);

  return {
    yearLabel,
    startDate: bounds.startDate,
    endDate: bounds.endDate,
    totalStudents: yearStudents.length,
    activeStudents,
    newIntakeStudents,
    attendancePct,
    attendancePresentCount,
    attendanceTotalRecords: yearAttendance.length,
    revenue,
    expense,
    netCashflow: revenue - expense,
    incomeTransactionCount: incomeRecords.filter((f) => (f.paidAmount || 0) > 0).length,
  };
}

const ACADEMIC_CALENDAR_MONTHS: { monthNumber: number; label: string }[] = [
  { monthNumber: 7, label: 'Jul' },
  { monthNumber: 8, label: 'Agu' },
  { monthNumber: 9, label: 'Sep' },
  { monthNumber: 10, label: 'Okt' },
  { monthNumber: 11, label: 'Nov' },
  { monthNumber: 12, label: 'Des' },
  { monthNumber: 1, label: 'Jan' },
  { monthNumber: 2, label: 'Feb' },
  { monthNumber: 3, label: 'Mar' },
  { monthNumber: 4, label: 'Apr' },
  { monthNumber: 5, label: 'Mei' },
  { monthNumber: 6, label: 'Jun' },
];

export function computeAcademicYearComparison(
  data: Pick<DashboardLiveData, 'academicYears' | 'students' | 'attendance' | 'financeRecords'>,
  settings: SchoolSettings | null,
  selectedCurrentYear?: string,
  selectedPreviousYear?: string
): AcademicYearComparisonResult {
  const availableYearOptions = collectAvailableAcademicYearLabels(
    settings,
    data.academicYears
  );
  const currentLabel =
    selectedCurrentYear ||
    settings?.activeAcademicYear ||
    availableYearOptions[0] ||
    '2026/2027';
  const previousLabel =
    selectedPreviousYear || getPreviousAcademicYearLabel(currentLabel);

  const current = computeSnapshotForAcademicYear(currentLabel, data);
  const previous = computeSnapshotForAcademicYear(previousLabel, data);

  const calcPct = (currVal: number, prevVal: number): number | null => {
    if (prevVal <= 0) return currVal > 0 ? 100 : null;
    return Number((((currVal - prevVal) / prevVal) * 100).toFixed(1));
  };

  // Build 12-month academic year breakdown (Jul -> Jun)
  const monthlySeries: AcademicYearMonthlyComparisonPoint[] = ACADEMIC_CALENDAR_MONTHS.map(
    ({ monthNumber, label }) => {
      const monthStr = String(monthNumber).padStart(2, '0');

      const sumRevenueForMonth = (startDate: string, endDate: string) =>
        data.financeRecords
          .filter((f) => {
            if (f.recordType !== 'Tagihan' && f.recordType !== 'Pemasukan') return false;
            const ymd = f.paymentDate || f.dueDate || extractIsoDateFromUnknown(f.createdAt);
            return isDateInRange(ymd, startDate, endDate) && ymd.slice(5, 7) === monthStr;
          })
          .reduce((s, f) => s + (f.paidAmount || 0), 0);

      const calcAttPctForMonth = (startDate: string, endDate: string) => {
        const rows = data.attendance.filter((a) => {
          if (a.targetType !== 'Siswa') return false;
          const ymd = a.date || extractIsoDateFromUnknown(a.createdAt);
          return isDateInRange(ymd, startDate, endDate) && ymd.slice(5, 7) === monthStr;
        });
        if (rows.length === 0) return 0;
        const present = rows.filter(
          (a) => a.status === 'Hadir' || a.status === 'Terlambat'
        ).length;
        return Number(((present / rows.length) * 100).toFixed(1));
      };

      const prevRev = sumRevenueForMonth(previous.startDate, previous.endDate);
      const currRev = sumRevenueForMonth(current.startDate, current.endDate);

      return {
        monthLabel: label,
        prevRevenueJuta: Number((prevRev / 1_000_000).toFixed(2)),
        currRevenueJuta: Number((currRev / 1_000_000).toFixed(2)),
        prevAttendancePct: calcAttPctForMonth(previous.startDate, previous.endDate),
        currAttendancePct: calcAttPctForMonth(current.startDate, current.endDate),
      };
    }
  );

  return {
    availableYearOptions,
    current,
    previous,
    deltas: {
      studentsDiff: current.totalStudents - previous.totalStudents,
      studentsPct: calcPct(current.totalStudents, previous.totalStudents),
      attendancePointsDiff: Number(
        (current.attendancePct - previous.attendancePct).toFixed(1)
      ),
      revenueDiff: current.revenue - previous.revenue,
      revenuePct: calcPct(current.revenue, previous.revenue),
      netCashflowDiff: current.netCashflow - previous.netCashflow,
    },
    monthlySeries,
  };
}

