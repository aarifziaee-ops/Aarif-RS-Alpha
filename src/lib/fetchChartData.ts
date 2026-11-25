import { DailyData } from './types';

// Same EMA calculation from scanner
export function calculateSMA(values: number[], period: number): number[] {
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

export function calculateEMA(values: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const ema = new Array(values.length).fill(null);
  if (values.length < period) return ema;

  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  ema[period - 1] = sum / period;

  for (let i = period; i < values.length; i++) {
    ema[i] = (values[i] - ema[i - 1]) * k + ema[i - 1];
  }
  return ema;
}

export function calculateMACD(values: number[], fastPeriod: number, slowPeriod: number, signalPeriod: number) {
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

import { safeFetch } from './api';

export async function fetchRawData(symbol: string, range: string, interval: string) {
  try {
    const res = await safeFetch(`/api/historical?symbol=${encodeURIComponent(symbol)}&range=${range}&interval=${interval}`, {
      retries: 2,
      retryDelayMs: 500
    });
    if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
    const json = await res.json();
    if (!json?.chart?.result?.[0]) throw new Error("Invalid data format");
    
    const result = json.chart.result[0];
    const timestamps = result.timestamp || [];
    const quote = result.indicators?.quote?.[0] || {};
    
    const data = [];
    for (let i = 0; i < timestamps.length; i++) {
        if (quote.close[i] != null) {
            data.push({
                time: timestamps[i],
                open: quote.open[i] ?? quote.close[i],
                high: quote.high[i] ?? quote.close[i],
                low: quote.low[i] ?? quote.close[i],
                close: quote.close[i],
                volume: quote.volume[i] || 0
            });
        }
    }
    return data;
  } catch (err: any) {
    console.warn(`[Chart Data] Failed to load data for ${symbol}:`, err?.message || err);
    return [];
  }
}

export async function getChartData(symbol: string, timeframe: string) {
  let range = '10y';
  let interval = '1d';
  
  if (timeframe === '1M') { range = '10y'; interval = '1mo'; }
  else if (timeframe === '1W') { range = '10y'; interval = '1wk'; }
  else if (timeframe === '1D') { range = '5y'; interval = '1d'; }
  else if (timeframe === '1H') { range = '2y'; interval = '1h'; }

  // Select appropriate benchmark
  let benchmarkSymbol = '^NSEI';
  if (symbol.includes('-USD') || symbol.includes('-USDT') || symbol.includes('BTC')) {
    benchmarkSymbol = 'BTC-USD';
  } else if (symbol.endsWith('.KA')) {
    benchmarkSymbol = 'PAK';
  } else if (!symbol.endsWith('.NS') && !symbol.endsWith('.BO') && !symbol.startsWith('^')) {
    benchmarkSymbol = '^GSPC';
  }

  const [stock, benchmark] = await Promise.all([
    fetchRawData(symbol, range, interval),
    fetchRawData(benchmarkSymbol, range, interval).catch(() => [])
  ]);

  if (!stock || stock.length === 0) {
    throw new Error(`No chart data available for ${symbol}`);
  }

  // Align Benchmark data by timestamp
  const benchmarkLookup = new Map<number, number>();
  if (Array.isArray(benchmark)) {
    for (const b of benchmark) {
      benchmarkLookup.set(b.time, b.close);
    }
  }

  const closes = stock.map(s => s.close);
  const sma9Arr = calculateSMA(closes, 9);
  const ema5Arr = calculateEMA(closes, 5);
  const ema10Arr = calculateEMA(closes, 10);
  const ema20Arr = calculateEMA(closes, 20);
  const ema30Arr = calculateEMA(closes, 30);
  const ema40Arr = calculateEMA(closes, 40);
  const ema50Arr = calculateEMA(closes, 50);
  const ema100Arr = calculateEMA(closes, 100);
  const ema200Arr = calculateEMA(closes, 200);

  const rsValues: number[] = [];
  for (const s of stock) {
      const bClose = benchmarkLookup.get(s.time);
      if (bClose && bClose > 0) {
          rsValues.push(s.close / bClose);
      } else {
          rsValues.push(rsValues.length > 0 ? rsValues[rsValues.length - 1] : 1.0);
      }
  }

  const rsEmaArr = calculateEMA(rsValues, 123); // or whatever period we want, standard is 123
  
  const macdData = calculateMACD(stock.map(s => s.close), 42, 43, 43);

  // Format data for lightweight charts
  const formatTime = (ts: number) => {
    if (interval === '1h') {
        return ts; // unix timestamp in seconds
    }
    // For 1d, 1wk, 1mo use UTC YYYY-MM-DD
    return new Date(ts * 1000).toISOString().split('T')[0];
  };

  const candleData = stock.map(s => ({
      time: formatTime(s.time),
      open: s.open,
      high: s.high,
      low: s.low,
      close: s.close
  })).filter((v, i, a) => i === 0 || v.time !== a[i-1].time);

  const formatSeries = (arr: number[]) => {
      return stock.map((s, i) => {
          if (arr[i] === null) return null;
          return { time: formatTime(s.time), value: arr[i] };
      }).filter(x => x !== null).filter((v, i, a) => i === 0 || v!.time !== a[i-1]!.time);
  };

  return {
      candleData,
      ema5: formatSeries(ema5Arr),
      ema10: formatSeries(ema10Arr),
      ema20: formatSeries(ema20Arr),
      ema30: formatSeries(ema30Arr),
      ema40: formatSeries(ema40Arr),
      ema50: formatSeries(ema50Arr),
      ema100: formatSeries(ema100Arr),
      ema200: formatSeries(ema200Arr),
      sma9Series: formatSeries(sma9Arr),
      rsSeries: formatSeries(rsValues),
      rsEma: formatSeries(rsEmaArr),
      macdHist: formatSeries(macdData.hist),
      macdLine: formatSeries(macdData.macd),
      macdSignal: formatSeries(macdData.signal),
      latestRs: rsValues[rsValues.length - 1],
      latestRsEma: rsEmaArr[rsEmaArr.length - 1]
  }
}
