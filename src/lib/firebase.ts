import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getStorage } from 'firebase/storage';
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDocFromServer,
  collection,
  getDocs,
  onSnapshot,
  onSnapshotsInSync,
  waitForPendingWrites,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
  QueryConstraint,
  Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  getSchoolUnitConfig,
  persistSchoolLevelSelection,
  resolveInitialSchoolLevel,
  type SchoolUnitConfig,
} from './schoolUnits.ts';
import type { SchoolLevel } from '../types/edusmart.ts';

const app = initializeApp(firebaseConfig);

function createPersistentFirestore() {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createPersistentFirestore();
export const auth = getAuth(app);
export const storage = getStorage(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export const SCHOOL_ID = 'edusmart-main';

let activeSchoolLevel: SchoolLevel = resolveInitialSchoolLevel();

export function getActiveSchoolLevel(): SchoolLevel {
  return activeSchoolLevel;
}

export function getActiveUnitConfig(): SchoolUnitConfig {
  return getSchoolUnitConfig(activeSchoolLevel);
}

export function getActiveSchoolId(): string {
  return getActiveUnitConfig().schoolId;
}

export function getActiveSettingsDocId(): string {
  return getActiveUnitConfig().settingsDocId;
}

export function setActiveSchoolLevel(level: SchoolLevel): SchoolUnitConfig {
  activeSchoolLevel = level;
  persistSchoolLevelSelection(level);
  return getSchoolUnitConfig(level);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Perangkat sedang offline — menggunakan cache lokal Firestore.');
      return false;
    }
    return true;
  }
}

export function generateSafeId(prefix: string): string {
  const unitPrefix = getActiveUnitConfig().docPrefix;
  const random = Math.random().toString(36).slice(2, 8);
  return `${unitPrefix}${prefix}_${Date.now()}_${random}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

export async function fetchCollectionSafe<T>(
  collectionName: string,
  constraints: QueryConstraint[] = []
): Promise<T[]> {
  try {
    const q = constraints.length
      ? query(collection(db, collectionName), ...constraints)
      : query(collection(db, collectionName));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
  } catch (error) {
    const msg = error instanceof Error ? error.message : '';
    if (msg.includes('Missing or insufficient permissions')) {
      console.warn(`Akses daftar terbatas pada koleksi ${collectionName}`);
      return [];
    }
    handleFirestoreError(error, OperationType.LIST, collectionName);
  }
}

export interface SnapshotSyncMeta {
  fromCache: boolean;
  hasPendingWrites: boolean;
}

export function subscribeCollectionRealtime<T>(
  collectionName: string,
  constraints: QueryConstraint[],
  onData: (rows: T[], meta: SnapshotSyncMeta) => void,
  onPermissionOrError?: (err: unknown) => void
): Unsubscribe {
  const q = constraints.length
    ? query(collection(db, collectionName), ...constraints)
    : query(collection(db, collectionName));

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const rows = snap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T
      );
      onData(rows, {
        fromCache: snap.metadata.fromCache,
        hasPendingWrites: snap.metadata.hasPendingWrites,
      });
    },
    (error) => {
      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('Missing or insufficient permissions')) {
        console.warn(`Langganan real-time terbatas pada koleksi ${collectionName}`);
        onData([], { fromCache: true, hasPendingWrites: false });
        return;
      }
      if (onPermissionOrError) {
        onPermissionOrError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, collectionName);
      }
    }
  );
}

export async function createDocument<T extends Record<string, unknown>>(
  collectionName: string,
  docId: string,
  payload: T,
  includeUpdatedAt = false
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Pengguna belum terautentikasi.');
  try {
    const data: Record<string, unknown> = {
      ...payload,
      schoolId: getActiveSchoolId(),
      createdBy: uid,
      createdAt: serverTimestamp(),
    };
    if (includeUpdatedAt) {
      data.updatedAt = serverTimestamp();
    }
    await setDoc(doc(db, collectionName, docId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${collectionName}/${docId}`);
  }
}

export async function updateDocument<T extends Record<string, unknown>>(
  collectionName: string,
  docId: string,
  payload: T,
  includeUpdatedAt = false
): Promise<void> {
  try {
    const data: Record<string, unknown> = { ...payload };
    if (includeUpdatedAt) {
      data.updatedAt = serverTimestamp();
    }
    await updateDoc(doc(db, collectionName, docId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${collectionName}/${docId}`);
  }
}

export async function deleteDocument(collectionName: string, docId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, collectionName, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${docId}`);
  }
}

export async function recordAuditLog(
  actorName: string,
  actorRole: string,
  action: string,
  module: string,
  detail: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const logId = generateSafeId('log');
  try {
    await setDoc(doc(db, 'audit_logs', logId), {
      actorUid: user.uid,
      actorName: actorName.slice(0, 120) || 'Pengguna',
      actorEmail: (user.email || '').slice(0, 150),
      actorRole: actorRole.slice(0, 60),
      action: action.slice(0, 80),
      module: module.slice(0, 80),
      detail: detail.slice(0, 300),
      schoolId: getActiveSchoolId(),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Gagal mencatat audit log:', err);
  }
}

export {
  where,
  doc,
  setDoc,
  serverTimestamp,
  getDocFromServer,
  onSnapshotsInSync,
  waitForPendingWrites,
};
