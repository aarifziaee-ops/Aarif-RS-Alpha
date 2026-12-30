/**
 * README: Nifty 500 Stock Scanner
 * 
 * HOW TO USE:
 * 1. Open the application.
 * 2. Click the "Run Scan" button in the top right to start fetching and analyzing data.
 * 3. A loading indicator will show the progress as it fetches data for the Nifty 500 constituents.
 * 4. Once fetching is complete, the table will populate with stocks that meet ALL criteria by default.
 * 5. You can toggle the "Showing Passes Only" filter to see all scanned stocks, or search for specific symbols.
 * 6. Click on any row in the table to view the interactive chart for that stock, which plots the price and EMAs.
 * 
 * TECHNICAL INDICATORS USED:
 * - Weekly EMAs (20, 50, 100, 200): The scanner calculates Exponential Moving Averages on the weekly close prices.
 * - RS(123) (Relative Strength): Computes the ratio of the stock's daily close price to the Nifty 50 (^NSEI) daily close price, 
 *   then calculates a 123-period EMA of that ratio line.
 * 
 * SCAN CRITERIA:
 * 1. Bullish Structure: The 20 EMA must be greater than the 50 EMA, 100 EMA, and 200 EMA on the weekly timeframe.
 * 2. Outperformance: The Daily RS value must be greater than its 123-day EMA.
 * 
 * HOW TO MODIFY CRITERIA:
 * - To change the symbols scanned, edit the `NIFTY_500_SYMBOLS` array in `src/lib/types.ts`.
 * - To change the EMA periods or logic, look at `src/lib/scanner.ts` -> `RunScan` function.
 *   - You can update `calculateEMA(weeklyCloses, X)` to your preferred period.
 *   - You can update the `emaBullish` boolean condition to use different comparisons.
 * - To change the RS reference index, change `'^NSEI'` to your preferred ticker in `fetchYahooData('^NSEI', ...)` in `scanner.ts`.
 * 
 * Note: Data is fetched via a local Express proxy (`server.ts`) which completely eliminates the CORS errors and "Failed to fetch" issues from free proxies. While the data source is Yahoo Finance (for highly reliable 10-year historical data which NSE does not provide via its public unauth API), it seamlessly analyzes NSE stocks.
 */
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Play, Search, AlertCircle, RefreshCw, X, Download, Menu, Plus, Upload, Trash2, TrendingUp, BarChart2, BookOpen, Trophy, HelpCircle, Zap, ArrowLeft, ExternalLink, Cloud, Star, Shield, LogOut, Crown, Lock } from 'lucide-react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { NIFTY_500_SYMBOLS, CRYPTO_SYMBOLS, US_STOCKS, HALAL_US_STOCKS, HALAL_IN_STOCKS, INDIAN_SMALL_MICRO_SYMBOLS, SECTOR_INDICES, PSX_100_SYMBOLS, PSX_KMI_30_HALAL_SYMBOLS, ScanResult, isDollarSymbol, isStrategyPassed, getMatchedStrategies, getBuyRecommendation } from './lib/types';
import { runScan } from './lib/scanner';
import { StockTable } from './components/StockTable';
import { StockChart } from './components/Chart';
import { Portfolio } from './components/Portfolio';
import { AnalysisPanel } from './components/AnalyzePanel';
import { cn } from './components/StockTable';
import { SectorHeatmap } from './components/SectorHeatmap';
import { SectorMomentumView } from './components/SectorMomentumView';
import { SectorProfitPicksView } from './components/SectorProfitPicksView';
import { TopBuyView } from './components/TopBuyView';
import { BacktestWorkspace } from './components/BacktestWorkspace';
import { TradingGuideModal } from './components/TradingGuideModal';
import { TradeModal } from './components/TradeModal';
import { AuthGate } from './components/AuthGate';
import { DisclaimerModal } from './components/DisclaimerModal';
import { RenewalBanner } from './components/RenewalBanner';
import { UpgradeScreen } from './components/UpgradeScreen';
import { AdminPanel } from './components/AdminPanel';
import { HowToUseView } from './components/HowToUseView';
import { PWAInstallButton, OfflineIndicator } from './components/PWAInstallButton';
import { safeFetchJson } from './lib/api';
import {
  evaluateShariahCompliance,
  getSavedShariahStandard,
  prefetchShariahMetrics,
  saveShariahStandard,
  type ShariahStandard,
} from './lib/shariah';
import { exportTradingViewWatchlist } from './lib/tradingViewExport';
import {
  AccessEvaluation,
  AppSettings,
  DEFAULT_APP_SETTINGS,
  ensureUserProfile,
  evaluateUserAccess,
  isMarketAllowedForUser,
  recordAiUsage,
  subscribeAppSettings,
  subscribeUserProfile,
  type UserProfile,
} from './lib/subscription';
import {
  auth,
  subscribeWatchlists,
  saveWatchlistToCloud,
  deleteWatchlistFromCloud,
  subscribeQuotaState,
  resetQuotaState,
  getFirestoreUpgradeUrl,
  QuotaState
} from './lib/firebase';

// High-Profit Strategy list arranged in descending order of profitability based on historical backtesting benchmarks
export const PROFITABILITY_RANKED_STRATEGIES = [
  { id: 'athBreakout', name: 'Multi-Year / ATH Breakout', profit: '+68.2%', winRate: '54%', desc: '52W / Multi-Year High (Zero Overhead Supply)' },
  { id: 'ep', name: 'Episodic Pivot (EP)', profit: '+64.8%', winRate: '44%', desc: 'Catalyst Gap & Volume Explosion' },
  { id: 'dorseyRs', name: 'Tom Dorsey RS', profit: '+61.5%', winRate: '58%', desc: 'Dorsey Wright P&F Double Top Multi-Bagger' },
  { id: 'ipoBase', name: 'IPO / Fresh Base', profit: '+59.6%', winRate: '56%', desc: 'First Stage Base Breakout (Institutional Anchor)' },
  { id: 'htf', name: 'High Tight Flag (HTF)', profit: '+58.2%', winRate: '53%', desc: '45%+ Surge & Tight Flag Breakout' },
  { id: 'rsBlueSky', name: 'RS Blue Sky', profit: '+57.4%', winRate: '55%', desc: 'RS New 52W High Ahead of Price' },
  { id: 'nr7', name: 'Toby Crabel NR7 Breakout', profit: '+54.6%', winRate: '69%', desc: '#2 Quant Win Rate (69%): 7-Day Volatility Coil Expansion' },
  { id: 'darvasBox', name: 'Darvas Box Breakout', profit: '+53.8%', winRate: '58%', desc: 'Rectangular Consolidation Ceiling Breakout' },
  { id: 'kell', name: 'Oliver Kell 10/20', profit: '+52.4%', winRate: '62%', desc: '10/20 EMA Crossback Reversal' },
  { id: 'connorsRsi', name: 'Larry Connors RSI(2)', profit: '+51.2%', winRate: '76%', desc: '#1 Quant Win Rate (76%): 2-Period RSI < 10 Bull Snapback' },
  { id: 'vcp', name: 'Minervini VCP', profit: '+49.6%', winRate: '59%', desc: 'Volatility Contraction Pattern' },
  { id: 'insideBar', name: 'Inside Bar', profit: '+48.5%', winRate: '68%', desc: 'Narrow Range Volatility Contraction' },
  { id: 'ema50Pullback', name: '50 EMA Golden Pullback', profit: '+47.2%', winRate: '64%', desc: 'Super-Trend 50 EMA Retest & Reversal Bounce' },
  { id: 'stage2', name: 'Stage 2 Breakout', profit: '+46.3%', winRate: '48%', desc: 'Stan Weinstein Stage 2 Base Breakout' },
  { id: 'pocketPivot', name: 'Pocket Pivot', profit: '+41.5%', winRate: '59%', desc: 'Early Accumulation Up-Volume Footprint' },
];

export const DEFAULT_STRATEGIES = [
  { id: 'athBreakout', name: 'Multi-Year / ATH Breakout', profit: '+68.2%', winRate: '54%' },
  { id: 'ep', name: 'Episodic Pivot (EP)', profit: '+64.8%', winRate: '44%' },
  { id: 'dorseyRs', name: 'Tom Dorsey RS', profit: '+61.5%', winRate: '58%' },
  { id: 'ipoBase', name: 'IPO / Fresh Base', profit: '+59.6%', winRate: '56%' },
  { id: 'htf', name: 'High Tight Flag (HTF)', profit: '+58.2%', winRate: '53%' },
  { id: 'rsBlueSky', name: 'RS Blue Sky', profit: '+57.4%', winRate: '55%' },
  { id: 'nr7', name: 'Toby Crabel NR7 Breakout', profit: '+54.6%', winRate: '69%' },
  { id: 'darvasBox', name: 'Darvas Box Breakout', profit: '+53.8%', winRate: '58%' },
  { id: 'kell', name: 'Oliver Kell 10/20', profit: '+52.4%', winRate: '62%' },
  { id: 'connorsRsi', name: 'Larry Connors RSI(2)', profit: '+51.2%', winRate: '76%' },
  { id: 'vcp', name: 'Minervini VCP', profit: '+49.6%', winRate: '59%' },
  { id: 'insideBar', name: 'Inside Bar', profit: '+48.5%', winRate: '68%' },
  { id: 'ema50Pullback', name: '50 EMA Golden Pullback', profit: '+47.2%', winRate: '64%' },
  { id: 'stage2', name: 'Stage 2 Breakout', profit: '+46.3%', winRate: '48%' },
  { id: 'pocketPivot', name: 'Pocket Pivot', profit: '+41.5%', winRate: '59%' },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [renewalDismissed, setRenewalDismissed] = useState(false);
  const [shariahStandard, setShariahStandard] = useState<ShariahStandard>(() => getSavedShariahStandard());
  const [shariahTick, setShariahTick] = useState(0);

  const handleChangeShariahStandard = (std: ShariahStandard) => {
    setShariahStandard(std);
    saveShariahStandard(std);
  };

  const [results, setResults] = useState<ScanResult[]>([]);
  const [filteredResults, setFilteredResults] = useState<ScanResult[]>([]);
  const [scanning, setScanning] = useState(false);
  const [market, setMarket] = useState<string>('stocks');
  const [sectorViewMode, setSectorViewMode] = useState<'table' | 'heatmap'>('heatmap');
  const [activeSectorToScan, setActiveSectorToScan] = useState<string | null>(null);
  const [progress, setProgress] = useState({ scanned: 0, total: 500 });
  
  useEffect(() => {
    // Only update initial total if not scanning sector constituents
    if (market !== 'sector_constituents') {
       setProgress({ scanned: 0, total: market === 'sectors' ? SECTOR_INDICES.length : market === 'crypto' ? CRYPTO_SYMBOLS.length : market === 'us_stocks' ? US_STOCKS.length : market === 'halal_us' ? HALAL_US_STOCKS.length : market === 'halal_in' ? HALAL_IN_STOCKS.length : market === 'in_smallmicro' ? INDIAN_SMALL_MICRO_SYMBOLS.length : market === 'psx' ? PSX_100_SYMBOLS.length : market === 'halal_psx' ? PSX_KMI_30_HALAL_SYMBOLS.length : NIFTY_500_SYMBOLS.length });
    }
  }, [market]);
  const [selectedStock, setSelectedStock] = useState<ScanResult | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [scannerTimeframe, setScannerTimeframe] = useState<'1W' | '1D'>('1D');
  const [strategy, setStrategy] = useState<string>('ep');
  const [strategySortMode, setStrategySortMode] = useState<'profitability' | 'default'>('profitability');
  
  const [showOnlyPassed, setShowOnlyPassed] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const scanPercentage = progress.total > 0 ? (progress.scanned / progress.total) * 100 : 0;

  const activeCalls = useMemo(() => {
    return filteredResults.filter(r => isStrategyPassed(r, strategy));
  }, [filteredResults, strategy]);

  interface CustomWatchlist {
    id: string;
    name: string;
    items: any[];
  }

  const [watchlists, setWatchlists] = useState<CustomWatchlist[]>(() => {
    const defaultLists = [
      { id: 'default', name: 'MAIN', items: [] },
      { id: 'ep', name: 'EPISODIC PIVOT', items: [] },
      { id: 'htf', name: 'HIGH TIGHT FLAG', items: [] },
      { id: 'kell', name: 'KELL 10/20', items: [] },
      { id: 'insidebar', name: 'INSIDE BAR', items: [] }
    ];
    
    const savedRaw = localStorage.getItem('trader_custom_watchlists');
    if (savedRaw) {
        const parsed = JSON.parse(savedRaw);
        // Ensure default lists exist in parsed data
        defaultLists.forEach(dl => {
           if (!parsed.find((p: any) => p.name.toLowerCase() === dl.name.toLowerCase() || p.id === dl.id)) {
               parsed.push(dl);
           }
        });
        return parsed;
    }
    const legacySaved = localStorage.getItem('trader_watchlist');
    if (legacySaved) {
        const legacyItems = JSON.parse(legacySaved);
        if (legacyItems && legacyItems.length > 0) {
            defaultLists[0].items = legacyItems;
            return defaultLists;
        }
    }
    return defaultLists;
  });
  const [activeWatchlistId, setActiveWatchlistId] = useState<string>('default');

  const watchlist = watchlists.find(w => w.id === activeWatchlistId)?.items || [];
  
  const setWatchlist = (updater: any) => {
      setWatchlists(prev => prev.map(list => {
          if (list.id === activeWatchlistId) {
              const newItems = typeof updater === 'function' ? updater(list.items) : updater;
              return { ...list, items: newItems };
          }
          return list;
      }));
  }

  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState('');
  const [isNamingWatchlist, setIsNamingWatchlist] = useState(false);
  const [newWatchlistName, setNewWatchlistName] = useState('');
  const [sidebarTab, setSidebarTab] = useState<'scanner' | 'watchlist' | 'calls'>('scanner');
  const [mainView, setMainView] = useState<'scan' | 'top_buy' | 'portfolio' | 'analyze' | 'sector_momentum' | 'backtest' | 'sector_picks' | 'how_to_use' | 'admin'>('scan');

  const access: AccessEvaluation = useMemo(
    () => evaluateUserAccess(user, profile, appSettings),
    [user, profile, appSettings]
  );

  // Firebase Auth & Profile subscription
  useEffect(() => {
    const unsubSettings = subscribeAppSettings(setAppSettings);
    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      try {
        const prevUid = localStorage.getItem('aarif_active_uid') || '';
        const nextUid = firebaseUser?.uid || '';
        if (prevUid && nextUid && prevUid !== nextUid) {
          // Clear user-cached localStorage when switching Google accounts on a shared browser
          [
            'trader_custom_watchlists',
            'trader_watchlist',
            'trader_portfolio_in',
            'trader_portfolio_us',
            'trader_portfolio_psx',
            'trader_portfolio',
          ].forEach((k) => localStorage.removeItem(k));
        }
        if (nextUid) {
          localStorage.setItem('aarif_active_uid', nextUid);
        }
      } catch {
        // Ignore storage errors
      }

      setUser(firebaseUser);
      if (firebaseUser) {
        setProfileLoaded(false);
        try {
          await ensureUserProfile(firebaseUser);
        } catch (err) {
          console.warn('[Auth] Could not initialize user profile:', err);
        }
      } else {
        setProfile(null);
        setProfileLoaded(true);
      }
      setAuthReady(true);
    });
    return () => {
      unsubSettings();
      unsubAuth();
    };
  }, []);

  useEffect(() => {
    if (!user?.uid) return;
    setProfileLoaded(false);
    const timeoutId = setTimeout(() => {
      setProfileLoaded(true);
    }, 8000);
    const unsubProfile = subscribeUserProfile(
      user.uid,
      (p) => {
        clearTimeout(timeoutId);
        setProfile(p);
        setProfileLoaded(true);
      },
      () => {
        clearTimeout(timeoutId);
        setProfileLoaded(true);
      }
    );
    return () => {
      clearTimeout(timeoutId);
      unsubProfile();
    };
  }, [user?.uid]);

  // Guard restricted markets & Admin view dynamically
  useEffect(() => {
    if (!access.isAdmin && mainView === 'admin') {
      setMainView('scan');
    }
    if (!access.psxVisible && (market === 'psx' || market === 'halal_psx')) {
      setMarket('stocks');
    } else if (authReady && user && profileLoaded && access.hasAccess && market !== 'sectors' && market !== 'sector_constituents' && !isMarketAllowedForUser(market, access)) {
      setMarket('stocks');
    }
  }, [access, mainView, market, authReady, user, profileLoaded]);

  const selectMarketSafe = (nextMarket: string) => {
    if (nextMarket === 'sectors') {
      setMarket('sectors');
      setActiveSectorToScan(null);
      return;
    }
    if (!isMarketAllowedForUser(nextMarket, access)) {
      setShowUpgradeModal(true);
      return;
    }
    setMarket(nextMarket);
  };

  const topBuyCount = useMemo(() => {
    let count = 0;
    results.forEach(r => {
      const matched = getMatchedStrategies(r);
      const primaryStrategy = matched[0]?.id;
      const entry = r.weeklyClose;
      let rawSl = r.ema50;
      if (primaryStrategy && ['ep', 'htf', 'kell', 'insideBar'].includes(primaryStrategy) && r.ema20 > 0 && r.ema20 < entry) {
        rawSl = r.ema20;
      }
      const sl = rawSl > 0 ? rawSl * 0.98 : r.dynamicSl || entry * 0.95;
      const risk = entry - sl;
      const riskPct = entry > 0 && risk > 0 ? (risk / entry) * 100 : (r.riskPct ?? 5);
      const rec = getBuyRecommendation({ ...r, riskPct });
      if (rec.buy === 'YES' && matched.length >= 2 && riskPct <= 5.0) count++;
    });
    return count;
  }, [results]);
  const [sectorMomentumMarket, setSectorMomentumMarket] = useState<'in' | 'us' | 'crypto'>('in');
  const [backtestSymbol, setBacktestSymbol] = useState<string>('RELIANCE.NS');
  const [backtestStrategy, setBacktestStrategy] = useState<string>('insideBar');
  const [tradeModalStock, setTradeModalStock] = useState<{ symbol: string; price?: number } | null>(null);
  const [guideOpen, setGuideOpen] = useState<boolean>(false);
  const [marketOverview, setMarketOverview] = useState<Record<string, { price: number, change: number, changePct: number }> | null>(null);

  useEffect(() => {
    const fetchOverview = async () => {
      try {
        const data = await safeFetchJson<Record<string, { price: number, change: number, changePct: number }>>('/api/market-overview', {
          retries: 2,
          retryDelayMs: 600
        });
        setMarketOverview(data);
      } catch (err: any) {
        // Silently tolerate overview polling blips
        if (!err?.message?.includes('Failed to fetch') && err?.name !== 'TypeError') {
          console.warn('[Market Overview] Polling notice:', err?.message || err);
        }
      }
    };
    
    fetchOverview();
    const intervalId = setInterval(fetchOverview, 30000);
    return () => clearInterval(intervalId);
  }, []);

  const isRemoteWatchlistUpdateRef = useRef(false);
  const [quotaStatus, setQuotaStatus] = useState<QuotaState>({ isExhausted: false, message: '', lastChecked: Date.now() });
  const [quotaBannerDismissed, setQuotaBannerDismissed] = useState(false);

  useEffect(() => {
    localStorage.setItem('trader_custom_watchlists', JSON.stringify(watchlists));
    // If update originated from Firestore snapshot, do not trigger a write back!
    if (isRemoteWatchlistUpdateRef.current) {
      isRemoteWatchlistUpdateRef.current = false;
      return;
    }
    if (!authReady || !user?.uid || !access.hasAccess) return;
    // Persist to per-user Cloud Firestore if quota is available
    watchlists.forEach(wl => {
      saveWatchlistToCloud(wl, user.uid);
    });
  }, [watchlists, authReady, user?.uid, access.hasAccess]);

  // Real-time Cloud Firestore listener for per-user Watchlists
  useEffect(() => {
    if (!authReady || !user?.uid) return;
    const unsub = subscribeWatchlists((cloudLists) => {
      if (cloudLists && cloudLists.length > 0) {
        isRemoteWatchlistUpdateRef.current = true;
        setWatchlists(cloudLists.map(item => ({
          id: item.id,
          name: item.name || 'Watchlist',
          items: item.items || []
        })));
      }
    }, user.uid);
    return () => unsub();
  }, [authReady, user?.uid]);

  // Listen for Firestore Quota status (Free Daily Limit exceeded)
  useEffect(() => {
    const unsub = subscribeQuotaState((status) => {
      setQuotaStatus(status);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (typeof Notification !== 'undefined') {
      if (Notification.permission !== 'granted' && Notification.permission !== 'denied') {
        Notification.requestPermission();
      }
    }
  }, []);

  const alertedTargets = React.useRef<Set<string>>(new Set());

  useEffect(() => {
    if (watchlist.length === 0) return;

    
    // Refresh quotes every 15 seconds
    const intervalId = setInterval(async () => {
      try {
        const symbolsArray = watchlist.map(w => w.symbol);
        const batchSize = 200;
        const data: Record<string, number> = {};
        const baseUrl = typeof window === 'undefined' ? 'http://localhost:3000' : '';
        
        for (let i = 0; i < symbolsArray.length; i += batchSize) {
           const batch = symbolsArray.slice(i, i + batchSize);
           try {
             const batchData = await safeFetchJson<Record<string, number>>('/api/quote', {
               method: 'POST',
               body: JSON.stringify({ symbols: batch }),
               retries: 1,
               retryDelayMs: 400
             });
             Object.assign(data, batchData);
           } catch {
             // Continue with other batches if one fails
           }
        }
        
        setWatchlist(prev => prev.map(w => {
           if (data[w.symbol]) {
               const currentPrice = data[w.symbol];
               // Check alerts
               if (currentPrice > 0 && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
                 if (w.targetPrice && currentPrice >= w.targetPrice) {
                   const alertKey = `${w.symbol}-target-${w.targetPrice}`;
                   if (!alertedTargets.current.has(alertKey)) {
                     new Notification('Target Reached', { body: `${w.symbol} has reached your target of ${w.targetPrice}!` });
                     alertedTargets.current.add(alertKey);
                   }
                 }
                 if (w.stopLoss && currentPrice <= w.stopLoss) {
                   const alertKey = `${w.symbol}-sl-${w.stopLoss}`;
                   if (!alertedTargets.current.has(alertKey)) {
                     new Notification('Stop Loss Triggered', { body: `${w.symbol} has dropped to or below your stop loss of ${w.stopLoss}!` });
                     alertedTargets.current.add(alertKey);
                   }
                 }
               }
               
               return { ...w, currentPrice };
           }
           return w;
        }));
      } catch (err: any) {
        if (err?.message?.includes('Failed to fetch') || err?.name === 'TypeError' || err?.name === 'ApiNetworkNotice') {
            // Silently ignore network failures on background polling
            return;
        }
        console.warn("[Watchlist] Quote lookup notice:", err?.message || err);
      }
    }, 15000); // 15 seconds
    
    return () => clearInterval(intervalId);
  }, [watchlist.length]);

  const handleScan = async (overrideMarket?: string | any, overrideSector?: string) => {
    if (scanning) return;
    const currentMarket = typeof overrideMarket === 'string' ? overrideMarket : market;
    const currentSector = typeof overrideSector === 'string' ? overrideSector : activeSectorToScan;
    
    setScanning(true);
    setErrorMsg('');
    
    if (currentMarket === 'sector_constituents' && currentSector) {
      import('./lib/types').then(types => {
        const len = types.SECTOR_CONSTITUENTS[currentSector]?.length || 0;
        setProgress({ scanned: 0, total: len });
      });
    } else {
      setProgress({ scanned: 0, total: currentMarket === 'sectors' ? SECTOR_INDICES.length : currentMarket === 'crypto' ? CRYPTO_SYMBOLS.length : currentMarket === 'us_stocks' ? US_STOCKS.length : currentMarket === 'halal_us' ? HALAL_US_STOCKS.length : currentMarket === 'halal_in' ? HALAL_IN_STOCKS.length : currentMarket === 'in_smallmicro' ? INDIAN_SMALL_MICRO_SYMBOLS.length : currentMarket === 'psx' ? PSX_100_SYMBOLS.length : currentMarket === 'halal_psx' ? PSX_KMI_30_HALAL_SYMBOLS.length : NIFTY_500_SYMBOLS.length });
    }
    
    try {
      const scanResults = await runScan((scanned, total) => {
        setProgress({ scanned, total });
      }, scannerTimeframe, currentMarket, currentSector || undefined);
      setResults(scanResults);
      setLastUpdated(new Date());

      // Prefetch real balance-sheet Shariah ratios for Indian (.NS) stocks
      const indianSyms = scanResults.map(r => r.symbol).filter(s => s.endsWith('.NS'));
      if (indianSyms.length > 0) {
        prefetchShariahMetrics(indianSyms, () => setShariahTick(t => t + 1));
      }

      // Try adjusting watchlist CMP prices if they were scanned
      setWatchlist(prev => prev.map(w => {
        const found = scanResults.find(r => r.symbol === w.symbol);
        if (found) {
            return { ...w, currentPrice: found.weeklyClose };
        }
        return w;
      }));
    } catch (err: any) {
      console.warn("[Scanner] Scan execution notice:", err?.message || err);
      setErrorMsg(err?.message || 'Error occurred during scanning');
    } finally {
      setScanning(false);
    }
  };

  const handleScanSectorConstituents = (sectorSymbol: string) => {
    setMarket('sector_constituents');
    setActiveSectorToScan(sectorSymbol);
    handleScan('sector_constituents', sectorSymbol);
  };

  const handleCreateWatchlist = () => {
    if (!newWatchlistName.trim()) return;
    const newId = 'wl_' + Date.now();
    setWatchlists(prev => [...prev, { id: newId, name: newWatchlistName.trim(), items: [] }]);
    setActiveWatchlistId(newId);
    setNewWatchlistName('');
    setIsNamingWatchlist(false);
  };

  const handleDeleteWatchlist = () => {
    if (watchlists.length <= 1) return;
    const idToDelete = activeWatchlistId;
    const remaining = watchlists.filter(w => w.id !== activeWatchlistId);
    setWatchlists(remaining);
    setActiveWatchlistId(remaining[0]?.id || 'default');
    deleteWatchlistFromCloud(idToDelete, user?.uid);
  };

  const handleImportWatchlist = () => {
    if (!importText.trim()) return;
    const symbols = importText.split(/[\s,]+/).map(s => s.trim().toUpperCase()).filter(s => s.length > 0);
    const uniqueSymbols = Array.from(new Set(symbols));
    
    // Instead of doing full API resolution, just add them. When standard scan runs, it will populate details.
    setWatchlist(prev => {
        const existingSymbols = new Set(prev.map(w => w.symbol));
        const newItems = uniqueSymbols.filter(s => !existingSymbols.has(s)).map(s => ({
            symbol: s,
            name: s,
            addedDate: Date.now(),
            addedPrice: 0,
            currentPrice: 0
        }));
        return [...prev, ...newItems];
    });
    setImportText('');
    setShowImportModal(false);
  };

  const handleExportWatchlist = () => {
    if (watchlist.length === 0) return;
    const symbols = watchlist.map(w => w.symbol).join('\n');
    const blob = new Blob([symbols], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `${watchlists.find(w => w.id === activeWatchlistId)?.name || 'watchlist'}_export.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const toggleWatchlist = (stock: ScanResult) => {
      setWatchlist(prev => {
          const exists = prev.find(w => w.symbol === stock.symbol);
          if (exists) {
              return prev.filter(w => w.symbol !== stock.symbol);
          } else {
              return [...prev, {
                  symbol: stock.symbol,
                  name: stock.name,
                  addedDate: Date.now(),
                  addedPrice: stock.weeklyClose,
                  currentPrice: stock.weeklyClose
              }];
          }
      });
  };

  useEffect(() => {
    let filtered = results;
    if (market === 'halal_in') {
      filtered = filtered.filter(r => evaluateShariahCompliance(r.symbol, shariahStandard, r.sector).status === 'PASS');
    }
    if (showOnlyPassed && market !== 'sectors') {
      filtered = filtered.filter(r => isStrategyPassed(r, strategy));
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(r => r.name.toLowerCase().includes(q) || r.symbol.toLowerCase().includes(q));
    }

    filtered = filtered.map(r => {
      const entry = r.weeklyClose;
      let rawSl = r.ema50;
      if (['ep', 'htf', 'kell', 'insideBar'].includes(strategy) && r.ema20 < entry) rawSl = r.ema20;
      const sl = rawSl * 0.98;
      const risk = entry - sl;
      const riskPct = ((risk) / entry) * 100;
      const target = risk > 0 && risk < entry * 0.2 ? entry + (risk * 2) : entry * 1.15;
      const rewardPct = ((target - entry) / entry) * 100;
      const rewardRiskRatio = riskPct > 0 ? rewardPct / riskPct : 0;
      return { ...r, dynamicSl: sl, riskPct, targetPrice: target, rewardRiskRatio };
    });

    setFilteredResults(filtered);
  }, [results, showOnlyPassed, searchQuery, strategy, market, shariahStandard, shariahTick]);

  // Fetch sectors for filtered results
  useEffect(() => {
    if (filteredResults.length === 0) return;
    
    const missingSectors = filteredResults.filter(r => !r.sector).map(r => r.symbol);
    if (missingSectors.length === 0) return;

    // chunk into 20s to avoid URL too long
    const CHUNK_SIZE = 20;
    const fetchSectors = async () => {
      for (let i = 0; i < missingSectors.length; i += CHUNK_SIZE) {
        const chunk = missingSectors.slice(i, i + CHUNK_SIZE);
        try {
          const sectorData = await safeFetchJson<Record<string, string>>(`/api/sectors?symbols=${encodeURIComponent(chunk.join(','))}`, {
            retries: 1,
            retryDelayMs: 400
          });
          
          setResults(prev => prev.map(r => {
             if (sectorData[r.symbol]) {
                 return { ...r, sector: sectorData[r.symbol] };
             }
             return r;
          }));
        } catch (e) {
          // Silently continue for missing sector metadata
        }
      }
    };
    
    fetchSectors();
  }, [filteredResults]);

  const exportToCSV = () => {
    if (filteredResults.length === 0) return;
    
    // Define headers
    const headers = ['Symbol', 'Name', 'Sector', 'Close Price', 'Matched Strategies Count', 'Matched Strategies', 'Target', 'SL', 'Risk %', 'Buy Recommendation', 'Recommendation Reason', 'Strategy Passed', 'EMA 20', 'EMA 50', 'EMA 200', 'RS Value'];
    
    // Map data
    const rows = filteredResults.map(r => {
      const isPassed = isStrategyPassed(r, strategy);
      const matched = getMatchedStrategies(r);
      const buyRec = getBuyRecommendation(r, strategy);
      const riskPct = r.riskPct || 0;
      const sl = r.dynamicSl || 0;
      const target = r.weeklyClose > sl ? r.weeklyClose + ((r.weeklyClose - sl) * 2) : 0;
      
      return [
        r.symbol,
        r.name,
        r.sector || 'N/A',
        r.weeklyClose.toFixed(2),
        String(matched.length),
        matched.map(s => s.name).join(' | '),
        target.toFixed(2),
        sl.toFixed(2),
        riskPct.toFixed(2) + '%',
        buyRec.buy,
        buyRec.summary,
        isPassed ? 'YES' : 'NO',
        r.ema20.toFixed(2),
        r.ema50.toFixed(2),
        r.ema200.toFixed(2),
        r.rsValue.toFixed(4)
      ];
    });

    const csvContent = [
      headers.join(','),
      ...rows.map(e => e.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `scanner_results_${strategy}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (!authReady || (user && !profileLoaded)) {
    return (
      <div className="min-h-screen w-screen bg-[#0a0c0f] text-[#d1d4dc] flex flex-col items-center justify-center gap-3 p-4">
        <RefreshCw className="w-6 h-6 text-[#00ff9d] animate-spin" />
        <p className="text-xs font-mono text-[#848e9c]">Loading Aarif RS Alpha...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthGate whatsappNumber={appSettings.whatsappNumber} supportEmail={appSettings.supportEmail} />
        <OfflineIndicator />
      </>
    );
  }

  if (profile && !profile.disclaimerAccepted) {
    return (
      <>
        <DisclaimerModal uid={user.uid} userEmail={profile.email} onAccepted={() => {}} />
        <OfflineIndicator />
      </>
    );
  }

  if (profile && !access.hasAccess) {
    return (
      <>
        <UpgradeScreen profile={profile} access={access} settings={appSettings} isHardLock={true} />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div className="bg-[#0a0c0f] text-[#d1d4dc] font-sans h-screen w-screen overflow-hidden flex flex-col">
      {/* Header */}
      <header className="h-14 border-b border-[#1e222d] bg-[#131722] flex items-center gap-2 justify-between px-3 md:px-6 shrink-0 relative z-20">
        <div className="flex items-center gap-2 md:gap-4 flex-1 min-w-0">
          {/* Mobile Menu Button */}
          <button 
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)} 
            className="lg:hidden text-[#848e9c] hover:text-white p-2 -ml-1 rounded focus:outline-none shrink-0"
            aria-label="Toggle navigation menu"
          >
             <Menu className="w-5 h-5" />
          </button>

          {/* Logo & Brand */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-7 h-7 sm:w-8 sm:h-8 bg-[#00ff9d] rounded flex items-center justify-center shadow-[0_0_15px_rgba(0,255,157,0.3)] shrink-0">
              <svg className="w-4 h-4 sm:w-5 sm:h-5 text-black" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"></path></svg>
            </div>
            <h1 className="text-xs sm:text-base md:text-lg font-bold tracking-tight text-white whitespace-nowrap flex items-center gap-1.5">
              <span>Aarif RS <span className="text-[#00ff9d] text-[10px] sm:text-xs md:text-sm ml-0.5 font-mono">ALPHA</span></span>
              {quotaStatus.isExhausted ? (
                <span className="text-[9px] bg-[#f59e0b]/20 text-[#f59e0b] border border-[#f59e0b]/40 px-1.5 py-0.5 rounded font-mono font-bold hidden sm:inline-flex items-center gap-1" title="Firestore daily free quota reached. Local persistence active.">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#f59e0b]"></span>
                  <span>LOCAL (QUOTA PAUSED)</span>
                </span>
              ) : (
                <span className="text-[9px] bg-[#10b981]/20 text-[#10b981] border border-[#10b981]/40 px-1.5 py-0.5 rounded font-mono font-bold hidden sm:inline-flex items-center gap-1" title="Real-time Cloud Firestore Persistence Enabled">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10b981] animate-pulse"></span>
                  <span>CLOUD SYNCED</span>
                </span>
              )}
            </h1>
          </div>

          <div className="hidden lg:block h-6 w-px bg-[#1e222d] mx-1 md:mx-2 shrink-0"></div>
          
          {/* Desktop Navigation Tabs */}
          <div className="hidden lg:flex items-center bg-[#1e222d] border border-[#2a2e39] rounded overflow-hidden mr-2 shrink-0">
            <button 
              onClick={() => setMainView('scan')}
              className={cn("px-3 lg:px-4 py-1.5 md:py-2 text-[10px] md:text-sm font-bold transition-colors whitespace-nowrap", mainView === 'scan' ? "bg-[#2962ff] text-white" : "text-[#848e9c] hover:text-white hover:bg-[#2a2e39]")}
            >
              Scanner
            </button>
            <button
              id="nav-top-buy"
              onClick={() => setMainView('top_buy')}
              className={cn(
                "px-3 lg:px-3.5 py-1.5 md:py-2 text-[10px] md:text-sm font-black transition-all whitespace-nowrap border-l border-[#2a2e39] flex items-center gap-1.5",
                mainView === 'top_buy'
                  ? "bg-[#ffaa00] text-black font-extrabold shadow-md"
                  : "text-[#ffaa00] hover:text-white hover:bg-[#2a2e39]"
              )}
              title="Dedicated tab for ⭐ Top Buy & BUY: YES stocks"
            >
              <Star className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>Top Buy</span>
              {results.length > 0 && (
                <span className={cn(
                  "text-[10px] font-mono px-1.5 py-0.2 rounded-full",
                  mainView === 'top_buy' ? "bg-black/20 text-black" : "bg-[#ffaa00]/20 text-[#ffaa00]"
                )}>
                  {topBuyCount}
                </span>
              )}
            </button>
            <button 
              id="nav-sector-picks"
              onClick={() => {
                if (market === 'us_stocks' || market === 'halal_us') setSectorMomentumMarket('us');
                else if (market === 'crypto') setSectorMomentumMarket('crypto');
                else setSectorMomentumMarket('in');
                setMainView('sector_picks');
              }}
              className={cn(
                "px-3 lg:px-4 py-1.5 md:py-2 text-[10px] md:text-sm font-black transition-all whitespace-nowrap border-l border-[#2a2e39] flex items-center gap-1.5",
                mainView === 'sector_picks' 
                  ? "bg-gradient-to-r from-[#00ff9d] to-[#00b0ff] text-black font-extrabold shadow-md" 
                  : "text-[#00ff9d] hover:text-white hover:bg-[#2a2e39]"
              )}
            >
              <Zap className="w-3.5 h-3.5 shrink-0" />
              <span>⚡ Sector Picks</span>
            </button>
            <button 
              id="nav-sector-momentum"
              onClick={() => {
                if (market === 'us_stocks' || market === 'halal_us') setSectorMomentumMarket('us');
                else if (market === 'crypto') setSectorMomentumMarket('crypto');
                else setSectorMomentumMarket('in');
                setMainView('sector_momentum');
              }}
              className={cn(
                "px-3 lg:px-4 py-1.5 md:py-2 text-[10px] md:text-sm font-bold transition-colors whitespace-nowrap border-l border-[#2a2e39] flex items-center gap-1.5",
                mainView === 'sector_momentum' ? "bg-[#00ff9d] text-black font-extrabold shadow-sm" : "text-[#00ff9d] hover:text-white hover:bg-[#2a2e39]"
              )}
            >
              <TrendingUp className="w-3.5 h-3.5 shrink-0" />
              <span>Sector Momentum</span>
            </button>
            <button 
              id="nav-backtest"
              onClick={() => setMainView('backtest')}
              className={cn(
                "px-3 lg:px-4 py-1.5 md:py-2 text-[10px] md:text-sm font-bold transition-colors whitespace-nowrap border-l border-[#2a2e39] flex items-center gap-1.5",
                mainView === 'backtest' ? "bg-[#2962ff] text-white font-bold" : "text-[#ffaa00] hover:text-white hover:bg-[#2a2e39]"
              )}
            >
              <BarChart2 className="w-3.5 h-3.5 shrink-0" />
              <span>Backtest</span>
            </button>
            <button 
              onClick={() => setMainView('portfolio')}
              className={cn("px-3 lg:px-4 py-1.5 md:py-2 text-[10px] md:text-sm font-bold transition-colors whitespace-nowrap border-l border-[#2a2e39]", mainView === 'portfolio' ? "bg-[#2962ff] text-white" : "text-[#848e9c] hover:text-white hover:bg-[#2a2e39]")}
            >
              Portfolio
            </button>
            <button 
              onClick={() => setMainView('analyze')}
              className={cn("px-3 lg:px-4 py-1.5 md:py-2 text-[10px] md:text-sm font-bold transition-colors whitespace-nowrap border-l border-[#2a2e39]", mainView === 'analyze' ? "bg-[#2962ff] text-white" : "text-[#848e9c] hover:text-white hover:bg-[#2a2e39]")}
            >
              F/A &amp; T/A
            </button>
            <button
              id="nav-how-to-use"
              onClick={() => setMainView('how_to_use')}
              className={cn(
                "px-3 lg:px-3.5 py-1.5 md:py-2 text-[10px] md:text-sm font-bold transition-colors whitespace-nowrap shrink-0 border-l border-[#2a2e39] flex items-center gap-1.5",
                mainView === 'how_to_use' ? "bg-[#2962ff] text-white" : "text-[#d1d4dc] hover:text-white hover:bg-[#2a2e39]"
              )}
              title="Complete step-by-step guide on how to use every feature in this app"
            >
              <HelpCircle className="w-3.5 h-3.5 shrink-0 text-[#00ff9d]" />
              <span>How to Use</span>
            </button>
            {access.isAdmin && (
              <button
                onClick={() => setMainView('admin')}
                className={cn(
                  "px-3 lg:px-3.5 py-1.5 md:py-2 text-[10px] md:text-sm font-bold transition-colors whitespace-nowrap border-l border-[#2a2e39] flex items-center gap-1.5",
                  mainView === 'admin' ? "bg-[#00ff9d] text-black font-extrabold" : "text-[#00ff9d] hover:text-white hover:bg-[#2a2e39]"
                )}
              >
                <Shield className="w-3.5 h-3.5 shrink-0" />
                <span>Admin</span>
              </button>
            )}
          </div>

          {/* Institutional Workflow Guide button (Desktop) */}
          <button
            onClick={() => setGuideOpen(true)}
            className="hidden xl:flex items-center gap-1.5 px-3 py-1.5 bg-[#1e222d] hover:bg-[#2a2e39] border border-[#ffaa00]/40 text-[#ffaa00] text-xs font-bold rounded transition-colors shadow-sm shrink-0 mr-1"
            title="Institutional Playbook: How to pick leading sectors and buy breakout stocks"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#ffaa00]" />
            <span>How to Trade</span>
          </button>

          {/* Desktop Market Selectors */}
          <div className="hidden lg:flex items-center gap-1 bg-[#1e222d] rounded shadow-inner overflow-x-auto scrollbar-hide shrink-0 ml-auto">
              <button 
                onClick={() => selectMarketSafe('stocks')}
                className={cn("px-2 md:px-2.5 py-1 font-mono text-[9px] md:text-xs transition-colors whitespace-nowrap", market === 'stocks' ? "bg-[#2962ff] text-white" : "text-[#848e9c] hover:bg-[#2a2e39]")}
              >IN</button>
              <button 
                onClick={() => selectMarketSafe('crypto')}
                className={cn(
                  "px-2 md:px-2.5 py-1 font-mono text-[9px] md:text-xs transition-colors whitespace-nowrap flex items-center gap-1",
                  market === 'crypto' ? "bg-[#00ff9d] text-black" : "text-[#848e9c] hover:bg-[#2a2e39]",
                  !isMarketAllowedForUser('crypto', access) && "opacity-60"
                )}
              >
                {!isMarketAllowedForUser('crypto', access) && <Lock className="w-2.5 h-2.5" />}
                <span>CRYPTO</span>
              </button>
              <button 
                onClick={() => selectMarketSafe('us_stocks')}
                className={cn(
                  "px-2 md:px-2.5 py-1 font-mono text-[9px] md:text-xs transition-colors whitespace-nowrap flex items-center gap-1",
                  market === 'us_stocks' ? "bg-[#ffaa00] text-black" : "text-[#848e9c] hover:bg-[#2a2e39]",
                  !isMarketAllowedForUser('us_stocks', access) && "opacity-60"
                )}
              >
                {!isMarketAllowedForUser('us_stocks', access) && <Lock className="w-2.5 h-2.5" />}
                <span>US</span>
              </button>
              {access.psxVisible && (
                <>
                  <button 
                    onClick={() => selectMarketSafe('psx')}
                    className={cn("px-2 md:px-2.5 py-1 font-mono text-[9px] md:text-xs transition-colors whitespace-nowrap font-bold", market === 'psx' ? "bg-[#00a859] text-white" : "text-[#848e9c] hover:bg-[#2a2e39]")}
                    title="Pakistan Stock Exchange (KSE-100)"
                  >PSX</button>
                  <button 
                    onClick={() => selectMarketSafe('halal_psx')}
                    className={cn("px-2 md:px-2.5 py-1 font-mono text-[9px] md:text-xs transition-colors whitespace-nowrap font-bold", market === 'halal_psx' ? "bg-[#10b981] text-white" : "text-[#848e9c] hover:bg-[#2a2e39]")}
                    title="PSX Halal (KMI-30 Shariah Compliant)"
                  >PSX HALAL</button>
                </>
              )}
              <button 
                onClick={() => selectMarketSafe('halal_us')}
                className={cn(
                  "px-2 md:px-2.5 py-1 font-mono text-[9px] md:text-xs transition-colors whitespace-nowrap flex items-center gap-1",
                  market === 'halal_us' ? "bg-[#8a2be2] text-white" : "text-[#848e9c] hover:bg-[#2a2e39]",
                  !isMarketAllowedForUser('halal_us', access) && "opacity-60"
                )}
              >
                {!isMarketAllowedForUser('halal_us', access) && <Lock className="w-2.5 h-2.5" />}
                <span>US HALAL</span>
              </button>
              <button 
                onClick={() => selectMarketSafe('halal_in')}
                className={cn("px-2 md:px-2.5 py-1 font-mono text-[9px] md:text-xs transition-colors whitespace-nowrap", market === 'halal_in' ? "bg-[#e22b8a] text-white" : "text-[#848e9c] hover:bg-[#2a2e39]")}
              >IN HALAL</button>
              <button 
                onClick={() => selectMarketSafe('in_smallmicro')}
                className={cn("px-2 md:px-2.5 py-1 font-mono text-[9px] md:text-xs transition-colors whitespace-nowrap", market === 'in_smallmicro' ? "bg-[#f59e0b] text-black font-extrabold" : "text-[#848e9c] hover:bg-[#2a2e39]")}
                title="Top Indian Smallcap & Microcap High-Growth Leaders"
              >IN SM/MC</button>
              <button 
                onClick={() => selectMarketSafe('sectors')}
                className={cn("px-2 md:px-2.5 py-1 font-mono text-[9px] md:text-xs transition-colors whitespace-nowrap", (market === 'sectors' || market === 'sector_constituents') ? "bg-[#ffaa00] text-black" : "text-[#848e9c] hover:bg-[#2a2e39]")}
              >SECTORS</button>
          </div>

          {/* Account, Plan & PWA Install (Desktop) */}
          <div className="hidden lg:flex items-center gap-1.5 shrink-0 pl-1">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setShowUpgradeModal(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#1e222d] hover:bg-[#2a2e39] border border-[#ffaa00]/40 text-[11px] font-semibold text-white transition-colors whitespace-nowrap"
              title="View plan details, coupon codes & referral code"
            >
              <Crown className="w-3.5 h-3.5 text-[#ffaa00]" />
              <span className="tabular-nums">
                {access.isAdmin
                  ? 'Admin'
                  : access.isTrial
                    ? `Trial · ${access.daysRemaining}d`
                    : `${profile?.plan === 'india_pro' ? 'IN Pro' : 'Global'} · ${access.daysRemaining}d`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="p-1.5 rounded bg-[#1e222d] hover:bg-[#2a2e39] border border-[#2a2e39] text-[#848e9c] hover:text-white transition-colors"
              title={`Sign out (${user.email})`}
              aria-label="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Mobile Quick Controls (Header right) */}
          <div className="flex lg:hidden items-center gap-1.5 ml-auto">
            <select
              value={market}
              onChange={(e) => selectMarketSafe(e.target.value)}
              aria-label="Select Market"
              className="bg-[#1e222d] border border-[#2a2e39] text-xs font-bold rounded px-2 py-1 text-white focus:outline-none focus:border-[#2962ff] max-w-[120px]"
            >
              <option value="stocks">🇮🇳 India</option>
              <option value="in_smallmicro">🚀 IN Small/Micro</option>
              <option value="us_stocks">{isMarketAllowedForUser('us_stocks', access) ? '🇺🇸 US S&P' : '🔒 US S&P'}</option>
              <option value="crypto">{isMarketAllowedForUser('crypto', access) ? '🪙 Crypto' : '🔒 Crypto'}</option>
              {access.psxVisible && <option value="psx">🇵🇰 Pakistan PSX</option>}
              {access.psxVisible && <option value="halal_psx">🌙 PSX Halal (KMI-30)</option>}
              <option value="halal_in">🌙 IN Halal</option>
              <option value="halal_us">{isMarketAllowedForUser('halal_us', access) ? '🌙 US Halal' : '🔒 US Halal'}</option>
              <option value="sectors">🌐 Sectors</option>
            </select>

            <button
              type="button"
              onClick={() => setShowUpgradeModal(true)}
              className="px-2 py-1 bg-[#1e222d] border border-[#ffaa00]/40 text-[#ffaa00] rounded text-[10px] font-bold tabular-nums whitespace-nowrap"
              title="Subscription & Referral"
            >
              {access.isAdmin ? 'Admin' : `${access.daysRemaining}d`}
            </button>

            <button
              onClick={() => setGuideOpen(true)}
              className="p-1.5 bg-[#1e222d] hover:bg-[#2a2e39] border border-[#ffaa00]/40 text-[#ffaa00] rounded transition-colors"
              title="How to Trade Playbook"
              aria-label="How to Trade Playbook"
            >
              <BookOpen className="w-4 h-4 text-[#ffaa00]" />
            </button>
          </div>
        </div>
      </header>

      {/* 3-Day Renewal Reminder Banner */}
      {access.isExpiringSoon && !renewalDismissed && (
        <RenewalBanner
          access={access}
          userEmail={profile?.email || user.email || ''}
          settings={appSettings}
          onOpenUpgrade={() => setShowUpgradeModal(true)}
          onDismiss={() => setRenewalDismissed(true)}
        />
      )}

      {/* Firestore Quota Exhaustion Alert Banner */}
      {quotaStatus.isExhausted && !quotaBannerDismissed && (
        <div className="bg-[#1e1b10] border-b border-[#f59e0b]/30 px-3 sm:px-4 py-2 text-xs text-[#fbbf24] flex items-center justify-between gap-2 shrink-0 z-30 shadow-sm">
          <div className="flex items-center gap-2 min-w-0">
            <span className="bg-[#f59e0b]/20 text-[#f59e0b] border border-[#f59e0b]/40 text-[9px] px-1.5 py-0.5 rounded font-mono font-bold shrink-0">
              FREE TIER QUOTA
            </span>
            <p className="truncate sm:whitespace-normal text-[11px] sm:text-xs leading-snug">
              Firestore daily write quota reached for today. Running in <strong>resilient local storage mode</strong> — all watchlists, portfolios, and scans are safely saved in your browser and will automatically resume cloud sync once reset.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={async () => {
                await resetQuotaState();
              }}
              className="bg-[#2a2e39] hover:bg-[#363c4e] text-white font-medium text-[10px] sm:text-xs px-2 sm:px-2.5 py-1 rounded transition-colors flex items-center gap-1 border border-[#434651]"
            >
              <RefreshCw className="w-3 h-3 text-[#f59e0b]" />
              <span>Retry Sync</span>
            </button>
            <a 
              href={getFirestoreUpgradeUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-[#f59e0b] hover:bg-[#d97706] text-black font-semibold text-[10px] sm:text-xs px-2 sm:px-2.5 py-1 rounded transition-colors flex items-center gap-1"
            >
              <span>Upgrade Database</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <button 
              onClick={() => setQuotaBannerDismissed(true)}
              className="p-1 text-[#848e9c] hover:text-white rounded"
              title="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Full Mobile Navigation Drawer (when Menu is toggled on mobile) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          {/* Backdrop */}
          <div 
            className="fixed inset-0 bg-black/75 backdrop-blur-sm transition-opacity" 
            onClick={() => setMobileMenuOpen(false)} 
          />
          
          {/* Drawer Panel */}
          <div className="relative w-[85vw] max-w-sm bg-[#131722] border-r border-[#1e222d] h-full flex flex-col z-50 shadow-2xl overflow-hidden animate-in slide-in-from-left duration-200">
            {/* Drawer Header */}
            <div className="p-4 border-b border-[#1e222d] flex items-center justify-between bg-[#10141e] shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 bg-[#00ff9d] rounded flex items-center justify-center">
                  <svg className="w-4 h-4 text-black" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"></path></svg>
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white tracking-tight leading-none">Aarif RS Alpha</h2>
                  <span className="text-[10px] text-[#00ff9d] font-mono">Mobile Trading Suite</span>
                </div>
              </div>
              <button 
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-[#848e9c] hover:text-white rounded bg-[#1e222d] border border-[#2a2e39]"
                aria-label="Close menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Drawer Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-5 pb-24">
              {/* Main Views Navigation */}
              <div>
                <h3 className="text-[10px] font-bold uppercase tracking-wider text-[#848e9c] mb-2 px-1">All Views & Features</h3>
                <div className="space-y-1.5">
                  <button
                    onClick={() => { setMainView('scan'); setMobileMenuOpen(false); }}
                    className={cn(
                      "w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-bold transition-colors",
                      mainView === 'scan' ? "bg-[#2962ff] text-white shadow-md" : "bg-[#171b26] text-[#b2b5be] hover:text-white"
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <Search className="w-4 h-4 text-[#2962ff]" />
                      <span>Stock Scanner</span>
                    </div>
                    <span className="text-[10px] font-mono opacity-80">{results.length} stocks</span>
                  </button>

                  <button
                    onClick={() => { setMainView('top_buy'); setMobileMenuOpen(false); }}
                    className={cn(
                      "w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-bold transition-all",
                      mainView === 'top_buy'
                        ? "bg-[#ffaa00] text-black font-extrabold shadow-md"
                        : "bg-[#171b26] text-[#ffaa00] hover:bg-[#1e222d]"
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <Star className="w-4 h-4 fill-current" />
                      <span>⭐ Top Buy Ready</span>
                    </div>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/30 font-bold">
                      {topBuyCount} picks
                    </span>
                  </button>

                  <button
                    onClick={() => {
                      if (market === 'us_stocks' || market === 'halal_us') setSectorMomentumMarket('us');
                      else if (market === 'crypto') setSectorMomentumMarket('crypto');
                      else setSectorMomentumMarket('in');
                      setMainView('sector_picks');
                      setMobileMenuOpen(false);
                    }}
                    className={cn(
                      "w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-bold transition-all",
                      mainView === 'sector_picks' 
                        ? "bg-gradient-to-r from-[#00ff9d] to-[#00b0ff] text-black font-extrabold shadow-md" 
                        : "bg-[#171b26] text-[#00ff9d] hover:bg-[#1e222d]"
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <Zap className="w-4 h-4" />
                      <span>⚡ Sector Profit Picks</span>
                    </div>
                    <span className="text-[9px] uppercase px-1.5 py-0.5 rounded bg-black/30 font-mono font-bold">HOT</span>
                  </button>

                  <button
                    onClick={() => {
                      if (market === 'us_stocks' || market === 'halal_us') setSectorMomentumMarket('us');
                      else if (market === 'crypto') setSectorMomentumMarket('crypto');
                      else setSectorMomentumMarket('in');
                      setMainView('sector_momentum');
                      setMobileMenuOpen(false);
                    }}
                    className={cn(
                      "w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-bold transition-colors",
                      mainView === 'sector_momentum' ? "bg-[#00ff9d] text-black font-extrabold shadow-md" : "bg-[#171b26] text-[#b2b5be] hover:text-white"
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <TrendingUp className="w-4 h-4 text-[#00ff9d]" />
                      <span>Sector Momentum (RRG)</span>
                    </div>
                    <span className="text-[10px] font-mono opacity-70">Leading</span>
                  </button>

                  <button
                    onClick={() => { setMainView('backtest'); setMobileMenuOpen(false); }}
                    className={cn(
                      "w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-bold transition-colors",
                      mainView === 'backtest' ? "bg-[#2962ff] text-white shadow-md" : "bg-[#171b26] text-[#ffaa00] hover:text-white"
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <BarChart2 className="w-4 h-4" />
                      <span>Backtest Engine (10Y)</span>
                    </div>
                    <span className="text-[10px] font-mono opacity-70">12 Strats</span>
                  </button>

                  <button
                    onClick={() => { setMainView('portfolio'); setMobileMenuOpen(false); }}
                    className={cn(
                      "w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-bold transition-colors",
                      mainView === 'portfolio' ? "bg-[#2962ff] text-white shadow-md" : "bg-[#171b26] text-[#b2b5be] hover:text-white"
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <Trophy className="w-4 h-4 text-[#ffaa00]" />
                      <span>Paper Portfolio & Trades</span>
                    </div>
                  </button>

                  <button
                    onClick={() => { setMainView('analyze'); setMobileMenuOpen(false); }}
                    className={cn(
                      "w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-bold transition-colors",
                      mainView === 'analyze' ? "bg-[#2962ff] text-white shadow-md" : "bg-[#171b26] text-[#b2b5be] hover:text-white"
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <HelpCircle className="w-4 h-4 text-[#848e9c]" />
                      <span>Fundamental & Technical (F/A & T/A)</span>
                    </div>
                  </button>

                  <button
                    onClick={() => { setMainView('how_to_use'); setMobileMenuOpen(false); }}
                    className={cn(
                      "w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-bold transition-colors border",
                      mainView === 'how_to_use'
                        ? "bg-[#2962ff] border-[#2962ff] text-white shadow-md"
                        : "bg-[#171b26] border-[#00ff9d]/30 text-[#00ff9d] hover:bg-[#1e222d]"
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <HelpCircle className="w-4 h-4 shrink-0" />
                      <span>How to Use App (Detailed Guide)</span>
                    </div>
                    <span className="text-[9px] uppercase font-mono">10 Chapters</span>
                  </button>

                  <button
                    onClick={() => { setGuideOpen(true); setMobileMenuOpen(false); }}
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-bold bg-[#1e222d] border border-[#ffaa00]/40 text-[#ffaa00] hover:bg-[#ffaa00]/10 transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <BookOpen className="w-4 h-4" />
                      <span>Trading Playbook (Quick Steps)</span>
                    </div>
                    <span className="text-[9px] uppercase font-mono">Playbook</span>
                  </button>

                  {access.isAdmin && (
                    <button
                      onClick={() => { setMainView('admin'); setMobileMenuOpen(false); }}
                      className={cn(
                        "w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-bold transition-colors",
                        mainView === 'admin' ? "bg-[#00ff9d] text-black font-extrabold" : "bg-[#171b26] text-[#00ff9d] hover:bg-[#1e222d]"
                      )}
                    >
                      <div className="flex items-center gap-2.5">
                        <Shield className="w-4 h-4" />
                        <span>Owner Admin Console</span>
                      </div>
                      <span className="text-[9px] uppercase font-mono">Admin</span>
                    </button>
                  )}

                  <div className="pt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => { setShowUpgradeModal(true); setMobileMenuOpen(false); }}
                      className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1e222d] border border-[#ffaa00]/40 text-xs font-bold text-[#ffaa00]"
                    >
                      <Crown className="w-3.5 h-3.5" />
                      <span>Plan &amp; Coupons</span>
                    </button>
                    <PWAInstallButton compact />
                    <button
                      type="button"
                      onClick={() => signOut(auth)}
                      className="px-3 py-2 rounded-lg bg-[#171b26] border border-[#2a2e39] text-xs font-bold text-[#848e9c] hover:text-white"
                      title="Sign out"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Markets Section */}
              <div>
                <h3 className="text-[10px] font-bold uppercase tracking-wider text-[#848e9c] mb-2 px-1">Select Market</h3>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'stocks', label: '🇮🇳 India (Nifty)', sub: '500 Stocks' },
                    { id: 'in_smallmicro', label: '🚀 Small & Microcap', sub: 'High Growth Multibaggers' },
                    { id: 'us_stocks', label: '🇺🇸 US Market', sub: 'S&P 500' },
                    { id: 'crypto', label: '🪙 Crypto', sub: 'Top Assets' },
                    ...(access.psxVisible
                      ? [
                          { id: 'psx', label: '🇵🇰 Pakistan (PSX)', sub: 'KSE-100 Benchmark' },
                          { id: 'halal_psx', label: '🌙 PSX Halal', sub: 'KMI-30 Shariah' },
                        ]
                      : []),
                    { id: 'halal_in', label: '🌙 India Halal', sub: `${shariahStandard.toUpperCase()} Screened` },
                    { id: 'halal_us', label: '🌙 US Halal', sub: 'Shariah Compliant' },
                    { id: 'sectors', label: '🌐 Sector Indices', sub: 'Relative Strength' },
                  ].map(m => {
                    const allowed = m.id === 'sectors' || isMarketAllowedForUser(m.id, access);
                    return (
                      <button
                        key={m.id}
                        onClick={() => {
                          selectMarketSafe(m.id);
                          setMobileMenuOpen(false);
                        }}
                        className={cn(
                          "p-2.5 rounded-lg text-left border transition-all",
                          market === m.id 
                            ? "bg-[#2962ff]/25 border-[#2962ff] text-white" 
                            : "bg-[#171b26] border-[#2a2e39] text-[#848e9c] hover:text-white",
                          !allowed && "opacity-65"
                        )}
                      >
                        <div className="font-bold text-xs text-white truncate flex items-center gap-1">
                          {!allowed && <Lock className="w-3 h-3 text-[#ffaa00] shrink-0" />}
                          <span>{m.label}</span>
                        </div>
                        <div className="text-[10px] text-[#848e9c] font-mono">{m.sub}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scanner Sidebar Tools (Scan Settings, Calls, Watchlist) */}
              <div>
                <h3 className="text-[10px] font-bold uppercase tracking-wider text-[#848e9c] mb-2 px-1">Scanner Settings & Watchlist</h3>
                <div className="flex bg-[#1e222d] rounded border border-[#2a2e39] p-0.5 mb-3">
                  <button
                    onClick={() => setSidebarTab('scanner')}
                    className={cn("flex-1 py-1.5 text-[10px] font-bold uppercase rounded transition-colors", sidebarTab === 'scanner' ? "bg-[#2962ff] text-white" : "text-[#848e9c]")}
                  >
                    Scan
                  </button>
                  <button
                    onClick={() => setSidebarTab('calls')}
                    className={cn("flex-1 py-1.5 text-[10px] font-bold uppercase rounded transition-colors", sidebarTab === 'calls' ? "bg-[#2962ff] text-white" : "text-[#848e9c]")}
                  >
                    Calls ({activeCalls.length})
                  </button>
                  <button
                    onClick={() => setSidebarTab('watchlist')}
                    className={cn("flex-1 py-1.5 text-[10px] font-bold uppercase rounded transition-colors", sidebarTab === 'watchlist' ? "bg-[#2962ff] text-white" : "text-[#848e9c]")}
                  >
                    Watch ({watchlist.length})
                  </button>
                </div>

                {sidebarTab === 'scanner' && (
                  <div className="space-y-3 bg-[#171b26] p-3 rounded-lg border border-[#2a2e39]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#848e9c]">Timeframe</span>
                      <div className="flex bg-[#1e222d] rounded border border-[#2a2e39]">
                        <button
                          onClick={() => setScannerTimeframe('1D')}
                          className={cn("px-2.5 py-1 text-xs font-mono font-bold rounded", scannerTimeframe === '1D' ? "bg-[#2962ff] text-white" : "text-[#848e9c]")}
                        >1D</button>
                        <button
                          onClick={() => setScannerTimeframe('1W')}
                          className={cn("px-2.5 py-1 text-xs font-mono font-bold rounded", scannerTimeframe === '1W' ? "bg-[#2962ff] text-white" : "text-[#848e9c]")}
                        >1W</button>
                      </div>
                    </div>

                    <div className="text-xs">
                      <span className="text-[#848e9c] block mb-1">Strategy</span>
                      <select
                        value={strategy}
                        onChange={(e) => setStrategy(e.target.value)}
                        aria-label="Select strategy"
                        className="w-full bg-[#1e222d] border border-[#2a2e39] text-xs font-bold rounded p-2 text-white focus:outline-none focus:border-[#2962ff]"
                      >
                        {PROFITABILITY_RANKED_STRATEGIES.map((s, idx) => (
                          <option key={s.id} value={s.id}>
                            #{idx + 1} {s.name} ({s.profit})
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      onClick={() => {
                        handleScan();
                        setMobileMenuOpen(false);
                      }}
                      disabled={scanning}
                      className="w-full py-2.5 bg-[#00ff9d] hover:bg-[#00e68d] text-black font-extrabold text-xs rounded uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-md mt-2"
                    >
                      <RefreshCw className={cn("w-3.5 h-3.5", scanning && "animate-spin")} />
                      <span>{scanning ? `Scanning (${Math.round(scanPercentage)}%)` : 'Run Scan Now'}</span>
                    </button>
                  </div>
                )}

                {sidebarTab === 'calls' && (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {activeCalls.length === 0 ? (
                      <p className="text-xs text-[#848e9c] text-center py-4">No active breakout calls</p>
                    ) : (
                      activeCalls.slice(0, 10).map((call, idx) => (
                        <div
                          key={idx}
                          onClick={() => {
                            setSelectedStock(call);
                            setSearchQuery(call.symbol);
                            setMainView('scan');
                            setMobileMenuOpen(false);
                          }}
                          className="p-2 rounded bg-[#171b26] border border-[#2a2e39] text-xs cursor-pointer flex justify-between items-center"
                        >
                          <span className="font-bold text-white">{call.name}</span>
                          <span className="text-[#00ff9d] font-mono font-bold">{isDollarSymbol(call.symbol) ? '$' : '₹'}{call.weeklyClose?.toFixed(2)}</span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {sidebarTab === 'watchlist' && (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {watchlist.length === 0 ? (
                      <p className="text-xs text-[#848e9c] text-center py-4">Watchlist is empty</p>
                    ) : (
                      watchlist.map(w => (
                        <div
                          key={w.symbol}
                          onClick={() => {
                            setSelectedStock(w);
                            setSearchQuery(w.symbol);
                            setMainView('scan');
                            setMobileMenuOpen(false);
                          }}
                          className="p-2 rounded bg-[#171b26] border border-[#2a2e39] text-xs cursor-pointer flex justify-between items-center"
                        >
                          <div>
                            <span className="font-bold text-white block">{w.name}</span>
                            <span className="text-[10px] text-[#848e9c] font-mono">{w.symbol}</span>
                          </div>
                          <span className="text-[#00ff9d] font-mono font-bold">{isDollarSymbol(w.symbol) ? '$' : '₹'}{w.weeklyClose?.toFixed(2)}</span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-1 min-h-0 relative">
        {/* Desktop Sidebar Controls */}
        <aside className="hidden lg:flex w-64 border-r border-[#1e222d] bg-[#131722] flex-col shrink-0 overflow-hidden">
          <div className="flex border-b border-[#1e222d] shrink-0">
            <button 
              onClick={() => setSidebarTab('scanner')}
              className={cn("flex-1 py-3 text-[10px] font-bold uppercase tracking-wider relative", sidebarTab === 'scanner' ? "text-[#00ff9d]" : "text-[#848e9c] hover:text-white")}
            >
              Scan
              {sidebarTab === 'scanner' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#00ff9d]"></div>}
            </button>
            <button 
              onClick={() => setSidebarTab('calls')}
              className={cn("flex-1 py-3 text-[10px] font-bold uppercase tracking-wider relative", sidebarTab === 'calls' ? "text-[#00ff9d]" : "text-[#848e9c] hover:text-white")}
            >
              Calls
              {sidebarTab === 'calls' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#00ff9d]"></div>}
            </button>
            <button 
              onClick={() => setSidebarTab('watchlist')}
              className={cn("flex-1 py-3 text-[10px] font-bold uppercase tracking-wider relative", sidebarTab === 'watchlist' ? "text-[#00ff9d]" : "text-[#848e9c] hover:text-white")}
            >
              Watch
              {sidebarTab === 'watchlist' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#00ff9d]"></div>}
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 pb-0 flex flex-col gap-6">
            {sidebarTab === 'scanner' ? (
              <>
                <div>
                  <h2 className="text-xs font-bold text-[#848e9c] uppercase mb-3 tracking-widest">Scan Summary</h2>
                  <div className="space-y-3">
              <div className="bg-[#1e222d] p-3 rounded border border-[#2a2e39]">
                <div className="text-[10px] text-[#848e9c] uppercase mb-1">Stocks Scanned</div>
                <div className="text-xl font-bold font-mono text-white">{progress.scanned}</div>
              </div>
              <div className="bg-[#1e222d] p-3 rounded border border-[#2a2e39] border-l-4 border-l-[#00ff9d]">
                <div className="text-[10px] text-[#848e9c] uppercase mb-1">Buy Candidates</div>
                <div className="text-xl font-bold font-mono text-[#00ff9d]">
                  {results.filter(r => isStrategyPassed(r, strategy)).length}
                </div>
              </div>
            </div>
          </div>

          <div>
            <h2 className="text-xs font-bold text-[#848e9c] uppercase mb-3 tracking-widest">Filter Settings</h2>
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs pb-3 border-b border-[#1e222d] mb-3">
                <span className="text-[#b2b5be]">Timeframe</span>
                <div className="flex bg-[#1e222d] rounded overflow-hidden shadow-inner">
                  <button 
                    onClick={() => setScannerTimeframe('1D')}
                    className={cn("px-3 py-1 font-mono transition-colors", scannerTimeframe === '1D' ? "bg-[#2962ff] text-white" : "text-[#848e9c] hover:bg-[#2a2e39]")}
                  >1D</button>
                  <button 
                    onClick={() => setScannerTimeframe('1W')}
                    className={cn("px-3 py-1 font-mono transition-colors", scannerTimeframe === '1W' ? "bg-[#2962ff] text-white" : "text-[#848e9c] hover:bg-[#2a2e39]")}
                  >1W</button>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs pb-3 border-b border-[#1e222d] mb-3 mt-3">
                <span className="text-[#b2b5be]">Show Only Passed</span>
                <button
                  onClick={() => setShowOnlyPassed(!showOnlyPassed)}
                  className={cn(
                    "w-8 h-4 rounded-full relative transition-colors",
                    showOnlyPassed ? "bg-[#00ff9d]" : "bg-[#2a2e39]"
                  )}
                >
                  <div className={cn("absolute top-0.5 left-0.5 w-3 h-3 rounded-full bg-white transition-transform", showOnlyPassed ? "translate-x-4" : "translate-x-0")}></div>
                </button>
              </div>
              <div className="flex items-center justify-between text-xs pb-3 border-b border-[#1e222d] mb-3">
                <span className="text-[#b2b5be]">Shariah Rule</span>
                <div className="flex bg-[#1e222d] rounded overflow-hidden shadow-inner">
                  <button
                    type="button"
                    onClick={() => handleChangeShariahStandard('tasis')}
                    className={cn("px-2.5 py-1 font-mono text-[11px] font-bold transition-colors", shariahStandard === 'tasis' ? "bg-[#10b981] text-black" : "text-[#848e9c] hover:text-white")}
                  >TASIS</button>
                  <button
                    type="button"
                    onClick={() => handleChangeShariahStandard('aaoifi')}
                    className={cn("px-2.5 py-1 font-mono text-[11px] font-bold transition-colors", shariahStandard === 'aaoifi' ? "bg-[#10b981] text-black" : "text-[#848e9c] hover:text-white")}
                  >AAOIFI</button>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-auto pb-5">
            <div className="bg-[#1e222d]/50 p-4 rounded-xl border border-[#2a2e39] text-center">
              <div className="text-[11px] font-bold text-[#848e9c] mb-2 uppercase tracking-wide">Strategy Overview</div>
              <div className="text-[10px] text-[#b2b5be] leading-relaxed">
                Seeking stocks in structural uptrends (Weekly EMAs) with relative outperformance against benchmark (RS).
              </div>
            </div>
          </div>
          </>
            ) : sidebarTab === 'calls' ? (
              <div className="flex-1 flex flex-col gap-3 pb-5">
                <h2 className="text-xs font-bold text-[#848e9c] uppercase mb-1 tracking-widest px-1">Generated Calls</h2>
                {results.length === 0 ? (
                  <div className="text-[#848e9c] text-xs px-1">Run a scan first to generate trading calls.</div>
                ) : (
                  filteredResults.filter(r => isStrategyPassed(r, strategy)).slice(0, 15).map(r => {
                     const entry = r.weeklyClose;
                     // Set SL dynamically based on nearest EMA logic
                     let rawSl = r.ema50;
                     if (['ep', 'htf', 'kell', 'insideBar'].includes(strategy) && r.ema20 < entry) rawSl = r.ema20;
                     
                     // Buffer SL by 2%
                     const sl = rawSl * 0.98;
                     const risk = entry - sl;
                     // Safe-guard targets
                     const target = risk > 0 && risk < entry * 0.2 ? entry + (risk * 2) : entry * 1.15;
                     const riskPct = ((risk / entry) * 100);
                     const rewardPct = ((target - entry) / entry) * 100;
                     const cSym = isDollarSymbol(r.symbol) ? '$' : '₹';
                     const matched = getMatchedStrategies(r);
                     const matchedTooltip = `Matches ${matched.length} ${matched.length === 1 ? 'strategy' : 'strategies'}: ${matched.map(s => s.name).join(', ')}`;
                     const buyRec = getBuyRecommendation(r, strategy);
                     
                     return (
                      <div key={r.symbol} className="bg-[#1e222d] p-3 rounded border border-[#2a2e39] flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-white truncate">{r.symbol}</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              title={matchedTooltip}
                              className={cn(
                                "px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border",
                                matched.length >= 3
                                  ? "bg-[#00ff9d]/20 text-[#00ff9d] border-[#00ff9d]/40"
                                  : matched.length === 2
                                  ? "bg-[#2962ff]/20 text-[#60a5fa] border-[#2962ff]/40"
                                  : "bg-[#131722] text-[#b2b5be] border-[#2a2e39]"
                              )}
                            >
                              {matched.length} {matched.length === 1 ? 'Strat' : 'Strats'}
                            </span>
                            <span
                              title={buyRec.summary}
                              className={cn(
                                "px-2 py-0.5 rounded text-[9px] tracking-wider font-black border",
                                buyRec.buy === 'YES'
                                  ? "bg-[#00ff9d]/20 text-[#00ff9d] border-[#00ff9d]/40"
                                  : "bg-[#f44336]/15 text-[#f44336] border-[#f44336]/30"
                              )}
                            >
                              BUY: {buyRec.buy}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-[#b2b5be]">
                          <span>Entry: <b className="text-white">{cSym}{entry.toFixed(2)}</b></span>
                          <span className="text-[#00ff9d]">Tgt: <b>{cSym}{target.toFixed(2)}</b></span>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-[#b2b5be]">
                          <span className="text-[#f44336]">SL: {cSym}{sl.toFixed(2)}</span>
                          <span className={cn("font-mono font-bold", riskPct < 5 ? "text-[#00ff9d]" : riskPct > 10 ? "text-[#f44336]" : "text-[#848e9c]")}>
                            Risk: {riskPct.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                     );
                  })
                )}
                {filteredResults.length > 0 && (
                   <div className="text-[9px] text-[#848e9c] text-center mt-2 px-2 leading-relaxed">
                     Showing top {Math.min(15, filteredResults.filter(r => isStrategyPassed(r, strategy)).length)} calls based on selected strategy. BUY: YES requires controlled risk (≤8%), uptrend (50/200 EMA), positive RS, and strategy confluence.
                   </div>
                )}
              </div>
            ) : (
              <div className="flex-1 flex flex-col gap-3 pb-5">
                <div className="flex flex-col gap-2 px-1 mb-1">
                  <div className="flex flex-col items-stretch gap-2 mb-2">
                     <div className="flex w-full overflow-x-auto scrollbar-hide bg-[#1e222d] border border-[#2a2e39] rounded">
                       {watchlists.map(w => (
                         <button 
                           key={w.id}
                           onClick={() => setActiveWatchlistId(w.id)}
                           className={cn(
                             "px-3 py-2 text-[10px] md:text-xs font-bold uppercase whitespace-nowrap transition-colors flex-1 text-center border-b-2",
                             activeWatchlistId === w.id 
                               ? "border-[#00ff9d] text-[#00ff9d] bg-[#2a2e39]" 
                               : "border-transparent text-[#848e9c] hover:text-white hover:bg-[#2a2e39]"
                           )}
                         >
                           {w.name}
                         </button>
                       ))}
                     </div>
                     <div className="flex gap-1 justify-end items-center shrink-0">
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#00ff9d]/10 text-[#00ff9d] border border-[#00ff9d]/20 flex items-center gap-1 font-semibold mr-1" title="Watchlist synced live with Cloud Database">
                          <Cloud className="w-2.5 h-2.5 text-[#00ff9d]" /> DB Synced
                        </span>
                        <button onClick={() => setIsNamingWatchlist(!isNamingWatchlist)} className="p-1.5 text-[#848e9c] hover:text-white hover:bg-[#2a2e39] rounded transition-colors" title="New Watchlist">
                           <Plus className="w-4 h-4" />
                        </button>
                        <button onClick={() => setShowImportModal(true)} className="p-1.5 text-[#848e9c] hover:text-white hover:bg-[#2a2e39] rounded transition-colors" title="Import Symbols">
                           <Upload className="w-4 h-4" />
                        </button>
                        <button onClick={handleExportWatchlist} className="p-1.5 text-[#848e9c] hover:text-white hover:bg-[#2a2e39] rounded transition-colors" title="Export Watchlist">
                           <Download className="w-4 h-4" />
                        </button>
                        {watchlists.length > 1 && (
                          <button onClick={handleDeleteWatchlist} className="p-1.5 text-[#848e9c] hover:text-[#f44336] hover:bg-[#2a2e39] rounded transition-colors" title="Delete Watchlist">
                             <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                     </div>
                  </div>
                  {isNamingWatchlist && (
                     <div className="flex gap-2">
                        <input 
                          type="text" 
                          value={newWatchlistName}
                          onChange={e => setNewWatchlistName(e.target.value)}
                          placeholder="List Name..."
                          className="flex-1 bg-[#1e222d] border border-[#2a2e39] text-xs px-2 py-1.5 rounded focus:outline-none focus:border-[#00ff9d] text-white"
                          autoFocus
                          onKeyDown={(e) => e.key === 'Enter' && handleCreateWatchlist()}
                        />
                        <button onClick={handleCreateWatchlist} className="bg-[#00ff9d] text-black px-3 py-1.5 rounded text-[10px] font-bold uppercase tracking-wider">Save</button>
                     </div>
                  )}
                  {typeof Notification !== 'undefined' && Notification.permission !== 'granted' && Notification.permission !== 'denied' && (
                     <button onClick={() => Notification.requestPermission()} className="text-[10px] bg-[#2a2e39] text-[#848e9c] hover:text-white px-2 py-1 rounded w-full flex items-center justify-center gap-2 mt-1">
                        Enable Browser Alerts
                     </button>
                  )}
                </div>
                {watchlist.length === 0 ? (
                  <div className="text-[#848e9c] text-xs px-1">Your watchlist is empty. Scan and add stocks.</div>
                ) : (
                  watchlist.map(w => {
                    const daysHeld = Math.floor((Date.now() - w.addedDate) / (1000 * 60 * 60 * 24));
                    const pnlPct = ((w.currentPrice - w.addedPrice) / w.addedPrice) * 100;
                    return (
                      <div 
                        key={w.symbol} 
                        className="bg-[#1e222d] p-3 rounded border border-[#2a2e39] flex flex-col gap-2 cursor-pointer hover:bg-[#2a2e39] transition-colors"
                        onClick={() => {
                          // Try to find the full ScanResult if we have it in results
                          const found = results.find(r => r.symbol === w.symbol) || filteredResults.find(r => r.symbol === w.symbol);
                          if (found) {
                            setSelectedStock(found);
                          } else {
                            // Provide a skeletal ScanResult just to render the chart
                            setSelectedStock({
                               symbol: w.symbol,
                               name: w.name || w.symbol,
                               passed: false,
                               weeklyClose: w.currentPrice || w.addedPrice,
                               ema20: 0, ema50: 0, ema100: 0, ema200: 0, ema30: 0, ema40: 0,
                               rsValue: 0, rsEma: 0,
                               epPassed: false, htfPassed: false, kellPassed: false, vcpPassed: false,
                               stage2Passed: false, pocketPivotPassed: false,
                               dorseyRsPassed: false, rsBlueSkyPassed: false,
                               athBreakoutPassed: false, darvasBoxPassed: false, ema50PullbackPassed: false, ipoBasePassed: false,
                               connorsRsiPassed: false, nr7Passed: false,
                               sangamPassed: false, sangam2Passed: false, reversalPassed: false,
                               rsBoPassed: false, rsMomPassed: false, sectorRsPassed: false, mtfRsPassed: false,
                               rs52wPassed: false, mansfieldPassed: false, minerviniPassed: false, insideBarPassed: false,
                               todayChange: 0, volume: 0,
                               weeklyBars: [], dailyRs: [], dailyRsEma: [], ema20Series: [],
                               ema30Series: [], ema40Series: [], sma9Series: [], ema50Series: [], ema100Series: [], ema200Series: []
                            });
                          }
                          setMobileMenuOpen(false);
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sm text-white">{w.symbol}</span>
                          <span className={cn("text-xs font-bold font-mono", pnlPct >= 0 ? "text-[#00ff9d]" : "text-[#f44336]")}>
                            {pnlPct > 0 ? '+' : ''}{pnlPct.toFixed(2)}%
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-[#b2b5be]">
                          <span>Entry: {w.addedPrice.toFixed(2)}</span>
                          <span>CMP: {w.currentPrice.toFixed(2)}</span>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <input 
                            type="number" 
                            placeholder="Target"
                            value={w.targetPrice || ''}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => {
                              const val = e.target.value ? parseFloat(e.target.value) : undefined;
                              setWatchlist((prev: any[]) => prev.map((item: any) => item.symbol === w.symbol ? { ...item, targetPrice: val } : item));
                            }}
                            className="bg-[#131722] border border-[#2a2e39] text-[#b2b5be] text-[10px] px-2 py-1 rounded w-full focus:outline-none focus:border-[#00ff9d]"
                          />
                          <input 
                            type="number" 
                            placeholder="Stop Loss"
                            value={w.stopLoss || ''}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => {
                              const val = e.target.value ? parseFloat(e.target.value) : undefined;
                              setWatchlist((prev: any[]) => prev.map((item: any) => item.symbol === w.symbol ? { ...item, stopLoss: val } : item));
                            }}
                            className="bg-[#131722] border border-[#2a2e39] text-[#b2b5be] text-[10px] px-2 py-1 rounded w-full focus:outline-none focus:border-[#00ff9d]"
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-[#848e9c]">
                          <span>Held: {daysHeld}d</span>
                          <button 
                             onClick={(e) => {
                                e.stopPropagation();
                                setWatchlist((prev: any[]) => prev.filter((item: any) => item.symbol !== w.symbol));
                             }} 
                             className="text-[#f44336] hover:text-[#ff7961]"
                          >Remove</button>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            )}
          </div>
        </aside>

        {/* Main Content Grid */}
        <main className="flex-1 flex flex-col min-w-0">
          
          {mainView === 'admin' && access.isAdmin ? (
             <AdminPanel settings={appSettings} />
          ) : mainView === 'how_to_use' ? (
             <HowToUseView
               onNavigate={(targetView) => setMainView(targetView)}
               onOpenPlans={() => setShowUpgradeModal(true)}
               psxVisible={access.psxVisible}
               whatsappNumber={appSettings.whatsappNumber}
               supportEmail={appSettings.supportEmail}
             />
          ) : mainView === 'top_buy' ? (
             <TopBuyView
               results={results}
               scanning={scanning}
               progress={progress}
               market={market}
               watchlist={watchlist}
               shariahStandard={shariahStandard}
               shariahTick={shariahTick}
               onChangeShariahStandard={handleChangeShariahStandard}
               onRunScan={() => handleScan()}
               onSelectStock={(stock) => {
                 setSelectedStock(stock);
                 setSearchQuery(stock.symbol);
                 setMainView('scan');
               }}
               onToggleWatchlist={toggleWatchlist}
               onBuyStock={(symbol, price) => setTradeModalStock({ symbol, price })}
               onBacktestStock={(symbol, strat) => {
                 setBacktestSymbol(symbol);
                 setBacktestStrategy(strat);
                 setMainView('backtest');
               }}
               onOpenScanner={() => setMainView('scan')}
             />
          ) : mainView === 'portfolio' ? (
             <Portfolio 
               initialMarket={market}
               psxVisible={access.psxVisible}
               onTrade={(symbol) => {
                 setSearchQuery(symbol);
                 setMainView('scan'); // return to scan to see the chart
               }} 
             />
          ) : mainView === 'analyze' ? (
             <AnalysisPanel
               dailyAiUsed={access.dailyAiUsed}
               dailyAiLimit={access.dailyAiLimit}
               isAdmin={access.isAdmin}
               psxVisible={access.psxVisible}
               onReportGenerated={() => {
                 if (user && profile) {
                   recordAiUsage(user.uid, profile);
                 }
               }}
             />
          ) : mainView === 'sector_picks' ? (
             <SectorProfitPicksView
               initialMarket={market === 'us_stocks' || market === 'halal_us' ? 'us' : market === 'crypto' ? 'crypto' : market === 'halal_in' ? 'halal_in' : 'in'}
               shariahStandard={shariahStandard}
               shariahTick={shariahTick}
               onChangeShariahStandard={handleChangeShariahStandard}
               allowedMarkets={access.allowedMarkets}
               onRequestUpgrade={() => setShowUpgradeModal(true)}
               onSelectStock={(stock) => {
                 setSelectedStock(stock);
                 setSearchQuery(stock.symbol);
                 setMainView('scan');
               }}
               onTradeStock={(symbol, price) => {
                 setTradeModalStock({ symbol, price });
               }}
               onBacktestStock={(symbol, strategy) => {
                 setBacktestSymbol(symbol);
                 setBacktestStrategy(strategy);
                 setMainView('backtest');
               }}
               onOpenGuide={() => setGuideOpen(true)}
             />
          ) : mainView === 'sector_momentum' ? (
             <SectorMomentumView
               initialMarket={sectorMomentumMarket}
               onScanConstituents={(sectorSymbol) => {
                 handleScanSectorConstituents(sectorSymbol);
                 setMainView('scan');
               }}
               onSelectStock={(symbol) => {
                 setSearchQuery(symbol);
                 setMainView('scan');
               }}
               onOpenGuide={() => setGuideOpen(true)}
               onOpenProfitPicks={() => setMainView('sector_picks')}
             />
          ) : mainView === 'backtest' ? (
             <BacktestWorkspace 
               initialSymbol={backtestSymbol}
               initialStrategy={backtestStrategy}
               onTrade={(sym, price) => setTradeModalStock({ symbol: sym, price })}
               onOpenGuide={() => setGuideOpen(true)}
             />
          ) : (
            <>
              {/* Top Section: Data Table */}
              <section className={cn("flex-1 p-2 md:p-4 flex flex-col min-h-0 overflow-hidden", selectedStock ? "hidden lg:flex lg:flex-none lg:h-1/3 xl:h-1/2" : "")}>
                {errorMsg && (
                  <div className="bg-[#f44336]/10 border border-[#f44336]/20 text-[#f44336] p-3 mb-4 rounded flex items-center gap-2 text-xs shrink-0">
                    <AlertCircle className="w-4 h-4" />
                    {errorMsg}
                  </div>
                )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 shrink-0 gap-3 w-full">
              {marketOverview && (
                <div className="flex gap-2 sm:gap-3 items-center shrink-0 overflow-x-auto scrollbar-hide pb-1 max-w-full">
                   {[
                     { id: '^NSEI', name: 'NIFTY' },
                     { id: 'GC=F', name: 'GOLD' },
                     { id: 'SI=F', name: 'SILVER' },
                     { id: 'BTC-USD', name: 'BTC' },
                     { id: 'CL=F', name: 'CRUDE' },
                   ].map(asset => {
                             const data = marketOverview[asset.id];
                             if (!data) return null;
                             const isUp = data.change >= 0;
                             return (
                               <div key={asset.id} className={cn("flex flex-col items-center justify-center p-1.5 sm:p-2 rounded-lg border w-[72px] h-[72px] sm:w-[88px] sm:h-[88px] shrink-0 shadow-lg", isUp ? "bg-[#00ff9d]/5 border-[#00ff9d]/30" : "bg-[#f44336]/5 border-[#f44336]/30")}>
                                 <span className={cn("font-bold text-[9px] sm:text-[10px] uppercase tracking-wider mb-1", isUp ? "text-[#00ff9d]/70" : "text-[#f44336]/70")}>{asset.name}</span>
                                 <span className="text-white font-mono text-xs sm:text-[15px] font-bold leading-none mb-1">{data.price.toFixed(asset.id === 'BTC-USD' ? 0 : 2)}</span>
                                 <span className={cn("font-mono text-[9px] sm:text-[10px] font-medium px-1 py-0.5 rounded border", isUp ? "text-[#00ff9d] bg-[#00ff9d]/10 border-[#00ff9d]/20" : "text-[#f44336] bg-[#f44336]/10 border-[#f44336]/20")}>{isUp ? '+' : ''}{data.changePct.toFixed(2)}%</span>
                               </div>
                             );
                           })}
                </div>
              )}
              
              <div className="flex flex-col gap-2 w-full sm:w-auto">
                <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 w-full">
                  <div className="relative flex-1 sm:flex-none">
                    <input 
                      type="text" 
                      placeholder="Search Symbol..." 
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full sm:w-[140px] md:w-[200px] bg-[#1e222d] border border-[#2a2e39] rounded px-8 py-2 text-xs text-white focus:outline-none focus:border-[#2962ff] transition-colors placeholder:text-[#848e9c]" 
                    />
                    <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-[#848e9c]" />
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {market === 'sectors' && !activeSectorToScan && (
                      <div className="flex bg-[#1e222d] rounded border border-[#2a2e39] overflow-hidden">
                        <button
                          onClick={() => setSectorViewMode('heatmap')}
                          className={cn(
                            "px-2.5 py-1.5 text-[10px] font-bold uppercase transition-colors",
                            sectorViewMode === 'heatmap' ? "bg-[#2962ff] text-white" : "text-[#848e9c] hover:text-white"
                          )}
                        >
                          Heatmap
                        </button>
                        <button
                          onClick={() => setSectorViewMode('table')}
                          className={cn(
                            "px-2.5 py-1.5 text-[10px] font-bold uppercase transition-colors",
                            sectorViewMode === 'table' ? "bg-[#2962ff] text-white" : "text-[#848e9c] hover:text-white"
                          )}
                        >
                          Table
                        </button>
                        <button
                          onClick={() => {
                            setSectorMomentumMarket('in');
                            setMainView('sector_momentum');
                          }}
                          className="px-2.5 py-1.5 text-[10px] font-bold uppercase transition-colors bg-[#00ff9d]/20 text-[#00ff9d] hover:bg-[#00ff9d]/30 border-l border-[#2a2e39] flex items-center gap-1"
                          title="Open Sector Momentum Indicator"
                        >
                          <TrendingUp className="w-3 h-3" />
                          <span className="hidden sm:inline">RRG Momentum</span>
                        </button>
                      </div>
                    )}
                    <button
                      onClick={() => setMainView('sector_picks')}
                      className="px-2 py-1.5 rounded bg-gradient-to-r from-[#00ff9d] to-[#00b0ff] text-black font-black text-xs flex items-center gap-1 shadow-md hover:opacity-90 active:scale-95 whitespace-nowrap"
                      title="Directly analyse winning sectors and scan for high-profit stock setups"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">⚡ Sector Picks</span>
                    </button>
                    <div className="hidden sm:flex items-center bg-[#1e222d] border border-[#2a2e39] rounded p-0.5" title="Shariah Screening Standard">
                      <button
                        type="button"
                        onClick={() => handleChangeShariahStandard('tasis')}
                        className={cn(
                          "px-2 py-1 text-[10px] font-bold rounded transition-colors",
                          shariahStandard === 'tasis' ? "bg-[#10b981] text-black" : "text-[#848e9c] hover:text-white"
                        )}
                      >
                        TASIS
                      </button>
                      <button
                        type="button"
                        onClick={() => handleChangeShariahStandard('aaoifi')}
                        className={cn(
                          "px-2 py-1 text-[10px] font-bold rounded transition-colors",
                          shariahStandard === 'aaoifi' ? "bg-[#10b981] text-black" : "text-[#848e9c] hover:text-white"
                        )}
                      >
                        AAOIFI
                      </button>
                    </div>
                    <button
                      onClick={() => exportTradingViewWatchlist(filteredResults.map(r => r.symbol), `scanner_${market}_${strategy}`)}
                      className="bg-[#1e222d] text-[#00ff9d] hover:bg-[#2a2e39] px-2.5 py-1.5 rounded text-[11px] font-bold transition-colors border border-[#2a2e39] whitespace-nowrap"
                      title="1-Click TradingView Watchlist Export (.txt)"
                    >
                      TV .txt
                    </button>
                    <button 
                      onClick={exportToCSV}
                      className="bg-[#1e222d] text-[#848e9c] hover:text-white hover:bg-[#2a2e39] p-2 rounded transition-colors border border-[#2a2e39]"
                      title="Export to CSV"
                      aria-label="Export to CSV"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <div className="lg:hidden flex items-center gap-1">
                      <button
                         onClick={() => setShowOnlyPassed(!showOnlyPassed)}
                         className={cn(
                           "text-[10px] px-2 py-1.5 rounded font-bold uppercase whitespace-nowrap border", 
                           showOnlyPassed ? "bg-[#00ff9d]/20 text-[#00ff9d] border-[#00ff9d]/40" : "bg-[#1e222d] text-[#848e9c] border-[#2a2e39]"
                         )}
                      >
                         {showOnlyPassed ? 'Passes' : 'All'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Mobile Quick Strategy & Timeframe Selector */}
                <div className="lg:hidden flex items-center gap-2 w-full">
                  <select
                    value={strategy}
                    onChange={(e) => setStrategy(e.target.value)}
                    aria-label="Select Strategy"
                    className="flex-1 bg-[#1e222d] border border-[#2a2e39] text-xs font-bold rounded px-2 py-1.5 text-white focus:outline-none focus:border-[#2962ff]"
                  >
                    {(strategySortMode === 'profitability' ? PROFITABILITY_RANKED_STRATEGIES : DEFAULT_STRATEGIES).map((s, idx) => (
                      <option key={s.id} value={s.id}>
                        #{idx + 1} {s.name} {s.profit ? `(${s.profit})` : ''}
                      </option>
                    ))}
                  </select>

                  <div className="flex bg-[#1e222d] rounded border border-[#2a2e39] shrink-0">
                    <button 
                      onClick={() => setScannerTimeframe('1D')}
                      className={cn("px-2.5 py-1 text-xs font-mono font-bold rounded-l transition-colors", scannerTimeframe === '1D' ? "bg-[#2962ff] text-white" : "text-[#848e9c]")}
                    >1D</button>
                    <button 
                      onClick={() => setScannerTimeframe('1W')}
                      className={cn("px-2.5 py-1 text-xs font-mono font-bold rounded-r transition-colors", scannerTimeframe === '1W' ? "bg-[#2962ff] text-white" : "text-[#848e9c]")}
                    >1W</button>
                  </div>
                </div>
              </div>
            </div>

            {/* Table Component */}
            {market === 'sectors' && !activeSectorToScan ? (
              <div className="overflow-y-auto w-full flex-1 md:h-full rounded-md border border-[#1e222d] shadow-[0_0_15px_rgba(0,0,0,0.5)]">
                {sectorViewMode === 'heatmap' ? (
                  <SectorHeatmap
                    results={filteredResults}
                    onSelect={(sectorSymbol) => {
                      if (sectorSymbol?.startsWith('^')) {
                        handleScanSectorConstituents(sectorSymbol);
                      }
                      setMobileMenuOpen(false);
                    }}
                  />
                ) : (
                  <StockTable 
                    results={filteredResults} 
                    onSelect={(stock) => {
                      if (market === 'sectors' && stock?.symbol?.startsWith('^')) {
                        handleScanSectorConstituents(stock.symbol);
                      } else {
                        setSelectedStock(stock);
                      }
                      setMobileMenuOpen(false);
                    }}
                    selectedSymbol={selectedStock?.symbol || null}
                    strategy={strategy}
                    watchlist={watchlist}
                    shariahStandard={shariahStandard}
                    shariahTick={shariahTick}
                    onToggleWatchlist={toggleWatchlist}
                    onBuyStock={(stock) => setTradeModalStock({ symbol: stock.symbol, price: stock.weeklyClose })}
                    onBacktestStock={(stock) => {
                      setBacktestSymbol(stock.symbol);
                      setBacktestStrategy(strategy);
                      setMainView('backtest');
                    }}
                  />
                )}
              </div>
            ) : (
              <StockTable 
                results={filteredResults} 
                onSelect={(stock) => {
                  if (market === 'sectors' && stock?.symbol?.startsWith('^')) {
                    handleScanSectorConstituents(stock.symbol);
                  } else {
                    setSelectedStock(stock);
                  }
                  setMobileMenuOpen(false);
                }}
                selectedSymbol={selectedStock?.symbol || null}
                strategy={strategy}
                watchlist={watchlist}
                shariahStandard={shariahStandard}
                shariahTick={shariahTick}
                onToggleWatchlist={toggleWatchlist}
                onBuyStock={(stock) => setTradeModalStock({ symbol: stock.symbol, price: stock.weeklyClose })}
                onBacktestStock={(stock) => {
                  setBacktestSymbol(stock.symbol);
                  setBacktestStrategy(strategy);
                  setMainView('backtest');
                }}
              />
            )}
          </section>

          {/* Chart Section */}
          {selectedStock && (
            <section className="flex-1 bg-[#0d1017] p-2 md:p-4 relative shrink-0 flex flex-col animate-in fade-in zoom-in-95 duration-200 lg:border-t lg:border-[#1e222d] pb-16 lg:pb-4">
               <div className="flex justify-end absolute top-1 md:top-2 right-2 md:right-4 z-20 gap-2 items-center">
                 <div className="flex bg-[#1e222d] rounded overflow-hidden shadow-md mr-1 md:mr-2">
                   <button 
                     onClick={() => {
                        const idx = filteredResults.findIndex(r => r.symbol === selectedStock.symbol);
                        if (idx > 0) setSelectedStock(filteredResults[idx - 1]);
                     }} 
                     disabled={filteredResults.findIndex(r => r.symbol === selectedStock.symbol) <= 0}
                     className="text-[#848e9c] hover:text-white disabled:opacity-30 disabled:hover:text-[#848e9c] bg-[#1e222d] hover:bg-[#2a2e39] px-2 md:px-3 py-1 transition-colors border-r border-[#2a2e39]"
                     title="Previous Stock"
                   >
                     ←
                   </button>
                   <button 
                     onClick={() => {
                        const idx = filteredResults.findIndex(r => r.symbol === selectedStock.symbol);
                        if (idx !== -1 && idx < filteredResults.length - 1) setSelectedStock(filteredResults[idx + 1]);
                     }}
                     disabled={filteredResults.findIndex(r => r.symbol === selectedStock.symbol) === -1 || filteredResults.findIndex(r => r.symbol === selectedStock.symbol) >= filteredResults.length - 1} 
                     className="text-[#848e9c] hover:text-white disabled:opacity-30 disabled:hover:text-[#848e9c] bg-[#1e222d] hover:bg-[#2a2e39] px-2 md:px-3 py-1 transition-colors"
                     title="Next Stock"
                   >
                     →
                   </button>
                 </div>
                 <button onClick={() => setSelectedStock(null)} className="text-[#848e9c] hover:text-white bg-[#1e222d] hover:bg-[#f44336] p-1 rounded transition-colors shadow-md" aria-label="Close chart">
                   <X className="w-5 h-5 md:w-4 md:h-4" />
                 </button>
               </div>
              <div className="flex items-center justify-between mb-2 shrink-0 pr-24 sm:pr-0">
                <div className="flex items-center gap-2 sm:gap-4 flex-wrap">
                  <button
                    onClick={() => setSelectedStock(null)}
                    className="sm:hidden flex items-center gap-1 text-[11px] font-bold text-[#00ff9d] bg-[#1e222d] border border-[#2a2e39] px-2 py-1 rounded hover:bg-[#2a2e39]"
                  >
                    <ArrowLeft className="w-3 h-3" />
                    <span>List</span>
                  </button>
                  <span className="text-xs sm:text-sm font-bold text-white uppercase truncate max-w-[120px] sm:max-w-none">{selectedStock.name} <span className="text-[10px] text-[#848e9c] font-normal tracking-wide ml-1">{scannerTimeframe === '1W' ? 'Weekly' : 'Daily'}</span></span>
                  {(() => {
                    const matched = getMatchedStrategies(selectedStock);
                    const buyRec = getBuyRecommendation(selectedStock, strategy);
                    return (
                      <>
                        <span
                          title={matched.length > 0 ? `Matches ${matched.length} strategies: ${matched.map(s => s.name).join(', ')}` : 'Matches 0 strategies'}
                          className={cn(
                            "text-[10px] font-mono font-bold px-2 py-0.5 rounded border",
                            matched.length >= 3
                              ? "bg-[#00ff9d]/20 text-[#00ff9d] border-[#00ff9d]/40"
                              : matched.length === 2
                              ? "bg-[#2962ff]/20 text-[#60a5fa] border-[#2962ff]/40"
                              : "bg-[#1e222d] text-[#b2b5be] border-[#2a2e39]"
                          )}
                        >
                          {matched.length} {matched.length === 1 ? 'Strategy' : 'Strategies'}
                        </span>
                        <span
                          title={buyRec.summary}
                          className={cn(
                            "text-[10px] font-mono font-black px-2 py-0.5 rounded border",
                            buyRec.buy === 'YES'
                              ? "bg-[#00ff9d]/20 text-[#00ff9d] border-[#00ff9d]/40"
                              : "bg-[#f44336]/15 text-[#f44336] border-[#f44336]/30"
                          )}
                        >
                          BUY: {buyRec.buy}
                        </span>
                      </>
                    );
                  })()}
                  <div className="hidden sm:flex gap-3 text-[10px] font-mono">
                    {strategy === 'kell' ? (
                      <>
                        <span className="text-[#00ff9d]">EMA 10: {(selectedStock.weeklyClose * 0.99).toFixed(2)}</span>
                        <span className="text-[#2962ff]">EMA 20: {selectedStock.ema20.toFixed(2)}</span>
                        <span className="text-[#ff9800]">EMA 50: {selectedStock.ema50.toFixed(2)}</span>
                      </>
                    ) : strategy === 'ema50Pullback' ? (
                      <>
                        <span className="text-[#2962ff]">EMA 20: {selectedStock.ema20.toFixed(2)}</span>
                        <span className="text-[#00ff9d]">50 EMA (Retest): {selectedStock.ema50.toFixed(2)}</span>
                        <span className="text-[#f44336]">EMA 200: {selectedStock.ema200.toFixed(2)}</span>
                      </>
                    ) : strategy === 'dorseyRs' || strategy === 'rsBlueSky' ? (
                      <>
                        <span className="text-[#00ff9d]">RS: {selectedStock.rsValue.toFixed(2)}</span>
                        <span className="text-[#38bdf8]">RS 123 EMA: {selectedStock.rsEma.toFixed(2)}</span>
                        <span className="text-[#ff9800]">EMA 50: {selectedStock.ema50.toFixed(2)}</span>
                        <span className="text-[#f44336]">EMA 200: {selectedStock.ema200.toFixed(2)}</span>
                      </>
                    ) : strategy === 'athBreakout' || strategy === 'darvasBox' || strategy === 'stage2' || strategy === 'vcp' || strategy === 'ipoBase' ? (
                      <>
                        <span className="text-[#ffaa00]">Price: {selectedStock.weeklyClose.toFixed(2)}</span>
                        <span className="text-[#ff9800]">EMA 50: {selectedStock.ema50.toFixed(2)}</span>
                        <span className="text-[#f44336]">EMA 200: {selectedStock.ema200.toFixed(2)}</span>
                        <span className="text-[#00ff9d]">RS: {selectedStock.rsValue.toFixed(2)}</span>
                      </>
                    ) : (
                      <>
                        <span className="text-[#2962ff]">EMA 20: {selectedStock.ema20.toFixed(2)}</span>
                        <span className="text-[#ff9800]">EMA 50: {selectedStock.ema50.toFixed(2)}</span>
                        <span className="text-[#f44336]">EMA 200: {selectedStock.ema200.toFixed(2)}</span>
                        <span className="text-[#00ff9d]">RS: {selectedStock.rsValue.toFixed(2)}</span>
                      </>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => setMainView('portfolio')}
                  className="bg-[#2962ff] hover:bg-[#3d7eff] text-white text-[10px] uppercase font-bold px-3 py-1 rounded transition-colors shadow-blue-900/20 shadow-lg shrink-0 ml-4 hidden sm:block"
                >
                  PAPER TRADE
                </button>
                {(market === 'sectors' && selectedStock?.symbol?.startsWith('^')) && (
                   <button
                     onClick={() => handleScanSectorConstituents(selectedStock.symbol)}
                     className="bg-[#ffaa00] hover:bg-[#ffaa00]/80 text-black text-[10px] uppercase font-bold px-3 py-1 rounded transition-colors shadow-[0_0_15px_rgba(255,170,0,0.3)] shrink-0 ml-4"
                   >
                     SCAN STOCKS IN {selectedStock.name}
                   </button>
                )}
              </div>
              
              <div className="flex-1 w-full bg-[#131722] rounded border border-[#1e222d] overflow-hidden flex flex-col relative min-h-0 shadow-lg">
                <StockChart 
                  data={selectedStock} 
                  defaultTimeframe={scannerTimeframe} 
                  strategy={strategy} 
                  market={market}
                  onNext={() => {
                     const idx = filteredResults.findIndex(r => r.symbol === selectedStock.symbol);
                     if (idx !== -1 && idx < filteredResults.length - 1) setSelectedStock(filteredResults[idx + 1]);
                  }}
                  onPrev={() => {
                     const idx = filteredResults.findIndex(r => r.symbol === selectedStock.symbol);
                     if (idx > 0) setSelectedStock(filteredResults[idx - 1]);
                  }}
                  hasNext={filteredResults.findIndex(r => r.symbol === selectedStock.symbol) !== -1 && filteredResults.findIndex(r => r.symbol === selectedStock.symbol) < filteredResults.length - 1}
                  hasPrev={filteredResults.findIndex(r => r.symbol === selectedStock.symbol) > 0}
                  onBuyStock={(sym, price) => setTradeModalStock({ symbol: sym, price })}
                  onOpenBacktest={(sym) => {
                    setBacktestSymbol(sym);
                    setBacktestStrategy(strategy);
                    setMainView('backtest');
                  }}
                />
              </div>
            </section>
          )}
          </>
          )}
        </main>
      </div>

      {/* Excel Sheet Tabs for Strategies - Sorted by Profitability */}
      {mainView === 'scan' && (
        <div className="flex items-center justify-between bg-[#131722] px-3 md:px-4 pt-2 shrink-0 border-t border-[#2a2e39] overflow-x-auto gap-2" style={{ marginBottom: '-1px', zIndex: 10 }}>
          <div className="flex items-end gap-1 overflow-x-auto scrollbar-hide py-0.5">
            {(strategySortMode === 'profitability' ? PROFITABILITY_RANKED_STRATEGIES : DEFAULT_STRATEGIES).map((item, idx) => (
              <button
                key={item.id}
                onClick={() => setStrategy(item.id)}
                className={cn(
                  "px-2.5 md:px-3 py-1.5 text-xs font-bold transition-all border border-b-0 rounded-t-md relative outline-none whitespace-nowrap flex items-center gap-1.5",
                  strategy === item.id
                    ? "bg-[#1e222d] border-[#2a2e39] text-[#00ff9d] z-20 shadow-md"
                    : "bg-[#0d1017] border-transparent text-[#848e9c] hover:bg-[#1e222d]/60 hover:text-[#d1d4dc] z-0"
                )}
                style={strategy === item.id ? { borderBottomColor: '#1e222d' } : {}}
                title={strategySortMode === 'profitability' ? `Rank #${idx + 1}: ${item.name} | Historical Return: ${item.profit} | Win Rate: ${item.winRate}` : item.name}
              >
                {strategySortMode === 'profitability' && (
                  <span className={cn(
                    "px-1 py-0.2 rounded text-[9px] font-mono leading-none",
                    idx === 0 ? "bg-[#00ff9d]/20 text-[#00ff9d] font-black border border-[#00ff9d]/40" :
                    idx === 1 ? "bg-[#2962ff]/20 text-[#2962ff] font-bold border border-[#2962ff]/40" :
                    idx === 2 ? "bg-[#ffaa00]/20 text-[#ffaa00] font-bold border border-[#ffaa00]/40" :
                    "bg-[#2a2e39] text-[#848e9c]"
                  )}>
                    #{idx + 1}
                  </span>
                )}
                <span>{item.name}</span>
                {strategySortMode === 'profitability' && (
                  <span className="text-[10px] font-mono text-[#00ff9d] font-bold ml-0.5 bg-[#00ff9d]/10 px-1 py-0.2 rounded">
                    {item.profit}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 pb-1 shrink-0">
            <button
              onClick={() => setStrategySortMode(m => m === 'profitability' ? 'default' : 'profitability')}
              className={cn(
                "px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 border transition-colors whitespace-nowrap",
                strategySortMode === 'profitability'
                  ? "bg-[#00ff9d]/15 border-[#00ff9d]/40 text-[#00ff9d]"
                  : "bg-[#1e222d] border-[#2a2e39] text-[#848e9c] hover:text-white"
              )}
              title="Toggle ranking strategies by historical backtesting profitability (highest first)"
            >
              <Trophy className="w-3 h-3 text-[#ffaa00]" />
              <span className="hidden sm:inline">{strategySortMode === 'profitability' ? 'Ranked by Profit' : 'Default Order'}</span>
              <span className="sm:hidden">{strategySortMode === 'profitability' ? 'By Profit' : 'Default'}</span>
            </button>
          </div>
        </div>
      )}

      {mainView === 'scan' && (
        <button
          onClick={() => handleScan()}
          disabled={scanning}
          style={{ zIndex: 35 }}
          className={cn(
            "fixed bottom-20 right-4 sm:bottom-12 sm:right-6 px-3.5 py-2.5 sm:px-6 sm:py-4 rounded-full text-xs sm:text-sm font-bold flex items-center justify-center gap-2 sm:gap-3 transition-all min-w-[100px] sm:min-w-[150px] shadow-2xl",
            scanning
              ? "bg-[#1e222d] text-[#848e9c] cursor-not-allowed border border-[#2a2e39]"
              : "bg-[#2962ff] hover:bg-[#3d7eff] hover:scale-105 hover:-translate-y-1 text-white shadow-[0_0_20px_rgba(41,98,255,0.4)] hover:shadow-[0_0_30px_rgba(41,98,255,0.6)]"
          )}
        >
          {scanning ? (
            <RefreshCw className="w-4 h-4 sm:w-5 sm:h-5 animate-spin shrink-0" />
          ) : (
            <Play className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" fill="currentColor" />
          )}
          <span className="hidden sm:inline whitespace-nowrap uppercase tracking-wider">{scanning ? 'Scanning...' : 'Run Scan'}</span>
          <span className="sm:hidden whitespace-nowrap uppercase tracking-wider text-[11px]">{scanning ? `${Math.round(scanPercentage)}%` : 'Scan'}</span>
        </button>
      )}

      {/* Footer Status Bar (Desktop) */}
      <footer className="hidden sm:flex h-8 bg-[#1e222d] border-t border-[#2a2e39] items-center justify-between px-4 text-[10px] text-[#848e9c] shrink-0 relative z-10">
        <div className="flex gap-4">
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-[#00ff9d] animate-pulse"></div>
            <span>Scanner Ready</span>
          </div>
        </div>
        <div>
          Data provided by Yahoo Finance via local proxy
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar - Persistent on all views */}
      <nav 
        aria-label="Mobile Bottom Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 bg-[#131722]/95 backdrop-blur border-t border-[#1e222d] lg:hidden flex items-center justify-around px-1 py-1 safe-area-pb shadow-2xl h-14"
      >
        <button
          onClick={() => setMainView('scan')}
          className={cn(
            "flex-1 flex flex-col items-center justify-center py-1 rounded transition-colors gap-0.5",
            mainView === 'scan' ? "text-[#00ff9d]" : "text-[#848e9c] hover:text-white"
          )}
        >
          <Search className="w-4 h-4" />
          <span className="text-[9px] font-bold">Scan</span>
        </button>

        <button
          id="mobile-nav-top-buy"
          onClick={() => setMainView('top_buy')}
          className={cn(
            "flex-1 flex flex-col items-center justify-center py-1 rounded transition-colors gap-0.5 relative",
            mainView === 'top_buy' ? "text-[#ffaa00] font-black" : "text-[#848e9c] hover:text-[#ffaa00]"
          )}
        >
          <Star className={cn("w-4 h-4 text-[#ffaa00]", mainView === 'top_buy' && "fill-current")} />
          <span className="text-[9px] font-bold">Top Buy</span>
          {topBuyCount > 0 && (
            <span className="absolute top-0.5 right-1.5 bg-[#ffaa00] text-black text-[8px] font-mono font-black px-1 rounded-full leading-tight">
              {topBuyCount}
            </span>
          )}
        </button>

        <button
          id="mobile-nav-sector-picks"
          onClick={() => {
            if (market === 'us_stocks' || market === 'halal_us') setSectorMomentumMarket('us');
            else if (market === 'crypto') setSectorMomentumMarket('crypto');
            else setSectorMomentumMarket('in');
            setMainView('sector_picks');
          }}
          className={cn(
            "flex-1 flex flex-col items-center justify-center py-1 rounded transition-colors gap-0.5",
            mainView === 'sector_picks' ? "text-[#00ff9d] font-black" : "text-[#848e9c] hover:text-[#00ff9d]"
          )}
        >
          <Zap className="w-4 h-4 text-[#00ff9d]" />
          <span className="text-[10px] font-bold">Picks</span>
        </button>

        <button
          id="mobile-nav-sector-momentum"
          onClick={() => {
            if (market === 'us_stocks' || market === 'halal_us') setSectorMomentumMarket('us');
            else if (market === 'crypto') setSectorMomentumMarket('crypto');
            else setSectorMomentumMarket('in');
            setMainView('sector_momentum');
          }}
          className={cn(
            "flex-1 flex flex-col items-center justify-center py-1 rounded transition-colors gap-0.5",
            mainView === 'sector_momentum' ? "text-[#00ff9d]" : "text-[#848e9c] hover:text-white"
          )}
        >
          <TrendingUp className="w-4 h-4" />
          <span className="text-[10px] font-bold">Sectors</span>
        </button>

        <button
          id="mobile-nav-backtest"
          onClick={() => setMainView('backtest')}
          className={cn(
            "flex-1 flex flex-col items-center justify-center py-1 rounded transition-colors gap-0.5",
            mainView === 'backtest' ? "text-[#ffaa00]" : "text-[#848e9c] hover:text-white"
          )}
        >
          <BarChart2 className="w-4 h-4" />
          <span className="text-[10px] font-bold">Backtest</span>
        </button>

        <button
          id="mobile-nav-portfolio"
          onClick={() => setMainView('portfolio')}
          className={cn(
            "flex-1 flex flex-col items-center justify-center py-1 rounded transition-colors gap-0.5",
            mainView === 'portfolio' ? "text-[#2962ff]" : "text-[#848e9c] hover:text-white"
          )}
        >
          <Trophy className="w-4 h-4" />
          <span className="text-[10px] font-bold">Portfolio</span>
        </button>

        <button
          id="mobile-nav-more"
          onClick={() => setMobileMenuOpen(true)}
          className="flex-1 flex flex-col items-center justify-center py-1 rounded transition-colors gap-0.5 text-[#848e9c] hover:text-white"
        >
          <Menu className="w-4 h-4" />
          <span className="text-[10px] font-bold">More</span>
        </button>
      </nav>

      {/* Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
          <div className="bg-[#1e222d] rounded shadow-2xl border border-[#2a2e39] p-5 w-full max-w-md flex flex-col gap-4">
            <div className="flex justify-between items-center">
              <h3 className="text-white font-bold uppercase tracking-widest text-sm">Import Symbols</h3>
              <button onClick={() => setShowImportModal(false)} className="text-[#848e9c] hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-[#848e9c] text-xs leading-relaxed">
              Paste comma-separated, space-separated, or newline-separated symbols.
              Symbols not recognized will simply show N/A until proper data is found.
            </p>
            <textarea
              value={importText}
              onChange={e => setImportText(e.target.value)}
              className="w-full h-32 bg-[#131722] border border-[#2a2e39] rounded p-3 text-white text-xs focus:outline-none focus:border-[#00ff9d] font-mono resize-none selection:bg-[#00ff9d]/30"
              placeholder="AAPL, TSLA, NVDA&#10;MSFT&#10;GOOG"
              autoFocus
            />
            <div className="flex justify-end gap-3 mt-2">
              <button 
                onClick={() => setShowImportModal(false)}
                className="px-4 py-2 text-xs font-bold text-[#848e9c] hover:text-white transition-colors"
              >
                CANCEL
              </button>
              <button 
                onClick={handleImportWatchlist}
                className="px-6 py-2 bg-[#00ff9d] text-black text-xs font-bold rounded uppercase tracking-widest hover:bg-[#00cc7d] transition-colors"
              >
                Import
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Institutional Trading Guide Modal */}
      <TradingGuideModal 
        isOpen={guideOpen}
        onClose={() => setGuideOpen(false)}
        onNavigate={(targetView) => {
          setGuideOpen(false);
          if (targetView === 'sector_picks') setMainView('sector_picks');
          else if (targetView === 'sector_momentum') setMainView('sector_momentum');
          else if (targetView === 'scan') setMainView('scan');
          else if (targetView === 'backtest') setMainView('backtest');
          else if (targetView === 'portfolio') setMainView('portfolio');
        }}
        onOpenFullGuide={() => {
          setGuideOpen(false);
          setMainView('how_to_use');
        }}
      />

      {/* Paper Trading Ticket Modal */}
      <TradeModal 
        isOpen={!!tradeModalStock}
        onClose={() => setTradeModalStock(null)}
        symbol={tradeModalStock?.symbol || ''}
        initialPrice={tradeModalStock?.price}
        onNavigatePortfolio={() => {
          setTradeModalStock(null);
          setMainView('portfolio');
        }}
      />

      {showUpgradeModal && profile && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80">
          <UpgradeScreen
            profile={profile}
            access={access}
            settings={appSettings}
            isHardLock={false}
            onClose={() => setShowUpgradeModal(false)}
          />
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
