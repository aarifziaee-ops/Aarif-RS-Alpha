import React, { useState, useEffect, useMemo } from 'react';
import { safeFetchJson } from '../lib/api';
import {
  TrendingUp,
  TrendingDown,
  Zap,
  AlertCircle,
  RefreshCw,
  Search,
  Crosshair,
  LineChart as LineChartIcon,
  BarChart2,
  Filter,
  ChevronRight,
  ExternalLink,
  ShieldAlert,
  Sliders,
  CheckCircle2,
  Layers,
  ArrowUpRight,
  ArrowDownRight,
  Play,
  HelpCircle
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine
} from 'recharts';
import {
  SectorMomentumData,
  SectorMomentumItem,
  SectorQuadrant,
  SECTOR_CONSTITUENTS
} from '../lib/types';
import { cn } from './StockTable';

interface SectorMomentumViewProps {
  initialMarket?: 'in' | 'us' | 'crypto';
  onScanConstituents: (sectorSymbol: string) => void;
  onSelectStock?: (symbol: string) => void;
  onOpenGuide?: () => void;
  onOpenProfitPicks?: () => void;
}

const SECTOR_COLORS = [
  '#00ff9d', '#2962ff', '#ffaa00', '#e22b8a', '#8a2be2',
  '#00e5ff', '#ff5252', '#76ff03', '#ffd600', '#ff6d00',
  '#00b0ff', '#f50057', '#00e676', '#651fff'
];

export function SectorMomentumView({
  initialMarket = 'in',
  onScanConstituents,
  onSelectStock,
  onOpenGuide,
  onOpenProfitPicks
}: SectorMomentumViewProps) {
  const [market, setMarket] = useState<'in' | 'us' | 'crypto'>(initialMarket);
  const [timeframe, setTimeframe] = useState<'1w' | '1mo' | '3mo' | '6mo' | '1y'>('3mo');
  const [data, setData] = useState<SectorMomentumData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'rrg' | 'chart' | 'heatmap'>('rrg');
  const [selectedQuadrant, setSelectedQuadrant] = useState<'ALL' | SectorQuadrant>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedSector, setSelectedSector] = useState<SectorMomentumItem | null>(null);
  const [hiddenSectors, setHiddenSectors] = useState<Set<string>>(new Set());
  const [isConstituentsModalOpen, setIsConstituentsModalOpen] = useState<boolean>(false);

  // Fetch sector momentum data from proxy server
  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const json = await safeFetchJson<SectorMomentumData>(`/api/sector-momentum?market=${market}&timeframe=${timeframe}`, {
        retries: 2,
        retryDelayMs: 600
      });
      setData(json);
      // Auto-select first sector for inspection if none selected or if market changed
      if (json.sectors && json.sectors.length > 0) {
        setSelectedSector(json.sectors[0]);
      }
      setHiddenSectors(new Set());
    } catch (err: any) {
      const msg = err?.message?.includes('Failed to fetch') || err?.message?.includes('Network')
        ? 'Connecting to sector momentum server... Please click Refresh in a moment.'
        : (err?.message || 'Error fetching sector momentum data');
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [market, timeframe]);

  // Filtered sectors for the table and visualizations
  const filteredSectors = useMemo(() => {
    if (!data) return [];
    return data.sectors.filter(s => {
      const matchQuadrant = selectedQuadrant === 'ALL' || s.quadrant === selectedQuadrant;
      const matchSearch =
        s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.symbol.toLowerCase().includes(searchTerm.toLowerCase());
      return matchQuadrant && matchSearch;
    });
  }, [data, selectedQuadrant, searchTerm]);

  // Prepare combined timeline dataset for Multi-Line Chart
  const chartTimelineData = useMemo(() => {
    if (!data || !data.sectors || data.sectors.length === 0) return [];
    
    // Find sector with longest trendHistory
    const primary = data.sectors.reduce((max, s) => s.trendHistory.length > max.trendHistory.length ? s : max, data.sectors[0]);
    if (!primary || !primary.trendHistory) return [];

    return primary.trendHistory.map((pt, idx) => {
      const row: Record<string, any> = {
        date: pt.date,
        benchmark: 0 // 0% is benchmark baseline
      };
      data.sectors.forEach(s => {
        const matchingPt = s.trendHistory[idx] || s.trendHistory.find(p => p.date === pt.date);
        if (matchingPt) {
          row[s.symbol] = matchingPt.relativeStrengthPct;
        }
      });
      return row;
    });
  }, [data]);

  const toggleSectorVisibility = (symbol: string) => {
    setHiddenSectors(prev => {
      const next = new Set(prev);
      if (next.has(symbol)) {
        next.delete(symbol);
      } else {
        next.add(symbol);
      }
      return next;
    });
  };

  const getQuadrantColor = (quadrant: SectorQuadrant) => {
    switch (quadrant) {
      case 'LEADING':
        return '#00ff9d';
      case 'IMPROVING':
        return '#00b0ff';
      case 'WEAKENING':
        return '#ffaa00';
      case 'LAGGING':
        return '#f44336';
    }
  };

  const getQuadrantBg = (quadrant: SectorQuadrant) => {
    switch (quadrant) {
      case 'LEADING':
        return 'rgba(0, 255, 157, 0.12)';
      case 'IMPROVING':
        return 'rgba(0, 176, 255, 0.12)';
      case 'WEAKENING':
        return 'rgba(255, 170, 0, 0.12)';
      case 'LAGGING':
        return 'rgba(244, 67, 54, 0.12)';
    }
  };

  const getQuadrantBadge = (quadrant: SectorQuadrant) => {
    switch (quadrant) {
      case 'LEADING':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase bg-[#00ff9d]/15 text-[#00ff9d] border border-[#00ff9d]/30">
            <TrendingUp className="w-3 h-3" />
            Leading Rally
          </span>
        );
      case 'IMPROVING':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase bg-[#00b0ff]/15 text-[#00b0ff] border border-[#00b0ff]/30">
            <Zap className="w-3 h-3" />
            Improving / Breakout
          </span>
        );
      case 'WEAKENING':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase bg-[#ffaa00]/15 text-[#ffaa00] border border-[#ffaa00]/30">
            <AlertCircle className="w-3 h-3" />
            Weakening
          </span>
        );
      case 'LAGGING':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase bg-[#f44336]/15 text-[#f44336] border border-[#f44336]/30">
            <TrendingDown className="w-3 h-3" />
            Lagging
          </span>
        );
    }
  };

  // Constituents of selected sector
  const currentConstituents = useMemo(() => {
    if (!selectedSector) return [];
    return SECTOR_CONSTITUENTS[selectedSector.symbol] || [];
  }, [selectedSector]);

  return (
    <div id="sector-momentum-container" className="flex-1 flex flex-col h-full bg-[#0d1017] overflow-y-auto text-white pb-24 lg:pb-4">
      {/* Top Header & Market / Timeframe Controls */}
      <div className="p-4 border-b border-[#1e222d] bg-[#131722] flex flex-col lg:flex-row lg:items-center justify-between gap-4 shrink-0">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded bg-[#2962ff]/20 border border-[#2962ff]/40 flex items-center justify-center text-[#2962ff]">
              <TrendingUp className="w-4 h-4 text-[#00ff9d]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-white">
                  Sector Momentum
                </h1>
                <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-[#00ff9d]/20 text-[#00ff9d] uppercase">
                  Relative Strength
                </span>
              </div>
              <p className="text-xs text-[#848e9c]">
                Track leading market rally sectors vs {data?.benchmark?.name || 'Benchmark'}
              </p>
            </div>
          </div>
        </div>

        {/* Market & Timeframe Selectors */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Market selector */}
          <div className="flex items-center bg-[#1e222d] border border-[#2a2e39] rounded p-0.5">
            <button
              id="btn-market-in"
              onClick={() => setMarket('in')}
              className={cn(
                "px-2 sm:px-2.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap flex items-center gap-1 sm:gap-1.5",
                market === 'in' ? "bg-[#2962ff] text-white shadow-sm" : "text-[#848e9c] hover:text-white"
              )}
            >
              <span>🇮🇳</span>
              <span className="hidden sm:inline">Indian Sectors (vs Nifty 50)</span>
              <span className="sm:hidden">India</span>
            </button>
            <button
              id="btn-market-us"
              onClick={() => setMarket('us')}
              className={cn(
                "px-2 sm:px-2.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap flex items-center gap-1 sm:gap-1.5",
                market === 'us' ? "bg-[#ffaa00] text-black shadow-sm font-bold" : "text-[#848e9c] hover:text-white"
              )}
            >
              <span>🇺🇸</span>
              <span className="hidden sm:inline">US Sectors (vs S&P 500)</span>
              <span className="sm:hidden">US</span>
            </button>
            <button
              id="btn-market-crypto"
              onClick={() => setMarket('crypto')}
              className={cn(
                "px-2 sm:px-2.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap flex items-center gap-1 sm:gap-1.5",
                market === 'crypto' ? "bg-[#00ff9d] text-black shadow-sm font-bold" : "text-[#848e9c] hover:text-white"
              )}
            >
              <span>🪙</span>
              <span className="hidden sm:inline">Crypto Categories (vs BTC)</span>
              <span className="sm:hidden">Crypto</span>
            </button>
          </div>

          {/* Timeframe selector */}
          <div className="flex items-center bg-[#1e222d] border border-[#2a2e39] rounded p-0.5">
            {(['1w', '1mo', '3mo', '6mo', '1y'] as const).map(tf => (
              <button
                key={tf}
                id={`btn-tf-${tf}`}
                onClick={() => setTimeframe(tf)}
                className={cn(
                  "px-2 sm:px-2.5 py-1.5 text-xs font-mono font-bold rounded transition-colors uppercase",
                  timeframe === tf ? "bg-[#00ff9d] text-black" : "text-[#848e9c] hover:text-white"
                )}
              >
                {tf}
              </button>
            ))}
          </div>

          {/* Refresh button */}
          <button
            id="btn-refresh-momentum"
            onClick={fetchData}
            disabled={loading}
            title="Refresh relative strength data"
            className="p-2 rounded bg-[#1e222d] border border-[#2a2e39] text-[#848e9c] hover:text-white hover:bg-[#2a2e39] transition-colors disabled:opacity-50"
          >
            <RefreshCw className={cn("w-4 h-4", loading && "animate-spin text-[#00ff9d]")} />
          </button>

          {/* Guide / Playbook button */}
          {onOpenGuide && (
            <button
              onClick={onOpenGuide}
              className="px-2.5 sm:px-3 py-1.5 rounded bg-[#1e222d] hover:bg-[#2a2e39] border border-[#ffaa00]/40 text-[#ffaa00] text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
              title="Step-by-step trading playbook: how to use sector momentum and buy stocks"
            >
              <HelpCircle className="w-3.5 h-3.5 text-[#ffaa00]" />
              <span className="hidden sm:inline">How to Trade & Buy</span>
              <span className="sm:hidden">Guide</span>
            </button>
          )}

          {/* Direct Sector Profit Picks button */}
          {onOpenProfitPicks && (
            <button
              id="btn-direct-profit-picks"
              onClick={onOpenProfitPicks}
              className="px-2.5 sm:px-3 py-1.5 rounded bg-gradient-to-r from-[#00ff9d] to-[#00b0ff] text-black text-xs font-black flex items-center gap-1.5 hover:opacity-90 shadow-md transition-all active:scale-95 whitespace-nowrap"
              title="Directly analyse sectors and scan for winning strategy stock picks"
            >
              <Zap className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">⚡ Direct Profit Picks</span>
              <span className="sm:hidden">⚡ Profit Picks</span>
            </button>
          )}
        </div>
      </div>

      {/* Benchmark Summary Strip */}
      {data && (
        <div className="bg-[#10141e] border-b border-[#1e222d] px-4 py-2.5 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="text-[#848e9c] uppercase font-mono text-[10px] tracking-wider">Benchmark Index:</span>
              <span className="font-bold text-white text-sm">{data.benchmark.name} ({data.benchmark.symbol})</span>
            </div>
            <div className="flex items-center gap-1.5 font-mono">
              <span className="text-[#848e9c]">Price:</span>
              <span className="font-bold text-white">{data.benchmark.currentPrice.toLocaleString()}</span>
              <span className={cn(
                "px-1.5 py-0.5 rounded text-[10px] font-bold",
                data.benchmark.todayChange >= 0 ? "text-[#00ff9d] bg-[#00ff9d]/10" : "text-[#f44336] bg-[#f44336]/10"
              )}>
                {data.benchmark.todayChange >= 0 ? '+' : ''}{data.benchmark.todayChangePct.toFixed(2)}% Today
              </span>
            </div>
            <div className="flex items-center gap-1.5 font-mono">
              <span className="text-[#848e9c]">{timeframe.toUpperCase()} Return:</span>
              <span className={cn("font-bold", data.benchmark.periodReturnPct >= 0 ? "text-[#00ff9d]" : "text-[#f44336]")}>
                {data.benchmark.periodReturnPct >= 0 ? '+' : ''}{data.benchmark.periodReturnPct.toFixed(2)}%
              </span>
            </div>
          </div>

          {/* Market Rally Health Summary */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-[#00ff9d] animate-pulse" />
              <span className="text-[#848e9c] text-[11px]">
                <strong className="text-white">{data.summary.leadingCount}</strong> Leading
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-[#00b0ff]" />
              <span className="text-[#848e9c] text-[11px]">
                <strong className="text-white">{data.summary.improvingCount}</strong> Improving
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-[#ffaa00]" />
              <span className="text-[#848e9c] text-[11px]">
                <strong className="text-white">{data.summary.weakeningCount}</strong> Weakening
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-[#f44336]" />
              <span className="text-[#848e9c] text-[11px]">
                <strong className="text-white">{data.summary.laggingCount}</strong> Lagging
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="p-4 space-y-4 flex-1">
        {loading && !data && (
          <div className="h-96 flex flex-col items-center justify-center gap-3 text-[#848e9c]">
            <RefreshCw className="w-8 h-8 animate-spin text-[#00ff9d]" />
            <p className="text-sm font-medium">Calculating Relative Strength vs Benchmark...</p>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-lg bg-[#f44336]/10 border border-[#f44336]/30 text-[#f44336] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <span className="text-sm">{error}</span>
            </div>
            <button
              onClick={fetchData}
              className="px-3 py-1 rounded text-xs bg-[#f44336] text-white font-bold hover:bg-[#d32f2f]"
            >
              Retry
            </button>
          </div>
        )}

        {data && (
          <>
            {/* Top Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-[#131722] border border-[#1e222d] rounded-lg p-3.5 flex flex-col justify-between">
                <span className="text-[11px] font-bold text-[#848e9c] uppercase tracking-wider">Top Market Leader</span>
                {data.summary.topLeader ? (
                  <div className="mt-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white text-sm">{data.summary.topLeader.name}</span>
                      <span className="text-xs font-mono font-bold text-[#00ff9d]">
                        +{data.summary.topLeader.excessReturnPct.toFixed(2)}%
                      </span>
                    </div>
                    <span className="text-[11px] text-[#848e9c] font-mono">
                      Alpha vs {data.benchmark.name}
                    </span>
                  </div>
                ) : (
                  <span className="text-sm text-[#848e9c] mt-2">None</span>
                )}
              </div>

              <div className="bg-[#131722] border border-[#1e222d] rounded-lg p-3.5 flex flex-col justify-between">
                <span className="text-[11px] font-bold text-[#848e9c] uppercase tracking-wider">Most Lagging Sector</span>
                {data.summary.topLaggard ? (
                  <div className="mt-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white text-sm">{data.summary.topLaggard.name}</span>
                      <span className="text-xs font-mono font-bold text-[#f44336]">
                        {data.summary.topLaggard.excessReturnPct.toFixed(2)}%
                      </span>
                    </div>
                    <span className="text-[11px] text-[#848e9c] font-mono">
                      Alpha vs {data.benchmark.name}
                    </span>
                  </div>
                ) : (
                  <span className="text-sm text-[#848e9c] mt-2">None</span>
                )}
              </div>

              <div className="bg-[#131722] border border-[#1e222d] rounded-lg p-3.5 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#848e9c] uppercase tracking-wider">Rally Breadth</span>
                  <span className="text-xs font-mono font-bold text-white">{data.summary.outperformingPct}%</span>
                </div>
                <div className="mt-2">
                  <div className="w-full h-2 bg-[#1e222d] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#00b0ff] to-[#00ff9d]"
                      style={{ width: `${data.summary.outperformingPct}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-[#848e9c] font-mono mt-1 block">
                    {data.sectors.filter(s => s.excessReturnPct > 0).length} of {data.sectors.length} sectors beating benchmark
                  </span>
                </div>
              </div>

              <div className="bg-[#131722] border border-[#1e222d] rounded-lg p-3.5 flex flex-col justify-between">
                <span className="text-[11px] font-bold text-[#848e9c] uppercase tracking-wider">Sector Rotation Focus</span>
                <div className="mt-2 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-sm text-[#00b0ff]">
                      {data.summary.improvingCount} Early Turnarounds
                    </span>
                    <span className="text-[10px] text-[#848e9c] block font-mono">
                      Rising momentum breakouts
                    </span>
                  </div>
                  <button
                    onClick={() => setSelectedQuadrant('IMPROVING')}
                    className="px-2 py-1 text-[10px] font-bold rounded bg-[#00b0ff]/20 text-[#00b0ff] border border-[#00b0ff]/30 hover:bg-[#00b0ff]/30 transition-colors"
                  >
                    Filter
                  </button>
                </div>
              </div>
            </div>

            {/* View Visualizer Tabs Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1e222d] pb-2">
              <div className="flex items-center gap-1 bg-[#131722] p-1 rounded-lg border border-[#1e222d]">
                <button
                  id="tab-rrg"
                  onClick={() => setActiveTab('rrg')}
                  className={cn(
                    "px-3 py-1.5 rounded text-xs font-semibold transition-colors flex items-center gap-1.5",
                    activeTab === 'rrg'
                      ? "bg-[#2962ff] text-white shadow-sm"
                      : "text-[#848e9c] hover:text-white hover:bg-[#1e222d]"
                  )}
                >
                  <Crosshair className="w-3.5 h-3.5 text-[#00ff9d]" />
                  <span>RRG Momentum Quadrant</span>
                </button>
                <button
                  id="tab-chart"
                  onClick={() => setActiveTab('chart')}
                  className={cn(
                    "px-3 py-1.5 rounded text-xs font-semibold transition-colors flex items-center gap-1.5",
                    activeTab === 'chart'
                      ? "bg-[#2962ff] text-white shadow-sm"
                      : "text-[#848e9c] hover:text-white hover:bg-[#1e222d]"
                  )}
                >
                  <LineChartIcon className="w-3.5 h-3.5 text-[#00b0ff]" />
                  <span>Relative Performance Curve</span>
                </button>
                <button
                  id="tab-heatmap"
                  onClick={() => setActiveTab('heatmap')}
                  className={cn(
                    "px-3 py-1.5 rounded text-xs font-semibold transition-colors flex items-center gap-1.5",
                    activeTab === 'heatmap'
                      ? "bg-[#2962ff] text-white shadow-sm"
                      : "text-[#848e9c] hover:text-white hover:bg-[#1e222d]"
                  )}
                >
                  <BarChart2 className="w-3.5 h-3.5 text-[#ffaa00]" />
                  <span>Outperformance Ranking</span>
                </button>
              </div>

              {/* Quadrant Quick Filter */}
              <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
                <span className="text-[10px] text-[#848e9c] uppercase font-bold mr-1 shrink-0 flex items-center gap-1">
                  <Filter className="w-3 h-3" /> Filter:
                </span>
                {(['ALL', 'LEADING', 'IMPROVING', 'WEAKENING', 'LAGGING'] as const).map(q => (
                  <button
                    key={q}
                    onClick={() => setSelectedQuadrant(q)}
                    className={cn(
                      "px-2 py-1 rounded text-[10px] font-bold uppercase transition-colors shrink-0",
                      selectedQuadrant === q
                        ? "bg-white text-black font-extrabold"
                        : "bg-[#1e222d] text-[#848e9c] hover:text-white hover:bg-[#2a2e39]"
                    )}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            {/* TAB 1: RRG 2D Momentum Quadrant */}
            {activeTab === 'rrg' && (
              <div className="bg-[#131722] border border-[#1e222d] rounded-xl p-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                  <div>
                    <h2 className="text-sm font-bold text-white flex items-center gap-2">
                      <span>Relative Rotation Graph (RRG)</span>
                      <span className="text-xs font-normal text-[#848e9c]">
                        RS-Ratio (Strength vs Benchmark) vs RS-Momentum (Acceleration)
                      </span>
                    </h2>
                  </div>
                  <div className="text-xs font-mono text-[#848e9c]">
                    Center (100, 100) = Benchmark Level ({data.benchmark.name})
                  </div>
                </div>

                {/* 2D Interactive RRG Canvas */}
                <div className="relative w-full h-[440px] rounded-lg border border-[#1e222d] overflow-hidden bg-[#0a0d14]">
                  {/* Quadrant background overlays */}
                  <div className="absolute inset-0 grid grid-cols-2 grid-rows-2">
                    {/* Top-Left: IMPROVING */}
                    <div className="border-r border-b border-[#1e222d]/60 bg-[#00b0ff]/5 p-3 flex flex-col justify-between">
                      <div className="flex items-center gap-1.5 text-[#00b0ff] text-xs font-bold uppercase tracking-wider">
                        <Zap className="w-3.5 h-3.5" />
                        <span>IMPROVING (Breakout candidates)</span>
                      </div>
                      <span className="text-[10px] text-[#00b0ff]/60 font-mono">
                        Low Strength • Accelerating Momentum
                      </span>
                    </div>

                    {/* Top-Right: LEADING */}
                    <div className="border-b border-[#1e222d]/60 bg-[#00ff9d]/5 p-3 flex flex-col justify-between items-end">
                      <div className="flex items-center gap-1.5 text-[#00ff9d] text-xs font-bold uppercase tracking-wider">
                        <TrendingUp className="w-3.5 h-3.5" />
                        <span>LEADING (Market Rally Drivers)</span>
                      </div>
                      <span className="text-[10px] text-[#00ff9d]/60 font-mono text-right">
                        High Strength • Accelerating Momentum
                      </span>
                    </div>

                    {/* Bottom-Left: LAGGING */}
                    <div className="border-r border-[#1e222d]/60 bg-[#f44336]/5 p-3 flex flex-col justify-between">
                      <span className="text-[10px] text-[#f44336]/60 font-mono">
                        Low Strength • Decelerating Momentum
                      </span>
                      <div className="flex items-center gap-1.5 text-[#f44336] text-xs font-bold uppercase tracking-wider">
                        <TrendingDown className="w-3.5 h-3.5" />
                        <span>LAGGING (Underperformers)</span>
                      </div>
                    </div>

                    {/* Bottom-Right: WEAKENING */}
                    <div className="bg-[#ffaa00]/5 p-3 flex flex-col justify-between items-end">
                      <span className="text-[10px] text-[#ffaa00]/60 font-mono text-right">
                        High Strength • Decelerating Momentum
                      </span>
                      <div className="flex items-center gap-1.5 text-[#ffaa00] text-xs font-bold uppercase tracking-wider">
                        <AlertCircle className="w-3.5 h-3.5" />
                        <span>WEAKENING (Overextended/Rolling over)</span>
                      </div>
                    </div>
                  </div>

                  {/* Crosshairs & Axis Lines */}
                  <div className="absolute left-1/2 top-0 bottom-0 w-[1px] bg-[#2a2e39] pointer-events-none" />
                  <div className="absolute top-1/2 left-0 right-0 h-[1px] bg-[#2a2e39] pointer-events-none" />

                  {/* Plotted Sector Nodes */}
                  {data.sectors.map(sector => {
                    // Normalize coordinates: range 92 to 108 mapped to 5% to 95%
                    const minVal = 92;
                    const maxVal = 108;
                    const xPct = Math.min(Math.max(((sector.rsRatio - minVal) / (maxVal - minVal)) * 100, 8), 92);
                    const yPct = Math.min(Math.max((1 - (sector.rsMomentum - minVal) / (maxVal - minVal)) * 100, 8), 92);

                    const isSelected = selectedSector?.symbol === sector.symbol;
                    const color = getQuadrantColor(sector.quadrant);

                    return (
                      <div
                        key={sector.symbol}
                        onClick={() => setSelectedSector(sector)}
                        style={{
                          left: `${xPct}%`,
                          top: `${yPct}%`,
                          transform: 'translate(-50%, -50%)'
                        }}
                        className={cn(
                          "absolute cursor-pointer group transition-all duration-200 z-10",
                          isSelected && "z-30 scale-110"
                        )}
                      >
                        {/* Node Bubble */}
                        <div
                          style={{
                            borderColor: color,
                            backgroundColor: isSelected ? color : 'rgba(19, 23, 34, 0.95)',
                            boxShadow: `0 0 12px ${color}55`
                          }}
                          className={cn(
                            "flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-mono font-bold transition-transform group-hover:scale-110",
                            isSelected ? "text-black ring-2 ring-white" : "text-white"
                          )}
                        >
                          <div
                            style={{ backgroundColor: isSelected ? '#000' : color }}
                            className="w-2 h-2 rounded-full shrink-0"
                          />
                          <span>{sector.symbol}</span>
                          <span
                            className={cn(
                              "text-[10px] px-1 rounded",
                              isSelected
                                ? "bg-black/20 text-black font-extrabold"
                                : sector.excessReturnPct >= 0
                                ? "text-[#00ff9d]"
                                : "text-[#f44336]"
                            )}
                          >
                            {sector.excessReturnPct >= 0 ? '+' : ''}{sector.excessReturnPct.toFixed(1)}%
                          </span>
                        </div>

                        {/* Tooltip on hover */}
                        <div className="absolute left-1/2 -top-2 -translate-x-1/2 -translate-y-full opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity bg-[#1b202c] border border-[#2a2e39] rounded-lg p-2.5 shadow-2xl z-40 whitespace-nowrap text-left text-xs min-w-[180px]">
                          <div className="font-bold text-white mb-1 border-b border-[#2a2e39] pb-1">
                            {sector.name} ({sector.symbol})
                          </div>
                          <div className="space-y-1 font-mono text-[11px]">
                            <div className="flex justify-between gap-3">
                              <span className="text-[#848e9c]">Regime:</span>
                              <span style={{ color }}>{sector.quadrant}</span>
                            </div>
                            <div className="flex justify-between gap-3">
                              <span className="text-[#848e9c]">Alpha vs Benchmark:</span>
                              <span className={sector.excessReturnPct >= 0 ? "text-[#00ff9d]" : "text-[#f44336]"}>
                                {sector.excessReturnPct >= 0 ? '+' : ''}{sector.excessReturnPct.toFixed(2)}%
                              </span>
                            </div>
                            <div className="flex justify-between gap-3">
                              <span className="text-[#848e9c]">RS-Ratio:</span>
                              <span className="text-white">{sector.rsRatio.toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between gap-3">
                              <span className="text-[#848e9c]">RS-Momentum:</span>
                              <span className="text-white">{sector.rsMomentum.toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between gap-3">
                              <span className="text-[#848e9c]">Mansfield RS:</span>
                              <span className="text-white">{sector.mansfieldRs.toFixed(2)}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 2: Multi-line Relative Performance Curve Chart */}
            {activeTab === 'chart' && (
              <div className="bg-[#131722] border border-[#1e222d] rounded-xl p-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                  <div>
                    <h2 className="text-sm font-bold text-white flex items-center gap-2">
                      <span>Relative Strength Alpha Curves (% Outperformance vs {data.benchmark.name})</span>
                    </h2>
                    <p className="text-xs text-[#848e9c]">
                      Dashed white line at 0.0% is the Benchmark. Curves above 0% represent sectors outperforming the market.
                    </p>
                  </div>
                  <button
                    onClick={() => setHiddenSectors(new Set())}
                    className="text-xs font-mono text-[#00ff9d] hover:underline"
                  >
                    Reset Visible Sectors
                  </button>
                </div>

                <div className="w-full h-[400px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartTimelineData} margin={{ top: 10, right: 20, left: 0, bottom: 20 }}>
                      <XAxis
                        dataKey="date"
                        stroke="#4a5260"
                        fontSize={10}
                        tickLine={false}
                      />
                      <YAxis
                        stroke="#4a5260"
                        fontSize={10}
                        tickFormatter={(v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`}
                        domain={['auto', 'auto']}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#1b202c',
                          borderColor: '#2a2e39',
                          borderRadius: '8px',
                          fontSize: '11px',
                          color: '#fff'
                        }}
                        formatter={(val: any, name: any) => [
                          `${Number(val) >= 0 ? '+' : ''}${Number(val).toFixed(2)}%`,
                          name === 'benchmark' ? `${data.benchmark.name} Baseline` : name
                        ]}
                      />
                      {/* Benchmark 0% Baseline */}
                      <ReferenceLine
                        y={0}
                        stroke="#ffffff"
                        strokeDasharray="4 4"
                        strokeWidth={1.5}
                        label={{ value: `${data.benchmark.name} (0.0%)`, fill: '#848e9c', fontSize: 10, position: 'right' }}
                      />
                      {/* Sector curves */}
                      {data.sectors.map((sector, idx) => {
                        const isHidden = hiddenSectors.has(sector.symbol);
                        const isSelected = selectedSector?.symbol === sector.symbol;
                        const strokeColor = SECTOR_COLORS[idx % SECTOR_COLORS.length];
                        return (
                          <Line
                            key={sector.symbol}
                            type="monotone"
                            dataKey={sector.symbol}
                            stroke={strokeColor}
                            strokeWidth={isSelected ? 3.5 : 1.8}
                            dot={false}
                            hide={isHidden}
                            strokeOpacity={isSelected ? 1 : hiddenSectors.size > 0 && !isSelected ? 0.3 : 0.85}
                          />
                        );
                      })}
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                {/* Sector Legend Chips */}
                <div className="flex flex-wrap gap-2 mt-4 pt-3 border-t border-[#1e222d]">
                  {data.sectors.map((sector, idx) => {
                    const isHidden = hiddenSectors.has(sector.symbol);
                    const isSelected = selectedSector?.symbol === sector.symbol;
                    const color = SECTOR_COLORS[idx % SECTOR_COLORS.length];
                    return (
                      <button
                        key={sector.symbol}
                        onClick={() => {
                          toggleSectorVisibility(sector.symbol);
                          setSelectedSector(sector);
                        }}
                        style={{
                          borderColor: isHidden ? '#2a2e39' : color,
                          backgroundColor: isSelected ? `${color}25` : isHidden ? '#131722' : '#1e222d'
                        }}
                        className={cn(
                          "px-2.5 py-1 rounded text-xs font-mono font-bold border transition-all flex items-center gap-1.5",
                          isHidden ? "opacity-40 text-[#848e9c]" : "text-white"
                        )}
                      >
                        <div style={{ backgroundColor: color }} className="w-2 h-2 rounded-full shrink-0" />
                        <span>{sector.name}</span>
                        <span className={sector.excessReturnPct >= 0 ? "text-[#00ff9d]" : "text-[#f44336]"}>
                          {sector.excessReturnPct >= 0 ? '+' : ''}{sector.excessReturnPct.toFixed(1)}%
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 3: Outperformance Ranking Bar Heatmap */}
            {activeTab === 'heatmap' && (
              <div className="bg-[#131722] border border-[#1e222d] rounded-xl p-4">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-sm font-bold text-white">
                    Ranked Sector Alpha (% Outperformance vs {data.benchmark.name})
                  </h2>
                  <span className="text-xs text-[#848e9c] font-mono">
                    Timeframe: {timeframe.toUpperCase()}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {data.sectors.map((sector, idx) => {
                    const isPositive = sector.excessReturnPct >= 0;
                    const maxExcess = Math.max(...data.sectors.map(s => Math.abs(s.excessReturnPct)), 1);
                    const barWidth = Math.min((Math.abs(sector.excessReturnPct) / maxExcess) * 100, 100);

                    return (
                      <div
                        key={sector.symbol}
                        onClick={() => setSelectedSector(sector)}
                        className={cn(
                          "p-2.5 rounded-lg border border-[#1e222d] bg-[#0d1017] hover:border-[#2962ff] transition-all cursor-pointer flex flex-col gap-1.5",
                          selectedSector?.symbol === sector.symbol && "border-[#2962ff] bg-[#1e222d]/40"
                        )}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <span className="w-5 font-mono text-[#848e9c] font-bold">#{idx + 1}</span>
                            <span className="font-bold text-white">{sector.name}</span>
                            <span className="text-[#848e9c] font-mono text-[11px]">({sector.symbol})</span>
                            {getQuadrantBadge(sector.quadrant)}
                          </div>
                          <div className="flex items-center gap-3 font-mono">
                            <span className="text-[#848e9c]">Return: {sector.periodReturnPct.toFixed(2)}%</span>
                            <span className={cn(
                              "font-bold px-2 py-0.5 rounded text-xs",
                              isPositive ? "text-[#00ff9d] bg-[#00ff9d]/15" : "text-[#f44336] bg-[#f44336]/15"
                            )}>
                              Alpha: {isPositive ? '+' : ''}{sector.excessReturnPct.toFixed(2)}%
                            </span>
                          </div>
                        </div>

                        {/* Progress Bar Container */}
                        <div className="w-full h-2 bg-[#1e222d] rounded-full overflow-hidden relative">
                          <div
                            style={{
                              width: `${barWidth}%`,
                              backgroundColor: getQuadrantColor(sector.quadrant)
                            }}
                            className="h-full rounded-full transition-all"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Detailed Sector Momentum Leaderboard Table */}
            <div className="bg-[#131722] border border-[#1e222d] rounded-xl overflow-hidden">
              <div className="p-4 border-b border-[#1e222d] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#171b26]">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#00ff9d]" />
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                    Sector Momentum Leaderboard
                  </h3>
                  <span className="text-xs text-[#848e9c] font-mono">({filteredSectors.length} Sectors)</span>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#848e9c]" />
                  <input
                    type="text"
                    placeholder="Search sector name or symbol..."
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    className="pl-8 pr-3 py-1.5 bg-[#0d1017] border border-[#2a2e39] rounded text-xs text-white focus:outline-none focus:border-[#2962ff] w-full sm:w-64"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#10141e] text-[#848e9c] font-mono uppercase text-[10px] tracking-wider border-b border-[#1e222d]">
                    <tr>
                      <th className="py-3 px-3">Rank</th>
                      <th className="py-3 px-4">Sector Name</th>
                      <th className="py-3 px-3">Regime Status</th>
                      <th className="py-3 px-3 text-right">Price (CMP)</th>
                      <th className="py-3 px-3 text-right">Today %</th>
                      <th className="py-3 px-3 text-right">{timeframe.toUpperCase()} Return</th>
                      <th className="py-3 px-4 text-right">Alpha vs Benchmark</th>
                      <th className="py-3 px-3 text-right">Mansfield RS</th>
                      <th className="py-3 px-3 text-right">RS-Ratio</th>
                      <th className="py-3 px-3 text-right">RS-Mom</th>
                      <th className="py-3 px-4 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1e222d]">
                    {filteredSectors.map((sector) => {
                      const isSelected = selectedSector?.symbol === sector.symbol;
                      const hasConstituents = (SECTOR_CONSTITUENTS[sector.symbol] || []).length > 0;

                      return (
                        <tr
                          key={sector.symbol}
                          onClick={() => setSelectedSector(sector)}
                          className={cn(
                            "hover:bg-[#1e222d]/60 cursor-pointer transition-colors",
                            isSelected && "bg-[#2962ff]/10"
                          )}
                        >
                          <td className="py-3 px-3 font-mono font-bold text-center w-12 text-[#848e9c]">
                            #{sector.rank}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-white text-sm">{sector.name}</div>
                            <div className="text-[#848e9c] font-mono text-[11px]">{sector.symbol}</div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {getQuadrantBadge(sector.quadrant)}
                          </td>
                          <td className="py-3 px-3 font-mono text-right text-white font-semibold">
                            {sector.currentPrice.toLocaleString()}
                          </td>
                          <td className={cn(
                            "py-3 px-3 font-mono text-right font-bold",
                            sector.todayChange >= 0 ? "text-[#00ff9d]" : "text-[#f44336]"
                          )}>
                            {sector.todayChange >= 0 ? '+' : ''}{sector.todayChangePct.toFixed(2)}%
                          </td>
                          <td className={cn(
                            "py-3 px-3 font-mono text-right",
                            sector.periodReturnPct >= 0 ? "text-[#00ff9d]" : "text-[#f44336]"
                          )}>
                            {sector.periodReturnPct >= 0 ? '+' : ''}{sector.periodReturnPct.toFixed(2)}%
                          </td>
                          <td className="py-3 px-4 text-right">
                            <span className={cn(
                              "font-mono font-bold px-2 py-0.5 rounded",
                              sector.excessReturnPct >= 0 ? "text-[#00ff9d] bg-[#00ff9d]/10" : "text-[#f44336] bg-[#f44336]/10"
                            )}>
                              {sector.excessReturnPct >= 0 ? '+' : ''}{sector.excessReturnPct.toFixed(2)}%
                            </span>
                          </td>
                          <td className="py-3 px-3 font-mono text-right text-white">
                            {sector.mansfieldRs.toFixed(2)}
                          </td>
                          <td className="py-3 px-3 font-mono text-right text-[#848e9c]">
                            {sector.rsRatio.toFixed(1)}
                          </td>
                          <td className="py-3 px-3 font-mono text-right text-[#848e9c]">
                            {sector.rsMomentum.toFixed(1)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5" onClick={e => e.stopPropagation()}>
                              <button
                                onClick={() => {
                                  setSelectedSector(sector);
                                  setIsConstituentsModalOpen(true);
                                }}
                                className="px-2 py-1 rounded bg-[#1e222d] hover:bg-[#2a2e39] text-white text-[11px] font-semibold transition-colors flex items-center gap-1"
                                title="View top constituent stocks"
                              >
                                <span>Stocks</span>
                              </button>
                              {hasConstituents && (
                                <button
                                  onClick={() => onScanConstituents(sector.symbol)}
                                  className="px-2.5 py-1 rounded bg-[#00ff9d] hover:bg-[#00e68e] text-black text-[11px] font-bold transition-colors flex items-center gap-1 shadow-sm"
                                  title={`Scan constituents of ${sector.name}`}
                                >
                                  <Play className="w-3 h-3 fill-current" />
                                  <span>Scan</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Selected Sector Drill-Down Card */}
            {selectedSector && (
              <div className="bg-[#131722] border border-[#1e222d] rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs text-[#848e9c] uppercase font-bold tracking-wider">Active Sector:</span>
                    <span className="text-base font-bold text-white">{selectedSector.name} ({selectedSector.symbol})</span>
                    {getQuadrantBadge(selectedSector.quadrant)}
                  </div>
                  <p className="text-xs text-[#848e9c]">
                    Outperforming {data.benchmark.name} by{' '}
                    <strong className={selectedSector.excessReturnPct >= 0 ? "text-[#00ff9d]" : "text-[#f44336]"}>
                      {selectedSector.excessReturnPct >= 0 ? '+' : ''}{selectedSector.excessReturnPct.toFixed(2)}%
                    </strong>{' '}
                    over the last {timeframe.toUpperCase()}.
                    {currentConstituents.length > 0 && ` Contains ${currentConstituents.length} tracked leading stocks.`}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsConstituentsModalOpen(true)}
                    className="px-3 py-2 rounded-lg bg-[#1e222d] border border-[#2a2e39] text-white text-xs font-semibold hover:bg-[#2a2e39] transition-colors"
                  >
                    View Constituents ({currentConstituents.length})
                  </button>
                  <button
                    onClick={() => onScanConstituents(selectedSector.symbol)}
                    className="px-4 py-2 rounded-lg bg-[#00ff9d] text-black text-xs font-bold hover:bg-[#00e68e] transition-colors flex items-center gap-1.5 shadow-md"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Run Scanner on {selectedSector.name}</span>
                  </button>
                  {onOpenProfitPicks && (
                    <button
                      onClick={onOpenProfitPicks}
                      className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#00ff9d] to-[#00b0ff] text-black text-xs font-black hover:opacity-90 transition-all flex items-center gap-1.5 shadow-md active:scale-95 whitespace-nowrap"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>⚡ Get Profit Picks</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Constituents Drawer / Modal */}
      {isConstituentsModalOpen && selectedSector && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <div className="bg-[#131722] border border-[#1e222d] rounded-xl max-w-xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-[#1e222d] flex items-center justify-between bg-[#171b26]">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <span>{selectedSector.name} Constituents</span>
                  {getQuadrantBadge(selectedSector.quadrant)}
                </h3>
                <span className="text-xs text-[#848e9c] font-mono">
                  {currentConstituents.length} Key Component Stocks ({selectedSector.symbol})
                </span>
              </div>
              <button
                onClick={() => setIsConstituentsModalOpen(false)}
                className="w-7 h-7 rounded-full bg-[#1e222d] text-[#848e9c] hover:text-white flex items-center justify-center font-bold"
              >
                ✕
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-2">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {currentConstituents.map((sym) => (
                  <div
                    key={sym}
                    onClick={() => {
                      if (onSelectStock) onSelectStock(sym);
                      setIsConstituentsModalOpen(false);
                    }}
                    className="p-2.5 rounded bg-[#0d1017] border border-[#1e222d] hover:border-[#2962ff] cursor-pointer transition-all flex flex-col justify-between"
                  >
                    <span className="font-mono font-bold text-xs text-white">{sym}</span>
                    <span className="text-[10px] text-[#848e9c] font-mono mt-1">Click to chart</span>
                  </div>
                ))}
              </div>

              {currentConstituents.length === 0 && (
                <div className="p-8 text-center text-[#848e9c] text-xs">
                  No predefined constituents configured for this index.
                </div>
              )}
            </div>

            <div className="p-4 border-t border-[#1e222d] bg-[#171b26] flex items-center justify-between">
              <span className="text-xs text-[#848e9c]">
                Ready to find breakout setups in this sector?
              </span>
              <button
                onClick={() => {
                  setIsConstituentsModalOpen(false);
                  onScanConstituents(selectedSector.symbol);
                }}
                className="px-4 py-2 rounded bg-[#00ff9d] text-black text-xs font-bold hover:bg-[#00e68e] transition-colors flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Scan All {selectedSector.name} Stocks</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
