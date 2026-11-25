import { ScanResult } from './types';
import { safeFetch } from './api';

export interface Trade {
  id: string;
  tradeNumber: number;
  entryIndex: number;
  exitIndex: number;
  entryDate: string;
  exitDate: string;
  entryPrice: number;
  exitPrice: number;
  profitPct: number;
  pnlAmount: number;
  durationBars: number;
  holdingDays: number;
  exitReason: string;
  capitalAfterTrade: number;
  status: 'WIN' | 'LOSS';
}

export interface EquityPoint {
  time: string;
  timestamp: number;
  strategyValue: number;
  benchmarkValue: number;
  drawdownPct: number;
}

export interface BacktestResult {
  strategy: string;
  strategyName: string;
  symbol: string;
  timeframe: string;
  periodLabel: string;
  startDate: string;
  endDate: string;
  initialCapital: number;
  finalCapital: number;
  totalProfit: number;
  totalProfitPct: number;
  cagr: number;
  benchmarkReturnPct: number;
  alphaPct: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRate: number;
  profitFactor: number;
  maxDrawdown: number;
  avgProfitPct: number;
  avgWinPct: number;
  avgLossPct: number;
  rewardRiskRatio: number;
  maxConsecutiveWins: number;
  maxConsecutiveLosses: number;
  avgDurationBars: number;
  avgDurationDays: number;
  trades: Trade[];
  capitalCurve: { time: string; value: number }[]; // For backward compatibility with existing components
  equityCurve: EquityPoint[];
}

export interface BacktestConfig {
  symbol: string;
  strategy: string;
  timeframe?: '1D' | '1W';
  periodRange: '6mo' | '1y' | '2y' | '3y' | '5y' | '10y' | 'custom';
  startDate?: string;
  endDate?: string;
  initialCapital?: number;
  positionSizePct?: number;
  stopLossPct?: number | null; // e.g. 5 means 5% SL
  takeProfitPct?: number | null; // e.g. 15 means 15% TP
  trailingExit?: 'none' | 'ema20' | 'ema50';
  maxHoldingBars?: number | null;
  benchmarkSymbol?: string;
}

export interface StrategyInfo {
  id: string;
  name: string;
  shortDesc: string;
  details: string;
  recommendedTimeframe: '1D' | '1W';
  typicalHoldingDays: string;
}

export const STRATEGIES: StrategyInfo[] = [
  {
    id: 'ep',
    name: 'Episodic Pivot (EP)',
    shortDesc: 'Qullamaggie Catalyst Gap-Up + Massive Volume Explosion (1.5x - 3x+)',
    details: 'Pioneered by Kristjan Qullamaggie & Pradeep Bonde (Stockbee). Catches explosive multi-day/multi-week momentum runners breaking out with major volume expansions after earnings surprises, guidance upgrades, or technical inflection points.',
    recommendedTimeframe: '1D',
    typicalHoldingDays: '5-25 days'
  },
  {
    id: 'htf',
    name: 'High Tight Flag (HTF)',
    shortDesc: 'Dan Zanger Momentum Advance (+45%+) + Tight Sideways Flag (<22%)',
    details: 'The rarest and most explosive momentum pattern in trading history. Stock skyrockets 50-100%+ in 4-8 weeks, then consolidates in a shallow sideways flag (<22% depth) before blasting out to new highs.',
    recommendedTimeframe: '1D',
    typicalHoldingDays: '10-35 days'
  },
  {
    id: 'kell',
    name: 'Oliver Kell 10/20 EMA Crossback',
    shortDesc: '2020 US Investing Champion (+941%): Wedge Pop & Low-Volume EMA Retest',
    details: 'Developed by Oliver Kell (2020 U.S. Investing Champion). Trades the Cycle of Price Action where a leading stock surges above its 10/20 EMAs, pulls back gently on light volume to test the rising 10/20 EMA support, and resumes its primary trend with a green reversal close.',
    recommendedTimeframe: '1D',
    typicalHoldingDays: '7-20 days'
  },
  {
    id: 'vcp',
    name: 'Minervini VCP / SEPA',
    shortDesc: 'Stage 2 Growth Trend + Volatility Contraction Pattern (Supply Absorption)',
    details: 'Mark Minervini SEPA Trend Template with Volatility Contraction. Identifies institutional accumulation where price swings contract consecutively (narrowing ranges) in an established Stage 2 uptrend before expanding into a rapid markup phase.',
    recommendedTimeframe: '1D',
    typicalHoldingDays: '20-60 days'
  },
  {
    id: 'insideBar',
    name: 'Inside Bar Breakout',
    shortDesc: 'Narrow-Range Inside Day Volatility Coiling + Breakout above 20 EMA',
    details: 'High-probability swing trading system that captures explosive range expansions following an inside bar consolidation day that closes green above the 20-day exponential moving average.',
    recommendedTimeframe: '1D',
    typicalHoldingDays: '5-15 days'
  },
  {
    id: 'stage2',
    name: 'Stan Weinstein Stage 2 Breakout',
    shortDesc: 'Multi-Month Base Breakout into Stage 2 Growth with Rising 200 EMA & RS',
    details: 'Stan Weinstein Classic Stage Analysis. Enters when a stock transitions from Stage 1 base-building into a powerful Stage 2 advancing phase on rising 200 EMA (30-week line) and sustained Relative Strength outperformance.',
    recommendedTimeframe: '1W',
    typicalHoldingDays: '30-90 days'
  },
  {
    id: 'pocketPivot',
    name: 'Pocket Pivot Early-Entry',
    shortDesc: 'Dr. Kacher & Gil Morales: Up-Volume > 10-Day Max Down-Volume inside Base',
    details: 'Early institutional accumulation footprint inside a constructive base above the 10 EMA and 50 EMA. Allows positioning before the breakout occurs with tighter risk and maximum asymmetric reward.',
    recommendedTimeframe: '1D',
    typicalHoldingDays: '10-30 days'
  },
  {
    id: 'dorseyRs',
    name: 'Tom Dorsey RS Multi-Bagger (P&F Double Top)',
    shortDesc: 'Dorsey Wright: RS > 123 EMA + Double Top Buy Signal in Column of X',
    details: 'Systematic Relative Strength model developed by Tom Dorsey (Dorsey, Wright & Associates). Flags multi-bagger institutional accumulation when the stock relative strength line is above its 123 EMA and breaks out to a 25-day high in a rising column of X while trading above rising 50 and 200 EMAs.',
    recommendedTimeframe: '1D',
    typicalHoldingDays: '30-120 days'
  },
  {
    id: 'rsBlueSky',
    name: 'IBD / Minervini RS Blue Sky Leader',
    shortDesc: 'RS Line hits New 52W High BEFORE Stock Price Breaks Out',
    details: 'The #1 historical precursor of 10x-50x multi-bagger winners (William O\'Neil & Mark Minervini). Triggers when the stock\'s Relative Strength line reaches a new 52-week high while the stock price is still consolidating in a base within 15% of highs, signaling stealth institutional accumulation.',
    recommendedTimeframe: '1D',
    typicalHoldingDays: '20-90 days'
  },
  {
    id: 'athBreakout',
    name: 'Multi-Year / ATH Breakout',
    shortDesc: 'Indian Market #1: 52W / Multi-Year High Breakout (Zero Overhead Resistance)',
    details: 'The premier positional setup in the Indian market (NSE/BSE). Clears all historical overhead resistance after 1-3+ years of accumulation. Because no trapped sellers remain overhead, institutions can drive multi-bagger markup runs (100% to 300%+).',
    recommendedTimeframe: '1D',
    typicalHoldingDays: '40-150 days'
  },
  {
    id: 'darvasBox',
    name: 'Nicolas Darvas Box Breakout',
    shortDesc: 'Darvas Box Ceiling Breakout with Volume Surge above Rising 50 EMA',
    details: 'Nicolas Darvas step-ladder trend model tailored for high-growth Indian midcaps and smallcaps. Enters when a stock coils within a 6-22% defined rectangular box and shatters the top boundary on heavy institutional volume.',
    recommendedTimeframe: '1D',
    typicalHoldingDays: '20-75 days'
  },
  {
    id: 'ema50Pullback',
    name: '50 EMA Golden Pullback',
    shortDesc: 'Super-Trend 50 EMA Low-Risk Retest & Bullish Reversal Bounce',
    details: 'Leading stocks in established super-trends (20 EMA > 50 EMA > 200 EMA with positive RS) pull back to test their rising 50 EMA support on declining volume (VDU). Provides low-risk institutional entries with 3-4% risk and 1:3+ asymmetric profit targets.',
    recommendedTimeframe: '1D',
    typicalHoldingDays: '15-45 days'
  },
  {
    id: 'ipoBase',
    name: 'IPO / Fresh Base Breakout',
    shortDesc: 'High-Growth Young Leader First Stage Base Breakout (10-35% Depth)',
    details: 'Institutional anchor accumulation in newly listed high-growth leaders. Captures the breakout from the very first 10-25 week consolidation base without historical resistance overhead.',
    recommendedTimeframe: '1D',
    typicalHoldingDays: '30-100 days'
  },
  {
    id: 'connorsRsi',
    name: 'Larry Connors RSI(2) Mean Reversion',
    shortDesc: 'Quant Win Rate #1 (76%): 2-Period RSI < 10 Oversold Snapback in Bull Trend',
    details: 'One of the highest backtested win-rate strategies in quantitative finance (71%-81.5% across 25+ years). Developed by Larry Connors & Cesar Alvarez. Identifies extreme short-term panic sell-offs in stocks above their 200 EMA where RSI(2) drops below 10, entering on the close and exiting on mean-reversion snapbacks above the 5 SMA.',
    recommendedTimeframe: '1D',
    typicalHoldingDays: '3-8 days'
  },
  {
    id: 'nr7',
    name: 'Toby Crabel NR7 Volatility Breakout',
    shortDesc: 'Quant Win Rate #2 (69%): Narrowest Range in 7 Days Volatility Coil + Expansion',
    details: 'Systematic volatility compression setup documented by Toby Crabel. When a leading stock above its 50 EMA contracts into the narrowest range of the past 7 days (NR7), the coiled energy causes a violent directional breakout with an asymmetric 69% win rate.',
    recommendedTimeframe: '1D',
    typicalHoldingDays: '5-15 days'
  }
];

// In-memory candle cache
const ohlcvCache = new Map<string, any[]>();

export async function fetchHistoricalOHLCV(symbol: string, range = '10y', interval = '1d'): Promise<any[]> {
  const cacheKey = `${symbol}-${range}-${interval}`;
  if (ohlcvCache.has(cacheKey)) {
    return ohlcvCache.get(cacheKey)!;
  }

  try {
    const res = await safeFetch(`/api/historical?symbol=${encodeURIComponent(symbol)}&range=${range}&interval=${interval}`, {
      retries: 2,
      retryDelayMs: 400
    });
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const json = await res.json();
    const result = json?.chart?.result?.[0];
    if (!result || !result.timestamp) throw new Error('Invalid format');

    const timestamps: number[] = result.timestamp;
    const quote = result.indicators?.quote?.[0] || {};
    const candles: any[] = [];

    for (let i = 0; i < timestamps.length; i++) {
      if (quote.close && quote.close[i] != null) {
        const d = new Date(timestamps[i] * 1000);
        candles.push({
          timestamp: timestamps[i],
          time: d.toISOString().split('T')[0],
          dateObj: d,
          open: quote.open?.[i] ?? quote.close[i],
          high: quote.high?.[i] ?? quote.close[i],
          low: quote.low?.[i] ?? quote.close[i],
          close: quote.close[i],
          volume: quote.volume?.[i] || 0
        });
      }
    }

    ohlcvCache.set(cacheKey, candles);
    return candles;
  } catch (err) {
    console.warn(`Failed to fetch historical data for ${symbol}:`, err);
    return [];
  }
}

function calculateSMA(values: number[], period: number): (number | null)[] {
  const res: (number | null)[] = new Array(values.length).fill(null);
  if (values.length < period) return res;
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  res[period - 1] = sum / period;
  for (let i = period; i < values.length; i++) {
    sum += values[i] - values[i - period];
    res[i] = sum / period;
  }
  return res;
}

function calculateEMA(values: number[], period: number): (number | null)[] {
  const res: (number | null)[] = new Array(values.length).fill(null);
  if (values.length < period) return res;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  res[period - 1] = sum / period;
  for (let i = period; i < values.length; i++) {
    res[i] = (values[i] - (res[i - 1] as number)) * k + (res[i - 1] as number);
  }
  return res;
}

function calculateMACD(values: number[], fast: number, slow: number, signal: number) {
  const fastEma = calculateEMA(values, fast);
  const slowEma = calculateEMA(values, slow);
  const macdLine: (number | null)[] = new Array(values.length).fill(null);
  for (let i = 0; i < values.length; i++) {
    if (fastEma[i] != null && slowEma[i] != null) {
      macdLine[i] = (fastEma[i] as number) - (slowEma[i] as number);
    }
  }

  const validStart = slow - 1;
  const validMacd: number[] = [];
  const validIndices: number[] = [];
  for (let i = validStart; i < macdLine.length; i++) {
    if (macdLine[i] != null) {
      validMacd.push(macdLine[i] as number);
      validIndices.push(i);
    }
  }

  const signalPart = calculateEMA(validMacd, signal);
  const signalLine: (number | null)[] = new Array(values.length).fill(null);
  const hist: (number | null)[] = new Array(values.length).fill(null);

  for (let i = 0; i < signalPart.length; i++) {
    const idx = validIndices[i];
    signalLine[idx] = signalPart[i];
    if (macdLine[idx] != null && signalPart[i] != null) {
      hist[idx] = (macdLine[idx] as number) - (signalPart[i] as number);
    }
  }

  return { macd: macdLine, signal: signalLine, hist };
}

function calculateRSI(values: number[], period: number = 14): (number | null)[] {
  const rsi: (number | null)[] = new Array(values.length).fill(null);
  if (values.length <= period) return rsi;

  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;
  rsi[period] = avgLoss === 0 ? 100 : 100 - (100 / (1 + (avgGain / avgLoss)));

  for (let i = period + 1; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;

    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;

    if (avgLoss === 0) {
      rsi[i] = 100;
    } else {
      const rs = avgGain / avgLoss;
      rsi[i] = 100 - (100 / (1 + rs));
    }
  }

  return rsi;
}

/**
 * Executes a full backtest for a single strategy on historical OHLCV data.
 */
export async function executeBacktest(config: BacktestConfig): Promise<BacktestResult | null> {
  const {
    symbol,
    strategy,
    timeframe = '1D',
    periodRange = '3y',
    startDate,
    endDate,
    initialCapital = 100000,
    positionSizePct = 100,
    stopLossPct = null,
    takeProfitPct = null,
    trailingExit = 'none',
    maxHoldingBars = null,
  } = config;

  // Detect benchmark symbol if not supplied
  let benchmark = config.benchmarkSymbol;
  if (!benchmark) {
    if (symbol.endsWith('.NS') || symbol.endsWith('.BO')) benchmark = '^NSEI';
    else if (symbol.endsWith('.KA')) benchmark = 'PAK';
    else if (symbol.includes('-USD') || symbol.includes('-USDT') || symbol.includes('BTC') || symbol.includes('ETH')) benchmark = 'BTC-USD';
    else benchmark = '^GSPC';
  }

  // 1. Fetch historical candles (fetch 10y to allow maximum indicator warmup)
  const [stockCandles, benchmarkCandles] = await Promise.all([
    fetchHistoricalOHLCV(symbol, '10y', timeframe === '1W' ? '1wk' : '1d'),
    fetchHistoricalOHLCV(benchmark, '10y', timeframe === '1W' ? '1wk' : '1d')
  ]);

  if (!stockCandles || stockCandles.length < 250) {
    console.warn(`Insufficient candle data for ${symbol} (${stockCandles?.length || 0} bars)`);
    return null;
  }

  // Map benchmark closes by date for RS calculation
  const benchmarkMap = new Map<string, number>();
  benchmarkCandles.forEach(c => benchmarkMap.set(c.time, c.close));

  const closes = stockCandles.map(c => c.close);
  const times = stockCandles.map(c => c.time);
  const totalBars = stockCandles.length;

  // 2. Pre-calculate technical indicators across the entire series
  const ema10 = calculateEMA(closes, 10);
  const ema20 = calculateEMA(closes, 20);
  const ema30 = calculateEMA(closes, 30);
  const ema40 = calculateEMA(closes, 40);
  const ema50 = calculateEMA(closes, 50);
  const ema100 = calculateEMA(closes, 100);
  const ema200 = calculateEMA(closes, 200);
  const sma9 = calculateSMA(closes, 9);
  const sma5 = calculateSMA(closes, 5);
  const rsi2 = calculateRSI(closes, 2);
  const sma150 = calculateSMA(closes, 150);

  // RS series vs Benchmark
  const rsValues: (number | null)[] = [];
  for (let i = 0; i < totalBars; i++) {
    const bClose = benchmarkMap.get(times[i]);
    if (bClose != null && bClose > 0) {
      rsValues.push(closes[i] / bClose);
    } else {
      // Fallback: previous RS or null
      rsValues.push(rsValues.length > 0 ? rsValues[rsValues.length - 1] : null);
    }
  }

  // Clean RS values for EMA calculation
  const validRsValues = rsValues.map(v => v ?? 1.0);
  const rsEma123 = calculateEMA(validRsValues, 123);
  const rsSma200 = calculateSMA(validRsValues, 200);
  const macd = calculateMACD(closes, 42, 43, 43);

  // 3. Determine the simulation start index based on periodRange
  let simStartIndex = 252; // default at least 252 bars for warmup
  const now = new Date();

  if (periodRange === 'custom' && startDate) {
    const customStart = new Date(startDate).getTime();
    const foundIdx = stockCandles.findIndex(c => c.dateObj.getTime() >= customStart);
    if (foundIdx !== -1) simStartIndex = Math.max(252, foundIdx);
  } else if (periodRange !== '10y') {
    let daysBack = 365 * 3; // default 3y
    if (periodRange === '6mo') daysBack = 180;
    else if (periodRange === '1y') daysBack = 365;
    else if (periodRange === '2y') daysBack = 365 * 2;
    else if (periodRange === '3y') daysBack = 365 * 3;
    else if (periodRange === '5y') daysBack = 365 * 5;

    const targetTime = now.getTime() - daysBack * 24 * 60 * 60 * 1000;
    const foundIdx = stockCandles.findIndex(c => c.dateObj.getTime() >= targetTime);
    if (foundIdx !== -1) simStartIndex = Math.max(252, foundIdx);
  }

  let simEndIndex = totalBars - 1;
  if (periodRange === 'custom' && endDate) {
    const customEnd = new Date(endDate).getTime();
    const foundEnd = stockCandles.findIndex(c => c.dateObj.getTime() > customEnd);
    if (foundEnd !== -1) simEndIndex = foundEnd - 1;
  }

  if (simStartIndex >= simEndIndex) {
    simStartIndex = Math.max(252, simEndIndex - 100);
  }

  // 4. Bar-by-bar simulation
  let capital = initialCapital;
  let inTrade = false;
  let entryPrice = 0;
  let entryIndex = 0;
  let entryBarDate = '';
  let sharesHeld = 0;
  let allocatedCapital = 0;
  let cashBalance = capital;
  let peakCapital = capital;
  let maxDrawdown = 0;

  const trades: Trade[] = [];
  const equityCurve: EquityPoint[] = [];
  const capitalCurve: { time: string; value: number }[] = [];

  const initialStockClose = closes[simStartIndex];
  const periodsPerYear = timeframe === '1W' ? 52 : 252;
  const periodsPerQuarter = timeframe === '1W' ? 13 : 63;
  const periodsPerMonth = timeframe === '1W' ? 4 : 21;

  for (let i = simStartIndex; i <= simEndIndex; i++) {
    const currentBar = stockCandles[i];
    const currentClose = currentBar.close;
    const currentOpen = currentBar.open;
    const currentHigh = currentBar.high;
    const currentLow = currentBar.low;
    const isGreen = currentClose > currentOpen;

    const e10 = ema10[i];
    const e20 = ema20[i];
    const e30 = ema30[i];
    const e40 = ema40[i];
    const e50 = ema50[i];
    const e100 = ema100[i];
    const e200 = ema200[i];
    const s150 = sma150[i];
    const rs = rsValues[i];
    const rsEma = rsEma123[i];
    const rsPositive = rs != null && rsEma != null && rs > rsEma;

    if (!inTrade) {
      let isEntry = false;

      if (strategy === 'ep') {
        // Episodic Pivot: Catalyst Gap/Surge + Volume Explosion closing strong
        if (i >= 21 && e20 != null) {
          const prevC = closes[i - 1];
          const gapOrSurge = (currentClose >= prevC * 1.035) || (currentOpen >= prevC * 1.025);
          const past20Vol = stockCandles.slice(i - 21, i).reduce((sum, c) => sum + (c.volume || 0), 0) / 20;
          const volExplosion = past20Vol > 0 ? (currentBar.volume >= past20Vol * 1.4) : true;
          const barR = currentHigh - currentLow;
          const closeNearHigh = barR > 0 ? ((currentClose - currentLow) / barR) >= 0.50 : true;
          isEntry = gapOrSurge && volExplosion && closeNearHigh && isGreen && rsPositive;
        }
      } else if (strategy === 'htf') {
        // High Tight Flag: +45%+ advance in prior 40 bars + tight consolidation (<23% depth) + breakout
        if (i >= 40 && e20 != null) {
          const lookback = stockCandles.slice(i - 40, i + 1);
          const high40 = Math.max(...lookback.map(b => b.high));
          const low40 = Math.min(...lookback.slice(0, 25).map(b => b.low));
          const priorRun = low40 > 0 ? ((high40 - low40) / low40) * 100 : 0;
          
          const flagLow = Math.min(...stockCandles.slice(i - 15, i + 1).map(b => b.low));
          const pullback = high40 > 0 ? ((high40 - flagLow) / high40) * 100 : 0;
          const rec5Closes = closes.slice(i - 6, i);
          const breakout = currentClose >= Math.max(...rec5Closes);
          
          isEntry = priorRun >= 40 && pullback <= 23 && currentClose > e20 && breakout && isGreen && rsPositive;
        }
      } else if (strategy === 'kell') {
        // Oliver Kell 10/20 EMA Crossback: Trend alignment, retest of 10 or 20 EMA, and reversal bounce
        if (e10 != null && e20 != null && e50 != null && i >= 5) {
          const emaAligned = e10 > e20 && e20 > e50;
          const recentBars = stockCandles.slice(i - 4, i);
          const testedEma = recentBars.some(b => {
            const dist10 = Math.abs(b.low - e10) / e10;
            const dist20 = Math.abs(b.low - e20) / e20;
            return dist10 <= 0.02 || dist20 <= 0.02 || b.low <= e10;
          });
          const bounce = currentClose >= e10 && isGreen;
          isEntry = emaAligned && testedEma && bounce && rsPositive;
        }
      } else if (strategy === 'vcp' || strategy === 'minervini') {
        // Minervini VCP / SEPA: Stage 2 + Volatility Contraction Pattern
        if (e50 != null && s150 != null && e200 != null && i >= 250) {
          const sliceCloses = closes.slice(i - 250, i + 1);
          const low52w = Math.min(...sliceCloses);
          const high52w = Math.max(...sliceCloses);
          
          const range5 = Math.max(...closes.slice(i - 5, i + 1)) - Math.min(...closes.slice(i - 5, i + 1));
          const range15 = Math.max(...closes.slice(i - 20, i - 5)) - Math.min(...closes.slice(i - 20, i - 5));
          const isContracting = range15 > 0 ? (range5 / range15) <= 0.85 : true;

          isEntry = currentClose > e50 &&
                    currentClose > s150 &&
                    e50 > s150 &&
                    s150 > e200 &&
                    currentClose > low52w * 1.25 &&
                    currentClose > high52w * 0.78 &&
                    isContracting &&
                    rsPositive &&
                    isGreen;
        }
      } else if (strategy === 'insideBar') {
        // Inside Bar Breakout
        if (i >= 1 && e20 != null) {
          const prevBar = stockCandles[i - 1];
          const isInside = currentHigh <= prevBar.high && currentLow >= prevBar.low;
          isEntry = isInside && isGreen && currentClose > e20;
        }
      } else if (strategy === 'stage2') {
        // Stan Weinstein Stage 2 Breakout: rising 200 EMA + breakout to multi-month high + RS
        if (i >= 80 && e200 != null && e50 != null) {
          const past20Ema = ema200[i - 20] || e200;
          const emaRising = e200 >= past20Ema * 0.995;
          const priorHigh60 = Math.max(...closes.slice(i - 60, i));
          isEntry = currentClose >= priorHigh60 && emaRising && isGreen && currentClose > e50 && rsPositive;
        }
      } else if (strategy === 'pocketPivot') {
        // Pocket Pivot Early-Entry: Up-volume > max down-volume of last 10 sessions above 10/50 EMA
        if (i >= 12 && e10 != null && e50 != null) {
          const prevClose = closes[i - 1];
          const isUpDay = currentClose > prevClose && isGreen;
          const aboveMAs = currentClose >= e10 && currentClose >= (e50 * 0.99);
          
          const past10Bars = stockCandles.slice(i - 11, i);
          let maxDownVol = 0;
          past10Bars.forEach((b, idx) => {
            const pC = idx > 0 ? past10Bars[idx - 1].close : b.open;
            if (b.close < pC || b.close < b.open) {
              if (b.volume > maxDownVol) maxDownVol = b.volume;
            }
          });
          const volumeFootprint = maxDownVol > 0 ? currentBar.volume > maxDownVol : true;
          isEntry = isUpDay && aboveMAs && volumeFootprint && rsPositive;
        }
      } else if (strategy === 'dorseyRs') {
        // Tom Dorsey RS Multi-Bagger: RS > 123 EMA + Double Top Breakout in Column of X + Price > 50 & 200 EMA
        if (i >= 25 && e50 != null && e200 != null && rsPositive) {
          const priorRs25 = rsValues.slice(i - 26, i);
          const maxPriorRs = priorRs25.length > 0 ? Math.max(...priorRs25) : 0;
          const isDoubleTopBreakout = maxPriorRs > 0 && rs >= maxPriorRs * 0.998;
          const prevRs = rsValues[i - 1] || rs;
          const isColumnOfX = rs >= prevRs;
          const priceAboveSupport = currentClose >= e50 && e50 >= (e200 * 0.98);
          isEntry = isDoubleTopBreakout && isColumnOfX && priceAboveSupport && isGreen;
        }
      } else if (strategy === 'rsBlueSky') {
        // IBD / Minervini RS Blue Sky: RS New 52W High Ahead of Price
        if (i >= 80 && e50 != null && e200 != null && rsPositive) {
          const lookback = Math.min(250, i);
          const priorRsSlice = rsValues.slice(i - lookback, i);
          const maxPriorRs = priorRsSlice.length > 0 ? Math.max(...priorRsSlice) : 0;
          const isRsNewHigh = maxPriorRs > 0 && rs >= maxPriorRs * 0.995;

          const priorPriceSlice = closes.slice(i - lookback, i);
          const maxPriorPrice = priorPriceSlice.length > 0 ? Math.max(...priorPriceSlice) : currentClose;
          const isPriceNearHigh = currentClose >= maxPriorPrice * 0.84;
          const isStage2 = currentClose >= e50 && e50 >= (e200 * 0.98);
          isEntry = isRsNewHigh && isPriceNearHigh && isStage2 && isGreen;
        }
      } else if (strategy === 'athBreakout') {
        // Multi-Year / All-Time High Breakout (Zero Overhead Supply)
        if (i >= 60 && e50 != null && rsPositive) {
          const lookback = Math.min(250, i);
          const priorPriceSlice = closes.slice(i - lookback, i);
          const maxPriorPrice = priorPriceSlice.length > 0 ? Math.max(...priorPriceSlice) : currentClose;
          const isAtNewHigh = currentClose >= maxPriorPrice * 0.995;
          const avgVol20 = stockCandles.slice(Math.max(0, i - 20), i).reduce((sum, c) => sum + (c.volume || 0), 0) / Math.max(1, Math.min(20, i));
          const volSurge = avgVol20 > 0 ? (currentBar.volume >= avgVol20 * 1.3) : true;
          const above50 = currentClose >= e50;
          isEntry = isAtNewHigh && volSurge && above50 && isGreen;
        }
      } else if (strategy === 'darvasBox') {
        // Nicolas Darvas Box Breakout
        if (i >= 25 && e50 != null && rsPositive) {
          const boxLookback = Math.min(35, i);
          const priorBars = stockCandles.slice(i - boxLookback, i);
          const boxHigh = Math.max(...priorBars.map((b: any) => b.high || b.close));
          const boxLow = Math.min(...priorBars.map((b: any) => (b.low != null && b.low > 0) ? b.low : b.close));
          const boxDepth = boxHigh > 0 ? ((boxHigh - boxLow) / boxHigh) * 100 : 99;
          const isTightBox = boxDepth >= 5 && boxDepth <= 24;
          const prevClose = closes[i - 1];
          const isBreakout = currentClose >= boxHigh * 0.998 && currentClose > prevClose;
          const avgVol20 = stockCandles.slice(Math.max(0, i - 20), i).reduce((sum, c) => sum + (c.volume || 0), 0) / Math.max(1, Math.min(20, i));
          const volSurge = avgVol20 > 0 ? (currentBar.volume >= avgVol20 * 1.25) : true;
          isEntry = isTightBox && isBreakout && volSurge && currentClose >= e50 && isGreen;
        }
      } else if (strategy === 'ema50Pullback') {
        // 50 EMA Golden Pullback (Super-Trend Touch)
        if (e20 != null && e50 != null && rsPositive && i >= 1) {
          const superTrend = e20 >= (e50 * 0.995);
          const touched50 = currentLow <= (e50 * 1.025) && currentClose >= (e50 * 0.98);
          const prevClose = closes[i - 1];
          const isBounce = currentClose > currentOpen && currentClose >= prevClose;
          isEntry = superTrend && touched50 && isBounce;
        }
      } else if (strategy === 'ipoBase') {
        // IPO / Fresh Base Breakout
        if (i >= 20 && rsPositive) {
          const baseLookback = Math.min(65, i);
          const priorBars = stockCandles.slice(i - baseLookback, i);
          const baseHigh = Math.max(...priorBars.map((b: any) => b.high || b.close));
          const baseLow = Math.min(...priorBars.map((b: any) => (b.low != null && b.low > 0) ? b.low : b.close));
          const depth = baseHigh > 0 ? ((baseHigh - baseLow) / baseHigh) * 100 : 99;
          const isOrderly = depth >= 10 && depth <= 35;
          const isBreakout = currentClose >= baseHigh * 0.995 && currentClose > currentOpen;
          const avgVol20 = stockCandles.slice(Math.max(0, i - 20), i).reduce((sum, c) => sum + (c.volume || 0), 0) / Math.max(1, Math.min(20, i));
          const volSurge = avgVol20 > 0 ? (currentBar.volume >= avgVol20 * 1.35) : true;
          isEntry = isOrderly && isBreakout && volSurge;
        }
      } else if (strategy === 'connorsRsi') {
        // Larry Connors RSI(2) Mean Reversion (76% Win Rate)
        if (e200 != null && i >= 10 && rsPositive) {
          const r2 = rsi2[i];
          const above200 = currentClose >= e200;
          const isOversold = r2 !== null && r2 <= 10;
          isEntry = above200 && isOversold;
        }
      } else if (strategy === 'nr7') {
        // Toby Crabel NR7 Volatility Breakout (69% Win Rate)
        if (e50 != null && i >= 8 && rsPositive) {
          const currentRange = currentHigh - currentLow;
          const prior7Ranges = stockCandles.slice(i - 7, i).map((b: any) => (b.high || b.close) - (b.low || b.close));
          const minPrior = Math.min(...prior7Ranges);
          const isNr7 = currentRange < minPrior && currentRange > 0;
          const isTrend = currentClose >= e50;
          isEntry = isNr7 && isTrend;
        }
      } else if (strategy === 'alpha') {
        if (e20 != null && e50 != null && e100 != null && e200 != null) {
          isEntry = e20 > e50 && e20 > e100 && e20 > e200 && rsPositive && isGreen;
        }
      }

      if (isEntry && i < simEndIndex) {
        inTrade = true;
        entryPrice = currentClose;
        entryIndex = i;
        entryBarDate = currentBar.time;
        allocatedCapital = capital * (positionSizePct / 100);
        cashBalance = capital - allocatedCapital;
        sharesHeld = allocatedCapital / entryPrice;
      }
    } else {
      // In a trade — check exit rules
      let isExit = false;
      let exitPrice = currentClose;
      let exitReason = 'Strategy Signal Exit';

      const holdingBars = i - entryIndex;

      // 1. User-defined Stop Loss
      if (stopLossPct != null && stopLossPct > 0) {
        const stopPrice = entryPrice * (1 - stopLossPct / 100);
        if (currentLow <= stopPrice) {
          isExit = true;
          exitPrice = stopPrice;
          exitReason = `Stop Loss (-${stopLossPct}%)`;
        }
      }

      // 2. User-defined Take Profit
      if (!isExit && takeProfitPct != null && takeProfitPct > 0) {
        const targetPrice = entryPrice * (1 + takeProfitPct / 100);
        if (currentHigh >= targetPrice) {
          isExit = true;
          exitPrice = targetPrice;
          exitReason = `Take Profit (+${takeProfitPct}%)`;
        }
      }

      // 3. User-defined Trailing Stop
      if (!isExit) {
        if (trailingExit === 'ema20' && e20 != null && currentClose < e20) {
          isExit = true;
          exitPrice = currentClose;
          exitReason = 'Trailing Exit (< 20 EMA)';
        } else if (trailingExit === 'ema50' && e50 != null && currentClose < e50) {
          isExit = true;
          exitPrice = currentClose;
          exitReason = 'Trailing Exit (< 50 EMA)';
        }
      }

      // 4. Max Holding Bars
      if (!isExit && maxHoldingBars != null && maxHoldingBars > 0 && holdingBars >= maxHoldingBars) {
        isExit = true;
        exitPrice = currentClose;
        exitReason = `Max Holding (${maxHoldingBars} bars)`;
      }

      // 5. Default Strategy Exit Rules (when no risk manager triggers first)
      if (!isExit) {
        if (strategy === 'ep' || strategy === 'htf' || strategy === 'kell' || strategy === 'insideBar') {
          if (e20 != null && currentClose < e20) {
            isExit = true;
            exitReason = 'Trailing Exit (< 20 EMA)';
          }
        } else if (strategy === 'vcp' || strategy === 'minervini' || strategy === 'stage2' || strategy === 'pocketPivot' || strategy === 'rsBlueSky' || strategy === 'athBreakout' || strategy === 'darvasBox' || strategy === 'ema50Pullback' || strategy === 'ipoBase') {
          if (e50 != null && currentClose < e50) {
            isExit = true;
            exitReason = 'Trailing Exit (< 50 EMA)';
          }
        } else if (strategy === 'dorseyRs') {
          // Dorsey exit: RS drops below 123 EMA or Close drops below 50 EMA
          if ((rs != null && rsEma != null && rs < rsEma) || (e50 != null && currentClose < e50)) {
            isExit = true;
            exitReason = (rs != null && rsEma != null && rs < rsEma) ? 'RS < 123 EMA (Dorsey Sell Signal)' : 'Trailing Exit (< 50 EMA)';
          }
        } else if (strategy === 'connorsRsi') {
          // Mean reversion exit: Close > 5 SMA or RSI(2) > 70 or 6 bars max
          const s5 = sma5[i];
          const r2 = rsi2[i];
          if ((s5 != null && currentClose > s5) || (r2 != null && r2 >= 70) || holdingBars >= 6) {
            isExit = true;
            exitReason = (r2 != null && r2 >= 70) ? 'RSI(2) Snapback (>70)' : (s5 != null && currentClose > s5) ? 'Mean Reversion (> 5 SMA)' : 'Time-based Exit (6 bars)';
          }
        } else if (strategy === 'nr7') {
          if (e20 != null && currentClose < e20) {
            isExit = true;
            exitReason = 'Trailing Exit (< 20 EMA)';
          }
        } else if (strategy === 'alpha') {
          if (e20 != null && e50 != null && e20 < e50) {
            isExit = true;
            exitReason = 'EMA 20 < EMA 50';
          }
        } else {
          // Default momentum exit: Close below 50 EMA
          if (e50 != null && currentClose < e50) {
            isExit = true;
            exitReason = 'Close < EMA 50';
          }
        }
      }

      // 6. Last bar exit
      if (!isExit && i === simEndIndex) {
        isExit = true;
        exitPrice = currentClose;
        exitReason = 'End of Period';
      }

      if (isExit) {
        inTrade = false;
        const grossReturnPct = ((exitPrice - entryPrice) / entryPrice) * 100;
        const returnedCapital = sharesHeld * exitPrice;
        const pnlAmount = returnedCapital - allocatedCapital;

        capital = cashBalance + returnedCapital;
        cashBalance = capital;
        sharesHeld = 0;
        allocatedCapital = 0;

        const entryDateObj = stockCandles[entryIndex].dateObj;
        const exitDateObj = currentBar.dateObj;
        const holdingDays = Math.round((exitDateObj.getTime() - entryDateObj.getTime()) / (1000 * 60 * 60 * 24));

        trades.push({
          id: `trade-${trades.length + 1}`,
          tradeNumber: trades.length + 1,
          entryIndex,
          exitIndex: i,
          entryDate: entryBarDate,
          exitDate: currentBar.time,
          entryPrice,
          exitPrice,
          profitPct: grossReturnPct,
          pnlAmount,
          durationBars: holdingBars,
          holdingDays: Math.max(1, holdingDays),
          exitReason,
          capitalAfterTrade: capital,
          status: grossReturnPct >= 0 ? 'WIN' : 'LOSS'
        });
      }
    }

    // Daily Portfolio Value
    const currentPositionValue = inTrade ? sharesHeld * currentClose : 0;
    const currentTotalEquity = cashBalance + currentPositionValue;

    if (currentTotalEquity > peakCapital) peakCapital = currentTotalEquity;
    const currentDrawdown = ((peakCapital - currentTotalEquity) / peakCapital) * 100;
    if (currentDrawdown > maxDrawdown) maxDrawdown = currentDrawdown;

    // Benchmark Buy & Hold Value (starting with initialCapital)
    const benchmarkEquity = initialCapital * (currentClose / initialStockClose);

    equityCurve.push({
      time: currentBar.time,
      timestamp: currentBar.timestamp,
      strategyValue: Math.round(currentTotalEquity * 100) / 100,
      benchmarkValue: Math.round(benchmarkEquity * 100) / 100,
      drawdownPct: Math.round(currentDrawdown * 100) / 100
    });

    capitalCurve.push({
      time: currentBar.time,
      value: Math.round(currentTotalEquity * 100) / 100
    });
  }

  // 5. Aggregate Statistics
  const winningTrades = trades.filter(t => t.profitPct > 0);
  const losingTrades = trades.filter(t => t.profitPct <= 0);

  const totalTrades = trades.length;
  const winCount = winningTrades.length;
  const lossCount = losingTrades.length;
  const winRate = totalTrades > 0 ? (winCount / totalTrades) * 100 : 0;

  const totalProfit = capital - initialCapital;
  const totalProfitPct = ((capital - initialCapital) / initialCapital) * 100;

  // Buy & hold benchmark return
  const finalStockClose = closes[simEndIndex];
  const benchmarkReturnPct = ((finalStockClose - initialStockClose) / initialStockClose) * 100;
  const alphaPct = totalProfitPct - benchmarkReturnPct;

  // CAGR calculation
  const startDay = stockCandles[simStartIndex].dateObj;
  const endDay = stockCandles[simEndIndex].dateObj;
  const years = Math.max(0.1, (endDay.getTime() - startDay.getTime()) / (1000 * 60 * 60 * 24 * 365.25));
  const cagr = ((Math.pow(capital / initialCapital, 1 / years) - 1) * 100);

  // Profit factor
  const grossProfit = winningTrades.reduce((acc, t) => acc + t.pnlAmount, 0);
  const grossLoss = Math.abs(losingTrades.reduce((acc, t) => acc + t.pnlAmount, 0));
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 99.9 : 0;

  // Averages
  const avgProfitPct = totalTrades > 0 ? trades.reduce((acc, t) => acc + t.profitPct, 0) / totalTrades : 0;
  const avgWinPct = winCount > 0 ? winningTrades.reduce((acc, t) => acc + t.profitPct, 0) / winCount : 0;
  const avgLossPct = lossCount > 0 ? losingTrades.reduce((acc, t) => acc + t.profitPct, 0) / lossCount : 0;
  const rewardRiskRatio = Math.abs(avgLossPct) > 0 ? avgWinPct / Math.abs(avgLossPct) : avgWinPct > 0 ? 99.9 : 0;

  // Consecutive Streaks
  let maxConsWins = 0;
  let maxConsLosses = 0;
  let currWins = 0;
  let currLosses = 0;

  trades.forEach(t => {
    if (t.profitPct > 0) {
      currWins++;
      currLosses = 0;
      if (currWins > maxConsWins) maxConsWins = currWins;
    } else {
      currLosses++;
      currWins = 0;
      if (currLosses > maxConsLosses) maxConsLosses = currLosses;
    }
  });

  const avgDurationBars = totalTrades > 0 ? trades.reduce((acc, t) => acc + t.durationBars, 0) / totalTrades : 0;
  const avgDurationDays = totalTrades > 0 ? trades.reduce((acc, t) => acc + t.holdingDays, 0) / totalTrades : 0;

  const strategyMeta = STRATEGIES.find(s => s.id === strategy);
  const strategyName = strategyMeta?.name || strategy.toUpperCase();

  return {
    strategy,
    strategyName,
    symbol,
    timeframe,
    periodLabel: periodRange.toUpperCase(),
    startDate: stockCandles[simStartIndex].time,
    endDate: stockCandles[simEndIndex].time,
    initialCapital,
    finalCapital: Math.round(capital * 100) / 100,
    totalProfit: Math.round(totalProfit * 100) / 100,
    totalProfitPct: Math.round(totalProfitPct * 100) / 100,
    cagr: Math.round(cagr * 100) / 100,
    benchmarkReturnPct: Math.round(benchmarkReturnPct * 100) / 100,
    alphaPct: Math.round(alphaPct * 100) / 100,
    totalTrades,
    winningTrades: winCount,
    losingTrades: lossCount,
    winRate: Math.round(winRate * 10) / 10,
    profitFactor: Math.round(profitFactor * 100) / 100,
    maxDrawdown: Math.round(maxDrawdown * 100) / 100,
    avgProfitPct: Math.round(avgProfitPct * 100) / 100,
    avgWinPct: Math.round(avgWinPct * 100) / 100,
    avgLossPct: Math.round(avgLossPct * 100) / 100,
    rewardRiskRatio: Math.round(rewardRiskRatio * 100) / 100,
    maxConsecutiveWins: maxConsWins,
    maxConsecutiveLosses: maxConsLosses,
    avgDurationBars: Math.round(avgDurationBars * 10) / 10,
    avgDurationDays: Math.round(avgDurationDays * 10) / 10,
    trades,
    capitalCurve,
    equityCurve
  };
}

/**
 * Runs quick backtest across all strategies on pre-computed chartData (for fast in-chart preview)
 */
export function runBacktest(chartData: any, timeframe: string): Record<string, BacktestResult> {
  const strategies = STRATEGIES.map(s => s.id);
  const results: Record<string, BacktestResult> = {};

  if (!chartData || !chartData.candleData || chartData.candleData.length < 252) {
    return results;
  }

  const closes = chartData.candleData.map((c: any) => c.close);
  const times = chartData.candleData.map((c: any) => c.time);
  const total = closes.length;

  strategies.forEach(strategy => {
    let inTrade = false;
    let entryPrice = 0;
    let entryIndex = 0;
    let capital = 100000;
    const trades: Trade[] = [];
    const capitalCurve: { time: string; value: number }[] = [];
    const equityCurve: EquityPoint[] = [];

    let peakValue = capital;
    let maxDrawdown = 0;

    const ema10Series = chartData.ema10Series || calculateEMA(closes, 10);

    for (let i = 252; i < total; i++) {
      const currentClose = closes[i];
      const prevClose = closes[i - 1];
      const isGreen = currentClose > (chartData.candleData[i].open || prevClose);

      let isEntry = false;
      let isExit = false;

      const ema10 = ema10Series?.[i]?.value ?? ema10Series?.[i];
      const ema20 = chartData.ema20?.[i]?.value;
      const ema30 = chartData.ema30?.[i]?.value;
      const ema40 = chartData.ema40?.[i]?.value;
      const ema50 = chartData.ema50?.[i]?.value;
      const ema100 = chartData.ema100?.[i]?.value;
      const ema200 = chartData.ema200?.[i]?.value;
      const rsValue = chartData.rsSeries?.[i]?.value;
      const rsEma = chartData.rsEma?.[i]?.value;
      const rsPositive = rsValue != null && rsEma != null && rsValue > rsEma;

      if (!inTrade) {
        const c = chartData.candleData[i];
        const p = chartData.candleData[i - 1] || c;

        if (strategy === 'ep') {
          // Episodic Pivot: Catalyst surge/gap + volume spike
          const gapOrSurge = (currentClose >= prevClose * 1.035) || (c.open >= prevClose * 1.025);
          const past20Vol = chartData.candleData.slice(Math.max(0, i - 21), i).reduce((sum: number, bar: any) => sum + (bar.volume || 0), 0) / 20;
          const volExplosion = past20Vol > 0 ? (c.volume >= past20Vol * 1.4) : true;
          const barRange = (c.high - c.low);
          const closeNearHigh = barRange > 0 ? ((currentClose - c.low) / barRange) >= 0.50 : true;
          if (gapOrSurge && volExplosion && closeNearHigh && isGreen && rsPositive) isEntry = true;
        } else if (strategy === 'htf') {
          // High Tight Flag: Prior 45%+ gain + tight consolidation < 23% + breakout
          if (i >= 40 && ema20) {
            const lookback = chartData.candleData.slice(i - 40, i + 1);
            const high40 = Math.max(...lookback.map((b: any) => b.high));
            const low40 = Math.min(...lookback.slice(0, 25).map((b: any) => b.low));
            const priorRun = low40 > 0 ? ((high40 - low40) / low40) * 100 : 0;
            const flagLow = Math.min(...chartData.candleData.slice(i - 15, i + 1).map((b: any) => b.low));
            const pullback = high40 > 0 ? ((high40 - flagLow) / high40) * 100 : 0;
            const rec5Closes = closes.slice(i - 6, i);
            const breakout = currentClose >= Math.max(...rec5Closes);
            if (priorRun >= 40 && pullback <= 23 && currentClose > ema20 && breakout && isGreen && rsPositive) isEntry = true;
          }
        } else if (strategy === 'kell') {
          // Oliver Kell 10/20 EMA Crossback
          if (ema10 && ema20 && ema50 && i >= 5) {
            const emaAligned = ema10 > ema20 && ema20 > ema50;
            const recentBars = chartData.candleData.slice(i - 4, i);
            const testedEma = recentBars.some((b: any) => {
              const dist10 = Math.abs(b.low - ema10) / ema10;
              const dist20 = Math.abs(b.low - ema20) / ema20;
              return dist10 <= 0.02 || dist20 <= 0.02 || b.low <= ema10;
            });
            const bounce = currentClose >= ema10 && isGreen;
            if (emaAligned && testedEma && bounce && rsPositive) isEntry = true;
          }
        } else if (strategy === 'vcp' || strategy === 'minervini') {
          // Minervini VCP / SEPA
          if (ema50 != null && ema200 != null && i >= 250) {
            const slice = closes.slice(i - 250, i + 1);
            const low52 = Math.min(...slice);
            const high52 = Math.max(...slice);
            const range5 = Math.max(...closes.slice(i - 5, i + 1)) - Math.min(...closes.slice(i - 5, i + 1));
            const range15 = Math.max(...closes.slice(i - 20, i - 5)) - Math.min(...closes.slice(i - 20, i - 5));
            const isContracting = range15 > 0 ? (range5 / range15) <= 0.85 : true;
            if (currentClose > ema50 && ema50 > ema200 && currentClose > low52 * 1.25 && currentClose > high52 * 0.78 && isContracting && rsPositive && isGreen) {
              isEntry = true;
            }
          }
        } else if (strategy === 'insideBar') {
          if (i >= 1 && ema20) {
            if (c.high <= p.high && c.low >= p.low && isGreen && currentClose > ema20) isEntry = true;
          }
        } else if (strategy === 'stage2') {
          if (i >= 80 && ema200 && ema50) {
            const past20Ema = chartData.ema200?.[i - 20]?.value || ema200;
            const emaRising = ema200 >= past20Ema * 0.995;
            const priorHigh60 = Math.max(...closes.slice(i - 60, i));
            if (currentClose >= priorHigh60 && emaRising && isGreen && currentClose > ema50 && rsPositive) isEntry = true;
          }
        } else if (strategy === 'pocketPivot') {
          if (i >= 12 && ema10 && ema50) {
            const isUpDay = currentClose > prevClose && isGreen;
            const aboveMAs = currentClose >= ema10 && currentClose >= (ema50 * 0.99);
            const past10Bars = chartData.candleData.slice(i - 11, i);
            let maxDownVol = 0;
            past10Bars.forEach((b: any, idx: number) => {
              const pC = idx > 0 ? past10Bars[idx - 1].close : b.open;
              if (b.close < pC || b.close < b.open) {
                if (b.volume > maxDownVol) maxDownVol = b.volume;
              }
            });
            const volumeFootprint = maxDownVol > 0 ? c.volume > maxDownVol : true;
            if (isUpDay && aboveMAs && volumeFootprint && rsPositive) isEntry = true;
          }
        } else if (strategy === 'alpha') {
          if (ema20 != null && ema50 != null && ema100 != null && ema200 != null) {
            isEntry = ema20 > ema50 && ema20 > ema100 && ema20 > ema200 && rsPositive && isGreen;
          }
        }

        if (isEntry) {
          inTrade = true;
          entryPrice = currentClose;
          entryIndex = i;
        }
      } else {
        if (strategy === 'ep' || strategy === 'htf' || strategy === 'kell' || strategy === 'insideBar') {
          if (currentClose < (ema20 || 0)) isExit = true;
        } else if (strategy === 'vcp' || strategy === 'minervini' || strategy === 'stage2' || strategy === 'pocketPivot') {
          if (currentClose < (ema50 || 0)) isExit = true;
        } else if (strategy === 'alpha') {
          if (ema20 != null && ema50 != null && ema20 < ema50) isExit = true;
        } else {
          if (currentClose < (ema50 || 0)) isExit = true;
        }

        if (isExit || i === total - 1) {
          inTrade = false;
          const exitPrice = currentClose;
          const profitPct = ((exitPrice - entryPrice) / entryPrice) * 100;
          const pnlAmount = capital * (profitPct / 100);
          capital = capital * (1 + profitPct / 100);

          trades.push({
            id: `trade-${trades.length + 1}`,
            tradeNumber: trades.length + 1,
            entryIndex,
            exitIndex: i,
            entryDate: times[entryIndex],
            exitDate: times[i],
            entryPrice,
            exitPrice,
            profitPct,
            pnlAmount,
            durationBars: i - entryIndex,
            holdingDays: (i - entryIndex) * (timeframe === '1W' ? 7 : 1),
            exitReason: isExit ? 'Strategy Signal' : 'End of Data',
            capitalAfterTrade: capital,
            status: profitPct >= 0 ? 'WIN' : 'LOSS'
          });
        }
      }

      const currentVal = inTrade ? capital * (currentClose / entryPrice) : capital;
      capitalCurve.push({ time: times[i], value: currentVal });

      if (currentVal > peakValue) peakValue = currentVal;
      const dd = ((peakValue - currentVal) / peakValue) * 100;
      if (dd > maxDrawdown) maxDrawdown = dd;

      const initClose = closes[252];
      equityCurve.push({
        time: times[i],
        timestamp: chartData.candleData[i]?.timestamp || 0,
        strategyValue: currentVal,
        benchmarkValue: 100000 * (currentClose / initClose),
        drawdownPct: dd
      });
    }

    const wins = trades.filter(t => t.profitPct > 0);
    const winRate = trades.length > 0 ? (wins.length / trades.length) * 100 : 0;
    const avgProfit = trades.length > 0 ? trades.reduce((sum, t) => sum + t.profitPct, 0) / trades.length : 0;
    const avgDur = trades.length > 0 ? trades.reduce((sum, t) => sum + t.durationBars, 0) / trades.length : 0;
    const totalProfitPct = ((capital - 100000) / 100000) * 100;

    const strategyMeta = STRATEGIES.find(s => s.id === strategy);

    results[strategy] = {
      strategy,
      strategyName: strategyMeta?.name || strategy,
      symbol: chartData.symbol || 'STOCK',
      timeframe,
      periodLabel: 'FULL',
      startDate: times[252] || '',
      endDate: times[total - 1] || '',
      initialCapital: 100000,
      finalCapital: capital,
      totalProfit: capital - 100000,
      totalProfitPct,
      cagr: 0,
      benchmarkReturnPct: ((closes[total - 1] - closes[252]) / closes[252]) * 100,
      alphaPct: totalProfitPct - (((closes[total - 1] - closes[252]) / closes[252]) * 100),
      totalTrades: trades.length,
      winningTrades: wins.length,
      losingTrades: trades.length - wins.length,
      winRate,
      profitFactor: 0,
      maxDrawdown,
      avgProfitPct: avgProfit,
      avgWinPct: 0,
      avgLossPct: 0,
      rewardRiskRatio: 0,
      maxConsecutiveWins: 0,
      maxConsecutiveLosses: 0,
      avgDurationBars: avgDur,
      avgDurationDays: avgDur * (timeframe === '1W' ? 7 : 1),
      trades,
      capitalCurve,
      equityCurve
    };
  });

  return results;
}

/**
 * Compares all strategies on an asset over the user-defined period and returns them ranked by total profit.
 */
export async function compareAllStrategies(config: Omit<BacktestConfig, 'strategy'>): Promise<BacktestResult[]> {
  const results: BacktestResult[] = [];
  for (const s of STRATEGIES) {
    const res = await executeBacktest({ ...config, strategy: s.id });
    if (res) results.push(res);
  }
  return results.sort((a, b) => b.totalProfitPct - a.totalProfitPct);
}
