import { initializeApp, getApps } from 'firebase/app';
import { 
  getFirestore, 
  collection, 
  doc, 
  setDoc, 
  getDocs, 
  onSnapshot, 
  deleteDoc,
  disableNetwork,
  enableNetwork
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

// Standard Firestore Operation Types per Firebase Skill guidelines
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
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];

// Initialize Firestore with specific database ID if present in config
export const db = firebaseConfig.firestoreDatabaseId 
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

// Collection References
export const WATCHLISTS_COLLECTION = 'watchlists';
export const TRADES_COLLECTION = 'trades';
export const PORTFOLIO_COLLECTION = 'portfolio';
export const ALERTS_COLLECTION = 'alerts';

// --- Quota & Circuit Breaker Management ---

export interface QuotaState {
  isExhausted: boolean;
  message: string;
  lastChecked: number;
}

const quotaState: QuotaState = {
  isExhausted: false,
  message: '',
  lastChecked: Date.now()
};

// Check if we previously recorded quota exhaustion in this session
try {
  const savedQuota = sessionStorage.getItem('firestore_quota_exhausted');
  if (savedQuota) {
    const parsed = JSON.parse(savedQuota);
    // Quota resets daily at midnight PST (~24hr validity)
    if (Date.now() - parsed.timestamp < 24 * 60 * 60 * 1000) {
      quotaState.isExhausted = true;
      quotaState.message = parsed.message || 'Free daily write/read quota exceeded for today.';
      disableNetwork(db).catch(() => {});
    }
  }
} catch {
  // Ignore sessionStorage errors
}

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
    console.warn('[Firestore] Quota limit encountered. Shutting down network sync to prevent backoff retries.');
  }
  quotaState.isExhausted = true;
  quotaState.message = rawMessage;
  quotaState.lastChecked = Date.now();
  
  // Explicitly cut network connection to stop Firebase SDK backoff retries and console logs
  disableNetwork(db).catch(() => {});

  try {
    sessionStorage.setItem('firestore_quota_exhausted', JSON.stringify({
      timestamp: Date.now(),
      message: rawMessage
    }));
  } catch {
    // Ignore
  }

  quotaListeners.forEach(fn => {
    try {
      fn({ ...quotaState });
    } catch (e) {
      console.warn('Error in quota listener:', e);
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
  quotaListeners.forEach(fn => {
    try {
      fn({ ...quotaState });
    } catch (e) {
      console.warn('Error in quota listener:', e);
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

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errMessage = error instanceof Error ? error.message : String(error);
  
  // Detect quota exhaustion (code=resource-exhausted or Quota limit exceeded)
  if (
    errMessage.includes('resource-exhausted') || 
    errMessage.includes('Quota limit exceeded') ||
    errMessage.includes('Quota exceeded')
  ) {
    notifyQuotaExceeded(errMessage);
    return; // Don't throw for quota errors to prevent crashing the host UI
  }

  const errInfo: FirestoreErrorInfo = {
    error: errMessage,
    operationType,
    path,
    authInfo: {
      userId: null,
      email: null,
      emailVerified: null,
      isAnonymous: true,
      tenantId: null,
      providerInfo: []
    }
  };
  
  console.warn('[Firestore Notice]', JSON.stringify(errInfo));
}

// In-memory cache to prevent redundant writes
const lastWrittenPayloads = new Map<string, string>();

// --- Watchlist Real-Time Persistence ---

export function subscribeWatchlists(callback: (watchlists: any[]) => void) {
  // If quota is already exhausted, don't establish listener to avoid spamming errors
  if (quotaState.isExhausted) {
    return () => {};
  }

  const colRef = collection(db, WATCHLISTS_COLLECTION);
  return onSnapshot(colRef, (snapshot) => {
    const list: any[] = [];
    snapshot.forEach((docSnap) => {
      list.push({ id: docSnap.id, ...docSnap.data() });
    });
    if (list.length > 0) {
      callback(list);
    }
  }, (err) => {
    handleFirestoreError(err, OperationType.GET, WATCHLISTS_COLLECTION);
  });
}

// Debounce timer for watchlists
const watchlistDebounceTimers = new Map<string, NodeJS.Timeout>();

export async function saveWatchlistToCloud(watchlist: { id: string; name: string; items: any[] }) {
  if (quotaState.isExhausted) return;

  const payloadStr = JSON.stringify({ name: watchlist.name, items: watchlist.items || [] });
  if (lastWrittenPayloads.get(watchlist.id) === payloadStr) {
    return; // No change in data, prevent redundant write
  }

  // Clear pending debounce if exists
  if (watchlistDebounceTimers.has(watchlist.id)) {
    clearTimeout(watchlistDebounceTimers.get(watchlist.id)!);
  }

  const timer = setTimeout(async () => {
    watchlistDebounceTimers.delete(watchlist.id);
    if (quotaState.isExhausted) return;

    try {
      const docRef = doc(db, WATCHLISTS_COLLECTION, watchlist.id);
      await setDoc(docRef, {
        id: watchlist.id,
        name: watchlist.name,
        items: watchlist.items || [],
        updatedAt: Date.now()
      }, { merge: true });
      lastWrittenPayloads.set(watchlist.id, payloadStr);
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, `${WATCHLISTS_COLLECTION}/${watchlist.id}`);
    }
  }, 400);

  watchlistDebounceTimers.set(watchlist.id, timer);
}

export async function deleteWatchlistFromCloud(watchlistId: string) {
  if (quotaState.isExhausted) return;
  try {
    const docRef = doc(db, WATCHLISTS_COLLECTION, watchlistId);
    await deleteDoc(docRef);
    lastWrittenPayloads.delete(watchlistId);
  } catch (err: any) {
    handleFirestoreError(err, OperationType.DELETE, `${WATCHLISTS_COLLECTION}/${watchlistId}`);
  }
}

// --- Trades / Portfolio Persistence ---

export function subscribeTrades(callback: (trades: any[]) => void) {
  if (quotaState.isExhausted) return () => {};

  const colRef = collection(db, TRADES_COLLECTION);
  return onSnapshot(colRef, (snapshot) => {
    const tradesList: any[] = [];
    snapshot.forEach((docSnap) => {
      tradesList.push({ id: docSnap.id, ...docSnap.data() });
    });
    callback(tradesList);
  }, (err) => {
    handleFirestoreError(err, OperationType.GET, TRADES_COLLECTION);
  });
}

export async function saveTradeToCloud(trade: any) {
  if (quotaState.isExhausted) return;
  try {
    const tradeId = trade.id || `trade_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const docRef = doc(db, TRADES_COLLECTION, tradeId);
    await setDoc(docRef, {
      ...trade,
      id: tradeId,
      updatedAt: Date.now()
    }, { merge: true });
  } catch (err: any) {
    handleFirestoreError(err, OperationType.WRITE, `${TRADES_COLLECTION}/${trade.id || 'new'}`);
  }
}

export async function deleteTradeFromCloud(tradeId: string) {
  if (quotaState.isExhausted) return;
  try {
    const docRef = doc(db, TRADES_COLLECTION, tradeId);
    await deleteDoc(docRef);
  } catch (err: any) {
    handleFirestoreError(err, OperationType.DELETE, `${TRADES_COLLECTION}/${tradeId}`);
  }
}

// --- Portfolio Data Sync (IN and US) ---

export function subscribePortfolioDoc(marketKey: string, callback: (data: any) => void) {
  if (quotaState.isExhausted) return () => {};

  const docRef = doc(db, PORTFOLIO_COLLECTION, marketKey);
  return onSnapshot(docRef, (docSnap) => {
    if (docSnap.exists()) {
      callback(docSnap.data());
    }
  }, (err) => {
    handleFirestoreError(err, OperationType.GET, `${PORTFOLIO_COLLECTION}/${marketKey}`);
  });
}

// Debounce timer for portfolio docs
const portfolioDebounceTimers = new Map<string, NodeJS.Timeout>();

export async function savePortfolioDocToCloud(marketKey: string, data: any) {
  if (quotaState.isExhausted) return;

  const payloadStr = JSON.stringify({
    cash: data.cash,
    posCount: (data.positions || []).length,
    positions: data.positions,
    histCount: (data.history || []).length
  });

  if (lastWrittenPayloads.get(marketKey) === payloadStr) {
    return; // No change in data
  }

  if (portfolioDebounceTimers.has(marketKey)) {
    clearTimeout(portfolioDebounceTimers.get(marketKey)!);
  }

  const timer = setTimeout(async () => {
    portfolioDebounceTimers.delete(marketKey);
    if (quotaState.isExhausted) return;

    try {
      const docRef = doc(db, PORTFOLIO_COLLECTION, marketKey);
      await setDoc(docRef, {
        ...data,
        id: marketKey,
        updatedAt: Date.now()
      }, { merge: true });
      lastWrittenPayloads.set(marketKey, payloadStr);
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, `${PORTFOLIO_COLLECTION}/${marketKey}`);
    }
  }, 500);

  portfolioDebounceTimers.set(marketKey, timer);
}

// --- Alerts Persistence ---

export function subscribeAlerts(callback: (alerts: any[]) => void) {
  if (quotaState.isExhausted) return () => {};

  const colRef = collection(db, ALERTS_COLLECTION);
  return onSnapshot(colRef, (snapshot) => {
    const alertsList: any[] = [];
    snapshot.forEach((docSnap) => {
      alertsList.push({ id: docSnap.id, ...docSnap.data() });
    });
    callback(alertsList);
  }, (err) => {
    handleFirestoreError(err, OperationType.GET, ALERTS_COLLECTION);
  });
}

export async function saveAlertToCloud(alert: any) {
  if (quotaState.isExhausted) return;
  try {
    const alertId = alert.id || `alert_${Date.now()}`;
    const docRef = doc(db, ALERTS_COLLECTION, alertId);
    await setDoc(docRef, {
      ...alert,
      id: alertId,
      updatedAt: Date.now()
    }, { merge: true });
  } catch (err: any) {
    handleFirestoreError(err, OperationType.WRITE, `${ALERTS_COLLECTION}/${alert.id || 'new'}`);
  }
}

export async function deleteAlertFromCloud(alertId: string) {
  if (quotaState.isExhausted) return;
  try {
    const docRef = doc(db, ALERTS_COLLECTION, alertId);
    await deleteDoc(docRef);
  } catch (err: any) {
    handleFirestoreError(err, OperationType.DELETE, `${ALERTS_COLLECTION}/${alertId}`);
  }
}
