import express from "express";
import YahooFinance from "yahoo-finance2";
import { GoogleGenAI } from "@google/genai";

const yahooFinance = new YahooFinance({
  suppressNotices: ["yahooSurvey"],
  validation: {
    logErrors: false,
    logOptionsErrors: false,
    allowAdditionalProps: true,
  },
});

// Common symbol alias mapping for renamed / merged / Yahoo-discrepant tickers
const SYMBOL_ALIASES: Record<string, string> = {
  "HPCL.NS": "HINDPETRO.NS",
  "HPCL": "HINDPETRO.NS",
  "L&T.NS": "LT.NS",
  "L&T": "LT.NS",
  "HUL.NS": "HINDUNILVR.NS",
  "HUL": "HINDUNILVR.NS",
  "LOMBARD.NS": "ICICIGI.NS",
  "MCDOWELL-N.NS": "UNITDSPR.NS",
  "MACROTECH.NS": "LODHA.NS",
  "SRTRANSFIN.NS": "SHRIRAMFIN.NS",
  "IBREALEST.NS": "SIGNATURE.NS",
  "TV18BRDCST.NS": "NETWORK18.NS",
  "TIPSINDLTD.NS": "TIPSMUSIC.NS",
  "DELTA.NS": "DELTACORP.NS",
  "TATAMOTORS.NS": "TMPV.NS",
  "TATAMOTORS": "TMPV.NS",
};

function resolveSymbol(symbol: string): string {
  if (!symbol) return symbol;
  const upper = symbol.trim().toUpperCase();
  return SYMBOL_ALIASES[upper] || upper;
}

// Simple bounded in-memory caches to avoid hitting Yahoo Finance rate limits
const MAX_CACHE_ENTRIES = 250;
const MAX_SHARIAH_ENTRIES = 900;
const cache = new Map<string, any>();
const momentumCache = new Map<string, { data: any; expiry: number }>();
const shariahCache = new Map<string, { data: any; expiry: number }>();
const analyzeCache = new Map<string, { result: string; expiry: number }>();

function setBoundedCache<T>(store: Map<string, T>, key: string, value: T, maxEntries = MAX_CACHE_ENTRIES) {
  if (store.size >= maxEntries) {
    const oldestKey = store.keys().next().value;
    if (oldestKey !== undefined) {
      store.delete(oldestKey);
    }
  }
  store.set(key, value);
}

export function createApiApp() {
  const app = express();

  // CORS middleware for iframe and cross-origin security - MUST be first
  app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");
    if (req.method === "OPTIONS") {
      return res.sendStatus(204);
    }
    next();
  });

  // Safe JSON body parser: respects pre-parsed req.body in serverless environments (e.g. Vercel)
  const jsonParser = express.json({ limit: "10mb" });
  app.use((req, res, next) => {
    if (req.body !== undefined) {
      (req as any)._body = true;
      return next();
    }
    return jsonParser(req, res, next);
  });

  // Health check endpoint
  app.get(["/api", "/api/index", "/api/health"], (_req, res) => {
    res.json({ status: "ok" });
  });

  // API Route to fetch historical data reliably (Proxying Yahoo Finance)
  app.get("/api/historical", async (req, res) => {
    const rawSymbol = req.query.symbol as string;
    const range = (req.query.range as string) || "10y";
    const interval = (req.query.interval as string) || "1d";

    if (!rawSymbol) {
      return res.status(400).json({ error: "Missing symbol" });
    }

    const symbol = resolveSymbol(rawSymbol);
    const cacheKey = `${symbol}-${range}-${interval}`;
    if (cache.has(cacheKey)) {
      return res.json(cache.get(cacheKey));
    }

    try {
      const queryOptions: any = { interval };
      const now = new Date();
      if (range === "1mo") { now.setMonth(now.getMonth() - 1); queryOptions.period1 = now; }
      else if (range === "3mo") { now.setMonth(now.getMonth() - 3); queryOptions.period1 = now; }
      else if (range === "6mo") { now.setMonth(now.getMonth() - 6); queryOptions.period1 = now; }
      else if (range === "1y") { now.setFullYear(now.getFullYear() - 1); queryOptions.period1 = now; }
      else if (range === "2y") { now.setFullYear(now.getFullYear() - 2); queryOptions.period1 = now; }
      else if (range === "5y") { now.setFullYear(now.getFullYear() - 5); queryOptions.period1 = now; }
      else if (range === "10y") { now.setFullYear(now.getFullYear() - 10); queryOptions.period1 = now; }
      else if (range === "max") { queryOptions.period1 = new Date("1990-01-01"); }
      else { queryOptions.period1 = new Date("1990-01-01"); }

      const result: any = await yahooFinance.chart(symbol, queryOptions, { validateResult: false });
      const rawData = (result?.quotes || []) as any[];

      if (!rawData || rawData.length === 0) {
        throw new Error("No data found for symbol");
      }

      const timestamps: number[] = [];
      const opens: any[] = [];
      const highs: any[] = [];
      const lows: any[] = [];
      const closes: any[] = [];
      const volumes: any[] = [];

      for (const bar of rawData) {
        timestamps.push(Math.floor(bar.date.getTime() / 1000));
        opens.push(bar.open);
        highs.push(bar.high);
        lows.push(bar.low);
        closes.push(bar.close);
        volumes.push(bar.volume);
      }

      const data = {
        chart: {
          result: [{
            timestamp: timestamps,
            indicators: {
              quote: [{
                open: opens,
                high: highs,
                low: lows,
                close: closes,
                volume: volumes,
              }],
            },
          }],
        },
      };

      setBoundedCache(cache, cacheKey, data);
      return res.json(data);
    } catch (error: any) {
      console.warn(`[Proxy] Note: Could not load proxy data for ${symbol}:`, error?.message || error?.name || "Error");
      return res.status(404).json({ error: "Historical data unavailable", details: error?.message || error?.name || "Error" });
    }
  });

  app.get("/api/sectors", async (req, res) => {
    const symbolStr = req.query.symbols as string;
    if (!symbolStr) return res.status(400).json({ error: "Missing symbols" });

    const symbols = symbolStr.split(",").map((s) => s.trim());
    const results: Record<string, string> = {};

    try {
      await Promise.all(
        symbols.map(async (rawSym) => {
          try {
            const targetSym = resolveSymbol(rawSym);
            const result: any = await yahooFinance.quoteSummary(targetSym, { modules: ["assetProfile"] }, { validateResult: false });
            if (result && result.assetProfile && result.assetProfile.sector) {
              results[rawSym] = result.assetProfile.sector;
              results[targetSym] = result.assetProfile.sector;
            }
          } catch {
            // ignore individual symbol errors
          }
        })
      );
      return res.json(results);
    } catch (e: any) {
      console.warn("Sectors lookup notice:", e?.message || e?.name || "Error");
      return res.json(results);
    }
  });

  // Sector Momentum Indicator API (Relative Strength vs Nifty 50, S&P 500, or BTC)
  app.get("/api/sector-momentum", async (req, res) => {
    const market = ((req.query.market as string) || "in").toLowerCase();
    const timeframe = ((req.query.timeframe as string) || "3mo").toLowerCase();
    const cacheKey = `${market}-${timeframe}`;

    const cached = momentumCache.get(cacheKey);
    if (cached && cached.expiry > Date.now()) {
      return res.json(cached.data);
    }

    const SECTOR_CONFIGS: Record<string, {
      benchmark: { symbol: string; name: string };
      marketLabel: string;
      sectors: { symbol: string; name: string }[];
    }> = {
      in: {
        benchmark: { symbol: "^NSEI", name: "Nifty 50" },
        marketLabel: "Indian Sectors",
        sectors: [
          { symbol: "^NSEBANK", name: "Nifty Bank" },
          { symbol: "^CNXIT", name: "Nifty IT" },
          { symbol: "^CNXAUTO", name: "Nifty Auto" },
          { symbol: "^CNXPHARMA", name: "Nifty Pharma" },
          { symbol: "^CNXMETAL", name: "Nifty Metal" },
          { symbol: "^CNXFMCG", name: "Nifty FMCG" },
          { symbol: "^CNXREALTY", name: "Nifty Realty" },
          { symbol: "^CNXENERGY", name: "Nifty Energy" },
          { symbol: "^CNXINFRA", name: "Nifty Infrastructure" },
          { symbol: "^CNXMEDIA", name: "Nifty Media" },
          { symbol: "^CNXPSE", name: "Nifty PSE" },
          { symbol: "^CNXPSUBANK", name: "Nifty PSU Bank" },
          { symbol: "^CNXFIN", name: "Nifty Financial Services" },
        ],
      },
      us: {
        benchmark: { symbol: "^GSPC", name: "S&P 500" },
        marketLabel: "US Sectors",
        sectors: [
          { symbol: "XLK", name: "Technology" },
          { symbol: "XLF", name: "Financials" },
          { symbol: "XLV", name: "Health Care" },
          { symbol: "XLE", name: "Energy" },
          { symbol: "XLI", name: "Industrials" },
          { symbol: "XLY", name: "Consumer Discretionary" },
          { symbol: "XLP", name: "Consumer Staples" },
          { symbol: "XLC", name: "Communication Services" },
          { symbol: "XLB", name: "Materials" },
          { symbol: "XLU", name: "Utilities" },
          { symbol: "XLRE", name: "Real Estate" },
        ],
      },
      crypto: {
        benchmark: { symbol: "BTC-USD", name: "Bitcoin" },
        marketLabel: "Crypto Categories",
        sectors: [
          { symbol: "ETH-USD", name: "Ethereum / Smart Contracts" },
          { symbol: "SOL-USD", name: "Solana Ecosystem" },
          { symbol: "BNB-USD", name: "BNB Chain" },
          { symbol: "AVAX-USD", name: "Avalanche / L1" },
          { symbol: "UNI-USD", name: "DeFi & DEX" },
          { symbol: "LINK-USD", name: "Oracles & Web3 Infra" },
          { symbol: "DOGE-USD", name: "Memecoins & Culture" },
          { symbol: "NEAR-USD", name: "AI & Scalable Chains" },
          { symbol: "FET-USD", name: "AI Agents & Compute" },
          { symbol: "MATIC-USD", name: "Layer 2 Rollups" },
          { symbol: "AAVE-USD", name: "DeFi Lending" },
        ],
      },
    };

    const config = SECTOR_CONFIGS[market] || SECTOR_CONFIGS.in;

    try {
      const now = new Date();
      let daysLookback = 90;
      if (timeframe === "1w") daysLookback = 7;
      else if (timeframe === "1mo") daysLookback = 30;
      else if (timeframe === "3mo") daysLookback = 90;
      else if (timeframe === "6mo") daysLookback = 180;
      else if (timeframe === "1y") daysLookback = 365;

      const windowStartDate = new Date(now.getTime() - daysLookback * 24 * 60 * 60 * 1000);
      const fetchPeriod1 = new Date(windowStartDate.getTime() - 150 * 24 * 60 * 60 * 1000);

      const [benchmarkResult, ...sectorResults] = await Promise.all([
        yahooFinance.chart(config.benchmark.symbol, { interval: "1d", period1: fetchPeriod1 }, { validateResult: false }).catch((err) => {
          console.warn("[SectorMomentum] Benchmark error:", err?.message);
          return null;
        }),
        ...config.sectors.map((s) =>
          yahooFinance.chart(resolveSymbol(s.symbol), { interval: "1d", period1: fetchPeriod1 }, { validateResult: false }).catch((err) => {
            console.warn(`[SectorMomentum] ${s.symbol} error:`, err?.message);
            return null;
          })
        ),
      ]);

      const bResult = benchmarkResult as any;
      if (!bResult || !bResult.quotes || bResult.quotes.length === 0) {
        return res.status(502).json({ error: `Could not fetch benchmark index ${config.benchmark.symbol}` });
      }

      const benchmarkQuotes = (bResult.quotes as any[]).filter((q) => q && q.close != null && q.date);
      const bMap = new Map<string, number>();
      benchmarkQuotes.forEach((q) => {
        const dStr = new Date(q.date).toISOString().split("T")[0];
        bMap.set(dStr, q.close);
      });

      const bWindowQuotes = benchmarkQuotes.filter((q) => new Date(q.date) >= windowStartDate);
      const bLatestPrice = benchmarkQuotes[benchmarkQuotes.length - 1]?.close || 0;
      const bPrevPrice = benchmarkQuotes.length > 1 ? benchmarkQuotes[benchmarkQuotes.length - 2]?.close : bLatestPrice;
      const bTodayChange = bLatestPrice - bPrevPrice;
      const bTodayChangePct = bPrevPrice ? (bTodayChange / bPrevPrice) * 100 : 0;
      const bWindowStartPrice = bWindowQuotes[0]?.close || benchmarkQuotes[0]?.close || bLatestPrice;
      const bPeriodReturnPct = bWindowStartPrice ? ((bLatestPrice - bWindowStartPrice) / bWindowStartPrice) * 100 : 0;

      const sectorsData: any[] = [];

      for (let i = 0; i < config.sectors.length; i++) {
        const sectorDef = config.sectors[i];
        const resObj: any = sectorResults[i];
        if (!resObj || !resObj.quotes) continue;

        const quotes = (resObj.quotes as any[]).filter((q) => q && q.close != null && q.date);
        if (quotes.length < 10) continue;

        const aligned: { date: string; timestamp: number; sClose: number; bClose: number; rs: number }[] = [];
        for (const q of quotes) {
          const dStr = new Date(q.date).toISOString().split("T")[0];
          const bClose = bMap.get(dStr);
          if (bClose != null && bClose > 0 && q.close != null && q.close > 0) {
            aligned.push({
              date: dStr,
              timestamp: Math.floor(new Date(q.date).getTime() / 1000),
              sClose: q.close,
              bClose,
              rs: q.close / bClose,
            });
          }
        }

        if (aligned.length < 5) continue;

        const rsValues = aligned.map((a) => a.rs);
        const rsSma50: (number | null)[] = [];
        const SMA_WINDOW = Math.min(50, Math.max(10, Math.floor(rsValues.length / 2)));
        for (let j = 0; j < rsValues.length; j++) {
          if (j < SMA_WINDOW - 1) {
            rsSma50.push(null);
          } else {
            const sum = rsValues.slice(j - SMA_WINDOW + 1, j + 1).reduce((acc, val) => acc + val, 0);
            rsSma50.push(sum / SMA_WINDOW);
          }
        }

        const rsRatios: number[] = [];
        for (let j = 0; j < rsValues.length; j++) {
          const sma = rsSma50[j];
          if (sma == null || sma === 0) {
            rsRatios.push(100);
          } else {
            rsRatios.push(100 + ((rsValues[j] / sma) - 1) * 100);
          }
        }

        const latestIdx = rsRatios.length - 1;
        const latestRatio = rsRatios[latestIdx] || 100;

        const momLag = Math.min(10, Math.max(2, Math.floor(rsRatios.length / 4)));
        const prevRatio = rsRatios[Math.max(0, latestIdx - momLag)] || 100;
        const rsMomentum = prevRatio ? 100 + ((latestRatio - prevRatio) / prevRatio) * 100 : 100;

        const latestSma = rsSma50[latestIdx];
        const mansfieldRs = latestSma && latestSma > 0 ? ((rsValues[latestIdx] / latestSma) - 1) * 100 : 0;

        let quadrant: "LEADING" | "WEAKENING" | "LAGGING" | "IMPROVING";
        if (latestRatio >= 100 && rsMomentum >= 100) {
          quadrant = "LEADING";
        } else if (latestRatio >= 100 && rsMomentum < 100) {
          quadrant = "WEAKENING";
        } else if (latestRatio < 100 && rsMomentum < 100) {
          quadrant = "LAGGING";
        } else {
          quadrant = "IMPROVING";
        }

        const windowAligned = aligned.filter((a) => new Date(a.date) >= windowStartDate);
        const activeWindow = windowAligned.length >= 2 ? windowAligned : aligned;

        const sStartPrice = activeWindow[0].sClose;
        const sEndPrice = activeWindow[activeWindow.length - 1].sClose;
        const sPeriodReturnPct = sStartPrice ? ((sEndPrice - sStartPrice) / sStartPrice) * 100 : 0;

        const bWindowStart = activeWindow[0].bClose;
        const bWindowEnd = activeWindow[activeWindow.length - 1].bClose;
        const bAlignedPeriodReturn = bWindowStart ? ((bWindowEnd - bWindowStart) / bWindowStart) * 100 : 0;

        const excessReturnPct = sPeriodReturnPct - bAlignedPeriodReturn;

        const sLatestPrice = quotes[quotes.length - 1].close;
        const sPrevPrice = quotes.length > 1 ? quotes[quotes.length - 2].close : sLatestPrice;
        const sTodayChange = sLatestPrice - sPrevPrice;
        const sTodayChangePct = sPrevPrice ? (sTodayChange / sPrevPrice) * 100 : 0;

        const trendHistory = activeWindow.map((pt) => {
          const sRet = sStartPrice ? ((pt.sClose - sStartPrice) / sStartPrice) * 100 : 0;
          const bRet = bWindowStart ? ((pt.bClose - bWindowStart) / bWindowStart) * 100 : 0;
          return {
            date: pt.date,
            timestamp: pt.timestamp,
            sectorReturnPct: Number(sRet.toFixed(2)),
            benchmarkReturnPct: Number(bRet.toFixed(2)),
            relativeStrengthPct: Number((sRet - bRet).toFixed(2)),
          };
        });

        let sampledTrend = trendHistory;
        if (trendHistory.length > 45) {
          const step = Math.ceil(trendHistory.length / 35);
          sampledTrend = trendHistory.filter((_, idx) => idx % step === 0 || idx === trendHistory.length - 1);
        }

        const normExcess = Math.min(Math.max((excessReturnPct + 20) / 40, 0), 1) * 45;
        const normMansfield = Math.min(Math.max((mansfieldRs + 15) / 30, 0), 1) * 30;
        const normMom = Math.min(Math.max((rsMomentum - 95) / 10, 0), 1) * 25;
        const momentumScore = Math.min(Math.max(Math.round(normExcess + normMansfield + normMom), 1), 99);

        sectorsData.push({
          symbol: sectorDef.symbol,
          name: sectorDef.name,
          currentPrice: Number(sLatestPrice.toFixed(2)),
          todayChange: Number(sTodayChange.toFixed(2)),
          todayChangePct: Number(sTodayChangePct.toFixed(2)),
          periodReturnPct: Number(sPeriodReturnPct.toFixed(2)),
          excessReturnPct: Number(excessReturnPct.toFixed(2)),
          mansfieldRs: Number(mansfieldRs.toFixed(2)),
          rsRatio: Number(latestRatio.toFixed(2)),
          rsMomentum: Number(rsMomentum.toFixed(2)),
          quadrant,
          momentumScore,
          trendHistory: sampledTrend,
        });
      }

      sectorsData.sort((a, b) => b.excessReturnPct - a.excessReturnPct);
      sectorsData.forEach((s, idx) => { s.rank = idx + 1; });

      const leadingCount = sectorsData.filter((s) => s.quadrant === "LEADING").length;
      const weakeningCount = sectorsData.filter((s) => s.quadrant === "WEAKENING").length;
      const laggingCount = sectorsData.filter((s) => s.quadrant === "LAGGING").length;
      const improvingCount = sectorsData.filter((s) => s.quadrant === "IMPROVING").length;

      const topLeader = sectorsData.length > 0 ? {
        symbol: sectorsData[0].symbol,
        name: sectorsData[0].name,
        excessReturnPct: sectorsData[0].excessReturnPct,
      } : null;

      const topLaggard = sectorsData.length > 0 ? {
        symbol: sectorsData[sectorsData.length - 1].symbol,
        name: sectorsData[sectorsData.length - 1].name,
        excessReturnPct: sectorsData[sectorsData.length - 1].excessReturnPct,
      } : null;

      const outperformingCount = sectorsData.filter((s) => s.excessReturnPct > 0).length;
      const outperformingPct = sectorsData.length > 0 ? Math.round((outperformingCount / sectorsData.length) * 100) : 0;

      const responsePayload = {
        market,
        marketLabel: config.marketLabel,
        benchmark: {
          symbol: config.benchmark.symbol,
          name: config.benchmark.name,
          currentPrice: Number(bLatestPrice.toFixed(2)),
          todayChange: Number(bTodayChange.toFixed(2)),
          todayChangePct: Number(bTodayChangePct.toFixed(2)),
          periodReturnPct: Number(bPeriodReturnPct.toFixed(2)),
        },
        timeframe,
        sectors: sectorsData,
        summary: {
          leadingCount,
          weakeningCount,
          laggingCount,
          improvingCount,
          topLeader,
          topLaggard,
          outperformingPct,
        },
      };

      setBoundedCache(momentumCache, cacheKey, { data: responsePayload, expiry: Date.now() + 3 * 60 * 1000 });
      return res.json(responsePayload);
    } catch (err: any) {
      console.warn("[SectorMomentum] Error calculating sector momentum:", err?.message || err);
      return res.status(500).json({ error: "Failed to calculate sector momentum", details: err?.message || "Error" });
    }
  });

  app.get("/api/market-overview", async (_req, res) => {
    const symbols = ["^NSEI", "GC=F", "SI=F", "BTC-USD", "CL=F"];
    try {
      const data: Record<string, { price: number; change: number; changePct: number }> = {};

      await Promise.all(
        symbols.map(async (symbol) => {
          try {
            const result = await yahooFinance.quote(symbol, {}, { validateResult: false });
            if (result && result.regularMarketPrice !== undefined) {
              data[symbol] = {
                price: result.regularMarketPrice,
                change: result.regularMarketChange || 0,
                changePct: result.regularMarketChangePercent || 0,
              };
            }
          } catch {
            // Ignore individual fetch errors
          }
        })
      );

      return res.json(data);
    } catch (err: any) {
      console.warn("Market overview notice:", err?.name || "Notice");
      return res.json({});
    }
  });

  app.post("/api/quote", async (req, res) => {
    const rawSymbols = req.body?.symbols;
    if (!rawSymbols || !Array.isArray(rawSymbols)) {
      return res.status(400).json({ error: "Missing or invalid symbols array" });
    }

    try {
      const prices: Record<string, number> = {};
      const symbolsToFetch = Array.from(new Set(rawSymbols.map((s: string) => resolveSymbol(s))));

      try {
        const results = await yahooFinance.quote(symbolsToFetch, {}, { validateResult: false });
        for (const result of results) {
          if (result && result.symbol) {
            prices[result.symbol] = result.regularMarketPrice || 0;
          }
        }
      } catch {
        const results = await Promise.allSettled(
          symbolsToFetch.map((s: string) => yahooFinance.quote(s, {}, { validateResult: false }))
        );

        results.forEach((result, idx) => {
          if (result.status === "fulfilled" && result.value) {
            const sym = symbolsToFetch[idx];
            const val = result.value as any;
            prices[sym] = (Array.isArray(val) ? val[0]?.regularMarketPrice : val.regularMarketPrice) || 0;
          }
        });
      }

      rawSymbols.forEach((s: string) => {
        const resolved = resolveSymbol(s);
        if (prices[resolved] !== undefined && prices[s] === undefined) {
          prices[s] = prices[resolved];
        }
      });

      return res.json(prices);
    } catch (err: any) {
      console.warn("[Quote] Notice: proxy quote lookup:", err?.message || err?.name || "Notice");
      return res.json({});
    }
  });

  app.get("/api/quote", async (req, res) => {
    const symbolParam = req.query.symbol as string;
    if (!symbolParam) return res.status(400).json({ error: "Missing symbol" });

    const rawSymbols = symbolParam.split(",").map((s) => s.trim()).filter((s) => s);

    try {
      const prices: Record<string, number> = {};
      const symbolsToFetch = Array.from(new Set(rawSymbols.map((s) => resolveSymbol(s))));

      try {
        const results = await yahooFinance.quote(symbolsToFetch, {}, { validateResult: false });
        for (const result of results) {
          if (result && result.symbol) {
            prices[result.symbol] = result.regularMarketPrice || 0;
          }
        }
      } catch {
        const results = await Promise.allSettled(
          symbolsToFetch.map((s) => yahooFinance.quote(s, {}, { validateResult: false }))
        );

        results.forEach((result, idx) => {
          if (result.status === "fulfilled" && result.value) {
            const sym = symbolsToFetch[idx];
            const val = result.value as any;
            prices[sym] = (Array.isArray(val) ? val[0]?.regularMarketPrice : val.regularMarketPrice) || 0;
          }
        });
      }

      rawSymbols.forEach((s) => {
        const resolved = resolveSymbol(s);
        if (prices[resolved] !== undefined && prices[s] === undefined) {
          prices[s] = prices[resolved];
        }
      });

      return res.json(prices);
    } catch (err: any) {
      console.warn(`[Quote] Notice: proxy quote lookup for ${symbolParam}:`, err?.message || err?.name || "Notice");
      return res.json({});
    }
  });

  async function fetchShariahMetrics(rawSymbols: string[]) {
    const cleanSymbols = Array.from(new Set(rawSymbols.map((s) => s.trim().toUpperCase()).filter(Boolean))).slice(0, 30);
    const out: Record<string, any> = {};
    const toFetch: string[] = [];

    const now = Date.now();
    for (const sym of cleanSymbols) {
      const resolved = resolveSymbol(sym);
      const cached = shariahCache.get(resolved);
      if (cached && cached.expiry > now) {
        out[sym] = cached.data;
        out[resolved] = cached.data;
      } else {
        toFetch.push(sym);
      }
    }

    const extractMetrics = (sym: string, resolved: string, resObj: any) => {
      const profile = resObj?.assetProfile || {};
      const fin = resObj?.financialData || {};
      const summary = resObj?.summaryDetail || {};
      const priceMod = resObj?.price || {};
      const bs = resObj?.balanceSheetHistory?.balanceSheetStatements?.[0] || {};
      const inc = resObj?.incomeStatementHistory?.incomeStatementHistory?.[0] || {};

      const marketCap: number | null =
        typeof summary.marketCap === "number" && summary.marketCap > 0
          ? summary.marketCap
          : typeof priceMod.marketCap === "number" && priceMod.marketCap > 0
            ? priceMod.marketCap
            : null;

      const bsDebt =
        typeof bs.shortLongTermDebt === "number" || typeof bs.longTermDebt === "number"
          ? (Number(bs.shortLongTermDebt) || 0) + (Number(bs.longTermDebt) || 0)
          : null;
      const totalDebt: number | null =
        typeof fin.totalDebt === "number" ? fin.totalDebt : bsDebt;

      const bsCash =
        typeof bs.cash === "number" || typeof bs.shortTermInvestments === "number"
          ? (Number(bs.cash) || 0) + (Number(bs.shortTermInvestments) || 0)
          : null;
      const totalCash: number | null =
        typeof fin.totalCash === "number" ? fin.totalCash : bsCash;

      const totalRevenue: number | null =
        typeof fin.totalRevenue === "number"
          ? fin.totalRevenue
          : typeof inc.totalRevenue === "number"
            ? inc.totalRevenue
            : null;

      // Yahoo often omits separate interestIncome; totalOtherIncomeExpenseNet (when positive) is a conservative proxy
      const rawNonOpIncome =
        typeof inc.interestIncome === "number"
          ? Math.max(0, inc.interestIncome)
          : typeof inc.totalOtherIncomeExpenseNet === "number" && inc.totalOtherIncomeExpenseNet > 0
            ? inc.totalOtherIncomeExpenseNet
            : 0;

      const debtRatioPct =
        marketCap && totalDebt !== null ? Number(((totalDebt / marketCap) * 100).toFixed(2)) : null;
      const cashRatioPct =
        marketCap && totalCash !== null ? Number(((totalCash / marketCap) * 100).toFixed(2)) : null;
      const nonHalalIncomePct =
        totalRevenue && totalRevenue > 0 ? Number(((rawNonOpIncome / totalRevenue) * 100).toFixed(2)) : null;

      const hasFinancialData = debtRatioPct !== null && cashRatioPct !== null;

      return {
        symbol: sym,
        resolvedSymbol: resolved,
        sector: profile.sector || "",
        industry: profile.industry || "",
        marketCap,
        totalDebt,
        totalCash,
        totalRevenue,
        debtRatioPct,
        cashRatioPct,
        nonHalalIncomePct: nonHalalIncomePct ?? 0,
        hasFinancialData,
        fetchedAt: Date.now(),
      };
    };

    await Promise.all(
      toFetch.map(async (rawSym) => {
        const resolved = resolveSymbol(rawSym);
        try {
          let result: any = null;
          try {
            result = await yahooFinance.quoteSummary(
              resolved,
              {
                modules: [
                  "assetProfile",
                  "financialData",
                  "summaryDetail",
                  "price",
                  "balanceSheetHistory",
                  "incomeStatementHistory",
                ],
              },
              { validateResult: false }
            );
          } catch {
            result = await yahooFinance.quoteSummary(
              resolved,
              {
                modules: ["assetProfile", "financialData", "summaryDetail", "price"],
              },
              { validateResult: false }
            );
          }

          if (result) {
            const metrics = extractMetrics(rawSym, resolved, result);
            setBoundedCache(
              shariahCache,
              resolved,
              { data: metrics, expiry: Date.now() + 24 * 60 * 60 * 1000 },
              MAX_SHARIAH_ENTRIES
            );
            out[rawSym] = metrics;
            out[resolved] = metrics;
          }
        } catch {
          // Skip unavailable symbols gracefully without false-positive Halal status
        }
      })
    );

    return out;
  }

  app.get("/api/shariah", async (req, res) => {
    const symbolStr = req.query.symbols as string;
    if (!symbolStr) return res.status(400).json({ error: "Missing symbols" });
    try {
      const data = await fetchShariahMetrics(symbolStr.split(","));
      return res.json(data);
    } catch (err: any) {
      console.warn("[Shariah] Lookup notice:", err?.message || "Notice");
      return res.json({});
    }
  });

  app.post("/api/shariah", async (req, res) => {
    const rawSymbols = req.body?.symbols;
    if (!Array.isArray(rawSymbols)) {
      return res.status(400).json({ error: "Missing or invalid symbols array" });
    }
    try {
      const data = await fetchShariahMetrics(rawSymbols);
      return res.json(data);
    } catch (err: any) {
      console.warn("[Shariah] Batch notice:", err?.message || "Notice");
      return res.json({});
    }
  });

  app.post("/api/analyze", async (req, res) => {
    const symbol = req.body?.symbol;
    const type = req.body?.type;
    if (!symbol || !type) return res.status(400).json({ error: "Missing symbol or type" });

    const analyzeKey = `${String(type).toLowerCase()}::${String(symbol).trim().toUpperCase()}::${new Date().toISOString().slice(0, 10)}`;
    const cachedReport = analyzeCache.get(analyzeKey);
    if (cachedReport && cachedReport.expiry > Date.now()) {
      return res.json({ result: cachedReport.result, cached: true });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: "GEMINI_API_KEY is not configured on the server." });
    }

    try {
      const ai = new GoogleGenAI({ apiKey });

      let prompt = "";
      if (type === "fa") {
        prompt = `You are a senior equity research analyst at Goldman Sachs with 20 years of experience evaluating companies for the firm's $2T+ asset management division.

I need a complete fundamental analysis of a stock as if you're writing a research report for institutional investors.

Please ensure the analysis uses the most current data available up to today's date (${new Date().toLocaleDateString()}).
Mention the application name "Aarif RS Alpha" in the report introduction or footer.

Analyze the stock with symbol ${symbol}:
- Business model breakdown: how the company makes money explained simply
- Revenue streams: each segment with percentage contribution and growth trajectory
- Profitability analysis: gross margin, operating margin, net margin trends over 5 years
- Balance sheet health: debt-to-equity, current ratio, cash position vs total debt
- Free cash flow analysis: FCF yield, FCF growth rate, and capital allocation priorities
- Competitive advantages: pricing power, brand strength, switching costs, network effects rated 1-10
- Management quality: capital allocation track record, insider ownership, and compensation alignment
- Valuation snapshot: current P/E, P/S, EV/EBITDA vs 5-year average and sector peers
- Bull case and bear case with 12-month price targets for each
- One-paragraph verdict: buy, hold, or avoid with conviction level

Format as a Goldman Sachs-style equity research note with a summary rating box at the top.`;
      } else if (type === "ta") {
        prompt = `You are a senior technical strategist at Morgan Stanley who advises the firm's largest trading desk on chart patterns, momentum signals, and optimal entry and exit points.

I need a complete technical analysis breakdown of a stock covering every major indicator.

Please ensure the analysis uses the most current data available up to today's date (${new Date().toLocaleDateString()}).
Mention the application name "Aarif RS Alpha" in the report introduction or footer.

Analyze the stock with symbol ${symbol}:
- Trend analysis: primary trend direction on daily, weekly, and monthly timeframes
- Support and resistance: exact price levels where the stock is likely to bounce or stall
- Moving averages: 20-day, 50-day, 100-day, 200-day positions and crossover signals
- RSI reading: current value with interpretation (overbought, oversold, or neutral)
- MACD analysis: signal line crossovers, histogram momentum, and divergence detection
- Bollinger Bands: current position within bands and squeeze or expansion status
- Volume analysis: is volume confirming or contradicting the current price move
- Fibonacci retracement: key pullback levels from the most recent significant swing
- Chart pattern identification: head and shoulders, double tops, cup and handle, or flags
- Trade setup: specific entry price, stop-loss level, and two profit targets with risk-reward ratio

Format as a Morgan Stanley-style technical analysis note with a clear trade plan summary at the top.`;
      } else if (type === "qa") {
        prompt = `You are a senior quantitative researcher at Renaissance Technologies who builds systematic stock screening models using statistical patterns, factor analysis, and anomaly detection to find mispriced securities.

I need a multi-factor stock screening system that identifies the best opportunities based on data for the following market/segment: ${symbol}.

Please ensure the analysis uses the most current data available up to today's date (${new Date().toLocaleDateString()}).
Mention the application name "Aarif RS Alpha" in the report introduction or footer.

Screen:
- Value factors: P/E below sector median, P/FCF under 15, EV/EBITDA in bottom quartile
- Quality factors: ROE above 15%, stable margins, low debt-to-equity, high interest coverage
- Momentum factors: price above 200-day MA, relative strength rank in top 20%, positive earnings revisions
- Growth factors: revenue growth above 10%, EPS growth accelerating, expanding margins
- Sentiment factors: insider buying, institutional accumulation, short interest declining
- Custom composite score: blend all factors into a single ranking score from 1-100
- Top 20 stocks: highest composite scores with individual factor breakdown for each
- Sector distribution: ensure the screen isn't accidentally concentrated in one sector
- Backtest context: how this factor combination has historically performed vs the S&P 500 (or local benchmark)
- Watch list: next 20 stocks that almost made the cut and what would push them in

CRITICAL: The "Top 20 stocks" and "Watch list" MUST be presented in properly formatted Markdown tables with columns like Rank | Symbol | Company Name | Composite Score | Value Score | Quality Score | Momentum Score | Sector. Do not use plain text lists for these sections.

Format as a Renaissance-style quantitative screening report with a ranked stock table and factor score breakdown for ${symbol} stocks. If the user specified a specific market in their query, prioritize that market (e.g. Indian market, US market).`;
      } else {
        return res.status(400).json({ error: "Invalid type. Must be 'fa', 'ta', or 'qa'." });
      }

      let response: any;
      let retries = 3;
      let delay = 1000;

      while (retries > 0) {
        try {
          response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: prompt,
          });
          break;
        } catch (err: any) {
          if (err?.status === 503 || err?.status === "UNAVAILABLE" || err?.message?.includes("503") || err?.message?.includes("high demand")) {
            retries--;
            if (retries === 0) throw err;
            console.log(`Model high demand, retrying in ${delay}ms...`);
            await new Promise((resolve) => setTimeout(resolve, delay));
            delay *= 2;
          } else {
            throw err;
          }
        }
      }

      if (response?.text) {
        setBoundedCache(analyzeCache, analyzeKey, {
          result: response.text,
          expiry: Date.now() + 12 * 60 * 60 * 1000,
        });
      }

      return res.json({ result: response?.text });
    } catch (err: any) {
      console.error("AI analysis error:", err?.name || "Error");
      return res.status(500).json({ error: "Failed to generate analysis", details: err?.name || "Error" });
    }
  });

  return app;
}
