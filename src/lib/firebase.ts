import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  collection,
  doc,
  setDoc,
  getDocFromServer,
  onSnapshot,
  deleteDoc,
  query,
  limit,
  disableNetwork,
  enableNetwork,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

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

// Initialize Firebase App
const hasRequiredFirebaseConfig = Boolean(
  firebaseConfig?.apiKey &&
  firebaseConfig?.projectId &&
  firebaseConfig?.authDomain &&
  firebaseConfig?.appId
);

if (!hasRequiredFirebaseConfig) {
  console.error('Please check your Firebase configuration.');
}

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Initialize Firestore with explicit database ID and auto-detected long polling
// so connections stay reliable inside iframes, mobile networks, and strict proxies.
export const db = (() => {
  const dbId = firebaseConfig.firestoreDatabaseId || undefined;
  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
        ignoreUndefinedProperties: true,
      },
      dbId
    );
  } catch {
    return dbId ? getFirestore(app, dbId) : getFirestore(app);
  }
})();

// --- Quota & Circuit Breaker Management ---

export interface QuotaState {
  isExhausted: boolean;
  message: string;
  lastChecked: number;
}

const quotaState: QuotaState = {
  isExhausted: false,
  message: '',
  lastChecked: Date.now(),
};

try {
  const savedQuota = sessionStorage.getItem('firestore_quota_exhausted');
  if (savedQuota) {
    const parsed = JSON.parse(savedQuota);
    if (Date.now() - parsed.timestamp < 24 * 60 * 60 * 1000) {
      quotaState.isExhausted = true;
      quotaState.message = parsed.message || 'Free daily write/read quota exceeded for today.';
      disableNetwork(db).catch(() => {});
    }
  }
} catch {
  // Ignore sessionStorage errors
}

// Automatically reconnect Firestore when the browser regains connectivity (unless quota-paused)
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    if (!quotaState.isExhausted) {
      enableNetwork(db).catch(() => {});
    }
  });
}

// Startup connection check per Firebase Integration guidelines
async function testConnection() {
  if (!hasRequiredFirebaseConfig) return;
  if (quotaState.isExhausted) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  try {
    await auth.authStateReady();
  } catch {
    // Proceed even if auth state initialization had a transient issue
  }

  if (quotaState.isExhausted) return;

  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const isTransientNetworkError =
      message.includes('auth/network-request-failed') ||
      message.includes('Fetching auth token failed') ||
      message.includes('Failed to fetch') ||
      message.includes('NetworkError') ||
      (typeof navigator !== 'undefined' && !navigator.onLine);

    if (isTransientNetworkError) {
      console.warn(
        '[Firestore] Transient network error while reaching Firebase. Operating in offline cache mode until connectivity returns.'
      );
      return;
    }

    if (message.includes('the client is offline')) {
      console.warn(
        '[Firestore] Client is currently offline or blocked from reaching Cloud Firestore. Retrying automatically when network is available.'
      );
      return;
    }

    if (message.includes('not-found') || message.includes('permission-denied')) {
      return;
    }

    console.warn('[Firestore] Startup connection notice:', message);
  }
}
testConnection();

const quotaListeners = new Set<(state: QuotaState) => void>();

export function subscribeQuotaState(callback: (state: QuotaState) => void): () => void {
  callback({ ...quotaState });
  quotaListeners.add(callback);
  return () => {
    quotaListeners.delete(callback);
  };
}

function notifyQuotaExceeded(rawMessage: string) {
  if (!quotaState.isExhausted) {
    console.warn('[Firestore] Quota limit encountered. Switching to resilient local cache mode.');
  }
  quotaState.isExhausted = true;
  quotaState.message = rawMessage;
  quotaState.lastChecked = Date.now();

  disableNetwork(db).catch(() => {});

  try {
    sessionStorage.setItem(
      'firestore_quota_exhausted',
      JSON.stringify({
        timestamp: Date.now(),
        message: rawMessage,
      })
    );
  } catch {
    // Ignore
  }

  quotaListeners.forEach((fn) => {
    try {
      fn({ ...quotaState });
    } catch {
      // Ignore
    }
  });
}

export async function resetQuotaState() {
  quotaState.isExhausted = false;
  quotaState.message = '';
  quotaState.lastChecked = Date.now();
  try {
    sessionStorage.removeItem('firestore_quota_exhausted');
    await enableNetwork(db);
  } catch {
    // Ignore
  }
  quotaListeners.forEach((fn) => {
    try {
      fn({ ...quotaState });
    } catch {
      // Ignore
    }
  });
}

export function isQuotaExhausted(): boolean {
  return quotaState.isExhausted;
}

export function getFirestoreUpgradeUrl(): string {
  const proj = firebaseConfig.projectId || 'gen-lang-client-0057829800';
  const dbId = firebaseConfig.firestoreDatabaseId || 'ai-studio-aarifalphascanne-d0ad1bdf-e4c4-4dd1-a1bd-100f710e0c9a';
  return `https://console.firebase.google.com/project/${proj}/firestore/databases/${dbId}/data?openUpgradeDialog=true`;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  throwOnPerm = false
) {
  const errMessage = error instanceof Error ? error.message : String(error);

  if (
    errMessage.includes('resource-exhausted') ||
    errMessage.includes('Quota limit exceeded') ||
    errMessage.includes('Quota exceeded')
  ) {
    notifyQuotaExceeded(errMessage);
    return;
  }

  const currentUser = auth.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: errMessage,
    operationType,
    path,
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
  };

  console.warn('[Firestore Notice]', JSON.stringify(errInfo));
  if (throwOnPerm) {
    throw new Error(JSON.stringify(errInfo));
  }
}

function getActiveUid(explicitUid?: string): string | null {
  return explicitUid || auth.currentUser?.uid || null;
}

const lastWrittenPayloads = new Map<string, string>();
const watchlistDebounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
const portfolioDebounceTimers = new Map<string, ReturnType<typeof setTimeout>>();

// --- Per-User Watchlist Real-Time Persistence ---

export function subscribeWatchlists(callback: (watchlists: any[]) => void, explicitUid?: string) {
  const uid = getActiveUid(explicitUid);
  if (quotaState.isExhausted || !uid) {
    return () => {};
  }

  const path = `users/${uid}/watchlists`;
  const q = query(collection(db, 'users', uid, 'watchlists'), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: any[] = [];
      snapshot.forEach((docSnap) => {
        list.push({ id: docSnap.id, ...docSnap.data() });
      });
      if (list.length > 0) {
        callback(list);
      }
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function saveWatchlistToCloud(
  watchlist: { id: string; name: string; items: any[] },
  explicitUid?: string
) {
  const uid = getActiveUid(explicitUid);
  if (quotaState.isExhausted || !uid) return;

  const cleanId = watchlist.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || 'default';
  const cleanName = (watchlist.name || 'Watchlist').trim().slice(0, 80) || 'Watchlist';
  const boundedItems = (watchlist.items || []).slice(0, 300);

  const cacheKey = `${uid}::${cleanId}`;
  const payloadStr = JSON.stringify({ name: cleanName, items: boundedItems });
  if (lastWrittenPayloads.get(cacheKey) === payloadStr) {
    return;
  }

  if (watchlistDebounceTimers.has(cacheKey)) {
    clearTimeout(watchlistDebounceTimers.get(cacheKey)!);
  }

  const timer = setTimeout(async () => {
    watchlistDebounceTimers.delete(cacheKey);
    if (quotaState.isExhausted) return;

    const path = `users/${uid}/watchlists/${cleanId}`;
    try {
      const docRef = doc(db, 'users', uid, 'watchlists', cleanId);
      await setDoc(docRef, {
        id: cleanId,
        uid,
        name: cleanName,
        items: boundedItems,
        updatedAt: Date.now(),
      });
      lastWrittenPayloads.set(cacheKey, payloadStr);
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }, 1000);

  watchlistDebounceTimers.set(cacheKey, timer);
}

export async function deleteWatchlistFromCloud(watchlistId: string, explicitUid?: string) {
  const uid = getActiveUid(explicitUid);
  if (quotaState.isExhausted || !uid) return;
  const cleanId = watchlistId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/watchlists/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'watchlists', cleanId));
    lastWrittenPayloads.delete(`${uid}::${cleanId}`);
  } catch (err: any) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Per-User Portfolio Data Sync (IN, US, PSX) ---

export function subscribePortfolioDoc(marketKey: string, callback: (data: any) => void, explicitUid?: string) {
  const uid = getActiveUid(explicitUid);
  if (quotaState.isExhausted || !uid) return () => {};

  const cleanKey = marketKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  const path = `users/${uid}/portfolio/${cleanKey}`;
  const docRef = doc(db, 'users', uid, 'portfolio', cleanKey);
  return onSnapshot(
    docRef,
    (docSnap) => {
      if (docSnap.exists()) {
        callback(docSnap.data());
      }
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export async function savePortfolioDocToCloud(marketKey: string, data: any, explicitUid?: string) {
  const uid = getActiveUid(explicitUid);
  if (quotaState.isExhausted || !uid) return;

  const cleanKey = marketKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  const boundedPositions = Array.isArray(data.positions) ? data.positions.slice(0, 200) : [];
  const boundedHistory = Array.isArray(data.history) ? data.history.slice(0, 500) : [];
  const safeCash = typeof data.cash === 'number' && data.cash >= 0 ? data.cash : 0;

  const cacheKey = `${uid}::portfolio::${cleanKey}`;
  const payloadStr = JSON.stringify({
    cash: safeCash,
    positions: boundedPositions,
    histCount: boundedHistory.length,
  });

  if (lastWrittenPayloads.get(cacheKey) === payloadStr) {
    return;
  }

  if (portfolioDebounceTimers.has(cacheKey)) {
    clearTimeout(portfolioDebounceTimers.get(cacheKey)!);
  }

  const timer = setTimeout(async () => {
    portfolioDebounceTimers.delete(cacheKey);
    if (quotaState.isExhausted) return;

    const path = `users/${uid}/portfolio/${cleanKey}`;
    try {
      await setDoc(doc(db, 'users', uid, 'portfolio', cleanKey), {
        id: cleanKey,
        uid,
        cash: safeCash,
        positions: boundedPositions,
        history: boundedHistory,
        updatedAt: Date.now(),
      });
      lastWrittenPayloads.set(cacheKey, payloadStr);
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }, 1000);

  portfolioDebounceTimers.set(cacheKey, timer);
}

// --- Per-User Alerts Persistence ---

export function subscribeAlerts(callback: (alerts: any[]) => void, explicitUid?: string) {
  const uid = getActiveUid(explicitUid);
  if (quotaState.isExhausted || !uid) return () => {};

  const path = `users/${uid}/alerts`;
  const q = query(collection(db, 'users', uid, 'alerts'), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const alertsList: any[] = [];
      snapshot.forEach((docSnap) => {
        alertsList.push({ id: docSnap.id, ...docSnap.data() });
      });
      callback(alertsList);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function saveAlertToCloud(alert: any, explicitUid?: string) {
  const uid = getActiveUid(explicitUid);
  if (quotaState.isExhausted || !uid) return;

  const alertId = (alert.id || `alert_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/alerts/${alertId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'alerts', alertId), {
      id: alertId,
      uid,
      symbol: String(alert.symbol || '').slice(0, 32),
      targetPrice: Number(alert.targetPrice) || 0,
      alertType: String(alert.alertType || 'target').slice(0, 32),
      triggered: Boolean(alert.triggered),
      createdAt: Number(alert.createdAt) || Date.now(),
      updatedAt: Date.now(),
    });
  } catch (err: any) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteAlertFromCloud(alertId: string, explicitUid?: string) {
  const uid = getActiveUid(explicitUid);
  if (quotaState.isExhausted || !uid) return;
  const cleanId = alertId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/alerts/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'alerts', cleanId));
  } catch (err: any) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
