import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  browserLocalPersistence,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  getDocFromServer,
  limit,
  query,
  setDoc,
  updateDoc,
  serverTimestamp,
  type Firestore,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const ADMIN_EMAIL = 'qzohaib489@gmail.com';
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_AUTH_DOMAIN = firebaseConfig.authDomain;

const app = initializeApp(firebaseConfig);
let firestoreInstance: Firestore;
try {
  firestoreInstance = initializeFirestore(
    app,
    {
      experimentalForceLongPolling: true,
      experimentalLongPollingOptions: { timeoutSeconds: 20 },
      ignoreUndefinedProperties: true,
    },
    firebaseConfig.firestoreDatabaseId
  );
} catch {
  firestoreInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
}
export const db = firestoreInstance;
export const auth = getAuth(app);
void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Fallback to default persistence when third-party storage is restricted
});
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function isAdminUser(user: User | null): boolean {
  if (!user || !user.emailVerified || !user.email) return false;
  return user.email.trim().toLowerCase() === ADMIN_EMAIL;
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

let hasTestedConnection = false;

export async function testConnection(): Promise<void> {
  if (hasTestedConnection) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return;
  }
  hasTestedConnection = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

const syncInFlightByUid = new Map<string, Promise<void>>();

export function syncUserProfileToFirestore(user: User): Promise<void> {
  if (!user.uid || !user.email || !user.emailVerified) {
    return Promise.resolve();
  }
  const existing = syncInFlightByUid.get(user.uid);
  if (existing) return existing;

  const task = (async () => {
    const docPath = `users/${user.uid}`;
    const ref = doc(db, 'users', user.uid);
    const displayName = (
      user.displayName ||
      user.email?.split('@')[0] ||
      'Operator'
    )
      .trim()
      .slice(0, 80);
    const providerId = (user.providerData?.[0]?.providerId || 'google.com').slice(
      0,
      40
    );
    const accountCreatedAt = (
      user.metadata?.creationTime || new Date().toISOString()
    ).slice(0, 64);

    let existsSnap = false;
    try {
      const snap = await getDoc(ref);
      existsSnap = snap.exists();
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, docPath);
    }

    try {
      if (!existsSnap) {
        await setDoc(ref, {
          uid: user.uid,
          displayName,
          email: user.email,
          providerId,
          accountCreatedAt,
          tier: 'local',
          accountStatus: 'active',
          createdAt: serverTimestamp(),
          lastLoginAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          displayName,
          email: user.email,
          providerId,
          accountCreatedAt,
          lastLoginAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    }
  })().finally(() => {
    syncInFlightByUid.delete(user.uid);
  });

  syncInFlightByUid.set(user.uid, task);
  return task;
}

export interface FirestoreUserProfileRecord {
  uid: string;
  displayName: string;
  email: string;
  providerId?: string;
  accountCreatedAt?: string;
  tier?: 'local' | 'member';
  accountStatus?: 'active' | 'suspended';
  createdAt?: string;
  lastLoginAt?: string;
}

function timestampToIso(val: unknown): string | undefined {
  if (!val) return undefined;
  if (typeof val === 'string') return val;
  const ts = val as Partial<Timestamp>;
  if (typeof ts.toDate === 'function') {
    return ts.toDate().toISOString();
  }
  return undefined;
}

export async function adminUpdateUserMembershipInFirestore(
  targetUid: string,
  tier: 'local' | 'member',
  accountStatus: 'active' | 'suspended'
): Promise<void> {
  if (!isAdminUser(auth.currentUser) || !targetUid) return;
  const docPath = `users/${targetUid}`;
  const ref = doc(db, 'users', targetUid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      tier,
      accountStatus,
      membershipUpdatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function fetchAllUsersFromFirestore(): Promise<
  FirestoreUserProfileRecord[]
> {
  if (!isAdminUser(auth.currentUser)) return [];
  const path = 'users';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        displayName: String(data.displayName || 'Operator'),
        email: String(data.email || ''),
        providerId:
          typeof data.providerId === 'string' ? data.providerId : 'google.com',
        accountCreatedAt:
          typeof data.accountCreatedAt === 'string'
            ? data.accountCreatedAt
            : timestampToIso(data.createdAt),
        tier: data.tier === 'member' ? 'member' : 'local',
        accountStatus:
          data.accountStatus === 'suspended' ? 'suspended' : 'active',
        createdAt: timestampToIso(data.createdAt),
        lastLoginAt: timestampToIso(data.lastLoginAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface CloudWorkspacePayload {
  tasks: unknown[];
  notes: unknown[];
  projects: unknown[];
  accounts: unknown[];
  emails: unknown[];
  vaultItems: unknown[];
  devices: unknown[];
  workflows: unknown[];
  connectors: unknown[];
  completedModuleIds: string[];
  updatedAt?: string;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

export async function loadWorkspaceFromFirestore(
  user: User
): Promise<CloudWorkspacePayload | null> {
  if (!user.uid || !user.emailVerified) return null;
  const docPath = `users/${user.uid}/workspace/state`;
  const ref = doc(db, 'users', user.uid, 'workspace', 'state');
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      tasks: Array.isArray(data.tasks) ? data.tasks : [],
      notes: Array.isArray(data.notes) ? data.notes : [],
      projects: Array.isArray(data.projects) ? data.projects : [],
      accounts: Array.isArray(data.accounts) ? data.accounts : [],
      emails: Array.isArray(data.emails) ? data.emails : [],
      vaultItems: Array.isArray(data.vaultItems) ? data.vaultItems : [],
      devices: Array.isArray(data.devices) ? data.devices : [],
      workflows: Array.isArray(data.workflows) ? data.workflows : [],
      connectors: Array.isArray(data.connectors) ? data.connectors : [],
      completedModuleIds: Array.isArray(data.completedModuleIds)
        ? data.completedModuleIds.filter((x): x is string => typeof x === 'string')
        : [],
      updatedAt: timestampToIso(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

function sanitizeObjectList(items: unknown[], maxItems: number): Record<string, unknown>[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === 'object' && !Array.isArray(item)
    )
    .slice(0, maxItems)
    .map((item) => stripUndefinedDeep(item));
}

const workspaceSaveChainByUid = new Map<string, Promise<void>>();

export function saveWorkspaceToFirestore(
  user: User,
  payload: CloudWorkspacePayload
): Promise<void> {
  if (!user.uid || !user.emailVerified) return Promise.resolve();

  const previous = workspaceSaveChainByUid.get(user.uid) || Promise.resolve();
  const next = previous
    .catch(() => {})
    .then(async () => {
      const docPath = `users/${user.uid}/workspace/state`;
      const ref = doc(db, 'users', user.uid, 'workspace', 'state');

      const bounded = {
        tasks: sanitizeObjectList(payload.tasks, 120),
        notes: sanitizeObjectList(payload.notes, 120),
        projects: sanitizeObjectList(payload.projects, 60),
        accounts: sanitizeObjectList(payload.accounts, 80),
        emails: sanitizeObjectList(payload.emails, 80),
        vaultItems: sanitizeObjectList(payload.vaultItems, 100),
        devices: sanitizeObjectList(payload.devices, 40),
        workflows: sanitizeObjectList(payload.workflows, 50),
        connectors: sanitizeObjectList(payload.connectors, 50),
        completedModuleIds: Array.isArray(payload.completedModuleIds)
          ? payload.completedModuleIds
              .filter((x): x is string => typeof x === 'string')
              .slice(0, 30)
          : [],
      };

      let existsSnap = false;
      try {
        const snap = await getDoc(ref);
        existsSnap = snap.exists();
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, docPath);
      }

      try {
        if (!existsSnap) {
          await syncUserProfileToFirestore(user);
          await setDoc(ref, {
            uid: user.uid,
            ...bounded,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            ...bounded,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, docPath);
      }
    });

  workspaceSaveChainByUid.set(user.uid, next);
  return next.finally(() => {
    if (workspaceSaveChainByUid.get(user.uid) === next) {
      workspaceSaveChainByUid.delete(user.uid);
    }
  });
}

