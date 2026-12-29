import React, { useState } from 'react';
import { ChevronUp, ChevronDown, ArrowRight, Plus, BarChart2, LayoutGrid, List } from 'lucide-react';
import { ScanResult, isDollarSymbol, isStrategyPassed, getCurrencySymbol, getMatchedStrategies, getMatchedStrategyCount, getBuyRecommendation } from '../lib/types';
import { evaluateShariahCompliance, ShariahStandard } from '../lib/shariah';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface StockTableProps {
  results: ScanResult[];
  onSelect: (result: ScanResult) => void;
  selectedSymbol: string | null;
  strategy: string;
  watchlist?: any[];
  onToggleWatchlist?: (stock: ScanResult) => void;
  onBuyStock?: (stock: ScanResult) => void;
  onBacktestStock?: (stock: ScanResult) => void;
  shariahStandard?: ShariahStandard;
  shariahTick?: number;
}

type SortKey = 'name' | 'weeklyClose' | 'strategyCount' | 'rsValue' | 'emaBullish' | 'rsPositive' | 'todayChange' | 'volume' | 'riskPct' | 'buyRec';

type SortState = {
  key: SortKey;
  dir: 'asc' | 'desc';
};

export function StockTable({ results, onSelect, selectedSymbol, strategy, watchlist = [], onToggleWatchlist, onBuyStock, onBacktestStock, shariahStandard = 'tasis' }: StockTableProps) {
  const [sort, setSort] = useState<SortState>({ key: 'name', dir: 'asc' });
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  const sorted = [...results].sort((a, b) => {
    let valA: any = a[sort.key as keyof ScanResult];
    let valB: any = b[sort.key as keyof ScanResult];
    
    if (sort.key === 'strategyCount') {
       valA = getMatchedStrategyCount(a);
       valB = getMatchedStrategyCount(b);
    }

    if (sort.key === 'riskPct') {
       valA = valA ?? Infinity;
       valB = valB ?? Infinity;
    }
    
    if (sort.key === 'buyRec') {
       const recA = getBuyRecommendation(a, strategy);
       const recB = getBuyRecommendation(b, strategy);
       valA = (recA.buy === 'YES' ? 1000 : 0) + recA.score;
       valB = (recB.buy === 'YES' ? 1000 : 0) + recB.score;
    }

    if (sort.key === 'emaBullish') {
       valA = isStrategyPassed(a, strategy) ? 1 : 0;
       valB = isStrategyPassed(b, strategy) ? 1 : 0;
    } else if (sort.key === 'rsPositive') {
       valA = (a.rsValue > a.rsEma) ? 1 : 0;
       valB = (b.rsValue > b.rsEma) ? 1 : 0;
    }

    if (valA < valB) return sort.dir === 'asc' ? -1 : 1;
    if (valA > valB) return sort.dir === 'asc' ? 1 : -1;
    return 0;
  });

  const handleSort = (key: SortKey) => {
    setSort(prev => ({
      key,
      dir: prev.key === key && prev.dir === 'asc' ? 'desc' : 'asc'
    }));
  };

  const SortIcon = ({ colKey }: { colKey: SortKey }) => {
    if (sort.key !== colKey) return <ChevronDown className="w-3 h-3 opacity-20" />;
    return sort.dir === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />;
  };

  return (
    <div className="flex-1 w-full bg-[#131722] border border-[#1e222d] rounded overflow-hidden flex flex-col shadow-2xl relative">
      {/* Mobile view mode switcher bar */}
      <div className="bg-[#1e222d] px-3 py-1.5 border-b border-[#2a2e39] flex items-center justify-between text-xs shrink-0">
        <span className="text-[#848e9c] font-mono text-[11px]">
          {sorted.length} {sorted.length === 1 ? 'stock' : 'stocks'}
        </span>
        <div className="flex items-center gap-1 sm:hidden">
          <button
            onClick={() => setViewMode('cards')}
            className={cn(
              "px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 transition-colors",
              viewMode === 'cards' ? "bg-[#2962ff] text-white" : "text-[#848e9c] hover:text-white"
            )}
            title="Card View"
          >
            <LayoutGrid className="w-3 h-3" />
            <span>Cards</span>
          </button>
          <button
            onClick={() => setViewMode('table')}
            className={cn(
              "px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 transition-colors",
              viewMode === 'table' ? "bg-[#2962ff] text-white" : "text-[#848e9c] hover:text-white"
            )}
            title="Table View"
          >
            <List className="w-3 h-3" />
            <span>Table</span>
          </button>
        </div>
      </div>

      {/* Cards View for Mobile */}
      {viewMode === 'cards' && (
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2 sm:hidden">
          {sorted.map(result => {
            const isSelected = selectedSymbol === result.symbol;
            const passed = isStrategyPassed(result, strategy);
            const matchedStrategies = getMatchedStrategies(result);
            const matchedCount = matchedStrategies.length;
            const matchedTooltip = matchedCount > 0
              ? `Matches ${matchedCount} ${matchedCount === 1 ? 'strategy' : 'strategies'}: ${matchedStrategies.map(s => s.name).join(', ')}`
              : 'Matches 0 strategies';
            const buyRec = getBuyRecommendation(result, strategy);
            const isTopPick = buyRec.buy === 'YES' && matchedCount >= 2 && (result.riskPct ?? Infinity) <= 5.0;
            const shariahEval = evaluateShariahCompliance(result.symbol, shariahStandard, result.sector);

            return (
              <div
                key={result.symbol}
                onClick={() => onSelect(result)}
                className={cn(
                  "p-3 rounded-lg border transition-all cursor-pointer relative",
                  isSelected 
                    ? "bg-[#1e222d] border-[#2962ff]" 
                    : isTopPick 
                    ? "bg-[#1e222d]/90 border-[#ffaa00]/40 shadow-sm" 
                    : "bg-[#171b26] border-[#2a2e39] hover:border-[#848e9c]/30"
                )}
              >
                {/* Header row: Star, Name, Symbol, Today Change */}
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      onClick={(e) => { e.stopPropagation(); onToggleWatchlist?.(result); }}
                      className={cn("p-1 -ml-1 rounded transition-colors shrink-0", watchlist.find(w => w.symbol === result.symbol) ? "text-[#ffeb3b]" : "text-[#848e9c] hover:text-white")}
                    >
                      <svg className="w-4 h-4" fill={watchlist.find(w => w.symbol === result.symbol) ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"></path></svg>
                    </button>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-white text-sm truncate">{result.name}</span>
                        <span
                          title={matchedTooltip}
                          className={cn(
                            "text-[9px] px-1.5 py-0.5 rounded font-mono font-bold border",
                            matchedCount >= 3
                              ? "bg-[#00ff9d]/20 text-[#00ff9d] border-[#00ff9d]/40"
                              : matchedCount === 2
                              ? "bg-[#2962ff]/20 text-[#60a5fa] border-[#2962ff]/40"
                              : matchedCount === 1
                              ? "bg-[#1e222d] text-[#d1d4dc] border-[#2a2e39]"
                              : "bg-[#131722] text-[#848e9c] border-[#2a2e39]"
                          )}
                        >
                          {matchedCount} {matchedCount === 1 ? 'Strat' : 'Strats'}
                        </span>
                        {isTopPick && (
                          <span className="text-[9px] bg-[#ffaa00]/20 text-[#ffaa00] px-1.5 py-0.2 rounded font-mono font-bold border border-[#ffaa00]/30">
                            ⭐ TOP BUY
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-[#848e9c]">
                        <span className="font-mono">{result.symbol}</span>
                        {shariahEval.status === 'PASS' && (
                          <span className="text-[9px] bg-[#10b981]/20 text-[#10b981] px-1 py-0.5 rounded font-mono font-bold border border-[#10b981]/40" title={shariahEval.reason}>
                            🌙 HALAL
                          </span>
                        )}
                        {result.sector && (
                          <>
                            <span>•</span>
                            <span className="truncate max-w-[130px]">{result.sector}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-sm font-bold font-mono text-white">
                      {getCurrencySymbol(result.symbol)}{result.weeklyClose.toFixed(2)}
                    </div>
                    <div className={cn("text-xs font-mono font-semibold", result.todayChange > 0 ? "text-[#00ff9d]" : result.todayChange < 0 ? "text-[#f44336]" : "text-[#b2b5be]")}>
                      {result.todayChange > 0 ? '+' : ''}{result.todayChange.toFixed(2)}%
                    </div>
                  </div>
                </div>

                {/* Metrics Grid */}
                <div className="grid grid-cols-3 gap-1.5 py-2 border-y border-[#2a2e39]/60 text-center font-mono my-2 text-xs">
                  <div className="bg-[#131722]/60 rounded p-1">
                    <span className="text-[9px] uppercase text-[#848e9c] block font-sans">Risk %</span>
                    <span className={cn("font-bold", result.riskPct && result.riskPct < 5 ? "text-[#00ff9d]" : result.riskPct && result.riskPct > 10 ? "text-[#f44336]" : "text-white")}>
                      {result.riskPct ? result.riskPct.toFixed(1) + '%' : '-'}
                    </span>
                  </div>
                  <div className="bg-[#131722]/60 rounded p-1" title={buyRec.summary}>
                    <span className="text-[9px] uppercase text-[#848e9c] block font-sans">Buy?</span>
                    <span className={cn("font-black tracking-wide", buyRec.buy === 'YES' ? "text-[#00ff9d]" : "text-[#f44336]")}>
                      {buyRec.buy}
                    </span>
                  </div>
                  <div className="bg-[#131722]/60 rounded p-1">
                    <span className="text-[9px] uppercase text-[#848e9c] block font-sans">Volume</span>
                    <span className="text-[#b2b5be] font-bold">
                      {result.volume > 1000000 ? (result.volume / 1000000).toFixed(1) + 'M' : (result.volume / 1000).toFixed(0) + 'K'}
                    </span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  {onBuyStock ? (
                    <button
                      onClick={(e) => { e.stopPropagation(); onBuyStock(result); }}
                      className="flex-1 py-1.5 px-3 bg-[#00ff9d]/20 hover:bg-[#00ff9d] text-[#00ff9d] hover:text-black rounded text-xs font-bold font-mono transition-colors flex items-center justify-center gap-1 border border-[#00ff9d]/40 shadow-sm"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Buy Paper</span>
                    </button>
                  ) : <div />}

                  <button
                    onClick={() => onSelect(result)}
                    className="flex-1 py-1.5 px-3 bg-[#2962ff] hover:bg-[#3d7eff] text-white rounded text-xs font-bold transition-colors flex items-center justify-center gap-1 shadow-sm"
                  >
                    <span>Open Chart</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
          {sorted.length === 0 && (
            <div className="p-8 text-center text-[#848e9c] text-xs">
              Run the scan to see results
            </div>
          )}
        </div>
      )}

      {/* Table View (for desktop and when Table is chosen on mobile) */}
      <div className={cn("flex-1 overflow-auto", viewMode === 'cards' ? "hidden sm:block" : "block")}>
        <table className="w-full text-left text-xs border-collapse min-w-[720px]">
          <thead className="bg-[#1e222d] text-[#848e9c] uppercase font-semibold sticky top-0 z-10 border-b border-[#2a2e39]">
            <tr>
              <th className="p-2.5 sm:p-3 font-medium cursor-pointer hover:text-white transition-colors" onClick={() => handleSort('name')}>
                <div className="flex items-center gap-1">Symbol <SortIcon colKey="name" /></div>
              </th>
              <th className="p-2.5 sm:p-3 font-medium cursor-pointer hover:text-white transition-colors text-right" onClick={() => handleSort('weeklyClose')}>
                <div className="flex items-center justify-end gap-1">Price <SortIcon colKey="weeklyClose" /></div>
              </th>
              <th className="p-2.5 sm:p-3 font-medium cursor-pointer hover:text-white transition-colors text-center" onClick={() => handleSort('strategyCount')} title="Number of bottom strategies matched">
                <div className="flex items-center justify-center gap-1">Strats <SortIcon colKey="strategyCount" /></div>
              </th>
              <th className="p-2.5 sm:p-3 font-medium text-right">
                Sector
              </th>
              <th className="p-2.5 sm:p-3 font-medium cursor-pointer hover:text-white transition-colors text-right" onClick={() => handleSort('todayChange')}>
                 <div className="flex items-center justify-end gap-1">Today % <SortIcon colKey="todayChange" /></div>
              </th>
              <th className="p-2.5 sm:p-3 font-medium cursor-pointer hover:text-white transition-colors text-right" onClick={() => handleSort('volume')}>
                 <div className="flex items-center justify-end gap-1">Vol <SortIcon colKey="volume" /></div>
              </th>
              <th className="p-2.5 sm:p-3 font-medium cursor-pointer hover:text-white transition-colors text-right" onClick={() => handleSort('riskPct')}>
                 <div className="flex items-center justify-end gap-1">Risk % <SortIcon colKey="riskPct" /></div>
              </th>
              <th className="p-2.5 sm:p-3 font-medium cursor-pointer hover:text-white transition-colors text-center" onClick={() => handleSort('buyRec')} title="Buy recommendation based on Strategy, Confluence, RS, Trend, Risk % & Momentum">
                 <div className="flex items-center justify-center gap-1">Buy? <SortIcon colKey="buyRec" /></div>
              </th>
              <th className="p-2.5 sm:p-3 font-medium text-right">
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1e222d] text-white">
            {sorted.map(result => {
              const isSelected = selectedSymbol === result.symbol;
              const passed = isStrategyPassed(result, strategy);
              const matchedStrategies = getMatchedStrategies(result);
              const matchedCount = matchedStrategies.length;
              const matchedTooltip = matchedCount > 0
                ? `Matches ${matchedCount} ${matchedCount === 1 ? 'strategy' : 'strategies'}: ${matchedStrategies.map(s => s.name).join(', ')}`
                : 'Matches 0 strategies';
              const buyRec = getBuyRecommendation(result, strategy);
              const isTopPick = buyRec.buy === 'YES' && matchedCount >= 2 && (result.riskPct ?? Infinity) <= 5.0;
              const shariahEval = evaluateShariahCompliance(result.symbol, shariahStandard, result.sector);

              return (
                <tr 
                  key={result.symbol} 
                  onClick={() => onSelect(result)}
                  className={cn(
                    "cursor-pointer transition-colors",
                    isSelected ? "bg-[#1e222d]" : (isTopPick ? "bg-[#ffaa00]/10 hover:bg-[#ffaa00]/20" : "bg-[#171b26] hover:bg-[#1e222d]")
                  )}
                >
                  <td className="p-2.5 sm:p-3 font-bold border-l-2" style={{ borderLeftColor: passed ? (isTopPick ? '#ffaa00' : '#00ff9d') : 'transparent' }}>
                    <div className="flex items-start gap-2">
                      <button 
                        onClick={(e) => { e.stopPropagation(); onToggleWatchlist?.(result); }}
                        className={cn("mt-0.5 p-1 rounded transition-colors flex-shrink-0", watchlist.find(w => w.symbol === result.symbol) ? "text-[#ffeb3b]" : "text-[#848e9c] hover:text-white")}
                      >
                        <svg className="w-4 h-4" fill={watchlist.find(w => w.symbol === result.symbol) ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"></path></svg>
                      </button>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold">{result.name}</span>
                          {shariahEval.status === 'PASS' && (
                            <span className="text-[9px] bg-[#10b981]/20 text-[#10b981] px-1.5 py-0.5 rounded font-mono font-bold border border-[#10b981]/40" title={shariahEval.reason}>
                              🌙 HALAL
                            </span>
                          )}
                          {isTopPick && <span className="text-[10px] bg-[#ffaa00]/20 text-[#ffaa00] px-1.5 py-0.5 rounded font-mono border border-[#ffaa00]/30 shadow-[#ffaa00]/20 shadow-sm" title={buyRec.summary}>⭐ TOP BUY</span>}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="p-2.5 sm:p-3 text-right font-mono text-sm sm:text-base font-bold">
                    {getCurrencySymbol(result.symbol)}{result.weeklyClose.toFixed(2)}
                  </td>
                  <td className="p-2.5 sm:p-3 text-center font-mono text-xs sm:text-sm font-bold" title={matchedTooltip}>
                    <span
                      className={cn(
                        "inline-flex items-center justify-center min-w-[26px] px-2 py-0.5 rounded border font-bold",
                        matchedCount >= 3
                          ? "bg-[#00ff9d]/20 text-[#00ff9d] border-[#00ff9d]/40"
                          : matchedCount === 2
                          ? "bg-[#2962ff]/20 text-[#60a5fa] border-[#2962ff]/40"
                          : matchedCount === 1
                          ? "bg-[#1e222d] text-[#d1d4dc] border-[#2a2e39]"
                          : "bg-[#131722] text-[#848e9c] border-[#2a2e39]/60"
                      )}
                    >
                      {matchedCount}
                    </span>
                  </td>
                  <td className="p-2.5 sm:p-3 text-right font-mono text-[10px] text-[#b2b5be] max-w-[120px] truncate">
                    {result.sector || '-'}
                  </td>
                  <td className="p-2.5 sm:p-3 text-right font-mono text-xs sm:text-sm">
                     <span className={cn(result.todayChange > 0 ? "text-[#00ff9d]" : result.todayChange < 0 ? "text-[#f44336]" : "text-[#b2b5be]")}>
                       {result.todayChange > 0 ? '+' : ''}{result.todayChange.toFixed(2)}%
                     </span>
                  </td>
                  <td className="p-2.5 sm:p-3 text-right font-mono text-xs sm:text-sm font-semibold text-[#b2b5be]">
                     {result.volume > 1000000 ? (result.volume / 1000000).toFixed(2) + 'M' : (result.volume / 1000).toFixed(1) + 'K'}
                  </td>
                  <td className="p-2.5 sm:p-3 text-right font-mono text-xs sm:text-sm font-semibold">
                     <span className={cn("px-2 py-0.5 rounded", result.riskPct && result.riskPct < 5 ? "bg-[#00ff9d]/20 text-[#00ff9d]" : result.riskPct && result.riskPct > 10 ? "bg-[#f44336]/20 text-[#f44336]" : "bg-[#1e222d] text-[#848e9c]")}>
                       {result.riskPct ? result.riskPct.toFixed(1) + '%' : '-'}
                     </span>
                  </td>
                  <td className="p-2.5 sm:p-3 text-center font-mono text-xs sm:text-sm font-bold" title={buyRec.summary}>
                     <span
                       className={cn(
                         "inline-flex items-center justify-center min-w-[44px] px-2 py-0.5 rounded border font-black tracking-wide",
                         buyRec.buy === 'YES'
                           ? "bg-[#00ff9d]/20 text-[#00ff9d] border-[#00ff9d]/40"
                           : "bg-[#f44336]/15 text-[#f44336] border-[#f44336]/30"
                       )}
                     >
                       {buyRec.buy}
                     </span>
                  </td>
                  <td className="p-2.5 sm:p-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {onBuyStock && (
                        <button
                          onClick={(e) => { e.stopPropagation(); onBuyStock(result); }}
                          className="px-2 py-1 bg-[#00ff9d]/20 hover:bg-[#00ff9d] text-[#00ff9d] hover:text-black rounded text-[10px] font-bold font-mono transition-colors flex items-center gap-0.5 border border-[#00ff9d]/40 shadow-sm"
                          title={`Buy ${result.symbol} in Paper Portfolio`}
                        >
                          <Plus className="w-3 h-3" />
                          <span>Buy</span>
                        </button>
                      )}
                      {onBacktestStock && (
                        <button
                          onClick={(e) => { e.stopPropagation(); onBacktestStock(result); }}
                          className="p-1 bg-[#1e222d] hover:bg-[#2a2e39] text-[#848e9c] hover:text-white rounded text-[10px] transition-colors border border-[#2a2e39] hidden sm:flex items-center"
                          title={`Backtest ${result.symbol}`}
                        >
                          <BarChart2 className="w-3 h-3" />
                        </button>
                      )}
                      <button 
                        onClick={() => onSelect(result)}
                        className="text-[#2962ff] font-medium text-[11px] hover:text-[#3d7eff] flex items-center gap-0.5 pl-1"
                      >
                        Chart <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {results.length === 0 && (
              <tr>
                <td colSpan={9} className="p-8 text-center text-[#848e9c]">
                  Run the scan to see results
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
