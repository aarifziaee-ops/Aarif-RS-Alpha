import React, { useState, useEffect } from 'react';
import { TrendingUp, TrendingDown, DollarSign, Briefcase, Plus, X, CloudCheck, Cloud } from 'lucide-react';
import { cn } from './StockTable';
import { isDollarSymbol } from '../lib/types';
import { subscribePortfolioDoc, savePortfolioDocToCloud } from '../lib/firebase';
import { safeFetchJson } from '../lib/api';

export interface Position {
  symbol: string;
  qty: number;
  avgPrice: number;
}

export interface Trade {
  id: string;
  symbol: string;
  type: 'BUY' | 'SELL';
  qty: number;
  price: number;
  date: number;
}

export interface PortfolioData {
  cash: number;
  positions: Position[];
  history: Trade[];
}

const getPortfolioData = (marketType: 'in' | 'us' | 'psx'): PortfolioData => {
  const isDol = marketType === 'us';
  const isPsx = marketType === 'psx';
  const key = isPsx ? 'trader_portfolio_psx' : (isDol ? 'trader_portfolio_us' : 'trader_portfolio_in');
  const defCash = isDol ? 100000 : 1000000;
  try {
    const saved = localStorage.getItem(key);
    if (saved) return JSON.parse(saved);
    if (!isDol && !isPsx) {
      const legacy = localStorage.getItem('trader_portfolio');
      if (legacy) return JSON.parse(legacy);
    }
  } catch {}
  return { cash: defCash, positions: [], history: [] };
};

export function Portfolio({
  onTrade,
  initialMarket = 'in',
  psxVisible = false
}: {
  onTrade?: (symbol: string) => void;
  initialMarket?: string;
  psxVisible?: boolean;
}) {
  const isInitialPsx = psxVisible && (initialMarket === 'psx' || initialMarket === 'halal_psx');
  const isInitialUS = initialMarket === 'us' || initialMarket === 'us_stocks' || initialMarket === 'crypto' || initialMarket === 'halal_us';
  const [activeMarket, setActiveMarket] = useState<'in' | 'us' | 'psx'>(isInitialPsx ? 'psx' : (isInitialUS ? 'us' : 'in'));

  useEffect(() => {
    if (!psxVisible && activeMarket === 'psx') {
      setActiveMarket('in');
      setData(getPortfolioData('in'));
    }
  }, [psxVisible, activeMarket]);

  const isDollar = activeMarket === 'us';
  const isPsx = activeMarket === 'psx';
  const currency = isPsx ? '₨' : (isDollar ? '$' : '₹');
  const storageKey = isPsx ? 'trader_portfolio_psx' : (isDollar ? 'trader_portfolio_us' : 'trader_portfolio_in');
  const defaultCash = isDollar ? 100000 : 1000000;
  const locale = isPsx ? 'en-PK' : (isDollar ? 'en-US' : 'en-IN');

  const [data, setData] = useState<PortfolioData>(() => getPortfolioData(isInitialPsx ? 'psx' : (isInitialUS ? 'us' : 'in')));
  const [livePrices, setLivePrices] = useState<Record<string, number>>({});
  const [loadingPrices, setLoadingPrices] = useState(false);
  const isRemoteUpdateRef = React.useRef(false);

  // Sync with market tab changes
  const handleMarketChange = (newMarket: 'in' | 'us' | 'psx') => {
    setActiveMarket(newMarket);
    setData(getPortfolioData(newMarket));
  };

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(data));
    if (activeMarket === 'in') {
      localStorage.setItem('trader_portfolio', JSON.stringify(data));
    }
    // Prevent feedback loop if this change came from cloud onSnapshot
    if (isRemoteUpdateRef.current) {
      isRemoteUpdateRef.current = false;
      return;
    }
    // Sync to Cloud Firestore
    savePortfolioDocToCloud(storageKey, data);
  }, [data, storageKey, activeMarket]);

  // Subscribe to real-time Cloud Firestore updates
  useEffect(() => {
    const unsub = subscribePortfolioDoc(storageKey, (cloudData) => {
      if (cloudData && (cloudData.cash !== undefined || cloudData.positions)) {
        isRemoteUpdateRef.current = true;
        setData({
          cash: cloudData.cash ?? defaultCash,
          positions: cloudData.positions || [],
          history: cloudData.history || []
        });
      }
    });
    return () => unsub();
  }, [storageKey, defaultCash]);

  // Fetch prices for active positions
  useEffect(() => {
    if (data.positions.length === 0) return;
    
    let isMounted = true;
    const fetchPrices = async () => {
      setLoadingPrices(true);
      try {
        const symbols = data.positions.map(p => p.symbol);
        const prices = await safeFetchJson<Record<string, any>>('/api/quote', {
          method: 'POST',
          body: JSON.stringify({ symbols }),
          retries: 1,
          retryDelayMs: 500
        });
        if (isMounted) setLivePrices(prices);
      } catch (err: any) {
        // Silently skip background polling failures
        if (!err?.message?.includes('Failed to fetch') && err?.name !== 'TypeError') {
          console.warn('[Portfolio] Could not refresh live prices:', err?.message || err);
        }
      } finally {
        if (isMounted) setLoadingPrices(false);
      }
    };

    fetchPrices();
    const interval = setInterval(fetchPrices, 15000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [data.positions]);

  const [tradeForm, setTradeForm] = useState<{symbol: string, type: 'BUY'|'SELL', qty: string, price: string} | null>(null);

  const handleExecuteTrade = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tradeForm) return;

    const symbol = tradeForm.symbol.toUpperCase();
    const qty = parseFloat(tradeForm.qty);
    const price = parseFloat(tradeForm.price);
    
    if (!symbol || isNaN(qty) || isNaN(price) || qty <= 0 || price <= 0) {
      alert("Invalid trade details");
      return;
    }

    const tradeValue = qty * price;
    
    setData(prev => {
      const isBuy = tradeForm.type === 'BUY';
      
      // Check cash for buy
      if (isBuy && prev.cash < tradeValue) {
        alert(`Insufficient cash for this trade! Required: ${currency}${tradeValue.toLocaleString(locale, { maximumFractionDigits: 2 })} | Available: ${currency}${prev.cash.toLocaleString(locale, { maximumFractionDigits: 2 })}`);
        return prev;
      }

      // Check qty for sell
      const existingPos = prev.positions.find(p => p.symbol === symbol);
      if (!isBuy && (!existingPos || existingPos.qty < qty)) {
        alert(`Insufficient quantity to sell! You hold ${existingPos?.qty || 0} shares.`);
        return prev;
      }

      let newCash = prev.cash;
      let newPositions = [...prev.positions];

      if (isBuy) {
        newCash -= tradeValue;
        if (existingPos) {
          const totalQty = existingPos.qty + qty;
          const totalCost = (existingPos.qty * existingPos.avgPrice) + (qty * price);
          existingPos.qty = totalQty;
          existingPos.avgPrice = totalCost / totalQty;
        } else {
          newPositions.push({ symbol, qty, avgPrice: price });
        }
      } else {
        newCash += tradeValue;
        if (existingPos) {
          existingPos.qty -= qty;
          if (existingPos.qty === 0) {
            newPositions = newPositions.filter(p => p.symbol !== symbol);
          }
        }
      }

      const newHistory = [...prev.history, {
        id: Math.random().toString(36).substr(2, 9),
        symbol,
        type: tradeForm.type,
        qty,
        price,
        date: Date.now()
      }];

      setTradeForm(null);
      return { cash: newCash, positions: newPositions, history: newHistory };
    });
  };

  const totalInvested = data.positions.reduce((acc, p) => acc + (p.qty * p.avgPrice), 0);
  const totalCurrentValue = data.positions.reduce((acc, p) => acc + (p.qty * (livePrices[p.symbol] || p.avgPrice)), 0);
  const totalUnrealizedPnL = totalCurrentValue - totalInvested;
  const portfolioValue = data.cash + totalCurrentValue;

  return (
    <div className="flex-1 flex flex-col p-3 sm:p-4 md:p-6 overflow-y-auto pb-20 lg:pb-6">
      {tradeForm && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-[#1e222d] border border-[#2a2e39] rounded-lg p-6 w-full max-w-sm shrink-0 shadow-2xl relative animate-in zoom-in-95 duration-200">
            <button onClick={() => setTradeForm(null)} className="absolute top-4 right-4 text-[#848e9c] hover:text-white" aria-label="Close form"><X className="w-4 h-4" /></button>
            <h3 className="text-lg font-bold text-white mb-4">Execute Paper Trade</h3>
            <form onSubmit={handleExecuteTrade} className="flex flex-col gap-4">
              <div>
                <label className="block text-xs text-[#848e9c] uppercase font-bold mb-1">Action</label>
                <select 
                  value={tradeForm.type}
                  onChange={(e) => setTradeForm({...tradeForm, type: e.target.value as 'BUY'|'SELL'})}
                  className="w-full bg-[#131722] border border-[#2a2e39] rounded px-3 py-2 text-white focus:border-[#2962ff] focus:outline-none"
                >
                  <option value="BUY">BUY</option>
                  <option value="SELL">SELL</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#848e9c] uppercase font-bold mb-1">Symbol</label>
                <input 
                  type="text" 
                  value={tradeForm.symbol}
                  onChange={(e) => setTradeForm({...tradeForm, symbol: e.target.value.toUpperCase()})}
                  placeholder={isDollar ? "e.g. NVDA, AAPL, BTC-USD" : "e.g. RELIANCE.NS, TCS.NS"}
                  className="w-full bg-[#131722] border border-[#2a2e39] rounded px-3 py-2 text-white placeholder:text-[#848e9c]/50 focus:border-[#2962ff] focus:outline-none" 
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#848e9c] uppercase font-bold mb-1">Quantity</label>
                  <input 
                    type="number" 
                    value={tradeForm.qty}
                    onChange={(e) => setTradeForm({...tradeForm, qty: e.target.value})}
                    placeholder={isDollar ? "10" : "100"}
                    min="1"
                    className="w-full bg-[#131722] border border-[#2a2e39] rounded px-3 py-2 text-white placeholder:text-[#848e9c]/50 focus:border-[#2962ff] focus:outline-none font-mono" 
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#848e9c] uppercase font-bold mb-1">Price Limit ({currency})</label>
                  <input 
                    type="number" 
                    step="any"
                    value={tradeForm.price}
                    onChange={(e) => setTradeForm({...tradeForm, price: e.target.value})}
                    placeholder={isDollar ? "145.50" : "2500.50"}
                    min="0.01"
                    className="w-full bg-[#131722] border border-[#2a2e39] rounded px-3 py-2 text-white placeholder:text-[#848e9c]/50 focus:border-[#2962ff] focus:outline-none font-mono" 
                    required
                  />
                </div>
              </div>
              <div className="pt-2 mt-2 border-t border-[#2a2e39] flex items-center justify-between">
                 <span className="text-xs text-[#848e9c]">Total Value</span>
                 <span className="font-bold text-white font-mono">{currency}{((parseFloat(tradeForm.qty)||0) * (parseFloat(tradeForm.price)||0)).toLocaleString(locale, { maximumFractionDigits: 2 })}</span>
              </div>
              <button 
                type="submit"
                className={cn(
                  "w-full py-2.5 rounded font-bold uppercase tracking-wider transition-colors shadow-lg mt-2", 
                  tradeForm.type === 'BUY' ? "bg-[#00ff9d] text-black hover:bg-[#00ff9d]/80" : "bg-[#f44336] text-white hover:bg-[#f44336]/80"
                )}
              >
                {tradeForm.type} NOW
              </button>
            </form>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 sm:mb-6 gap-3">
        <div>
          <div className="flex items-center gap-2 mb-0.5">
            <h2 className="text-lg sm:text-xl font-bold text-white">Paper Trading Portfolio</h2>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#2962ff]/20 text-[#2962ff] font-bold border border-[#2962ff]/30">
              {currency} {isPsx ? 'PKR' : (isDollar ? 'USD' : 'INR')}
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#00ff9d]/15 text-[#00ff9d] font-bold border border-[#00ff9d]/30 flex items-center gap-1" title="Real-time Cloud Database Storage">
              <CloudCheck className="w-3 h-3 text-[#00ff9d]" /> DB Synced
            </span>
          </div>
          <p className="text-xs text-[#848e9c]">Practice trading strategies with simulated capital.</p>
        </div>

        {/* Market Switcher & Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-[#131722] p-0.5 rounded-lg border border-[#2a2e39]">
            <button
              onClick={() => handleMarketChange('in')}
              className={cn(
                "px-2.5 py-1 text-xs font-bold rounded transition-colors flex items-center gap-1",
                activeMarket === 'in' ? "bg-[#2962ff] text-white shadow" : "text-[#848e9c] hover:text-white"
              )}
            >
              <span>🇮🇳 India (₹)</span>
            </button>
            <button
              onClick={() => handleMarketChange('us')}
              className={cn(
                "px-2.5 py-1 text-xs font-bold rounded transition-colors flex items-center gap-1",
                activeMarket === 'us' ? "bg-[#2962ff] text-white shadow" : "text-[#848e9c] hover:text-white"
              )}
            >
              <span>🇺🇸 US & Crypto ($)</span>
            </button>
            {psxVisible && (
              <button
                onClick={() => handleMarketChange('psx')}
                className={cn(
                  "px-2.5 py-1 text-xs font-bold rounded transition-colors flex items-center gap-1",
                  activeMarket === 'psx' ? "bg-[#00a859] text-white shadow font-bold" : "text-[#848e9c] hover:text-white"
                )}
              >
                <span>🇵🇰 Pakistan (₨)</span>
              </button>
            )}
          </div>

          <button 
            onClick={() => setTradeForm({ symbol: '', type: 'BUY', qty: '', price: '' })}
            className="text-[10px] sm:text-xs uppercase font-bold text-white bg-[#2962ff] px-3 py-1.5 rounded hover:bg-[#3d7eff] transition flex items-center gap-1 shadow"
          >
            <Plus className="w-3.5 h-3.5" /> New Trade
          </button>
          <button 
            onClick={() => {
              if (confirm(`Are you sure you want to reset your ${isDollar ? 'US & Crypto' : 'Indian'} portfolio to default ${currency}${defaultCash.toLocaleString(locale)}? All history will be lost.`)) {
                setData({ cash: defaultCash, positions: [], history: [] });
              }
            }}
            className="text-[10px] sm:text-xs uppercase font-bold text-[#f44336] bg-[#f44336]/10 px-3 py-1.5 rounded hover:bg-[#f44336]/20 transition"
          >
            Reset Account
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-4 mb-6 sm:mb-8">
        <div className="bg-[#1e222d] border border-[#2a2e39] rounded-lg p-3 sm:p-4">
          <div className="text-[9px] sm:text-[10px] text-[#848e9c] font-bold uppercase mb-1">Total Value</div>
          <div className="text-base sm:text-2xl font-bold font-mono text-white truncate">
            {currency}{portfolioValue.toLocaleString(locale, { maximumFractionDigits: isDollar ? 2 : 0 })}
          </div>
        </div>
        <div className="bg-[#1e222d] border border-[#2a2e39] rounded-lg p-3 sm:p-4">
          <div className="text-[9px] sm:text-[10px] text-[#848e9c] font-bold uppercase mb-1">Available Cash</div>
          <div className="text-base sm:text-2xl font-bold font-mono text-white truncate">
            {currency}{data.cash.toLocaleString(locale, { maximumFractionDigits: isDollar ? 2 : 0 })}
          </div>
        </div>
        <div className="bg-[#1e222d] border border-[#2a2e39] rounded-lg p-3 sm:p-4">
          <div className="text-[9px] sm:text-[10px] text-[#848e9c] font-bold uppercase mb-1">Invested Value</div>
          <div className="text-base sm:text-2xl font-bold font-mono text-white truncate">
            {currency}{totalInvested.toLocaleString(locale, { maximumFractionDigits: isDollar ? 2 : 0 })}
          </div>
        </div>
        <div className="bg-[#1e222d] border border-[#2a2e39] rounded-lg p-3 sm:p-4">
          <div className="text-[9px] sm:text-[10px] text-[#848e9c] font-bold uppercase mb-1">Unrealized P&L</div>
          <div className={cn("text-base sm:text-2xl font-bold font-mono truncate", totalUnrealizedPnL >= 0 ? "text-[#00ff9d]" : "text-[#f44336]")}>
            {totalUnrealizedPnL >= 0 ? '+' : ''}{currency}{totalUnrealizedPnL.toLocaleString(locale, { maximumFractionDigits: isDollar ? 2 : 0 })}
          </div>
        </div>
      </div>

      <h3 className="text-xs sm:text-sm font-bold text-white uppercase mb-3">Active Positions ({data.positions.length})</h3>
      
      {/* Mobile Positions Card View */}
      <div className="sm:hidden space-y-2.5 mb-6">
        {data.positions.length === 0 ? (
          <div className="p-4 bg-[#1e222d] border border-[#2a2e39] rounded-lg text-center text-xs text-[#848e9c]">
            No active positions. View a chart to start paper trading.
          </div>
        ) : (
          data.positions.map(p => {
            const posCurr = isDollarSymbol(p.symbol) ? '$' : currency;
            const ltp = livePrices[p.symbol] || p.avgPrice;
            const invested = p.qty * p.avgPrice;
            const current = p.qty * ltp;
            const pnl = current - invested;
            const pnlPct = invested > 0 ? (pnl / invested) * 100 : 0;

            return (
              <div key={p.symbol} className="bg-[#1e222d] border border-[#2a2e39] rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white text-sm">{p.symbol}</span>
                  <span className={cn("font-mono font-bold text-xs px-2 py-0.5 rounded", pnl >= 0 ? "bg-[#00ff9d]/15 text-[#00ff9d]" : "bg-[#f44336]/15 text-[#f44336]")}>
                    {pnl >= 0 ? '+' : ''}{pnlPct.toFixed(2)}%
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-[#2a2e39]/60">
                  <div>
                    <span className="text-[10px] text-[#848e9c] block">Qty & Avg</span>
                    <span className="font-mono text-white">{p.qty} @ {posCurr}{p.avgPrice.toFixed(2)}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-[#848e9c] block">LTP</span>
                    <span className="font-mono text-white font-bold">{posCurr}{ltp.toFixed(2)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#848e9c] block">Invested</span>
                    <span className="font-mono text-[#b2b5be]">{posCurr}{invested.toFixed(2)}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-[#848e9c] block">P&L</span>
                    <span className={cn("font-mono font-bold", pnl >= 0 ? "text-[#00ff9d]" : "text-[#f44336]")}>
                      {pnl >= 0 ? '+' : ''}{posCurr}{pnl.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Positions Table */}
      <div className="hidden sm:block bg-[#1e222d] border border-[#2a2e39] rounded-lg overflow-x-auto mb-8">
        <table className="w-full text-left text-sm min-w-[600px]">
          <thead className="bg-[#131722] text-[#848e9c] text-xs uppercase tracking-wider">
            <tr>
              <th className="p-3 font-semibold">Symbol</th>
              <th className="p-3 font-semibold text-right">Qty</th>
              <th className="p-3 font-semibold text-right">Avg Price</th>
              <th className="p-3 font-semibold text-right">LTP</th>
              <th className="p-3 font-semibold text-right">Invested</th>
              <th className="p-3 font-semibold text-right">Current</th>
              <th className="p-3 font-semibold text-right">P&L</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#2a2e39]">
            {data.positions.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-6 text-center text-[#848e9c]">No active positions. View a chart to start paper trading.</td>
              </tr>
            ) : (
                data.positions.map(p => {
                    const posCurr = isDollarSymbol(p.symbol) ? '$' : currency;
                    const ltp = livePrices[p.symbol] || p.avgPrice;
                    const invested = p.qty * p.avgPrice;
                    const current = p.qty * ltp;
                    const pnl = current - invested;
                    const pnlPct = invested > 0 ? (pnl / invested) * 100 : 0;

                    return (
                        <tr key={p.symbol} className="hover:bg-[#2a2e39]/50 transition-colors">
                            <td className="p-3 font-bold text-white">{p.symbol}</td>
                            <td className="p-3 font-mono text-right text-[#b2b5be]">{p.qty}</td>
                            <td className="p-3 font-mono text-right text-[#b2b5be]">{posCurr}{p.avgPrice.toFixed(2)}</td>
                            <td className="p-3 font-mono text-right text-white">{posCurr}{ltp.toFixed(2)}</td>
                            <td className="p-3 font-mono text-right text-[#b2b5be]">{posCurr}{invested.toFixed(2)}</td>
                            <td className="p-3 font-mono text-right text-white">{posCurr}{current.toFixed(2)}</td>
                            <td className={cn("p-3 font-mono text-right font-bold", pnl >= 0 ? "text-[#00ff9d]" : "text-[#f44336]")}>
                                {pnl >= 0 ? '+' : ''}{posCurr}{pnl.toFixed(2)} ({pnlPct.toFixed(2)}%)
                            </td>
                        </tr>
                    );
                })
            )}
          </tbody>
        </table>
      </div>

      <h3 className="text-xs sm:text-sm font-bold text-white uppercase mb-3">Trade History</h3>
      <div className="bg-[#1e222d] border border-[#2a2e39] rounded-lg overflow-x-auto">
        <table className="w-full text-left text-sm min-w-[500px]">
          <thead className="bg-[#131722] text-[#848e9c] text-xs uppercase tracking-wider">
            <tr>
              <th className="p-3 font-semibold">Date</th>
              <th className="p-3 font-semibold">Symbol</th>
              <th className="p-3 font-semibold">Type</th>
              <th className="p-3 font-semibold text-right">Qty</th>
              <th className="p-3 font-semibold text-right">Price</th>
              <th className="p-3 font-semibold text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#2a2e39]">
            {data.history.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-[#848e9c]">No trade history</td>
              </tr>
            ) : (
                [...data.history].sort((a,b) => b.date - a.date).map(t => {
                    const histCurr = isDollarSymbol(t.symbol) ? '$' : currency;
                    return (
                      <tr key={t.id} className="hover:bg-[#2a2e39]/50 transition-colors">
                          <td className="p-3 text-[#b2b5be] text-xs">{new Date(t.date).toLocaleDateString()}</td>
                          <td className="p-3 font-bold text-white">{t.symbol}</td>
                          <td className={cn("p-3 font-bold text-xs", t.type === 'BUY' ? 'text-[#00ff9d]' : 'text-[#f44336]')}>{t.type}</td>
                          <td className="p-3 font-mono text-right text-[#b2b5be]">{t.qty}</td>
                          <td className="p-3 font-mono text-right text-[#b2b5be]">{histCurr}{t.price.toFixed(2)}</td>
                          <td className="p-3 font-mono text-right text-white">{histCurr}{(t.qty * t.price).toFixed(2)}</td>
                      </tr>
                    );
                })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
