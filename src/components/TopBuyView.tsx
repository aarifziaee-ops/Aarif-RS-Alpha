import React, { useMemo, useState } from 'react';
import {
  Star,
  Play,
  RefreshCw,
  Search,
  ShoppingCart,
  BarChart2,
  LineChart,
  LayoutGrid,
  List,
  CheckCircle2,
  ShieldCheck,
  TrendingUp,
  Layers,
  Filter,
  Download
} from 'lucide-react';
import {
  ScanResult,
  getCurrencySymbol,
  getMatchedStrategies,
  getBuyRecommendation
} from '../lib/types';
import { evaluateShariahCompliance, ShariahStandard } from '../lib/shariah';
import { exportTradingViewWatchlist } from '../lib/tradingViewExport';
import { cn } from './StockTable';

interface TopBuyViewProps {
  results: ScanResult[];
  scanning: boolean;
  progress: { scanned: number; total: number };
  market: string;
  watchlist?: any[];
  onRunScan: () => void;
  onSelectStock: (stock: ScanResult) => void;
  onToggleWatchlist?: (stock: ScanResult) => void;
  onBuyStock: (symbol: string, price?: number) => void;
  onBacktestStock: (symbol: string, strategy: string) => void;
  onOpenScanner: () => void;
  shariahStandard?: ShariahStandard;
  shariahTick?: number;
  onChangeShariahStandard?: (std: ShariahStandard) => void;
}

const MARKET_LABELS: Record<string, string> = {
  stocks: '🇮🇳 India (Nifty 500)',
  in_smallmicro: '🚀 India Small & Microcap',
  us_stocks: '🇺🇸 US Market (S&P 500)',
  crypto: '🪙 Crypto Assets',
  psx: '🇵🇰 Pakistan (PSX KSE-100)',
  halal_psx: '🌙 PSX Halal (KMI-30)',
  halal_in: '🌙 India Halal',
  halal_us: '🌙 US Halal',
  sectors: '🌐 Sector Indices',
  sector_constituents: '📊 Sector Constituents'
};

export function TopBuyView({
  results,
  scanning,
  progress,
  market,
  watchlist = [],
  onRunScan,
  onSelectStock,
  onToggleWatchlist,
  onBuyStock,
  onBacktestStock,
  onOpenScanner,
  shariahStandard = 'tasis',
  onChangeShariahStandard
}: TopBuyViewProps) {
  const [filterMode, setFilterMode] = useState<'top_only' | 'all_yes'>('top_only');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [sortBy, setSortBy] = useState<'score' | 'strats' | 'risk' | 'change'>('score');

  const enrichedCandidates = useMemo(() => {
    return results
      .map(r => {
        const matched = getMatchedStrategies(r);
        const matchedCount = matched.length;
        const primaryStrategy = matched[0]?.id;

        // Compute SL, Risk %, and Target consistently
        const entry = r.weeklyClose;
        let rawSl = r.ema50;
        if (
          primaryStrategy &&
          ['ep', 'htf', 'kell', 'insideBar'].includes(primaryStrategy) &&
          r.ema20 > 0 &&
          r.ema20 < entry
        ) {
          rawSl = r.ema20;
        }
        const sl = rawSl > 0 ? rawSl * 0.98 : r.dynamicSl || entry * 0.95;
        const risk = entry - sl;
        const riskPct = entry > 0 && risk > 0 ? (risk / entry) * 100 : (r.riskPct ?? 5);
        const target = risk > 0 && risk < entry * 0.2 ? entry + risk * 2 : entry * 1.15;

        const enrichedStock: ScanResult = {
          ...r,
          dynamicSl: sl,
          riskPct,
          targetPrice: target
        };

        const buyRec = getBuyRecommendation(enrichedStock);
        const isTopBuy = buyRec.buy === 'YES' && matchedCount >= 2 && riskPct <= 5.0;

        return {
          stock: enrichedStock,
          matched,
          matchedCount,
          primaryStrategy: primaryStrategy || 'athBreakout',
          buyRec,
          isTopBuy,
          entry,
          sl,
          target,
          riskPct
        };
      })
      .filter(item => {
        if (filterMode === 'top_only') return item.isTopBuy;
        return item.buyRec.buy === 'YES';
      })
      .filter(item => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          item.stock.symbol.toLowerCase().includes(q) ||
          item.stock.name.toLowerCase().includes(q) ||
          (item.stock.sector || '').toLowerCase().includes(q) ||
          item.matched.some(s => s.name.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (sortBy === 'strats') {
          if (b.matchedCount !== a.matchedCount) return b.matchedCount - a.matchedCount;
          return b.buyRec.score - a.buyRec.score;
        }
        if (sortBy === 'risk') return a.riskPct - b.riskPct;
        if (sortBy === 'change') return b.stock.todayChange - a.stock.todayChange;
        // Default 'score': Top Buy first, then score, then matchedCount, then lowest risk
        if (a.isTopBuy !== b.isTopBuy) return a.isTopBuy ? -1 : 1;
        if (b.buyRec.score !== a.buyRec.score) return b.buyRec.score - a.buyRec.score;
        if (b.matchedCount !== a.matchedCount) return b.matchedCount - a.matchedCount;
        return a.riskPct - b.riskPct;
      });
  }, [results, filterMode, searchQuery, sortBy]);

  const counts = useMemo(() => {
    let topCount = 0;
    let yesCount = 0;
    results.forEach(r => {
      const matched = getMatchedStrategies(r);
      const primaryStrategy = matched[0]?.id;
      const entry = r.weeklyClose;
      let rawSl = r.ema50;
      if (
        primaryStrategy &&
        ['ep', 'htf', 'kell', 'insideBar'].includes(primaryStrategy) &&
        r.ema20 > 0 &&
        r.ema20 < entry
      ) {
        rawSl = r.ema20;
      }
      const sl = rawSl > 0 ? rawSl * 0.98 : r.dynamicSl || entry * 0.95;
      const risk = entry - sl;
      const riskPct = entry > 0 && risk > 0 ? (risk / entry) * 100 : (r.riskPct ?? 5);
      const rec = getBuyRecommendation({ ...r, riskPct });
      if (rec.buy === 'YES') {
        yesCount++;
        if (matched.length >= 2 && riskPct <= 5.0) topCount++;
      }
    });
    return { topCount, yesCount };
  }, [results]);

  const scanPct = progress.total > 0 ? Math.round((progress.scanned / progress.total) * 100) : 0;

  return (
    <div className="flex-1 flex flex-col bg-[#0d1017] text-[#d1d4dc] overflow-y-auto pb-20 lg:pb-6">
      {/* Header Banner */}
      <div className="border-b border-[#2a2e39] bg-gradient-to-r from-[#131722] via-[#1a1f2e] to-[#131722] p-4 md:px-6 md:py-5 shrink-0">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className="px-2.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-[#ffaa00]/20 text-[#ffaa00] border border-[#ffaa00]/40 flex items-center gap-1">
                <Star className="w-3 h-3 fill-current" /> TOP BUY READY LIST
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#1e222d] text-[#b2b5be] border border-[#2a2e39]">
                {MARKET_LABELS[market] || market}
              </span>
            </div>
            <h2 className="text-xl md:text-2xl font-extrabold text-white tracking-tight">
              ⭐ High-Conviction Top Buy Stocks
            </h2>
            <p className="text-xs text-[#848e9c] mt-1">
              Stocks passing <strong className="text-[#00ff9d]">BUY: YES</strong> across multiple strategies, positive RS, 50/200 EMA uptrend, and tight stop-loss risk.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              onClick={onRunScan}
              disabled={scanning}
              className={cn(
                "px-4 py-2.5 rounded-lg text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all shadow-lg",
                scanning
                  ? "bg-[#1e222d] text-[#848e9c] border border-[#2a2e39] cursor-not-allowed"
                  : "bg-gradient-to-r from-[#ffaa00] to-[#00ff9d] text-black hover:opacity-90 active:scale-95"
              )}
            >
              {scanning ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Scanning {scanPct}%...</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>{results.length > 0 ? 'Refresh Scan' : 'Run Top Buy Scan'}</span>
                </>
              )}
            </button>

            {onChangeShariahStandard && (
              <div className="inline-flex items-center bg-[#1e222d] border border-[#2a2e39] rounded-lg p-0.5" title="Shariah Screening Standard">
                <button
                  type="button"
                  onClick={() => onChangeShariahStandard('tasis')}
                  className={cn(
                    "px-2.5 py-1.5 rounded text-[11px] font-bold transition-colors",
                    shariahStandard === 'tasis' ? "bg-[#10b981] text-black" : "text-[#848e9c] hover:text-white"
                  )}
                >
                  TASIS
                </button>
                <button
                  type="button"
                  onClick={() => onChangeShariahStandard('aaoifi')}
                  className={cn(
                    "px-2.5 py-1.5 rounded text-[11px] font-bold transition-colors",
                    shariahStandard === 'aaoifi' ? "bg-[#10b981] text-black" : "text-[#848e9c] hover:text-white"
                  )}
                >
                  AAOIFI
                </button>
              </div>
            )}

            {enrichedCandidates.length > 0 && (
              <button
                type="button"
                onClick={() => exportTradingViewWatchlist(enrichedCandidates.map(c => c.stock.symbol), `top_buy_${market}`)}
                className="px-3 py-2.5 rounded-lg bg-[#1e222d] hover:bg-[#2a2e39] border border-[#2a2e39] text-xs font-bold text-[#00ff9d] transition-colors flex items-center gap-1.5"
                title="Download 1-click TradingView Watchlist (.txt)"
              >
                <Download className="w-3.5 h-3.5" />
                <span>TradingView (.txt)</span>
              </button>
            )}

            <button
              onClick={onOpenScanner}
              className="px-3.5 py-2.5 rounded-lg bg-[#1e222d] hover:bg-[#2a2e39] border border-[#2a2e39] text-xs font-bold text-[#d1d4dc] transition-colors"
            >
              Full Scanner
            </button>
          </div>
        </div>
      </div>

      {/* Filter & Controls Toolbar */}
      <div className="border-b border-[#1e222d] bg-[#131722] px-4 md:px-6 py-3 shrink-0">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Mode Toggle Pills */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setFilterMode('top_only')}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5",
                filterMode === 'top_only'
                  ? "bg-[#ffaa00]/20 text-[#ffaa00] border-[#ffaa00]/50 shadow-sm"
                  : "bg-[#1e222d] text-[#848e9c] border-[#2a2e39] hover:text-white"
              )}
            >
              <Star className="w-3.5 h-3.5 fill-current" />
              <span>⭐ Top Buy Only (2+ Strats, ≤5% Risk)</span>
              <span className="ml-1 px-1.5 py-0.2 rounded bg-black/40 font-mono text-[10px]">
                {counts.topCount}
              </span>
            </button>

            <button
              onClick={() => setFilterMode('all_yes')}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5",
                filterMode === 'all_yes'
                  ? "bg-[#00ff9d]/20 text-[#00ff9d] border-[#00ff9d]/50 shadow-sm"
                  : "bg-[#1e222d] text-[#848e9c] border-[#2a2e39] hover:text-white"
              )}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>All BUY: YES (≤8% Risk)</span>
              <span className="ml-1 px-1.5 py-0.2 rounded bg-black/40 font-mono text-[10px]">
                {counts.yesCount}
              </span>
            </button>
          </div>

          {/* Search, Sort & View Toggle */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 sm:flex-none">
              <input
                type="text"
                placeholder="Filter symbol / strategy..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full sm:w-48 bg-[#1e222d] border border-[#2a2e39] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#ffaa00] placeholder:text-[#848e9c]"
              />
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-[#848e9c]" />
            </div>

            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value as any)}
              aria-label="Sort Top Buy stocks"
              className="bg-[#1e222d] border border-[#2a2e39] text-xs font-bold rounded-lg px-2.5 py-1.5 text-white focus:outline-none focus:border-[#2962ff]"
            >
              <option value="score">Sort: Best Score</option>
              <option value="strats">Sort: Most Strategies</option>
              <option value="risk">Sort: Lowest Risk %</option>
              <option value="change">Sort: Today %</option>
            </select>

            <div className="flex items-center bg-[#1e222d] border border-[#2a2e39] rounded-lg p-0.5">
              <button
                onClick={() => setViewMode('cards')}
                className={cn(
                  "p-1.5 rounded text-xs transition-colors",
                  viewMode === 'cards' ? "bg-[#2962ff] text-white" : "text-[#848e9c] hover:text-white"
                )}
                title="Card View"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={cn(
                  "p-1.5 rounded text-xs transition-colors",
                  viewMode === 'table' ? "bg-[#2962ff] text-white" : "text-[#848e9c] hover:text-white"
                )}
                title="Table View"
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 p-4 md:px-6 md:py-6 max-w-7xl mx-auto w-full">
        {/* Empty State: No Scan Run Yet */}
        {results.length === 0 && (
          <div className="py-16 px-4 text-center max-w-lg mx-auto bg-[#131722] border border-[#2a2e39] rounded-xl p-8 shadow-xl">
            <div className="w-14 h-14 rounded-2xl bg-[#ffaa00]/15 border border-[#ffaa00]/30 flex items-center justify-center mx-auto mb-4">
              <Star className="w-7 h-7 text-[#ffaa00]" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">
              {scanning ? `Scanning Market (${scanPct}%)...` : 'Ready to Find Top Buy Stocks'}
            </h3>
            <p className="text-xs text-[#848e9c] mb-6 leading-relaxed">
              Run a scan on <strong className="text-white">{MARKET_LABELS[market] || market}</strong> to automatically filter for stocks with <strong className="text-[#00ff9d]">BUY: YES</strong>, multi-strategy confluence (<strong className="text-white">2+ Strats</strong>), positive RS, and tight <strong className="text-[#00ff9d]">≤ 5% Risk</strong>.
            </p>
            <button
              onClick={onRunScan}
              disabled={scanning}
              className={cn(
                "px-6 py-3 rounded-xl text-xs font-black uppercase tracking-wider inline-flex items-center gap-2 shadow-lg transition-all",
                scanning
                  ? "bg-[#1e222d] text-[#848e9c] border border-[#2a2e39] cursor-not-allowed"
                  : "bg-gradient-to-r from-[#ffaa00] to-[#00ff9d] text-black hover:opacity-90"
              )}
            >
              {scanning ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
              <span>{scanning ? `Scanning ${progress.scanned}/${progress.total}...` : 'Run Scan Now'}</span>
            </button>
          </div>
        )}

        {/* Empty State: Scanned, 0 Top Buys */}
        {results.length > 0 && enrichedCandidates.length === 0 && (
          <div className="py-14 px-4 text-center max-w-lg mx-auto bg-[#131722] border border-[#2a2e39] rounded-xl p-8 shadow-xl">
            <Filter className="w-10 h-10 text-[#ffaa00] mx-auto mb-3" />
            <h3 className="text-base font-bold text-white mb-1.5">
              No Stocks Match "{filterMode === 'top_only' ? 'Top Buy Only' : 'BUY: YES'}" Right Now
            </h3>
            <p className="text-xs text-[#848e9c] mb-5 leading-relaxed">
              {filterMode === 'top_only' && counts.yesCount > 0
                ? `There are ${counts.yesCount} stocks with BUY: YES (up to 8% risk). Switch to "All BUY: YES" to view them.`
                : 'Try switching markets (e.g. India Small & Microcap or US S&P 500) or clear your search filter.'}
            </p>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              {filterMode === 'top_only' && counts.yesCount > 0 && (
                <button
                  onClick={() => setFilterMode('all_yes')}
                  className="px-4 py-2 rounded-lg bg-[#00ff9d] text-black text-xs font-black hover:opacity-90"
                >
                  Show All {counts.yesCount} BUY: YES Stocks
                </button>
              )}
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="px-4 py-2 rounded-lg bg-[#2962ff] text-white text-xs font-bold"
                >
                  Clear Search
                </button>
              )}
            </div>
          </div>
        )}

        {/* CARDS VIEW */}
        {enrichedCandidates.length > 0 && viewMode === 'cards' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {enrichedCandidates.map(({ stock, matched, matchedCount, primaryStrategy, buyRec, isTopBuy, entry, sl, target, riskPct }) => {
              const curr = getCurrencySymbol(stock.symbol);
              const isWatched = !!watchlist.find(w => w.symbol === stock.symbol);
              const isUp = stock.todayChange >= 0;

              return (
                <div
                  key={stock.symbol}
                  className={cn(
                    "rounded-xl border p-4 flex flex-col justify-between transition-all shadow-lg",
                    isTopBuy
                      ? "bg-[#131722] border-[#ffaa00]/50 hover:border-[#ffaa00]"
                      : "bg-[#131722] border-[#2a2e39] hover:border-[#00ff9d]/50"
                  )}
                >
                  <div>
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            onClick={() => onToggleWatchlist?.(stock)}
                            className={cn("p-0.5 rounded transition-colors", isWatched ? "text-[#ffeb3b]" : "text-[#848e9c] hover:text-white")}
                            title={isWatched ? 'Remove from Watchlist' : 'Add to Watchlist'}
                          >
                            <Star className={cn("w-4 h-4", isWatched && "fill-current")} />
                          </button>
                          <h3 className="text-base font-extrabold text-white truncate">{stock.name}</h3>
                          {(() => {
                            const shariahEval = evaluateShariahCompliance(stock.symbol, shariahStandard, stock.sector);
                            return shariahEval.status === 'PASS' ? (
                              <span
                                title={shariahEval.reason}
                                className="text-[9px] bg-[#10b981]/20 text-[#10b981] px-1.5 py-0.5 rounded font-mono font-bold border border-[#10b981]/40"
                              >
                                🌙 HALAL
                              </span>
                            ) : null;
                          })()}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-[#848e9c] mt-0.5">
                          <span className="font-mono">{stock.symbol}</span>
                          {stock.sector && (
                            <>
                              <span>•</span>
                              <span className="truncate max-w-[140px]">{stock.sector}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {isTopBuy ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-black bg-[#ffaa00]/20 text-[#ffaa00] border border-[#ffaa00]/40">
                            ⭐ TOP BUY
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-black bg-[#00ff9d]/20 text-[#00ff9d] border border-[#00ff9d]/40">
                            BUY: YES
                          </span>
                        )}
                        <span className="text-[10px] font-mono text-[#848e9c]">
                          Score: <strong className="text-white">{buyRec.score}</strong>/100
                        </span>
                      </div>
                    </div>

                    {/* Matched Strategies Badges */}
                    <div className="mb-3 p-2.5 rounded-lg bg-[#1a1f2e] border border-[#2a2e39]">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[10px] uppercase tracking-wider font-bold text-[#848e9c] flex items-center gap-1">
                          <Layers className="w-3 h-3 text-[#00ff9d]" />
                          Matched Strategies
                        </span>
                        <span className="text-[10px] font-mono font-black text-[#00ff9d]">
                          {matchedCount} / 15
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {matched.slice(0, 4).map(s => (
                          <span
                            key={s.id}
                            className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#131722] text-[#d1d4dc] border border-[#2a2e39]"
                          >
                            {s.shortName}
                          </span>
                        ))}
                        {matched.length > 4 && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#00ff9d]/15 text-[#00ff9d] border border-[#00ff9d]/30">
                            +{matched.length - 4} more
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Price & Setup Levels */}
                    <div className="grid grid-cols-4 gap-1.5 mb-3 text-center">
                      <div className="bg-[#0d1017] p-2 rounded-lg border border-[#2a2e39]/70">
                        <span className="text-[9px] uppercase text-[#848e9c] block">Price</span>
                        <span className="text-xs font-mono font-bold text-white block">
                          {curr}{entry.toFixed(2)}
                        </span>
                        <span className={cn("text-[9px] font-mono font-bold", isUp ? "text-[#00ff9d]" : "text-[#f44336]")}>
                          {isUp ? '+' : ''}{stock.todayChange.toFixed(1)}%
                        </span>
                      </div>
                      <div className="bg-[#0d1017] p-2 rounded-lg border border-[#2a2e39]/70">
                        <span className="text-[9px] uppercase text-[#f44336] block">Stop Loss</span>
                        <span className="text-xs font-mono font-bold text-white block">
                          {curr}{sl.toFixed(2)}
                        </span>
                      </div>
                      <div className="bg-[#0d1017] p-2 rounded-lg border border-[#2a2e39]/70">
                        <span className="text-[9px] uppercase text-[#00ff9d] block">Target</span>
                        <span className="text-xs font-mono font-bold text-[#00ff9d] block">
                          {curr}{target.toFixed(2)}
                        </span>
                      </div>
                      <div className="bg-[#0d1017] p-2 rounded-lg border border-[#2a2e39]/70">
                        <span className="text-[9px] uppercase text-[#848e9c] block">Risk %</span>
                        <span className={cn("text-xs font-mono font-black block", riskPct < 5 ? "text-[#00ff9d]" : "text-white")}>
                          {riskPct.toFixed(1)}%
                        </span>
                      </div>
                    </div>

                    {/* Criteria Passed Summary */}
                    <div className="mb-3 space-y-1 text-[10px] text-[#b2b5be]">
                      {buyRec.passedChecks.slice(0, 3).map((chk, idx) => (
                        <div key={idx} className="truncate text-[#00ff9d]/90">
                          {chk}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-2 pt-2.5 border-t border-[#2a2e39]">
                    <button
                      onClick={() => onBuyStock(stock.symbol, entry)}
                      className="flex-1 py-2 px-3 rounded-lg bg-gradient-to-r from-[#00ff9d] to-[#00b0ff] text-black font-black text-xs flex items-center justify-center gap-1.5 hover:opacity-90 active:scale-95 transition-all shadow-md"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      <span>Buy Paper</span>
                    </button>

                    <button
                      onClick={() => onBacktestStock(stock.symbol, primaryStrategy)}
                      className="py-2 px-2.5 rounded-lg bg-[#1e222d] hover:bg-[#2a2e39] text-[#ffaa00] border border-[#ffaa00]/30 font-bold text-xs flex items-center gap-1 transition-colors"
                      title="Backtest primary matched strategy"
                    >
                      <BarChart2 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={() => onSelectStock(stock)}
                      className="py-2 px-3 rounded-lg bg-[#2962ff] hover:bg-[#3d7eff] text-white font-bold text-xs flex items-center gap-1 transition-colors"
                      title="Open Candlestick Chart"
                    >
                      <LineChart className="w-3.5 h-3.5" />
                      <span>Chart</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TABLE VIEW */}
        {enrichedCandidates.length > 0 && viewMode === 'table' && (
          <div className="bg-[#131722] border border-[#2a2e39] rounded-xl overflow-hidden shadow-lg">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[760px]">
                <thead className="bg-[#1e222d] text-[#848e9c] uppercase font-bold text-[10px] tracking-wider border-b border-[#2a2e39]">
                  <tr>
                    <th className="py-3 px-4">Symbol</th>
                    <th className="py-3 px-3 text-right">Price</th>
                    <th className="py-3 px-3 text-center">Strats</th>
                    <th className="py-3 px-3">Matched Strategies</th>
                    <th className="py-3 px-3 text-right">Today %</th>
                    <th className="py-3 px-3 text-right">SL</th>
                    <th className="py-3 px-3 text-right">Target</th>
                    <th className="py-3 px-3 text-right">Risk %</th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e222d] text-white">
                  {enrichedCandidates.map(({ stock, matched, matchedCount, primaryStrategy, buyRec, isTopBuy, entry, sl, target, riskPct }) => {
                    const curr = getCurrencySymbol(stock.symbol);
                    const isUp = stock.todayChange >= 0;
                    return (
                      <tr
                        key={stock.symbol}
                        onClick={() => onSelectStock(stock)}
                        className={cn(
                          "cursor-pointer transition-colors",
                          isTopBuy ? "bg-[#ffaa00]/5 hover:bg-[#ffaa00]/15" : "hover:bg-[#1e222d]"
                        )}
                      >
                        <td className="py-3 px-4">
                          <div className="font-bold text-white">{stock.name}</div>
                          <div className="text-[10px] font-mono text-[#848e9c]">{stock.symbol}</div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold">
                          {curr}{entry.toFixed(2)}
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-black">
                          <span className="px-2 py-0.5 rounded bg-[#00ff9d]/20 text-[#00ff9d] border border-[#00ff9d]/40">
                            {matchedCount}
                          </span>
                        </td>
                        <td className="py-3 px-3 max-w-[200px]">
                          <div className="flex flex-wrap gap-1">
                            {matched.slice(0, 3).map(s => (
                              <span key={s.id} className="px-1.5 py-0.5 rounded text-[9px] bg-[#1e222d] border border-[#2a2e39] text-[#d1d4dc]">
                                {s.shortName}
                              </span>
                            ))}
                            {matched.length > 3 && (
                              <span className="text-[9px] text-[#00ff9d] font-mono">+{matched.length - 3}</span>
                            )}
                          </div>
                        </td>
                        <td className={cn("py-3 px-3 text-right font-mono font-bold", isUp ? "text-[#00ff9d]" : "text-[#f44336]")}>
                          {isUp ? '+' : ''}{stock.todayChange.toFixed(2)}%
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-[#f44336]">
                          {curr}{sl.toFixed(2)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-[#00ff9d]">
                          {curr}{target.toFixed(2)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold">
                          <span className={cn("px-2 py-0.5 rounded", riskPct < 5 ? "bg-[#00ff9d]/20 text-[#00ff9d]" : "bg-[#1e222d] text-[#d1d4dc]")}>
                            {riskPct.toFixed(1)}%
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center" title={buyRec.summary}>
                          {isTopBuy ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-black bg-[#ffaa00]/20 text-[#ffaa00] border border-[#ffaa00]/40">
                              ⭐ TOP BUY
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-black bg-[#00ff9d]/20 text-[#00ff9d] border border-[#00ff9d]/40">
                              BUY: YES
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right" onClick={e => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => onBuyStock(stock.symbol, entry)}
                              className="px-2.5 py-1 bg-[#00ff9d] text-black font-black rounded text-[10px] hover:opacity-90"
                            >
                              Buy
                            </button>
                            <button
                              onClick={() => onBacktestStock(stock.symbol, primaryStrategy)}
                              className="p-1 bg-[#1e222d] border border-[#2a2e39] text-[#ffaa00] rounded hover:bg-[#2a2e39]"
                              title="Backtest"
                            >
                              <BarChart2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => onSelectStock(stock)}
                              className="px-2 py-1 bg-[#2962ff] text-white font-bold rounded text-[10px] hover:bg-[#3d7eff]"
                            >
                              Chart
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
