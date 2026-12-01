import { fetchCollectionSafe, getActiveSchoolId, where } from './firebase.ts';
import type {
  AcademicYear,
  Admission,
  AlumniDiscussionGroup,
  AlumniDiscussionPost,
  AlumniPollVote,
  AlumniRecord,
  AlumniReunionPoll,
  Announcement,
  Attendance,
  AuditLog,
  Book,
  BookLoan,
  ElearningItem,
  Employee,
  Extracurricular,
  FinanceRecord,
  GradeRecord,
  HelpFaq,
  InventoryItem,
  PayrollLeave,
  RolePermission,
  Schedule,
  SchoolClass,
  SchoolSettings,
  Student,
  Subject,
  Submission,
  UserProfile,
} from '../types/edusmart.ts';

const BOOTSTRAP_ADMIN_EMAIL = 'alianahtkit@gmail.com';

export type BackupCollectionKey =
  | 'school_settings'
  | 'users'
  | 'role_permissions'
  | 'audit_logs'
  | 'academic_years'
  | 'classes'
  | 'subjects'
  | 'schedules'
  | 'students'
  | 'admissions'
  | 'alumni_records'
  | 'alumni_groups'
  | 'alumni_posts'
  | 'alumni_polls'
  | 'alumni_poll_votes'
  | 'extracurriculars'
  | 'employees'
  | 'payroll_leaves'
  | 'attendance'
  | 'elearning_items'
  | 'submissions'
  | 'grades'
  | 'finance_records'
  | 'books'
  | 'book_loans'
  | 'inventory'
  | 'announcements'
  | 'help_faqs';

export type BackupCategoryId = 'config' | 'academic' | 'learning' | 'operations';

export interface BackupCollectionMeta {
  key: BackupCollectionKey;
  label: string;
  category: BackupCategoryId;
  categoryLabel: string;
  containsSensitivePii?: boolean;
}

export const BACKUP_COLLECTION_CATALOG: BackupCollectionMeta[] = [
  { key: 'school_settings', label: 'Konfigurasi Sekolah & Keamanan', category: 'config', categoryLabel: 'Konfigurasi & Keamanan' },
  { key: 'users', label: 'Akun Pengguna & Peran (RBAC)', category: 'config', categoryLabel: 'Konfigurasi & Keamanan', containsSensitivePii: true },
  { key: 'role_permissions', label: 'Matriks Hak Akses Role', category: 'config', categoryLabel: 'Konfigurasi & Keamanan' },
  { key: 'audit_logs', label: 'Riwayat Audit Keamanan', category: 'config', categoryLabel: 'Konfigurasi & Keamanan', containsSensitivePii: true },

  { key: 'students', label: 'Data Induk Siswa', category: 'academic', categoryLabel: 'Akademik & Kesiswaan', containsSensitivePii: true },
  { key: 'academic_years', label: 'Tahun Ajaran & Hari Libur', category: 'academic', categoryLabel: 'Akademik & Kesiswaan' },
  { key: 'classes', label: 'Kelas & Rombongan Belajar', category: 'academic', categoryLabel: 'Akademik & Kesiswaan' },
  { key: 'subjects', label: 'Mata Pelajaran & KKM', category: 'academic', categoryLabel: 'Akademik & Kesiswaan' },
  { key: 'schedules', label: 'Jadwal Pelajaran', category: 'academic', categoryLabel: 'Akademik & Kesiswaan' },
  { key: 'admissions', label: 'Pendaftaran PPDB', category: 'academic', categoryLabel: 'Akademik & Kesiswaan', containsSensitivePii: true },
  { key: 'alumni_records', label: 'Data Alumni & Lulusan', category: 'academic', categoryLabel: 'Akademik & Kesiswaan', containsSensitivePii: true },
  { key: 'alumni_groups', label: 'Grup Diskusi Alumni', category: 'academic', categoryLabel: 'Akademik & Kesiswaan' },
  { key: 'alumni_posts', label: 'Diskusi Forum Angkatan Alumni', category: 'academic', categoryLabel: 'Akademik & Kesiswaan' },
  { key: 'alumni_polls', label: 'Polling Acara Reuni Alumni', category: 'academic', categoryLabel: 'Akademik & Kesiswaan' },
  { key: 'alumni_poll_votes', label: 'Suara Polling Reuni Alumni', category: 'academic', categoryLabel: 'Akademik & Kesiswaan' },
  { key: 'extracurriculars', label: 'Ekstrakurikuler & Prestasi', category: 'academic', categoryLabel: 'Akademik & Kesiswaan' },

  { key: 'attendance', label: 'Absensi Siswa & Guru', category: 'learning', categoryLabel: 'Pembelajaran & Penilaian' },
  { key: 'elearning_items', label: 'Materi, Tugas & Ujian CBT', category: 'learning', categoryLabel: 'Pembelajaran & Penilaian' },
  { key: 'submissions', label: 'Pengumpulan Tugas & Nilai CBT', category: 'learning', categoryLabel: 'Pembelajaran & Penilaian' },
  { key: 'grades', label: 'Nilai Akademik & Rapor', category: 'learning', categoryLabel: 'Pembelajaran & Penilaian' },
  { key: 'announcements', label: 'Pengumuman & Komunikasi', category: 'learning', categoryLabel: 'Pembelajaran & Penilaian' },
  { key: 'help_faqs', label: 'Pusat Bantuan & FAQ Pengguna', category: 'learning', categoryLabel: 'Pembelajaran & Penilaian' },

  { key: 'employees', label: 'Data Guru & Tenaga Kependidikan', category: 'operations', categoryLabel: 'Kepegawaian, Keuangan & Sarpras', containsSensitivePii: true },
  { key: 'payroll_leaves', label: 'Penggajian & Cuti Pegawai', category: 'operations', categoryLabel: 'Kepegawaian, Keuangan & Sarpras', containsSensitivePii: true },
  { key: 'finance_records', label: 'Keuangan, SPP & Kas Sekolah', category: 'operations', categoryLabel: 'Kepegawaian, Keuangan & Sarpras', containsSensitivePii: true },
  { key: 'books', label: 'Katalog Buku Perpustakaan', category: 'operations', categoryLabel: 'Kepegawaian, Keuangan & Sarpras' },
  { key: 'book_loans', label: 'Sirkulasi Peminjaman Buku', category: 'operations', categoryLabel: 'Kepegawaian, Keuangan & Sarpras' },
  { key: 'inventory', label: 'Inventaris & Aset Sekolah', category: 'operations', categoryLabel: 'Kepegawaian, Keuangan & Sarpras' },
];

export type BackupCollectionsMap = Record<BackupCollectionKey, Record<string, unknown>[]>;

export interface SchoolBackupMetadata {
  application: 'Aplikasi Manajemen Sekolah' | 'EDUSMART';
  format: 'edusmart-school-backup';
  schemaVersion: '2.0';
  schoolId: string;
  schoolName: string;
  npsn: string;
  activeAcademicYear: string;
  exportedAt: string;
  exportedBy: {
    uid: string;
    displayName: string;
    email: string;
    role: string;
  };
  backupScope: 'full' | 'selective';
  includedCollections: BackupCollectionKey[];
  totalCollections: number;
  totalRecords: number;
  recordCounts: Record<string, number>;
  sensitiveDataMasked: boolean;
  checksumSha256: string;
}

export interface SchoolBackupPackage {
  metadata: SchoolBackupMetadata;
  data: Partial<BackupCollectionsMap>;
}

export interface BackupVerificationResult {
  isValid: boolean;
  formatVersion: '2.0' | '1.0-legacy';
  schoolName: string;
  npsn: string;
  exportedAt: string;
  exportedByLabel: string;
  totalCollections: number;
  totalRecords: number;
  checksumExpected: string;
  checksumActual: string;
  checksumStatus: 'verified' | 'mismatch' | 'unavailable';
  sensitiveDataMasked: boolean;
  collectionCounts: { key: string; label: string; count: number }[];
  errorMessage?: string;
}

/**
 * Recursively converts Firestore Timestamp objects and non-plain values
 * into portable JSON-friendly primitives (ISO-8601 strings for timestamps).
 */
export function normalizeFirestoreValue(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map((item) => normalizeFirestoreValue(item));
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (typeof (obj as { toDate?: unknown }).toDate === 'function') {
      try {
        return (obj as { toDate: () => Date }).toDate().toISOString();
      } catch {
        return String(value);
      }
    }
    if (typeof obj.seconds === 'number' && typeof obj.nanoseconds === 'number') {
      const ms = obj.seconds * 1000 + Math.floor(obj.nanoseconds / 1_000_000);
      return new Date(ms).toISOString();
    }
    const clean: Record<string, unknown> = {};
    for (const key of Object.keys(obj).sort()) {
      const v = obj[key];
      if (typeof v !== 'function' && v !== undefined) {
        clean[key] = normalizeFirestoreValue(v);
      }
    }
    return clean;
  }
  return value;
}

function maskEmail(raw: string): string {
  const parts = raw.split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  const visible = local.slice(0, 2);
  return `${visible}***@${domain}`;
}

function maskPhone(raw: string): string {
  if (!raw) return '';
  if (raw.length <= 4) return '****';
  return `${raw.slice(0, 3)}****${raw.slice(-2)}`;
}

function sanitizeRecordForBackup(record: Record<string, unknown>, maskPii: boolean): Record<string, unknown> {
  const normalized = normalizeFirestoreValue(record) as Record<string, unknown>;
  if (!maskPii) return normalized;

  const masked: Record<string, unknown> = { ...normalized };
  for (const key of ['email', 'actorEmail', 'parentEmail']) {
    if (typeof masked[key] === 'string' && masked[key]) {
      masked[key] = maskEmail(masked[key] as string);
    }
  }
  for (const key of ['phone', 'parentPhone']) {
    if (typeof masked[key] === 'string' && masked[key]) {
      masked[key] = maskPhone(masked[key] as string);
    }
  }
  if (typeof masked.address === 'string' && masked.address) {
    masked.address = '[Disamarkan untuk keamanan]';
  }
  return masked;
}

export async function computeSha256Hex(content: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(content);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback deterministic digest if Web Crypto subtle is unavailable
  let h1 = 0x811c9dc5;
  for (let i = 0; i < content.length; i++) {
    h1 ^= content.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return `fnv1a_${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export function buildFallbackCollectionsMap(raw: Record<string, unknown>): BackupCollectionsMap {
  const toArray = (v: unknown): Record<string, unknown>[] => {
    if (Array.isArray(v)) return v as Record<string, unknown>[];
    if (v && typeof v === 'object') return [v as Record<string, unknown>];
    return [];
  };

  return {
    school_settings: toArray(raw.settings),
    users: toArray(raw.users),
    role_permissions: toArray(raw.rolePermissions),
    audit_logs: toArray(raw.auditLogs),
    academic_years: toArray(raw.academicYears),
    classes: toArray(raw.classes),
    subjects: toArray(raw.subjects),
    schedules: toArray(raw.schedules),
    students: toArray(raw.students),
    admissions: toArray(raw.admissions),
    alumni_records: toArray(raw.alumniRecords),
    alumni_groups: toArray(raw.alumniGroups),
    alumni_posts: toArray(raw.alumniPosts),
    alumni_polls: toArray(raw.alumniPolls),
    alumni_poll_votes: toArray(raw.alumniPollVotes),
    extracurriculars: toArray(raw.extracurriculars),
    employees: toArray(raw.employees),
    payroll_leaves: toArray(raw.payrollLeaves),
    attendance: toArray(raw.attendance),
    elearning_items: toArray(raw.elearningItems),
    submissions: toArray(raw.submissions),
    grades: toArray(raw.grades),
    finance_records: toArray(raw.financeRecords),
    books: toArray(raw.books),
    book_loans: toArray(raw.bookLoans),
    inventory: toArray(raw.inventory),
    announcements: toArray(raw.announcements),
    help_faqs: toArray(raw.helpFaqs),
  };
}

export async function fetchLiveBackupSnapshot(userProfile: UserProfile): Promise<BackupCollectionsMap> {
  const activeSchoolId = getActiveSchoolId();
  const schoolFilter = [where('schoolId', '==', activeSchoolId)];
  const isBootstrapAdmin = userProfile.email === BOOTSTRAP_ADMIN_EMAIL;
  const piiFilter = isBootstrapAdmin ? schoolFilter : [where('createdBy', '==', userProfile.uid)];

  const [
    schoolSettings,
    rolePermissions,
    academicYears,
    classes,
    subjects,
    schedules,
    elearningItems,
    books,
    bookLoans,
    inventory,
    extracurriculars,
    announcements,
    helpFaqs,
    users,
    students,
    employees,
    attendance,
    submissions,
    grades,
    financeRecords,
    admissions,
    payrollLeaves,
    auditLogs,
    alumniRecords,
    alumniGroups,
    alumniPosts,
    alumniPolls,
    alumniPollVotes,
  ] = await Promise.all([
    fetchCollectionSafe<SchoolSettings>('school_settings', schoolFilter),
    fetchCollectionSafe<RolePermission>('role_permissions', schoolFilter),
    fetchCollectionSafe<AcademicYear>('academic_years', schoolFilter),
    fetchCollectionSafe<SchoolClass>('classes', schoolFilter),
    fetchCollectionSafe<Subject>('subjects', schoolFilter),
    fetchCollectionSafe<Schedule>('schedules', schoolFilter),
    fetchCollectionSafe<ElearningItem>('elearning_items', schoolFilter),
    fetchCollectionSafe<Book>('books', schoolFilter),
    fetchCollectionSafe<BookLoan>('book_loans', schoolFilter),
    fetchCollectionSafe<InventoryItem>('inventory', schoolFilter),
    fetchCollectionSafe<Extracurricular>('extracurriculars', schoolFilter),
    fetchCollectionSafe<Announcement>('announcements', schoolFilter),
    fetchCollectionSafe<HelpFaq>('help_faqs', schoolFilter),
    isBootstrapAdmin
      ? fetchCollectionSafe<UserProfile>('users')
      : fetchCollectionSafe<UserProfile>('users', [where('uid', '==', userProfile.uid)]),
    fetchCollectionSafe<Student>('students', piiFilter),
    fetchCollectionSafe<Employee>('employees', piiFilter),
    fetchCollectionSafe<Attendance>('attendance', piiFilter),
    fetchCollectionSafe<Submission>('submissions', piiFilter),
    fetchCollectionSafe<GradeRecord>('grades', piiFilter),
    fetchCollectionSafe<FinanceRecord>('finance_records', piiFilter),
    fetchCollectionSafe<Admission>('admissions', piiFilter),
    fetchCollectionSafe<PayrollLeave>('payroll_leaves', piiFilter),
    isBootstrapAdmin
      ? fetchCollectionSafe<AuditLog>('audit_logs', schoolFilter)
      : fetchCollectionSafe<AuditLog>('audit_logs', [where('actorUid', '==', userProfile.uid)]),
    fetchCollectionSafe<AlumniRecord>('alumni_records', piiFilter),
    fetchCollectionSafe<AlumniDiscussionGroup>('alumni_groups', schoolFilter),
    fetchCollectionSafe<AlumniDiscussionPost>('alumni_posts', schoolFilter),
    fetchCollectionSafe<AlumniReunionPoll>('alumni_polls', schoolFilter),
    fetchCollectionSafe<AlumniPollVote>('alumni_poll_votes', schoolFilter),
  ]);

  const bySchool = <T extends { schoolId?: string }>(rows: T[]) =>
    rows.filter((r) => r.schoolId === activeSchoolId);

  return {
    school_settings: schoolSettings as unknown as Record<string, unknown>[],
    users: users as unknown as Record<string, unknown>[],
    role_permissions: rolePermissions as unknown as Record<string, unknown>[],
    audit_logs: bySchool(auditLogs) as unknown as Record<string, unknown>[],
    academic_years: academicYears as unknown as Record<string, unknown>[],
    classes: classes as unknown as Record<string, unknown>[],
    subjects: subjects as unknown as Record<string, unknown>[],
    schedules: schedules as unknown as Record<string, unknown>[],
    students: bySchool(students) as unknown as Record<string, unknown>[],
    admissions: bySchool(admissions) as unknown as Record<string, unknown>[],
    alumni_records: bySchool(alumniRecords) as unknown as Record<string, unknown>[],
    alumni_groups: alumniGroups as unknown as Record<string, unknown>[],
    alumni_posts: alumniPosts as unknown as Record<string, unknown>[],
    alumni_polls: alumniPolls as unknown as Record<string, unknown>[],
    alumni_poll_votes: alumniPollVotes as unknown as Record<string, unknown>[],
    extracurriculars: extracurriculars as unknown as Record<string, unknown>[],
    employees: bySchool(employees) as unknown as Record<string, unknown>[],
    payroll_leaves: bySchool(payrollLeaves) as unknown as Record<string, unknown>[],
    attendance: bySchool(attendance) as unknown as Record<string, unknown>[],
    elearning_items: elearningItems as unknown as Record<string, unknown>[],
    submissions: bySchool(submissions) as unknown as Record<string, unknown>[],
    grades: bySchool(grades) as unknown as Record<string, unknown>[],
    finance_records: bySchool(financeRecords) as unknown as Record<string, unknown>[],
    books: books as unknown as Record<string, unknown>[],
    book_loans: bookLoans as unknown as Record<string, unknown>[],
    inventory: inventory as unknown as Record<string, unknown>[],
    announcements: announcements as unknown as Record<string, unknown>[],
    help_faqs: helpFaqs as unknown as Record<string, unknown>[],
  };
}

export async function buildSchoolBackupPackage(params: {
  collectionsMap: BackupCollectionsMap;
  selectedCollections: BackupCollectionKey[];
  settings: SchoolSettings | null;
  userProfile: UserProfile;
  maskSensitiveData?: boolean;
}): Promise<SchoolBackupPackage> {
  const { collectionsMap, selectedCollections, settings, userProfile, maskSensitiveData = false } = params;

  const data: Partial<BackupCollectionsMap> = {};
  const recordCounts: Record<string, number> = {};
  let totalRecords = 0;

  for (const key of selectedCollections) {
    const items = Array.isArray(collectionsMap[key]) ? collectionsMap[key] : [];
    const cleaned = items.map((item) => sanitizeRecordForBackup(item, maskSensitiveData));
    data[key] = cleaned;
    recordCounts[key] = cleaned.length;
    totalRecords += cleaned.length;
  }

  const serializedData = JSON.stringify(data);
  const checksumSha256 = await computeSha256Hex(serializedData);

  const metadata: SchoolBackupMetadata = {
    application: 'Aplikasi Manajemen Sekolah',
    format: 'edusmart-school-backup',
    schemaVersion: '2.0',
    schoolId: getActiveSchoolId(),
    schoolName: settings?.schoolName || 'SMA Panca Moral - Cikampek',
    npsn: settings?.npsn || '-',
    activeAcademicYear: settings?.activeAcademicYear || '-',
    exportedAt: new Date().toISOString(),
    exportedBy: {
      uid: userProfile.uid,
      displayName: userProfile.displayName,
      email: userProfile.email,
      role: userProfile.role,
    },
    backupScope: selectedCollections.length === BACKUP_COLLECTION_CATALOG.length ? 'full' : 'selective',
    includedCollections: selectedCollections,
    totalCollections: selectedCollections.length,
    totalRecords,
    recordCounts,
    sensitiveDataMasked: maskSensitiveData,
    checksumSha256,
  };

  return { metadata, data };
}

export async function verifyBackupJsonFile(rawText: string): Promise<BackupVerificationResult> {
  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Struktur JSON bukan objek backup yang valid.');
  }

  const labelMap = new Map(BACKUP_COLLECTION_CATALOG.map((c) => [c.key as string, c.label]));

  // Structured v2.0 format check
  if (
    parsed.metadata &&
    typeof parsed.metadata === 'object' &&
    parsed.data &&
    typeof parsed.data === 'object' &&
    (parsed.metadata as Record<string, unknown>).format === 'edusmart-school-backup'
  ) {
    const meta = parsed.metadata as Record<string, unknown>;
    const dataObj = parsed.data as Record<string, unknown>;
    const expectedChecksum = typeof meta.checksumSha256 === 'string' ? meta.checksumSha256 : '';
    const actualChecksum = expectedChecksum ? await computeSha256Hex(JSON.stringify(dataObj)) : '';
    const checksumStatus: BackupVerificationResult['checksumStatus'] = !expectedChecksum
      ? 'unavailable'
      : expectedChecksum === actualChecksum
      ? 'verified'
      : 'mismatch';

    const collectionCounts: { key: string; label: string; count: number }[] = [];
    let totalRecords = 0;

    for (const [key, val] of Object.entries(dataObj)) {
      const count = Array.isArray(val) ? val.length : val ? 1 : 0;
      totalRecords += count;
      collectionCounts.push({
        key,
        label: labelMap.get(key) || key,
        count,
      });
    }

    const exportedBy = meta.exportedBy as Record<string, unknown> | undefined;
    const exportedByLabel = exportedBy
      ? `${String(exportedBy.displayName || 'Admin')} (${String(exportedBy.email || '-')})`
      : 'Administrator';

    return {
      isValid: checksumStatus !== 'mismatch' && collectionCounts.length > 0,
      formatVersion: '2.0',
      schoolName: String(meta.schoolName || 'Aplikasi Manajemen Sekolah'),
      npsn: String(meta.npsn || '-'),
      exportedAt: String(meta.exportedAt || ''),
      exportedByLabel,
      totalCollections: collectionCounts.length,
      totalRecords,
      checksumExpected: expectedChecksum,
      checksumActual: actualChecksum,
      checksumStatus,
      sensitiveDataMasked: Boolean(meta.sensitiveDataMasked),
      collectionCounts,
    };
  }

  // Legacy v1 flat format fallback
  const keys = Object.keys(parsed);
  if (keys.length === 0) {
    throw new Error('File JSON tidak berisi koleksi data sekolah.');
  }

  const collectionCounts: { key: string; label: string; count: number }[] = [];
  let totalRecords = 0;
  for (const [key, val] of Object.entries(parsed)) {
    const count = Array.isArray(val) ? val.length : val ? 1 : 0;
    totalRecords += count;
    collectionCounts.push({
      key,
      label: labelMap.get(key) || key,
      count,
    });
  }

  return {
    isValid: collectionCounts.length > 0,
    formatVersion: '1.0-legacy',
    schoolName: 'Arsip Aplikasi Manajemen Sekolah (Format v1.0)',
    npsn: '-',
    exportedAt: '',
    exportedByLabel: 'Tidak tercatat pada format v1.0',
    totalCollections: collectionCounts.length,
    totalRecords,
    checksumExpected: '',
    checksumActual: '',
    checksumStatus: 'unavailable',
    sensitiveDataMasked: false,
    collectionCounts,
  };
}
