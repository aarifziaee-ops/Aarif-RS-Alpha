import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ShieldCheck, TrendingUp, Star, Zap, Lock, Loader2, Mail, MessageCircle } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthGateProps {
  whatsappNumber: string;
  supportEmail: string;
}

export function AuthGate({ whatsappNumber, supportEmail }: AuthGateProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setError('Sign-in was cancelled. Please complete the Google popup to continue.');
      } else if (code === 'auth/popup-blocked') {
        setError('Popup was blocked by your browser. Please allow popups for this site and retry.');
      } else if (code === 'auth/network-request-failed') {
        setError('Network error reaching Google Auth. Please check your internet connection, disable VPN/ad-blockers blocking Firebase, and try again.');
      } else {
        setError(err?.message || 'Unable to sign in with Google. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0c0f] text-[#d1d4dc] flex flex-col justify-between p-4 sm:p-8 overflow-y-auto">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4 py-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 bg-[#00ff9d] rounded flex items-center justify-center shrink-0">
            <svg className="w-5 h-5 text-black" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
            </svg>
          </div>
          <span className="text-lg font-bold tracking-tight text-white whitespace-nowrap">
            Aarif RS <span className="text-[#00ff9d] font-mono text-sm">ALPHA</span>
          </span>
        </div>
        <div className="flex items-center gap-3">
          <PWAInstallButton compact />
        </div>
      </header>

      <main className="max-w-5xl w-full mx-auto my-auto py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-6">
          <div className="text-xs font-mono text-[#00ff9d] tracking-wider uppercase">
            7-Day Full-Access Free Trial · No Card Required
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white leading-tight tracking-tight text-balance">
            Institutional Relative Strength & Shariah Stock Scanner
          </h1>
          <p className="text-sm sm:text-base text-[#848e9c] max-w-xl leading-relaxed">
            Scan India (NSE), US S&amp;P 500, and Crypto across 15 battle-tested breakout strategies with automated Sector Rotation (RRG), Top Buy rankings, and live TASIS / AAOIFI Shariah balance-sheet screening.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="p-4 rounded-lg bg-[#131722] border border-[#1e222d]">
              <div className="flex items-center gap-2 text-white font-semibold text-sm mb-1">
                <Star className="w-4 h-4 text-[#ffaa00]" />
                <span>Top Buy &amp; Multi-Strategy</span>
              </div>
              <p className="text-xs text-[#848e9c]">
                Automatically ranks setups matching 2+ strategies with risk under 5% and clear YES/NO verdicts.
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[#131722] border border-[#1e222d]">
              <div className="flex items-center gap-2 text-white font-semibold text-sm mb-1">
                <ShieldCheck className="w-4 h-4 text-[#10b981]" />
                <span>TASIS &amp; AAOIFI Shariah</span>
              </div>
              <p className="text-xs text-[#848e9c]">
                Real balance-sheet Debt, Cash &amp; Interest-Income screening with instant standard switching.
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[#131722] border border-[#1e222d]">
              <div className="flex items-center gap-2 text-white font-semibold text-sm mb-1">
                <Zap className="w-4 h-4 text-[#00ff9d]" />
                <span>Sector Momentum (RRG)</span>
              </div>
              <p className="text-xs text-[#848e9c]">
                Spot leading money-flow sectors first, then drill directly into their strongest breakout stocks.
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[#131722] border border-[#1e222d]">
              <div className="flex items-center gap-2 text-white font-semibold text-sm mb-1">
                <TrendingUp className="w-4 h-4 text-[#2962ff]" />
                <span>10-Year Backtest &amp; AI</span>
              </div>
              <p className="text-xs text-[#848e9c]">
                Verify historical win rates, export to TradingView in 1 click, and run F/A, T/A &amp; Q/A reports.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="bg-[#131722] border border-[#2a2e39] rounded-xl p-6 sm:p-8 shadow-2xl space-y-6">
            <div>
              <h2 className="text-xl font-bold text-white">Start Your 7-Day Free Trial</h2>
              <p className="text-xs text-[#848e9c] mt-1">
                Sign in with Google to sync your private watchlists, portfolio, and unlock 7 days of full market access.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-lg bg-white hover:bg-neutral-100 text-black font-semibold text-sm transition-colors disabled:opacity-60 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
              )}
              <span>{loading ? 'Signing in...' : 'Continue with Google'}</span>
            </button>

            <div className="border-t border-[#1e222d] pt-4 space-y-2 text-xs text-[#848e9c]">
              <div className="flex items-center justify-between tabular-nums">
                <span>India Pro (after trial)</span>
                <span className="text-white font-semibold font-mono">₹999 / month</span>
              </div>
              <div className="flex items-center justify-between tabular-nums">
                <span>Global All-Access (India + US + Crypto)</span>
                <span className="text-[#00ff9d] font-semibold font-mono">₹1,499 / month</span>
              </div>
              <div className="flex items-center gap-1.5 pt-2 text-[11px] text-[#848e9c]">
                <Lock className="w-3.5 h-3.5 text-[#00ff9d] shrink-0" />
                <span>Private cloud-synced watchlists &amp; paper portfolio per account.</span>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto border-t border-[#1e222d] pt-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#848e9c]">
        <span>For educational &amp; quantitative research only — not SEBI-registered investment advice.</span>
        <div className="flex items-center gap-4">
          <a
            href={`https://wa.me/${whatsappNumber}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 hover:text-white transition-colors"
          >
            <MessageCircle className="w-3.5 h-3.5 text-[#00ff9d]" />
            <span>+{whatsappNumber}</span>
          </a>
          <a
            href={`mailto:${supportEmail}`}
            className="flex items-center gap-1 hover:text-white transition-colors"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>{supportEmail}</span>
          </a>
        </div>
      </footer>
    </div>
  );
}
