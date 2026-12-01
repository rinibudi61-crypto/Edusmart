import React, { useEffect, useState } from 'react';
import {
  Save, Shield, Database, History, Download, Upload,
  Palette, Sun, Moon, Check, RotateCcw, LayoutDashboard, Users,
  KeyRound, ShieldCheck, AlertTriangle, Clock, Eye, EyeOff, CheckCircle2, XCircle,
  Search, RefreshCw, FileKey2, FileSpreadsheet, X, FileJson, FileCheck2, Lock, BellRing,
  Filter, Copy, Calendar, Image as ImageIcon, CloudUpload,
} from 'lucide-react';
import {
  ALL_ROLES, AuditLog, DEFAULT_ROLE_MODULES, ModuleKey, ROLE_LABELS,
  RolePermission, SchoolLevel, SchoolSettings, Student, UserProfile, UserRole,
} from '../types/edusmart.ts';
import {
  db, generateSafeId, getActiveSchoolLevel, handleFirestoreError, OperationType,
  serverTimestamp, updateDocument, recordAuditLog,
} from '../lib/firebase.ts';
import {
  ALL_SCHOOL_LEVELS, getRolePermissionDocId, getSchoolUnitConfig,
} from '../lib/schoolUnits.ts';
import {
  isFirebaseStorageUrl, resolveEffectiveBrandingAssets, saveCachedBrandingUrls,
  uploadBrandingFileToStorage, uploadDefaultAssetsToFirebaseStorage,
} from '../lib/storageAssets.ts';
import { doc, setDoc, writeBatch } from 'firebase/firestore';
import { exportJsonBackup, exportToExcelCSV, parseCsvImport } from '../lib/exportUtils.ts';
import { NAV_ITEMS } from '../components/Sidebar.tsx';
import { BRAND_THEMES, BrandThemeId, getBrandThemePreset } from '../lib/themes.ts';
import {
  clampNumber, DEFAULT_PASSWORD_POLICY, extractPasswordPolicy,
  formatPasswordPolicySummary, getPasswordExpirationStatus, MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH, PasswordPolicy, saveCachedPasswordPolicy,
  validatePasswordAgainstPolicy,
} from '../lib/passwordPolicy.ts';
import {
  USER_CSV_HEADERS, USER_CSV_SAMPLE_ROWS, UserCsvValidationSummary, validateUserCsvRows,
} from '../lib/userCsvImport.ts';
import {
  BACKUP_COLLECTION_CATALOG, BackupCategoryId, BackupCollectionKey,
  BackupVerificationResult, buildFallbackCollectionsMap, buildSchoolBackupPackage,
  fetchLiveBackupSnapshot, verifyBackupJsonFile,
} from '../lib/backupUtils.ts';
import {
  clampStockThreshold, DEFAULT_BOOK_LOW_STOCK_THRESHOLD,
  DEFAULT_INVENTORY_LOW_STOCK_THRESHOLD, extractStockThresholds, MAX_STOCK_THRESHOLD,
} from '../lib/stockAlerts.ts';
import {
  AuditDatePreset, AuditLogFilterState, BOOTSTRAP_ADMIN_EMAIL,
  fetchGlobalAuditLogs, filterAndSortAuditLogs, getAuditActionMeta,
  isAuditDateRangeInverted, resolveAuditActionOptions,
  resolveAuditActorOptions, resolveAuditPresetDates, summarizeAuditLogs,
} from '../lib/auditLogUtils.ts';

function toTimestampMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof value === 'object' && value !== null) {
    const maybeTs = value as { toMillis?: () => number; toDate?: () => Date; seconds?: number };
    if (typeof maybeTs.toMillis === 'function') return maybeTs.toMillis();
    if (typeof maybeTs.toDate === 'function') return maybeTs.toDate().getTime();
    if (typeof maybeTs.seconds === 'number') return maybeTs.seconds * 1000;
  }
  return 0;
}

function formatDateTimeId(value: unknown): string {
  const ms = toTimestampMs(value);
  if (!ms) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

function formatRelativeDays(value: unknown): string {
  const ms = toTimestampMs(value);
  if (!ms) return '';
  const diffDays = Math.max(0, Math.floor((Date.now() - ms) / 86400000));
  if (diffDays === 0) return 'Hari ini';
  if (diffDays === 1) return 'Kemarin';
  return `${diffDays} hari yang lalu`;
}

export function SettingsSecurityView({
  settings,
  users,
  rolePermissions,
  students,
  auditLogs,
  allDataBackup,
  userProfile,
  canWrite,
  onRefresh,
  onSettingsUpdated,
  notify,
  brandTheme,
  onChangeBrandTheme,
  darkMode,
  onToggleDark,
  passwordPolicy,
  activeSchoolLevel,
  onSwitchSchoolLevel,
}: {
  settings: SchoolSettings | null;
  users: UserProfile[];
  rolePermissions: RolePermission[];
  students: Student[];
  auditLogs: AuditLog[];
  allDataBackup: Record<string, unknown>;
  userProfile: UserProfile;
  canWrite: boolean;
  onRefresh: () => Promise<void>;
  onSettingsUpdated?: (next: SchoolSettings) => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
  brandTheme: BrandThemeId;
  onChangeBrandTheme: (next: BrandThemeId) => void;
  darkMode: boolean;
  onToggleDark: () => void;
  passwordPolicy?: PasswordPolicy;
  activeSchoolLevel?: SchoolLevel;
  onSwitchSchoolLevel?: (nextLevel: SchoolLevel) => void;
}) {
  const currentLevel = activeSchoolLevel || getActiveSchoolLevel();
  const activeUnit = getSchoolUnitConfig(currentLevel);
  const activeSchoolId = activeUnit.schoolId;
  const activeSettingsDocId = activeUnit.settingsDocId;

  const [tab, setTab] = useState<'school' | 'theme' | 'security' | 'password_audit' | 'rbac' | 'audit' | 'backup'>('school');
  const [savingTheme, setSavingTheme] = useState(false);
  const [savingSecurity, setSavingSecurity] = useState(false);
  const [uploadingBranding, setUploadingBranding] = useState<'logo' | 'loginBg' | 'sync' | null>(null);
  const [testPassword, setTestPassword] = useState('');
  const [showTestPassword, setShowTestPassword] = useState(true);
  const [pwAuditSearch, setPwAuditSearch] = useState('');
  const [pwAuditStatusFilter, setPwAuditStatusFilter] = useState<'all' | 'valid' | 'expiring' | 'expired' | 'sso'>('all');
  const [pwAuditRefreshing, setPwAuditRefreshing] = useState(false);
  const [csvImportFileName, setCsvImportFileName] = useState('');
  const [csvImportSummary, setCsvImportSummary] = useState<UserCsvValidationSummary | null>(null);
  const [importingCsv, setImportingCsv] = useState(false);
  const [selectedBackupCollections, setSelectedBackupCollections] = useState<BackupCollectionKey[]>(
    () => BACKUP_COLLECTION_CATALOG.map((c) => c.key)
  );
  const [maskBackupPii, setMaskBackupPii] = useState(false);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [lastBackupMeta, setLastBackupMeta] = useState<{
    filename: string;
    checksumSha256: string;
    totalCollections: number;
    totalRecords: number;
    sizeKb: number;
    exportedAt: string;
    scope: 'full' | 'selective';
    masked: boolean;
  } | null>(null);
  const [verifyingBackup, setVerifyingBackup] = useState(false);
  const [backupVerifyResult, setBackupVerifyResult] = useState<{
    fileName: string;
    result: BackupVerificationResult;
  } | null>(null);

  const [liveAuditLogs, setLiveAuditLogs] = useState<AuditLog[]>(auditLogs);
  const [auditRefreshing, setAuditRefreshing] = useState(false);
  const [auditLastSyncedAt, setAuditLastSyncedAt] = useState<Date | null>(null);
  const [auditScopedUid, setAuditScopedUid] = useState('');
  const [auditPage, setAuditPage] = useState(1);
  const [selectedAuditLogDetail, setSelectedAuditLogDetail] = useState<AuditLog | null>(null);
  const [copiedAuditUid, setCopiedAuditUid] = useState('');
  const [auditFilters, setAuditFilters] = useState<AuditLogFilterState>({
    datePreset: 'all',
    startDate: '',
    endDate: '',
    action: '',
    actorUid: '',
    actorUidQuery: '',
    searchText: '',
  });

  useEffect(() => {
    setLiveAuditLogs(auditLogs);
  }, [auditLogs]);

  const initialPolicy = passwordPolicy || extractPasswordPolicy(settings);
  const initialThresholds = extractStockThresholds(settings);
  const [expirationDaysText, setExpirationDaysText] = useState(String(initialPolicy.expirationDays));

  const [schoolForm, setSchoolForm] = useState<SchoolSettings>({
    schoolName: settings?.schoolName || activeUnit.defaultSchoolName,
    npsn: settings?.npsn || activeUnit.defaultNpsn,
    level: settings?.level || activeUnit.level,
    address: settings?.address || activeUnit.defaultAddress,
    phone: settings?.phone || activeUnit.defaultPhone,
    email: settings?.email || activeUnit.defaultEmail,
    principalName: settings?.principalName || activeUnit.defaultPrincipalName,
    activeAcademicYear: settings?.activeAcademicYear || '2026/2027',
    activeSemester: settings?.activeSemester || 'Ganjil',
    schoolHours: settings?.schoolHours || activeUnit.defaultHours,
    monthlyTuitionFee: settings?.monthlyTuitionFee || activeUnit.defaultMonthlyTuitionFee,
    documentNumberFormat: settings?.documentNumberFormat || 'NO/{JENIS}/{TAHUN}/{URUT}',
    letterheadText: settings?.letterheadText || activeUnit.defaultLetterhead,
    reportTemplate: settings?.reportTemplate || activeUnit.defaultReportTemplate,
    integrations: settings?.integrations || activeUnit.defaultFacilitiesNote,
    logoUrl: settings?.logoUrl || activeUnit.defaultLogoPath,
    loginBackgroundUrl: settings?.loginBackgroundUrl || activeUnit.defaultLoginBgPath,
    themePreset: settings?.themePreset || brandTheme || activeUnit.defaultTheme,
    passwordMinLength: initialPolicy.minLength,
    passwordRequireUppercase: initialPolicy.requireUppercase,
    passwordRequireNumber: initialPolicy.requireNumber,
    passwordRequireSpecialChar: initialPolicy.requireSpecialChar,
    passwordExpirationDays: initialPolicy.expirationDays,
    bookLowStockThreshold: initialThresholds.bookMinStock,
    inventoryLowStockThreshold: initialThresholds.inventoryMinStock,
    schoolId: activeSchoolId,
  });

  const [policyDraft, setPolicyDraft] = useState<PasswordPolicy>(initialPolicy);

  useEffect(() => {
    const syncedPolicy = extractPasswordPolicy(settings);
    const syncedThresholds = extractStockThresholds(settings);
    setPolicyDraft(syncedPolicy);
    setExpirationDaysText(String(syncedPolicy.expirationDays));
    setSchoolForm({
      schoolName: settings?.schoolName || activeUnit.defaultSchoolName,
      npsn: settings?.npsn || activeUnit.defaultNpsn,
      level: settings?.level || activeUnit.level,
      address: settings?.address || activeUnit.defaultAddress,
      phone: settings?.phone || activeUnit.defaultPhone,
      email: settings?.email || activeUnit.defaultEmail,
      principalName: settings?.principalName || activeUnit.defaultPrincipalName,
      activeAcademicYear: settings?.activeAcademicYear || '2026/2027',
      activeSemester: settings?.activeSemester || 'Ganjil',
      schoolHours: settings?.schoolHours || activeUnit.defaultHours,
      monthlyTuitionFee: settings?.monthlyTuitionFee ?? activeUnit.defaultMonthlyTuitionFee,
      documentNumberFormat: settings?.documentNumberFormat || 'NO/{JENIS}/{TAHUN}/{URUT}',
      letterheadText: settings?.letterheadText || activeUnit.defaultLetterhead,
      reportTemplate: settings?.reportTemplate || activeUnit.defaultReportTemplate,
      integrations: settings?.integrations || activeUnit.defaultFacilitiesNote,
      logoUrl: settings?.logoUrl || activeUnit.defaultLogoPath,
      loginBackgroundUrl: settings?.loginBackgroundUrl || activeUnit.defaultLoginBgPath,
      themePreset: settings?.themePreset || brandTheme || activeUnit.defaultTheme,
      passwordMinLength: syncedPolicy.minLength,
      passwordRequireUppercase: syncedPolicy.requireUppercase,
      passwordRequireNumber: syncedPolicy.requireNumber,
      passwordRequireSpecialChar: syncedPolicy.requireSpecialChar,
      passwordExpirationDays: syncedPolicy.expirationDays,
      bookLowStockThreshold: syncedThresholds.bookMinStock,
      inventoryLowStockThreshold: syncedThresholds.inventoryMinStock,
      schoolId: activeSchoolId,
    });
  }, [settings, brandTheme, activeUnit, activeSchoolId]);

  const [selectedRoleEdit, setSelectedRoleEdit] = useState<UserRole>('guru');
  const currentPerm = rolePermissions.find((r) => r.roleId === selectedRoleEdit);
  const [editingModules, setEditingModules] = useState<ModuleKey[]>(
    currentPerm?.allowedModules || DEFAULT_ROLE_MODULES[selectedRoleEdit]
  );

  useEffect(() => {
    const found = rolePermissions.find((r) => r.roleId === selectedRoleEdit);
    setEditingModules(found?.allowedModules || DEFAULT_ROLE_MODULES[selectedRoleEdit]);
  }, [rolePermissions, selectedRoleEdit]);

  const buildFullSettingsPayload = (overrides?: Partial<SchoolSettings>) => {
    const mergedPolicy: PasswordPolicy = {
      minLength: clampNumber(
        overrides?.passwordMinLength ?? policyDraft.minLength,
        MIN_PASSWORD_LENGTH,
        MAX_PASSWORD_LENGTH,
        8
      ),
      requireUppercase:
        overrides?.passwordRequireUppercase ?? policyDraft.requireUppercase,
      requireNumber:
        overrides?.passwordRequireNumber ?? policyDraft.requireNumber,
      requireSpecialChar:
        overrides?.passwordRequireSpecialChar ?? policyDraft.requireSpecialChar,
      expirationDays: clampNumber(overrides?.passwordExpirationDays ?? policyDraft.expirationDays, 0, 365, 90),
    };
    const bookThreshold = clampStockThreshold(
      overrides?.bookLowStockThreshold ?? schoolForm.bookLowStockThreshold,
      DEFAULT_BOOK_LOW_STOCK_THRESHOLD
    );
    const inventoryThreshold = clampStockThreshold(
      overrides?.inventoryLowStockThreshold ?? schoolForm.inventoryLowStockThreshold,
      DEFAULT_INVENTORY_LOW_STOCK_THRESHOLD
    );
    return {
      schoolName: (overrides?.schoolName ?? schoolForm.schoolName) || activeUnit.defaultSchoolName,
      npsn: (overrides?.npsn ?? schoolForm.npsn) || activeUnit.defaultNpsn,
      level: overrides?.level ?? schoolForm.level ?? activeUnit.level,
      address: overrides?.address ?? schoolForm.address ?? '',
      phone: overrides?.phone ?? schoolForm.phone ?? '',
      email: overrides?.email ?? schoolForm.email ?? '',
      principalName: overrides?.principalName ?? schoolForm.principalName ?? '',
      activeAcademicYear: (overrides?.activeAcademicYear ?? schoolForm.activeAcademicYear) || '2026/2027',
      activeSemester: overrides?.activeSemester ?? schoolForm.activeSemester ?? 'Ganjil',
      schoolHours: overrides?.schoolHours ?? schoolForm.schoolHours ?? activeUnit.defaultHours,
      monthlyTuitionFee: Number(overrides?.monthlyTuitionFee ?? schoolForm.monthlyTuitionFee) || 0,
      documentNumberFormat: overrides?.documentNumberFormat ?? schoolForm.documentNumberFormat ?? 'NO/{JENIS}/{TAHUN}/{URUT}',
      letterheadText: overrides?.letterheadText ?? schoolForm.letterheadText ?? activeUnit.defaultLetterhead,
      reportTemplate: overrides?.reportTemplate ?? schoolForm.reportTemplate ?? activeUnit.defaultReportTemplate,
      integrations: overrides?.integrations ?? schoolForm.integrations ?? activeUnit.defaultFacilitiesNote,
      logoUrl: overrides?.logoUrl ?? schoolForm.logoUrl ?? activeUnit.defaultLogoPath,
      loginBackgroundUrl: overrides?.loginBackgroundUrl ?? schoolForm.loginBackgroundUrl ?? activeUnit.defaultLoginBgPath,
      themePreset: overrides?.themePreset ?? schoolForm.themePreset ?? brandTheme ?? activeUnit.defaultTheme,
      passwordMinLength: mergedPolicy.minLength,
      passwordRequireUppercase: mergedPolicy.requireUppercase,
      passwordRequireNumber: mergedPolicy.requireNumber,
      passwordRequireSpecialChar: mergedPolicy.requireSpecialChar,
      passwordExpirationDays: mergedPolicy.expirationDays,
      bookLowStockThreshold: bookThreshold,
      inventoryLowStockThreshold: inventoryThreshold,
      schoolId: activeSchoolId,
      updatedBy: userProfile.uid,
      updatedAt: serverTimestamp(),
    };
  };

  const handleSaveSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = buildFullSettingsPayload();
      await setDoc(doc(db, 'school_settings', activeSettingsDocId), payload);
      saveCachedBrandingUrls(activeSchoolId, {
        logoUrl: payload.logoUrl,
        loginBackgroundUrl: payload.loginBackgroundUrl,
      });
      onSettingsUpdated?.({
        ...schoolForm,
        logoUrl: payload.logoUrl,
        loginBackgroundUrl: payload.loginBackgroundUrl,
        bookLowStockThreshold: payload.bookLowStockThreshold,
        inventoryLowStockThreshold: payload.inventoryLowStockThreshold,
        schoolId: activeSchoolId,
      });
      await recordAuditLog(
        userProfile.displayName,
        userProfile.role,
        'UPDATE',
        'Pengaturan Sekolah',
        `Memperbarui profil ${activeUnit.shortLabel} (${schoolForm.schoolName}) & ambang stok (Buku <= ${payload.bookLowStockThreshold}, Inventaris <= ${payload.inventoryLowStockThreshold})`
      );
      notify('success', `Pengaturan ${activeUnit.appTitle} dan aset sekolah berhasil disimpan.`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan pengaturan sekolah.');
    }
  };

  const handleUploadBrandingAsset = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'logo' | 'loginBg'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canWrite) return;
    if (!file.type.startsWith('image/')) {
      notify('error', 'Harap pilih file gambar yang valid (JPG, PNG, WEBP, atau JFIF).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      notify('error', 'Ukuran file gambar maksimal 5 MB.');
      return;
    }

    setUploadingBranding(kind);
    try {
      const downloadUrl = await uploadBrandingFileToStorage(file, kind, activeSchoolId, file.type);
      const override =
        kind === 'logo' ? { logoUrl: downloadUrl } : { loginBackgroundUrl: downloadUrl };
      const payload = buildFullSettingsPayload(override);
      await setDoc(doc(db, 'school_settings', activeSettingsDocId), payload);
      const nextForm: SchoolSettings = {
        ...schoolForm,
        ...override,
        schoolId: activeSchoolId,
      };
      setSchoolForm(nextForm);
      onSettingsUpdated?.(nextForm);
      await recordAuditLog(
        userProfile.displayName,
        userProfile.role,
        'UPDATE',
        'Branding & Storage',
        `Mengunggah ${kind === 'logo' ? 'logo sekolah' : 'gambar background login'} (${file.name}) ke Firebase Storage`
      );
      notify(
        'success',
        `${kind === 'logo' ? 'Logo sekolah' : 'Background halaman login'} berhasil diunggah ke Firebase Storage.`
      );
      await onRefresh();
    } catch (err) {
      notify(
        'error',
        err instanceof Error
          ? err.message
          : 'Gagal mengunggah gambar ke Firebase Storage. Pastikan Firebase Storage aktif.'
      );
    } finally {
      setUploadingBranding(null);
    }
  };

  const handleSyncDefaultStorageAssets = async () => {
    if (!canWrite) return;
    setUploadingBranding('sync');
    try {
      const result = await uploadDefaultAssetsToFirebaseStorage(activeUnit);
      if (result.error && !result.logoUrl && !result.loginBackgroundUrl) {
        notify('error', result.error);
        return;
      }
      const nextUrls = {
        logoUrl: result.logoUrl || schoolForm.logoUrl || activeUnit.defaultLogoPath,
        loginBackgroundUrl:
          result.loginBackgroundUrl || schoolForm.loginBackgroundUrl || activeUnit.defaultLoginBgPath,
      };
      const payload = buildFullSettingsPayload(nextUrls);
      await setDoc(doc(db, 'school_settings', activeSettingsDocId), payload);
      saveCachedBrandingUrls(activeSchoolId, nextUrls);
      const nextForm: SchoolSettings = { ...schoolForm, ...nextUrls, schoolId: activeSchoolId };
      setSchoolForm(nextForm);
      onSettingsUpdated?.(nextForm);
      await recordAuditLog(
        userProfile.displayName,
        userProfile.role,
        'UPDATE',
        'Branding & Storage',
        `Menyinkronkan logo dan background default ${activeUnit.defaultSchoolName} ke Firebase Storage`
      );
      notify(
        'success',
        `Aset logo & gambar background ${activeUnit.defaultSchoolName} berhasil disinkronkan ke Firebase Storage.`
      );
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyinkronkan aset ke Firebase Storage.');
    } finally {
      setUploadingBranding(null);
    }
  };

  const handleSelectTheme = async (presetId: BrandThemeId) => {
    onChangeBrandTheme(presetId);
    setSchoolForm((prev) => ({ ...prev, themePreset: presetId }));
    const preset = getBrandThemePreset(presetId);

    if (!canWrite) {
      notify('info', `Tema "${preset.name}" diterapkan pada tampilan browser Anda.`);
      return;
    }

    setSavingTheme(true);
    try {
      await setDoc(doc(db, 'school_settings', activeSettingsDocId), buildFullSettingsPayload({ themePreset: presetId }));
      await recordAuditLog(userProfile.displayName, userProfile.role, 'THEME', 'Tema & Tampilan', `Mengubah skema warna brand ${activeUnit.shortLabel} menjadi ${preset.name}`);
      notify('success', `Skema warna "${preset.name}" berhasil diterapkan dan disimpan untuk ${activeUnit.appTitle}.`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan tema ke server.');
    } finally {
      setSavingTheme(false);
    }
  };

  const trimmedExpiration = expirationDaysText.trim();
  const parsedExpirationNum = /^\d+$/.test(trimmedExpiration) ? Number(trimmedExpiration) : NaN;
  const expirationInputValid =
    Number.isInteger(parsedExpirationNum) && parsedExpirationNum >= 0 && parsedExpirationNum <= 365;

  const handleSaveSecurityPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expirationInputValid) {
      notify('error', 'Masa berlaku kata sandi harus berupa angka bulat antara 0 hingga 365 hari.');
      return;
    }

    const normalized: PasswordPolicy = {
      minLength: clampNumber(policyDraft.minLength, MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH, 8),
      requireUppercase: policyDraft.requireUppercase,
      requireNumber: policyDraft.requireNumber,
      requireSpecialChar: policyDraft.requireSpecialChar,
      expirationDays: parsedExpirationNum,
    };
    setPolicyDraft(normalized);
    setExpirationDaysText(String(normalized.expirationDays));
    const updatedSchoolForm: SchoolSettings = {
      ...schoolForm,
      passwordMinLength: normalized.minLength,
      passwordRequireUppercase: normalized.requireUppercase,
      passwordRequireNumber: normalized.requireNumber,
      passwordRequireSpecialChar: normalized.requireSpecialChar,
      passwordExpirationDays: normalized.expirationDays,
    };
    setSchoolForm(updatedSchoolForm);

    if (!canWrite) {
      notify('error', 'Anda tidak memiliki hak akses untuk mengubah kebijakan keamanan sekolah.');
      return;
    }

    setSavingSecurity(true);
    try {
      const payload = buildFullSettingsPayload({
        passwordMinLength: normalized.minLength,
        passwordRequireUppercase: normalized.requireUppercase,
        passwordRequireNumber: normalized.requireNumber,
        passwordRequireSpecialChar: normalized.requireSpecialChar,
        passwordExpirationDays: normalized.expirationDays,
      });
      await setDoc(doc(db, 'school_settings', activeSettingsDocId), payload);
      saveCachedPasswordPolicy(normalized);
      onSettingsUpdated?.(updatedSchoolForm);
      await recordAuditLog(
        userProfile.displayName,
        userProfile.role,
        'SECURITY_POLICY',
        'Keamanan & Kata Sandi',
        `Memperbarui kebijakan kata sandi: ${formatPasswordPolicySummary(normalized)}`
      );
      notify('success', 'Kebijakan kata sandi disimpan ke Firestore dan validasi pengguna langsung diperbarui.');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan kebijakan keamanan.');
    } finally {
      setSavingSecurity(false);
    }
  };

  const handleUpdateUserRole = async (targetUser: UserProfile, nextRole: UserRole, linkedStuId?: string) => {
    try {
      const resolvedLinkedId = linkedStuId !== undefined ? linkedStuId : targetUser.linkedStudentId || '';
      await updateDocument(
        'users',
        targetUser.uid,
        {
          role: nextRole,
          linkedStudentId: resolvedLinkedId,
        },
        true
      );
      if (resolvedLinkedId && (nextRole === 'orang_tua' || nextRole === 'siswa')) {
        try {
          await updateDocument(
            'students',
            resolvedLinkedId,
            nextRole === 'orang_tua'
              ? { parentUid: targetUser.uid }
              : { studentUid: targetUser.uid },
            true
          );
        } catch {
          // Ignore if student resides in another jenjang
        }
      }
      await recordAuditLog(userProfile.displayName, userProfile.role, 'RBAC', 'Hak Akses', `Mengubah peran ${targetUser.displayName} menjadi ${ROLE_LABELS[nextRole]}`);
      notify('success', `Peran ${targetUser.displayName} diperbarui menjadi ${ROLE_LABELS[nextRole]}.`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memperbarui peran pengguna.');
    }
  };

  const handleUpdateUserStatus = async (targetUser: UserProfile, nextStatus: 'Aktif' | 'Nonaktif') => {
    try {
      await updateDocument(
        'users',
        targetUser.uid,
        { status: nextStatus },
        true
      );
      await recordAuditLog(userProfile.displayName, userProfile.role, 'USER_STATUS', 'Manajemen Pengguna', `Mengubah status akun ${targetUser.displayName} menjadi ${nextStatus}`);
      notify('success', `Status akun ${targetUser.displayName} diperbarui menjadi ${nextStatus}.`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memperbarui status pengguna.');
    }
  };

  const handleSaveRoleMatrix = async () => {
    try {
      const roleDocId = getRolePermissionDocId(currentLevel, selectedRoleEdit);
      await setDoc(doc(db, 'role_permissions', roleDocId), {
        roleId: selectedRoleEdit,
        roleName: ROLE_LABELS[selectedRoleEdit],
        description: `Hak akses khusus peran ${ROLE_LABELS[selectedRoleEdit]} (${activeUnit.shortLabel})`,
        allowedModules: editingModules,
        canWriteModules: selectedRoleEdit === 'siswa' || selectedRoleEdit === 'orang_tua' ? ['elearning', 'communication'] : editingModules,
        schoolId: activeSchoolId,
        updatedBy: userProfile.uid,
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog(userProfile.displayName, userProfile.role, 'RBAC', 'Matriks Hak Akses', `Menyesuaikan izin modul ${activeUnit.shortLabel} untuk peran ${ROLE_LABELS[selectedRoleEdit]}`);
      notify('success', `Matriks hak akses ${activeUnit.shortLabel} untuk ${ROLE_LABELS[selectedRoleEdit]} disimpan.`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan matriks hak akses.');
    }
  };

  const handleDownloadManualBackup = async (mode: 'full' | 'selected') => {
    if (!canWrite) {
      notify('error', 'Hanya Admin Sekolah atau Super Admin yang berwenang melakukan backup data sekolah.');
      return;
    }

    const targetCollections =
      mode === 'full'
        ? BACKUP_COLLECTION_CATALOG.map((c) => c.key)
        : selectedBackupCollections;

    if (targetCollections.length === 0) {
      notify('error', 'Pilih minimal satu koleksi data yang akan dicadangkan.');
      return;
    }

    const shouldMask = mode === 'selected' && maskBackupPii;

    setCreatingBackup(true);
    try {
      const liveSnapshot = await fetchLiveBackupSnapshot(userProfile);
      const backupPackage = await buildSchoolBackupPackage({
        collectionsMap: liveSnapshot,
        selectedCollections: targetCollections,
        settings,
        userProfile,
        maskSensitiveData: shouldMask,
      });

      const now = new Date();
      const dateStr = now.toISOString().slice(0, 10);
      const timeStr = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
      const scopeTag = mode === 'full' ? 'lengkap' : 'terpilih';
      const filename = `edusmart_backup_${scopeTag}_${dateStr}_${timeStr}.json`;

      exportJsonBackup(filename, backupPackage as unknown as Record<string, unknown>);

      const serializedBytes = new Blob([JSON.stringify(backupPackage)]).size;
      const sizeKb = Math.max(1, Math.round(serializedBytes / 1024));

      setLastBackupMeta({
        filename,
        checksumSha256: backupPackage.metadata.checksumSha256,
        totalCollections: backupPackage.metadata.totalCollections,
        totalRecords: backupPackage.metadata.totalRecords,
        sizeKb,
        exportedAt: backupPackage.metadata.exportedAt,
        scope: backupPackage.metadata.backupScope,
        masked: shouldMask,
      });

      await recordAuditLog(
        userProfile.displayName,
        userProfile.role,
        'MANUAL_BACKUP',
        'Backup Data JSON',
        `Mengunduh backup ${mode === 'full' ? 'penuh' : 'terpilih'} (${backupPackage.metadata.totalCollections} koleksi, ${backupPackage.metadata.totalRecords} entri${shouldMask ? ', PII disamarkan' : ''}) · SHA-256: ${backupPackage.metadata.checksumSha256.slice(0, 12)}...`
      );
      notify(
        'success',
        `Backup JSON berhasil diunduh (${backupPackage.metadata.totalCollections} koleksi, ${backupPackage.metadata.totalRecords} data).`
      );
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal membuat file backup JSON.');
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVerifyingBackup(true);
    try {
      if (file.size > 25 * 1024 * 1024) {
        notify('error', 'Ukuran file backup maksimal 25 MB.');
        return;
      }
      const text = await file.text();
      const result = await verifyBackupJsonFile(text);
      setBackupVerifyResult({ fileName: file.name, result });

      if (result.checksumStatus === 'mismatch') {
        notify(
          'error',
          `Peringatan Integritas: Checksum file "${file.name}" tidak cocok. File mungkin telah dimodifikasi atau rusak.`
        );
      } else {
        notify(
          'success',
          `File backup "${file.name}" terverifikasi (${result.totalCollections} koleksi, ${result.totalRecords} entri).`
        );
      }

      await recordAuditLog(
        userProfile.displayName,
        userProfile.role,
        'RESTORE_CHECK',
        'Backup & Pemulihan',
        `Memvalidasi file backup ${file.name} (${result.totalCollections} koleksi, ${result.totalRecords} entri, status checksum: ${result.checksumStatus})`
      );
      await onRefresh();
    } catch (err) {
      setBackupVerifyResult(null);
      notify('error', err instanceof Error ? err.message : 'File backup JSON tidak valid.');
    } finally {
      setVerifyingBackup(false);
      e.target.value = '';
    }
  };

  const handleSelectUserCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 2 * 1024 * 1024) {
        notify('error', 'Ukuran file CSV maksimal 2 MB.');
        return;
      }
      const text = await file.text();
      const parsed = parseCsvImport(text);
      if (parsed.length === 0) {
        notify('error', 'File CSV kosong atau tidak memiliki baris data yang valid.');
        return;
      }
      if (parsed.length > 500) {
        notify('error', 'Maksimal 500 baris pengguna per sekali impor CSV.');
        return;
      }
      const summary = validateUserCsvRows(parsed, users, students);
      setCsvImportFileName(file.name);
      setCsvImportSummary(summary);
    } catch {
      notify('error', 'Gagal membaca file CSV. Pastikan format file UTF-8 valid.');
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmUserCsvImport = async () => {
    if (!canWrite || !csvImportSummary) return;
    const validRows = csvImportSummary.rows.filter((r) => r.isValid && r.normalized);
    if (validRows.length === 0) {
      notify('error', 'Tidak ada baris valid yang dapat diimpor.');
      return;
    }

    setImportingCsv(true);
    try {
      const chunkSize = 400;
      for (let i = 0; i < validRows.length; i += chunkSize) {
        const chunk = validRows.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        for (const row of chunk) {
          if (!row.normalized) continue;
          const uid = generateSafeId('usr_csv');
          batch.set(doc(db, 'users', uid), {
            uid,
            displayName: row.normalized.displayName,
            email: row.normalized.email,
            role: row.normalized.role,
            phone: row.normalized.phone,
            linkedStudentId: row.normalized.linkedStudentId,
            photoUrl: '',
            status: row.normalized.status,
            schoolId: activeSchoolId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, 'users');
        }
      }

      await recordAuditLog(
        userProfile.displayName,
        userProfile.role,
        'BULK_IMPORT',
        'Manajemen Pengguna',
        `Mengimpor ${validRows.length} akun pengguna dari CSV "${csvImportFileName}" (${csvImportSummary.invalidCount} baris dilewati)`
      );
      notify(
        'success',
        `Berhasil mengimpor ${validRows.length} profil pengguna ke Firestore${
          csvImportSummary.invalidCount > 0 ? ` (${csvImportSummary.invalidCount} baris bermasalah dilewati)` : ''
        }.`
      );
      setCsvImportSummary(null);
      setCsvImportFileName('');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mengimpor profil pengguna.');
    } finally {
      setImportingCsv(false);
    }
  };

  const activePreset = getBrandThemePreset(brandTheme);
  const activePolicy = passwordPolicy || extractPasswordPolicy(settings);
  const testValidation = validatePasswordAgainstPolicy(testPassword, policyDraft);
  const sliderProgressPercent =
    ((clampNumber(policyDraft.minLength, MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH, 8) - MIN_PASSWORD_LENGTH) /
      (MAX_PASSWORD_LENGTH - MIN_PASSWORD_LENGTH)) *
    100;
  const usersWithPasswordMeta = users.filter((u) => Boolean(u.passwordUpdatedAt));
  const affectedExpiredCount = usersWithPasswordMeta.filter(
    (u) => getPasswordExpirationStatus(u.passwordUpdatedAt, policyDraft).expired
  ).length;
  const affectedExpiringSoonCount = usersWithPasswordMeta.filter(
    (u) => getPasswordExpirationStatus(u.passwordUpdatedAt, policyDraft).expiringSoon
  ).length;

  const passwordChangeLogs = [...auditLogs]
    .filter((log) => log.action === 'PASSWORD_CHANGE')
    .sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));

  const normalizedPwQuery = pwAuditSearch.trim().toLowerCase();

  const filteredPasswordUsers = [...users]
    .sort((a, b) => toTimestampMs(b.passwordUpdatedAt) - toTimestampMs(a.passwordUpdatedAt))
    .filter((u) => {
      const exp = getPasswordExpirationStatus(u.passwordUpdatedAt, activePolicy);
      const matchesQuery =
        !normalizedPwQuery ||
        u.displayName.toLowerCase().includes(normalizedPwQuery) ||
        u.email.toLowerCase().includes(normalizedPwQuery) ||
        (ROLE_LABELS[u.role] || u.role).toLowerCase().includes(normalizedPwQuery);
      if (!matchesQuery) return false;
      if (pwAuditStatusFilter === 'sso') return !u.passwordUpdatedAt;
      if (pwAuditStatusFilter === 'expired') return Boolean(u.passwordUpdatedAt) && exp.expired;
      if (pwAuditStatusFilter === 'expiring') return Boolean(u.passwordUpdatedAt) && exp.expiringSoon;
      if (pwAuditStatusFilter === 'valid') return Boolean(u.passwordUpdatedAt) && !exp.expired && !exp.expiringSoon;
      return true;
    });

  const filteredPasswordLogs = passwordChangeLogs.filter((log) => {
    if (!normalizedPwQuery) return true;
    return (
      log.actorName.toLowerCase().includes(normalizedPwQuery) ||
      log.actorEmail.toLowerCase().includes(normalizedPwQuery) ||
      log.detail.toLowerCase().includes(normalizedPwQuery) ||
      log.actorRole.toLowerCase().includes(normalizedPwQuery)
    );
  });

  const activeValidPasswordUsersCount = usersWithPasswordMeta.filter((u) => {
    const exp = getPasswordExpirationStatus(u.passwordUpdatedAt, activePolicy);
    return !exp.expired && !exp.expiringSoon;
  }).length;
  const attentionPasswordUsersCount = usersWithPasswordMeta.filter((u) => {
    const exp = getPasswordExpirationStatus(u.passwordUpdatedAt, activePolicy);
    return exp.expired || exp.expiringSoon;
  }).length;

  const fallbackCollectionsMap = buildFallbackCollectionsMap(allDataBackup);
  const totalDatabaseRecords = BACKUP_COLLECTION_CATALOG.reduce(
    (sum, item) => sum + (fallbackCollectionsMap[item.key]?.length || 0),
    0
  );
  const selectedBackupRecordCount = selectedBackupCollections.reduce(
    (sum, key) => sum + (fallbackCollectionsMap[key]?.length || 0),
    0
  );
  const backupAuditHistory = [...auditLogs]
    .filter((log) => log.action === 'MANUAL_BACKUP' || log.action === 'RESTORE_CHECK')
    .sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));
  const latestManualBackupLog = backupAuditHistory.find((log) => log.action === 'MANUAL_BACKUP');

  const backupCategories: { id: BackupCategoryId; title: string }[] = [
    { id: 'config', title: 'Konfigurasi & Keamanan' },
    { id: 'academic', title: 'Akademik & Kesiswaan' },
    { id: 'learning', title: 'Pembelajaran & Penilaian' },
    { id: 'operations', title: 'Kepegawaian, Keuangan & Sarpras' },
  ];

  const isBootstrapAuditAdmin = userProfile.email === BOOTSTRAP_ADMIN_EMAIL;
  const auditActionOptions = resolveAuditActionOptions(liveAuditLogs);
  const auditActorOptions = resolveAuditActorOptions(liveAuditLogs, users);
  const filteredGlobalAuditLogs = filterAndSortAuditLogs(liveAuditLogs, auditFilters);
  const auditSummary = summarizeAuditLogs(filteredGlobalAuditLogs, liveAuditLogs);
  const hasInvertedAuditDates = isAuditDateRangeInverted(
    auditFilters.startDate,
    auditFilters.endDate
  );

  const AUDIT_PAGE_SIZE = 25;
  const totalAuditPages = Math.max(
    1,
    Math.ceil(filteredGlobalAuditLogs.length / AUDIT_PAGE_SIZE)
  );
  const safeAuditPage = Math.min(auditPage, totalAuditPages);
  const paginatedGlobalAuditLogs = filteredGlobalAuditLogs.slice(
    (safeAuditPage - 1) * AUDIT_PAGE_SIZE,
    safeAuditPage * AUDIT_PAGE_SIZE
  );

  const handleRefreshGlobalAuditLogs = async (
    targetActorUid = auditFilters.actorUid,
    silent = false
  ) => {
    setAuditRefreshing(true);
    try {
      const freshLogs = await fetchGlobalAuditLogs(userProfile, targetActorUid);
      setLiveAuditLogs(freshLogs);
      setAuditScopedUid(targetActorUid.trim());
      setAuditLastSyncedAt(new Date());
      setAuditPage(1);
      if (!silent) {
        notify(
          'success',
          targetActorUid.trim()
            ? `Berhasil memuat ${freshLogs.length} riwayat aktivitas untuk User ID ${targetActorUid.trim()}.`
            : `Berhasil menyinkronkan ${freshLogs.length} riwayat aktivitas dari Firestore.`
        );
      }
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'Gagal memuat riwayat audit log dari Firestore.'
      );
    } finally {
      setAuditRefreshing(false);
    }
  };

  const handleAuditPresetChange = (preset: AuditDatePreset) => {
    const bounds = resolveAuditPresetDates(
      preset,
      auditFilters.startDate,
      auditFilters.endDate
    );
    setAuditFilters((prev) => ({
      ...prev,
      datePreset: preset,
      startDate: bounds.startDate,
      endDate: bounds.endDate,
    }));
    setAuditPage(1);
  };

  const handleSelectAuditActorUid = async (nextActorUid: string) => {
    setAuditFilters((prev) => ({
      ...prev,
      actorUid: nextActorUid,
    }));
    setAuditPage(1);
    if (
      isBootstrapAuditAdmin &&
      (nextActorUid !== '' || auditScopedUid !== '')
    ) {
      await handleRefreshGlobalAuditLogs(nextActorUid, true);
    }
  };

  const handleResetAuditFilters = async () => {
    setAuditFilters({
      datePreset: 'all',
      startDate: '',
      endDate: '',
      action: '',
      actorUid: '',
      actorUidQuery: '',
      searchText: '',
    });
    setAuditPage(1);
    if (auditScopedUid) {
      await handleRefreshGlobalAuditLogs('', true);
    }
  };

  const handleCopyAuditUid = async (uid: string) => {
    if (!uid) return;
    try {
      await navigator.clipboard?.writeText(uid);
      setCopiedAuditUid(uid);
      setTimeout(() => {
        setCopiedAuditUid((curr) => (curr === uid ? '' : curr));
      }, 2000);
    } catch {
      notify('info', `User ID: ${uid}`);
    }
  };

  const handleExportGlobalAuditCsv = () => {
    if (filteredGlobalAuditLogs.length === 0) {
      notify('error', 'Tidak ada data audit log sesuai filter untuk diekspor.');
      return;
    }
    const headers = [
      'ID Log',
      'Waktu',
      'User ID (actorUid)',
      'Nama Pengguna',
      'Email',
      'Peran',
      'Jenis Aksi',
      'Label Aksi',
      'Modul',
      'Detail Aktivitas',
    ];
    const rows = filteredGlobalAuditLogs.map((log) => {
      const meta = getAuditActionMeta(log.action);
      return [
        log.id || '-',
        formatDateTimeId(log.createdAt),
        log.actorUid || '-',
        log.actorName || '-',
        log.actorEmail || '-',
        ROLE_LABELS[log.actorRole as keyof typeof ROLE_LABELS] || log.actorRole || '-',
        log.action || '-',
        meta.label,
        log.module || '-',
        log.detail || '-',
      ];
    });
    const stamp = new Date().toISOString().slice(0, 10);
    exportToExcelCSV(`audit_log_global_edusmart_${stamp}.csv`, headers, rows);
    notify(
      'success',
      `Berhasil mengekspor ${filteredGlobalAuditLogs.length} baris audit log ke CSV.`
    );
  };

  return (
    <div className="space-y-5">
      <div className="inline-flex flex-wrap p-1 bg-slate-100 dark:bg-slate-800 rounded-lg gap-1">
        <button onClick={() => setTab('school')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'school' ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
          Pengaturan Sekolah
        </button>
        <button onClick={() => setTab('theme')} className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'theme' ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
          <Palette className="w-3.5 h-3.5" />
          Tema &amp; Tampilan
        </button>
        <button onClick={() => setTab('security')} className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'security' ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
          <KeyRound className="w-3.5 h-3.5" />
          Keamanan &amp; Kata Sandi
        </button>
        <button onClick={() => setTab('password_audit')} className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'password_audit' ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
          <FileKey2 className="w-3.5 h-3.5" />
          Audit Perubahan Sandi ({passwordChangeLogs.length})
        </button>
        <button onClick={() => setTab('rbac')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'rbac' ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
          Pengguna & Hak Akses (10 Role)
        </button>
        <button onClick={() => setTab('audit')} className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'audit' ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
          <History className="w-3.5 h-3.5" />
          Riwayat Aktivitas / Audit Log ({liveAuditLogs.length})
        </button>
        <button onClick={() => setTab('backup')} className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'backup' ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
          <FileJson className="w-3.5 h-3.5" />
          Backup &amp; Pemulihan Data
        </button>
      </div>

      {tab === 'school' && (() => {
        const resolvedBranding = resolveEffectiveBrandingAssets(activeUnit, schoolForm);
        return (
        <form onSubmit={handleSaveSchool} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Identitas, Fasilitas, Aset Visual &amp; Dokumen ({activeUnit.appTitle})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Workspace terisolasi untuk unit <span className="font-semibold">{activeUnit.fullName}</span> ({activeUnit.gradeRangeLabel} · School ID: <span className="font-mono">{activeSchoolId}</span>).
              </p>
            </div>
            {onSwitchSchoolLevel && (
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 self-start">
                {ALL_SCHOOL_LEVELS.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => onSwitchSchoolLevel(lvl)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      lvl === currentLevel
                        ? 'bg-brand text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Nama Sekolah</label>
              <input value={schoolForm.schoolName} onChange={(e) => setSchoolForm({ ...schoolForm, schoolName: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">NPSN</label>
              <input value={schoolForm.npsn} onChange={(e) => setSchoolForm({ ...schoolForm, npsn: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Jenjang Pendidikan Unit Aktif</label>
              <select
                value={schoolForm.level}
                onChange={(e) => {
                  const chosen = e.target.value as SchoolLevel;
                  if (onSwitchSchoolLevel && chosen !== currentLevel) {
                    onSwitchSchoolLevel(chosen);
                  } else {
                    setSchoolForm({ ...schoolForm, level: chosen });
                  }
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="SD">SD / MI</option>
                <option value="SMP">SMP / MTs</option>
                <option value="SMA">SMA / MA</option>
                <option value="SMK">SMK</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Kepala Sekolah</label>
              <input value={schoolForm.principalName} onChange={(e) => setSchoolForm({ ...schoolForm, principalName: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Nomor Telepon</label>
              <input value={schoolForm.phone} onChange={(e) => setSchoolForm({ ...schoolForm, phone: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Email Resmi Sekolah</label>
              <input value={schoolForm.email} onChange={(e) => setSchoolForm({ ...schoolForm, email: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Alamat Sekolah</label>
              <input value={schoolForm.address} onChange={(e) => setSchoolForm({ ...schoolForm, address: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Ringkasan Fasilitas Sekolah</label>
              <input value={schoolForm.integrations} onChange={(e) => setSchoolForm({ ...schoolForm, integrations: e.target.value })} placeholder="cth: Ruang kelas ber-AC & proyektor LCD, perpustakaan" className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Tahun Ajaran Aktif</label>
              <input value={schoolForm.activeAcademicYear} onChange={(e) => setSchoolForm({ ...schoolForm, activeAcademicYear: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Semester Aktif</label>
              <select value={schoolForm.activeSemester} onChange={(e) => setSchoolForm({ ...schoolForm, activeSemester: e.target.value as 'Ganjil' | 'Genap' })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Jam Sekolah</label>
              <input value={schoolForm.schoolHours} onChange={(e) => setSchoolForm({ ...schoolForm, schoolHours: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Biaya SPP Default (Rp)</label>
              <input type="number" value={schoolForm.monthlyTuitionFee} onChange={(e) => setSchoolForm({ ...schoolForm, monthlyTuitionFee: Number(e.target.value) })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Format Nomor Dokumen</label>
              <input value={schoolForm.documentNumberFormat} onChange={(e) => setSchoolForm({ ...schoolForm, documentNumberFormat: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Template Rapor</label>
              <input value={schoolForm.reportTemplate} onChange={(e) => setSchoolForm({ ...schoolForm, reportTemplate: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Teks Kop Surat Resmi</label>
            <input value={schoolForm.letterheadText} onChange={(e) => setSchoolForm({ ...schoolForm, letterheadText: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
          </div>

          {/* Firebase Storage Branding Assets */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <ImageIcon className="w-4 h-4 text-brand dark:text-brand-light shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Logo Sekolah &amp; Gambar Latar Halaman Login (Firebase Storage)
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Logo tampil otomatis di Header, Sidebar, Login, dan Kartu Pelajar. Gambar latar kampus ditampilkan pada halaman Login.
                  </p>
                </div>
              </div>
              {canWrite && (
                <button
                  type="button"
                  disabled={uploadingBranding !== null}
                  onClick={handleSyncDefaultStorageAssets}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-60 shrink-0"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  {uploadingBranding === 'sync' ? 'Menyinkronkan...' : 'Sinkronkan Aset Bawaan ke Firebase Storage'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Logo Card */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center gap-4">
                <img
                  src={resolvedBranding.logoUrl}
                  alt={`Logo ${schoolForm.schoolName}`}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (!img.src.endsWith(activeUnit.defaultLogoPath)) {
                      img.src = activeUnit.defaultLogoPath;
                    }
                  }}
                  className="w-16 h-16 rounded-xl object-contain bg-white border border-slate-200 p-1 shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">Logo Sekolah</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Sumber:{' '}
                    <span className={isFirebaseStorageUrl(schoolForm.logoUrl) ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'font-medium'}>
                      {isFirebaseStorageUrl(schoolForm.logoUrl) ? 'Firebase Storage' : 'Aset Lokal Bawaan'}
                    </span>
                  </div>
                  {canWrite && (
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingBranding === 'logo' ? 'Mengunggah...' : 'Unggah Logo Baru'}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingBranding !== null}
                        onChange={(e) => handleUploadBrandingAsset(e, 'logo')}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* Login Background Card */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center gap-4">
                <img
                  src={resolvedBranding.loginBackgroundUrl}
                  alt={`Foto Lingkungan ${schoolForm.schoolName}`}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (!img.src.endsWith(activeUnit.defaultLoginBgPath)) {
                      img.src = activeUnit.defaultLoginBgPath;
                    }
                  }}
                  className="w-24 h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">Foto Latar Halaman Login</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Sumber:{' '}
                    <span className={isFirebaseStorageUrl(schoolForm.loginBackgroundUrl) ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'font-medium'}>
                      {isFirebaseStorageUrl(schoolForm.loginBackgroundUrl) ? 'Firebase Storage' : 'Aset Lokal Bawaan'}
                    </span>
                  </div>
                  {canWrite && (
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingBranding === 'loginBg' ? 'Mengunggah...' : 'Unggah Background Login'}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingBranding !== null}
                        onChange={(e) => handleUploadBrandingAsset(e, 'loginBg')}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-start gap-2.5">
              <BellRing className="w-4 h-4 text-brand dark:text-brand-light shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Ambang Batas Peringatan Stok (Notifikasi Dashboard)
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sistem akan menampilkan peringatan otomatis di Dashboard ketika stok tersedia buku perpustakaan atau jumlah unit inventaris mencapai atau di bawah nilai ambang batas berikut.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">
                  Minimum Stok Buku Perpustakaan (eksemplar)
                </label>
                <input
                  type="number"
                  min={0}
                  max={MAX_STOCK_THRESHOLD}
                  value={schoolForm.bookLowStockThreshold ?? DEFAULT_BOOK_LOW_STOCK_THRESHOLD}
                  onChange={(e) =>
                    setSchoolForm({
                      ...schoolForm,
                      bookLowStockThreshold: clampStockThreshold(
                        e.target.value,
                        DEFAULT_BOOK_LOW_STOCK_THRESHOLD
                      ),
                    })
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Peringatan muncul jika stok tersedia &le; {schoolForm.bookLowStockThreshold ?? DEFAULT_BOOK_LOW_STOCK_THRESHOLD} eksemplar (0 – {MAX_STOCK_THRESHOLD}).
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  Minimum Stok Inventaris Barang (unit)
                </label>
                <input
                  type="number"
                  min={0}
                  max={MAX_STOCK_THRESHOLD}
                  value={schoolForm.inventoryLowStockThreshold ?? DEFAULT_INVENTORY_LOW_STOCK_THRESHOLD}
                  onChange={(e) =>
                    setSchoolForm({
                      ...schoolForm,
                      inventoryLowStockThreshold: clampStockThreshold(
                        e.target.value,
                        DEFAULT_INVENTORY_LOW_STOCK_THRESHOLD
                      ),
                    })
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Peringatan muncul jika jumlah barang &le; {schoolForm.inventoryLowStockThreshold ?? DEFAULT_INVENTORY_LOW_STOCK_THRESHOLD} unit (0 – {MAX_STOCK_THRESHOLD}).
                </p>
              </div>
            </div>
          </div>

          {canWrite && (
            <div className="flex justify-end">
              <button type="submit" className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand hover:bg-brand-hover text-white text-sm font-medium rounded-lg cursor-pointer">
                <Save className="w-4 h-4" /> Simpan Pengaturan Sekolah
              </button>
            </div>
          )}
        </form>
        );
      })()}

      {tab === 'theme' && (
        <div className="space-y-6">
          {/* Mode Tampilan Terang / Gelap */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">Mode Tampilan Antarmuka</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Pilih kenyamanan visual siang hari (terang) atau pencahayaan redup (gelap) sesuai preferensi Anda.
                </p>
              </div>
              {brandTheme !== 'navy' && (
                <button
                  type="button"
                  disabled={savingTheme}
                  onClick={() => handleSelectTheme('navy')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset ke Tema Default
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  if (darkMode) onToggleDark();
                }}
                className={`flex items-center justify-between p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  !darkMode
                    ? 'border-brand bg-slate-50 dark:bg-slate-800/70'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-amber-50 dark:bg-slate-800 border border-amber-200/70 dark:border-slate-700 flex items-center justify-center text-amber-600">
                    <Sun className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">Mode Terang (Light)</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Latar bersih kontras tinggi untuk ruang kelas & kantor</div>
                  </div>
                </div>
                {!darkMode && <Check className="w-4 h-4 text-brand dark:text-brand-light shrink-0" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!darkMode) onToggleDark();
                }}
                className={`flex items-center justify-between p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  darkMode
                    ? 'border-brand bg-slate-50 dark:bg-slate-800/70'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center text-slate-200">
                    <Moon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">Mode Gelap (Dark)</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Mengurangi silau layar pada penggunaan malam hari</div>
                  </div>
                </div>
                {darkMode && <Check className="w-4 h-4 text-brand dark:text-brand-light shrink-0" />}
              </button>
            </div>
          </div>

          {/* Skema Warna Brand Preset */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Palette className="w-4 h-4 text-brand dark:text-brand-light" />
                  Skema Warna Brand Aplikasi
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {canWrite
                    ? 'Pilih palet warna identitas institusi sekolah Anda. Perubahan langsung diterapkan di seluruh modul dan disimpan otomatis.'
                    : 'Pilih palet warna tampilan untuk sesi browser Anda. Perubahan permanen tingkat sekolah dikelola oleh Admin Sekolah.'}
                </p>
              </div>
              <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Aktif: <span className="font-semibold text-brand dark:text-brand-light">{activePreset.name}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {BRAND_THEMES.map((preset) => {
                const isSelected = preset.id === brandTheme;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={savingTheme}
                    onClick={() => handleSelectTheme(preset.id)}
                    className={`group text-left p-4 rounded-xl border transition-all cursor-pointer disabled:opacity-60 ${
                      isSelected
                        ? 'border-brand ring-1 ring-brand bg-slate-50/90 dark:bg-slate-800/80'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-7 h-7 rounded-lg border border-black/10"
                          style={{ backgroundColor: preset.primary }}
                          title="Warna Utama"
                        />
                        <span
                          className="w-5 h-7 rounded-md border border-black/10"
                          style={{ backgroundColor: preset.hover }}
                          title="Warna Interaktif"
                        />
                        <span
                          className="w-3.5 h-7 rounded-md border border-black/10"
                          style={{ backgroundColor: preset.accent }}
                          title="Aksen Grafik & Fokus"
                        />
                      </div>
                      {isSelected ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand dark:text-brand-light">
                          <Check className="w-3.5 h-3.5" /> Aktif
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300">
                          Terapkan
                        </span>
                      )}
                    </div>

                    <div className="text-sm font-semibold text-slate-900 dark:text-white">{preset.name}</div>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">{preset.tagline}</div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pratinjau Langsung Antarmuka */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Pratinjau Langsung Komponen Antarmuka</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Simulasi tampilan navigasi sidebar, tombol aksi, dan palet grafik pada skema {activePreset.name}.</p>
              </div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">{activePreset.primary}</span>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-4 bg-slate-50 dark:bg-slate-950">
              {/* Mini Sidebar Preview */}
              <div className="p-4 bg-white dark:bg-slate-900 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <img
                    src={resolveEffectiveBrandingAssets(activeUnit, schoolForm).logoUrl}
                    alt={schoolForm.schoolName}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-md bg-white border border-slate-200 object-contain p-0.5 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-brand dark:text-white truncate">Aplikasi Manajemen Sekolah</div>
                    <div className="text-[10px] text-slate-500 truncate max-w-[130px]">{schoolForm.schoolName}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-brand text-white text-xs font-medium">
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  <span>Dashboard</span>
                </div>
                <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-400 text-xs">
                  <Users className="w-3.5 h-3.5" />
                  <span>Data Siswa</span>
                </div>
              </div>

              {/* Mini Content Preview */}
              <div className="md:col-span-3 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Ringkasan Tahun Ajaran {schoolForm.activeAcademicYear}</div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">Statistik Kehadiran &amp; Keuangan Sekolah</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1.5 rounded-lg border border-brand text-brand dark:border-brand-light dark:text-brand-light text-xs font-medium">
                      Cetak PDF
                    </span>
                    <span className="px-3 py-1.5 rounded-lg bg-brand text-white text-xs font-medium">
                      Tambah Data
                    </span>
                  </div>
                </div>

                {/* Mini Chart Bars Preview */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2.5">Palet Warna Grafik Modul Dashboard</div>
                  <div className="flex items-end gap-2 h-14">
                    {activePreset.chartPalette.map((col, idx) => (
                      <div key={col + idx} className="flex-1 flex flex-col items-center gap-1">
                        <div
                          className="w-full rounded-t"
                          style={{
                            backgroundColor: col,
                            height: `${38 - idx * 4}px`,
                          }}
                        />
                        <span className="text-[10px] font-mono text-slate-400 hidden sm:block">{col}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'security' && (
        <form onSubmit={handleSaveSecurityPolicy} className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Kolom Konfigurasi Kebijakan */}
            <div className="lg:col-span-7 space-y-6">
              {/* Kompleksitas Kata Sandi */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-brand dark:text-brand-light" />
                      Persyaratan Kompleksitas Kata Sandi
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Disimpan ke koleksi Firestore <span className="font-mono">school_settings</span> dan langsung memperbarui validasi pendaftaran serta perubahan sandi pengguna.
                    </p>
                  </div>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() => {
                        setPolicyDraft(DEFAULT_PASSWORD_POLICY);
                        setExpirationDaysText(String(DEFAULT_PASSWORD_POLICY.expirationDays));
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Reset Standar
                    </button>
                  )}
                </div>

                {/* Visual Slider Panjang Minimal (8-20 Karakter) */}
                <div className="p-4 sm:p-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <label htmlFor="min-length-slider" className="text-sm font-semibold text-slate-900 dark:text-white">
                        Panjang Minimal Kata Sandi (Minimum Password Length)
                      </label>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Geser slider antara 8 hingga 20 karakter untuk menentukan panjang minimum wajib.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-3 py-1.5 text-sm font-mono font-bold rounded-lg bg-brand text-white tabular-nums shadow-sm">
                        {policyDraft.minLength} karakter
                      </span>
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        {policyDraft.minLength >= 14
                          ? 'Sangat Kuat'
                          : policyDraft.minLength >= 10
                          ? 'Kuat'
                          : 'Standar'}
                      </span>
                    </div>
                  </div>

                  {/* Custom Visual Track + Range Slider */}
                  <div className="space-y-2">
                    <div className="relative h-6 flex items-center">
                      <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className="h-full bg-brand transition-all duration-150 rounded-full"
                          style={{ width: `${sliderProgressPercent}%` }}
                        />
                      </div>
                      <input
                        id="min-length-slider"
                        type="range"
                        min={MIN_PASSWORD_LENGTH}
                        max={MAX_PASSWORD_LENGTH}
                        step={1}
                        disabled={!canWrite}
                        value={policyDraft.minLength}
                        onChange={(e) =>
                          setPolicyDraft((prev) => ({
                            ...prev,
                            minLength: clampNumber(e.target.value, MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH, 8),
                          }))
                        }
                        aria-label="Minimum Password Length (8-20 karakter)"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed z-10"
                      />
                      <div
                        className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-white dark:bg-slate-950 border-[3px] border-brand shadow-md transition-all duration-150"
                        style={{ left: `${sliderProgressPercent}%` }}
                      />
                    </div>

                    {/* Skala Nilai Slider 8 - 20 */}
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400 px-0.5">
                      {[8, 10, 12, 14, 16, 18, 20].map((tick) => (
                        <button
                          key={tick}
                          type="button"
                          disabled={!canWrite}
                          onClick={() => setPolicyDraft((prev) => ({ ...prev, minLength: tick }))}
                          className={`px-1 py-0.5 rounded cursor-pointer disabled:cursor-not-allowed transition-colors ${
                            policyDraft.minLength === tick
                              ? 'text-brand dark:text-brand-light font-bold'
                              : 'hover:text-slate-800 dark:hover:text-slate-200'
                          }`}
                        >
                          {tick}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Checkboxes Aturan Karakter Wajib */}
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Kombinasi Karakter Wajib
                  </div>
                  {[
                    {
                      id: 'req-uppercase',
                      key: 'requireUppercase' as const,
                      title: 'Wajib Huruf Kapital (Require Uppercase)',
                      desc: 'Kata sandi harus memuat minimal satu huruf besar alfabet (A–Z).',
                      sample: 'A-Z',
                    },
                    {
                      id: 'req-number',
                      key: 'requireNumber' as const,
                      title: 'Wajib Angka (Require Numbers)',
                      desc: 'Kata sandi harus memuat minimal satu karakter angka numerik (0–9).',
                      sample: '0-9',
                    },
                    {
                      id: 'req-special',
                      key: 'requireSpecialChar' as const,
                      title: 'Wajib Karakter Khusus (Require Special Characters)',
                      desc: 'Kata sandi harus memuat minimal satu simbol atau karakter spesial (!@#$%^&*...).',
                      sample: '!@#$%',
                    },
                  ].map((item) => {
                    const checked = policyDraft[item.key];
                    return (
                      <label
                        key={item.key}
                        htmlFor={item.id}
                        className={`flex items-center justify-between gap-4 p-3.5 rounded-xl border transition-colors ${
                          canWrite ? 'cursor-pointer' : 'cursor-not-allowed opacity-75'
                        } ${
                          checked
                            ? 'border-brand/50 bg-slate-50 dark:bg-slate-800/70'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            id={item.id}
                            type="checkbox"
                            disabled={!canWrite}
                            checked={checked}
                            onChange={(e) =>
                              setPolicyDraft((prev) => ({ ...prev, [item.key]: e.target.checked }))
                            }
                            className="mt-0.5 h-4 w-4 accent-[var(--brand-primary)] rounded cursor-pointer shrink-0"
                          />
                          <div>
                            <div className="text-sm font-medium text-slate-900 dark:text-white">{item.title}</div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{item.desc}</div>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-mono rounded border shrink-0 ${
                            checked
                              ? 'border-brand/30 bg-brand/10 text-brand dark:text-brand-light font-semibold'
                              : 'border-slate-200 dark:border-slate-700 text-slate-400'
                          }`}
                        >
                          {item.sample}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Masa Berlaku & Kedaluwarsa (Text Input + Preset Cepat) */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <Clock className="w-4 h-4 text-brand dark:text-brand-light" />
                    Masa Berlaku Kata Sandi (Password Expiration Days)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Tetapkan jumlah hari sebelum pengguna diminta memperbarui kata sandi. Masukkan <span className="font-mono font-semibold">0</span> untuk menonaktifkan kedaluwarsa.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                  <div>
                    <label htmlFor="expiration-days-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Masa Berlaku Kata Sandi (Hari)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="expiration-days-input"
                        type="text"
                        inputMode="numeric"
                        disabled={!canWrite}
                        value={expirationDaysText}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setExpirationDaysText(raw);
                          const trimmed = raw.trim();
                          if (/^\d+$/.test(trimmed)) {
                            const val = Number(trimmed);
                            if (val >= 0 && val <= 365) {
                              setPolicyDraft((prev) => ({ ...prev, expirationDays: val }));
                            }
                          }
                        }}
                        placeholder="Contoh: 90"
                        className={`w-full px-3 py-2 text-sm font-mono rounded-lg border bg-white dark:bg-slate-800 text-slate-900 dark:text-white tabular-nums ${
                          expirationInputValid
                            ? 'border-slate-200 dark:border-slate-700'
                            : 'border-red-500 dark:border-red-500'
                        }`}
                      />
                      <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">hari</span>
                    </div>
                    {!expirationInputValid ? (
                      <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">
                        Masukkan bilangan bulat antara 0 hingga 365 hari.
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        Rentang yang diizinkan: 0 – 365 hari.
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="expiration-preset" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Pilihan Cepat Standar Sekolah
                    </label>
                    <select
                      id="expiration-preset"
                      disabled={!canWrite}
                      value={
                        expirationInputValid && [0, 30, 60, 90, 180, 365].includes(parsedExpirationNum)
                          ? parsedExpirationNum
                          : 'custom'
                      }
                      onChange={(e) => {
                        if (e.target.value !== 'custom') {
                          const nextVal = clampNumber(e.target.value, 0, 365, 90);
                          setExpirationDaysText(String(nextVal));
                          setPolicyDraft((prev) => ({ ...prev, expirationDays: nextVal }));
                        }
                      }}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    >
                      <option value={0}>Tidak Pernah Kedaluwarsa (0 hari)</option>
                      <option value={30}>Setiap 30 Hari (Ketat)</option>
                      <option value={60}>Setiap 60 Hari</option>
                      <option value={90}>Setiap 90 Hari (Standar Institusi)</option>
                      <option value={180}>Setiap 180 Hari (1 Semester)</option>
                      <option value={365}>Setiap 365 Hari (1 Tahun)</option>
                      {(!expirationInputValid || ![0, 30, 60, 90, 180, 365].includes(parsedExpirationNum)) && (
                        <option value="custom">Kustom ({expirationDaysText || '—'} hari)</option>
                      )}
                    </select>
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    {policyDraft.expirationDays > 0
                      ? `Sistem memberi peringatan mulai 7 hari sebelum masa berlaku ${policyDraft.expirationDays} hari berakhir dan mengarahkan pengguna memperbarui kata sandi.`
                      : 'Masa berlaku kedaluwarsa dinonaktifkan. Pengguna tidak diminta melakukan rotasi kata sandi berkala.'}
                  </span>
                </div>
              </div>
            </div>

            {/* Kolom Simulasi, Dampak User Management & Simpan */}
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">Uji Simulasi Kebijakan Kata Sandi</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Coba masukkan contoh kata sandi untuk memverifikasi validasi aturan secara langsung.
                  </p>
                </div>

                <div>
                  <label htmlFor="test-password-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Contoh Kata Sandi Uji
                  </label>
                  <div className="relative">
                    <input
                      id="test-password-input"
                      type={showTestPassword ? 'text' : 'password'}
                      value={testPassword}
                      onChange={(e) => setTestPassword(e.target.value)}
                      placeholder="Ketik kata sandi uji coba..."
                      className="w-full pl-3 pr-10 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowTestPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      aria-label="Tampilkan atau sembunyikan kata sandi uji"
                    >
                      {showTestPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Bar Kekuatan Sandi */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Tingkat Kekuatan:</span>
                    <span
                      className={`font-semibold ${
                        testValidation.strengthScore >= 85
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : testValidation.strengthScore >= 65
                          ? 'text-brand dark:text-brand-light'
                          : testValidation.strengthScore >= 40
                          ? 'text-amber-600'
                          : 'text-red-600'
                      }`}
                    >
                      {testPassword ? `${testValidation.strengthLabel} (${testValidation.strengthScore}%)` : 'Belum diuji'}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        testValidation.strengthScore >= 85
                          ? 'bg-emerald-600'
                          : testValidation.strengthScore >= 65
                          ? 'bg-brand'
                          : testValidation.strengthScore >= 40
                          ? 'bg-amber-500'
                          : 'bg-red-500'
                      }`}
                      style={{ width: `${testPassword ? testValidation.strengthScore : 0}%` }}
                    />
                  </div>
                </div>

                {/* Daftar Ceklis Aturan */}
                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Checklist Validasi Aktif:
                  </div>
                  {testValidation.checks.map((chk) => (
                    <div key={chk.id} className="flex items-center gap-2 text-xs">
                      {chk.passed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <XCircle className={`w-4 h-4 shrink-0 ${testPassword ? 'text-red-500' : 'text-slate-300 dark:text-slate-600'}`} />
                      )}
                      <span className={chk.passed ? 'text-slate-900 dark:text-white font-medium' : 'text-slate-500 dark:text-slate-400'}>
                        {chk.label}
                      </span>
                    </div>
                  ))}
                  <div className="flex items-center gap-2 text-xs pt-1 text-slate-600 dark:text-slate-400">
                    <Clock className="w-4 h-4 text-brand dark:text-brand-light shrink-0" />
                    <span>
                      Masa berlaku:{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {policyDraft.expirationDays > 0 ? `${policyDraft.expirationDays} hari` : 'Tanpa batas waktu'}
                      </strong>
                    </span>
                  </div>
                </div>
              </div>

              {/* Ringkasan Dampak ke Manajemen Pengguna */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-brand dark:text-brand-light" />
                    Dampak pada Manajemen Pengguna
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('rbac')}
                    className="text-[11px] font-medium text-brand dark:text-brand-light hover:underline cursor-pointer"
                  >
                    Lihat Daftar Akun →
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70">
                    <div className="text-base font-bold text-slate-900 dark:text-white tabular-nums">{users.length}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Akun</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30">
                    <div className="text-base font-bold text-amber-700 dark:text-amber-300 tabular-nums">{affectedExpiringSoonCount}</div>
                    <div className="text-[11px] text-amber-700 dark:text-amber-300">Segera Berakhir</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30">
                    <div className="text-base font-bold text-red-700 dark:text-red-300 tabular-nums">{affectedExpiredCount}</div>
                    <div className="text-[11px] text-red-700 dark:text-red-300">Kedaluwarsa</div>
                  </div>
                </div>
              </div>

              {canWrite && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex items-center justify-between gap-4">
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    Simpan ke <span className="font-mono">school_settings</span> dan perbarui seluruh aturan validasi pengguna.
                  </div>
                  <button
                    type="submit"
                    disabled={savingSecurity || !expirationInputValid}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-brand hover:bg-brand-hover disabled:opacity-50 text-white text-xs font-semibold rounded-lg shrink-0 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    {savingSecurity ? 'Menyimpan...' : 'Simpan Kebijakan'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </form>
      )}

      {tab === 'password_audit' && (
        <div className="space-y-6">
          {/* Ringkasan Statistik Audit Kredensial */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Total Perubahan Sandi</div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {passwordChangeLogs.length}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Peristiwa tercatat di audit log
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Kredensial Sandi Aktif</div>
              <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                {activeValidPasswordUsersCount}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Sesuai kebijakan rotasi saat ini
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Perlu Pembaruan Sandi</div>
              <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                {attentionPasswordUsersCount}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Segera berakhir atau kedaluwarsa
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Kebijakan Rotasi Aktif</div>
              <div className="text-2xl font-bold text-brand dark:text-brand-light mt-1 tabular-nums">
                {activePolicy.expirationDays > 0 ? `${activePolicy.expirationDays} Hari` : 'Nonaktif'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Min {activePolicy.minLength} karakter
              </div>
            </div>
          </div>

          {/* Bilah Filter, Pencarian & Ekspor */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={pwAuditSearch}
                  onChange={(e) => setPwAuditSearch(e.target.value)}
                  placeholder="Cari nama, email, peran, atau detail..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <select
                value={pwAuditStatusFilter}
                onChange={(e) =>
                  setPwAuditStatusFilter(e.target.value as 'all' | 'valid' | 'expiring' | 'expired' | 'sso')
                }
                aria-label="Filter status kredensial pengguna"
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="all">Semua Status Kredensial</option>
                <option value="valid">Valid / Aktif</option>
                <option value="expiring">Segera Berakhir (&le; 7 hari)</option>
                <option value="expired">Kedaluwarsa</option>
                <option value="sso">Google SSO / Belum Atur Sandi</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pwAuditRefreshing}
                onClick={async () => {
                  setPwAuditRefreshing(true);
                  try {
                    await onRefresh();
                    notify('info', 'Data audit perubahan kata sandi diperbarui.');
                  } finally {
                    setPwAuditRefreshing(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${pwAuditRefreshing ? 'animate-spin' : ''}`} />
                Muat Ulang
              </button>
              <button
                type="button"
                onClick={() => {
                  exportToExcelCSV(
                    `audit_perubahan_sandi_${new Date().toISOString().slice(0, 10)}.csv`,
                    ['Waktu Perubahan', 'Nama Pengguna', 'Email', 'Peran', 'Aktivitas', 'Detail'],
                    filteredPasswordLogs.map((log) => [
                      formatDateTimeId(log.createdAt),
                      log.actorName,
                      log.actorEmail,
                      ROLE_LABELS[log.actorRole as UserRole] || log.actorRole,
                      log.action,
                      log.detail,
                    ])
                  );
                  notify('success', 'Laporan audit perubahan kata sandi berhasil diekspor.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-brand hover:bg-brand-hover text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Ekspor CSV
              </button>
            </div>
          </div>

          {/* Tabel 1: Status Pembaruan Kredensial Terakhir Setiap Pengguna */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-brand dark:text-brand-light" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Pelacakan Pembaruan Kredensial Terakhir per Pengguna
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Menampilkan kapan setiap pengguna terakhir kali memperbarui kata sandi beserta masa berlakunya.
                  </p>
                </div>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {filteredPasswordUsers.length} dari {users.length} pengguna
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 font-semibold">
                    <th className="py-3 px-4">Pengguna</th>
                    <th className="py-3 px-4">Peran</th>
                    <th className="py-3 px-4">Metode Autentikasi</th>
                    <th className="py-3 px-4">Terakhir Memperbarui Sandi</th>
                    <th className="py-3 px-4">Status Masa Berlaku</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredPasswordUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 px-4 text-center text-slate-500 dark:text-slate-400">
                        Tidak ada data pengguna yang sesuai dengan filter.
                      </td>
                    </tr>
                  ) : (
                    filteredPasswordUsers.map((u) => {
                      const latestLogForUser = passwordChangeLogs.find((l) => l.actorUid === u.uid);
                      const latestLogMs = latestLogForUser ? toTimestampMs(latestLogForUser.createdAt) : 0;
                      const effectiveUpdatedValue =
                        u.passwordUpdatedAt || (latestLogMs > 0 ? latestLogForUser?.createdAt : undefined);
                      const effectiveIsoForExpiry =
                        u.passwordUpdatedAt || (latestLogMs > 0 ? new Date(latestLogMs).toISOString() : undefined);
                      const exp = getPasswordExpirationStatus(effectiveIsoForExpiry, activePolicy);
                      const relText = formatRelativeDays(effectiveUpdatedValue);
                      return (
                        <tr key={u.uid}>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900 dark:text-white">{u.displayName}</div>
                            <div className="text-slate-500 dark:text-slate-400">{u.email}</div>
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                            {ROLE_LABELS[u.role] || u.role}
                          </td>
                          <td className="py-3 px-4">
                            {effectiveUpdatedValue ? (
                              <span className="font-medium text-slate-900 dark:text-white">Kata Sandi Email</span>
                            ) : (
                              <span className="text-slate-500 dark:text-slate-400">Google SSO</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {effectiveUpdatedValue ? (
                              <div>
                                <div className="font-mono text-slate-900 dark:text-white">
                                  {formatDateTimeId(effectiveUpdatedValue)}
                                </div>
                                {relText && (
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{relText}</div>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500">Belum pernah mengatur sandi</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {!effectiveUpdatedValue ? (
                              <span className="text-slate-500 dark:text-slate-400">Dikelola oleh Google</span>
                            ) : !exp.enabled ? (
                              <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                Aktif (Tanpa batas kedaluwarsa)
                              </span>
                            ) : exp.expired ? (
                              <span className="text-red-600 dark:text-red-400 font-semibold">
                                Kedaluwarsa · Perlu diperbarui
                              </span>
                            ) : exp.expiringSoon ? (
                              <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                Segera berakhir ({exp.daysRemaining} hari lagi)
                              </span>
                            ) : (
                              <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                Valid · s/d {exp.expiresAtDate || `${exp.daysRemaining} hari`}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Tabel 2: Riwayat Log Perubahan Kata Sandi */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileKey2 className="w-4 h-4 text-brand dark:text-brand-light" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Riwayat Log Perubahan Kata Sandi
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Catatan historis kronologis setiap pembaruan dan pengaturan kata sandi pengguna.
                  </p>
                </div>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {filteredPasswordLogs.length} entri
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 font-semibold">
                    <th className="py-3 px-4">Waktu Perubahan</th>
                    <th className="py-3 px-4">Pengguna</th>
                    <th className="py-3 px-4">Peran</th>
                    <th className="py-3 px-4">Aktivitas</th>
                    <th className="py-3 px-4">Detail Perubahan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredPasswordLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 px-4 text-center text-slate-500 dark:text-slate-400">
                        Belum ada riwayat perubahan kata sandi yang tercatat.
                      </td>
                    </tr>
                  ) : (
                    filteredPasswordLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 px-4 whitespace-nowrap font-mono text-slate-700 dark:text-slate-300">
                          {formatDateTimeId(log.createdAt)}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-slate-900 dark:text-white">{log.actorName}</div>
                          <div className="text-slate-500 dark:text-slate-400">{log.actorEmail}</div>
                        </td>
                        <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                          {ROLE_LABELS[log.actorRole as UserRole] || log.actorRole}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-brand dark:text-brand-light">
                          {log.action}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{log.detail}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'rbac' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-brand dark:text-brand-light" />
                  <h3 className="text-sm font-semibold">Manajemen Akun Pengguna &amp; Tautan Anak (Orang Tua)</h3>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Kebijakan Sandi Aktif: <span className="font-semibold text-slate-800 dark:text-slate-200">{formatPasswordPolicySummary(activePolicy)}</span>
                </div>
              </div>
              {canWrite && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      exportToExcelCSV('template_import_pengguna_edusmart.csv', USER_CSV_HEADERS, USER_CSV_SAMPLE_ROWS);
                      notify('info', 'Template CSV pengguna berhasil diunduh.');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Template CSV
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-brand hover:bg-brand-hover text-white cursor-pointer">
                    <FileSpreadsheet className="w-3.5 h-3.5" /> Import Pengguna (CSV)
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      onChange={handleSelectUserCsv}
                      className="hidden"
                    />
                  </label>
                </div>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold">
                    <th className="py-3 px-4">Pengguna</th>
                    <th className="py-3 px-4">Peran (RBAC)</th>
                    <th className="py-3 px-4">Tautan Siswa (Khusus Orang Tua)</th>
                    <th className="py-3 px-4">Validasi &amp; Masa Berlaku Sandi</th>
                    <th className="py-3 px-4">Status Akun</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {users.map((u) => {
                    const expStatus = getPasswordExpirationStatus(u.passwordUpdatedAt, activePolicy);
                    return (
                      <tr key={u.uid}>
                        <td className="py-3 px-4">
                          <div className="font-medium">{u.displayName}</div>
                          <div className="text-xs text-slate-500">{u.email}</div>
                        </td>
                        <td className="py-3 px-4">
                          <select
                            disabled={!canWrite}
                            value={u.role}
                            onChange={(e) => handleUpdateUserRole(u, e.target.value as UserRole)}
                            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                          >
                            {ALL_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                          </select>
                        </td>
                        <td className="py-3 px-4">
                          <select
                            disabled={!canWrite}
                            value={u.linkedStudentId || ''}
                            onChange={(e) => handleUpdateUserRole(u, u.role, e.target.value)}
                            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                          >
                            <option value="">-- Tidak Tertaut --</option>
                            {students.map((s) => <option key={s.id} value={s.id}>{s.fullName} ({s.className})</option>)}
                          </select>
                        </td>
                        <td className="py-3 px-4 text-xs">
                          {!u.passwordUpdatedAt ? (
                            <span className="text-slate-500 dark:text-slate-400">
                              Google SSO / Belum diatur
                            </span>
                          ) : !expStatus.enabled ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                              Aktif (Tanpa batas hari)
                            </span>
                          ) : expStatus.expired ? (
                            <span className="text-red-600 dark:text-red-400 font-semibold">
                              Kedaluwarsa (perlu ganti sandi)
                            </span>
                          ) : expStatus.expiringSoon ? (
                            <span className="text-amber-600 dark:text-amber-400 font-semibold">
                              Segera berakhir ({expStatus.daysRemaining} hari)
                            </span>
                          ) : (
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                              Valid ({expStatus.daysRemaining} hari tersisa)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <select
                            disabled={!canWrite}
                            value={u.status}
                            onChange={(e) => handleUpdateUserStatus(u, e.target.value as 'Aktif' | 'Nonaktif')}
                            className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 ${
                              u.status === 'Aktif' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            <option value="Aktif">Aktif</option>
                            <option value="Nonaktif">Nonaktif</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold">Konfigurasi Matriks Hak Akses Modul per Role</h3>
                <p className="text-xs text-slate-500">Atur modul yang dapat diakses oleh masing-masing dari 10 role pengguna.</p>
              </div>
              <select
                value={selectedRoleEdit}
                onChange={(e) => {
                  const next = e.target.value as UserRole;
                  setSelectedRoleEdit(next);
                  const found = rolePermissions.find((p) => p.roleId === next);
                  setEditingModules(found?.allowedModules || DEFAULT_ROLE_MODULES[next]);
                }}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {ALL_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {NAV_ITEMS.map((nav) => {
                const checked = editingModules.includes(nav.key);
                return (
                  <label key={nav.key} className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        setEditingModules(
                          checked ? editingModules.filter((m) => m !== nav.key) : [...editingModules, nav.key]
                        );
                      }}
                    />
                    <span>{nav.label}</span>
                  </label>
                );
              })}
            </div>
            {canWrite && (
              <div className="flex justify-end">
                <button onClick={handleSaveRoleMatrix} className="px-4 py-2 text-xs font-medium rounded-lg bg-brand hover:bg-brand-hover text-white">
                  Simpan Hak Akses {ROLE_LABELS[selectedRoleEdit]}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="space-y-5">
          {/* Cakupan Akses Audit Log */}
          {!isBootstrapAuditAdmin && (
            <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 flex items-start gap-2.5 text-xs">
              <Lock className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">Mode Cakupan Terbatas Sesuai Aturan Keamanan</div>
                <p className="mt-0.5 opacity-90">
                  Pemantauan riwayat aktivitas global seluruh pengguna di Firestore dikhususkan untuk akun Super Admin utama. Saat ini tampilan menampilkan catatan aktivitas untuk User ID Anda (<span className="font-mono">{userProfile.uid}</span>).
                </p>
              </div>
            </div>
          )}

          {/* Ringkasan Statistik Audit Log */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Aktivitas Tersaring
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {auditSummary.totalFiltered}
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                  / {auditSummary.totalAll} total
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {auditScopedUid ? `Terkunci pada UID: ${auditScopedUid.slice(0, 14)}...` : 'Seluruh cakupan rekaman aktif'}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Pengguna Unik Tercatat
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {auditSummary.uniqueUsersCount}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Berdasarkan hasil filter User ID aktif
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Aksi Keamanan Kritis
              </div>
              <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                {auditSummary.criticalSecurityCount}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Perubahan sandi, kebijakan, RBAC &amp; hapus data
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Aktivitas Terakhir
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-1.5">
                {auditSummary.latestEventMs ? formatDateTimeId(auditSummary.latestEventMs) : 'Belum ada data'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {auditLastSyncedAt
                  ? `Disinkronkan ${formatDateTimeId(auditLastSyncedAt)}`
                  : 'Terhubung langsung ke koleksi audit_logs'}
              </div>
            </div>
          </div>

          {/* Panel Filter Global */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-brand/10 dark:bg-brand/20 text-brand dark:text-brand-light flex items-center justify-center shrink-0">
                  <Filter className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Pelacakan Audit Log Global (Semua Pengguna)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Saring riwayat aktivitas seluruh akun sistem berdasarkan rentang tanggal, jenis aksi, dan User ID (<span className="font-mono">actorUid</span>).
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={auditRefreshing}
                  onClick={() => handleRefreshGlobalAuditLogs(auditFilters.actorUid, false)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${auditRefreshing ? 'animate-spin' : ''}`} />
                  {auditRefreshing ? 'Menyinkronkan...' : 'Muat Ulang Firestore'}
                </button>
                <button
                  type="button"
                  onClick={handleResetAuditFilters}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Filter
                </button>
                <button
                  type="button"
                  disabled={filteredGlobalAuditLogs.length === 0}
                  onClick={handleExportGlobalAuditCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-50 text-white cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Ekspor CSV
                </button>
              </div>
            </div>

            {/* Preset Rentang Tanggal */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
                <Calendar className="w-3.5 h-3.5" /> Periode:
              </span>
              {(
                [
                  { id: 'all', label: 'Semua Waktu' },
                  { id: 'today', label: 'Hari Ini' },
                  { id: 'last_7_days', label: '7 Hari Terakhir' },
                  { id: 'last_30_days', label: '30 Hari Terakhir' },
                  { id: 'custom', label: 'Rentang Kustom' },
                ] as { id: AuditDatePreset; label: string }[]
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleAuditPresetChange(preset.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition cursor-pointer ${
                    auditFilters.datePreset === preset.id
                      ? 'bg-brand text-white border-brand'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Baris Kontrol Input Filter */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Dari Tanggal
                </label>
                <input
                  type="date"
                  value={auditFilters.startDate}
                  onChange={(e) => {
                    setAuditFilters((prev) => ({
                      ...prev,
                      datePreset: 'custom',
                      startDate: e.target.value,
                    }));
                    setAuditPage(1);
                  }}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Sampai Tanggal
                </label>
                <input
                  type="date"
                  value={auditFilters.endDate}
                  onChange={(e) => {
                    setAuditFilters((prev) => ({
                      ...prev,
                      datePreset: 'custom',
                      endDate: e.target.value,
                    }));
                    setAuditPage(1);
                  }}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Jenis Aksi
                </label>
                <select
                  value={auditFilters.action}
                  onChange={(e) => {
                    setAuditFilters((prev) => ({ ...prev, action: e.target.value }));
                    setAuditPage(1);
                  }}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="">Semua Jenis Aksi</option>
                  {auditActionOptions.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label} ({opt.code}) — {opt.count}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Pilih Pengguna (User ID)
                </label>
                <select
                  value={auditFilters.actorUid}
                  onChange={(e) => handleSelectAuditActorUid(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="">Semua Pengguna ({auditActorOptions.length})</option>
                  {auditActorOptions.map((actor) => (
                    <option key={actor.uid} value={actor.uid}>
                      {actor.displayName} ({actor.uid.slice(0, 10)}...) · {actor.logCount} log
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Cari User ID (<span className="font-mono">actorUid</span>)
                </label>
                <input
                  type="text"
                  value={auditFilters.actorUidQuery}
                  onChange={(e) => {
                    setAuditFilters((prev) => ({
                      ...prev,
                      actorUidQuery: e.target.value,
                    }));
                    setAuditPage(1);
                  }}
                  placeholder="Ketik / tempel User ID..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={auditFilters.searchText}
                  onChange={(e) => {
                    setAuditFilters((prev) => ({
                      ...prev,
                      searchText: e.target.value,
                    }));
                    setAuditPage(1);
                  }}
                  placeholder="Cari nama pengguna, email, peran, modul, atau detail aktivitas..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              {hasInvertedAuditDates && (
                <div className="inline-flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 px-3 py-1.5 rounded-lg">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  Tanggal mulai lebih besar dari tanggal akhir — rentang otomatis disesuaikan.
                </div>
              )}
            </div>
          </div>

          {/* Tabel Riwayat Aktivitas Global */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-brand dark:text-brand-light" />
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Daftar Jejak Aktivitas Keamanan ({filteredGlobalAuditLogs.length})
                </h4>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Diurutkan dari aktivitas terbaru · Halaman {safeAuditPage} dari {totalAuditPages}
              </div>
            </div>

            {filteredGlobalAuditLogs.length === 0 ? (
              <div className="p-10 text-center space-y-2.5">
                <History className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <div className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Tidak ada catatan aktivitas yang cocok dengan filter
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Ubah rentang tanggal, pilih jenis aksi lain, atau bersihkan filter User ID untuk melihat seluruh log keamanan sekolah.
                </p>
                <button
                  type="button"
                  onClick={handleResetAuditFilters}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Tampilkan Semua Log
                </button>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 font-semibold text-slate-700 dark:text-slate-200">
                        <th className="py-3 px-4 whitespace-nowrap">Waktu</th>
                        <th className="py-3 px-4 whitespace-nowrap">User ID</th>
                        <th className="py-3 px-4">Pengguna &amp; Peran</th>
                        <th className="py-3 px-4">Jenis Aksi &amp; Modul</th>
                        <th className="py-3 px-4">Detail Aktivitas</th>
                        <th className="py-3 px-4 text-right">Inspeksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {paginatedGlobalAuditLogs.map((log, idx) => {
                        const actionMeta = getAuditActionMeta(log.action);
                        const roleLabel =
                          ROLE_LABELS[log.actorRole as keyof typeof ROLE_LABELS] ||
                          log.actorRole ||
                          '-';
                        const severityTone =
                          actionMeta.severity === 'critical'
                            ? 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900'
                            : actionMeta.severity === 'warning'
                            ? 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900'
                            : 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700';

                        return (
                          <tr
                            key={log.id || `${log.actorUid}_${idx}`}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                          >
                            <td className="py-3 px-4 whitespace-nowrap align-top">
                              <div className="font-medium text-slate-900 dark:text-white">
                                {formatDateTimeId(log.createdAt)}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {formatRelativeDays(log.createdAt)}
                              </div>
                            </td>
                            <td className="py-3 px-4 align-top">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  title="Filter berdasarkan User ID ini"
                                  onClick={() => handleSelectAuditActorUid(log.actorUid)}
                                  className="font-mono text-[11px] text-brand dark:text-brand-light hover:underline text-left cursor-pointer"
                                >
                                  {log.actorUid ? `${log.actorUid.slice(0, 14)}${log.actorUid.length > 14 ? '...' : ''}` : '—'}
                                </button>
                                {log.actorUid && (
                                  <button
                                    type="button"
                                    title="Salin User ID lengkap"
                                    onClick={() => handleCopyAuditUid(log.actorUid)}
                                    className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                                  >
                                    {copiedAuditUid === log.actorUid ? (
                                      <Check className="w-3 h-3 text-emerald-500" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 align-top">
                              <div className="font-medium text-slate-900 dark:text-white">
                                {log.actorName || 'Pengguna'}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {log.actorEmail || '—'} · {roleLabel}
                              </div>
                            </td>
                            <td className="py-3 px-4 align-top">
                              <div className="inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-mono font-semibold mb-1 max-w-full truncate">
                                <span className={`px-1.5 py-0.5 rounded border ${severityTone}`}>
                                  {log.action || 'AKSI'}
                                </span>
                              </div>
                              <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                                {actionMeta.label} · {log.module || 'Sistem'}
                              </div>
                            </td>
                            <td className="py-3 px-4 align-top text-slate-600 dark:text-slate-300 max-w-md">
                              <p className="line-clamp-2 leading-relaxed">{log.detail || '—'}</p>
                            </td>
                            <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setSelectedAuditLogDetail(log)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" /> Detail
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Paginasi */}
                {totalAuditPages > 1 && (
                  <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">
                      Menampilkan {(safeAuditPage - 1) * AUDIT_PAGE_SIZE + 1}–
                      {Math.min(
                        safeAuditPage * AUDIT_PAGE_SIZE,
                        filteredGlobalAuditLogs.length
                      )}{' '}
                      dari {filteredGlobalAuditLogs.length} entri
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safeAuditPage <= 1}
                        onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                      >
                        Sebelumnya
                      </button>
                      <button
                        type="button"
                        disabled={safeAuditPage >= totalAuditPages}
                        onClick={() =>
                          setAuditPage((p) => Math.min(totalAuditPages, p + 1))
                        }
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                      >
                        Berikutnya
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {tab === 'backup' && (
        <div className="space-y-6">
          {/* Status Ringkas Backup & Mitigasi Keamanan */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Cakupan Database Sekolah</div>
              <div className="text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {BACKUP_COLLECTION_CATALOG.length} Koleksi · {totalDatabaseRecords} Entri
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Sinkronisasi langsung dari database Firestore aktif
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Backup Manual Terakhir</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-1.5">
                {latestManualBackupLog ? formatDateTimeId(latestManualBackupLog.createdAt) : 'Belum Pernah Dilakukan'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                {latestManualBackupLog
                  ? `${latestManualBackupLog.actorName} (${formatRelativeDays(latestManualBackupLog.createdAt) || 'Tercatat'})`
                  : 'Disarankan melakukan backup berkala ke penyimpanan lokal'}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Format &amp; Verifikasi Integritas</div>
              <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400 mt-1.5 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 shrink-0" /> JSON v2.0 + Checksum SHA-256
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Setiap unduhan disertai stempel waktu &amp; sidik jari digital
              </div>
            </div>
          </div>

          {!canWrite && (
            <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 flex items-start gap-2.5 text-xs">
              <Lock className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">Akses Terbatas (Hanya Baca)</div>
                <p className="mt-0.5 opacity-90">
                  Pengunduhan salinan lengkap database JSON hanya dapat dilakukan oleh Super Admin, Admin Sekolah, atau Kepala Sekolah dengan izin tulis modul Pengaturan.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Panel Kiri: Backup Manual Data Sekolah ke JSON */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-brand/10 dark:bg-brand/20 text-brand dark:text-brand-light flex items-center justify-center shrink-0">
                    <Database className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      Backup Manual Data Sekolah (JSON)
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                      Unduh salinan lengkap seluruh data sekolah langsung dari Firestore ke perangkat lokal sebagai langkah mitigasi keamanan &amp; pemulihan darurat.
                    </p>
                  </div>
                </div>
              </div>

              {/* Tombol Backup Penuh */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Backup Penuh Seluruh Aplikasi (22 Koleksi)
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Mencakup data siswa, guru, jadwal, absensi, nilai, keuangan, e-learning, perpustakaan, inventaris, pengguna, dan audit log.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!canWrite || creatingBackup}
                  onClick={() => handleDownloadManualBackup('full')}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-50 text-white shrink-0 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  {creatingBackup ? 'Menyiapkan JSON...' : 'Unduh Backup Lengkap (.json)'}
                </button>
              </div>

              {/* Konfirmasi Unduhan Terbaru */}
              {lastBackupMeta && (
                <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/25 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" /> Backup Berhasil Diunduh ke Perangkat Lokal
                    </span>
                    <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                      ~{lastBackupMeta.sizeKb} KB
                    </span>
                  </div>
                  <div className="text-emerald-900 dark:text-emerald-200 font-mono text-[11px] break-all">
                    File: {lastBackupMeta.filename}
                  </div>
                  <div className="text-emerald-800/90 dark:text-emerald-300/90 text-[11px]">
                    {lastBackupMeta.totalCollections} koleksi · {lastBackupMeta.totalRecords} total entri ·{' '}
                    {lastBackupMeta.masked ? 'Data kontak sensitif disamarkan' : 'Data lengkap tanpa penyamaran'}
                  </div>
                  <div className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 break-all">
                    SHA-256: {lastBackupMeta.checksumSha256}
                  </div>
                </div>
              )}

              {/* Cakupan Koleksi Selektif */}
              <div className="space-y-3 pt-1 border-t border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                      Kustomisasi Cakupan Backup Selektif ({selectedBackupCollections.length}/{BACKUP_COLLECTION_CATALOG.length} Koleksi · {selectedBackupRecordCount} Entri)
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Pilih modul tertentu apabila hanya memerlukan cadangan parsial.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedBackupCollections(BACKUP_COLLECTION_CATALOG.map((c) => c.key))}
                      className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Pilih Semua
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedBackupCollections([])}
                      className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Kosongkan
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {backupCategories.map((cat) => {
                    const catItems = BACKUP_COLLECTION_CATALOG.filter((c) => c.category === cat.id);
                    return (
                      <div key={cat.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          {cat.title}
                        </div>
                        <div className="space-y-1.5">
                          {catItems.map((col) => {
                            const checked = selectedBackupCollections.includes(col.key);
                            const count = fallbackCollectionsMap[col.key]?.length || 0;
                            return (
                              <label key={col.key} className="flex items-center justify-between gap-2 text-xs cursor-pointer">
                                <span className="flex items-center gap-2 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => {
                                      setSelectedBackupCollections((prev) =>
                                        checked ? prev.filter((k) => k !== col.key) : [...prev, col.key]
                                      );
                                    }}
                                  />
                                  <span className="truncate text-slate-700 dark:text-slate-200">{col.label}</span>
                                </span>
                                <span className="text-[11px] font-mono text-slate-400 shrink-0 tabular-nums">
                                  {count}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={maskBackupPii}
                      onChange={(e) => setMaskBackupPii(e.target.checked)}
                    />
                    <span>Samarkan email, nomor HP &amp; alamat pada backup selektif (untuk audit eksternal)</span>
                  </label>
                  <button
                    type="button"
                    disabled={!canWrite || creatingBackup || selectedBackupCollections.length === 0}
                    onClick={() => handleDownloadManualBackup('selected')}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-brand text-brand dark:border-brand-light dark:text-brand-light hover:bg-brand/5 disabled:opacity-50 shrink-0 cursor-pointer"
                  >
                    <FileJson className="w-3.5 h-3.5" />
                    {creatingBackup ? 'Memproses...' : `Unduh Backup Terpilih (${selectedBackupCollections.length})`}
                  </button>
                </div>
              </div>
            </div>

            {/* Panel Kanan: Verifikasi Integritas & Pratinjau File Backup (.json) */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-brand dark:text-brand-light flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Verifikasi Integritas &amp; Pratinjau File Backup
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                    Unggah file backup <span className="font-mono">.json</span> Aplikasi Manajemen Sekolah dari perangkat lokal untuk memeriksa validitas struktur, jumlah rekaman, dan kecocokan checksum SHA-256 sebelum pemulihan.
                  </p>
                </div>
              </div>

              <label className="flex flex-col items-center justify-center gap-2 p-5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-brand dark:hover:border-brand-light hover:bg-slate-50/70 dark:hover:bg-slate-800/40 cursor-pointer transition-colors text-center">
                <Upload className="w-5 h-5 text-brand dark:text-brand-light" />
                <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  {verifyingBackup ? 'Memverifikasi integritas file...' : 'Pilih File Backup (.json) untuk Diverifikasi'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Mendukung format arsip v2.0 (SHA-256) maupun v1.0 · Maks. 25 MB
                </div>
                <input
                  type="file"
                  accept=".json,application/json"
                  disabled={verifyingBackup}
                  onChange={handleRestoreBackup}
                  className="hidden"
                />
              </label>

              {backupVerifyResult && (
                <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate">
                      {backupVerifyResult.fileName}
                    </span>
                    {backupVerifyResult.result.checksumStatus === 'verified' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" /> SHA-256 Cocok
                      </span>
                    ) : backupVerifyResult.result.checksumStatus === 'mismatch' ? (
                      <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-semibold shrink-0">
                        <XCircle className="w-3.5 h-3.5" /> Checksum Tidak Cocok
                      </span>
                    ) : (
                      <span className="text-slate-500 dark:text-slate-400 shrink-0">
                        Format {backupVerifyResult.result.formatVersion}
                      </span>
                    )}
                  </div>

                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 space-y-1 text-[11px]">
                    <div>
                      <span className="text-slate-500">Sekolah:</span>{' '}
                      <span className="font-medium text-slate-900 dark:text-white">{backupVerifyResult.result.schoolName}</span>
                    </div>
                    {backupVerifyResult.result.exportedAt && (
                      <div>
                        <span className="text-slate-500">Waktu Ekspor:</span>{' '}
                        <span className="font-mono text-slate-800 dark:text-slate-200">
                          {formatDateTimeId(backupVerifyResult.result.exportedAt)}
                        </span>
                      </div>
                    )}
                    <div>
                      <span className="text-slate-500">Diekspor Oleh:</span>{' '}
                      <span className="text-slate-800 dark:text-slate-200">{backupVerifyResult.result.exportedByLabel}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">Total Muatan:</span>{' '}
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {backupVerifyResult.result.totalCollections} koleksi · {backupVerifyResult.result.totalRecords} entri
                      </span>
                    </div>
                  </div>

                  <div className="max-h-48 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
                    {backupVerifyResult.result.collectionCounts.map((item) => (
                      <div key={item.key} className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-700 dark:text-slate-300 truncate">{item.label}</span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                          {item.count}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
                <div className="font-semibold text-slate-800 dark:text-slate-200">Rekomendasi Mitigasi Keamanan</div>
                <p className="leading-relaxed">
                  Simpan file backup JSON di media terenkripsi atau brankas cloud terpisah (mis. Google Drive institusi dengan akses terbatas), dan lakukan backup manual sebelum perubahan struktur tahun ajaran atau impor data massal.
                </p>
              </div>
            </div>
          </div>

          {/* Riwayat Backup Manual & Pemeriksaan Integritas */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-brand dark:text-brand-light" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Riwayat Aktivitas Backup Manual &amp; Verifikasi
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Jejak audit setiap pengunduhan arsip JSON dan pengecekan file cadangan oleh administrator.
                  </p>
                </div>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {backupAuditHistory.length} aktivitas
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 font-semibold">
                    <th className="py-3 px-4">Waktu</th>
                    <th className="py-3 px-4">Administrator</th>
                    <th className="py-3 px-4">Peran</th>
                    <th className="py-3 px-4">Aksi</th>
                    <th className="py-3 px-4">Detail Backup</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {backupAuditHistory.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 px-4 text-center text-slate-500 dark:text-slate-400">
                        Belum ada riwayat backup manual JSON yang tercatat.
                      </td>
                    </tr>
                  ) : (
                    backupAuditHistory.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 px-4 whitespace-nowrap font-mono text-slate-700 dark:text-slate-300">
                          {formatDateTimeId(log.createdAt)}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-slate-900 dark:text-white">{log.actorName}</div>
                          <div className="text-slate-500 dark:text-slate-400">{log.actorEmail}</div>
                        </td>
                        <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                          {ROLE_LABELS[log.actorRole as UserRole] || log.actorRole}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-brand dark:text-brand-light">
                          {log.action}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{log.detail}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal Pratinjau & Validasi Import CSV Pengguna */}
      {csvImportSummary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 no-print overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-4xl w-full p-6 my-8 space-y-4">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-brand dark:text-brand-light" />
                  Validasi &amp; Pratinjau Import Pengguna CSV
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  File: <span className="font-mono font-medium text-slate-700 dark:text-slate-300">{csvImportFileName}</span> · Kolom wajib: Nama Lengkap, Email, dan Peran.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCsvImportSummary(null);
                  setCsvImportFileName('');
                }}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                aria-label="Tutup pratinjau import"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Ringkasan Validasi */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Baris</div>
                <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">{csvImportSummary.rows.length}</div>
              </div>
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900">
                <div className="text-[11px] text-emerald-700 dark:text-emerald-300">Siap Diimpor (Valid)</div>
                <div className="text-lg font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">{csvImportSummary.validCount}</div>
              </div>
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900">
                <div className="text-[11px] text-amber-700 dark:text-amber-300">Email Duplikat</div>
                <div className="text-lg font-bold text-amber-700 dark:text-amber-300 tabular-nums">{csvImportSummary.duplicateCount}</div>
              </div>
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200/70 dark:border-red-900">
                <div className="text-[11px] text-red-700 dark:text-red-300">Ditolak / Tidak Valid</div>
                <div className="text-lg font-bold text-red-700 dark:text-red-300 tabular-nums">{csvImportSummary.invalidCount}</div>
              </div>
            </div>

            {/* Tabel Pratinjau Baris CSV */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden max-h-80 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Baris</th>
                    <th className="py-2.5 px-3">Nama Lengkap</th>
                    <th className="py-2.5 px-3">Email</th>
                    <th className="py-2.5 px-3">Peran</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Validasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {csvImportSummary.rows.map((row) => (
                    <tr
                      key={row.rowNumber}
                      className={row.isValid ? '' : 'bg-red-50/50 dark:bg-red-950/15'}
                    >
                      <td className="py-2 px-3 font-mono text-slate-500">#{row.rowNumber}</td>
                      <td className="py-2 px-3 font-medium text-slate-900 dark:text-white">
                        {row.rawDisplayName || <span className="text-red-500 italic">Kosong</span>}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-700 dark:text-slate-300">
                        {row.rawEmail || <span className="text-red-500 italic">Kosong</span>}
                      </td>
                      <td className="py-2 px-3 text-slate-700 dark:text-slate-300">
                        {row.normalized ? ROLE_LABELS[row.normalized.role] : (row.rawRole || <span className="text-red-500 italic">Kosong</span>)}
                      </td>
                      <td className="py-2 px-3 text-slate-600 dark:text-slate-300">
                        {row.normalized?.status || row.rawStatus || 'Aktif'}
                      </td>
                      <td className="py-2 px-3">
                        {row.isValid ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Valid
                          </span>
                        ) : (
                          <div className="space-y-0.5 text-red-600 dark:text-red-400">
                            {row.errors.map((errMsg, idx) => (
                              <div key={idx} className="flex items-start gap-1">
                                <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>{errMsg}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {csvImportSummary.invalidCount > 0
                  ? 'Baris yang bermasalah (email duplikat atau kolom wajib kosong) otomatis dilewati saat impor.'
                  : 'Seluruh baris valid dan siap disimpan ke database pengguna.'}
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setCsvImportSummary(null);
                    setCsvImportFileName('');
                  }}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={importingCsv || csvImportSummary.validCount === 0}
                  onClick={handleConfirmUserCsvImport}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-50 text-white cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {importingCsv ? 'Mengimpor...' : `Impor ${csvImportSummary.validCount} Pengguna Valid`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Detail Audit Log */}
      {selectedAuditLogDetail && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-base font-semibold text-slate-900 dark:text-white">
                  Detail Catatan Audit Keamanan
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                  ID Dokumen: {selectedAuditLogDetail.id || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAuditLogDetail(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">User ID (actorUid)</div>
                <div className="flex items-center justify-between gap-2 mt-1">
                  <span className="font-mono font-semibold text-slate-900 dark:text-white break-all">
                    {selectedAuditLogDetail.actorUid || '—'}
                  </span>
                  {selectedAuditLogDetail.actorUid && (
                    <button
                      type="button"
                      onClick={() => handleCopyAuditUid(selectedAuditLogDetail.actorUid)}
                      className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 shrink-0 cursor-pointer"
                      title="Salin User ID"
                    >
                      {copiedAuditUid === selectedAuditLogDetail.actorUid ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Waktu Tercatat</div>
                <div className="font-semibold text-slate-900 dark:text-white mt-1">
                  {formatDateTimeId(selectedAuditLogDetail.createdAt)}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Pengguna &amp; Email</div>
                <div className="font-semibold text-slate-900 dark:text-white mt-1">
                  {selectedAuditLogDetail.actorName || 'Pengguna'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 break-all">
                  {selectedAuditLogDetail.actorEmail || '—'}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Peran &amp; Modul</div>
                <div className="font-semibold text-slate-900 dark:text-white mt-1">
                  {ROLE_LABELS[selectedAuditLogDetail.actorRole as keyof typeof ROLE_LABELS] ||
                    selectedAuditLogDetail.actorRole ||
                    '—'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {getAuditActionMeta(selectedAuditLogDetail.action).label} ({selectedAuditLogDetail.action}) ·{' '}
                  {selectedAuditLogDetail.module || 'Sistem'}
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Detail Aktivitas Lengkap
              </div>
              <p className="text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap break-words">
                {selectedAuditLogDetail.detail || '—'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {selectedAuditLogDetail.actorUid ? (
                <button
                  type="button"
                  onClick={() => {
                    const targetUid = selectedAuditLogDetail.actorUid;
                    setSelectedAuditLogDetail(null);
                    handleSelectAuditActorUid(targetUid);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-brand/30 text-brand dark:text-brand-light hover:bg-brand/5 cursor-pointer"
                >
                  <Filter className="w-3.5 h-3.5" /> Lacak Semua Aktivitas UID Ini
                </button>
              ) : (
                <div />
              )}
              <button
                type="button"
                onClick={() => setSelectedAuditLogDetail(null)}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-700 text-white cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
