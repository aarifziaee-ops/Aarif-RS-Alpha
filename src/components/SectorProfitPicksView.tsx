import React, { useState, useEffect, useMemo } from 'react';
import { safeFetchJson } from '../lib/api';
import {
  TrendingUp,
  TrendingDown,
  Zap,
  ShieldCheck,
  Target,
  ArrowUpRight,
  Sparkles,
  BarChart2,
  LineChart,
  ShoppingCart,
  Layers,
  Filter,
  RefreshCw,
  Search,
  CheckCircle2,
  SlidersHorizontal,
  ChevronRight,
  BookOpen,
  Award,
  Flame,
  PieChart,
  HelpCircle,
  ExternalLink,
  ChevronDown
} from 'lucide-react';
import {
  SectorMomentumData,
  SectorMomentumItem,
  ScanResult,
  SECTOR_CONSTITUENTS,
  NON_HALAL_IN_EXCLUSIONS,
  isDollarSymbol,
  getCurrencySymbol,
  isStrategyPassed,
  getBuyRecommendation
} from '../lib/types';
import {
  evaluateShariahCompliance,
  prefetchShariahMetrics,
  ShariahStandard
} from '../lib/shariah';
import type { MarketScope } from '../lib/subscription';
import { runScan } from '../lib/scanner';
import { cn } from './StockTable';

export interface SectorProfitPicksViewProps {
  onSelectStock: (stock: ScanResult) => void;
  onTradeStock: (symbol: string, price?: number) => void;
  onBacktestStock: (symbol: string, strategy: string) => void;
  onOpenGuide: () => void;
  initialMarket?: 'in' | 'us' | 'crypto' | 'halal_in' | 'in_smallmicro';
  shariahStandard?: ShariahStandard;
  shariahTick?: number;
  onChangeShariahStandard?: (std: ShariahStandard) => void;
  allowedMarkets?: MarketScope[];
  onRequestUpgrade?: () => void;
}

export interface WinningStrategyMeta {
  id: string;
  name: string;
  profitPct: string;
  winRate: string;
  rank: number;
  description: string;
  badgeColor: string;
}

export const WINNING_STRATEGIES_RANKED: WinningStrategyMeta[] = [
  {
    id: 'athBreakout',
    name: 'Multi-Year / ATH Breakout',
    profitPct: '+68.2%',
    winRate: '54%',
    rank: 1,
    description: 'Indian market favorite: Multi-year / 52W high breakout on 2x+ volume with zero overhead supply',
    badgeColor: 'bg-[#f59e0b]/20 text-[#f59e0b] border-[#f59e0b]/40'
  },
  {
    id: 'ep',
    name: 'Episodic Pivot (EP)',
    profitPct: '+64.8%',
    winRate: '44%',
    rank: 2,
    description: 'Post-earnings / fundamental catalyst gap & surge with explosive institutional volume',
    badgeColor: 'bg-[#ffaa00]/20 text-[#ffaa00] border-[#ffaa00]/40'
  },
  {
    id: 'dorseyRs',
    name: 'Tom Dorsey RS Multi-Bagger',
    profitPct: '+61.5%',
    winRate: '58%',
    rank: 3,
    description: 'Dorsey Wright: RS > 123 EMA + Double Top Buy Signal in Column of X (High-Profit Multi-Bagger)',
    badgeColor: 'bg-[#3b82f6]/20 text-[#3b82f6] border-[#3b82f6]/40'
  },
  {
    id: 'ipoBase',
    name: 'IPO / Fresh Base Breakout',
    profitPct: '+59.6%',
    winRate: '56%',
    rank: 4,
    description: 'Young market leader clearing its first 10-25 week consolidation base with institutional volume',
    badgeColor: 'bg-[#f43f5e]/20 text-[#f43f5e] border-[#f43f5e]/40'
  },
  {
    id: 'htf',
    name: 'High Tight Flag (HTF)',
    profitPct: '+58.2%',
    winRate: '53%',
    rank: 5,
    description: '45%+ rapid advance followed by narrow consolidation (<23% depth) & breakout',
    badgeColor: 'bg-[#00ff9d]/20 text-[#00ff9d] border-[#00ff9d]/40'
  },
  {
    id: 'rsBlueSky',
    name: 'RS Blue Sky Leader',
    profitPct: '+57.4%',
    winRate: '55%',
    rank: 6,
    description: 'Relative Strength hits new 52-week high BEFORE stock price breaks out (Classic multi-bagger precursor)',
    badgeColor: 'bg-[#06b6d4]/20 text-[#06b6d4] border-[#06b6d4]/40'
  },
  {
    id: 'darvasBox',
    name: 'Darvas Box Breakout',
    profitPct: '+53.8%',
    winRate: '58%',
    rank: 7,
    description: 'Nicolas Darvas step-ladder rectangular consolidation breakout with volume expansion',
    badgeColor: 'bg-[#8b5cf6]/20 text-[#8b5cf6] border-[#8b5cf6]/40'
  },
  {
    id: 'kell',
    name: 'Oliver Kell 10/20 EMA Crossback',
    profitPct: '+52.4%',
    winRate: '62%',
    rank: 8,
    description: 'Bullish 10/20 EMA ribbon pullback, test, and reversal expansion candle',
    badgeColor: 'bg-[#2962ff]/20 text-[#2962ff] border-[#2962ff]/40'
  },
  {
    id: 'vcp',
    name: 'Minervini VCP (SEPA)',
    profitPct: '+49.6%',
    winRate: '59%',
    rank: 9,
    description: 'Stage 2 uptrend with progressive volatility contraction & volume dry-up',
    badgeColor: 'bg-[#a855f7]/20 text-[#a855f7] border-[#a855f7]/40'
  },
  {
    id: 'insideBar',
    name: 'Inside Bar Breakout',
    profitPct: '+48.5%',
    winRate: '68%',
    rank: 10,
    description: 'Volatility contraction inside prior range before institutional breakout',
    badgeColor: 'bg-[#eab308]/20 text-[#eab308] border-[#eab308]/40'
  },
  {
    id: 'ema50Pullback',
    name: '50 EMA Golden Pullback',
    profitPct: '+47.2%',
    winRate: '64%',
    rank: 11,
    description: 'Super-Trend low-risk pullback to rising 50 EMA on light volume with bullish reversal bounce',
    badgeColor: 'bg-[#10b981]/20 text-[#10b981] border-[#10b981]/40'
  },
  {
    id: 'stage2',
    name: 'Stan Weinstein Stage 2 Breakout',
    profitPct: '+46.3%',
    winRate: '48%',
    rank: 12,
    description: 'Breakout from Stage 1 base above rising 200 EMA + RS line outperforming',
    badgeColor: 'bg-[#ec4899]/20 text-[#ec4899] border-[#ec4899]/40'
  },
  {
    id: 'pocketPivot',
    name: 'Pocket Pivot Early-Entry',
    profitPct: '+41.5%',
    winRate: '59%',
    rank: 13,
    description: 'Early accumulation inside base; up-volume exceeds largest down-day volume of last 10 bars',
    badgeColor: 'bg-[#14b8a6]/20 text-[#14b8a6] border-[#14b8a6]/40'
  },
  {
    id: 'connorsRsi',
    name: 'Larry Connors RSI(2) Mean Reversion',
    profitPct: '+51.2%',
    winRate: '76%',
    rank: 14,
    description: '#1 Quant Win Rate (76%): Extreme RSI(2) < 10 oversold panic dip in bull trend above 200 EMA with rapid mean-reversion snapback',
    badgeColor: 'bg-[#10b981]/20 text-[#10b981] border-[#10b981]/40'
  },
  {
    id: 'nr7',
    name: 'Toby Crabel NR7 Volatility Breakout',
    profitPct: '+54.6%',
    winRate: '69%',
    rank: 15,
    description: '#2 Quant Win Rate (69%): Narrowest range in 7 days compression coil breaking out on volume above rising 50 EMA',
    badgeColor: 'bg-[#6366f1]/20 text-[#6366f1] border-[#6366f1]/40'
  }
];

export interface EnrichedStockPick {
  stock: ScanResult;
  parentSector: {
    symbol: string;
    name: string;
    quadrant: string;
    excessReturnPct: number;
    momentumScore: number;
  };
  matchedStrategies: WinningStrategyMeta[];
  topStrategy: WinningStrategyMeta;
  entryPrice: number;
  stopLoss: number;
  target1: number;
  target2: number;
  riskPct: number;
  rewardRiskRatio: number;
  profitPotentialPct: number;
  maxProfitPotentialPct: number;
  convictionScore: number;
  convictionLabel: string;
}

export function SectorProfitPicksView({
  onSelectStock,
  onTradeStock,
  onBacktestStock,
  onOpenGuide,
  initialMarket = 'in',
  shariahStandard = 'tasis',
  shariahTick = 0,
  onChangeShariahStandard,
  allowedMarkets = ['IN', 'US', 'CRYPTO'],
  onRequestUpgrade
}: SectorProfitPicksViewProps) {
  const [market, setMarket] = useState<'in' | 'us' | 'crypto' | 'halal_in' | 'in_smallmicro'>(initialMarket);
  const [sectorTimeframe, setSectorTimeframe] = useState<'1mo' | '3mo' | '6mo'>('3mo');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [localShariahTick, setLocalShariahTick] = useState(0);
  
  // Pipeline State
  const [loadingSectors, setLoadingSectors] = useState<boolean>(false);
  const [scanningStocks, setScanningStocks] = useState<boolean>(false);
  const [scanProgress, setScanProgress] = useState<{ current: number; total: number; stage: string }>({
    current: 0,
    total: 0,
    stage: 'Idle'
  });
  const [error, setError] = useState<string | null>(null);

  // Data State
  const [sectorData, setSectorData] = useState<SectorMomentumData | null>(null);
  const [rawScanResults, setRawScanResults] = useState<ScanResult[]>([]);
  const [winningPicks, setWinningPicks] = useState<EnrichedStockPick[]>([]);
  
  // Filters & Sorting
  const [selectedStrategyFilter, setSelectedStrategyFilter] = useState<string>('all_winning');
  const [selectedSectorFilter, setSelectedSectorFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [minProfitFilter, setMinProfitFilter] = useState<number>(0);
  const [sortBy, setSortBy] = useState<'profit' | 'conviction' | 'rr' | 'change'>('profit');

  // Load sectors and run analysis
  const runDirectAnalysis = async () => {
    setError(null);
    setLoadingSectors(true);
    setScanProgress({ current: 0, total: 100, stage: 'Step 1/3: Analyzing Sectors via RRG & Relative Strength...' });

    try {
      // Step 1: Fetch Sector Momentum data
      const marketParam = market === 'halal_in' ? 'in' : market;
      const secData = await safeFetchJson<SectorMomentumData>(`/api/sector-momentum?market=${marketParam}&timeframe=${sectorTimeframe}`, {
        retries: 2,
        retryDelayMs: 600
      });
      setSectorData(secData);
      setLoadingSectors(false);

      // Step 2: Extract Top Winning Sectors
      // Priority: Quadrant = LEADING or IMPROVING, or Excess Return > 0
      let winningSectors = secData.sectors.filter(s => s.quadrant === 'LEADING' || s.quadrant === 'IMPROVING' || s.excessReturnPct > 0);
      
      // Fallback: If entire market is in a sharp drawdown, take top 4 highest relative strength sectors
      if (winningSectors.length === 0) {
        winningSectors = [...secData.sectors].sort((a, b) => b.excessReturnPct - a.excessReturnPct).slice(0, 4);
      } else {
        // Sort winning sectors by excess return descending
        winningSectors.sort((a, b) => b.excessReturnPct - a.excessReturnPct);
      }

      setScanProgress({
        current: 25,
        total: 100,
        stage: `Step 2/3: Identified ${winningSectors.length} Winning Sectors (${winningSectors.slice(0, 3).map(s => s.name).join(', ')})...`
      });

      // Gather constituent stocks from these winning sectors
      const stockSectorMap = new Map<string, SectorMomentumItem>();
      const symbolsToScanSet = new Set<string>();

      winningSectors.forEach(sec => {
        const constituents = SECTOR_CONSTITUENTS[sec.symbol] || [];
        constituents.forEach(sym => {
          if (!symbolsToScanSet.has(sym)) {
            symbolsToScanSet.add(sym);
            stockSectorMap.set(sym, sec);
          }
        });
      });

      let symbolsList = Array.from(symbolsToScanSet);

      // Pre-exclude non-permissible businesses when scanning Halal IN
      if (market === 'halal_in') {
        symbolsList = symbolsList.filter(s => !NON_HALAL_IN_EXCLUSIONS.has(s.toUpperCase()));
      }

      if (symbolsList.length === 0) {
        throw new Error('No constituent stocks found for the identified winning sectors.');
      }

      // Step 3: Run Technical & Winning Strategy Scan on constituents
      setScanningStocks(true);
      setScanProgress({
        current: 0,
        total: symbolsList.length,
        stage: `Step 3/3: Evaluating ${symbolsList.length} stocks across high-profit strategies...`
      });

      const scanResults = await runScan(
        (scanned, total) => {
          setScanProgress({
            current: scanned,
            total,
            stage: `Evaluating ${scanned}/${total} stocks from top sectors...`
          });
        },
        '1W',
        market === 'crypto' ? 'crypto' : (market === 'us' ? 'us_stocks' : 'stocks'),
        undefined,
        symbolsList
      );

      setRawScanResults(scanResults);

      // Prefetch verified Shariah balance-sheet ratios for Indian stocks
      const indianSyms = scanResults.map(s => s.symbol).filter(sym => sym.endsWith('.NS'));
      if (indianSyms.length > 0) {
        await prefetchShariahMetrics(indianSyms, () => setLocalShariahTick(t => t + 1));
      }

      // Step 4: Enrich and filter stocks that pass winning strategies
      const enriched: EnrichedStockPick[] = [];

      scanResults.forEach(stock => {
        const parentSec = stockSectorMap.get(stock.symbol) || {
          symbol: 'UNKNOWN',
          name: 'General Market',
          quadrant: 'LEADING',
          excessReturnPct: 5.0,
          momentumScore: 70
        } as SectorMomentumItem;

        // Check which winning strategies it passed
        const matchedStrats: WinningStrategyMeta[] = [];
        WINNING_STRATEGIES_RANKED.forEach(strat => {
          if (isStrategyPassed(stock, strat.id)) {
            matchedStrats.push(strat);
          }
        });

        // Only include if it passed at least one winning strategy
        if (matchedStrats.length > 0) {
          // Sort matched strategies by rank (rank 1 is best)
          matchedStrats.sort((a, b) => a.rank - b.rank);
          const topStrat = matchedStrats[0];

          // Levels calculation
          const entryPrice = stock.weeklyClose;
          const stopLoss = stock.dynamicSl || (entryPrice * 0.94);
          const riskDistance = Math.max(entryPrice - stopLoss, entryPrice * 0.02);
          const riskPct = Number(((riskDistance / entryPrice) * 100).toFixed(1));
          
          // Targets: Target 1 (2:1 R:R) and Target 2 (3.5:1 R:R runner)
          const target1 = Number((entryPrice + (riskDistance * 2.2)).toFixed(2));
          const target2 = Number((entryPrice + (riskDistance * 3.8)).toFixed(2));
          const profitPotentialPct = Number((((target1 - entryPrice) / entryPrice) * 100).toFixed(1));
          const maxProfitPotentialPct = Number((((target2 - entryPrice) / entryPrice) * 100).toFixed(1));
          const rewardRiskRatio = Number((riskDistance > 0 ? (target1 - entryPrice) / riskDistance : 2.2).toFixed(1));

          // Conviction Score (60 - 99)
          let conviction = 65;
          // Sector bonus
          if (parentSec.quadrant === 'LEADING') conviction += 14;
          else if (parentSec.quadrant === 'IMPROVING') conviction += 10;
          if (parentSec.excessReturnPct > 10) conviction += 6;
          else if (parentSec.excessReturnPct > 0) conviction += 3;

          // Strategy rank bonus
          if (topStrat.rank <= 3) conviction += 12;
          else if (topStrat.rank <= 6) conviction += 8;
          else conviction += 4;

          // Multi-strategy confluence bonus
          if (matchedStrats.length >= 3) conviction += 8;
          else if (matchedStrats.length >= 2) conviction += 4;

          // Technical strength bonus
          if (stock.todayChange > 0) conviction += 3;
          if (stock.rsValue > stock.rsEma) conviction += 5;

          conviction = Math.min(Math.max(conviction, 60), 99);

          const convictionLabel = conviction >= 92 
            ? '🔥 High Conviction Leader' 
            : conviction >= 82 
              ? '⭐ Prime Trend Setup' 
              : '💎 Solid Momentum Candidate';

          enriched.push({
            stock,
            parentSector: {
              symbol: parentSec.symbol,
              name: parentSec.name,
              quadrant: parentSec.quadrant,
              excessReturnPct: parentSec.excessReturnPct,
              momentumScore: parentSec.momentumScore
            },
            matchedStrategies: matchedStrats,
            topStrategy: topStrat,
            entryPrice,
            stopLoss,
            target1,
            target2,
            riskPct,
            rewardRiskRatio,
            profitPotentialPct,
            maxProfitPotentialPct,
            convictionScore: conviction,
            convictionLabel
          });
        }
      });

      // Default sort by conviction & profit
      enriched.sort((a, b) => b.convictionScore - a.convictionScore);
      setWinningPicks(enriched);

    } catch (err: any) {
      console.warn('[SectorProfitPicks] Sector analysis notice:', err?.message || err);
      const cleanError = err?.message?.includes('Failed to fetch')
        ? 'Network request temporarily unavailable. Please retry.'
        : (err?.message || 'Notice occurred during sector analysis.');
      setError(cleanError);
    } finally {
      setLoadingSectors(false);
      setScanningStocks(false);
    }
  };

  // Auto-run analysis when market or timeframe changes
  useEffect(() => {
    runDirectAnalysis();
  }, [market, sectorTimeframe]);

  // Filtered & Sorted Picks
  const displayedPicks = useMemo(() => {
    return winningPicks
      .filter(item => {
        if (market === 'halal_in') {
          const evalRes = evaluateShariahCompliance(item.stock.symbol, shariahStandard, item.stock.sector);
          if (evalRes.status !== 'PASS') return false;
        }

        // Strategy filter
        if (selectedStrategyFilter === 'top3') {
          if (!item.matchedStrategies.some(s => s.rank <= 3)) return false;
        } else if (selectedStrategyFilter !== 'all_winning') {
          if (!item.matchedStrategies.some(s => s.id === selectedStrategyFilter)) return false;
        }

        // Sector filter
        if (selectedSectorFilter !== 'ALL') {
          if (item.parentSector.symbol !== selectedSectorFilter) return false;
        }

        // Min profit filter
        if (minProfitFilter > 0 && item.profitPotentialPct < minProfitFilter) {
          return false;
        }

        // Search query
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchSym = item.stock.symbol.toLowerCase().includes(q);
          const matchName = item.stock.name.toLowerCase().includes(q);
          const matchSec = item.parentSector.name.toLowerCase().includes(q);
          const matchStrat = item.matchedStrategies.some(s => s.name.toLowerCase().includes(q));
          if (!matchSym && !matchName && !matchSec && !matchStrat) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'profit') return b.profitPotentialPct - a.profitPotentialPct;
        if (sortBy === 'conviction') return b.convictionScore - a.convictionScore;
        if (sortBy === 'rr') {
          const recA = getBuyRecommendation({ ...a.stock, riskPct: a.riskPct }, a.topStrategy.id);
          const recB = getBuyRecommendation({ ...b.stock, riskPct: b.riskPct }, b.topStrategy.id);
          return ((recB.buy === 'YES' ? 1000 : 0) + recB.score) - ((recA.buy === 'YES' ? 1000 : 0) + recA.score);
        }
        if (sortBy === 'change') return b.stock.todayChange - a.stock.todayChange;
        return 0;
      });
  }, [winningPicks, market, shariahStandard, shariahTick, localShariahTick, selectedStrategyFilter, selectedSectorFilter, searchQuery, minProfitFilter, sortBy]);

  // Extract winning sectors from sectorData
  const activeWinningSectors = useMemo(() => {
    if (!sectorData) return [];
    return sectorData.sectors
      .filter(s => s.quadrant === 'LEADING' || s.quadrant === 'IMPROVING' || s.excessReturnPct > 0)
      .sort((a, b) => b.excessReturnPct - a.excessReturnPct);
  }, [sectorData]);

  const isBusy = loadingSectors || scanningStocks;

  return (
    <div className="flex flex-col h-full bg-[#0d1017] text-[#d1d4dc] overflow-y-auto pb-24 lg:pb-6">
      {/* Top Banner / HUD Header */}
      <div className="border-b border-[#2a2e39] bg-gradient-to-r from-[#131722] via-[#171c28] to-[#131722] p-4 md:px-6 md:py-5 shrink-0">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-[#00ff9d]/15 text-[#00ff9d] border border-[#00ff9d]/30 flex items-center gap-1">
                <Zap className="w-3 h-3 text-[#00ff9d]" /> Direct Sector Alpha Engine
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#2962ff]/15 text-[#2962ff] border border-[#2962ff]/30">
                Winning Strategy Filtered
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono text-[#848e9c] bg-[#1e222d] border border-[#2a2e39]">
                RRG + RS Alignment
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-black text-white tracking-tight flex items-center gap-2">
              <span>Direct Sector & High-Profit Stock Picks</span>
              <Flame className="w-5 h-5 text-[#ffaa00]" />
            </h1>
            <p className="text-xs md:text-sm text-[#848e9c] mt-0.5 max-w-2xl">
              Automatically discovers leading sectors, aggregates their constituent stocks, and filters trade setups triggering the highest-profit historical strategies.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            {/* Market Switcher */}
            <div className="flex items-center bg-[#1e222d] border border-[#2a2e39] rounded p-0.5">
              <button
                onClick={() => setMarket('in')}
                disabled={isBusy}
                className={cn(
                  "px-2.5 py-1 text-xs font-bold rounded transition-colors",
                  market === 'in' ? "bg-[#2962ff] text-white" : "text-[#848e9c] hover:text-white"
                )}
              >
                🇮🇳 Nifty
              </button>
              <button
                onClick={() => {
                  if (!allowedMarkets.includes('US')) { onRequestUpgrade?.(); return; }
                  setMarket('us');
                }}
                disabled={isBusy}
                className={cn(
                  "px-2.5 py-1 text-xs font-bold rounded transition-colors",
                  market === 'us' ? "bg-[#2962ff] text-white" : "text-[#848e9c] hover:text-white",
                  !allowedMarkets.includes('US') && "opacity-60"
                )}
              >
                {allowedMarkets.includes('US') ? '🇺🇸 US S&P' : '🔒 US S&P'}
              </button>
              <button
                onClick={() => {
                  if (!allowedMarkets.includes('CRYPTO')) { onRequestUpgrade?.(); return; }
                  setMarket('crypto');
                }}
                disabled={isBusy}
                className={cn(
                  "px-2.5 py-1 text-xs font-bold rounded transition-colors",
                  market === 'crypto' ? "bg-[#2962ff] text-white" : "text-[#848e9c] hover:text-white",
                  !allowedMarkets.includes('CRYPTO') && "opacity-60"
                )}
              >
                {allowedMarkets.includes('CRYPTO') ? '🪙 Crypto' : '🔒 Crypto'}
              </button>
              <button
                onClick={() => setMarket('in_smallmicro' as any)}
                disabled={isBusy}
                className={cn(
                  "px-2.5 py-1 text-xs font-bold rounded transition-colors",
                  market === ('in_smallmicro' as any) ? "bg-[#f59e0b] text-black font-extrabold" : "text-[#848e9c] hover:text-white"
                )}
                title="Top high-growth Indian Smallcap & Microcap leaders"
              >
                🚀 IN Small/Micro
              </button>
              <button
                onClick={() => setMarket('halal_in')}
                disabled={isBusy}
                className={cn(
                  "px-2.5 py-1 text-xs font-bold rounded transition-colors",
                  market === 'halal_in' ? "bg-[#00ff9d] text-black font-extrabold" : "text-[#848e9c] hover:text-white"
                )}
                title="Shariah-compliant Indian stocks in winning sectors"
              >
                🌙 Halal IN
              </button>
            </div>

            {onChangeShariahStandard && (
              <div className="flex items-center bg-[#1e222d] border border-[#2a2e39] rounded p-0.5" title="Shariah Screening Standard">
                <button
                  type="button"
                  onClick={() => onChangeShariahStandard('tasis')}
                  className={cn(
                    "px-2 py-1 text-[11px] font-bold rounded transition-colors",
                    shariahStandard === 'tasis' ? "bg-[#10b981] text-black" : "text-[#848e9c] hover:text-white"
                  )}
                >
                  TASIS
                </button>
                <button
                  type="button"
                  onClick={() => onChangeShariahStandard('aaoifi')}
                  className={cn(
                    "px-2 py-1 text-[11px] font-bold rounded transition-colors",
                    shariahStandard === 'aaoifi' ? "bg-[#10b981] text-black" : "text-[#848e9c] hover:text-white"
                  )}
                >
                  AAOIFI
                </button>
              </div>
            )}

            {/* Run Analysis Button */}
            <button
              onClick={runDirectAnalysis}
              disabled={isBusy}
              className={cn(
                "px-4 py-2 rounded text-xs md:text-sm font-black flex items-center gap-2 transition-all shadow-lg",
                isBusy 
                  ? "bg-[#2a2e39] text-[#848e9c] cursor-not-allowed" 
                  : "bg-gradient-to-r from-[#00ff9d] to-[#00b0ff] text-black hover:opacity-95 active:scale-95"
              )}
            >
              <RefreshCw className={cn("w-4 h-4", isBusy && "animate-spin")} />
              <span>{isBusy ? 'Scanning Sectors...' : 'Re-Run Direct Scan'}</span>
            </button>

            {/* Guide Button */}
            <button
              onClick={onOpenGuide}
              className="p-2 rounded bg-[#1e222d] border border-[#2a2e39] hover:bg-[#2a2e39] text-[#ffaa00] transition-colors"
              title="Open Institutional Playbook"
            >
              <BookOpen className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Progress Bar & Status HUD */}
        {isBusy && (
          <div className="max-w-7xl mx-auto mt-4 p-3 bg-[#1e222d]/90 border border-[#2a2e39] rounded-lg shadow-inner animate-pulse">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-bold text-[#00ff9d] flex items-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#00ff9d]" />
                {scanProgress.stage}
              </span>
              <span className="font-mono text-[#848e9c] font-bold">
                {scanProgress.total > 0 ? `${Math.round((scanProgress.current / scanProgress.total) * 100)}%` : 'Processing...'}
              </span>
            </div>
            <div className="w-full bg-[#131722] h-2 rounded-full overflow-hidden border border-[#2a2e39]">
              <div 
                className="bg-gradient-to-r from-[#2962ff] via-[#00ff9d] to-[#00ff9d] h-full transition-all duration-300 rounded-full"
                style={{ width: `${scanProgress.total > 0 ? Math.min(100, Math.round((scanProgress.current / scanProgress.total) * 100)) : 15}%` }}
              />
            </div>
          </div>
        )}

        {/* Leading Sectors Intelligence Banner */}
        {!isBusy && activeWinningSectors.length > 0 && (
          <div className="max-w-7xl mx-auto mt-3.5 pt-3 border-t border-[#2a2e39]/60 flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[#848e9c] flex items-center gap-1 mr-1">
              <Target className="w-3.5 h-3.5 text-[#00ff9d]" />
              Identified Leading Sectors:
            </span>
            {activeWinningSectors.map((sec, idx) => (
              <button
                key={sec.symbol}
                onClick={() => setSelectedSectorFilter(selectedSectorFilter === sec.symbol ? 'ALL' : sec.symbol)}
                className={cn(
                  "px-2.5 py-1 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 border",
                  selectedSectorFilter === sec.symbol
                    ? "bg-[#00ff9d] text-black border-[#00ff9d] shadow-sm"
                    : sec.quadrant === 'LEADING'
                      ? "bg-[#00ff9d]/10 text-[#00ff9d] border-[#00ff9d]/30 hover:bg-[#00ff9d]/20"
                      : "bg-[#2962ff]/10 text-[#2962ff] border-[#2962ff]/30 hover:bg-[#2962ff]/20"
                )}
              >
                <span>{sec.name}</span>
                <span className={cn(
                  "text-[10px] font-mono px-1 rounded",
                  selectedSectorFilter === sec.symbol ? "bg-black/20 text-black font-black" : "bg-black/40 text-white"
                )}>
                  {sec.excessReturnPct >= 0 ? `+${sec.excessReturnPct.toFixed(1)}%` : `${sec.excessReturnPct.toFixed(1)}%`}
                </span>
                <span className={cn(
                  "w-1.5 h-1.5 rounded-full",
                  sec.quadrant === 'LEADING' ? "bg-[#00ff9d]" : "bg-[#2962ff]"
                )} />
              </button>
            ))}
            {selectedSectorFilter !== 'ALL' && (
              <button
                onClick={() => setSelectedSectorFilter('ALL')}
                className="text-[11px] text-[#848e9c] hover:text-white underline ml-1"
              >
                Show All Sectors
              </button>
            )}
          </div>
        )}
      </div>

      {/* Filter & Control Bar */}
      <div className="border-b border-[#2a2e39] bg-[#131722] px-4 md:px-6 py-3 shrink-0">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Strategy Filter Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-hide py-0.5">
            <button
              onClick={() => setSelectedStrategyFilter('all_winning')}
              className={cn(
                "px-2.5 py-1 rounded text-xs font-bold whitespace-nowrap transition-colors border",
                selectedStrategyFilter === 'all_winning'
                  ? "bg-[#2962ff] text-white border-[#2962ff]"
                  : "bg-[#1e222d] text-[#848e9c] border-[#2a2e39] hover:text-white"
              )}
            >
              All Winning Strategies
            </button>
            <button
              onClick={() => setSelectedStrategyFilter('top3')}
              className={cn(
                "px-2.5 py-1 rounded text-xs font-bold whitespace-nowrap transition-colors border flex items-center gap-1",
                selectedStrategyFilter === 'top3'
                  ? "bg-[#ffaa00] text-black border-[#ffaa00] font-black"
                  : "bg-[#1e222d] text-[#ffaa00] border-[#ffaa00]/30 hover:bg-[#ffaa00]/10"
              )}
            >
              <Award className="w-3 h-3 shrink-0" />
              <span className="hidden sm:inline">Top 3 Strategies (EP, HTF, Kell 10/20)</span>
              <span className="sm:hidden">Top 3 Strats</span>
            </button>
            {WINNING_STRATEGIES_RANKED.map(strat => (
              <button
                key={strat.id}
                onClick={() => setSelectedStrategyFilter(strat.id)}
                className={cn(
                  "px-2.5 py-1 rounded text-xs font-bold whitespace-nowrap transition-colors border flex items-center gap-1",
                  selectedStrategyFilter === strat.id
                    ? "bg-[#00ff9d] text-black border-[#00ff9d] font-black"
                    : "bg-[#1e222d] text-[#848e9c] border-[#2a2e39] hover:text-white"
                )}
              >
                <span>#{strat.rank} {strat.name.split(' ')[0]}</span>
                <span className="text-[10px] opacity-75 font-mono">{strat.profitPct}</span>
              </button>
            ))}
          </div>

          {/* Search, Sort, View Toggle */}
          <div className="flex items-center gap-2.5 shrink-0 justify-between md:justify-end">
            {/* Search */}
            <div className="relative w-40 sm:w-48">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#848e9c]" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search symbol..."
                className="w-full bg-[#1e222d] border border-[#2a2e39] rounded pl-8 pr-2.5 py-1 text-xs text-white placeholder-[#848e9c] focus:outline-none focus:border-[#2962ff]"
              />
            </div>

            {/* Sort Dropdown */}
            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value as any)}
              aria-label="Sort stock picks"
              className="bg-[#1e222d] border border-[#2a2e39] text-xs font-bold rounded px-2.5 py-1 text-white focus:outline-none focus:border-[#2962ff]"
            >
              <option value="profit">Sort: Highest Profit %</option>
              <option value="conviction">Sort: Conviction Score</option>
              <option value="rr">Sort: Buy Recommendation (YES)</option>
              <option value="change">Sort: Today's Change %</option>
            </select>

            {/* View Mode Toggle */}
            <div className="flex items-center bg-[#1e222d] border border-[#2a2e39] rounded p-0.5">
              <button
                onClick={() => setViewMode('cards')}
                className={cn(
                  "p-1 rounded text-xs transition-colors",
                  viewMode === 'cards' ? "bg-[#2962ff] text-white" : "text-[#848e9c] hover:text-white"
                )}
                title="Card View"
              >
                <Layers className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={cn(
                  "p-1 rounded text-xs transition-colors",
                  viewMode === 'table' ? "bg-[#2962ff] text-white" : "text-[#848e9c] hover:text-white"
                )}
                title="Table View"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 p-4 md:px-6 md:py-6 max-w-7xl mx-auto w-full">
        {/* Error Message */}
        {error && (
          <div className="mb-6 p-4 rounded-lg bg-[#ff5252]/10 border border-[#ff5252]/30 text-[#ff5252] text-sm flex items-center justify-between">
            <span>{error}</span>
            <button 
              onClick={runDirectAnalysis}
              className="px-3 py-1 rounded bg-[#ff5252] text-white font-bold text-xs"
            >
              Retry
            </button>
          </div>
        )}

        {/* Loading State Placeholder */}
        {isBusy && displayedPicks.length === 0 && (
          <div className="py-20 flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 rounded-2xl bg-[#1e222d] border border-[#2a2e39] flex items-center justify-center mb-4 shadow-xl">
              <RefreshCw className="w-8 h-8 text-[#00ff9d] animate-spin" />
            </div>
            <h3 className="text-lg font-bold text-white mb-1">Direct Institutional Sector Scan in Progress</h3>
            <p className="text-sm text-[#848e9c] max-w-md mb-4">
              Analyzing sector momentum curves, measuring excess return alpha, and executing pattern matching across constituent stocks...
            </p>
            <div className="text-xs font-mono text-[#00ff9d] bg-[#00ff9d]/10 px-3 py-1 rounded border border-[#00ff9d]/20">
              {scanProgress.stage}
            </div>
          </div>
        )}

        {/* Empty State */}
        {!isBusy && displayedPicks.length === 0 && (
          <div className="py-16 px-4 text-center max-w-lg mx-auto bg-[#131722] border border-[#2a2e39] rounded-xl p-8 shadow-xl">
            <Target className="w-12 h-12 text-[#ffaa00] mx-auto mb-3" />
            <h3 className="text-base font-bold text-white mb-1">No Stocks Currently Qualifying for These Exact Filters</h3>
            <p className="text-xs text-[#848e9c] mb-5 leading-relaxed">
              No constituent stocks in the leading sectors currently triggered the chosen strategy filter ({selectedStrategyFilter}). Try switching to <strong>"All Winning Strategies"</strong> or selecting a different market.
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                onClick={() => {
                  setSelectedStrategyFilter('all_winning');
                  setSelectedSectorFilter('ALL');
                  setSearchQuery('');
                }}
                className="px-4 py-2 rounded bg-[#2962ff] text-white text-xs font-bold hover:bg-[#2962ff]/80 transition-colors"
              >
                Reset Filters
              </button>
              <button
                onClick={runDirectAnalysis}
                className="px-4 py-2 rounded bg-[#1e222d] border border-[#2a2e39] text-white text-xs font-bold hover:bg-[#2a2e39] transition-colors"
              >
                Re-Run Scan
              </button>
            </div>
          </div>
        )}

        {/* Results Counter & Stats Bar */}
        {!isBusy && displayedPicks.length > 0 && (
          <div className="mb-4 flex items-center justify-between text-xs text-[#848e9c] flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <span className="font-bold text-white">
                Found <span className="text-[#00ff9d] font-mono text-sm">{displayedPicks.length}</span> High-Profit Trade Setups
              </span>
              <span>across leading sectors</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#00ff9d]" />
                <span>Avg. Expected Profit: <strong className="text-white font-mono">+{(displayedPicks.reduce((acc, p) => acc + p.profitPotentialPct, 0) / displayedPicks.length).toFixed(1)}%</strong></span>
              </span>
              <span className="hidden sm:inline-block text-[#2a2e39]">|</span>
              <span className="hidden sm:flex items-center gap-1.5">
                <span>Buy Ready (YES): <strong className="text-[#00ff9d] font-mono">{displayedPicks.filter(p => getBuyRecommendation({ ...p.stock, riskPct: p.riskPct }, p.topStrategy.id).buy === 'YES').length} / {displayedPicks.length}</strong></span>
              </span>
            </div>
          </div>
        )}

        {/* CARDS VIEW */}
        {!isBusy && viewMode === 'cards' && displayedPicks.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {displayedPicks.map((pick, idx) => {
              const isProfitPositive = pick.stock.todayChange >= 0;
              const curr = (market === 'us' || market === 'crypto' || isDollarSymbol(pick.stock.symbol)) ? '$' : '₹';
              return (
                <div
                  key={pick.stock.symbol}
                  className="bg-[#131722] border border-[#2a2e39] hover:border-[#00ff9d]/50 rounded-xl p-4.5 flex flex-col justify-between transition-all duration-200 shadow-md hover:shadow-xl relative overflow-hidden group"
                >
                  {/* Top Accents */}
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      {/* Parent Sector Badge */}
                      <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                        <span className={cn(
                          "px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1",
                          pick.parentSector.quadrant === 'LEADING'
                            ? "bg-[#00ff9d]/15 text-[#00ff9d] border border-[#00ff9d]/30"
                            : "bg-[#2962ff]/15 text-[#2962ff] border border-[#2962ff]/30"
                        )}>
                          <span className="w-1.5 h-1.5 rounded-full bg-current" />
                          {pick.parentSector.name}
                        </span>
                        <span className="text-[10px] font-mono text-[#848e9c]">
                          Alpha: {pick.parentSector.excessReturnPct >= 0 ? `+${pick.parentSector.excessReturnPct.toFixed(1)}%` : `${pick.parentSector.excessReturnPct.toFixed(1)}%`}
                        </span>
                      </div>

                      {/* Symbol & Name */}
                      <div className="flex items-baseline gap-2">
                        <h3 className="text-lg font-black text-white group-hover:text-[#00ff9d] transition-colors">
                          {pick.stock.symbol}
                        </h3>
                        <span className="text-xs text-[#848e9c] truncate max-w-[120px]">
                          {pick.stock.name}
                        </span>
                      </div>
                    </div>

                    {/* Conviction Badge */}
                    <div className="text-right shrink-0">
                      <div className="flex items-center justify-end gap-1">
                        <span className="text-xs font-mono font-black text-[#00ff9d]">
                          {pick.convictionScore}
                        </span>
                        <span className="text-[10px] text-[#848e9c]">/99</span>
                      </div>
                      <span className="text-[9px] font-bold text-[#ffaa00] uppercase tracking-wider block">
                        {pick.convictionLabel.split(' ')[1] || 'Prime'}
                      </span>
                    </div>
                  </div>

                  {/* Winning Strategy Tag */}
                  <div className="mb-3 p-2.5 rounded-lg bg-[#1e222d] border border-[#2a2e39] flex items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className={cn("px-1.5 py-0.5 rounded text-[10px] font-black border", pick.topStrategy.badgeColor)}>
                          #{pick.topStrategy.rank} {pick.topStrategy.name}
                        </span>
                        {pick.matchedStrategies.length > 1 && (
                          <span className="text-[9px] text-[#848e9c] font-bold bg-[#131722] px-1.5 py-0.5 rounded border border-[#2a2e39]">
                            +{pick.matchedStrategies.length - 1} more
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#848e9c] mt-1 line-clamp-1">
                        {pick.topStrategy.description}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-xs font-mono font-extrabold text-[#00ff9d] block">
                        {pick.topStrategy.profitPct}
                      </span>
                      <span className="text-[9px] font-mono text-[#848e9c]">
                        {pick.topStrategy.winRate} Win
                      </span>
                    </div>
                  </div>

                  {/* Price & Expected Profit Highlight */}
                  <div className="grid grid-cols-2 gap-2 mb-3 bg-[#0d1017] p-2.5 rounded-lg border border-[#2a2e39]/70">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[#848e9c] block font-bold">
                        Entry (CMP)
                      </span>
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-base font-mono font-black text-white">
                          {curr}{pick.entryPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                        <span className={cn(
                          "text-[10px] font-mono font-bold",
                          isProfitPositive ? "text-[#00ff9d]" : "text-[#ff5252]"
                        )}>
                          {isProfitPositive ? `+${pick.stock.todayChange.toFixed(1)}%` : `${pick.stock.todayChange.toFixed(1)}%`}
                        </span>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] uppercase tracking-wider text-[#00ff9d] block font-extrabold flex items-center justify-end gap-1">
                        <Sparkles className="w-3 h-3 text-[#00ff9d]" /> Expected Profit
                      </span>
                      <span className="text-base font-mono font-black text-[#00ff9d]">
                        +{pick.profitPotentialPct}%
                      </span>
                    </div>
                  </div>

                  {/* Trade Setup Levels (Entry, SL, Target 1, Target 2) */}
                  <div className="mb-4 grid grid-cols-3 gap-1.5 text-center text-xs">
                    <div className="p-1.5 rounded bg-[#1e222d]/60 border border-[#2a2e39]">
                      <span className="text-[9px] text-[#ff5252] font-bold block uppercase">Stop Loss</span>
                      <span className="font-mono text-white font-bold block text-[11px]">
                        {curr}{pick.stopLoss.toFixed(1)}
                      </span>
                      <span className="text-[9px] font-mono text-[#ff5252]">-{pick.riskPct}%</span>
                    </div>
                    <div className="p-1.5 rounded bg-[#1e222d]/60 border border-[#2a2e39]">
                      <span className="text-[9px] text-[#00ff9d] font-bold block uppercase">Target 1 (2R)</span>
                      <span className="font-mono text-white font-bold block text-[11px]">
                        {curr}{pick.target1.toFixed(1)}
                      </span>
                      <span className="text-[9px] font-mono text-[#00ff9d]">+{pick.profitPotentialPct}%</span>
                    </div>
                    <div className="p-1.5 rounded bg-[#1e222d]/60 border border-[#2a2e39]">
                      <span className="text-[9px] text-[#ffaa00] font-bold block uppercase">Target 2 (Runner)</span>
                      <span className="font-mono text-white font-bold block text-[11px]">
                        {curr}{pick.target2.toFixed(1)}
                      </span>
                      <span className="text-[9px] font-mono text-[#ffaa00]">+{pick.maxProfitPotentialPct}%</span>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-2 pt-2 border-t border-[#2a2e39]">
                    {/* Buy / Paper Trade Ticket */}
                    <button
                      onClick={() => onTradeStock(pick.stock.symbol, pick.entryPrice)}
                      className="flex-1 py-2 px-3 rounded-lg bg-gradient-to-r from-[#00ff9d] to-[#00b0ff] text-black font-black text-xs flex items-center justify-center gap-1.5 hover:opacity-90 active:scale-95 transition-all shadow-md"
                      title="Open 1-Click Buy / Paper Trade Ticket"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      <span>Buy / Trade</span>
                    </button>

                    {/* Backtest Workspace */}
                    <button
                      onClick={() => onBacktestStock(pick.stock.symbol, pick.topStrategy.id)}
                      className="py-2 px-3 rounded-lg bg-[#1e222d] hover:bg-[#2a2e39] text-[#ffaa00] border border-[#ffaa00]/30 font-bold text-xs flex items-center justify-center gap-1 transition-colors"
                      title="Backtest this setup historically"
                    >
                      <BarChart2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Backtest</span>
                    </button>

                    {/* View Chart */}
                    <button
                      onClick={() => onSelectStock(pick.stock)}
                      className="p-2 rounded-lg bg-[#1e222d] hover:bg-[#2a2e39] text-white border border-[#2a2e39] transition-colors"
                      title="Inspect Candlestick Chart & EMAs"
                    >
                      <LineChart className="w-4 h-4 text-[#848e9c] hover:text-white" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TABLE VIEW */}
        {!isBusy && viewMode === 'table' && displayedPicks.length > 0 && (
          <div className="bg-[#131722] border border-[#2a2e39] rounded-xl overflow-hidden shadow-lg">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#2a2e39] bg-[#1e222d] text-[#848e9c] uppercase font-bold text-[10px] tracking-wider">
                    <th className="py-3 px-4">Symbol / Stock</th>
                    <th className="py-3 px-3">Leading Sector</th>
                    <th className="py-3 px-3 text-center" title="Number of bottom strategies matched">Strats</th>
                    <th className="py-3 px-3">Winning Strategy</th>
                    <th className="py-3 px-3 text-right">Entry (CMP)</th>
                    <th className="py-3 px-3 text-right">Stop Loss</th>
                    <th className="py-3 px-3 text-right">Target 1</th>
                    <th className="py-3 px-3 text-right">Target 2</th>
                    <th className="py-3 px-3 text-center">Profit Potential</th>
                    <th className="py-3 px-3 text-center" title="Buy recommendation based on all criteria">Buy?</th>
                    <th className="py-3 px-3 text-center">Conviction</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2a2e39]/60 font-medium">
                  {displayedPicks.map((pick, idx) => {
                    const isProfitPositive = pick.stock.todayChange >= 0;
                    const curr = (market === 'us' || market === 'crypto' || isDollarSymbol(pick.stock.symbol)) ? '$' : '₹';
                    return (
                      <tr 
                        key={pick.stock.symbol}
                        className="hover:bg-[#1e222d]/60 transition-colors group cursor-pointer"
                        onClick={() => onSelectStock(pick.stock)}
                      >
                        {/* Symbol */}
                        <td className="py-3.5 px-4">
                          <div className="font-black text-white group-hover:text-[#00ff9d] text-sm">
                            {pick.stock.symbol}
                          </div>
                          <div className="text-[11px] text-[#848e9c] truncate max-w-[130px]">
                            {pick.stock.name}
                          </div>
                        </td>

                        {/* Sector */}
                        <td className="py-3.5 px-3">
                          <span className={cn(
                            "px-2 py-0.5 rounded text-[10px] font-extrabold uppercase",
                            pick.parentSector.quadrant === 'LEADING'
                              ? "bg-[#00ff9d]/15 text-[#00ff9d]"
                              : "bg-[#2962ff]/15 text-[#2962ff]"
                          )}>
                            {pick.parentSector.name}
                          </span>
                          <div className="text-[10px] font-mono text-[#848e9c] mt-0.5">
                            Alpha: {pick.parentSector.excessReturnPct >= 0 ? `+${pick.parentSector.excessReturnPct.toFixed(1)}%` : `${pick.parentSector.excessReturnPct.toFixed(1)}%`}
                          </div>
                        </td>

                        {/* Strats Count */}
                        <td
                          className="py-3.5 px-3 text-center font-mono"
                          title={`Matches ${pick.matchedStrategies.length} strategies: ${pick.matchedStrategies.map(s => s.name).join(', ')}`}
                        >
                          <span
                            className={cn(
                              "inline-flex items-center justify-center min-w-[26px] px-2 py-0.5 rounded border font-bold text-xs",
                              pick.matchedStrategies.length >= 3
                                ? "bg-[#00ff9d]/20 text-[#00ff9d] border-[#00ff9d]/40"
                                : pick.matchedStrategies.length === 2
                                ? "bg-[#2962ff]/20 text-[#60a5fa] border-[#2962ff]/40"
                                : "bg-[#1e222d] text-[#d1d4dc] border-[#2a2e39]"
                            )}
                          >
                            {pick.matchedStrategies.length}
                          </span>
                        </td>

                        {/* Strategy */}
                        <td className="py-3.5 px-3">
                          <span className={cn("px-2 py-0.5 rounded text-[10px] font-black border", pick.topStrategy.badgeColor)}>
                            #{pick.topStrategy.rank} {pick.topStrategy.name}
                          </span>
                          <div className="text-[10px] font-mono text-[#00ff9d] mt-0.5">
                            Hist. Profit: {pick.topStrategy.profitPct} ({pick.topStrategy.winRate} Win)
                          </div>
                        </td>

                        {/* CMP */}
                        <td className="py-3.5 px-3 text-right font-mono">
                          <div className="text-white font-bold">
                            {curr}{pick.entryPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </div>
                          <div className={cn("text-[10px]", isProfitPositive ? "text-[#00ff9d]" : "text-[#ff5252]")}>
                            {isProfitPositive ? `+${pick.stock.todayChange.toFixed(1)}%` : `${pick.stock.todayChange.toFixed(1)}%`}
                          </div>
                        </td>

                        {/* SL */}
                        <td className="py-3.5 px-3 text-right font-mono">
                          <span className="text-[#ff5252] font-bold">{curr}{pick.stopLoss.toFixed(1)}</span>
                          <span className="text-[10px] text-[#ff5252]/75 block">-{pick.riskPct}%</span>
                        </td>

                        {/* Target 1 */}
                        <td className="py-3.5 px-3 text-right font-mono">
                          <span className="text-[#00ff9d] font-bold">{curr}{pick.target1.toFixed(1)}</span>
                          <span className="text-[10px] text-[#00ff9d]/75 block">+{pick.profitPotentialPct}%</span>
                        </td>

                        {/* Target 2 */}
                        <td className="py-3.5 px-3 text-right font-mono">
                          <span className="text-[#ffaa00] font-bold">{curr}{pick.target2.toFixed(1)}</span>
                          <span className="text-[10px] text-[#ffaa00]/75 block">+{pick.maxProfitPotentialPct}%</span>
                        </td>

                        {/* Profit Potential */}
                        <td className="py-3.5 px-3 text-center">
                          <span className="px-2 py-1 rounded bg-[#00ff9d]/15 text-[#00ff9d] font-mono font-black text-xs border border-[#00ff9d]/30">
                            +{pick.profitPotentialPct}%
                          </span>
                        </td>

                        {/* Buy Recommendation */}
                        {(() => {
                          const buyRec = getBuyRecommendation({ ...pick.stock, riskPct: pick.riskPct }, pick.topStrategy.id);
                          return (
                            <td className="py-3.5 px-3 text-center font-mono font-bold" title={buyRec.summary}>
                              <span
                                className={cn(
                                  "inline-flex items-center justify-center min-w-[44px] px-2 py-0.5 rounded border font-black text-xs",
                                  buyRec.buy === 'YES'
                                    ? "bg-[#00ff9d]/20 text-[#00ff9d] border-[#00ff9d]/40"
                                    : "bg-[#f44336]/15 text-[#f44336] border-[#f44336]/30"
                                )}
                              >
                                {buyRec.buy}
                              </span>
                            </td>
                          );
                        })()}

                        {/* Conviction */}
                        <td className="py-3.5 px-3 text-center">
                          <span className="font-mono font-black text-[#00ff9d]">
                            {pick.convictionScore}
                          </span>
                          <span className="text-[10px] text-[#848e9c]">/99</span>
                        </td>

                        {/* Action */}
                        <td className="py-3.5 px-4 text-right" onClick={e => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => onTradeStock(pick.stock.symbol, pick.entryPrice)}
                              className="px-2.5 py-1.5 rounded bg-[#00ff9d] text-black font-black text-xs hover:bg-[#00ff9d]/80 flex items-center gap-1 shadow-sm"
                              title="Buy / Trade"
                            >
                              <ShoppingCart className="w-3 h-3" />
                              <span>Buy</span>
                            </button>
                            <button
                              onClick={() => onBacktestStock(pick.stock.symbol, pick.topStrategy.id)}
                              className="p-1.5 rounded bg-[#1e222d] border border-[#2a2e39] text-[#ffaa00] hover:bg-[#2a2e39]"
                              title="Backtest Strategy"
                            >
                              <BarChart2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
