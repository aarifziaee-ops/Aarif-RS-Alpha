import React, { useState, useEffect } from 'react';
import { X, DollarSign, ArrowUpRight, TrendingUp, ShieldAlert, CheckCircle2, AlertCircle } from 'lucide-react';
import { cn } from './StockTable';
import { PortfolioData } from './Portfolio';
import { isDollarSymbol } from '../lib/types';
import { savePortfolioDocToCloud, subscribePortfolioDoc } from '../lib/firebase';

interface TradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  symbol: string;
  initialPrice?: number;
  onSuccess?: (details: { symbol: string; qty: number; price: number; type: 'BUY' | 'SELL' }) => void;
  onNavigatePortfolio?: () => void;
}

const loadPortfolioBySymbol = (sym: string): PortfolioData => {
  const isPsx = sym?.toUpperCase().endsWith('.KA');
  const isDollar = !isPsx && isDollarSymbol(sym);
  const key = isPsx ? 'trader_portfolio_psx' : (isDollar ? 'trader_portfolio_us' : 'trader_portfolio_in');
  const defaultCash = isDollar ? 100000 : 1000000;
  try {
    const saved = localStorage.getItem(key);
    if (saved) return JSON.parse(saved);
    if (!isDollar && !isPsx) {
      const legacy = localStorage.getItem('trader_portfolio');
      if (legacy) return JSON.parse(legacy);
    }
  } catch {}
  return { cash: defaultCash, positions: [], history: [] };
};

export function TradeModal({
  isOpen,
  onClose,
  symbol,
  initialPrice,
  onSuccess,
  onNavigatePortfolio
}: TradeModalProps) {
  const [type, setType] = useState<'BUY' | 'SELL'>('BUY');
  const [price, setPrice] = useState<string>(initialPrice ? initialPrice.toFixed(2) : '');
  const [qty, setQty] = useState<string>('10');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const isPsx = symbol?.toUpperCase().endsWith('.KA');
  const isUSOrCrypto = !isPsx && isDollarSymbol(symbol);
  const currency = isPsx ? '₨' : (isUSOrCrypto ? '$' : '₹');
  const storageKey = isPsx ? 'trader_portfolio_psx' : (isUSOrCrypto ? 'trader_portfolio_us' : 'trader_portfolio_in');

  // Load current portfolio cash and position
  const [portfolio, setPortfolio] = useState<PortfolioData>(() => loadPortfolioBySymbol(symbol));

  useEffect(() => {
    if (isOpen) {
      setPortfolio(loadPortfolioBySymbol(symbol));
      const unsub = subscribePortfolioDoc(storageKey, (cloudData) => {
        if (cloudData && (cloudData.cash !== undefined || cloudData.positions)) {
          setPortfolio({
            cash: cloudData.cash ?? (isPsx ? 1000000 : isUSOrCrypto ? 100000 : 1000000),
            positions: cloudData.positions || [],
            history: cloudData.history || []
          });
        }
      });
      if (initialPrice) setPrice(initialPrice.toFixed(2));
      setError(null);
      setSuccessMsg(null);
      return () => unsub();
    }
  }, [isOpen, initialPrice, symbol, storageKey, isPsx, isUSOrCrypto]);

  if (!isOpen) return null;

  const currentPriceNum = parseFloat(price) || 0;
  const qtyNum = parseFloat(qty) || 0;
  const totalCost = currentPriceNum * qtyNum;
  const existingPosition = portfolio.positions.find(p => p.symbol === symbol.toUpperCase());

  // Quick allocation buttons (5%, 10%, 25%, 50%, 100% of available cash)
  const handleQuickAllocation = (pct: number) => {
    if (currentPriceNum <= 0) return;
    if (type === 'BUY') {
      const targetAmount = portfolio.cash * (pct / 100);
      const calculatedQty = Math.max(1, Math.floor(targetAmount / currentPriceNum));
      setQty(calculatedQty.toString());
    } else {
      if (existingPosition) {
        const calculatedQty = Math.max(1, Math.floor(existingPosition.qty * (pct / 100)));
        setQty(calculatedQty.toString());
      }
    }
  };

  const handleExecute = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanSymbol = symbol.trim().toUpperCase();
    if (!cleanSymbol || isNaN(qtyNum) || isNaN(currentPriceNum) || qtyNum <= 0 || currentPriceNum <= 0) {
      setError('Please provide a valid quantity and price');
      return;
    }

    if (type === 'BUY' && portfolio.cash < totalCost) {
      setError(`Insufficient cash! Required: ${currency}${Math.round(totalCost).toLocaleString()} | Available: ${currency}${Math.round(portfolio.cash).toLocaleString()}`);
      return;
    }

    if (type === 'SELL' && (!existingPosition || existingPosition.qty < qtyNum)) {
      setError(`Insufficient shares to sell! You own ${existingPosition?.qty || 0} shares.`);
      return;
    }

    // Update portfolio state
    let newCash = portfolio.cash;
    let newPositions = [...portfolio.positions];

    if (type === 'BUY') {
      newCash -= totalCost;
      const existingIdx = newPositions.findIndex(p => p.symbol === cleanSymbol);
      if (existingIdx !== -1) {
        const currentPos = newPositions[existingIdx];
        const newTotalQty = currentPos.qty + qtyNum;
        const newAvgPrice = ((currentPos.qty * currentPos.avgPrice) + (qtyNum * currentPriceNum)) / newTotalQty;
        newPositions[existingIdx] = { symbol: cleanSymbol, qty: newTotalQty, avgPrice: newAvgPrice };
      } else {
        newPositions.push({ symbol: cleanSymbol, qty: qtyNum, avgPrice: currentPriceNum });
      }
    } else {
      newCash += totalCost;
      const existingIdx = newPositions.findIndex(p => p.symbol === cleanSymbol);
      if (existingIdx !== -1) {
        const currentPos = newPositions[existingIdx];
        const remaining = currentPos.qty - qtyNum;
        if (remaining <= 0) {
          newPositions = newPositions.filter(p => p.symbol !== cleanSymbol);
        } else {
          newPositions[existingIdx] = { ...currentPos, qty: remaining };
        }
      }
    }

    const newHistory = [
      ...portfolio.history,
      {
        id: Math.random().toString(36).substr(2, 9),
        symbol: cleanSymbol,
        type,
        qty: qtyNum,
        price: currentPriceNum,
        date: Date.now()
      }
    ];

    const updatedPortfolio: PortfolioData = {
      cash: newCash,
      positions: newPositions,
      history: newHistory
    };

    localStorage.setItem(storageKey, JSON.stringify(updatedPortfolio));
    if (!isUSOrCrypto && !isPsx) {
      localStorage.setItem('trader_portfolio', JSON.stringify(updatedPortfolio));
    }
    savePortfolioDocToCloud(storageKey, updatedPortfolio);
    setPortfolio(updatedPortfolio);

    setSuccessMsg(`Order Executed! ${type === 'BUY' ? 'Bought' : 'Sold'} ${qtyNum} shares of ${cleanSymbol} at ${currency}${currentPriceNum.toFixed(2)}.`);
    onSuccess?.({ symbol: cleanSymbol, qty: qtyNum, price: currentPriceNum, type });
  };

  const stopLossPrice = currentPriceNum > 0 ? (currentPriceNum * 0.93).toFixed(2) : '0.00';
  const targetPrice = currentPriceNum > 0 ? (currentPriceNum * 1.15).toFixed(2) : '0.00';

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto">
      <div className="bg-[#171b26] border border-[#2a2e39] rounded-xl w-full max-w-md shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Modal Header */}
        <div className="p-4 border-b border-[#2a2e39] bg-[#1e222d] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#00ff9d]/20 text-[#00ff9d] flex items-center justify-center border border-[#00ff9d]/30 font-bold">
              <DollarSign className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                Execute Order: <span className="font-mono text-[#00ff9d]">{symbol}</span>
              </h3>
              <span className="text-[11px] text-[#848e9c]">Paper Trading Portfolio</span>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="text-[#848e9c] hover:text-white p-1.5 rounded hover:bg-[#2a2e39] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Success View */}
        {successMsg ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-[#00ff9d]/20 text-[#00ff9d] flex items-center justify-center mx-auto border border-[#00ff9d]/30">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-base font-bold text-white mb-1">Trade Confirmed</h4>
              <p className="text-xs text-[#00ff9d] font-mono">{successMsg}</p>
            </div>
            <div className="p-3 bg-[#131722] rounded border border-[#2a2e39] text-xs space-y-1">
              <div className="flex justify-between text-[#848e9c]">
                <span>Remaining Cash:</span>
                <span className="font-mono text-white">{currency}{Math.round(portfolio.cash).toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-[#848e9c]">
                <span>Total Positions:</span>
                <span className="font-mono text-white">{portfolio.positions.length}</span>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={onClose}
                className="flex-1 py-2 bg-[#1e222d] hover:bg-[#2a2e39] text-white rounded text-xs font-semibold"
              >
                Done
              </button>
              {onNavigatePortfolio && (
                <button
                  onClick={() => { onClose(); onNavigatePortfolio(); }}
                  className="flex-1 py-2 bg-[#2962ff] hover:bg-[#3d7eff] text-white rounded text-xs font-bold flex items-center justify-center gap-1"
                >
                  <span>Go to Portfolio</span>
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleExecute} className="p-5 space-y-4">
            {/* Buy / Sell Tabs */}
            <div className="flex bg-[#131722] p-1 rounded-lg border border-[#2a2e39]">
              <button
                type="button"
                onClick={() => setType('BUY')}
                className={cn(
                  "flex-1 py-2 text-xs font-bold rounded transition-colors uppercase tracking-wider",
                  type === 'BUY' ? "bg-[#00ff9d] text-black shadow-md" : "text-[#848e9c] hover:text-white"
                )}
              >
                BUY
              </button>
              <button
                type="button"
                onClick={() => setType('SELL')}
                className={cn(
                  "flex-1 py-2 text-xs font-bold rounded transition-colors uppercase tracking-wider",
                  type === 'SELL' ? "bg-[#f44336] text-white shadow-md" : "text-[#848e9c] hover:text-white"
                )}
              >
                SELL {existingPosition ? `(${existingPosition.qty})` : ''}
              </button>
            </div>

            {/* Error Message */}
            {error && (
              <div className="p-2.5 bg-[#f44336]/15 border border-[#f44336]/30 text-[#f44336] text-xs rounded flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Price & Qty Inputs */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] text-[#848e9c] block mb-1">Execution Price ({currency})</label>
                <input
                  type="number"
                  step="any"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full bg-[#131722] border border-[#2a2e39] focus:border-[#2962ff] text-white text-sm px-3 py-2 rounded font-mono font-bold focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[11px] text-[#848e9c] block mb-1">Quantity (Shares)</label>
                <input
                  type="number"
                  step="1"
                  min="1"
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="w-full bg-[#131722] border border-[#2a2e39] focus:border-[#2962ff] text-white text-sm px-3 py-2 rounded font-mono font-bold focus:outline-none"
                />
              </div>
            </div>

            {/* Quick Sizing Allocations */}
            <div>
              <div className="flex items-center justify-between text-[10px] text-[#848e9c] mb-1">
                <span>Quick Sizing (% Capital)</span>
                <span>Available Cash: {currency}{Math.round(portfolio.cash).toLocaleString()}</span>
              </div>
              <div className="flex gap-1.5">
                {[5, 10, 20, 50, 100].map(pct => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => handleQuickAllocation(pct)}
                    className="flex-1 py-1 text-[10px] font-mono font-semibold bg-[#1e222d] hover:bg-[#2a2e39] text-[#b2b5be] hover:text-white rounded border border-[#2a2e39] transition-colors"
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>

            {/* Order Summary Box */}
            <div className="p-3 bg-[#131722] rounded-lg border border-[#2a2e39] space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#848e9c]">Total Order Value:</span>
                <span className="font-mono font-bold text-white">{currency}{Math.round(totalCost).toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-[#848e9c]">Suggested Stop Loss (-7%):</span>
                <span className="font-mono text-[#f44336]">{currency}{stopLossPrice}</span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-[#848e9c]">Suggested Target (+15%):</span>
                <span className="font-mono text-[#00ff9d]">{currency}{targetPrice}</span>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              className={cn(
                "w-full py-2.5 rounded font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-lg",
                type === 'BUY'
                  ? "bg-[#00ff9d] hover:bg-[#00e68d] text-black shadow-[#00ff9d]/10"
                  : "bg-[#f44336] hover:bg-[#d32f2f] text-white shadow-[#f44336]/10"
              )}
            >
              <DollarSign className="w-4 h-4" />
              <span>Confirm {type} {qtyNum} {symbol}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
