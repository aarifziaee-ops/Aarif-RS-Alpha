import { NON_HALAL_IN_EXCLUSIONS, HALAL_US_STOCKS, PSX_KMI_30_HALAL_SYMBOLS } from './types';
import { safeFetchJson } from './api';

export type ShariahStandard = 'tasis' | 'aaoifi';

export interface ShariahMetrics {
  symbol: string;
  resolvedSymbol?: string;
  sector: string;
  industry: string;
  marketCap: number | null;
  totalDebt: number | null;
  totalCash: number | null;
  totalRevenue: number | null;
  debtRatioPct: number | null;
  cashRatioPct: number | null;
  nonHalalIncomePct: number;
  hasFinancialData: boolean;
  fetchedAt: number;
}

export interface ShariahEvaluation {
  status: 'PASS' | 'FAIL' | 'UNVERIFIED';
  standard: ShariahStandard;
  reason: string;
  debtRatioPct: number | null;
  cashRatioPct: number | null;
  nonHalalIncomePct: number | null;
}

const STORAGE_KEY = 'aarif_shariah_metrics_v1';
const STANDARD_KEY = 'aarif_shariah_standard';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const NON_PERMISSIBLE_KEYWORDS = [
  'bank',
  'banking',
  'nbfc',
  'insurance',
  'financial services',
  'credit services',
  'capital markets',
  'mortgage',
  'asset management',
  'consumer finance',
  'alcohol',
  'brewers',
  'distillers',
  'vintners',
  'wineries',
  'tobacco',
  'gambling',
  'casino',
  'resorts & casinos',
  'broadcasting',
  'entertainment',
  'movies',
  'lodging',
  'hotels',
];

const shariahMemoryCache = new Map<string, ShariahMetrics>();
let cacheHydrated = false;

function hydrateCache() {
  if (cacheHydrated || typeof window === 'undefined') return;
  cacheHydrated = true;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, ShariahMetrics>;
    const now = Date.now();
    for (const [k, v] of Object.entries(parsed)) {
      if (v && v.fetchedAt && now - v.fetchedAt < CACHE_TTL_MS) {
        shariahMemoryCache.set(k.toUpperCase(), v);
      }
    }
  } catch {
    // Ignore storage errors
  }
}

function persistCache() {
  if (typeof window === 'undefined') return;
  try {
    const obj: Record<string, ShariahMetrics> = {};
    shariahMemoryCache.forEach((v, k) => {
      obj[k] = v;
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // Ignore quota errors
  }
}

export function getSavedShariahStandard(): ShariahStandard {
  if (typeof window === 'undefined') return 'tasis';
  const val = localStorage.getItem(STANDARD_KEY);
  return val === 'aaoifi' ? 'aaoifi' : 'tasis';
}

export function saveShariahStandard(std: ShariahStandard) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STANDARD_KEY, std);
}

export function getCachedShariahMetrics(symbol: string): ShariahMetrics | undefined {
  hydrateCache();
  return shariahMemoryCache.get(symbol.trim().toUpperCase());
}

export async function prefetchShariahMetrics(
  symbols: string[],
  onBatchComplete?: () => void
): Promise<void> {
  hydrateCache();
  const now = Date.now();
  const missing = Array.from(
    new Set(
      symbols
        .map((s) => s.trim().toUpperCase())
        .filter((s) => {
          if (!s.endsWith('.NS')) return false;
          if (NON_HALAL_IN_EXCLUSIONS.has(s)) return false;
          const cached = shariahMemoryCache.get(s);
          return !cached || now - cached.fetchedAt >= CACHE_TTL_MS;
        })
    )
  );

  if (missing.length === 0) return;

  const CHUNK_SIZE = 20;
  for (let i = 0; i < missing.length; i += CHUNK_SIZE) {
    const chunk = missing.slice(i, i + CHUNK_SIZE);
    try {
      const res = await safeFetchJson<Record<string, ShariahMetrics>>('/api/shariah', {
        method: 'POST',
        body: JSON.stringify({ symbols: chunk }),
        retries: 1,
        retryDelayMs: 400,
        timeoutMs: 20000,
      });
      let updated = false;
      for (const [k, metrics] of Object.entries(res || {})) {
        if (metrics && typeof metrics.fetchedAt === 'number') {
          shariahMemoryCache.set(k.toUpperCase(), metrics);
          updated = true;
        }
      }
      if (updated) {
        persistCache();
        onBatchComplete?.();
      }
    } catch {
      // Continue silently so scanner UI remains resilient
    }
  }
}

export function isNonPermissibleBusiness(symbol: string, sector?: string, industry?: string): boolean {
  const s = symbol.trim().toUpperCase();
  if (NON_HALAL_IN_EXCLUSIONS.has(s)) return true;

  const combined = `${sector || ''} ${industry || ''}`.toLowerCase();
  if (!combined.trim()) return false;
  return NON_PERMISSIBLE_KEYWORDS.some((kw) => combined.includes(kw));
}

/**
 * Evaluates a stock under TASIS (Strict India Default) or AAOIFI Shariah standard.
 * Indian (.NS) stocks MUST have verified financial ratios — missing data returns UNVERIFIED
 * rather than falsely marking non-compliant companies as Halal.
 */
export function evaluateShariahCompliance(
  symbol?: string,
  standard: ShariahStandard = 'tasis',
  inlineSector?: string
): ShariahEvaluation {
  if (!symbol) {
    return {
      status: 'FAIL',
      standard,
      reason: 'Missing symbol',
      debtRatioPct: null,
      cashRatioPct: null,
      nonHalalIncomePct: null,
    };
  }

  const s = symbol.trim().toUpperCase();

  // PSX KMI-30 verified list
  if (s.endsWith('.KA')) {
    const pass = PSX_KMI_30_HALAL_SYMBOLS.includes(s);
    return {
      status: pass ? 'PASS' : 'FAIL',
      standard,
      reason: pass ? 'PSX KMI-30 Shariah Index Constituent' : 'Not in PSX KMI-30 Shariah Index',
      debtRatioPct: null,
      cashRatioPct: null,
      nonHalalIncomePct: null,
    };
  }

  // US verified Halal list (if not .NS or crypto)
  if (!s.endsWith('.NS')) {
    const pass = HALAL_US_STOCKS.includes(s);
    return {
      status: pass ? 'PASS' : 'FAIL',
      standard,
      reason: pass ? `${standard.toUpperCase()} US Shariah Screened` : 'Not in verified US Shariah universe',
      debtRatioPct: null,
      cashRatioPct: null,
      nonHalalIncomePct: null,
    };
  }

  // Indian NSE (.NS) strict Shariah check
  if (NON_HALAL_IN_EXCLUSIONS.has(s)) {
    return {
      status: 'FAIL',
      standard,
      reason: 'Non-permissible core business (Banking / Finance / Alcohol / Tobacco / Media / Hotels)',
      debtRatioPct: null,
      cashRatioPct: null,
      nonHalalIncomePct: null,
    };
  }

  const metrics = getCachedShariahMetrics(s);
  const sectorToCheck = metrics?.sector || inlineSector || '';
  const industryToCheck = metrics?.industry || '';

  if (isNonPermissibleBusiness(s, sectorToCheck, industryToCheck)) {
    return {
      status: 'FAIL',
      standard,
      reason: `Non-permissible sector/industry (${industryToCheck || sectorToCheck})`,
      debtRatioPct: metrics?.debtRatioPct ?? null,
      cashRatioPct: metrics?.cashRatioPct ?? null,
      nonHalalIncomePct: metrics?.nonHalalIncomePct ?? null,
    };
  }

  if (!metrics || !metrics.hasFinancialData || metrics.debtRatioPct === null || metrics.cashRatioPct === null) {
    return {
      status: 'UNVERIFIED',
      standard,
      reason: 'Balance sheet ratios unavailable or still screening',
      debtRatioPct: metrics?.debtRatioPct ?? null,
      cashRatioPct: metrics?.cashRatioPct ?? null,
      nonHalalIncomePct: metrics?.nonHalalIncomePct ?? null,
    };
  }

  const maxDebtPct = standard === 'tasis' ? 25 : 30;
  const maxCashPct = standard === 'tasis' ? 25 : 30;
  const maxInterestIncomePct = standard === 'tasis' ? 3 : 5;

  const failReasons: string[] = [];
  if (metrics.debtRatioPct >= maxDebtPct) {
    failReasons.push(`Debt/MCap ${metrics.debtRatioPct}% ≥ ${maxDebtPct}%`);
  }
  if (metrics.cashRatioPct >= maxCashPct) {
    failReasons.push(`Cash/MCap ${metrics.cashRatioPct}% ≥ ${maxCashPct}%`);
  }
  if (metrics.nonHalalIncomePct >= maxInterestIncomePct) {
    failReasons.push(`Non-Halal Inc ${metrics.nonHalalIncomePct}% ≥ ${maxInterestIncomePct}%`);
  }

  if (failReasons.length > 0) {
    return {
      status: 'FAIL',
      standard,
      reason: `${standard.toUpperCase()} Fail: ${failReasons.join(', ')}`,
      debtRatioPct: metrics.debtRatioPct,
      cashRatioPct: metrics.cashRatioPct,
      nonHalalIncomePct: metrics.nonHalalIncomePct,
    };
  }

  return {
    status: 'PASS',
    standard,
    reason: `${standard.toUpperCase()} Pass · Debt ${metrics.debtRatioPct}% · Cash ${metrics.cashRatioPct}% · Int. Inc ${metrics.nonHalalIncomePct}%`,
    debtRatioPct: metrics.debtRatioPct,
    cashRatioPct: metrics.cashRatioPct,
    nonHalalIncomePct: metrics.nonHalalIncomePct,
  };
}
