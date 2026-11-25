import { startOfWeek, format } from 'date-fns';
import { NIFTY_500_SYMBOLS, DailyData, WeeklyBar, ScanResult } from './types';
import { safeFetch } from './api';

// Cache for historical data to avoid repeating Nifty fetches
const cache = new Map<string, any>();

async function fetchYahooData(symbol: string, range = '10y', interval = '1d') {
  const cacheKey = `${symbol}-${range}-${interval}`;
  if (cache.has(cacheKey)) {
    return cache.get(cacheKey);
  }

  // Fetch from our local caching Express proxy with retry
  try {
    const res = await safeFetch(`/api/historical?symbol=${encodeURIComponent(symbol)}&range=${range}&interval=${interval}`, {
      retries: 2,
      retryDelayMs: 400
    });
    if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
    const contentType = res.headers.get("content-type");
    if (contentType && contentType.indexOf("application/json") === -1) throw new Error("API returned HTML");
    const json = await res.json();
    if (!json?.chart?.result?.[0]) throw new Error("Invalid data format");
    
    const result = json.chart.result[0];
    const timestamps = result.timestamp || [];
    const quote = result.indicators?.quote?.[0] || {};
    
    const data = [];
    for (let i = 0; i < timestamps.length; i++) {
        if (quote.close[i] != null) {
            data.push({
                timestamp: timestamps[i],
                open: quote.open[i] ?? quote.close[i],
                high: quote.high[i] ?? quote.close[i],
                low: quote.low[i] ?? quote.close[i],
                close: quote.close[i],
                volume: quote.volume[i] || 0
            });
        }
    }
    
    cache.set(cacheKey, data);
    return data;
  } catch (err) {
    console.warn(`[Scanner] Note: fetch skipped for ${symbol}`);
    return null;
  }
}

function calculateSMA(values: number[], period: number): number[] {
  const sma = new Array(values.length).fill(null);
  if (values.length < period) return sma;

  for (let i = period - 1; i < values.length; i++) {
    let sum = 0;
    for (let j = 0; j < period; j++) {
      sum += values[i - j];
    }
    sma[i] = sum / period;
  }
  return sma;
}

function calculateEMA(values: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const ema = new Array(values.length).fill(null);
  
  // Need enough data points
  if (values.length < period) return ema;

  // SMA for first value
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  ema[period - 1] = sum / period;

  // EMA for rest
  for (let i = period; i < values.length; i++) {
    ema[i] = (values[i] - ema[i - 1]) * k + ema[i - 1];
  }
  
  return ema;
}

function calculateMACD(values: number[], fastPeriod: number, slowPeriod: number, signalPeriod: number) {
  const fastEma = calculateEMA(values, fastPeriod);
  const slowEma = calculateEMA(values, slowPeriod);
  
  const macdLine = new Array(values.length).fill(0);
  for (let i = 0; i < values.length; i++) {
    if (fastEma[i] !== null && slowEma[i] !== null) {
      macdLine[i] = fastEma[i] - slowEma[i];
    }
  }

  const validStartIndex = slowPeriod - 1;
  if (validStartIndex >= values.length) {
    return { macd: new Array(values.length).fill(null), signal: new Array(values.length).fill(null), hist: new Array(values.length).fill(null) };
  }
  
  const validMacd = macdLine.slice(validStartIndex);
  const validSignal = calculateEMA(validMacd, signalPeriod);
  
  const signalLine = new Array(values.length).fill(null);
  for (let i = 0; i < validSignal.length; i++) {
    signalLine[validStartIndex + i] = validSignal[i];
  }
  
  const hist = new Array(values.length).fill(null);
  const macdFormatted = new Array(values.length).fill(null);
  for (let i = 0; i < values.length; i++) {
    if (i >= validStartIndex) {
       macdFormatted[i] = macdLine[i];
       if (signalLine[i] !== null) {
         hist[i] = macdLine[i] - signalLine[i];
       }
    }
  }
  
  return { macd: macdFormatted, signal: signalLine, hist };
}

function calculateRSI(values: number[], period: number = 14): number[] {
  const rsi = new Array(values.length).fill(null);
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

function aggregateWeekly(dailyData: any[]): WeeklyBar[] {
  const weeks = new Map<string, WeeklyBar>();
  
  dailyData.forEach(d => {
    // Start of week (Monday)
    const date = new Date(d.timestamp * 1000);
    const startObj = startOfWeek(date, { weekStartsOn: 1 });
    const weekKey = format(startObj, 'yyyy-MM-dd');
    
    if (!weeks.has(weekKey)) {
      weeks.set(weekKey, {
        time: weekKey,
        timestamp: Math.floor(startObj.getTime() / 1000),
        open: d.open,
        high: d.high,
        low: d.low,
        close: d.close,
        volume: d.volume
      });
    } else {
      const w = weeks.get(weekKey)!;
      w.high = Math.max(w.high, d.high);
      w.low = Math.min(w.low, d.low);
      w.close = d.close; // latest close in the week
      w.volume += d.volume;
    }
  });

  return Array.from(weeks.values()).sort((a, b) => a.timestamp - b.timestamp);
}

export async function runScan(
  onProgress: (scanned: number, total: number) => void,
  timeframe: '1W' | '1D' = '1W',
  market: string = 'stocks',
  sectorSymbol?: string,
  customSymbols?: string[]
): Promise<ScanResult[]> {
  let benchmarkSymbol = '^NSEI';
  if (market === 'crypto') benchmarkSymbol = 'BTC-USD';
  else if (market === 'psx' || market === 'halal_psx') benchmarkSymbol = 'PAK'; // MSCI Pakistan ETF (proxy for KSE-100)
  else if (market === 'us_stocks' || market === 'halal_us' || market === 'us') benchmarkSymbol = '^GSPC';
  else if (market === 'sector_constituents' && sectorSymbol) {
    if (sectorSymbol.endsWith('-USD')) benchmarkSymbol = 'BTC-USD';
    else if (sectorSymbol.endsWith('.KA')) benchmarkSymbol = 'PAK';
    else if (!sectorSymbol.startsWith('^')) benchmarkSymbol = '^GSPC'; // US sector ETFs like XLK
    else benchmarkSymbol = '^NSEI';
  }
  
  const types = await import('./types');
  const symbolsList = (customSymbols && customSymbols.length > 0)
    ? customSymbols
    : market === 'crypto'
      ? types.CRYPTO_SYMBOLS
      : market === 'psx'
        ? types.PSX_100_SYMBOLS
        : market === 'halal_psx'
          ? types.PSX_KMI_30_HALAL_SYMBOLS
          : market === 'us_stocks' || market === 'us'
            ? types.US_STOCKS
            : market === 'halal_us'
              ? types.HALAL_US_STOCKS
              : market === 'halal_in'
                ? types.HALAL_IN_STOCKS
                : market === 'in_smallmicro'
                  ? types.INDIAN_SMALL_MICRO_SYMBOLS
                  : market === 'sectors'
                  ? types.SECTOR_INDICES
                  : (market === 'sector_constituents' && sectorSymbol)
                    ? (types.SECTOR_CONSTITUENTS[sectorSymbol] || [])
                    : types.NIFTY_500_SYMBOLS;

  // First, fetch Benchmark for the RS calculation with fallback ranges
  let benchmarkData = await fetchYahooData(benchmarkSymbol, '10y', '1d');
  if (!benchmarkData) {
    benchmarkData = await fetchYahooData(benchmarkSymbol, '5y', '1d');
  }
  if (!benchmarkData) {
    benchmarkData = await fetchYahooData(benchmarkSymbol, '2y', '1d');
  }

  // Create a quick lookup for benchmark daily closes
  const benchmarkLookup = new Map<string, number>();
  if (benchmarkData && Array.isArray(benchmarkData)) {
    benchmarkData.forEach((d: any) => {
      const key = format(new Date(d.timestamp * 1000), 'yyyy-MM-dd');
      benchmarkLookup.set(key, d.close);
    });
  } else {
    console.warn(`[Scanner] Benchmark data unavailable for ${benchmarkSymbol}. Relative Strength will default to 1.0.`);
  }

  const results: ScanResult[] = [];
  let scannedCount = 0;

  // We batch requests to not bombard the API instantly.
  const BATCH_SIZE = 10;
  for (let i = 0; i < symbolsList.length; i += BATCH_SIZE) {
    const batch = symbolsList.slice(i, i + BATCH_SIZE);
    
    const promises = batch.map(async (symbol) => {
      const data = await fetchYahooData(symbol, '10y', '1d');
      if (!data || data.length < 250) {
        // Need at least roughly 1-2 years of daily data to have reliable 200 EMA weekly
        return null; 
      }

      // 1. Calculate Daily RS
      const dailyRsValues: number[] = [];
      const dailyRsDates: number[] = [];
      
      data.forEach((d: any) => {
        const key = format(new Date(d.timestamp * 1000), 'yyyy-MM-dd');
        const benchmarkClose = benchmarkLookup.get(key);
        if (benchmarkClose) {
          dailyRsValues.push(d.close / benchmarkClose);
          dailyRsDates.push(d.timestamp);
        }
      });

      const rsEmaArray = calculateEMA(dailyRsValues, 123);
      
      // Formatting daily RS series for the chart
      const dailyRs: DailyData[] = [];
      const dailyRsEma: DailyData[] = [];
      for (let j = 0; j < dailyRsValues.length; j++) {
         dailyRs.push({ time: dailyRsDates[j], close: dailyRsValues[j] });
         if (rsEmaArray[j] !== null) {
            dailyRsEma.push({ time: dailyRsDates[j], close: rsEmaArray[j] });
         }
      }

      // Check Condition B) RS line > 123-period EMA of RS line (on the latest day)
      const latestRs = dailyRsValues[dailyRsValues.length - 1];
      const latestRsEma = rsEmaArray[rsEmaArray.length - 1];
      const rsPositive = latestRsEma !== null && latestRs > latestRsEma;

      // Extract true today % change and daily volume before timeframe aggregation
      const dailyCloses = data.map((d: any) => d.close);
      const prevDailyPrice = dailyCloses.length > 1 ? dailyCloses[dailyCloses.length - 2] : dailyCloses[0];
      const todayChange = ((dailyCloses[dailyCloses.length - 1] - prevDailyPrice) / prevDailyPrice) * 100;
      const dailyVolume = data[data.length - 1].volume || 0;

      // 2. Format Bars according to Timeframe
      const bars = timeframe === '1W' ? aggregateWeekly(data) : data;
      if (bars.length < 200) return null; // We need at least 200 periods for 200 EMA

      const closes = bars.map((b: any) => b.close);
      const sma9Arr = calculateSMA(closes, 9);
      const ema10Arr = calculateEMA(closes, 10);
      const ema20Arr = calculateEMA(closes, 20);
      const ema30Arr = calculateEMA(closes, 30);
      const ema40Arr = calculateEMA(closes, 40);
      const ema50Arr = calculateEMA(closes, 50);
      const ema100Arr = calculateEMA(closes, 100);
      const ema200Arr = calculateEMA(closes, 200);

      // Formatting EMA series for chart
      const ema10Series: DailyData[] = [];
      const ema20Series: DailyData[] = [];
      const ema30Series: DailyData[] = [];
      const ema40Series: DailyData[] = [];
      const ema50Series: DailyData[] = [];
      const ema100Series: DailyData[] = [];
      const ema200Series: DailyData[] = [];
      const sma9Series: DailyData[] = [];
      
      for(let w = 0; w < bars.length; w++) {
          const t = bars[w].timestamp;
          if (ema10Arr[w] !== null) ema10Series.push({ time: t, close: ema10Arr[w] });
          if (ema20Arr[w] !== null) ema20Series.push({ time: t, close: ema20Arr[w] });
          if (ema30Arr[w] !== null) ema30Series.push({ time: t, close: ema30Arr[w] });
          if (ema40Arr[w] !== null) ema40Series.push({ time: t, close: ema40Arr[w] });
          if (ema50Arr[w] !== null) ema50Series.push({ time: t, close: ema50Arr[w] });
          if (ema100Arr[w] !== null) ema100Series.push({ time: t, close: ema100Arr[w] });
          if (ema200Arr[w] !== null) ema200Series.push({ time: t, close: ema200Arr[w] });
          if (sma9Arr[w] !== null) sma9Series.push({ time: t, close: sma9Arr[w] as number });
      }

      const ema10Latest = ema10Arr[ema10Arr.length - 1];
      const ema20Latest = ema20Arr[ema20Arr.length - 1];
      const ema30Latest = ema30Arr[ema30Arr.length - 1];
      const ema40Latest = ema40Arr[ema40Arr.length - 1];
      const ema50Latest = ema50Arr[ema50Arr.length - 1];
      const ema100Latest = ema100Arr[ema100Arr.length - 1];
      const ema200Latest = ema200Arr[ema200Arr.length - 1];
      const sma9Latest = sma9Arr[sma9Arr.length - 1] as number | null;

      if (ema20Latest == null || ema50Latest == null || ema100Latest == null || ema200Latest == null) return null;

      // Check Condition A) 20 EMA > 50 EMA && 20 EMA > 100 && 20 EMA > 200
      const emaBullish = (ema20Latest > ema50Latest) && (ema20Latest > ema100Latest) && (ema20Latest > ema200Latest);
      const latestBar = bars[bars.length - 1];
      const prevBar = bars.length >= 2 ? bars[bars.length - 2] : latestBar;

      // 20-period average volume for volume breakout confirmation
      const avgVol20 = bars.slice(-21, -1).reduce((acc, b) => acc + (b.volume || 0), 0) / 20;
      const volMultiplier = avgVol20 > 0 ? (latestBar.volume / avgVol20) : 1;

      // 1. EPISODIC PIVOT (EP) - Qullamaggie Catalyst & Volume Surge
      // Large gap up or explosive surge with 1.5x - 2x volume expansion closing in top half of daily range
      const isGapOrSurge = (todayChange >= 3.5) || (latestBar.open >= prevBar.close * 1.025);
      const barRange = latestBar.high - latestBar.low;
      const closesNearHigh = barRange > 0 ? ((latestBar.close - latestBar.low) / barRange) >= 0.50 : true;
      const epPassed = isGapOrSurge && (volMultiplier >= 1.4 || latestBar.volume > 200000) && closesNearHigh && latestBar.close > latestBar.open && rsPositive;

      // 2. HIGH TIGHT FLAG (HTF) - Dan Zanger Momentum Advance + Consolidation
      // 40%+ gain in prior 30-50 bars, shallow pullback < 22%, now breaking out or coiling tight above 20 EMA
      let htfPassed = false;
      if (closes.length >= 40 && ema20Latest != null) {
        const lookbackBars = bars.slice(-40);
        const lookbackHigh = Math.max(...lookbackBars.map(b => b.high));
        const lookbackLow = Math.min(...lookbackBars.slice(0, 25).map(b => b.low));
        const priorGain = lookbackLow > 0 ? ((lookbackHigh - lookbackLow) / lookbackLow) * 100 : 0;
        
        const recentFlagBars = bars.slice(-15);
        const flagLowest = Math.min(...recentFlagBars.map(b => b.low));
        const pullbackDepth = lookbackHigh > 0 ? ((lookbackHigh - flagLowest) / lookbackHigh) * 100 : 0;
        
        const recent5Closes = closes.slice(-6, -1);
        const isBreakingOut = latestBar.close >= Math.max(...recent5Closes);
        const isAbove20 = latestBar.close >= ema20Latest;
        
        htfPassed = priorGain >= 40 && pullbackDepth <= 23 && isAbove20 && isBreakingOut && latestBar.close > latestBar.open && rsPositive;
      }

      // 3. OLIVER KELL 10/20 EMA CROSSBACK (Wedge Pop & Retest Bounce)
      // 10 EMA > 20 EMA > 50 EMA, tested 10 or 20 EMA in recent 1-3 bars, now reversing green above 10 EMA
      let kellPassed = false;
      if (ema10Latest != null && ema20Latest != null && ema50Latest != null && bars.length >= 5) {
        const emaAligned = ema10Latest > ema20Latest && ema20Latest > ema50Latest;
        const recent3Bars = bars.slice(-4, -1);
        const testedEma = recent3Bars.some(b => {
          const dist10 = Math.abs(b.low - ema10Latest) / ema10Latest;
          const dist20 = Math.abs(b.low - ema20Latest) / ema20Latest;
          return dist10 <= 0.02 || dist20 <= 0.02 || b.low <= ema10Latest;
        });
        const bullishBounce = latestBar.close > latestBar.open && latestBar.close >= ema10Latest;
        kellPassed = emaAligned && testedEma && bullishBounce && rsPositive;
      }

      // 4. MINERVINI VCP / SEPA (Volatility Contraction Pattern)
      let vcpPassed = false;
      if (closes.length >= 250 && ema200Latest && ema50Latest) {
        const price = latestBar.close;
        const low52w = Math.min(...closes.slice(-250));
        const high52w = Math.max(...closes.slice(-250));
        const sma150 = calculateSMA(closes, 150).pop() || 0;
        
        const trendTemplate = price > ema50Latest && 
                              price > sma150 && 
                              ema50Latest > sma150 && 
                              sma150 > ema200Latest && 
                              price > low52w * 1.25 && 
                              price > high52w * 0.78;
                              
        const rangeLast5 = Math.max(...closes.slice(-5)) - Math.min(...closes.slice(-5));
        const rangePrior15 = Math.max(...closes.slice(-20, -5)) - Math.min(...closes.slice(-20, -5));
        const isContracting = rangePrior15 > 0 ? (rangeLast5 / rangePrior15) <= 0.85 : true;
        
        vcpPassed = trendTemplate && isContracting && latestBar.close > latestBar.open && rsPositive;
      }

      // 5. INSIDE BAR BREAKOUT
      let insideBarPassed = false;
      if (bars.length >= 2 && ema20Latest != null) {
        const isInside = latestBar.high <= prevBar.high && latestBar.low >= prevBar.low;
        const isGreen = latestBar.close > latestBar.open;
        insideBarPassed = isInside && isGreen && latestBar.close > ema20Latest;
      }

      // 6. STAN WEINSTEIN STAGE 2 BREAKOUT
      let stage2Passed = false;
      if (closes.length >= 80 && ema200Latest != null && ema200Arr.length >= 25) {
        const ema200Past = ema200Arr[ema200Arr.length - 20] || ema200Latest;
        const isEmaRisingOrFlat = ema200Latest >= ema200Past * 0.995;
        const priorHigh60 = Math.max(...closes.slice(-60, -1));
        const isBreakout = latestBar.close >= priorHigh60;
        const isGreen = latestBar.close > latestBar.open;
        stage2Passed = isEmaRisingOrFlat && isBreakout && isGreen && latestBar.close > (ema50Latest || 0) && rsPositive;
      }

      // 7. POCKET PIVOT EARLY-ENTRY (Kacher & Morales)
      let pocketPivotPassed = false;
      if (bars.length >= 12 && ema10Latest != null && ema50Latest != null) {
        const isUpDay = latestBar.close > prevBar.close && latestBar.close > latestBar.open;
        const aboveMAs = latestBar.close >= ema10Latest && latestBar.close >= (ema50Latest * 0.99);
        
        const past10Bars = bars.slice(-11, -1);
        let maxDownVolume = 0;
        past10Bars.forEach((b, idx) => {
          const pClose = idx > 0 ? past10Bars[idx - 1].close : b.open;
          if (b.close < pClose || b.close < b.open) {
            if (b.volume > maxDownVolume) maxDownVolume = b.volume;
          }
        });
        
        const volumeFootprint = maxDownVolume > 0 ? latestBar.volume > maxDownVolume : (volMultiplier >= 1.2);
        pocketPivotPassed = isUpDay && aboveMAs && volumeFootprint && rsPositive;
      }

      // 8. TOM DORSEY RELATIVE STRENGTH (Dorsey Wright P&F Double Top "BX" Breakout)
      // Multi-bagger model: RS > 123 EMA + RS Double Top Breakout in Column of X + Price above 50 & 200 EMA
      let dorseyRsPassed = false;
      if (dailyRsValues.length >= 25 && ema50Latest != null && ema200Latest != null) {
        const rsSlice25 = dailyRsValues.slice(-26, -1);
        const priorRsHigh25 = rsSlice25.length > 0 ? Math.max(...rsSlice25) : 0;
        const isDoubleTopBreakout = latestRs >= priorRsHigh25 * 0.998;
        const prevRs = dailyRsValues.length >= 2 ? dailyRsValues[dailyRsValues.length - 2] : latestRs;
        const isColumnOfX = latestRs >= prevRs;
        const priceAboveSupport = latestBar.close >= ema50Latest && ema50Latest >= (ema200Latest * 0.98);
        dorseyRsPassed = rsPositive && isDoubleTopBreakout && isColumnOfX && priceAboveSupport && latestBar.close > latestBar.open;
      }

      // 9. IBD / MINERVINI RS BLUE SKY (RS New 52-Week High Ahead of Price)
      // The #1 multi-bagger precursor: RS line reaches new 52W high while price is still coiling in base
      let rsBlueSkyPassed = false;
      if (dailyRsValues.length >= 80 && closes.length >= 80 && ema50Latest != null && ema200Latest != null) {
        const lookback = Math.min(250, dailyRsValues.length - 1);
        const rsSlicePastYear = dailyRsValues.slice(-lookback, -1);
        const maxRsPastYear = rsSlicePastYear.length > 0 ? Math.max(...rsSlicePastYear) : 0;
        const isRsAtNewHigh = maxRsPastYear > 0 && latestRs >= maxRsPastYear * 0.995;

        const priceSlicePastYear = closes.slice(-lookback, -1);
        const maxPricePastYear = priceSlicePastYear.length > 0 ? Math.max(...priceSlicePastYear) : latestBar.close;
        const isPriceNearHigh = latestBar.close >= maxPricePastYear * 0.84;
        const isStage2Trend = latestBar.close >= ema50Latest && ema50Latest >= (ema200Latest * 0.98);

        rsBlueSkyPassed = isRsAtNewHigh && isPriceNearHigh && isStage2Trend && latestBar.close > latestBar.open && rsPositive;
      }

      // 10. MULTI-YEAR / ALL-TIME HIGH (ATH) BREAKOUT (Zero Overhead Resistance)
      // Indian market favorite: Stocks breaking past 52W / multi-year consolidation high on volume surge
      let athBreakoutPassed = false;
      if (closes.length >= 60 && ema50Latest != null) {
        const lookback = Math.min(250, closes.length - 1);
        const priceSlice = closes.slice(-lookback, -1);
        const priorPeak = priceSlice.length > 0 ? Math.max(...priceSlice) : 0;
        const isNearOrAbovePeak = priorPeak > 0 && latestBar.close >= priorPeak * 0.995;
        const volumeSurge = volMultiplier >= 1.3 || latestBar.volume > 200000;
        const priceAbove50 = latestBar.close >= ema50Latest && (ema200Latest == null || ema50Latest >= ema200Latest * 0.97);
        athBreakoutPassed = isNearOrAbovePeak && volumeSurge && priceAbove50 && latestBar.close > latestBar.open && rsPositive;
      }

      // 11. NICOLAS DARVAS BOX BREAKOUT
      // High-growth midcap staircase breakout: Consolidates in a 6-22% tight rectangle, then shatters box ceiling
      let darvasBoxPassed = false;
      if (bars.length >= 25 && ema50Latest != null) {
        const boxLookback = Math.min(35, bars.length - 2);
        const boxBars = bars.slice(-boxLookback, -1);
        const boxHigh = Math.max(...boxBars.map((b: any) => b.high || b.close));
        const boxLow = Math.min(...boxBars.map((b: any) => (b.low != null && b.low > 0) ? b.low : b.close));
        const boxDepthPct = boxHigh > 0 ? ((boxHigh - boxLow) / boxHigh) * 100 : 99;
        const isTightBox = boxDepthPct >= 5 && boxDepthPct <= 24;
        const isBreakout = latestBar.close >= boxHigh * 0.998 && latestBar.close > prevBar.close;
        const volSurge = volMultiplier >= 1.25 || latestBar.volume > 150000;
        const trendOk = latestBar.close >= ema50Latest;
        darvasBoxPassed = isTightBox && isBreakout && volSurge && trendOk && latestBar.close > latestBar.open && rsPositive;
      }

      // 12. 50 EMA GOLDEN PULLBACK (Super-Trend Touch & Reversal Bounce)
      // Leading stock pulls back to rising 50 EMA on declining volume, then prints a bullish reversal candle
      let ema50PullbackPassed = false;
      if (ema20Latest != null && ema50Latest != null) {
        const superTrendAligned = ema20Latest >= (ema50Latest * 0.995) && (ema200Latest == null || ema50Latest >= ema200Latest * 0.98);
        const touchedOrNear50 = (latestBar.low <= ema50Latest * 1.025) && (latestBar.close >= ema50Latest * 0.98);
        const isReversalGreen = latestBar.close > latestBar.open && latestBar.close >= prevBar.close;
        ema50PullbackPassed = superTrendAligned && touchedOrNear50 && isReversalGreen && rsPositive;
      }

      // 13. IPO / FRESH BASE FIRST STAGE BREAKOUT
      // Young leader or fresh first base: Orderly 12-35% base correction, breaking out on explosive volume
      let ipoBasePassed = false;
      if (bars.length >= 20 && closes.length >= 20) {
        const baseLookback = Math.min(65, bars.length - 2);
        const baseBars = bars.slice(-baseLookback, -1);
        const baseHigh = Math.max(...baseBars.map((b: any) => b.high || b.close));
        const baseLow = Math.min(...baseBars.map((b: any) => (b.low != null && b.low > 0) ? b.low : b.close));
        const baseDepth = baseHigh > 0 ? ((baseHigh - baseLow) / baseHigh) * 100 : 99;
        const isOrderlyBase = baseDepth >= 10 && baseDepth <= 35;
        const isBaseBreakout = latestBar.close >= baseHigh * 0.995 && latestBar.close > latestBar.open;
        const volExplosion = volMultiplier >= 1.35 || latestBar.volume > 200000;
        const rangeSpan = latestBar.high - latestBar.low;
        const upperClose = rangeSpan > 0 ? (latestBar.close - latestBar.low) / rangeSpan >= 0.50 : true;
        ipoBasePassed = isOrderlyBase && isBaseBreakout && volExplosion && upperClose && rsPositive;
      }

      // 14. LARRY CONNORS RSI(2) MEAN REVERSION (76% Win Rate)
      // Stock is above 200 EMA (macro bull trend) and short-term panic drop pulls 2-period RSI <= 10
      let connorsRsiPassed = false;
      if (closes.length >= 200 && ema200Latest != null) {
        const rsi2Series = calculateRSI(closes, 2);
        const rsi2Latest = rsi2Series[rsi2Series.length - 1];
        const macroUptrend = latestBar.close >= ema200Latest;
        const extremeOversold = rsi2Latest !== null && rsi2Latest <= 10;
        connorsRsiPassed = macroUptrend && extremeOversold && rsPositive;
      }

      // 15. TOBY CRABEL NR7 VOLATILITY CONTRACTION BREAKOUT (69% Win Rate)
      // Narrowest range in 7 sessions while price is above rising 50 EMA
      let nr7Passed = false;
      if (bars.length >= 8 && ema50Latest != null) {
        const currentRange = latestBar.high - latestBar.low;
        const prior7Ranges = bars.slice(-8, -1).map((b: any) => b.high - b.low);
        const minPriorRange = Math.min(...prior7Ranges);
        const isNr7 = currentRange < minPriorRange && currentRange > 0;
        const trendAligned = latestBar.close >= ema50Latest;
        nr7Passed = isNr7 && trendAligned && rsPositive;
      }

      // Legacy flags (for seamless fallback)
      const minerviniPassed = vcpPassed;
      const sangamPassed = kellPassed;
      const sangam2Passed = vcpPassed;
      const reversalPassed = kellPassed;
      const rs52wPassed = dorseyRsPassed || stage2Passed;
      const rsBoPassed = dorseyRsPassed;
      const rsMomPassed = rsBlueSkyPassed || epPassed;
      const sectorRsPassed = htfPassed;
      const mtfRsPassed = vcpPassed;
      const mansfieldPassed = dorseyRsPassed;

      const passed = rsPositive && emaBullish;

      // Calculate dynamic stop loss, target, risk, and reward/risk ratio
      const recentBars = bars.slice(-6);
      const recentLowestLow = Math.min(...recentBars.map((b: any) => (b.low != null && b.low > 0) ? b.low : b.close));
      const currentPrice = closes[closes.length - 1];
      const dynamicSl = (ema20Latest && ema20Latest < currentPrice)
        ? Math.max(ema20Latest * 0.985, recentLowestLow * 0.99)
        : recentLowestLow > 0 && recentLowestLow < currentPrice
          ? recentLowestLow * 0.99
          : currentPrice * 0.94; // 6% risk floor
      const riskPerShare = Math.max(currentPrice - dynamicSl, currentPrice * 0.02);
      const riskPct = Number(((riskPerShare / currentPrice) * 100).toFixed(1));
      const targetPrice = Number((currentPrice + (riskPerShare * 2.5)).toFixed(2));
      const rewardRiskRatio = 2.5;

      return {
        symbol,
        name: types.PSX_COMPANY_NAMES[symbol] || symbol.replace('.NS', '').replace('.KA', '').replace('-USD', ''),
        sector: types.PSX_STOCK_SECTORS[symbol] || undefined,
        passed,
        weeklyClose: currentPrice,
        todayChange,
        volume: dailyVolume,
        dynamicSl: Number(dynamicSl.toFixed(2)),
        riskPct,
        targetPrice,
        rewardRiskRatio,
        ema10: ema10Latest,
        ema20: ema20Latest,
        ema30: ema30Latest,
        ema40: ema40Latest,
        ema50: ema50Latest,
        ema100: ema100Latest,
        ema200: ema200Latest,
        sma9: sma9Latest as number,
        rsValue: latestRs,
        rsEma: latestRsEma,
        epPassed,
        htfPassed,
        kellPassed,
        vcpPassed,
        insideBarPassed,
        stage2Passed,
        pocketPivotPassed,
        dorseyRsPassed,
        rsBlueSkyPassed,
        athBreakoutPassed,
        darvasBoxPassed,
        ema50PullbackPassed,
        ipoBasePassed,
        connorsRsiPassed,
        nr7Passed,
        minerviniPassed,
        sangamPassed,
        sangam2Passed,
        reversalPassed,
        rs52wPassed,
        mansfieldPassed,
        rsBoPassed,
        rsMomPassed,
        sectorRsPassed,
        mtfRsPassed,
        weeklyBars: bars,
        dailyRs,
        dailyRsEma,
        ema10Series,
        ema20Series,
        ema30Series,
        ema40Series,
        ema50Series,
        ema100Series,
        ema200Series,
        sma9Series
      } as ScanResult;
    });

    const batchResults = await Promise.all(promises);
    batchResults.forEach(res => { if (res) results.push(res); });
    
    scannedCount += batch.length;
    onProgress(scannedCount, symbolsList.length);
  }

  // Return all results for the table, or maybe just `passed` ones? 
  // User says "Scanner Output: Table showing... Only stocks meeting both are displayed."
  // Actually, we'll return all so the UI can filter them, or we can just filter here.
  // The user requirement: "Only stocks meeting both (a) and (b) are displayed."
  // But maybe we want to see the others if we disable a filter. 
  // Let's just return all and let the UI filter it.
  return results;
}
