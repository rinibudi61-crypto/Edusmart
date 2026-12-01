import { ALL_ROLES, ROLE_LABELS, Student, UserProfile, UserRole } from '../types/edusmart.ts';

export const USER_CSV_HEADERS = [
  'Nama Lengkap',
  'Email',
  'Peran',
  'Nomor Telepon',
  'Status',
  'NIS Siswa (Opsional)',
];

export const USER_CSV_SAMPLE_ROWS: (string | number)[][] = [
  ['Budi Santoso, S.Pd.', 'budi.santoso@sekolah.sch.id', 'guru', '081234567890', 'Aktif', ''],
  ['Siti Rahmawati', 'siti.wali@sekolah.sch.id', 'orang_tua', '081398765432', 'Aktif', '2024001'],
];

export interface NormalizedImportedUser {
  displayName: string;
  email: string;
  role: UserRole;
  phone: string;
  status: 'Aktif' | 'Nonaktif';
  linkedStudentId: string;
}

export interface ParsedUserCsvRow {
  rowNumber: number;
  rawDisplayName: string;
  rawEmail: string;
  rawRole: string;
  rawPhone: string;
  rawStatus: string;
  rawStudentRef: string;
  normalized: NormalizedImportedUser | null;
  errors: string[];
  isDuplicateEmail: boolean;
  isValid: boolean;
}

export interface UserCsvValidationSummary {
  rows: ParsedUserCsvRow[];
  validCount: number;
  invalidCount: number;
  duplicateCount: number;
}

const ROLE_ALIASES: Record<string, UserRole> = {
  ...Object.fromEntries(ALL_ROLES.map((r) => [r, r])),
  ...Object.fromEntries(ALL_ROLES.map((r) => [ROLE_LABELS[r].toLowerCase(), r])),
  'wakil kepala': 'wakil_kepala',
  'orang tua': 'orang_tua',
  'wali murid': 'orang_tua',
  'staff tu': 'staff_tu',
  'tata usaha': 'staff_tu',
  admin: 'admin_sekolah',
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function resolveUserRoleInput(raw: string): UserRole | null {
  const key = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!key) return null;
  if (ROLE_ALIASES[key]) return ROLE_ALIASES[key];
  const underscored = key.replace(/\s+/g, '_');
  if (ROLE_ALIASES[underscored]) return ROLE_ALIASES[underscored];
  return null;
}

export function validateUserCsvRows(
  rawRows: Record<string, string>[],
  existingUsers: UserProfile[],
  students: Student[]
): UserCsvValidationSummary {
  const existingEmailSet = new Set(
    existingUsers
      .map((u) => (u.email || '').trim().toLowerCase())
      .filter(Boolean)
  );
  const seenCsvEmails = new Map<string, number>();

  const rows: ParsedUserCsvRow[] = rawRows.map((r, idx) => {
    const rowNumber = idx + 2; // 1 = header row
    const rawDisplayName = (
      r['nama lengkap'] ||
      r['nama'] ||
      r['displayname'] ||
      r['display_name'] ||
      r['fullname'] ||
      r['full name'] ||
      r['name'] ||
      ''
    ).trim();

    const rawEmail = (
      r['email'] ||
      r['surel'] ||
      r['alamat email'] ||
      ''
    ).trim();

    const rawRole = (
      r['peran'] ||
      r['role'] ||
      r['jabatan'] ||
      r['hak akses'] ||
      ''
    ).trim();

    const rawPhone = (
      r['nomor telepon'] ||
      r['telepon'] ||
      r['no hp'] ||
      r['no_hp'] ||
      r['hp'] ||
      r['phone'] ||
      ''
    ).trim();

    const rawStatus = (
      r['status'] ||
      r['status akun'] ||
      ''
    ).trim();

    const rawStudentRef = (
      r['nis siswa (opsional)'] ||
      r['nis siswa'] ||
      r['nis'] ||
      r['linkedstudentid'] ||
      r['linked_student_id'] ||
      r['tautan siswa'] ||
      ''
    ).trim();

    const errors: string[] = [];
    let isDuplicateEmail = false;

    // 1. Mandatory displayName
    if (!rawDisplayName) {
      errors.push('Nama Lengkap wajib diisi.');
    } else if (rawDisplayName.length > 120) {
      errors.push('Nama Lengkap maksimal 120 karakter.');
    }

    // 2. Mandatory email + format + duplicate detection
    const emailLower = rawEmail.toLowerCase();
    if (!rawEmail) {
      errors.push('Email wajib diisi.');
    } else {
      if (rawEmail.length > 150) {
        errors.push('Email maksimal 150 karakter.');
      }
      if (!EMAIL_REGEX.test(rawEmail)) {
        errors.push('Format alamat email tidak valid.');
      }
      if (existingEmailSet.has(emailLower)) {
        isDuplicateEmail = true;
        errors.push('Email sudah terdaftar di sistem.');
      } else if (seenCsvEmails.has(emailLower)) {
        isDuplicateEmail = true;
        errors.push(`Email duplikat dengan baris ${seenCsvEmails.get(emailLower)} pada file CSV.`);
      } else {
        seenCsvEmails.set(emailLower, rowNumber);
      }
    }

    // 3. Mandatory role
    const resolvedRole = resolveUserRoleInput(rawRole);
    if (!rawRole) {
      errors.push('Peran wajib diisi.');
    } else if (!resolvedRole) {
      errors.push(`Peran "${rawRole}" tidak valid.`);
    }

    // 4. Optional phone length
    if (rawPhone.length > 40) {
      errors.push('Nomor telepon maksimal 40 karakter.');
    }

    // 5. Optional status normalization
    let resolvedStatus: 'Aktif' | 'Nonaktif' = 'Aktif';
    if (rawStatus) {
      const lowerStatus = rawStatus.toLowerCase();
      if (lowerStatus === 'aktif' || lowerStatus === 'active') {
        resolvedStatus = 'Aktif';
      } else if (lowerStatus === 'nonaktif' || lowerStatus === 'inactive' || lowerStatus === 'tidak aktif') {
        resolvedStatus = 'Nonaktif';
      } else {
        errors.push(`Status "${rawStatus}" harus bernilai Aktif atau Nonaktif.`);
      }
    }

    // 6. Optional student link by ID / NIS / NISN
    let linkedStudentId = '';
    if (rawStudentRef) {
      const matchedStudent = students.find(
        (s) => s.id === rawStudentRef || s.nis === rawStudentRef || s.nisn === rawStudentRef
      );
      if (matchedStudent?.id) {
        linkedStudentId = matchedStudent.id;
      } else {
        errors.push(`Siswa dengan NIS/ID "${rawStudentRef}" tidak ditemukan.`);
      }
    }

    const isValid = errors.length === 0 && resolvedRole !== null;

    return {
      rowNumber,
      rawDisplayName,
      rawEmail,
      rawRole,
      rawPhone,
      rawStatus,
      rawStudentRef,
      normalized: isValid
        ? {
            displayName: rawDisplayName,
            email: emailLower,
            role: resolvedRole,
            phone: rawPhone,
            status: resolvedStatus,
            linkedStudentId,
          }
        : null,
      errors,
      isDuplicateEmail,
      isValid,
    };
  });

  return {
    rows,
    validCount: rows.filter((r) => r.isValid).length,
    invalidCount: rows.filter((r) => !r.isValid).length,
    duplicateCount: rows.filter((r) => r.isDuplicateEmail).length,
  };
}
