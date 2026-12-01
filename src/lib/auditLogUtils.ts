import { fetchCollectionSafe, getActiveSchoolId, where } from './firebase.ts';
import {
  extractIsoDateFromUnknown,
  isDateInRange,
  toLocalDateString,
} from './dashboardAnalytics.ts';
import { ROLE_LABELS, type AuditLog, type UserProfile } from '../types/edusmart.ts';

export const BOOTSTRAP_ADMIN_EMAIL = 'alianahtkit@gmail.com';

export type AuditDatePreset =
  | 'all'
  | 'today'
  | 'last_7_days'
  | 'last_30_days'
  | 'custom';

export interface AuditLogFilterState {
  datePreset: AuditDatePreset;
  startDate: string; // YYYY-MM-DD or ''
  endDate: string; // YYYY-MM-DD or ''
  action: string; // '' = all actions
  actorUid: string; // '' = all users (exact UID from dropdown)
  actorUidQuery: string; // direct UID substring/ID search input
  searchText: string; // keyword across name, email, module, detail, action
}

export type AuditActionSeverity = 'critical' | 'warning' | 'info';

export interface AuditActionMeta {
  code: string;
  label: string;
  severity: AuditActionSeverity;
}

export const KNOWN_AUDIT_ACTIONS: AuditActionMeta[] = [
  { code: 'PASSWORD_CHANGE', label: 'Perubahan Kata Sandi', severity: 'critical' },
  { code: 'SECURITY_POLICY', label: 'Kebijakan Keamanan', severity: 'critical' },
  { code: 'RBAC', label: 'Hak Akses & Role', severity: 'critical' },
  { code: 'DELETE', label: 'Hapus Data', severity: 'critical' },
  { code: 'USER_STATUS', label: 'Status Akun Pengguna', severity: 'warning' },
  { code: 'BULK_IMPORT', label: 'Impor Massal CSV', severity: 'warning' },
  { code: 'MANUAL_BACKUP', label: 'Backup Manual JSON', severity: 'warning' },
  { code: 'RESTORE_CHECK', label: 'Verifikasi File Backup', severity: 'info' },
  { code: 'CREATE', label: 'Tambah Data', severity: 'info' },
  { code: 'UPDATE', label: 'Ubah Data', severity: 'info' },
  { code: 'THEME', label: 'Tema Antarmuka', severity: 'info' },
  { code: 'SEED', label: 'Inisialisasi Data Awal', severity: 'warning' },
];

const ACTION_META_MAP = new Map<string, AuditActionMeta>(
  KNOWN_AUDIT_ACTIONS.map((item) => [item.code, item])
);

export function getAuditActionMeta(action: string): AuditActionMeta {
  const code = (action || '').trim().toUpperCase();
  const known = ACTION_META_MAP.get(code);
  if (known) return known;
  return {
    code: code || 'LAINNYA',
    label: code || 'Aktivitas Lainnya',
    severity: 'info',
  };
}

export function getAuditLogTimestampMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (value instanceof Date) {
    return value.getTime();
  }
  if (typeof value === 'object' && value !== null) {
    const maybeTs = value as {
      toMillis?: () => number;
      toDate?: () => Date;
      seconds?: number;
    };
    if (typeof maybeTs.toMillis === 'function') {
      try {
        return maybeTs.toMillis();
      } catch {
        return 0;
      }
    }
    if (typeof maybeTs.toDate === 'function') {
      try {
        return maybeTs.toDate().getTime();
      } catch {
        return 0;
      }
    }
    if (typeof maybeTs.seconds === 'number') {
      return maybeTs.seconds * 1000;
    }
  }
  return 0;
}

export function resolveAuditPresetDates(
  preset: AuditDatePreset,
  customStart = '',
  customEnd = ''
): { startDate: string; endDate: string } {
  const now = new Date();
  const todayStr = toLocalDateString(now);

  if (preset === 'today') {
    return { startDate: todayStr, endDate: todayStr };
  }
  if (preset === 'last_7_days') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
    return { startDate: toLocalDateString(start), endDate: todayStr };
  }
  if (preset === 'last_30_days') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
    return { startDate: toLocalDateString(start), endDate: todayStr };
  }
  if (preset === 'custom') {
    return { startDate: customStart, endDate: customEnd };
  }
  return { startDate: '', endDate: '' };
}

export function isAuditDateRangeInverted(startDate: string, endDate: string): boolean {
  return Boolean(startDate && endDate && startDate > endDate);
}

export function resolveAuditActionOptions(
  logs: AuditLog[]
): { code: string; label: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const log of logs) {
    const code = (log.action || '').trim().toUpperCase();
    if (!code) continue;
    counts.set(code, (counts.get(code) || 0) + 1);
  }

  const orderedCodes = new Set<string>([
    ...KNOWN_AUDIT_ACTIONS.map((a) => a.code),
    ...Array.from(counts.keys()).sort(),
  ]);

  return Array.from(orderedCodes).map((code) => ({
    code,
    label: getAuditActionMeta(code).label,
    count: counts.get(code) || 0,
  }));
}

export interface AuditActorOption {
  uid: string;
  displayName: string;
  email: string;
  roleLabel: string;
  logCount: number;
}

export function resolveAuditActorOptions(
  logs: AuditLog[],
  users: UserProfile[]
): AuditActorOption[] {
  const logCountByUid = new Map<string, number>();
  const logMetaByUid = new Map<string, { name: string; email: string; role: string }>();

  for (const log of logs) {
    const uid = (log.actorUid || '').trim();
    if (!uid) continue;
    logCountByUid.set(uid, (logCountByUid.get(uid) || 0) + 1);
    if (!logMetaByUid.has(uid)) {
      logMetaByUid.set(uid, {
        name: log.actorName || 'Pengguna',
        email: log.actorEmail || '',
        role: log.actorRole || '',
      });
    }
  }

  const actors = new Map<string, AuditActorOption>();

  for (const u of users) {
    const uid = (u.uid || u.id || '').trim();
    if (!uid) continue;
    actors.set(uid, {
      uid,
      displayName: u.displayName || 'Pengguna',
      email: u.email || '',
      roleLabel: ROLE_LABELS[u.role] || u.role,
      logCount: logCountByUid.get(uid) || 0,
    });
  }

  for (const [uid, meta] of logMetaByUid.entries()) {
    if (!actors.has(uid)) {
      actors.set(uid, {
        uid,
        displayName: meta.name,
        email: meta.email,
        roleLabel:
          ROLE_LABELS[meta.role as keyof typeof ROLE_LABELS] || meta.role || '-',
        logCount: logCountByUid.get(uid) || 0,
      });
    }
  }

  return Array.from(actors.values()).sort((a, b) => {
    if (b.logCount !== a.logCount) return b.logCount - a.logCount;
    return a.displayName.localeCompare(b.displayName, 'id-ID');
  });
}

export function filterAndSortAuditLogs(
  logs: AuditLog[],
  filters: AuditLogFilterState
): AuditLog[] {
  const inverted = isAuditDateRangeInverted(filters.startDate, filters.endDate);
  const start = inverted ? filters.endDate : filters.startDate;
  const end = inverted ? filters.startDate : filters.endDate;
  const actionFilter = filters.action.trim().toUpperCase();
  const exactUidFilter = filters.actorUid.trim();
  const uidQuery = filters.actorUidQuery.trim().toLowerCase();
  const searchQuery = filters.searchText.trim().toLowerCase();

  return [...logs]
    .sort(
      (a, b) =>
        getAuditLogTimestampMs(b.createdAt) - getAuditLogTimestampMs(a.createdAt)
    )
    .filter((log) => {
      if (start || end) {
        const ymd = extractIsoDateFromUnknown(log.createdAt);
        if (!isDateInRange(ymd, start, end)) return false;
      }

      if (actionFilter) {
        if ((log.action || '').trim().toUpperCase() !== actionFilter) {
          return false;
        }
      }

      if (exactUidFilter) {
        if ((log.actorUid || '').trim() !== exactUidFilter) {
          return false;
        }
      }

      if (uidQuery) {
        const actorUidLower = (log.actorUid || '').toLowerCase();
        if (!actorUidLower.includes(uidQuery)) {
          return false;
        }
      }

      if (searchQuery) {
        const haystack = [
          log.id || '',
          log.actorUid || '',
          log.actorName || '',
          log.actorEmail || '',
          log.actorRole || '',
          log.action || '',
          log.module || '',
          log.detail || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(searchQuery)) return false;
      }

      return true;
    });
}

export interface AuditLogSummary {
  totalFiltered: number;
  totalAll: number;
  uniqueUsersCount: number;
  criticalSecurityCount: number;
  latestEventMs: number;
}

export function summarizeAuditLogs(
  filteredLogs: AuditLog[],
  allLogs: AuditLog[]
): AuditLogSummary {
  const uniqueUids = new Set<string>();
  let criticalSecurityCount = 0;
  let latestEventMs = 0;

  for (const log of filteredLogs) {
    if (log.actorUid) uniqueUids.add(log.actorUid);
    const meta = getAuditActionMeta(log.action);
    if (meta.severity === 'critical') {
      criticalSecurityCount += 1;
    }
    const ms = getAuditLogTimestampMs(log.createdAt);
    if (ms > latestEventMs) latestEventMs = ms;
  }

  return {
    totalFiltered: filteredLogs.length,
    totalAll: allLogs.length,
    uniqueUsersCount: uniqueUids.size,
    criticalSecurityCount,
    latestEventMs,
  };
}

export async function fetchGlobalAuditLogs(
  userProfile: UserProfile,
  selectedActorUid = ''
): Promise<AuditLog[]> {
  const activeSchoolId = getActiveSchoolId();
  const isBootstrapAdmin = userProfile.email === BOOTSTRAP_ADMIN_EMAIL;
  const trimmedActorUid = selectedActorUid.trim();

  // Single equality filter avoids composite index errors while scoping by schoolId in memory.
  const constraints = isBootstrapAdmin
    ? trimmedActorUid
      ? [where('actorUid', '==', trimmedActorUid)]
      : [where('schoolId', '==', activeSchoolId)]
    : [where('actorUid', '==', userProfile.uid)];

  const records = await fetchCollectionSafe<AuditLog>('audit_logs', constraints);
  return records
    .filter((r) => r.schoolId === activeSchoolId)
    .sort(
      (a, b) =>
        getAuditLogTimestampMs(b.createdAt) - getAuditLogTimestampMs(a.createdAt)
    );
}
