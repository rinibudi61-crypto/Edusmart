export type BrandThemeId =
  | 'navy'
  | 'emerald'
  | 'indigo'
  | 'crimson'
  | 'teal'
  | 'slate';

export interface BrandThemePreset {
  id: BrandThemeId;
  name: string;
  tagline: string;
  description: string;
  primary: string;
  hover: string;
  secondary: string;
  accent: string;
  darkAccent: string;
  chartPalette: string[];
}

export const BRAND_THEMES: BrandThemePreset[] = [
  {
    id: 'navy',
    name: 'Biru Akademik',
    tagline: 'Standar Institusi',
    description: 'Biru dongker formal dengan kontras tinggi untuk tata kelola sekolah profesional.',
    primary: '#0F274A',
    hover: '#173663',
    secondary: '#1E3A5F',
    accent: '#2563EB',
    darkAccent: '#60A5FA',
    chartPalette: ['#0F274A', '#2563EB', '#0EA5E9', '#D97706', '#DC2626', '#16A34A'],
  },
  {
    id: 'emerald',
    name: 'Zamrud Nusantara',
    tagline: 'Adiwiyata & Asri',
    description: 'Hijau zamrud teduh yang memberi kesan segar, seimbang, dan ramah mata.',
    primary: '#064E3B',
    hover: '#065F46',
    secondary: '#047857',
    accent: '#059669',
    darkAccent: '#34D399',
    chartPalette: ['#064E3B', '#059669', '#0D9488', '#D97706', '#DC2626', '#2563EB'],
  },
  {
    id: 'indigo',
    name: 'Nila Cendekia',
    tagline: 'Sains & Teknologi',
    description: 'Nila modern berkarakter intelektual untuk lingkungan belajar berbasis digital.',
    primary: '#1E1B4B',
    hover: '#312E81',
    secondary: '#3730A3',
    accent: '#4F46E5',
    darkAccent: '#818CF8',
    chartPalette: ['#1E1B4B', '#4F46E5', '#0284C7', '#D97706', '#DC2626', '#16A34A'],
  },
  {
    id: 'crimson',
    name: 'Merah Marun Klasik',
    tagline: 'Unggulan & Berwibawa',
    description: 'Marun klasik tegas dan berwibawa yang menonjolkan identitas sekolah unggulan.',
    primary: '#7F1D1D',
    hover: '#991B1B',
    secondary: '#B91C1C',
    accent: '#DC2626',
    darkAccent: '#F87171',
    chartPalette: ['#7F1D1D', '#DC2626', '#EA580C', '#0F274A', '#059669', '#0284C7'],
  },
  {
    id: 'teal',
    name: 'Toska Modern',
    tagline: 'Kolaboratif & Dinamis',
    description: 'Toska kontemporer dengan aksen jernih untuk alur kerja kolaborasi aktif.',
    primary: '#134E4A',
    hover: '#115E59',
    secondary: '#0F766E',
    accent: '#0D9488',
    darkAccent: '#2DD4BF',
    chartPalette: ['#134E4A', '#0D9488', '#0284C7', '#D97706', '#DC2626', '#16A34A'],
  },
  {
    id: 'slate',
    name: 'Grafit Eksekutif',
    tagline: 'Minimalis Monokrom',
    description: 'Netral grafit elegan dengan fokus penuh pada tipografi dan kejelasan data.',
    primary: '#0F172A',
    hover: '#1E293B',
    secondary: '#334155',
    accent: '#475569',
    darkAccent: '#94A3B8',
    chartPalette: ['#0F172A', '#475569', '#0284C7', '#D97706', '#DC2626', '#16A34A'],
  },
];

export const BRAND_THEME_STORAGE_KEY = 'edusmart_brand_theme';

export function isValidBrandTheme(value: unknown): value is BrandThemeId {
  return (
    typeof value === 'string' &&
    BRAND_THEMES.some((t) => t.id === value)
  );
}

export function getBrandThemePreset(id?: string | null): BrandThemePreset {
  return BRAND_THEMES.find((t) => t.id === id) || BRAND_THEMES[0];
}

export function getStoredBrandTheme(): BrandThemeId {
  try {
    const raw = localStorage.getItem(BRAND_THEME_STORAGE_KEY);
    if (isValidBrandTheme(raw)) return raw;
  } catch {
    // Ignore storage access errors
  }
  return 'navy';
}

export function applyBrandTheme(themeId: BrandThemeId): BrandThemePreset {
  const preset = getBrandThemePreset(themeId);
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.setAttribute('data-brand-theme', preset.id);
    root.style.setProperty('--brand-primary', preset.primary);
    root.style.setProperty('--brand-hover', preset.hover);
    root.style.setProperty('--brand-secondary', preset.secondary);
    root.style.setProperty('--brand-accent', preset.accent);
    root.style.setProperty('--brand-dark-accent', preset.darkAccent);
  }
  try {
    localStorage.setItem(BRAND_THEME_STORAGE_KEY, preset.id);
  } catch {
    // Ignore storage access errors
  }
  return preset;
}
