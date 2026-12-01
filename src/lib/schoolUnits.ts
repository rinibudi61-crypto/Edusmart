import type { BrandThemeId } from './themes.ts';
import type { SchoolLevel, UserRole } from '../types/edusmart.ts';

export interface SchoolUnitConfig {
  level: SchoolLevel;
  code: 'sd' | 'smp' | 'sma' | 'smk';
  appTitle: string;
  shortLabel: string;
  fullName: string;
  description: string;
  schoolId: string;
  settingsDocId: string;
  docPrefix: string;
  defaultTheme: BrandThemeId;
  gradeRangeLabel: string;
  gradeLevels: string[];
  defaultGradeLevel: string;
  majorFieldLabel: string;
  majors: string[];
  defaultMajor: string;
  defaultSchoolName: string;
  defaultNpsn: string;
  defaultPrincipalName: string;
  defaultAddress: string;
  defaultPhone: string;
  defaultEmail: string;
  defaultHours: string;
  defaultMonthlyTuitionFee: number;
  defaultLetterhead: string;
  defaultReportTemplate: string;
  exampleClassPlaceholder: string;
  defaultClassFallback: string;
  originSchoolPlaceholder: string;
  defaultBirthDateExample: string;
  defaultLogoPath: string;
  defaultLoginBgPath: string;
  defaultFacilitiesNote: string;
}

export const ALL_SCHOOL_LEVELS: SchoolLevel[] = ['SD', 'SMP', 'SMA', 'SMK'];

export const SMAS_PAMOR_LOGO_PATH = '/assets/aistudio/Logo_SMA_f6269605.jfif';
export const SMAS_PAMOR_BG_PATH = '/assets/aistudio/SMA_d55ddab8.jfif';
export const DEFAULT_GENERIC_LOGO_PATH = SMAS_PAMOR_LOGO_PATH;
export const DEFAULT_GENERIC_BG_PATH = SMAS_PAMOR_BG_PATH;

export const SCHOOL_UNIT_CONFIGS: Record<SchoolLevel, SchoolUnitConfig> = {
  SD: {
    level: 'SD',
    code: 'sd',
    appTitle: 'Aplikasi Manajemen Sekolah SD',
    shortLabel: 'SD',
    fullName: 'Sekolah Dasar (SD / MI)',
    description: 'Sistem manajemen akademik, absensi, buku penghubung & SPP khusus jenjang Kelas 1 – 6.',
    schoolId: 'edusmart-sd',
    settingsDocId: 'sd',
    docPrefix: 'sd_',
    defaultTheme: 'emerald',
    gradeRangeLabel: 'Kelas 1 – 6',
    gradeLevels: ['1', '2', '3', '4', '5', '6'],
    defaultGradeLevel: '1',
    majorFieldLabel: 'Fase / Program',
    majors: ['Umum', 'Fase A (Kelas 1-2)', 'Fase B (Kelas 3-4)', 'Fase C (Kelas 5-6)', 'Bilingual'],
    defaultMajor: 'Umum',
    defaultSchoolName: 'SD Negeri Harapan Bangsa 01',
    defaultNpsn: '20101101',
    defaultPrincipalName: 'Dra. Hj. Ratna Sari Dewi, M.Pd.',
    defaultAddress: 'Jl. Taman Pendidikan No. 14, Cikampek Selatan, Kab. Karawang, Jawa Barat',
    defaultPhone: '(0264) 311-201',
    defaultEmail: 'admin@sdn-harapanbangsa01.sch.id',
    defaultHours: '07:00 - 12:30 WIB',
    defaultMonthlyTuitionFee: 350000,
    defaultLetterhead: 'DINAS PENDIDIKAN KAB. KARAWANG · SD NEGERI HARAPAN BANGSA 01 · CIKAMPEK',
    defaultReportTemplate: 'Kurikulum Merdeka SD 2026',
    exampleClassPlaceholder: 'cth: I Merdeka A',
    defaultClassFallback: 'I Merdeka A',
    originSchoolPlaceholder: 'TK / PAUD Asal (cth: TK Pertiwi)',
    defaultBirthDateExample: '2019-06-15',
    defaultLogoPath: DEFAULT_GENERIC_LOGO_PATH,
    defaultLoginBgPath: DEFAULT_GENERIC_BG_PATH,
    defaultFacilitiesNote: 'Ruang Kelas Nyaman · Perpustakaan Anak · UKS & Taman Literasi',
  },
  SMP: {
    level: 'SMP',
    code: 'smp',
    appTitle: 'Aplikasi Manajemen Sekolah SMP',
    shortLabel: 'SMP',
    fullName: 'Sekolah Menengah Pertama (SMP / MTs)',
    description: 'Platform terpadu akademik, e-learning, kesiswaan & keuangan SPP khusus jenjang Kelas 7 – 9.',
    schoolId: 'edusmart-smp',
    settingsDocId: 'smp',
    docPrefix: 'smp_',
    defaultTheme: 'indigo',
    gradeRangeLabel: 'Kelas 7 – 9',
    gradeLevels: ['7', '8', '9'],
    defaultGradeLevel: '7',
    majorFieldLabel: 'Program Kelas',
    majors: ['Umum', 'Reguler', 'Bilingual', 'Olimpiade Sains'],
    defaultMajor: 'Umum',
    defaultSchoolName: 'SMP Negeri Cendekia Nusantara',
    defaultNpsn: '20102202',
    defaultPrincipalName: 'Dr. Bambang Wijanarko, M.Pd.',
    defaultAddress: 'Jl. Cendekia Raya No. 27, Cikampek, Kab. Karawang, Jawa Barat',
    defaultPhone: '(0264) 312-559',
    defaultEmail: 'admin@smpn-cendekia.sch.id',
    defaultHours: '07:00 - 14:15 WIB',
    defaultMonthlyTuitionFee: 475000,
    defaultLetterhead: 'DINAS PENDIDIKAN KAB. KARAWANG · SMP NEGERI CENDEKIA NUSANTARA · CIKAMPEK',
    defaultReportTemplate: 'Kurikulum Merdeka SMP 2026',
    exampleClassPlaceholder: 'cth: VII A',
    defaultClassFallback: 'VII A',
    originSchoolPlaceholder: 'SD / MI Asal (cth: SDN Cikampek Selatan 1)',
    defaultBirthDateExample: '2014-05-12',
    defaultLogoPath: DEFAULT_GENERIC_LOGO_PATH,
    defaultLoginBgPath: DEFAULT_GENERIC_BG_PATH,
    defaultFacilitiesNote: 'Lab IPA & Komputer · Ruang Kelas Proyektor · Perpustakaan',
  },
  SMA: {
    level: 'SMA',
    code: 'sma',
    appTitle: 'Aplikasi Manajemen Sekolah',
    shortLabel: 'SMA',
    fullName: 'SMA Panca Moral - Cikampek',
    description: 'Portal resmi manajemen akademik, peminatan MIPA/IPS, CBT, alumni & keuangan SMA Panca Moral - Cikampek (NPSN 20253340).',
    schoolId: 'edusmart-main',
    settingsDocId: 'main',
    docPrefix: '',
    defaultTheme: 'navy',
    gradeRangeLabel: 'Kelas 10 – 12',
    gradeLevels: ['10', '11', '12'],
    defaultGradeLevel: '10',
    majorFieldLabel: 'Jurusan / Peminatan',
    majors: ['Umum', 'MIPA', 'IPS', 'Bahasa & Budaya'],
    defaultMajor: 'MIPA',
    defaultSchoolName: 'SMA Panca Moral - Cikampek',
    defaultNpsn: '20253340',
    defaultPrincipalName: 'Drs. H. Hendrawan Kusuma, M.Pd.',
    defaultAddress: 'Cikampek Selatan (Area Jl. Ahmad Yani, Seberang Bank BRI Cikampek), Kec. Cikampek, Kab. Karawang, Jawa Barat',
    defaultPhone: '(0264) 312-840',
    defaultEmail: 'info@smapancamoral-cikampek.sch.id',
    defaultHours: '07:00 - 15:15 WIB',
    defaultMonthlyTuitionFee: 650000,
    defaultLetterhead: 'YAYASAN PANCA MORAL (PAMOR) · SMA PANCA MORAL - CIKAMPEK · NPSN 20253340 · KARAWANG',
    defaultReportTemplate: 'Kurikulum Merdeka 2026',
    exampleClassPlaceholder: 'cth: X Merdeka 2',
    defaultClassFallback: 'X Merdeka 1',
    originSchoolPlaceholder: 'SMP / MTs Asal (cth: SMPN 1 Cikampek)',
    defaultBirthDateExample: '2011-05-01',
    defaultLogoPath: SMAS_PAMOR_LOGO_PATH,
    defaultLoginBgPath: SMAS_PAMOR_BG_PATH,
    defaultFacilitiesNote: 'Ruang Kelas Ber-AC & Proyektor LCD · Perpustakaan · Lapangan Olahraga',
  },
  SMK: {
    level: 'SMK',
    code: 'smk',
    appTitle: 'Aplikasi Manajemen Sekolah SMK',
    shortLabel: 'SMK',
    fullName: 'Sekolah Menengah Kejuruan (SMK)',
    description: 'Sistem manajemen pendidikan vokasi, konsentrasi keahlian, praktik industri (PKL) & CBT untuk Kelas 10 – 12.',
    schoolId: 'edusmart-smk',
    settingsDocId: 'smk',
    docPrefix: 'smk_',
    defaultTheme: 'teal',
    gradeRangeLabel: 'Kelas 10 – 12 Vokasi',
    gradeLevels: ['10', '11', '12'],
    defaultGradeLevel: '10',
    majorFieldLabel: 'Kompetensi Keahlian',
    majors: [
      'RPL (Rekayasa Perangkat Lunak)',
      'TKJ (Teknik Komputer & Jaringan)',
      'AKL (Akuntansi & Keuangan Lembaga)',
      'DKV (Desain Komunikasi Visual)',
      'TKR (Teknik Kendaraan Ringan)',
    ],
    defaultMajor: 'RPL (Rekayasa Perangkat Lunak)',
    defaultSchoolName: 'SMK Teknologi & Bisnis Cikampek',
    defaultNpsn: '20105504',
    defaultPrincipalName: 'Ir. H. Agus Suryanto, M.T.',
    defaultAddress: 'Jl. Vokasi Industri No. 45, Kec. Cikampek, Kab. Karawang, Jawa Barat',
    defaultPhone: '(0264) 318-890',
    defaultEmail: 'admin@smk-teknocikampek.sch.id',
    defaultHours: '07:00 - 15:45 WIB',
    defaultMonthlyTuitionFee: 700000,
    defaultLetterhead: 'DINAS PENDIDIKAN JAWA BARAT · SMK TEKNOLOGI & BISNIS CIKAMPEK · KARAWANG',
    defaultReportTemplate: 'Kurikulum Merdeka Vokasi SMK 2026',
    exampleClassPlaceholder: 'cth: X RPL 1',
    defaultClassFallback: 'X RPL 1',
    originSchoolPlaceholder: 'SMP / MTs Asal (cth: SMPN 2 Cikampek)',
    defaultBirthDateExample: '2011-04-18',
    defaultLogoPath: DEFAULT_GENERIC_LOGO_PATH,
    defaultLoginBgPath: DEFAULT_GENERIC_BG_PATH,
    defaultFacilitiesNote: 'Bengkel Praktik & Lab Komputer · Ruang Kelas AC · Perpustakaan Vokasi',
  },
};

const STORAGE_KEY = 'edusmart_active_jenjang';

export function normalizeSchoolLevel(raw: string | null | undefined): SchoolLevel | null {
  if (!raw) return null;
  const upper = raw.trim().toUpperCase();
  if (upper === 'SD' || upper === 'SMP' || upper === 'SMA' || upper === 'SMK') {
    return upper;
  }
  return null;
}

export function resolveInitialSchoolLevel(): SchoolLevel {
  if (typeof window !== 'undefined') {
    try {
      const params = new URLSearchParams(window.location.search);
      const fromQuery = normalizeSchoolLevel(params.get('jenjang') || params.get('unit'));
      if (fromQuery) {
        window.localStorage.setItem(STORAGE_KEY, fromQuery);
        return fromQuery;
      }
      const fromStorage = normalizeSchoolLevel(window.localStorage.getItem(STORAGE_KEY));
      if (fromStorage) return fromStorage;
    } catch {
      // ignore storage/url errors
    }
  }
  return 'SMA';
}

export function persistSchoolLevelSelection(level: SchoolLevel): void {
  const unit = SCHOOL_UNIT_CONFIGS[level];
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, level);
      const url = new URL(window.location.href);
      url.searchParams.set('jenjang', unit.code);
      window.history.replaceState({}, '', url.toString());
      document.title = `${unit.defaultSchoolName} — Aplikasi Manajemen Sekolah`;
    } catch {
      // ignore errors in restricted environments
    }
  }
}

export function buildUnitUrl(level: SchoolLevel): string {
  const unit = SCHOOL_UNIT_CONFIGS[level];
  if (typeof window === 'undefined') return `?jenjang=${unit.code}`;
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('jenjang', unit.code);
    return url.toString();
  } catch {
    return `?jenjang=${unit.code}`;
  }
}

export function getSchoolUnitConfig(level: SchoolLevel): SchoolUnitConfig {
  return SCHOOL_UNIT_CONFIGS[level] || SCHOOL_UNIT_CONFIGS.SMA;
}

export function getRolePermissionDocId(level: SchoolLevel, roleId: UserRole): string {
  const unit = SCHOOL_UNIT_CONFIGS[level];
  return unit.docPrefix ? `${unit.docPrefix}${roleId}` : roleId;
}

export function isValidSchoolIdValue(schoolId: string | undefined): boolean {
  return (
    schoolId === 'edusmart-main' ||
    schoolId === 'edusmart-sd' ||
    schoolId === 'edusmart-smp' ||
    schoolId === 'edusmart-smk'
  );
}
