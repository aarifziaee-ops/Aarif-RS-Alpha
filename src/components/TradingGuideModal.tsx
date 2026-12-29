import React, { useState } from 'react';
import { 
  Compass, 
  TrendingUp, 
  Search, 
  BarChart2, 
  DollarSign, 
  ShieldCheck, 
  ChevronRight, 
  CheckCircle2, 
  ArrowUpRight, 
  X, 
  BookOpen, 
  PlayCircle,
  HelpCircle,
  Layers,
  Sparkles,
  Zap,
  Target
} from 'lucide-react';
import { cn } from './StockTable';

interface TradingGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (view: 'scan' | 'sector_momentum' | 'backtest' | 'portfolio' | 'sector_picks') => void;
  onOpenFullGuide?: () => void;
}

export function TradingGuideModal({ isOpen, onClose, onNavigate, onOpenFullGuide }: TradingGuideModalProps) {
  const [activeStep, setActiveStep] = useState<number>(1);

  if (!isOpen) return null;

  const STEPS = [
    {
      step: 1,
      title: "1. Identify Leading Sectors (Top-Down Flow)",
      shortTitle: "Sector Leadership",
      icon: Compass,
      tag: "Step 1: Top-Down Market Analysis",
      color: "#00ff9d",
      content: (
        <div className="space-y-4 text-xs md:text-sm text-[#d1d4dc] leading-relaxed">
          <p>
            Professional institutional traders do not pick random stocks. Over <strong>70% of a stock's explosive movement is driven by its sector</strong>. The first step is identifying where smart money is aggressively rotating.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-[#131722] rounded-lg border border-[#2a2e39]">
            <div className="border-l-2 border-[#00ff9d] pl-3">
              <span className="font-bold text-[#00ff9d] text-xs uppercase block">Leading Quadrant (Green)</span>
              <span className="text-xs text-[#848e9c]">RS-Ratio &gt; 100 and RS-Momentum &gt; 100. These sectors are actively outperforming the Nifty 50 with accelerating momentum. <strong>Primary buying ground</strong>.</span>
            </div>
            <div className="border-l-2 border-[#2962ff] pl-3">
              <span className="font-bold text-[#2962ff] text-xs uppercase block">Improving Quadrant (Blue)</span>
              <span className="text-xs text-[#848e9c]">RS-Ratio &lt; 100 but RS-Momentum &gt; 100. Beaten-down sectors turning up with sudden institutional accumulation. <strong>Early turnaround opportunities</strong>.</span>
            </div>
          </div>
          <div className="bg-[#1e222d] p-3 rounded border border-[#2a2e39] flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-[#ffaa00] shrink-0 mt-0.5" />
            <div className="text-xs">
              <strong className="text-white block mb-0.5">Pro Tip:</strong>
              Open the <strong>Sector Momentum</strong> tab, check the <strong>Leading Quadrant</strong> and the <strong>Top Leader Outperformance %</strong>. Click the <span className="bg-[#00ff9d]/20 text-[#00ff9d] px-1.5 py-0.5 rounded font-mono font-bold">Scan</span> button right on the leading sector card (e.g., Nifty Realty or Nifty IT) to immediately load its constituent stocks!
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => { onClose(); onNavigate('sector_picks'); }}
              className="w-full sm:w-auto px-4 py-2 bg-gradient-to-r from-[#00ff9d] to-[#00b0ff] text-black font-extrabold text-xs rounded flex items-center justify-center gap-1.5 transition-all shadow-md hover:opacity-90 active:scale-95"
            >
              <Zap className="w-4 h-4 text-black" />
              <span>⚡ Direct Sector & Profit Stock Picks (1-Click)</span>
            </button>
            <button
              onClick={() => { onClose(); onNavigate('sector_momentum'); }}
              className="w-full sm:w-auto px-4 py-2 bg-[#1e222d] hover:bg-[#2a2e39] text-white border border-[#2a2e39] font-bold text-xs rounded flex items-center justify-center gap-1.5 transition-all"
            >
              <span>Open Sector Momentum (RRG)</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )
    },
    {
      step: 2,
      title: "2. Scan for High-Probability Breakout Setups",
      shortTitle: "Scan Breakouts",
      icon: Search,
      tag: "Step 2: Stock Stock Selection",
      color: "#2962ff",
      content: (
        <div className="space-y-4 text-xs md:text-sm text-[#d1d4dc] leading-relaxed">
          <p>
            Once you load the leading sector's constituent stocks, filter them using one of our verified mathematical breakout strategies:
          </p>
          <div className="space-y-2">
            <div className="p-2.5 bg-[#131722] rounded border border-[#f59e0b]/40 bg-[#f59e0b]/5">
              <strong className="text-[#fbbf24] text-xs block mb-0.5">🌟 Multi-Year / All-Time High (ATH) Breakout - #1 Positional Setup</strong>
              <span className="text-xs text-[#848e9c]">Stock shatters 52-week or multi-year resistance on 2x+ institutional volume. With 100% of historical overhead supply cleared, institutional markup fuels prolonged multi-bagger trends (100% to 300%+).</span>
            </div>
            <div className="p-2.5 bg-[#131722] rounded border border-[#2a2e39]">
              <strong className="text-white text-xs block mb-0.5">🚀 Episodic Pivot (EP) - Catalyst Volume Explosion</strong>
              <span className="text-xs text-[#848e9c]">Earnings / catalyst gap + explosive 2x-5x volume surge. Institutional accumulation with tight stops below the gap day low.</span>
            </div>
            <div className="p-2.5 bg-[#131722] rounded border border-[#3b82f6]/40 bg-[#3b82f6]/5">
              <strong className="text-[#38bdf8] text-xs block mb-0.5">💎 Tom Dorsey RS Multi-Bagger - Dorsey Wright P&amp;F Breakout</strong>
              <span className="text-xs text-[#848e9c]">Tom Dorsey's systematic Relative Strength model: Stock's RS Line is above its 123-day EMA and punches a Point &amp; Figure Double Top Buy signal in a rising Column of X while trading above 50 &amp; 200 EMA. This institutional momentum generates 2x-5x multi-bagger runners.</span>
            </div>
            <div className="p-2.5 bg-[#131722] rounded border border-[#f43f5e]/40 bg-[#f43f5e]/5">
              <strong className="text-[#fb7185] text-xs block mb-0.5">🌱 IPO / Fresh Base Breakout - First Stage Institutional Markup</strong>
              <span className="text-xs text-[#848e9c]">High-growth fresh listing clearing its initial 10-25 week consolidation base (15-35% depth) on massive volume. No historical trapped sellers overhead.</span>
            </div>
            <div className="p-2.5 bg-[#131722] rounded border border-[#8b5cf6]/40 bg-[#8b5cf6]/5">
              <strong className="text-[#a78bfa] text-xs block mb-0.5">📦 Nicolas Darvas Box Breakout - Step-Ladder Accumulation</strong>
              <span className="text-xs text-[#848e9c]">Adapted for Indian high-growth midcaps: Stock establishes a 6-22% tight consolidation box, shaking out weak hands, then rockets through the box ceiling on heavy institutional delivery.</span>
            </div>
            <div className="p-2.5 bg-[#131722] rounded border border-[#06b6d4]/40 bg-[#06b6d4]/5">
              <strong className="text-[#22d3ee] text-xs block mb-0.5">☀️ RS Blue Sky Leader - New RS High Ahead of Price</strong>
              <span className="text-xs text-[#848e9c]">William O'Neil &amp; Mark Minervini's #1 multi-bagger footprint: The stock's Relative Strength line makes a brand new 52-week high BEFORE the stock price itself breaks out of its base. Signals heavy institutional stealth accumulation.</span>
            </div>
            <div className="p-2.5 bg-[#131722] rounded border border-[#10b981]/40 bg-[#10b981]/5">
              <strong className="text-[#34d399] text-xs block mb-0.5">📈 50 EMA Golden Pullback - Super-Trend Low-Risk Reversal</strong>
              <span className="text-xs text-[#848e9c]">Leading stocks in rising super-trends (20 &gt; 50 &gt; 200 EMA) test their rising 50 EMA on drying volume (VDU), printing a green reversal candle with tight 3-4% risk.</span>
            </div>
            <div className="p-2.5 bg-[#131722] rounded border border-[#2a2e39]">
              <strong className="text-white text-xs block mb-0.5">⚡ Oliver Kell 10/20 EMA Crossback - US Champion Setup</strong>
              <span className="text-xs text-[#848e9c]">Price crosses back above the rising 10 &amp; 20 EMA after a pullback, providing high-precision momentum entries with 2-4% risk.</span>
            </div>
            <div className="p-2.5 bg-[#131722] rounded border border-[#2a2e39]">
              <strong className="text-white text-xs block mb-0.5">🎯 Minervini Volatility Contraction Pattern (VCP)</strong>
              <span className="text-xs text-[#848e9c]">Progressive volatility dry-up (contractions 15% -&gt; 8% -&gt; 3%) forming a cheat entry pivot on volume expansion.</span>
            </div>
            <div className="p-2.5 bg-[#131722] rounded border border-[#2a2e39]">
              <strong className="text-white text-xs block mb-0.5">🛡️ Inside Bar Contraction - Highest Win Rate (68%)</strong>
              <span className="text-xs text-[#848e9c]">Ultra low-risk swing setup. Range is inside previous bar, allowing a very tight stop loss (1-3% risk) with high reward-to-risk (3:1 to 5:1).</span>
            </div>
          </div>
          <button
            onClick={() => { onClose(); onNavigate('scan'); }}
            className="w-full sm:w-auto px-4 py-2 bg-[#2962ff] hover:bg-[#3d7eff] text-white font-bold text-xs rounded flex items-center justify-center gap-1.5 transition-all shadow-md"
          >
            <span>Go to Scanner</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>
      )
    },
    {
      step: 3,
      title: "3. Backtest the Setup on Historical Data",
      shortTitle: "Historical Backtest",
      icon: BarChart2,
      tag: "Step 3: Verification & Edge",
      color: "#ffaa00",
      content: (
        <div className="space-y-4 text-xs md:text-sm text-[#d1d4dc] leading-relaxed">
          <p>
            <strong>Never buy blindly without checking the historical edge!</strong> Use our browser-based Backtesting Engine to test how that strategy performed on the chosen stock over the past 1, 3, or 5 years.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 bg-[#131722] rounded border border-[#2a2e39] text-center">
            <div className="p-2 bg-[#1e222d] rounded">
              <span className="text-[10px] text-[#848e9c] uppercase block">Win Rate</span>
              <span className="text-base font-bold font-mono text-[#00ff9d]">&gt; 45-60%</span>
              <span className="text-[10px] text-[#848e9c] block">Desired threshold</span>
            </div>
            <div className="p-2 bg-[#1e222d] rounded">
              <span className="text-[10px] text-[#848e9c] uppercase block">Max Drawdown</span>
              <span className="text-base font-bold font-mono text-[#ffaa00]">&lt; 15-20%</span>
              <span className="text-[10px] text-[#848e9c] block">Capital protection</span>
            </div>
            <div className="p-2 bg-[#1e222d] rounded">
              <span className="text-[10px] text-[#848e9c] uppercase block">Profit Factor</span>
              <span className="text-base font-bold font-mono text-white">&gt; 1.5 - 2.0+</span>
              <span className="text-[10px] text-[#848e9c] block">Gross win vs loss</span>
            </div>
          </div>
          <p className="text-xs text-[#848e9c]">
            Inside the Backtesting tab, click <strong>"Compare All Strategies"</strong> to see a side-by-side leaderboard ranking which strategy generates the highest return and lowest drawdown on your stock!
          </p>
          <button
            onClick={() => { onClose(); onNavigate('backtest'); }}
            className="w-full sm:w-auto px-4 py-2 bg-[#ffaa00] hover:bg-[#ffb733] text-black font-bold text-xs rounded flex items-center justify-center gap-1.5 transition-all shadow-md"
          >
            <span>Open Backtesting Engine</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>
      )
    },
    {
      step: 4,
      title: "4. Execute Buy Orders & Risk Management",
      shortTitle: "Execute & Manage",
      icon: DollarSign,
      tag: "Step 4: Execution & Position Sizing",
      color: "#00e676",
      content: (
        <div className="space-y-4 text-xs md:text-sm text-[#d1d4dc] leading-relaxed">
          <p>
            When a stock passes both Sector Momentum, Strategy Breakout, and Backtest validation, it's time to execute:
          </p>
          <div className="space-y-2.5">
            <div className="flex items-start gap-3 p-2.5 bg-[#131722] rounded border border-[#2a2e39]">
              <div className="w-6 h-6 rounded-full bg-[#00ff9d]/20 text-[#00ff9d] flex items-center justify-center text-xs font-bold shrink-0">1</div>
              <div>
                <strong className="text-white text-xs block">Click "+ Buy" on the Table or Chart</strong>
                <span className="text-xs text-[#848e9c]">Opens the order ticket pre-filled with the latest price and symbol.</span>
              </div>
            </div>
            <div className="flex items-start gap-3 p-2.5 bg-[#131722] rounded border border-[#2a2e39]">
              <div className="w-6 h-6 rounded-full bg-[#2962ff]/20 text-[#2962ff] flex items-center justify-center text-xs font-bold shrink-0">2</div>
              <div>
                <strong className="text-white text-xs block">Position Sizing Rule: Max 10% per Stock</strong>
                <span className="text-xs text-[#848e9c]">Never put all your capital in one basket. Allocate 5% to 10% of your total portfolio per trade (10-20 position portfolio).</span>
              </div>
            </div>
            <div className="flex items-start gap-3 p-2.5 bg-[#131722] rounded border border-[#2a2e39]">
              <div className="w-6 h-6 rounded-full bg-[#f44336]/20 text-[#f44336] flex items-center justify-center text-xs font-bold shrink-0">3</div>
              <div>
                <strong className="text-white text-xs block">Set Stop Loss at 5-7% or Previous Swing Low</strong>
                <span className="text-xs text-[#848e9c]">Exit immediately if the stock drops 5-7% or closes below the 50 EMA. Keep losses small so 1 big winner pays for 3-4 small losses!</span>
              </div>
            </div>
            <div className="flex items-start gap-3 p-2.5 bg-[#131722] rounded border border-[#2a2e39]">
              <div className="w-6 h-6 rounded-full bg-[#ffaa00]/20 text-[#ffaa00] flex items-center justify-center text-xs font-bold shrink-0">4</div>
              <div>
                <strong className="text-white text-xs block">Monitor Live P&L in the Portfolio Tab</strong>
                <span className="text-xs text-[#848e9c]">Live 15-second price updates track unrealized profit/loss and portfolio equity.</span>
              </div>
            </div>
          </div>
          <button
            onClick={() => { onClose(); onNavigate('portfolio'); }}
            className="w-full sm:w-auto px-4 py-2 bg-[#2962ff] hover:bg-[#3d7eff] text-white font-bold text-xs rounded flex items-center justify-center gap-1.5 transition-all shadow-md"
          >
            <span>View Portfolio</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>
      )
    }
  ];

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-2 sm:p-6 bg-black/80 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
      <div className="bg-[#171b26] border border-[#2a2e39] rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="p-4 md:p-5 border-b border-[#2a2e39] bg-[#1e222d] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#2962ff]/20 text-[#2962ff] flex items-center justify-center border border-[#2962ff]/40">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base md:text-lg font-bold text-white flex items-center gap-2">
                Trading Playbook & Practical Guide
                <span className="text-[10px] px-2 py-0.5 rounded bg-[#00ff9d]/20 text-[#00ff9d] border border-[#00ff9d]/30 uppercase font-mono">Workflow</span>
              </h2>
              <p className="text-xs text-[#848e9c]">How to use Sector Momentum, scan winning breakouts, backtest, and buy stocks</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenFullGuide && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullGuide();
                }}
                className="px-2.5 py-1.5 rounded bg-[#131722] hover:bg-[#2a2e39] border border-[#00ff9d]/40 text-[#00ff9d] text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Full App Manual</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button 
              onClick={onClose}
              className="text-[#848e9c] hover:text-white p-2 rounded hover:bg-[#2a2e39] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Step Navigation Bar */}
        <div className="flex border-b border-[#2a2e39] bg-[#131722] overflow-x-auto scrollbar-hide shrink-0">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const isActive = activeStep === s.step;
            return (
              <button
                key={s.step}
                onClick={() => setActiveStep(s.step)}
                className={cn(
                  "flex items-center gap-2 px-4 py-3 text-xs font-bold transition-all border-b-2 whitespace-nowrap",
                  isActive 
                    ? "border-[#00ff9d] text-white bg-[#1e222d]" 
                    : "border-transparent text-[#848e9c] hover:text-[#d1d4dc] hover:bg-[#1e222d]/50"
                )}
              >
                <div 
                  className={cn(
                    "w-5 h-5 rounded-full flex items-center justify-center text-[10px]",
                    isActive ? "bg-[#00ff9d] text-black font-black" : "bg-[#2a2e39] text-[#848e9c]"
                  )}
                >
                  {s.step}
                </div>
                <span>{s.shortTitle}</span>
              </button>
            );
          })}
        </div>

        {/* Body Content */}
        <div className="p-5 md:p-6 overflow-y-auto flex-1">
          {STEPS.find(s => s.step === activeStep)?.content}
        </div>

        {/* Footer with Step Controls */}
        <div className="p-4 border-t border-[#2a2e39] bg-[#1e222d] flex items-center justify-between">
          <button
            onClick={() => setActiveStep(Math.max(1, activeStep - 1))}
            disabled={activeStep === 1}
            className="px-4 py-2 rounded text-xs font-semibold bg-[#131722] text-[#848e9c] hover:text-white disabled:opacity-40 disabled:hover:text-[#848e9c] border border-[#2a2e39] transition-colors"
          >
            Previous Step
          </button>

          <div className="flex items-center gap-1">
            {STEPS.map(s => (
              <div 
                key={s.step}
                onClick={() => setActiveStep(s.step)}
                className={cn(
                  "w-2.5 h-2.5 rounded-full cursor-pointer transition-all",
                  activeStep === s.step ? "bg-[#00ff9d] w-5" : "bg-[#2a2e39] hover:bg-[#848e9c]"
                )}
              />
            ))}
          </div>

          {activeStep < 4 ? (
            <button
              onClick={() => setActiveStep(Math.min(4, activeStep + 1))}
              className="px-4 py-2 rounded text-xs font-bold bg-[#2962ff] hover:bg-[#3d7eff] text-white flex items-center gap-1.5 transition-all shadow-md"
            >
              <span>Next Step</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={onClose}
              className="px-4 py-2 rounded text-xs font-bold bg-[#00ff9d] hover:bg-[#00e68d] text-black transition-all shadow-md"
            >
              Got It, Let's Trade!
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
