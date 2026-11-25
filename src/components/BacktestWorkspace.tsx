import React, { useState, useEffect } from 'react';
import { 
  Play, 
  RefreshCw, 
  TrendingUp, 
  TrendingDown, 
  AlertCircle, 
  Sliders, 
  Download, 
  Calendar, 
  Search, 
  BarChart2, 
  Layers, 
  DollarSign, 
  ShieldAlert, 
  Target, 
  HelpCircle,
  ArrowRight,
  Sparkles,
  Trophy,
  Filter,
  CheckCircle2,
  XCircle,
  ChevronDown
} from 'lucide-react';
import { 
  AreaChart, 
  Area, 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  Tooltip, 
  ResponsiveContainer, 
  CartesianGrid, 
  BarChart, 
  Bar, 
  Cell,
  Legend
} from 'recharts';
import { 
  executeBacktest, 
  compareAllStrategies, 
  BacktestResult, 
  BacktestConfig, 
  STRATEGIES, 
  StrategyInfo,
  Trade 
} from '../lib/backtest';
import { isDollarSymbol, getCurrencySymbol } from '../lib/types';
import { cn } from './StockTable';

interface BacktestWorkspaceProps {
  initialSymbol?: string;
  initialStrategy?: string;
  onTrade?: (symbol: string, price?: number) => void;
  onOpenGuide?: () => void;
}

const PRESET_SYMBOLS = [
  { group: '🇮🇳 Nifty Leaders', symbols: ['RELIANCE.NS', 'TCS.NS', 'HDFCBANK.NS', 'INFY.NS', 'TATAMOTORS.NS', 'ICICIBANK.NS'] },
  { group: '🇮🇳 Sector Indices', symbols: ['^CNXIT', '^NSEBANK', '^CNXREALTY', '^CNXAUTO', '^CNXMETAL'] },
  { group: '🇺🇸 US Mega-Caps', symbols: ['NVDA', 'AAPL', 'MSFT', 'TSLA', 'SPY', 'QQQ', 'XLK'] },
  { group: '🇵🇰 PSX Leaders', symbols: ['OGDC.KA', 'ENGRO.KA', 'SYS.KA', 'LUCK.KA', 'HUBC.KA', 'MEBL.KA'] },
  { group: '🪙 Crypto Leaders', symbols: ['BTC-USD', 'ETH-USD', 'SOL-USD'] }
];

export function BacktestWorkspace({
  initialSymbol = 'RELIANCE.NS',
  initialStrategy = 'ep',
  onTrade,
  onOpenGuide
}: BacktestWorkspaceProps) {
  // Config state
  const [symbol, setSymbol] = useState(initialSymbol);
  const [searchInput, setSearchInput] = useState(initialSymbol);
  const [strategy, setStrategy] = useState(initialStrategy);
  const [timeframe, setTimeframe] = useState<'1D' | '1W'>('1D');
  const [periodRange, setPeriodRange] = useState<'6mo' | '1y' | '2y' | '3y' | '5y' | '10y' | 'custom'>('3y');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [initialCapital, setInitialCapital] = useState(100000);
  const [positionSizePct, setPositionSizePct] = useState(100);
  const [stopLossPct, setStopLossPct] = useState<number | null>(7);
  const [takeProfitPct, setTakeProfitPct] = useState<number | null>(20);
  const [trailingExit, setTrailingExit] = useState<'none' | 'ema20' | 'ema50'>('none');
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Execution state
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<BacktestResult | null>(null);
  const [comparisonResults, setComparisonResults] = useState<BacktestResult[] | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'trades' | 'drawdown' | 'compare'>('overview');
  const [tradeFilter, setTradeFilter] = useState<'all' | 'win' | 'loss'>('all');
  const [tradeSearch, setTradeSearch] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const currency = getCurrencySymbol(result?.symbol || symbol);

  // Run backtest
  const runTest = async (stratId = strategy) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const config: BacktestConfig = {
        symbol: symbol.trim().toUpperCase(),
        strategy: stratId,
        timeframe,
        periodRange,
        startDate: periodRange === 'custom' ? startDate : undefined,
        endDate: periodRange === 'custom' ? endDate : undefined,
        initialCapital,
        positionSizePct,
        stopLossPct: stopLossPct && stopLossPct > 0 ? stopLossPct : null,
        takeProfitPct: takeProfitPct && takeProfitPct > 0 ? takeProfitPct : null,
        trailingExit
      };

      const res = await executeBacktest(config);
      if (!res) {
        throw new Error(`Failed to load historical data for ${symbol}. Please verify the symbol.`);
      }
      setResult(res);

      // If comparison mode is active, update all strategies
      if (activeTab === 'compare') {
        const compareList = await compareAllStrategies(config);
        setComparisonResults(compareList);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Backtesting error occurred');
    } finally {
      setLoading(false);
    }
  };

  // Run all strategies comparison
  const runComparison = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const config = {
        symbol: symbol.trim().toUpperCase(),
        timeframe,
        periodRange,
        startDate: periodRange === 'custom' ? startDate : undefined,
        endDate: periodRange === 'custom' ? endDate : undefined,
        initialCapital,
        positionSizePct,
        stopLossPct: stopLossPct && stopLossPct > 0 ? stopLossPct : null,
        takeProfitPct: takeProfitPct && takeProfitPct > 0 ? takeProfitPct : null,
        trailingExit
      };
      const compareList = await compareAllStrategies(config);
      setComparisonResults(compareList);
      setActiveTab('compare');
    } catch (err: any) {
      setErrorMsg(err.message || 'Comparison error');
    } finally {
      setLoading(false);
    }
  };

  // Initial run
  useEffect(() => {
    runTest();
  }, [symbol, strategy, timeframe, periodRange]);

  const handleSymbolSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) {
      setSymbol(searchInput.trim().toUpperCase());
    }
  };

  const handleSelectPreset = (sym: string) => {
    setSearchInput(sym);
    setSymbol(sym);
  };

  const exportTradesCSV = () => {
    if (!result || result.trades.length === 0) return;
    const headers = ['Trade #', 'Status', 'Entry Date', 'Entry Price', 'Exit Date', 'Exit Price', 'Profit %', 'P&L Amount', 'Holding Days', 'Exit Reason', 'Capital After'];
    const rows = result.trades.map(t => [
      t.tradeNumber,
      t.status,
      t.entryDate,
      t.entryPrice.toFixed(2),
      t.exitDate,
      t.exitPrice.toFixed(2),
      t.profitPct.toFixed(2) + '%',
      t.pnlAmount.toFixed(2),
      t.holdingDays,
      `"${t.exitReason}"`,
      t.capitalAfterTrade.toFixed(2)
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${result.symbol}_${result.strategy}_backtest_trades.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const activeStrategyMeta = STRATEGIES.find(s => s.id === strategy);

  const filteredTrades = (result?.trades || []).filter(t => {
    if (tradeFilter === 'win' && t.status !== 'WIN') return false;
    if (tradeFilter === 'loss' && t.status !== 'LOSS') return false;
    if (tradeSearch) {
      const q = tradeSearch.toLowerCase();
      return t.entryDate.includes(q) || t.exitDate.includes(q) || t.exitReason.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="flex-1 flex flex-col h-full bg-[#0d1017] text-white overflow-hidden">
      {/* Top Header & Search Bar */}
      <div className="bg-[#131722] border-b border-[#2a2e39] p-3 md:p-4 shrink-0">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#2962ff]/20 text-[#2962ff] flex items-center justify-center border border-[#2962ff]/40 shrink-0">
              <BarChart2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base md:text-lg font-bold text-white tracking-wide">
                  Browser-Based Strategy Backtester
                </h1>
                <span className="text-[10px] bg-[#00ff9d]/20 text-[#00ff9d] border border-[#00ff9d]/30 px-2 py-0.5 rounded font-mono font-bold uppercase">
                  OHLCV Engine
                </span>
              </div>
              <p className="text-xs text-[#848e9c]">
                Test Win Rate, Max Drawdown & Total Profit with historical 10-year OHLCV data and Risk Management
              </p>
            </div>
          </div>

          {/* Quick Guide & Trade Buttons */}
          <div className="flex items-center gap-2 shrink-0">
            {onOpenGuide && (
              <button
                onClick={onOpenGuide}
                className="px-2.5 sm:px-3 py-1.5 bg-[#1e222d] hover:bg-[#2a2e39] text-[#848e9c] hover:text-white rounded border border-[#2a2e39] text-xs font-semibold flex items-center gap-1.5 transition-colors"
                title="View Trading Playbook"
              >
                <HelpCircle className="w-3.5 h-3.5 text-[#ffaa00]" />
                <span className="hidden sm:inline">Trading Playbook</span>
                <span className="sm:hidden">Playbook</span>
              </button>
            )}

            {result && onTrade && (
              <button
                onClick={() => onTrade(result.symbol, result.trades.length > 0 ? result.trades[result.trades.length - 1].exitPrice : undefined)}
                className="px-2.5 sm:px-3 py-1.5 bg-[#00ff9d] hover:bg-[#00e68d] text-black rounded text-xs font-bold flex items-center gap-1.5 transition-all shadow-md whitespace-nowrap"
              >
                <DollarSign className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Buy / Trade {result.symbol}</span>
                <span className="sm:hidden">Buy {result.symbol}</span>
              </button>
            )}
          </div>
        </div>

        {/* Primary Controls Bar */}
        <div className="mt-3 sm:mt-4 flex flex-wrap items-center gap-2">
          {/* Symbol Input */}
          <form onSubmit={handleSymbolSubmit} className="relative flex items-center flex-1 sm:flex-initial min-w-[140px]">
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Symbol (e.g. RELIANCE.NS, NVDA)"
              className="bg-[#1e222d] border border-[#2a2e39] focus:border-[#2962ff] text-white text-xs pl-7 pr-2 py-1.5 sm:px-8 sm:py-2 rounded font-mono font-bold w-full sm:w-[200px] focus:outline-none placeholder:text-[#848e9c]"
            />
            <Search className="w-3.5 h-3.5 text-[#848e9c] absolute left-2 top-2 sm:left-2.5 sm:top-2.5" />
            <button
              type="submit"
              className="hidden"
            >Submit</button>
          </form>

          {/* Strategy Selector Dropdown */}
          <div className="flex-1 min-w-[160px] sm:min-w-[200px] sm:max-w-[320px]">
            <select
              value={strategy}
              onChange={(e) => setStrategy(e.target.value)}
              className="w-full bg-[#1e222d] border border-[#2a2e39] text-white text-xs px-2.5 py-1.5 sm:px-3 sm:py-2 rounded focus:outline-none focus:border-[#2962ff] font-semibold"
            >
              {STRATEGIES.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {/* Period Range Buttons */}
          <div className="flex bg-[#1e222d] p-0.5 rounded border border-[#2a2e39] overflow-x-auto max-w-full">
            {(['6mo', '1y', '2y', '3y', '5y', '10y'] as const).map(p => (
              <button
                key={p}
                onClick={() => setPeriodRange(p)}
                className={cn(
                  "px-2 sm:px-2.5 py-1 text-[10px] sm:text-[11px] font-mono font-bold uppercase transition-colors rounded shrink-0",
                  periodRange === p ? "bg-[#2962ff] text-white" : "text-[#848e9c] hover:text-white"
                )}
              >
                {p}
              </button>
            ))}
          </div>

          {/* Timeframe selector */}
          <div className="flex bg-[#1e222d] p-0.5 rounded border border-[#2a2e39]">
            <button
              onClick={() => setTimeframe('1D')}
              className={cn(
                "px-2.5 py-1 text-[11px] font-mono font-bold transition-colors rounded",
                timeframe === '1D' ? "bg-[#00ff9d] text-black" : "text-[#848e9c] hover:text-white"
              )}
            >
              1D
            </button>
            <button
              onClick={() => setTimeframe('1W')}
              className={cn(
                "px-2.5 py-1 text-[11px] font-mono font-bold transition-colors rounded",
                timeframe === '1W' ? "bg-[#00ff9d] text-black" : "text-[#848e9c] hover:text-white"
              )}
            >
              1W
            </button>
          </div>

          {/* Advanced Risk Controls Toggle */}
          <button
            onClick={() => setShowAdvanced(!showAdvanced)}
            className={cn(
              "px-3 py-1.5 sm:py-2 text-xs font-semibold rounded border flex items-center gap-1.5 transition-colors",
              showAdvanced ? "bg-[#2a2e39] text-[#00ff9d] border-[#00ff9d]/40" : "bg-[#1e222d] text-[#848e9c] hover:text-white border-[#2a2e39]"
            )}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Risk Rules</span>
          </button>

          {/* Compare All Strategies Button */}
          <button
            onClick={runComparison}
            disabled={loading}
            className="px-3 py-1.5 sm:py-2 text-xs font-bold rounded bg-[#ffaa00]/20 hover:bg-[#ffaa00]/30 text-[#ffaa00] border border-[#ffaa00]/40 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            title="Compare performance across all 12 strategies"
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Rank All</span>
          </button>

          {/* Execute Button */}
          <button
            onClick={() => runTest()}
            disabled={loading}
            className="w-full sm:w-auto px-4 py-2 bg-[#2962ff] hover:bg-[#3d7eff] text-white font-bold text-xs rounded flex items-center justify-center gap-1.5 transition-all shadow-md sm:ml-auto"
          >
            {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" fill="currentColor" />}
            <span>{loading ? 'Simulating...' : 'Run Backtest'}</span>
          </button>
        </div>

        {/* Advanced Settings Drawer */}
        {showAdvanced && (
          <div className="mt-3 p-3 bg-[#171b26] rounded-lg border border-[#2a2e39] grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3 text-xs animate-in fade-in duration-150">
            <div>
              <label className="text-[#848e9c] block mb-1">Starting Capital ({currency})</label>
              <input
                type="number"
                value={initialCapital}
                onChange={(e) => setInitialCapital(Number(e.target.value))}
                className="w-full bg-[#1e222d] border border-[#2a2e39] rounded px-2.5 py-1.5 font-mono text-white"
              />
            </div>
            <div>
              <label className="text-[#848e9c] block mb-1">Stop Loss % (SL)</label>
              <input
                type="number"
                value={stopLossPct ?? ''}
                placeholder="None"
                onChange={(e) => setStopLossPct(e.target.value ? Number(e.target.value) : null)}
                className="w-full bg-[#1e222d] border border-[#2a2e39] rounded px-2.5 py-1.5 font-mono text-white"
              />
            </div>
            <div>
              <label className="text-[#848e9c] block mb-1">Take Profit % (TP)</label>
              <input
                type="number"
                value={takeProfitPct ?? ''}
                placeholder="None (Ride Trend)"
                onChange={(e) => setTakeProfitPct(e.target.value ? Number(e.target.value) : null)}
                className="w-full bg-[#1e222d] border border-[#2a2e39] rounded px-2.5 py-1.5 font-mono text-white"
              />
            </div>
            <div>
              <label className="text-[#848e9c] block mb-1">Trailing Exit Rule</label>
              <select
                value={trailingExit}
                onChange={(e: any) => setTrailingExit(e.target.value)}
                className="w-full bg-[#1e222d] border border-[#2a2e39] rounded px-2.5 py-1.5 text-white"
              >
                <option value="none">Strategy Default</option>
                <option value="ema20">Close &lt; 20 EMA</option>
                <option value="ema50">Close &lt; 50 EMA</option>
              </select>
            </div>
            <div>
              <label className="text-[#848e9c] block mb-1">Position Size %</label>
              <select
                value={positionSizePct}
                onChange={(e) => setPositionSizePct(Number(e.target.value))}
                className="w-full bg-[#1e222d] border border-[#2a2e39] rounded px-2.5 py-1.5 text-white"
              >
                <option value={100}>100% (Full Capital)</option>
                <option value={50}>50% (2 Positions)</option>
                <option value={25}>25% (4 Positions)</option>
                <option value={20}>20% (5 Positions)</option>
                <option value={10}>10% (10 Positions)</option>
              </select>
            </div>
          </div>
        )}

        {/* Quick Symbol Preset Chips */}
        <div className="mt-3 flex items-center gap-2 overflow-x-auto scrollbar-hide py-0.5">
          <span className="text-[10px] font-bold text-[#848e9c] uppercase shrink-0">Quick Test:</span>
          {PRESET_SYMBOLS.flatMap(g => g.symbols).map(sym => (
            <button
              key={sym}
              onClick={() => handleSelectPreset(sym)}
              className={cn(
                "px-2 py-0.5 text-[10px] font-mono rounded border transition-colors shrink-0",
                symbol === sym 
                  ? "bg-[#2962ff]/30 text-white border-[#2962ff]" 
                  : "bg-[#1e222d] text-[#848e9c] hover:text-white border-[#2a2e39] hover:bg-[#2a2e39]"
              )}
            >
              {sym.replace('.NS', '').replace('.KA', '')}
            </button>
          ))}
        </div>
      </div>

      {/* Strategy Description Banner */}
      {activeStrategyMeta && (
        <div className="bg-[#171b26] border-b border-[#2a2e39] px-4 py-2 flex flex-col sm:flex-row sm:items-center justify-between text-xs gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <span className="font-bold text-white">{activeStrategyMeta.name}:</span>
            <span className="text-[#848e9c]">{activeStrategyMeta.shortDesc}</span>
          </div>
          <div className="flex items-center gap-3 text-[#848e9c] text-[11px] shrink-0 font-mono">
            <span>Holding: <strong className="text-white">{activeStrategyMeta.typicalHoldingDays}</strong></span>
            <span>Recommended TF: <strong className="text-[#00ff9d]">{activeStrategyMeta.recommendedTimeframe}</strong></span>
          </div>
        </div>
      )}

      {/* Error Message */}
      {errorMsg && (
        <div className="p-3 bg-[#f44336]/10 border-b border-[#f44336]/30 text-[#f44336] text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Main Backtest View Body */}
      <div className="flex-1 flex flex-col min-h-0 overflow-y-auto p-3 md:p-4 space-y-4 pb-24 lg:pb-4">
        {loading && !result ? (
          <div className="flex-1 flex flex-col items-center justify-center min-h-[300px]">
            <RefreshCw className="w-8 h-8 text-[#00ff9d] animate-spin mb-3" />
            <span className="text-sm font-mono text-[#848e9c]">Fetching 10-Year OHLCV and Simulating Trades...</span>
          </div>
        ) : !result ? (
          <div className="flex-1 flex flex-col items-center justify-center text-[#848e9c] min-h-[300px]">
            <BarChart2 className="w-12 h-12 opacity-30 mb-2" />
            <span>Select a stock and click "Run Backtest"</span>
          </div>
        ) : (
          <>
            {/* Top Primary Metrics Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 shrink-0">
              <div className="bg-[#131722] border border-[#2a2e39] p-3 rounded-lg flex flex-col">
                <span className="text-[10px] text-[#848e9c] uppercase font-mono tracking-wider mb-1">Total Return</span>
                <span className={cn(
                  "text-xl md:text-2xl font-bold font-mono",
                  result.totalProfitPct >= 0 ? "text-[#00ff9d]" : "text-[#f44336]"
                )}>
                  {result.totalProfitPct >= 0 ? '+' : ''}{result.totalProfitPct.toFixed(1)}%
                </span>
                <span className="text-[10px] text-[#848e9c] mt-1 font-mono">
                  {result.totalProfit >= 0 ? '+' : ''}{currency}{Math.round(result.totalProfit).toLocaleString()}
                </span>
              </div>

              <div className="bg-[#131722] border border-[#2a2e39] p-3 rounded-lg flex flex-col">
                <span className="text-[10px] text-[#848e9c] uppercase font-mono tracking-wider mb-1">Win Rate</span>
                <span className={cn(
                  "text-xl md:text-2xl font-bold font-mono",
                  result.winRate >= 50 ? "text-[#00ff9d]" : result.winRate >= 40 ? "text-[#ffaa00]" : "text-[#f44336]"
                )}>
                  {result.winRate.toFixed(1)}%
                </span>
                <span className="text-[10px] text-[#848e9c] mt-1">
                  {result.winningTrades} Wins / {result.losingTrades} Losses
                </span>
              </div>

              <div className="bg-[#131722] border border-[#2a2e39] p-3 rounded-lg flex flex-col">
                <span className="text-[10px] text-[#848e9c] uppercase font-mono tracking-wider mb-1">Max Drawdown</span>
                <span className="text-xl md:text-2xl font-bold font-mono text-[#f44336]">
                  -{result.maxDrawdown.toFixed(1)}%
                </span>
                <span className="text-[10px] text-[#848e9c] mt-1">
                  Peak Capital Decline
                </span>
              </div>

              <div className="bg-[#131722] border border-[#2a2e39] p-3 rounded-lg flex flex-col">
                <span className="text-[10px] text-[#848e9c] uppercase font-mono tracking-wider mb-1">Profit Factor</span>
                <span className={cn(
                  "text-xl md:text-2xl font-bold font-mono",
                  result.profitFactor >= 1.5 ? "text-[#00ff9d]" : result.profitFactor >= 1.0 ? "text-white" : "text-[#f44336]"
                )}>
                  {result.profitFactor.toFixed(2)}
                </span>
                <span className="text-[10px] text-[#848e9c] mt-1">
                  Gross Win / Gross Loss
                </span>
              </div>

              <div className="bg-[#131722] border border-[#2a2e39] p-3 rounded-lg flex flex-col">
                <span className="text-[10px] text-[#848e9c] uppercase font-mono tracking-wider mb-1">Buy & Hold Return</span>
                <span className={cn(
                  "text-xl md:text-2xl font-bold font-mono",
                  result.benchmarkReturnPct >= 0 ? "text-[#b2b5be]" : "text-[#f44336]"
                )}>
                  {result.benchmarkReturnPct >= 0 ? '+' : ''}{result.benchmarkReturnPct.toFixed(1)}%
                </span>
                <span className={cn("text-[10px] mt-1 font-mono font-bold", result.alphaPct >= 0 ? "text-[#00ff9d]" : "text-[#f44336]")}>
                  Alpha: {result.alphaPct >= 0 ? '+' : ''}{result.alphaPct.toFixed(1)}%
                </span>
              </div>

              <div className="bg-[#131722] border border-[#2a2e39] p-3 rounded-lg flex flex-col">
                <span className="text-[10px] text-[#848e9c] uppercase font-mono tracking-wider mb-1">Total Trades</span>
                <span className="text-xl md:text-2xl font-bold font-mono text-white">
                  {result.totalTrades}
                </span>
                <span className="text-[10px] text-[#848e9c] mt-1">
                  Avg Hold: {result.avgDurationDays} Days
                </span>
              </div>
            </div>

            {/* Navigation Tabs for Views */}
            <div className="flex border-b border-[#2a2e39] gap-3 sm:gap-4 text-xs font-bold overflow-x-auto scrollbar-hide shrink-0 whitespace-nowrap">
              <button
                onClick={() => setActiveTab('overview')}
                className={cn(
                  "pb-2 border-b-2 transition-colors",
                  activeTab === 'overview' ? "border-[#2962ff] text-white" : "border-transparent text-[#848e9c] hover:text-white"
                )}
              >
                Equity Curve & Performance
              </button>
              <button
                onClick={() => setActiveTab('trades')}
                className={cn(
                  "pb-2 border-b-2 transition-colors flex items-center gap-1.5",
                  activeTab === 'trades' ? "border-[#2962ff] text-white" : "border-transparent text-[#848e9c] hover:text-white"
                )}
              >
                <span>Trade Journal Logs</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#1e222d] text-[#848e9c]">
                  {result.trades.length}
                </span>
              </button>
              <button
                onClick={() => setActiveTab('drawdown')}
                className={cn(
                  "pb-2 border-b-2 transition-colors",
                  activeTab === 'drawdown' ? "border-[#2962ff] text-white" : "border-transparent text-[#848e9c] hover:text-white"
                )}
              >
                Underwater Drawdown Chart
              </button>
              <button
                onClick={() => {
                  setActiveTab('compare');
                  if (!comparisonResults) runComparison();
                }}
                className={cn(
                  "pb-2 border-b-2 transition-colors flex items-center gap-1.5",
                  activeTab === 'compare' ? "border-[#ffaa00] text-[#ffaa00]" : "border-transparent text-[#848e9c] hover:text-white"
                )}
              >
                <Trophy className="w-3.5 h-3.5" />
                <span>Strategy Ranking Leaderboard</span>
              </button>
            </div>

            {/* TAB 1: Overview (Equity Curve + Trade P&L Bar Chart) */}
            {activeTab === 'overview' && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Main Equity Curve */}
                <div className="lg:col-span-2 bg-[#131722] border border-[#2a2e39] rounded-lg p-4 flex flex-col min-h-[350px]">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        Portfolio Equity vs Buy & Hold
                        <span className="text-[10px] text-[#848e9c] font-mono">({result.startDate} to {result.endDate})</span>
                      </h3>
                      <p className="text-xs text-[#848e9c]">
                        Growth of {currency}{result.initialCapital.toLocaleString()} initial capital
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-xs font-mono">
                      <div className="flex items-center gap-1.5">
                        <div className="w-3 h-3 rounded-full bg-[#00ff9d]" />
                        <span className="text-white">Strategy: {currency}{Math.round(result.finalCapital).toLocaleString()}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="w-3 h-3 rounded-full bg-[#848e9c]" />
                        <span className="text-[#848e9c]">Buy & Hold</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex-1 w-full min-h-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={result.equityCurve}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e222d" />
                        <XAxis 
                          dataKey="time" 
                          stroke="#2a2e39" 
                          tick={{ fill: '#848e9c', fontSize: 10 }} 
                          minTickGap={40} 
                        />
                        <YAxis 
                          domain={['auto', 'auto']} 
                          stroke="#2a2e39" 
                          tick={{ fill: '#848e9c', fontSize: 10 }}
                          tickFormatter={(v) => `${currency}${(v / 1000).toFixed(0)}k`}
                        />
                        <Tooltip
                          contentStyle={{ backgroundColor: '#131722', border: '1px solid #2a2e39', borderRadius: '8px', fontSize: '11px' }}
                          labelStyle={{ color: '#848e9c', marginBottom: '4px' }}
                          formatter={(value: number, name: string) => [
                            `${currency}${Math.round(value).toLocaleString()}`,
                            name === 'strategyValue' ? `${result.strategyName}` : 'Buy & Hold'
                          ]}
                        />
                        <Line 
                          type="monotone" 
                          dataKey="strategyValue" 
                          name="strategyValue" 
                          stroke="#00ff9d" 
                          strokeWidth={2} 
                          dot={false} 
                        />
                        <Line 
                          type="monotone" 
                          dataKey="benchmarkValue" 
                          name="benchmarkValue" 
                          stroke="#848e9c" 
                          strokeWidth={1.5} 
                          strokeDasharray="4 4" 
                          dot={false} 
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Trade Return % Distribution Bar Chart */}
                <div className="bg-[#131722] border border-[#2a2e39] rounded-lg p-4 flex flex-col min-h-[350px]">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-sm font-bold text-white">Trade Returns (%)</h3>
                      <p className="text-xs text-[#848e9c]">Green = Winners, Red = Losses</p>
                    </div>
                    <span className="text-xs font-mono font-bold text-[#848e9c]">
                      Avg: {result.avgProfitPct >= 0 ? '+' : ''}{result.avgProfitPct.toFixed(1)}%
                    </span>
                  </div>

                  <div className="flex-1 w-full min-h-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={result.trades}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e222d" vertical={false} />
                        <XAxis 
                          dataKey="tradeNumber" 
                          stroke="#2a2e39" 
                          tick={{ fill: '#848e9c', fontSize: 10 }} 
                        />
                        <YAxis 
                          stroke="#2a2e39" 
                          tick={{ fill: '#848e9c', fontSize: 10 }}
                          tickFormatter={(v) => `${v}%`}
                        />
                        <Tooltip
                          contentStyle={{ backgroundColor: '#131722', border: '1px solid #2a2e39', borderRadius: '8px', fontSize: '11px' }}
                          formatter={(v: number, name: string, props: any) => [
                            `${v >= 0 ? '+' : ''}${v.toFixed(2)}% (${currency}${Math.round(props.payload.pnlAmount).toLocaleString()})`,
                            `Trade #${props.payload.tradeNumber}`
                          ]}
                          labelFormatter={(label) => `Trade #${label}`}
                        />
                        <Bar dataKey="profitPct" radius={[2, 2, 0, 0]}>
                          {result.trades.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.profitPct >= 0 ? '#00ff9d' : '#f44336'} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: Trades Journal Table */}
            {activeTab === 'trades' && (
              <div className="bg-[#131722] border border-[#2a2e39] rounded-lg flex flex-col overflow-hidden">
                {/* Table Filter Controls */}
                <div className="p-3 border-b border-[#2a2e39] flex flex-wrap items-center justify-between gap-3 bg-[#171b26]">
                  <div className="flex items-center gap-2">
                    <div className="flex bg-[#1e222d] p-0.5 rounded border border-[#2a2e39]">
                      <button
                        onClick={() => setTradeFilter('all')}
                        className={cn("px-3 py-1 text-xs font-bold rounded", tradeFilter === 'all' ? "bg-[#2962ff] text-white" : "text-[#848e9c]")}
                      >
                        All ({result.trades.length})
                      </button>
                      <button
                        onClick={() => setTradeFilter('win')}
                        className={cn("px-3 py-1 text-xs font-bold rounded", tradeFilter === 'win' ? "bg-[#00ff9d] text-black" : "text-[#848e9c]")}
                      >
                        Wins ({result.winningTrades})
                      </button>
                      <button
                        onClick={() => setTradeFilter('loss')}
                        className={cn("px-3 py-1 text-xs font-bold rounded", tradeFilter === 'loss' ? "bg-[#f44336] text-white" : "text-[#848e9c]")}
                      >
                        Losses ({result.losingTrades})
                      </button>
                    </div>

                    <div className="relative">
                      <input
                        type="text"
                        value={tradeSearch}
                        onChange={(e) => setTradeSearch(e.target.value)}
                        placeholder="Search date or exit reason..."
                        className="bg-[#1e222d] border border-[#2a2e39] rounded text-xs px-7 py-1 text-white placeholder:text-[#848e9c] focus:outline-none"
                      />
                      <Search className="w-3.5 h-3.5 text-[#848e9c] absolute left-2 top-2" />
                    </div>
                  </div>

                  <button
                    onClick={exportTradesCSV}
                    className="px-3 py-1.5 bg-[#1e222d] hover:bg-[#2a2e39] text-[#848e9c] hover:text-white rounded border border-[#2a2e39] text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Trades to CSV</span>
                  </button>
                </div>

                {/* Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#1e222d] text-[#848e9c] uppercase font-semibold border-b border-[#2a2e39]">
                      <tr>
                        <th className="p-3">#</th>
                        <th className="p-3">Status</th>
                        <th className="p-3">Entry Date</th>
                        <th className="p-3 text-right">Entry Price</th>
                        <th className="p-3">Exit Date</th>
                        <th className="p-3 text-right">Exit Price</th>
                        <th className="p-3 text-right">Return %</th>
                        <th className="p-3 text-right">Net P&L</th>
                        <th className="p-3 text-right">Holding</th>
                        <th className="p-3">Exit Reason</th>
                        <th className="p-3 text-right">Portfolio Equity</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1e222d]">
                      {filteredTrades.map(trade => (
                        <tr key={trade.id} className="hover:bg-[#1e222d]/50 transition-colors">
                          <td className="p-3 font-mono text-[#848e9c]">#{trade.tradeNumber}</td>
                          <td className="p-3">
                            <span className={cn(
                              "px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono",
                              trade.status === 'WIN' ? "bg-[#00ff9d]/20 text-[#00ff9d]" : "bg-[#f44336]/20 text-[#f44336]"
                            )}>
                              {trade.status}
                            </span>
                          </td>
                          <td className="p-3 font-mono text-white">{trade.entryDate}</td>
                          <td className="p-3 text-right font-mono text-[#b2b5be]">{currency}{trade.entryPrice.toFixed(2)}</td>
                          <td className="p-3 font-mono text-white">{trade.exitDate}</td>
                          <td className="p-3 text-right font-mono text-[#b2b5be]">{currency}{trade.exitPrice.toFixed(2)}</td>
                          <td className="p-3 text-right font-mono font-bold">
                            <span className={trade.profitPct >= 0 ? "text-[#00ff9d]" : "text-[#f44336]"}>
                              {trade.profitPct >= 0 ? '+' : ''}{trade.profitPct.toFixed(2)}%
                            </span>
                          </td>
                          <td className="p-3 text-right font-mono font-semibold">
                            <span className={trade.pnlAmount >= 0 ? "text-[#00ff9d]" : "text-[#f44336]"}>
                              {trade.pnlAmount >= 0 ? '+' : ''}{currency}{Math.round(trade.pnlAmount).toLocaleString()}
                            </span>
                          </td>
                          <td className="p-3 text-right font-mono text-[#848e9c]">{trade.holdingDays}d</td>
                          <td className="p-3 text-xs text-[#b2b5be] max-w-[150px] truncate">{trade.exitReason}</td>
                          <td className="p-3 text-right font-mono font-bold text-white">{currency}{Math.round(trade.capitalAfterTrade).toLocaleString()}</td>
                        </tr>
                      ))}
                      {filteredTrades.length === 0 && (
                        <tr>
                          <td colSpan={11} className="p-8 text-center text-[#848e9c]">
                            No trades matching filter
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 3: Drawdown Chart */}
            {activeTab === 'drawdown' && (
              <div className="bg-[#131722] border border-[#2a2e39] rounded-lg p-4 flex flex-col min-h-[350px]">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold text-white">Underwater Drawdown Curve</h3>
                    <p className="text-xs text-[#848e9c]">Percentage decline from historical portfolio equity peak</p>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#f44336]">
                    Max Drawdown: -{result.maxDrawdown.toFixed(2)}%
                  </span>
                </div>

                <div className="flex-1 w-full min-h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={result.equityCurve}>
                      <defs>
                        <linearGradient id="ddColor" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#f44336" stopOpacity={0.4}/>
                          <stop offset="95%" stopColor="#f44336" stopOpacity={0.05}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e222d" />
                      <XAxis 
                        dataKey="time" 
                        stroke="#2a2e39" 
                        tick={{ fill: '#848e9c', fontSize: 10 }} 
                        minTickGap={40} 
                      />
                      <YAxis 
                        stroke="#2a2e39" 
                        tick={{ fill: '#848e9c', fontSize: 10 }}
                        tickFormatter={(v) => `-${v}%`}
                      />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#131722', border: '1px solid #2a2e39', borderRadius: '8px', fontSize: '11px' }}
                        formatter={(v: number) => [`-${v.toFixed(2)}%`, 'Drawdown']}
                        labelStyle={{ color: '#848e9c' }}
                      />
                      <Area 
                        type="monotone" 
                        dataKey="drawdownPct" 
                        stroke="#f44336" 
                        fill="url(#ddColor)" 
                        strokeWidth={1.5} 
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* TAB 4: Strategy Ranking Leaderboard */}
            {activeTab === 'compare' && (
              <div className="bg-[#131722] border border-[#2a2e39] rounded-lg p-4 flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-[#ffaa00]" />
                      Strategy Performance Ranking on {result.symbol}
                    </h3>
                    <p className="text-xs text-[#848e9c]">
                      Side-by-side comparison answering: Which strategy produces the highest profit and win rate on this asset?
                    </p>
                  </div>
                  <button
                    onClick={runComparison}
                    disabled={loading}
                    className="px-3 py-1.5 bg-[#1e222d] hover:bg-[#2a2e39] text-white rounded border border-[#2a2e39] text-xs font-semibold flex items-center gap-1.5"
                  >
                    <RefreshCw className={cn("w-3.5 h-3.5", loading ? "animate-spin" : "")} />
                    <span>Re-Rank All</span>
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#1e222d] text-[#848e9c] uppercase font-semibold border-b border-[#2a2e39]">
                      <tr>
                        <th className="p-3">Rank</th>
                        <th className="p-3">Strategy</th>
                        <th className="p-3 text-right">Total Return</th>
                        <th className="p-3 text-right">Win Rate</th>
                        <th className="p-3 text-right">Max Drawdown</th>
                        <th className="p-3 text-right">Profit Factor</th>
                        <th className="p-3 text-right">Trades</th>
                        <th className="p-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1e222d]">
                      {(comparisonResults || []).map((item, idx) => (
                        <tr 
                          key={item.strategy}
                          className={cn(
                            "hover:bg-[#1e222d]/50 transition-colors",
                            item.strategy === strategy ? "bg-[#2962ff]/10" : ""
                          )}
                        >
                          <td className="p-3 font-mono font-bold">
                            {idx === 0 ? '🥇 #1' : idx === 1 ? '🥈 #2' : idx === 2 ? '🥉 #3' : `#${idx + 1}`}
                          </td>
                          <td className="p-3 font-bold text-white">
                            <div className="flex items-center gap-2">
                              <span>{item.strategyName}</span>
                              {item.strategy === strategy && (
                                <span className="text-[10px] bg-[#2962ff]/30 text-[#2962ff] px-1.5 py-0.5 rounded font-mono">ACTIVE</span>
                              )}
                            </div>
                          </td>
                          <td className="p-3 text-right font-mono font-bold text-sm">
                            <span className={item.totalProfitPct >= 0 ? "text-[#00ff9d]" : "text-[#f44336]"}>
                              {item.totalProfitPct >= 0 ? '+' : ''}{item.totalProfitPct.toFixed(1)}%
                            </span>
                          </td>
                          <td className="p-3 text-right font-mono font-semibold">
                            <span className={item.winRate >= 50 ? "text-[#00ff9d]" : "text-[#b2b5be]"}>
                              {item.winRate.toFixed(1)}%
                            </span>
                          </td>
                          <td className="p-3 text-right font-mono text-[#f44336]">
                            -{item.maxDrawdown.toFixed(1)}%
                          </td>
                          <td className="p-3 text-right font-mono text-white">
                            {item.profitFactor.toFixed(2)}
                          </td>
                          <td className="p-3 text-right font-mono text-[#848e9c]">
                            {item.totalTrades}
                          </td>
                          <td className="p-3 text-right">
                            <button
                              onClick={() => {
                                setStrategy(item.strategy);
                                setResult(item);
                                setActiveTab('overview');
                              }}
                              className="px-2.5 py-1 bg-[#2962ff] hover:bg-[#3d7eff] text-white rounded text-[11px] font-bold"
                            >
                              Load
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
