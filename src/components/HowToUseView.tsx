import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart2,
  BookOpen,
  Briefcase,
  Compass,
  Crown,
  Download,
  FileText,
  HelpCircle,
  Layers,
  LineChart,
  Search,
  ShieldCheck,
  Smartphone,
  Star,
  Zap,
} from 'lucide-react';
import { cn } from './StockTable';

export type AppGuideTargetView =
  | 'scan'
  | 'top_buy'
  | 'sector_picks'
  | 'sector_momentum'
  | 'backtest'
  | 'portfolio'
  | 'analyze';

interface HowToUseViewProps {
  onNavigate: (view: AppGuideTargetView) => void;
  onOpenPlans: () => void;
  psxVisible?: boolean;
  whatsappNumber: string;
  supportEmail: string;
}

interface Chapter {
  id: string;
  number: string;
  title: string;
  shortTitle: string;
  summary: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
}

const CHAPTERS: Chapter[] = [
  {
    id: 'quickstart',
    number: '01',
    title: 'Quick Start: Daily 5-Minute Routine',
    shortTitle: 'Quick Start',
    summary: 'Exact step-by-step daily workflow from finding strong sectors to managing risk.',
    keywords: 'start workflow routine daily steps beginner overview',
    icon: Zap,
  },
  {
    id: 'scanner',
    number: '02',
    title: 'Stock Scanner, Markets & Columns',
    shortTitle: 'Scanner & Markets',
    summary: 'How to pick markets, switch 1D/1W timeframes, and read every column in the scan table.',
    keywords: 'scanner markets nifty smallcap us crypto columns strats risk buy yes no timeframe',
    icon: Search,
  },
  {
    id: 'strategies',
    number: '03',
    title: 'All 15 Breakout & Pullback Strategies',
    shortTitle: '15 Strategies',
    summary: 'How each strategy works, historical win rate, and how Buy? YES is calculated.',
    keywords: 'strategies ath ep dorsey ipo htf blue sky nr7 darvas kell connors vcp inside bar 50 ema stage 2 pocket pivot',
    icon: Layers,
  },
  {
    id: 'topbuy_sectors',
    number: '04',
    title: 'Top Buy List, RRG Sectors & Sector Picks',
    shortTitle: 'Top Buy & Sectors',
    summary: 'Using Top Buy filters, RRG rotation quadrants, and automated Sector Picks.',
    keywords: 'top buy sector momentum rrg leading improving weakening lagging picks',
    icon: Compass,
  },
  {
    id: 'shariah',
    number: '05',
    title: 'Shariah / Halal Screener (TASIS & AAOIFI)',
    shortTitle: 'Halal Screening',
    summary: 'Real balance-sheet Debt, Cash, and Interest Income ratios under TASIS and AAOIFI.',
    keywords: 'halal shariah tasis aaoifi debt cash interest income unverified india us',
    icon: ShieldCheck,
  },
  {
    id: 'charts_watchlists',
    number: '06',
    title: 'Charts, Custom Watchlists & Price Alerts',
    shortTitle: 'Charts & Alerts',
    summary: 'Reading EMAs and RS(123) on charts, managing watchlists, and setting target/SL alerts.',
    keywords: 'chart ema 20 50 100 200 rs 123 watchlist import csv target stop loss notification alert',
    icon: LineChart,
  },
  {
    id: 'tradingview',
    number: '07',
    title: '1-Click TradingView Watchlist Export',
    shortTitle: 'TradingView Export',
    summary: 'Download pre-formatted .txt symbol lists and import directly into TradingView.',
    keywords: 'tradingview tv txt export import nse crypto watchlist',
    icon: Download,
  },
  {
    id: 'backtest_ai',
    number: '08',
    title: '10-Year Backtest Engine & AI Reports',
    shortTitle: 'Backtest & AI',
    summary: 'Validate win rates historically and generate F/A, T/A, and Q/A PDF reports.',
    keywords: 'backtest compare win rate drawdown profit factor fa ta qa ai report pdf quota',
    icon: BarChart2,
  },
  {
    id: 'portfolio',
    number: '09',
    title: 'Paper Trading Portfolio',
    shortTitle: 'Paper Portfolio',
    summary: 'Practice position sizing and stop-loss discipline with separate ₹ and $ virtual cash.',
    keywords: 'paper trading portfolio virtual cash buy sell sizing pnl',
    icon: Briefcase,
  },
  {
    id: 'plans_pwa',
    number: '10',
    title: 'Mobile App (PWA), UPI Plans, Coupons & FAQ',
    shortTitle: 'App, Plans & FAQ',
    summary: 'Install on Android/iOS, apply coupons, renew via UPI, share referrals, and troubleshoot.',
    keywords: 'pwa install android ios iphone trial subscription plan upi whatsapp email coupon referral faq help',
    icon: Smartphone,
  },
];

const STRATEGY_REFERENCE = [
  { name: 'Multi-Year / ATH Breakout', avgProfit: '+68.2%', winRate: '54%', bestFor: 'Positional leaders clearing all-time or 52W highs on 2x+ volume with zero overhead resistance.' },
  { name: 'Episodic Pivot (EP)', avgProfit: '+64.8%', winRate: '44%', bestFor: 'Earnings surprises or news catalyst gaps with explosive 2x–5x institutional volume.' },
  { name: 'Tom Dorsey RS Multi-Bagger', avgProfit: '+61.5%', winRate: '58%', bestFor: 'Strong Relative Strength above 123-EMA firing a Point & Figure Double Top Buy above 50/200 EMA.' },
  { name: 'IPO / Fresh Base Breakout', avgProfit: '+59.6%', winRate: '56%', bestFor: 'Recent listings breaking above their first 10–25 week institutional consolidation base.' },
  { name: 'High Tight Flag (HTF)', avgProfit: '+58.2%', winRate: '53%', bestFor: 'Explosive momentum stocks up 45%+ that consolidate tightly (<23% depth) before breaking higher.' },
  { name: 'RS Blue Sky Leader', avgProfit: '+57.4%', winRate: '55%', bestFor: 'Stocks whose Relative Strength line hits a 52W high before price breaks out—early institutional footprint.' },
  { name: 'Toby Crabel NR7 Breakout', avgProfit: '+54.6%', winRate: '69%', bestFor: 'Tight 7-day range compression breaking out on expanding volume above a rising 50 EMA.' },
  { name: 'Darvas Box Breakout', avgProfit: '+53.8%', winRate: '58%', bestFor: 'Step-ladder rectangular consolidations breaking cleanly above the box ceiling.' },
  { name: 'Oliver Kell 10/20 EMA Crossback', avgProfit: '+52.4%', winRate: '62%', bestFor: 'Fast swing re-entries when price reclaims rising 10 & 20 EMAs after a shallow pullback.' },
  { name: 'Larry Connors RSI(2)', avgProfit: '+51.2%', winRate: '76%', bestFor: 'Short-term mean-reversion snapback when RSI(2) dips below 10 inside a long-term bull trend (>200 EMA).' },
  { name: 'Minervini VCP (SEPA)', avgProfit: '+49.6%', winRate: '59%', bestFor: 'Stage 2 leaders showing tightening price swings (e.g., 15% → 8% → 3%) and drying volume before pivot.' },
  { name: 'Inside Bar Breakout', avgProfit: '+48.5%', winRate: '68%', bestFor: 'Ultra-tight stop-loss swing setups where the current bar sits completely inside the prior bar.' },
  { name: '50 EMA Golden Pullback', avgProfit: '+47.2%', winRate: '64%', bestFor: 'Low-risk continuation entries bouncing off the rising 50 EMA on light pullback volume.' },
  { name: 'Stan Weinstein Stage 2 Breakout', avgProfit: '+46.3%', winRate: '48%', bestFor: 'Long-term stage transitions emerging from a flat Stage 1 base above rising 200 EMA.' },
  { name: 'Pocket Pivot Early-Entry', avgProfit: '+41.5%', winRate: '59%', bestFor: 'Early base accumulation where up-day volume exceeds the biggest down-day volume of the past 10 sessions.' },
];

export function HowToUseView({
  onNavigate,
  onOpenPlans,
  psxVisible = false,
  whatsappNumber,
  supportEmail,
}: HowToUseViewProps) {
  const [activeId, setActiveId] = useState<string>('quickstart');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const filteredChapters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return CHAPTERS;
    return CHAPTERS.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q) ||
        c.keywords.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const activeChapter =
    filteredChapters.find((c) => c.id === activeId) ||
    filteredChapters[0] ||
    CHAPTERS[0];

  const currentIdx = CHAPTERS.findIndex((c) => c.id === activeChapter.id);
  const prevChapter = currentIdx > 0 ? CHAPTERS[currentIdx - 1] : null;
  const nextChapter = currentIdx < CHAPTERS.length - 1 ? CHAPTERS[currentIdx + 1] : null;

  const cleanPhone = whatsappNumber.replace(/\D/g, '');
  const formattedPhone =
    cleanPhone.startsWith('91') && cleanPhone.length === 12
      ? `+91 ${cleanPhone.slice(2)}`
      : `+${cleanPhone}`;

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 bg-[#0a0c0f] text-[#d1d4dc] overflow-hidden">
      {/* Left Documentation Index Sidebar (Desktop) */}
      <aside className="hidden lg:flex w-72 border-r border-[#1e222d] bg-[#131722] flex-col shrink-0 overflow-hidden">
        <div className="p-4 border-b border-[#1e222d] space-y-3">
          <div className="flex items-center gap-2 text-white font-bold text-sm">
            <BookOpen className="w-4 h-4 text-[#00ff9d]" />
            <span>User Manual &amp; Guide</span>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#848e9c] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search guide topics..."
              className="w-full rounded-lg bg-[#0a0c0f] border border-[#2a2e39] pl-8 pr-3 py-1.5 text-xs text-white placeholder-[#5d606b] focus:outline-none focus:border-[#00ff9d]"
            />
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredChapters.length === 0 ? (
            <div className="p-4 text-xs text-[#848e9c] text-center">
              No guide sections match &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            filteredChapters.map((chap) => {
              const Icon = chap.icon;
              const isSelected = chap.id === activeChapter.id;
              return (
                <button
                  key={chap.id}
                  type="button"
                  onClick={() => setActiveId(chap.id)}
                  className={cn(
                    'w-full text-left px-3 py-2.5 rounded-lg transition-colors flex items-start gap-2.5',
                    isSelected
                      ? 'bg-[#1e222d] text-white border border-[#2a2e39]'
                      : 'text-[#848e9c] hover:text-white hover:bg-[#1e222d]/50 border border-transparent'
                  )}
                >
                  <Icon className={cn('w-4 h-4 shrink-0 mt-0.5', isSelected ? 'text-[#00ff9d]' : 'text-[#848e9c]')} />
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono text-[#848e9c]">{chap.number}</div>
                    <div className="text-xs font-semibold leading-snug">{chap.shortTitle}</div>
                  </div>
                </button>
              );
            })
          )}
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto pb-24 lg:pb-10">
        {/* Mobile Section Switcher + Search */}
        <div className="lg:hidden border-b border-[#1e222d] bg-[#131722] p-3 space-y-2.5 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#848e9c] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search user guide..."
              className="w-full rounded-lg bg-[#0a0c0f] border border-[#2a2e39] pl-8 pr-3 py-1.5 text-xs text-white placeholder-[#5d606b] focus:outline-none focus:border-[#00ff9d]"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide pb-0.5">
            {filteredChapters.map((chap) => (
              <button
                key={chap.id}
                type="button"
                onClick={() => setActiveId(chap.id)}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors',
                  chap.id === activeChapter.id
                    ? 'bg-[#2962ff] text-white border-[#2962ff]'
                    : 'bg-[#1e222d] text-[#848e9c] border-[#2a2e39]'
                )}
              >
                {chap.number}. {chap.shortTitle}
              </button>
            ))}
          </div>
        </div>

        <div className="max-w-4xl w-full mx-auto p-5 sm:p-8 space-y-8">
          {/* Chapter Header */}
          <header className="border-b border-[#1e222d] pb-6 space-y-2">
            <div className="flex items-center gap-2 text-xs font-mono text-[#00ff9d] tabular-nums">
              <span>Section {activeChapter.number}</span>
              <span aria-hidden="true">/</span>
              <span>10</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight text-balance">
              {activeChapter.title}
            </h1>
            <p className="text-sm text-[#848e9c] leading-relaxed">{activeChapter.summary}</p>
          </header>

          {/* Chapter Body */}
          {activeChapter.id === 'quickstart' && (
            <section className="space-y-6 text-sm leading-relaxed">
              <p className="text-[#d1d4dc]">
                Aarif RS Alpha is built around an institutional top-down momentum workflow: find where big money is flowing first, filter for clean breakout or pullback patterns with tight stop-loss risk, verify historical profitability, and manage trades with discipline.
              </p>

              <div className="divide-y divide-[#1e222d] rounded-xl border border-[#1e222d] bg-[#131722]">
                {[
                  {
                    step: 'Step 1',
                    title: 'Find Leading Sectors First',
                    desc: 'Open Sector Momentum (RRG) or ⚡ Sector Picks. Focus on sectors sitting in the Leading or Improving quadrants—roughly 70% of a strong stock move comes from its underlying sector.',
                    actionLabel: 'Open Sector Picks',
                    view: 'sector_picks' as AppGuideTargetView,
                  },
                  {
                    step: 'Step 2',
                    title: 'Select Your Market & Timeframe',
                    desc: 'In the top header, pick IN (Nifty 500), IN SM/MC, US, CRYPTO, or Halal markets. Use 1D for swing trades lasting days to weeks, or 1W for positional multi-month trends.',
                    actionLabel: 'Go to Scanner',
                    view: 'scan' as AppGuideTargetView,
                  },
                  {
                    step: 'Step 3',
                    title: 'Run Scan & Check Top Buy',
                    desc: 'Click the Run Scan button (bottom right). Once done, open the Top Buy tab to automatically see the highest-conviction setups passing 2+ strategies with Stop-Loss Risk ≤ 5%.',
                    actionLabel: 'Open Top Buy',
                    view: 'top_buy' as AppGuideTargetView,
                  },
                  {
                    step: 'Step 4',
                    title: 'Verify Risk %, Shariah & 10Y Backtest',
                    desc: 'Check that Buy? reads YES, hover over the 🌙 HALAL badge (if Shariah investing) to confirm Debt/Cash ratios, and click the chart or Backtest icon to inspect the 10-year win rate before entering.',
                    actionLabel: 'Open Backtest',
                    view: 'backtest' as AppGuideTargetView,
                  },
                  {
                    step: 'Step 5',
                    title: 'Execute, Track Alerts or Export to TradingView',
                    desc: 'Practice sizing in your Paper Portfolio, star favorites into custom watchlists with Target/Stop-Loss price alerts, or click TV .txt to import the shortlist straight into TradingView.',
                    actionLabel: 'Open Portfolio',
                    view: 'portfolio' as AppGuideTargetView,
                  },
                ].map((item) => (
                  <div key={item.step} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="text-xs font-mono text-[#00ff9d]">{item.step}</div>
                      <h2 className="text-base font-bold text-white">{item.title}</h2>
                      <p className="text-xs sm:text-sm text-[#848e9c] leading-relaxed">{item.desc}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate(item.view)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1e222d] hover:bg-[#2a2e39] border border-[#2a2e39] px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
                    >
                      <span>{item.actionLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {activeChapter.id === 'scanner' && (
            <section className="space-y-6 text-sm leading-relaxed">
              <div className="space-y-3">
                <h2 className="text-lg font-bold text-white">Available Markets</h2>
                <div className="rounded-xl border border-[#1e222d] bg-[#131722] overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#1e222d] text-[#848e9c] bg-[#10141d]">
                        <th className="py-3 px-4 font-semibold">Market Tab</th>
                        <th className="py-3 px-4 font-semibold">Universe Covered</th>
                        <th className="py-3 px-4 font-semibold">Plan Required</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1e222d]">
                      <tr>
                        <td className="py-3 px-4 font-mono font-bold text-white">IN</td>
                        <td className="py-3 px-4 text-[#b2b5be]">India NSE Nifty 500 benchmark stocks (RS vs ^NSEI)</td>
                        <td className="py-3 px-4 text-[#00ff9d]">Trial · India Pro · Global</td>
                      </tr>
                      <tr>
                        <td className="py-3 px-4 font-mono font-bold text-white">IN SM/MC</td>
                        <td className="py-3 px-4 text-[#b2b5be]">Curated Indian high-growth Smallcap &amp; Microcap leaders</td>
                        <td className="py-3 px-4 text-[#00ff9d]">Trial · India Pro · Global</td>
                      </tr>
                      <tr>
                        <td className="py-3 px-4 font-mono font-bold text-white">IN HALAL</td>
                        <td className="py-3 px-4 text-[#b2b5be]">Indian NSE stocks screened with live TASIS / AAOIFI balance-sheet ratios</td>
                        <td className="py-3 px-4 text-[#00ff9d]">Trial · India Pro · Global</td>
                      </tr>
                      <tr>
                        <td className="py-3 px-4 font-mono font-bold text-white">SECTORS</td>
                        <td className="py-3 px-4 text-[#b2b5be]">Nifty Sector Indices heatmap — click any sector to scan its stocks</td>
                        <td className="py-3 px-4 text-[#00ff9d]">Trial · India Pro · Global</td>
                      </tr>
                      <tr>
                        <td className="py-3 px-4 font-mono font-bold text-white">US / US HALAL</td>
                        <td className="py-3 px-4 text-[#b2b5be]">US S&amp;P 500 &amp; US Shariah stocks (RS vs ^GSPC)</td>
                        <td className="py-3 px-4 text-[#ffaa00]">Trial · Global All-Access</td>
                      </tr>
                      <tr>
                        <td className="py-3 px-4 font-mono font-bold text-white">CRYPTO</td>
                        <td className="py-3 px-4 text-[#b2b5be]">Major liquid cryptocurrencies in USD pairs (RS vs BTC-USD)</td>
                        <td className="py-3 px-4 text-[#ffaa00]">Trial · Global All-Access</td>
                      </tr>
                      {psxVisible && (
                        <tr>
                          <td className="py-3 px-4 font-mono font-bold text-white">PSX / PSX HALAL</td>
                          <td className="py-3 px-4 text-[#b2b5be]">Pakistan Stock Exchange KSE-100 &amp; KMI-30 Shariah stocks</td>
                          <td className="py-3 px-4 text-[#00ff9d]">Admin Testing Enabled</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-3">
                <h2 className="text-lg font-bold text-white">Understanding Scanner Table Columns</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    { col: 'Symbol & Star', text: 'Click the Star icon to add/remove the stock from your active Watchlist. Click the row anywhere to open its interactive candlestick chart.' },
                    { col: 'Strats (Confluence Count)', text: 'Shows how many of the 15 strategies the stock passes simultaneously. Stocks matching 2 or more strategies carry higher institutional conviction.' },
                    { col: 'Risk % (Stop-Loss Distance)', text: 'Distance from Current Price to the strategy Stop Loss (2% buffer below 20 EMA or 50 EMA). Green (< 5%) means tight, low-risk entry.' },
                    { col: 'Buy? (YES / NO)', text: 'Automated trade filter checking Strategy Pass + Positive Relative Strength + 50/200 EMA Uptrend + Controlled Risk (≤ 8%). Hover over YES/NO for the exact breakdown.' },
                    { col: 'Today % & Volume', text: 'Current session percentage change and trading volume. Breakout days paired with 2x average volume confirm real institutional buying.' },
                    { col: 'Action Buttons', text: 'Use + Buy to open a pre-filled Paper Trade ticket, the Bar Chart icon to backtest 10 years, or Chart to view EMAs and RS.' },
                  ].map((item) => (
                    <div key={item.col} className="p-4 rounded-xl bg-[#131722] border border-[#1e222d] space-y-1">
                      <h3 className="text-sm font-bold text-white">{item.col}</h3>
                      <p className="text-xs text-[#848e9c] leading-relaxed">{item.text}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#131722] border border-[#1e222d] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="text-xs text-[#b2b5be]">
                  <strong className="text-white block text-sm mb-0.5">Show Only Passed Toggle</strong>
                  Keep this ON in the left sidebar (or mobile filter) to view only qualifying breakout setups. Turn it OFF if you want to inspect every stock in the universe.
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('scan')}
                  className="px-4 py-2 rounded-lg bg-[#2962ff] hover:bg-[#1e53e5] text-white text-xs font-semibold whitespace-nowrap shrink-0 self-start sm:self-center"
                >
                  Open Stock Scanner
                </button>
              </div>
            </section>
          )}

          {activeChapter.id === 'strategies' && (
            <section className="space-y-6 text-sm leading-relaxed">
              <p className="text-[#d1d4dc]">
                Click any strategy tab along the bottom of the Scanner (or pick it from the Strategy dropdown on mobile). Strategies are ranked by historical profitability and win rate; toggle <strong>Ranked by Profit / Default Order</strong> anytime.
              </p>

              <div className="rounded-xl border border-[#1e222d] bg-[#131722] overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#1e222d] text-[#848e9c] bg-[#10141d]">
                      <th className="py-3 px-4 font-semibold">#</th>
                      <th className="py-3 px-4 font-semibold">Strategy</th>
                      <th className="py-3 px-3 font-semibold text-right">Hist. Avg</th>
                      <th className="py-3 px-3 font-semibold text-right">Win Rate</th>
                      <th className="py-3 px-4 font-semibold">Best Market Condition &amp; Setup</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1e222d] tabular-nums">
                    {STRATEGY_REFERENCE.map((s, idx) => (
                      <tr key={s.name} className="hover:bg-[#1e222d]/40">
                        <td className="py-3 px-4 font-mono text-[#848e9c]">{idx + 1}</td>
                        <td className="py-3 px-4 font-semibold text-white whitespace-nowrap">{s.name}</td>
                        <td className="py-3 px-3 font-mono font-bold text-[#00ff9d] text-right whitespace-nowrap">{s.avgProfit}</td>
                        <td className="py-3 px-3 font-mono text-[#ffaa00] text-right whitespace-nowrap">{s.winRate}</td>
                        <td className="py-3 px-4 text-[#b2b5be] leading-relaxed">{s.bestFor}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-4 rounded-xl bg-[#131722] border border-[#1e222d] space-y-2 text-xs text-[#b2b5be]">
                <h3 className="text-sm font-bold text-white">How the &ldquo;Calls&rdquo; Tab &amp; Buy Score Work</h3>
                <p>
                  In the left sidebar, the <strong>Calls</strong> tab lists qualifying setups with auto-calculated <strong>Entry</strong>, <strong>Stop Loss (SL)</strong>, and a <strong>2:1 Target</strong>. If your risk exceeds 8% (e.g., the stock is already extended far above its 20/50 EMA), the app marks <span className="font-mono text-[#f44336] font-bold">BUY: NO</span> to protect you from chasing late entries.
                </p>
              </div>
            </section>
          )}

          {activeChapter.id === 'topbuy_sectors' && (
            <section className="space-y-6 text-sm leading-relaxed">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="p-5 rounded-xl bg-[#131722] border border-[#1e222d] space-y-3">
                  <div className="flex items-center gap-2 text-white font-bold text-base">
                    <Star className="w-4 h-4 text-[#ffaa00]" />
                    <span>Top Buy Tab</span>
                  </div>
                  <p className="text-xs text-[#b2b5be] leading-relaxed">
                    Instead of manually checking all 15 strategy tabs, <strong>Top Buy</strong> automatically surfaces your highest-conviction shortlist from your latest scan:
                  </p>
                  <ul className="space-y-1.5 text-xs text-[#d1d4dc]">
                    <li>· <strong>⭐ Top Buy Only:</strong> Matches 2+ strategies, Buy? YES, and Risk ≤ 5.0%.</li>
                    <li>· <strong>All BUY: YES:</strong> All valid uptrend setups with controlled Risk ≤ 8.0%.</li>
                    <li>· Sort instantly by Best Score, Most Strategies, Lowest Risk %, or Today %.</li>
                  </ul>
                  <button
                    type="button"
                    onClick={() => onNavigate('top_buy')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1e222d] hover:bg-[#2a2e39] border border-[#2a2e39] text-xs font-semibold text-white"
                  >
                    <span>Open Top Buy</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="p-5 rounded-xl bg-[#131722] border border-[#1e222d] space-y-3">
                  <div className="flex items-center gap-2 text-white font-bold text-base">
                    <Zap className="w-4 h-4 text-[#00ff9d]" />
                    <span>⚡ Sector Picks (1-Click)</span>
                  </div>
                  <p className="text-xs text-[#b2b5be] leading-relaxed">
                    Combines sector rotation and stock scanning in one automated pipeline:
                  </p>
                  <ul className="space-y-1.5 text-xs text-[#d1d4dc]">
                    <li>1. Fetches Relative Rotation Graph (RRG) data for the chosen market.</li>
                    <li>2. Selects <strong>Leading</strong> &amp; <strong>Improving</strong> sectors beating the benchmark.</li>
                    <li>3. Scans all constituent stocks and computes Conviction Score, Target 1 (2R), and Target 2 (Runner).</li>
                  </ul>
                  <button
                    type="button"
                    onClick={() => onNavigate('sector_picks')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1e222d] hover:bg-[#2a2e39] border border-[#2a2e39] text-xs font-semibold text-white"
                  >
                    <span>Open Sector Picks</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="p-5 rounded-xl bg-[#131722] border border-[#1e222d] space-y-3">
                <h2 className="text-base font-bold text-white">Sector Momentum (RRG) Quadrants Explained</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-[#0a0c0f] border border-[#1e222d]">
                    <div className="font-bold text-[#00ff9d] mb-1">LEADING</div>
                    <p className="text-[#848e9c]">RS-Ratio &gt; 100 &amp; RS-Momentum &gt; 100. Strongest active market leaders. Primary focus for buys.</p>
                  </div>
                  <div className="p-3 rounded-lg bg-[#0a0c0f] border border-[#1e222d]">
                    <div className="font-bold text-[#2962ff] mb-1">IMPROVING</div>
                    <p className="text-[#848e9c]">RS-Ratio &lt; 100 but RS-Momentum &gt; 100. Early accumulation turnaround before entering Leading.</p>
                  </div>
                  <div className="p-3 rounded-lg bg-[#0a0c0f] border border-[#1e222d]">
                    <div className="font-bold text-[#ffaa00] mb-1">WEAKENING</div>
                    <p className="text-[#848e9c]">RS-Ratio &gt; 100 but RS-Momentum &lt; 100. Leaders losing upside speed; tighten trailing stops.</p>
                  </div>
                  <div className="p-3 rounded-lg bg-[#0a0c0f] border border-[#1e222d]">
                    <div className="font-bold text-[#f44336] mb-1">LAGGING</div>
                    <p className="text-[#848e9c]">RS-Ratio &lt; 100 &amp; RS-Momentum &lt; 100. Underperforming index; avoid fresh long entries.</p>
                  </div>
                </div>
              </div>
            </section>
          )}

          {activeChapter.id === 'shariah' && (
            <section className="space-y-6 text-sm leading-relaxed">
              <p className="text-[#d1d4dc]">
                Indian stocks are screened dynamically using live company sector/industry metadata and balance-sheet financial ratios rather than a static list. A stock receives the <strong className="text-[#10b981]">🌙 HALAL</strong> tag <strong>only</strong> after passing both Business Screening and Financial Ratio Screening.
              </p>

              <div className="rounded-xl border border-[#1e222d] bg-[#131722] overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#1e222d] text-[#848e9c] bg-[#10141d]">
                      <th className="py-3 px-4 font-semibold">Screening Rule</th>
                      <th className="py-3 px-4 font-semibold text-[#00ff9d]">TASIS (India Default)</th>
                      <th className="py-3 px-4 font-semibold text-[#60a5fa]">AAOIFI (Global Standard)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1e222d] tabular-nums">
                    <tr>
                      <td className="py-3 px-4 font-semibold text-white">Core Business Activity</td>
                      <td className="py-3 px-4 text-[#b2b5be]">Excludes Banks, NBFCs, Insurance, Alcohol, Tobacco, Gambling, Hotels, Media/Entertainment</td>
                      <td className="py-3 px-4 text-[#b2b5be]">Excludes Banks, NBFCs, Insurance, Alcohol, Tobacco, Gambling, Hotels, Media/Entertainment</td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-semibold text-white">Total Debt / Market Cap</td>
                      <td className="py-3 px-4 font-mono text-[#00ff9d]">&lt; 25%</td>
                      <td className="py-3 px-4 font-mono text-[#60a5fa]">&lt; 30%</td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-semibold text-white">Cash &amp; Interest Securities / MCap</td>
                      <td className="py-3 px-4 font-mono text-[#00ff9d]">&lt; 25%</td>
                      <td className="py-3 px-4 font-mono text-[#60a5fa]">&lt; 30%</td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-semibold text-white">Non-Halal Interest Income / Revenue</td>
                      <td className="py-3 px-4 font-mono text-[#00ff9d]">&lt; 3%</td>
                      <td className="py-3 px-4 font-mono text-[#60a5fa]">&lt; 5%</td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-semibold text-white">Missing Balance-Sheet Data</td>
                      <td className="py-3 px-4 text-[#ffaa00]">Marked UNVERIFIED (Not shown as Halal)</td>
                      <td className="py-3 px-4 text-[#ffaa00]">Marked UNVERIFIED (Not shown as Halal)</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="p-4 rounded-xl bg-[#131722] border border-[#1e222d] space-y-2 text-xs text-[#b2b5be]">
                <h3 className="text-sm font-bold text-white">How to Switch Between TASIS and AAOIFI</h3>
                <p>
                  Look for the <strong>TASIS | AAOIFI</strong> switcher in the Scanner toolbar, left sidebar, Top Buy header, or Sector Picks bar. Switching updates every 🌙 HALAL badge and filters the <strong>IN HALAL</strong> market immediately. Hover over any 🌙 HALAL badge to view that stock&apos;s exact Debt %, Cash %, and Interest Income %.
                </p>
              </div>
            </section>
          )}

          {activeChapter.id === 'charts_watchlists' && (
            <section className="space-y-6 text-sm leading-relaxed">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="p-5 rounded-xl bg-[#131722] border border-[#1e222d] space-y-2">
                  <h2 className="text-base font-bold text-white">Interactive Chart &amp; Indicators</h2>
                  <p className="text-xs text-[#b2b5be] leading-relaxed">
                    Click any stock in the table to open its split-view candlestick chart. Use the <strong>←</strong> and <strong>→</strong> buttons at the top-right of the chart to step rapidly through your scan list.
                  </p>
                  <ul className="space-y-1 text-xs text-[#d1d4dc] pt-1">
                    <li>· <strong>EMAs:</strong> 20 EMA (short-term momentum), 50 EMA (institutional support), 100 &amp; 200 EMAs (long-term trend).</li>
                    <li>· <strong>RS(123):</strong> Daily Relative Strength line vs benchmark index paired with its 123-day EMA.</li>
                  </ul>
                </div>

                <div className="p-5 rounded-xl bg-[#131722] border border-[#1e222d] space-y-2">
                  <h2 className="text-base font-bold text-white">Custom Watchlists &amp; Price Alerts</h2>
                  <p className="text-xs text-[#b2b5be] leading-relaxed">
                    Open the <strong>Watch</strong> tab in the left sidebar to organize ideas across separate lists (e.g., MAIN, EPISODIC PIVOT, HIGH TIGHT FLAG).
                  </p>
                  <ul className="space-y-1 text-xs text-[#d1d4dc] pt-1">
                    <li>· <strong>+ New / Upload / Download:</strong> Create lists, paste bulk symbols, or export CSV.</li>
                    <li>· <strong>Target &amp; Stop-Loss Boxes:</strong> Type a Target or SL price on any watchlist card; prices refresh every 15 seconds and fire browser notifications when hit.</li>
                  </ul>
                </div>
              </div>
            </section>
          )}

          {activeChapter.id === 'tradingview' && (
            <section className="space-y-6 text-sm leading-relaxed">
              <p className="text-[#d1d4dc]">
                Export your filtered scan results or Top Buy shortlist directly into TradingView in seconds—automatically mapped with exchange prefixes (<span className="font-mono text-white">NSE:RELIANCE</span>, <span className="font-mono text-white">CRYPTO:BTCUSD</span>, <span className="font-mono text-white">NVDA</span>).
              </p>

              <div className="rounded-xl border border-[#1e222d] bg-[#131722] p-5 space-y-3 text-xs text-[#d1d4dc]">
                <h2 className="text-base font-bold text-white">3 Steps to Import into TradingView</h2>
                <ol className="space-y-2 list-decimal list-inside">
                  <li>
                    Run a scan or open <strong>Top Buy</strong>, then click <strong>TV .txt</strong> (or <strong>TradingView (.txt)</strong>). Your browser downloads a `.txt` watchlist file.
                  </li>
                  <li>
                    Open <strong>TradingView</strong> → click your Watchlist dropdown at the top-right → click <strong>Import list...</strong>.
                  </li>
                  <li>
                    Select the downloaded `.txt` file. Every stock appears immediately with your chosen TradingView layout and alerts ready.
                  </li>
                </ol>
              </div>
            </section>
          )}

          {activeChapter.id === 'backtest_ai' && (
            <section className="space-y-6 text-sm leading-relaxed">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="p-5 rounded-xl bg-[#131722] border border-[#1e222d] space-y-3">
                  <div className="flex items-center gap-2 text-white font-bold text-base">
                    <BarChart2 className="w-4 h-4 text-[#ffaa00]" />
                    <span>10-Year Backtest Engine</span>
                  </div>
                  <p className="text-xs text-[#b2b5be] leading-relaxed">
                    Test any symbol on historical 1Y, 3Y, 5Y, or 10Y data before risking real money. Use <strong>Compare All Strategies</strong> to see which setup historically generated the best return and lowest drawdown for that stock.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('backtest')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1e222d] hover:bg-[#2a2e39] border border-[#2a2e39] text-xs font-semibold text-white"
                  >
                    <span>Open Backtest</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="p-5 rounded-xl bg-[#131722] border border-[#1e222d] space-y-3">
                  <div className="flex items-center gap-2 text-white font-bold text-base">
                    <FileText className="w-4 h-4 text-[#2962ff]" />
                    <span>AI F/A, T/A &amp; Q/A Reports</span>
                  </div>
                  <p className="text-xs text-[#b2b5be] leading-relaxed">
                    Generate structured Fundamental (F/A), Technical (T/A), or Market-Wide Quantitative (Q/A) research notes with <strong>Print / Save PDF</strong>.
                  </p>
                  <p className="text-xs text-[#848e9c] tabular-nums">
                    Daily AI quota keeps zero-cost operation sustainable: <strong>3/day</strong> (Trial), <strong>10/day</strong> (India Pro), <strong>15/day</strong> (Global All-Access). Identical reports generated within 12 hours load from fast cache.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('analyze')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1e222d] hover:bg-[#2a2e39] border border-[#2a2e39] text-xs font-semibold text-white"
                  >
                    <span>Open F/A &amp; T/A</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </section>
          )}

          {activeChapter.id === 'portfolio' && (
            <section className="space-y-6 text-sm leading-relaxed">
              <p className="text-[#d1d4dc]">
                The <strong>Paper Portfolio</strong> lets you practice entries, position sizing, and stop-loss exits using simulated capital synced privately to your Google account.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-[#131722] border border-[#1e222d] space-y-1.5">
                  <h3 className="text-sm font-bold text-white">Separate Virtual Wallets</h3>
                  <p className="text-[#848e9c] leading-relaxed">
                    <strong>🇮🇳 India (₹):</strong> Starts with ₹10,00,000 virtual INR.<br />
                    <strong>🇺🇸 US &amp; Crypto ($):</strong> Starts with $100,000 virtual USD.<br />
                    You can click <strong>Reset Account</strong> anytime to start fresh.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#131722] border border-[#1e222d] space-y-1.5">
                  <h3 className="text-sm font-bold text-white">Quick Sizing &amp; Live P&amp;L</h3>
                  <p className="text-[#848e9c] leading-relaxed">
                    When clicking <strong>+ Buy</strong> from the Scanner, Top Buy, or Chart, pick 5%–100% quick capital allocation. Positions track live prices every 15 seconds with unrealized P&amp;L.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('portfolio')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2962ff] hover:bg-[#1e53e5] text-white text-xs font-semibold"
              >
                <span>Open Paper Portfolio</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </section>
          )}

          {activeChapter.id === 'plans_pwa' && (
            <section className="space-y-6 text-sm leading-relaxed">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="p-5 rounded-xl bg-[#131722] border border-[#1e222d] space-y-2.5">
                  <div className="flex items-center gap-2 text-white font-bold text-base">
                    <Smartphone className="w-4 h-4 text-[#00ff9d]" />
                    <span>Install as Mobile App (Android &amp; iOS)</span>
                  </div>
                  <p className="text-xs text-[#b2b5be] leading-relaxed">
                    <strong>Android / Chrome / Edge:</strong> Click <strong>Install App</strong> in the top bar (or inside the mobile drawer) to install natively on your home screen.
                  </p>
                  <p className="text-xs text-[#b2b5be] leading-relaxed">
                    <strong>iPhone / iPad (Safari):</strong> Tap <strong>Share</strong> → scroll down → tap <strong>Add to Home Screen</strong>.
                  </p>
                </div>

                <div className="p-5 rounded-xl bg-[#131722] border border-[#1e222d] space-y-2.5">
                  <div className="flex items-center gap-2 text-white font-bold text-base">
                    <Crown className="w-4 h-4 text-[#ffaa00]" />
                    <span>7-Day Trial, Coupons &amp; UPI Renewal</span>
                  </div>
                  <p className="text-xs text-[#b2b5be] leading-relaxed">
                    Every new account gets <strong>7 days full access</strong>. After the trial, choose <strong>India Pro</strong> (from ₹999/mo) or <strong>Global All-Access</strong> (from ₹1,499/mo), apply any discount coupon, and tap <strong>WhatsApp for UPI</strong> ({formattedPhone}) or email <span className="font-mono text-white">{supportEmail}</span>.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenPlans}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1e222d] hover:bg-[#2a2e39] border border-[#2a2e39] text-xs font-semibold text-white"
                  >
                    <span>View Plans, Coupons &amp; Referral Code</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-[#1e222d] bg-[#131722] p-5 space-y-4">
                <div className="flex items-center gap-2 text-white font-bold text-base">
                  <HelpCircle className="w-4 h-4 text-[#2962ff]" />
                  <span>Frequently Asked Questions</span>
                </div>
                <div className="space-y-3 text-xs">
                  <div>
                    <strong className="text-white block">Why do US or Crypto tabs show a lock icon?</strong>
                    <span className="text-[#848e9c]">If you are on the India Pro plan, only Indian markets are active. Upgrade to Global All-Access anytime to unlock US S&amp;P 500, US Halal, and Crypto.</span>
                  </div>
                  <div>
                    <strong className="text-white block">Why don&apos;t some Indian stocks show the 🌙 HALAL badge?</strong>
                    <span className="text-[#848e9c]">Only stocks with verified balance-sheet debt, cash, and interest-income ratios passing TASIS (or AAOIFI) receive the badge. If financials are unavailable or exceed limits, the badge stays hidden.</span>
                  </div>
                  <div>
                    <strong className="text-white block">How do Referrals work?</strong>
                    <span className="text-[#848e9c]">Share your unique Referral Code from the Plan screen. When a friend joins with your code and subscribes, message us on WhatsApp to receive +7 bonus days added to your account.</span>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Bottom Prev / Next Chapter Navigation */}
          <footer className="border-t border-[#1e222d] pt-6 flex items-center justify-between gap-4">
            {prevChapter ? (
              <button
                type="button"
                onClick={() => setActiveId(prevChapter.id)}
                className="px-4 py-2 rounded-lg bg-[#131722] hover:bg-[#1e222d] border border-[#2a2e39] text-xs font-semibold text-[#d1d4dc] hover:text-white transition-colors"
              >
                ← {prevChapter.number}. {prevChapter.shortTitle}
              </button>
            ) : (
              <div />
            )}

            {nextChapter && (
              <button
                type="button"
                onClick={() => setActiveId(nextChapter.id)}
                className="px-4 py-2 rounded-lg bg-[#2962ff] hover:bg-[#1e53e5] text-xs font-semibold text-white transition-colors"
              >
                {nextChapter.number}. {nextChapter.shortTitle} →
              </button>
            )}
          </footer>
        </div>
      </div>
    </div>
  );
}
