import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export const ADMIN_EMAILS = ['aarifwaghoo@gmail.com', 'aarifziaee@gmail.com'];

export const DEFAULT_APP_SETTINGS: AppSettings = {
  psxEnabledForUsers: false,
  whatsappNumber: '919619048121',
  supportEmail: 'aarifwaghoo@gmail.com',
};

export type PlanId = 'trial' | 'india_pro' | 'global_all';
export type UserStatus = 'trial' | 'active' | 'expired' | 'blocked';
export type MarketScope = 'IN' | 'US' | 'CRYPTO' | 'PSX';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  status: UserStatus;
  plan: PlanId;
  allowedMarkets: MarketScope[];
  trialStartedAt: Timestamp | null;
  trialEndsAt: Timestamp | null;
  subscriptionEndsAt?: Timestamp | null;
  disclaimerAccepted: boolean;
  disclaimerAcceptedAt?: Timestamp | null;
  referralCode: string;
  referredBy: string;
  referralBonusDays: number;
  aiUsageDate: string;
  aiUsageCount: number;
  notes?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Coupon {
  code: string;
  type: 'percent' | 'flat';
  value: number;
  applicablePlan: 'all' | 'india_pro' | 'global_all';
  active: boolean;
  maxUses: number;
  usedCount: number;
  description: string;
  expiresAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AppSettings {
  psxEnabledForUsers: boolean;
  whatsappNumber: string;
  supportEmail: string;
  updatedAt?: Timestamp | null;
}

export const PRICING_PLANS = {
  india_pro: {
    id: 'india_pro' as const,
    name: 'India Pro',
    audience: 'For NSE India & Halal equity traders',
    markets: ['IN'] as MarketScope[],
    marketLabel: 'India (NSE + Small/Micro + IN Halal)',
    monthly: 999,
    quarterly: 2699,
    yearly: 8999,
    features: [
      'NSE Nifty 500 + Small/Microcap Scanners',
      'TASIS & AAOIFI Real Shariah Screener',
      'Top Buy & Multi-Strategy Confluence Engine',
      'Sector Momentum (RRG) & Sector Profit Picks',
      '10-Year Strategy Backtester + TradingView Export',
      'AI Fundamental, Technical & Quant Reports',
    ],
  },
  global_all: {
    id: 'global_all' as const,
    name: 'Global All-Access',
    audience: 'For multi-market India, US & Crypto traders',
    markets: ['IN', 'US', 'CRYPTO'] as MarketScope[],
    marketLabel: 'India + US Stocks (S&P 500) + Crypto',
    monthly: 1499,
    quarterly: 3999,
    yearly: 12999,
    features: [
      'Everything in India Pro Included',
      'US S&P 500 & US Halal Market Scanner',
      '24/7 Crypto RS & Breakout Scanner',
      'Multi-Market Sector Rotation & Profit Picks',
      'Separate India & US Paper Portfolios',
      'Priority AI F/A, T/A & Q/A Daily Quota',
    ],
  },
};

export function isAdminEmail(email?: string | null, emailVerified?: boolean | null): boolean {
  if (!email || emailVerified === false) return false;
  return ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

export function generateReferralCode(user: User): string {
  const prefixRaw = (user.displayName || user.email?.split('@')[0] || 'ALPHA')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 5);
  const suffix = user.uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4);
  return `${prefixRaw || 'AARIF'}-${suffix || '2026'}`;
}

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function timestampToMs(ts?: Timestamp | number | null): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof (ts as Timestamp).toMillis === 'function') return (ts as Timestamp).toMillis();
  return 0;
}

export interface AccessEvaluation {
  isAdmin: boolean;
  hasAccess: boolean;
  isBlocked: boolean;
  isTrial: boolean;
  isPaid: boolean;
  effectiveExpiryMs: number;
  daysRemaining: number;
  hoursRemaining: number;
  isExpiringSoon: boolean;
  allowedMarkets: MarketScope[];
  psxVisible: boolean;
  dailyAiLimit: number;
  dailyAiUsed: number;
}

export function evaluateUserAccess(
  user: User | null,
  profile: UserProfile | null,
  appSettings: AppSettings
): AccessEvaluation {
  const admin = isAdminEmail(user?.email, user?.emailVerified);
  const psxVisible = admin || Boolean(appSettings.psxEnabledForUsers);

  if (!user || !profile) {
    return {
      isAdmin: admin,
      hasAccess: admin,
      isBlocked: false,
      isTrial: false,
      isPaid: false,
      effectiveExpiryMs: 0,
      daysRemaining: 0,
      hoursRemaining: 0,
      isExpiringSoon: false,
      allowedMarkets: admin ? ['IN', 'US', 'CRYPTO', 'PSX'] : [],
      psxVisible,
      dailyAiLimit: admin ? 999 : 0,
      dailyAiUsed: 0,
    };
  }

  if (admin) {
    return {
      isAdmin: true,
      hasAccess: true,
      isBlocked: false,
      isTrial: false,
      isPaid: true,
      effectiveExpiryMs: Date.now() + 3650 * 24 * 60 * 60 * 1000,
      daysRemaining: 3650,
      hoursRemaining: 3650 * 24,
      isExpiringSoon: false,
      allowedMarkets: ['IN', 'US', 'CRYPTO', 'PSX'],
      psxVisible: true,
      dailyAiLimit: 999,
      dailyAiUsed: 0,
    };
  }

  const isBlocked = profile.status === 'blocked';
  const trialStartMs = timestampToMs(profile.trialStartedAt);
  const trialEndsMs = timestampToMs(profile.trialEndsAt);
  const serverCappedTrialEndMs = trialStartMs
    ? Math.min(trialEndsMs || trialStartMs + 7 * 86400000, trialStartMs + 7 * 86400000 + 3600000)
    : trialEndsMs;

  const bonusMs = (profile.referralBonusDays || 0) * 86400000;
  const subEndMs = timestampToMs(profile.subscriptionEndsAt);
  const effectiveExpiryMs = Math.max(serverCappedTrialEndMs + bonusMs, subEndMs);

  const now = Date.now();
  const msRemaining = Math.max(0, effectiveExpiryMs - now);
  const daysRemaining = Math.ceil(msRemaining / 86400000);
  const hoursRemaining = Math.ceil(msRemaining / 3600000);

  const hasAccess =
    !isBlocked &&
    profile.status !== 'expired' &&
    effectiveExpiryMs > now;

  const isPaid = hasAccess && profile.status === 'active' && subEndMs > now;
  const isTrial = hasAccess && !isPaid;
  const isExpiringSoon = hasAccess && daysRemaining <= 3;

  const baseMarkets: MarketScope[] =
    profile.plan === 'india_pro' && isPaid
      ? ['IN']
      : Array.isArray(profile.allowedMarkets) && profile.allowedMarkets.length > 0
        ? profile.allowedMarkets
        : ['IN', 'US', 'CRYPTO'];

  const filteredMarkets = baseMarkets.filter((m) => m !== 'PSX' || psxVisible);
  const today = getTodayIsoDate();
  const dailyAiUsed = profile.aiUsageDate === today ? profile.aiUsageCount || 0 : 0;
  const dailyAiLimit = isPaid ? (profile.plan === 'global_all' ? 15 : 10) : 3;

  return {
    isAdmin: false,
    hasAccess,
    isBlocked,
    isTrial,
    isPaid,
    effectiveExpiryMs,
    daysRemaining,
    hoursRemaining,
    isExpiringSoon,
    allowedMarkets: filteredMarkets,
    psxVisible,
    dailyAiLimit,
    dailyAiUsed,
  };
}

export function isMarketAllowedForUser(marketKey: string, access: AccessEvaluation): boolean {
  if (access.isAdmin) return true;
  if (!access.hasAccess) return false;

  if (marketKey === 'psx' || marketKey === 'halal_psx') {
    return access.psxVisible && access.allowedMarkets.includes('PSX');
  }
  if (marketKey === 'us_stocks' || marketKey === 'halal_us') {
    return access.allowedMarkets.includes('US');
  }
  if (marketKey === 'crypto') {
    return access.allowedMarkets.includes('CRYPTO');
  }
  // stocks, in_smallmicro, halal_in, sectors, sector_constituents
  return access.allowedMarkets.includes('IN');
}

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const docRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) return;

    const nowMs = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const newProfile = {
      uid: user.uid,
      email: (user.email || '').trim().toLowerCase().slice(0, 254),
      displayName: (user.displayName || user.email?.split('@')[0] || 'Trader').trim().slice(0, 120),
      status: 'trial',
      plan: 'trial',
      allowedMarkets: ['IN', 'US', 'CRYPTO'],
      trialStartedAt: serverTimestamp(),
      trialEndsAt: Timestamp.fromMillis(nowMs + sevenDaysMs),
      subscriptionEndsAt: null,
      disclaimerAccepted: false,
      disclaimerAcceptedAt: null,
      referralCode: generateReferralCode(user),
      referredBy: '',
      referralBonusDays: 0,
      aiUsageDate: getTodayIsoDate(),
      aiUsageCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(docRef, newProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeUserProfile(
  uid: string,
  callback: (profile: UserProfile | null) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      callback(snap.exists() ? (snap.data() as UserProfile) : null);
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, path);
      if (onError) onError(err);
    }
  );
}

export function subscribeAppSettings(callback: (settings: AppSettings) => void): () => void {
  const path = 'app_settings/public';
  return onSnapshot(
    doc(db, 'app_settings', 'public'),
    (snap) => {
      if (snap.exists()) {
        const d = snap.data() as AppSettings;
        callback({
          psxEnabledForUsers: Boolean(d.psxEnabledForUsers),
          whatsappNumber: d.whatsappNumber || DEFAULT_APP_SETTINGS.whatsappNumber,
          supportEmail: d.supportEmail || DEFAULT_APP_SETTINGS.supportEmail,
          updatedAt: d.updatedAt,
        });
      } else {
        callback(DEFAULT_APP_SETTINGS);
      }
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, path);
      callback(DEFAULT_APP_SETTINGS);
    }
  );
}

export async function acceptDisclaimer(uid: string, referredByInput = ''): Promise<void> {
  const path = `users/${uid}`;
  const cleanRef = referredByInput.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
  try {
    await updateDoc(doc(db, 'users', uid), {
      disclaimerAccepted: true,
      disclaimerAcceptedAt: serverTimestamp(),
      ...(cleanRef ? { referredBy: cleanRef } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path, true);
  }
}

export async function recordAiUsage(uid: string, profile: UserProfile): Promise<void> {
  const path = `users/${uid}`;
  const today = getTodayIsoDate();
  const nextCount = profile.aiUsageDate === today ? (profile.aiUsageCount || 0) + 1 : 1;
  try {
    await updateDoc(doc(db, 'users', uid), {
      aiUsageDate: today,
      aiUsageCount: nextCount,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function validateCoupon(
  rawCode: string,
  targetPlan: 'india_pro' | 'global_all'
): Promise<{ valid: boolean; coupon?: Coupon; error?: string }> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!code || code.length < 3) {
    return { valid: false, error: 'Enter a valid coupon code (minimum 3 characters).' };
  }
  const path = `coupons/${code}`;
  try {
    const snap = await getDoc(doc(db, 'coupons', code));
    if (!snap.exists()) {
      return { valid: false, error: 'Coupon code not found.' };
    }
    const coupon = snap.data() as Coupon;
    if (!coupon.active) {
      return { valid: false, error: 'This coupon code is currently inactive.' };
    }
    if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) {
      return { valid: false, error: 'This coupon has reached its maximum usage limit.' };
    }
    if (coupon.expiresAt && timestampToMs(coupon.expiresAt) < Date.now()) {
      return { valid: false, error: 'This coupon code has expired.' };
    }
    if (coupon.applicablePlan !== 'all' && coupon.applicablePlan !== targetPlan) {
      return {
        valid: false,
        error: `This coupon is valid only for ${coupon.applicablePlan === 'india_pro' ? 'India Pro' : 'Global All-Access'}.`,
      };
    }
    return { valid: true, coupon };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
    return { valid: false, error: 'Unable to verify coupon right now.' };
  }
}

export function computeDiscountedPrice(basePrice: number, coupon: Coupon | null): number {
  if (!coupon) return basePrice;
  if (coupon.type === 'percent') {
    const pct = Math.min(100, Math.max(0, coupon.value));
    return Math.max(0, Math.round(basePrice * (1 - pct / 100)));
  }
  return Math.max(0, Math.round(basePrice - coupon.value));
}

// --- Admin Operations ---

export function subscribeAllUsers(callback: (users: UserProfile[]) => void): () => void {
  const path = 'users';
  const q = query(collection(db, 'users'), limit(250));
  return onSnapshot(
    q,
    (snap) => {
      const list: UserProfile[] = [];
      snap.forEach((d) => list.push(d.data() as UserProfile));
      list.sort((a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt));
      callback(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function adminActivatePlan(
  targetUser: UserProfile,
  plan: 'india_pro' | 'global_all',
  daysToAdd: number,
  options?: { allowPsx?: boolean; notes?: string }
): Promise<void> {
  const path = `users/${targetUser.uid}`;
  const currentEndMs = Math.max(Date.now(), timestampToMs(targetUser.subscriptionEndsAt));
  const nextEndMs = currentEndMs + daysToAdd * 86400000;
  const baseMarkets: MarketScope[] =
    plan === 'india_pro' ? ['IN'] : ['IN', 'US', 'CRYPTO'];
  if (options?.allowPsx) baseMarkets.push('PSX');

  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      status: 'active',
      plan,
      allowedMarkets: baseMarkets,
      subscriptionEndsAt: Timestamp.fromMillis(nextEndMs),
      ...(options?.notes !== undefined ? { notes: options.notes.slice(0, 500) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path, true);
  }
}

export async function adminGrantReferralBonusDays(
  targetUser: UserProfile,
  extraDays: number
): Promise<void> {
  const path = `users/${targetUser.uid}`;
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      referralBonusDays: (targetUser.referralBonusDays || 0) + extraDays,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path, true);
  }
}

export async function adminSetUserStatus(
  targetUid: string,
  status: UserStatus
): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      status,
      ...(status === 'expired' ? { subscriptionEndsAt: Timestamp.fromMillis(Date.now() - 1000) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path, true);
  }
}

export function subscribeAllCoupons(callback: (coupons: Coupon[]) => void): () => void {
  const path = 'coupons';
  const q = query(collection(db, 'coupons'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list: Coupon[] = [];
      snap.forEach((d) => list.push(d.data() as Coupon));
      callback(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function adminSaveCoupon(coupon: {
  code: string;
  type: 'percent' | 'flat';
  value: number;
  applicablePlan: 'all' | 'india_pro' | 'global_all';
  active: boolean;
  maxUses: number;
  usedCount?: number;
  description: string;
  expiresAt?: Timestamp | null;
  isNew?: boolean;
}): Promise<void> {
  const cleanCode = coupon.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
  const path = `coupons/${cleanCode}`;
  try {
    const ref = doc(db, 'coupons', cleanCode);
    if (coupon.isNew) {
      await setDoc(ref, {
        code: cleanCode,
        type: coupon.type,
        value: coupon.value,
        applicablePlan: coupon.applicablePlan,
        active: coupon.active,
        maxUses: coupon.maxUses,
        usedCount: coupon.usedCount ?? 0,
        description: coupon.description.slice(0, 160),
        expiresAt: coupon.expiresAt ?? null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        type: coupon.type,
        value: coupon.value,
        applicablePlan: coupon.applicablePlan,
        active: coupon.active,
        maxUses: coupon.maxUses,
        usedCount: coupon.usedCount ?? 0,
        description: coupon.description.slice(0, 160),
        expiresAt: coupon.expiresAt ?? null,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path, true);
  }
}

export async function adminDeleteCoupon(code: string): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  const path = `coupons/${cleanCode}`;
  try {
    await deleteDoc(doc(db, 'coupons', cleanCode));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path, true);
  }
}

export async function adminSaveAppSettings(settings: AppSettings): Promise<void> {
  const path = 'app_settings/public';
  try {
    await setDoc(doc(db, 'app_settings', 'public'), {
      psxEnabledForUsers: Boolean(settings.psxEnabledForUsers),
      whatsappNumber: settings.whatsappNumber.trim().slice(0, 24),
      supportEmail: settings.supportEmail.trim().slice(0, 160),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path, true);
  }
}
