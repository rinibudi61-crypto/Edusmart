import type { SchoolSettings } from '../types/edusmart.ts';

export interface PasswordPolicy {
  minLength: number;
  requireUppercase: boolean;
  requireNumber: boolean;
  requireSpecialChar: boolean;
  expirationDays: number; // 0 = tidak pernah kedaluwarsa
}

export interface PasswordRuleCheck {
  id: string;
  label: string;
  passed: boolean;
}

export interface PasswordValidationResult {
  valid: boolean;
  errors: string[];
  checks: PasswordRuleCheck[];
  strengthScore: number;
  strengthLabel: 'Lemah' | 'Sedang' | 'Kuat' | 'Sangat Kuat';
}

export interface PasswordExpirationStatus {
  enabled: boolean;
  expired: boolean;
  expiringSoon: boolean;
  daysSinceUpdate: number | null;
  daysRemaining: number | null;
  expiresAtDate: string | null;
}

export const DEFAULT_PASSWORD_POLICY: PasswordPolicy = {
  minLength: 8,
  requireUppercase: true,
  requireNumber: true,
  requireSpecialChar: true,
  expirationDays: 90,
};

export const PASSWORD_POLICY_STORAGE_KEY = 'edusmart_password_policy';

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 20;

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function extractPasswordPolicy(settings?: Partial<SchoolSettings> | null): PasswordPolicy {
  if (!settings) return DEFAULT_PASSWORD_POLICY;
  return {
    minLength: clampNumber(
      settings.passwordMinLength,
      MIN_PASSWORD_LENGTH,
      MAX_PASSWORD_LENGTH,
      DEFAULT_PASSWORD_POLICY.minLength
    ),
    requireUppercase:
      typeof settings.passwordRequireUppercase === 'boolean'
        ? settings.passwordRequireUppercase
        : DEFAULT_PASSWORD_POLICY.requireUppercase,
    requireNumber:
      typeof settings.passwordRequireNumber === 'boolean'
        ? settings.passwordRequireNumber
        : DEFAULT_PASSWORD_POLICY.requireNumber,
    requireSpecialChar:
      typeof settings.passwordRequireSpecialChar === 'boolean'
        ? settings.passwordRequireSpecialChar
        : DEFAULT_PASSWORD_POLICY.requireSpecialChar,
    expirationDays: clampNumber(settings.passwordExpirationDays, 0, 365, DEFAULT_PASSWORD_POLICY.expirationDays),
  };
}

export function getCachedPasswordPolicy(): PasswordPolicy {
  try {
    const raw = localStorage.getItem(PASSWORD_POLICY_STORAGE_KEY);
    if (!raw) return DEFAULT_PASSWORD_POLICY;
    const parsed = JSON.parse(raw) as Partial<PasswordPolicy>;
    return {
      minLength: clampNumber(
        parsed.minLength,
        MIN_PASSWORD_LENGTH,
        MAX_PASSWORD_LENGTH,
        DEFAULT_PASSWORD_POLICY.minLength
      ),
      requireUppercase:
        typeof parsed.requireUppercase === 'boolean'
          ? parsed.requireUppercase
          : DEFAULT_PASSWORD_POLICY.requireUppercase,
      requireNumber:
        typeof parsed.requireNumber === 'boolean'
          ? parsed.requireNumber
          : DEFAULT_PASSWORD_POLICY.requireNumber,
      requireSpecialChar:
        typeof parsed.requireSpecialChar === 'boolean'
          ? parsed.requireSpecialChar
          : DEFAULT_PASSWORD_POLICY.requireSpecialChar,
      expirationDays: clampNumber(parsed.expirationDays, 0, 365, DEFAULT_PASSWORD_POLICY.expirationDays),
    };
  } catch {
    return DEFAULT_PASSWORD_POLICY;
  }
}

export function saveCachedPasswordPolicy(policy: PasswordPolicy): void {
  try {
    localStorage.setItem(PASSWORD_POLICY_STORAGE_KEY, JSON.stringify(policy));
  } catch {
    // Ignore storage access errors
  }
}

export function formatPasswordPolicySummary(policy: PasswordPolicy): string {
  const parts: string[] = [`Min ${clampNumber(policy.minLength, MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH, 8)} karakter`];
  if (policy.requireUppercase) parts.push('Huruf Kapital (A-Z)');
  if (policy.requireNumber) parts.push('Angka (0-9)');
  if (policy.requireSpecialChar) parts.push('Karakter Khusus');
  parts.push(policy.expirationDays > 0 ? `Kedaluwarsa ${policy.expirationDays} hari` : 'Tanpa kedaluwarsa');
  return parts.join(' · ');
}

export function validatePasswordAgainstPolicy(
  password: string,
  policy: PasswordPolicy
): PasswordValidationResult {
  const minLength = clampNumber(policy.minLength, MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH, 8);
  const hasMinLength = password.length >= minLength;
  const withinMaxLength = password.length <= 128;
  const noOuterSpaces = password.length === 0 ? true : password.trim() === password;
  const hasUppercase = /[A-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecialChar = /[^A-Za-z0-9\s]/.test(password);

  const checks: PasswordRuleCheck[] = [
    {
      id: 'minLength',
      label: `Minimal ${minLength} karakter`,
      passed: hasMinLength && withinMaxLength,
    },
  ];

  if (policy.requireUppercase) {
    checks.push({
      id: 'uppercase',
      label: 'Mengandung minimal 1 huruf kapital (A-Z)',
      passed: hasUppercase,
    });
  }

  if (policy.requireNumber) {
    checks.push({
      id: 'number',
      label: 'Mengandung minimal 1 angka (0-9)',
      passed: hasNumber,
    });
  }

  if (policy.requireSpecialChar) {
    checks.push({
      id: 'special',
      label: 'Mengandung minimal 1 karakter khusus (!@#$%^&*...)',
      passed: hasSpecialChar,
    });
  }

  if (!noOuterSpaces) {
    checks.push({
      id: 'spaces',
      label: 'Tidak diawali atau diakhiri spasi',
      passed: false,
    });
  }

  const errors: string[] = [];
  if (!hasMinLength) {
    errors.push(`Kata sandi minimal harus ${minLength} karakter.`);
  }
  if (!withinMaxLength) {
    errors.push('Kata sandi maksimal 128 karakter.');
  }
  if (!noOuterSpaces) {
    errors.push('Kata sandi tidak boleh diawali atau diakhiri dengan spasi.');
  }
  if (policy.requireUppercase && !hasUppercase) {
    errors.push('Kata sandi wajib mengandung minimal 1 huruf kapital (A-Z).');
  }
  if (policy.requireNumber && !hasNumber) {
    errors.push('Kata sandi wajib mengandung minimal 1 angka (0-9).');
  }
  if (policy.requireSpecialChar && !hasSpecialChar) {
    errors.push('Kata sandi wajib mengandung minimal 1 karakter khusus (misal: !@#$%&*).');
  }

  // Strength score reflects both policy satisfaction & length richness
  let score = 0;
  if (password.length > 0) {
    if (hasMinLength) score += 30;
    else score += Math.min(20, Math.round((password.length / minLength) * 20));
    if (password.length >= minLength + 4) score += 15;
    if (/[a-z]/.test(password)) score += 10;
    if (hasUppercase) score += 15;
    if (hasNumber) score += 15;
    if (hasSpecialChar) score += 15;
  }
  score = Math.min(100, score);

  const strengthLabel: PasswordValidationResult['strengthLabel'] =
    score >= 85 ? 'Sangat Kuat' : score >= 65 ? 'Kuat' : score >= 40 ? 'Sedang' : 'Lemah';

  return {
    valid: errors.length === 0 && password.length > 0,
    errors,
    checks,
    strengthScore: score,
    strengthLabel,
  };
}

export function getPasswordExpirationStatus(
  passwordUpdatedAt: string | undefined,
  policy: PasswordPolicy
): PasswordExpirationStatus {
  const expirationDays = clampNumber(policy.expirationDays, 0, 365, 90);
  if (expirationDays <= 0) {
    return {
      enabled: false,
      expired: false,
      expiringSoon: false,
      daysSinceUpdate: null,
      daysRemaining: null,
      expiresAtDate: null,
    };
  }

  if (!passwordUpdatedAt) {
    return {
      enabled: true,
      expired: false,
      expiringSoon: false,
      daysSinceUpdate: null,
      daysRemaining: expirationDays,
      expiresAtDate: null,
    };
  }

  const parsedMs = Date.parse(passwordUpdatedAt);
  if (Number.isNaN(parsedMs)) {
    return {
      enabled: true,
      expired: false,
      expiringSoon: false,
      daysSinceUpdate: null,
      daysRemaining: expirationDays,
      expiresAtDate: null,
    };
  }

  const elapsedDays = Math.max(0, Math.floor((Date.now() - parsedMs) / 86400000));
  const daysRemaining = Math.max(0, expirationDays - elapsedDays);
  const expired = elapsedDays >= expirationDays;
  const expiringSoon = !expired && daysRemaining <= 7;
  const expiresAtDate = new Date(parsedMs + expirationDays * 86400000).toISOString().slice(0, 10);

  return {
    enabled: true,
    expired,
    expiringSoon,
    daysSinceUpdate: elapsedDays,
    daysRemaining,
    expiresAtDate,
  };
}

export function mapFirebaseAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('auth/operation-not-allowed') || raw.includes('auth/admin-restricted-operation')) {
    return 'Metode masuk Email & Kata Sandi belum diaktifkan di Firebase Console (Authentication → Sign-in method). Silakan gunakan Masuk dengan Akun Google atau aktifkan provider Email/Password terlebih dahulu.';
  }
  if (raw.includes('auth/wrong-password') || raw.includes('auth/invalid-credential')) {
    return 'Email atau kata sandi tidak sesuai. Periksa kembali kredensial Anda.';
  }
  if (raw.includes('auth/user-not-found')) {
    return 'Akun dengan email tersebut tidak ditemukan.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'Email tersebut sudah terdaftar. Silakan masuk menggunakan akun Anda atau reset kata sandi.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Kata sandi terlalu lemah menurut standar Firebase Authentication.';
  }
  if (raw.includes('auth/requires-recent-login')) {
    return 'Demi keamanan, silakan keluar lalu masuk kembali sebelum mengubah kata sandi.';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'Terlalu banyak percobaan gagal. Silakan tunggu beberapa saat sebelum mencoba lagi.';
  }
  if (raw.includes('auth/invalid-email')) {
    return 'Format alamat email tidak valid.';
  }
  if (raw.includes('auth/unauthorized-domain')) {
    return 'Domain browser ini belum terdaftar di Authorized Domains Firebase Authentication. Tambahkan domain ini pada Firebase Console atau buka lewat domain resmi sekolah.';
  }
  if (raw.includes('auth/network-request-failed')) {
    return 'Koneksi internet terputus. Periksa jaringan seluler atau Wi-Fi HP Anda lalu coba lagi.';
  }
  return raw;
}
