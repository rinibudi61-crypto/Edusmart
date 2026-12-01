import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from './firebase.ts';
import type { SchoolUnitConfig } from './schoolUnits.ts';
import type { SchoolSettings } from '../types/edusmart.ts';

export type BrandingAssetKind = 'logo' | 'loginBg';

export interface BrandingAssetUrls {
  logoUrl: string;
  loginBackgroundUrl: string;
  logoFromStorage: boolean;
  loginBgFromStorage: boolean;
}

const BRANDING_CACHE_PREFIX = 'edusmart_branding_assets_v2_';

function getCacheKey(schoolId: string): string {
  return `${BRANDING_CACHE_PREFIX}${schoolId}`;
}

export function isFirebaseStorageUrl(url: string | undefined): boolean {
  if (!url) return false;
  return (
    url.startsWith('https://firebasestorage.googleapis.com/') ||
    url.includes('.firebasestorage.app/')
  );
}

export function isCurrentBrandingStorageUrl(url: string | undefined): boolean {
  return isFirebaseStorageUrl(url) && Boolean(url && url.includes('-v2'));
}

export function getCachedBrandingUrls(
  schoolId: string
): { logoUrl?: string; loginBackgroundUrl?: string } {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(getCacheKey(schoolId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as { logoUrl?: string; loginBackgroundUrl?: string };
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveCachedBrandingUrls(
  schoolId: string,
  urls: { logoUrl?: string; loginBackgroundUrl?: string }
): void {
  if (typeof window === 'undefined') return;
  try {
    const prev = getCachedBrandingUrls(schoolId);
    const next = {
      logoUrl: urls.logoUrl || prev.logoUrl || '',
      loginBackgroundUrl: urls.loginBackgroundUrl || prev.loginBackgroundUrl || '',
    };
    window.localStorage.setItem(getCacheKey(schoolId), JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

export function getCanonicalStoragePath(schoolId: string, kind: BrandingAssetKind): string {
  return kind === 'logo'
    ? `school-branding/${schoolId}/school-logo-v2.jfif`
    : `school-branding/${schoolId}/login-background-v2.jfif`;
}

function isLegacyReplacedAsset(url: string | undefined): boolean {
  if (!url) return false;
  if (url.includes('school_emblem_logo') || url.includes('school_campus_hero')) return true;
  if (isFirebaseStorageUrl(url) && !url.includes('-v2')) return true;
  return false;
}

export function resolveEffectiveBrandingAssets(
  unit: SchoolUnitConfig,
  settings: SchoolSettings | null
): BrandingAssetUrls {
  const cached = getCachedBrandingUrls(unit.schoolId);
  const rawSettingsLogo = isLegacyReplacedAsset(settings?.logoUrl) ? '' : settings?.logoUrl || '';
  const rawSettingsBg = isLegacyReplacedAsset(settings?.loginBackgroundUrl)
    ? ''
    : settings?.loginBackgroundUrl || '';
  const rawCachedLogo = isLegacyReplacedAsset(cached.logoUrl) ? '' : cached.logoUrl || '';
  const rawCachedBg = isLegacyReplacedAsset(cached.loginBackgroundUrl)
    ? ''
    : cached.loginBackgroundUrl || '';

  const logoCandidate = rawSettingsLogo || rawCachedLogo;
  const bgCandidate = rawSettingsBg || rawCachedBg;

  return {
    logoUrl: logoCandidate || unit.defaultLogoPath,
    loginBackgroundUrl: bgCandidate || unit.defaultLoginBgPath,
    logoFromStorage: isFirebaseStorageUrl(logoCandidate),
    loginBgFromStorage: isFirebaseStorageUrl(bgCandidate),
  };
}

export async function probeBrandingUrlsFromStorage(
  unit: SchoolUnitConfig
): Promise<{ logoUrl?: string; loginBackgroundUrl?: string }> {
  const result: { logoUrl?: string; loginBackgroundUrl?: string } = {};
  try {
    const logoRef = ref(storage, getCanonicalStoragePath(unit.schoolId, 'logo'));
    result.logoUrl = await getDownloadURL(logoRef);
  } catch {
    // Not uploaded yet or bucket read requires auth
  }
  try {
    const bgRef = ref(storage, getCanonicalStoragePath(unit.schoolId, 'loginBg'));
    result.loginBackgroundUrl = await getDownloadURL(bgRef);
  } catch {
    // Not uploaded yet or bucket read requires auth
  }
  if (result.logoUrl || result.loginBackgroundUrl) {
    saveCachedBrandingUrls(unit.schoolId, result);
  }
  return result;
}

export async function uploadBrandingFileToStorage(
  file: Blob,
  kind: BrandingAssetKind,
  schoolId: string,
  contentType?: string
): Promise<string> {
  const path = getCanonicalStoragePath(schoolId, kind);
  const storageRef = ref(storage, path);
  const meta = {
    contentType: contentType || file.type || 'image/jpeg',
    cacheControl: 'public,max-age=86400',
  };
  await uploadBytes(storageRef, file, meta);
  const downloadUrl = await getDownloadURL(storageRef);
  saveCachedBrandingUrls(schoolId, {
    ...(kind === 'logo' ? { logoUrl: downloadUrl } : { loginBackgroundUrl: downloadUrl }),
  });
  return downloadUrl;
}

export async function uploadDefaultAssetsToFirebaseStorage(
  unit: SchoolUnitConfig
): Promise<{ logoUrl?: string; loginBackgroundUrl?: string; error?: string }> {
  const out: { logoUrl?: string; loginBackgroundUrl?: string; error?: string } = {};
  try {
    const [logoResp, bgResp] = await Promise.all([
      fetch(unit.defaultLogoPath),
      fetch(unit.defaultLoginBgPath),
    ]);
    if (logoResp.ok) {
      const logoBlob = await logoResp.blob();
      out.logoUrl = await uploadBrandingFileToStorage(
        logoBlob,
        'logo',
        unit.schoolId,
        logoBlob.type || 'image/jpeg'
      );
    }
    if (bgResp.ok) {
      const bgBlob = await bgResp.blob();
      out.loginBackgroundUrl = await uploadBrandingFileToStorage(
        bgBlob,
        'loginBg',
        unit.schoolId,
        bgBlob.type || 'image/jpeg'
      );
    }
  } catch (err) {
    out.error = err instanceof Error ? err.message : 'Gagal mengunggah aset ke Firebase Storage.';
  }
  return out;
}
