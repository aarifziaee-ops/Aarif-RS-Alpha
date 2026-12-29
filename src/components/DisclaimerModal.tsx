import React, { useState } from 'react';
import { ShieldAlert, Gift, Loader2, CheckCircle2 } from 'lucide-react';
import { acceptDisclaimer } from '../lib/subscription';

interface DisclaimerModalProps {
  uid: string;
  userEmail: string;
  onAccepted: () => void;
}

export function DisclaimerModal({ uid, userEmail, onAccepted }: DisclaimerModalProps) {
  const [checked, setChecked] = useState(false);
  const [referralInput, setReferralInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checked || saving) return;
    setSaving(true);
    setError(null);
    try {
      await acceptDisclaimer(uid, referralInput);
      onAccepted();
    } catch (err: any) {
      setError(err?.message || 'Could not save acceptance. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-xl bg-[#131722] border border-[#2a2e39] p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-[#ffaa00]/15 text-[#ffaa00] shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">Terms &amp; Risk Disclaimer</h2>
            <p className="text-xs text-[#848e9c] mt-0.5">
              Signed in as <span className="text-white font-mono">{userEmail}</span> · 7-Day Free Trial Activated
            </p>
          </div>
        </div>

        <div className="p-4 rounded-lg bg-[#0a0c0f] border border-[#1e222d] text-xs text-[#b2b5be] space-y-2 leading-relaxed">
          <p>
            <strong>1. Educational &amp; Research Software Only:</strong> Aarif RS Alpha is a quantitative stock screening, technical analysis, and Shariah ratio filtering software tool. It is <strong>not</strong> a SEBI-registered investment advisor, broker, or portfolio manager.
          </p>
          <p>
            <strong>2. No Guaranteed Returns:</strong> Strategy signals (<span className="font-mono text-white">Buy? YES/NO</span>, Top Buy, Backtests, and AI reports) reflect historical patterns and technical conditions only. Markets carry risk of capital loss.
          </p>
          <p>
            <strong>3. Shariah Screening:</strong> TASIS and AAOIFI filters rely on automated financial data. Always confirm with your personal scholar or official Shariah index before investing.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[#d1d4dc] mb-1.5">
              <Gift className="w-3.5 h-3.5 text-[#00ff9d]" />
              <span>Invited by a friend? Referral Code (Optional)</span>
            </label>
            <input
              type="text"
              value={referralInput}
              onChange={(e) => setReferralInput(e.target.value.toUpperCase())}
              placeholder="e.g. AARIF-8K2M"
              maxLength={24}
              className="w-full rounded-lg bg-[#0a0c0f] border border-[#2a2e39] px-3 py-2 text-sm font-mono text-white placeholder-[#5d606b] focus:outline-none focus:border-[#00ff9d]"
            />
          </div>

          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#2a2e39] bg-[#0a0c0f] accent-[#00ff9d]"
            />
            <span className="text-xs text-[#d1d4dc] leading-snug">
              I have read and agree to the Educational &amp; Non-SEBI Advice Disclaimer and accept full responsibility for my trading decisions.
            </span>
          </label>

          {error && (
            <div className="p-2.5 rounded bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={!checked || saving}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#00ff9d] hover:bg-[#00e68d] text-black font-bold text-sm transition-colors disabled:opacity-40 cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>{saving ? 'Activating Trial...' : 'Accept & Start 7-Day Free Trial'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
