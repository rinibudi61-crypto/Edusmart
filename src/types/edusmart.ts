import type { BrandThemeId } from '../lib/themes.ts';

export type UserRole =
  | 'super_admin'
  | 'admin_sekolah'
  | 'kepala_sekolah'
  | 'wakil_kepala'
  | 'guru'
  | 'wali_kelas'
  | 'bendahara'
  | 'staff_tu'
  | 'siswa'
  | 'orang_tua';

export type ModuleKey =
  | 'dashboard'
  | 'students'
  | 'employees'
  | 'academics'
  | 'attendance'
  | 'elearning'
  | 'grades'
  | 'finance'
  | 'library'
  | 'inventory'
  | 'ppdb'
  | 'alumni'
  | 'extracurricular'
  | 'communication'
  | 'reports'
  | 'parent_portal'
  | 'help_center'
  | 'settings';

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  admin_sekolah: 'Admin Sekolah',
  kepala_sekolah: 'Kepala Sekolah',
  wakil_kepala: 'Wakil Kepala Sekolah',
  guru: 'Guru',
  wali_kelas: 'Wali Kelas',
  bendahara: 'Bendahara',
  staff_tu: 'Staff Tata Usaha',
  siswa: 'Siswa',
  orang_tua: 'Orang Tua / Wali Murid',
};

export const ALL_ROLES: UserRole[] = [
  'super_admin',
  'admin_sekolah',
  'kepala_sekolah',
  'wakil_kepala',
  'guru',
  'wali_kelas',
  'bendahara',
  'staff_tu',
  'siswa',
  'orang_tua',
];

export const DEFAULT_ROLE_MODULES: Record<UserRole, ModuleKey[]> = {
  super_admin: [
    'dashboard', 'students', 'employees', 'academics', 'attendance',
    'elearning', 'grades', 'finance', 'library', 'inventory',
    'ppdb', 'alumni', 'extracurricular', 'communication', 'reports', 'parent_portal', 'help_center', 'settings',
  ],
  admin_sekolah: [
    'dashboard', 'students', 'employees', 'academics', 'attendance',
    'elearning', 'grades', 'finance', 'library', 'inventory',
    'ppdb', 'alumni', 'extracurricular', 'communication', 'reports', 'help_center', 'settings',
  ],
  kepala_sekolah: [
    'dashboard', 'students', 'employees', 'academics', 'attendance',
    'grades', 'finance', 'ppdb', 'alumni', 'extracurricular', 'communication', 'reports', 'help_center', 'settings',
  ],
  wakil_kepala: [
    'dashboard', 'students', 'employees', 'academics', 'attendance',
    'elearning', 'grades', 'alumni', 'extracurricular', 'communication', 'reports', 'help_center',
  ],
  guru: [
    'dashboard', 'students', 'academics', 'attendance', 'elearning',
    'grades', 'alumni', 'extracurricular', 'communication', 'help_center',
  ],
  wali_kelas: [
    'dashboard', 'students', 'academics', 'attendance', 'elearning',
    'grades', 'alumni', 'extracurricular', 'communication', 'reports', 'help_center',
  ],
  bendahara: [
    'dashboard', 'students', 'employees', 'finance', 'communication', 'reports', 'help_center',
  ],
  staff_tu: [
    'dashboard', 'students', 'employees', 'academics', 'library',
    'inventory', 'ppdb', 'alumni', 'communication', 'reports', 'help_center',
  ],
  siswa: [
    'dashboard', 'academics', 'attendance', 'elearning', 'grades',
    'library', 'alumni', 'extracurricular', 'communication', 'help_center',
  ],
  orang_tua: [
    'parent_portal', 'communication', 'help_center',
  ],
};

export type SchoolLevel = 'SD' | 'SMP' | 'SMA' | 'SMK';

export interface SchoolSettings {
  id?: string;
  schoolName: string;
  npsn: string;
  level: SchoolLevel;
  address: string;
  phone: string;
  email: string;
  principalName: string;
  activeAcademicYear: string;
  activeSemester: 'Ganjil' | 'Genap';
  schoolHours: string;
  monthlyTuitionFee: number;
  documentNumberFormat: string;
  letterheadText: string;
  reportTemplate: string;
  integrations: string;
  themePreset?: BrandThemeId;
  passwordMinLength?: number;
  passwordRequireUppercase?: boolean;
  passwordRequireNumber?: boolean;
  passwordRequireSpecialChar?: boolean;
  passwordExpirationDays?: number;
  bookLowStockThreshold?: number;
  inventoryLowStockThreshold?: number;
  logoUrl?: string;
  loginBackgroundUrl?: string;
  schoolId: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface UserProfile {
  id?: string;
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  phone: string;
  linkedStudentId: string;
  photoUrl: string;
  status: 'Aktif' | 'Nonaktif';
  passwordUpdatedAt?: string;
  schoolId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RolePermission {
  id?: string;
  roleId: UserRole;
  roleName: string;
  description: string;
  allowedModules: ModuleKey[];
  canWriteModules: ModuleKey[];
  schoolId: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface AcademicYear {
  id?: string;
  name: string;
  semester: 'Ganjil' | 'Genap';
  isActive: boolean;
  startDate: string;
  endDate: string;
  holidays: string[];
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface SchoolClass {
  id?: string;
  name: string;
  level: string;
  major: string;
  homeroomTeacherId: string;
  homeroomTeacherName: string;
  academicYear: string;
  capacity: number;
  room: string;
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface Subject {
  id?: string;
  code: string;
  name: string;
  category: string;
  teacherId: string;
  teacherName: string;
  weeklyHours: number;
  kkm: number;
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface Schedule {
  id?: string;
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  teacherId: string;
  teacherName: string;
  dayOfWeek: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu';
  startTime: string;
  endTime: string;
  room: string;
  academicYear: string;
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface Student {
  id?: string;
  nis: string;
  nisn: string;
  fullName: string;
  gender: 'Laki-laki' | 'Perempuan';
  birthPlace: string;
  birthDate: string;
  religion: string;
  address: string;
  phone: string;
  email: string;
  fatherName: string;
  motherName: string;
  guardianName: string;
  parentOccupation: string;
  parentPhone: string;
  parentUid: string;
  studentUid: string;
  entryYear: string;
  classId: string;
  className: string;
  major: string;
  status: 'Aktif' | 'Tidak Aktif' | 'Mutasi' | 'Lulus';
  educationHistory: string;
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Employee {
  id?: string;
  nip: string;
  type: 'Guru' | 'Tenaga Kependidikan';
  fullName: string;
  position: string;
  subjects: string;
  lastEducation: string;
  employmentStatus: 'PNS' | 'PPPK' | 'GTY' | 'GTT' | 'Tetap Yayasan' | 'Honorer';
  phone: string;
  email: string;
  address: string;
  workHistory: string;
  baseSalary: number;
  allowance: number;
  leaveDaysRemaining: number;
  status: 'Aktif' | 'Cuti' | 'Nonaktif';
  employeeUid: string;
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface Attendance {
  id?: string;
  targetType: 'Siswa' | 'Guru';
  targetId: string;
  targetName: string;
  classId: string;
  className: string;
  subjectName: string;
  date: string;
  status: 'Hadir' | 'Izin' | 'Sakit' | 'Alpa' | 'Terlambat' | 'Pulang Awal';
  notes: string;
  permitLetterName: string;
  method: 'Manual' | 'QR Code' | 'RFID';
  parentUid: string;
  studentUid: string;
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface ElearningItem {
  id?: string;
  itemType: 'Materi' | 'Tugas' | 'Kuis' | 'Ujian';
  title: string;
  subjectName: string;
  classId: string;
  className: string;
  teacherName: string;
  description: string;
  resourceType: 'PDF' | 'Video' | 'Dokumen' | 'CBT';
  resourceUrl: string;
  dueDate: string;
  questions: string[]; // encoded JSON string per question: "Pertanyaan|OpsiA|OpsiB|OpsiC|OpsiD|KunciIndex|Pembahasan"
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface Submission {
  id?: string;
  itemId: string;
  itemTitle: string;
  itemType: 'Tugas' | 'Kuis' | 'Ujian';
  studentId: string;
  studentName: string;
  classId: string;
  answerText: string;
  fileName: string;
  answers: string[];
  score: number;
  feedback: string;
  status: 'Dikumpulkan' | 'Dinilai';
  parentUid: string;
  studentUid: string;
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface GradeRecord {
  id?: string;
  studentId: string;
  studentName: string;
  nis: string;
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  semester: 'Ganjil' | 'Genap';
  academicYear: string;
  tugas: number;
  harian: number;
  praktik: number;
  proyek: number;
  uts: number;
  uas: number;
  finalScore: number;
  predicate: 'A' | 'B' | 'C' | 'D';
  competencyDesc: string;
  attitude: string;
  extracurricularNote: string;
  homeroomNote: string;
  validationStatus: 'Draft' | 'Disetujui Wali Kelas' | 'Disetujui Kepala Sekolah';
  parentUid: string;
  studentUid: string;
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface FinanceRecord {
  id?: string;
  recordType: 'Tagihan' | 'Pemasukan' | 'Pengeluaran';
  category: string;
  title: string;
  studentId: string;
  studentName: string;
  className: string;
  amount: number;
  paidAmount: number;
  status: 'Lunas' | 'Cicilan' | 'Belum Lunas' | 'Tercatat';
  dueDate: string;
  paymentDate: string;
  paymentMethod: string;
  receiptNo: string;
  parentUid: string;
  studentUid: string;
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface Book {
  id?: string;
  isbn: string;
  title: string;
  category: string;
  author: string;
  publisher: string;
  year: number;
  stock: number;
  availableStock: number;
  shelfCode: string;
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface BookLoan {
  id?: string;
  bookId: string;
  bookTitle: string;
  memberId: string;
  memberName: string;
  memberClass: string;
  loanDate: string;
  dueDate: string;
  returnDate: string;
  fineAmount: number;
  status: 'Dipinjam' | 'Dikembalikan' | 'Terlambat';
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface InventoryItem {
  id?: string;
  code: string;
  name: string;
  category: string;
  quantity: number;
  condition: 'Baik' | 'Rusak Ringan' | 'Rusak Berat';
  location: string;
  purchaseYear: number;
  assetValue: number;
  maintenanceHistory: string;
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface Admission {
  id?: string;
  registrationNo: string;
  fullName: string;
  nisn: string;
  gender: 'Laki-laki' | 'Perempuan';
  birthDate: string;
  originSchool: string;
  parentName: string;
  parentPhone: string;
  parentEmail: string;
  desiredMajor: string;
  documentStatus: 'Belum Lengkap' | 'Lengkap' | 'Terverifikasi';
  adminScore: number;
  academicScore: number;
  status: 'Pendaftar Baru' | 'Lolos Administrasi' | 'Lulus Seleksi' | 'Daftar Ulang' | 'Diterima Aktif' | 'Tidak Lulus';
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface Extracurricular {
  id?: string;
  name: string;
  coachName: string;
  scheduleDay: string;
  scheduleTime: string;
  location: string;
  memberCount: number;
  membersNote: string;
  achievements: string;
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface Announcement {
  id?: string;
  type: 'Pengumuman' | 'Kegiatan' | 'Pesan';
  title: string;
  content: string;
  audience: 'Semua' | 'Guru' | 'Siswa' | 'Orang Tua';
  eventDate: string;
  channel: 'Aplikasi' | 'WhatsApp' | 'Email';
  senderName: string;
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface PayrollLeave {
  id?: string;
  docType: 'Gaji' | 'Cuti';
  employeeId: string;
  employeeName: string;
  position: string;
  period: string;
  baseSalary: number;
  allowance: number;
  deduction: number;
  netSalary: number;
  leaveStart: string;
  leaveEnd: string;
  leaveReason: string;
  status: 'Menunggu' | 'Disetujui' | 'Ditolak' | 'Dibayarkan';
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface AuditLog {
  id?: string;
  actorUid: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  module: string;
  detail: string;
  schoolId: string;
  createdAt?: unknown;
}

export type HelpFaqCategory =
  | 'Memulai & Akun'
  | 'Akademik & Nilai'
  | 'Absensi & Jadwal'
  | 'E-Learning & CBT'
  | 'Keuangan & SPP'
  | 'Perpustakaan & Layanan';

export const HELP_FAQ_CATEGORIES: HelpFaqCategory[] = [
  'Memulai & Akun',
  'Akademik & Nilai',
  'Absensi & Jadwal',
  'E-Learning & CBT',
  'Keuangan & SPP',
  'Perpustakaan & Layanan',
];

export type HelpFaqAudience = 'Semua' | 'Orang Tua' | 'Siswa';

export interface HelpFaq {
  id?: string;
  title: string;
  answer: string;
  category: HelpFaqCategory;
  targetRole: HelpFaqAudience;
  steps: string[];
  relatedModule: string;
  sortOrder: number;
  helpfulCount: number;
  isPublished: boolean;
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AlumniActivityStatus =
  | 'Kuliah'
  | 'Bekerja'
  | 'Wirausaha'
  | 'Studi & Kerja'
  | 'Mencari Peluang';

export interface AlumniRecord {
  id?: string;
  studentId: string;
  nisn: string;
  fullName: string;
  gender: 'Laki-laki' | 'Perempuan';
  graduationYear: string;
  major: string;
  className: string;
  currentActivity: AlumniActivityStatus;
  universityOrCompany: string;
  jobTitleOrFaculty: string;
  city: string;
  phone: string;
  email: string;
  linkedinOrSocial: string;
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AlumniDiscussionGroup {
  id?: string;
  name: string;
  graduationYear: string;
  category: 'Forum Angkatan' | 'Karier & Kampus' | 'Reuni & Acara' | 'Umum';
  description: string;
  memberCount: number;
  isPinned: boolean;
  createdByName: string;
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface AlumniDiscussionPost {
  id?: string;
  groupId: string;
  graduationYear: string;
  authorUid: string;
  authorName: string;
  authorRole: string;
  authorCohort: string;
  title: string;
  content: string;
  postType: 'Diskusi' | 'Lowongan & Info' | 'Pengumuman Reuni';
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface AlumniReunionPoll {
  id?: string;
  title: string;
  description: string;
  graduationYear: string;
  groupId: string;
  eventTopic: 'Tanggal Acara' | 'Lokasi Reuni' | 'Konsep Kegiatan' | 'Iuran & Konsumsi';
  options: string[];
  closesAt: string;
  isClosed: boolean;
  createdByName: string;
  schoolId: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface AlumniPollVote {
  id?: string;
  pollId: string;
  optionIndex: number;
  voterUid: string;
  voterName: string;
  voterCohort: string;
  schoolId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

