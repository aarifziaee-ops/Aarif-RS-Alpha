import React, { useState } from 'react';
import {
  Check,
  Copy,
  Gift,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  Tag,
  X,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth } from '../lib/firebase';
import {
  AccessEvaluation,
  AppSettings,
  computeDiscountedPrice,
  Coupon,
  PRICING_PLANS,
  UserProfile,
  validateCoupon,
} from '../lib/subscription';
import { cn } from './StockTable';

interface UpgradeScreenProps {
  profile: UserProfile;
  access: AccessEvaluation;
  settings: AppSettings;
  isHardLock: boolean;
  onClose?: () => void;
}

type BillingCycle = 'monthly' | 'quarterly' | 'yearly';

export function UpgradeScreen({
  profile,
  access,
  settings,
  isHardLock,
  onClose,
}: UpgradeScreenProps) {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [selectedPlan, setSelectedPlan] = useState<'india_pro' | 'global_all'>('global_all');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponMsg, setCouponMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const whatsappClean = settings.whatsappNumber.replace(/\D/g, '');
  const displayPhone = whatsappClean.startsWith('91') && whatsappClean.length === 12
    ? `+91 ${whatsappClean.slice(2)}`
    : `+${whatsappClean}`;

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    setCouponLoading(true);
    setCouponMsg(null);
    const res = await validateCoupon(couponInput, selectedPlan);
    setCouponLoading(false);
    if (res.valid && res.coupon) {
      setAppliedCoupon(res.coupon);
      const discText =
        res.coupon.type === 'percent' ? `${res.coupon.value}% off` : `₹${res.coupon.value} off`;
      setCouponMsg({ ok: true, text: `Coupon ${res.coupon.code} applied (${discText}).` });
    } else {
      setAppliedCoupon(null);
      setCouponMsg({ ok: false, text: res.error || 'Invalid coupon code.' });
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponMsg(null);
  };

  const getCyclePrice = (planId: 'india_pro' | 'global_all', cycle: BillingCycle) => {
    const plan = PRICING_PLANS[planId];
    const base = plan[cycle];
    const applicableCoupon =
      appliedCoupon &&
      (appliedCoupon.applicablePlan === 'all' || appliedCoupon.applicablePlan === planId)
        ? appliedCoupon
        : null;
    const finalPrice = computeDiscountedPrice(base, applicableCoupon);
    return { base, finalPrice, hasDiscount: finalPrice < base, applicableCoupon };
  };

  const buildWhatsAppLink = (planId: 'india_pro' | 'global_all') => {
    const plan = PRICING_PLANS[planId];
    const { base, finalPrice, applicableCoupon } = getCyclePrice(planId, billingCycle);
    const cycleLabel =
      billingCycle === 'monthly' ? '1 Month' : billingCycle === 'quarterly' ? '3 Months' : '1 Year';
    const couponLine = applicableCoupon
      ? `\nCoupon Applied: ${applicableCoupon.code} (Original ₹${base} -> Discounted ₹${finalPrice})`
      : '';
    const msg = `Hi Aarif, I want to activate my Aarif RS Alpha subscription.\n\nEmail: ${profile.email}\nAccount ID: ${profile.uid.slice(0, 10)}\nPlan: ${plan.name} (${cycleLabel})\nPayable Amount: ₹${finalPrice}${couponLine}\n\nPlease share your UPI ID / QR code so I can complete the payment.`;
    return `https://wa.me/${whatsappClean}?text=${encodeURIComponent(msg)}`;
  };

  const buildMailtoLink = (planId: 'india_pro' | 'global_all') => {
    const plan = PRICING_PLANS[planId];
    const { finalPrice, applicableCoupon } = getCyclePrice(planId, billingCycle);
    const cycleLabel =
      billingCycle === 'monthly' ? '1 Month' : billingCycle === 'quarterly' ? '3 Months' : '1 Year';
    const subject = `Aarif RS Alpha Activation — ${plan.name} (${profile.email})`;
    const body = `Hi,\n\nPlease share UPI payment details for:\n- Registered Email: ${profile.email}\n- Plan: ${plan.name} (${cycleLabel})\n- Amount: ₹${finalPrice}${applicableCoupon ? `\n- Coupon: ${applicableCoupon.code}` : ''}\n\nThank you.`;
    return `mailto:${settings.supportEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const copyText = (key: string, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedField(key);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const referralShareText = encodeURIComponent(
    `Try Aarif RS Alpha (NSE, US & Crypto RS Scanner + TASIS/AAOIFI Shariah Filter) free for 7 days! Use my referral code ${profile.referralCode} when signing up: ${window.location.origin}`
  );

  return (
    <div className="min-h-screen w-full bg-[#0a0c0f] text-[#d1d4dc] overflow-y-auto p-4 sm:p-8">
      <div className="max-w-5xl mx-auto space-y-6 pb-12">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1e222d] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded bg-[#131722] border border-[#2a2e39] flex items-center justify-center text-[#ffaa00]">
              {isHardLock ? <Lock className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5 text-[#00ff9d]" />}
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-white">
                {access.isBlocked
                  ? 'Account Suspended'
                  : isHardLock
                    ? 'Your 7-Day Free Trial / Plan Has Expired'
                    : 'Plans, Renewal & Referral Rewards'}
              </h1>
              <p className="text-xs text-[#848e9c]">
                Signed in as <span className="text-white font-mono">{profile.email}</span>
                {access.hasAccess && (
                  <span>
                    {' · '}
                    <span className="text-[#00ff9d] font-semibold">
                      {access.daysRemaining} days left ({access.isTrial ? 'Free Trial' : profile.plan === 'india_pro' ? 'India Pro' : 'Global All-Access'})
                    </span>
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isHardLock && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1e222d] hover:bg-[#2a2e39] border border-[#2a2e39] px-3 py-1.5 text-xs font-semibold text-white transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                <span>Back to Scanner</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#131722] hover:bg-[#1e222d] border border-[#2a2e39] px-3 py-1.5 text-xs font-semibold text-[#848e9c] hover:text-white transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* How Manual UPI Activation Works */}
        <div className="rounded-xl bg-[#131722] border border-[#2a2e39] p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-white">Simple Zero-Fee UPI Activation</h2>
            <p className="text-xs text-[#848e9c] leading-relaxed">
              1. Pick your plan &amp; apply any coupon below · 2. Contact us on WhatsApp or Email for our UPI ID · 3. Send payment screenshot — your account unlocks live in seconds!
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => copyText('phone', settings.whatsappNumber)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0a0c0f] border border-[#2a2e39] px-3 py-1.5 text-xs font-mono text-white hover:border-[#00ff9d]/50 transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5 text-[#00ff9d]" />
              <span>{displayPhone}</span>
              {copiedField === 'phone' ? <Check className="w-3 h-3 text-[#00ff9d]" /> : <Copy className="w-3 h-3 text-[#848e9c]" />}
            </button>
            <button
              type="button"
              onClick={() => copyText('email', settings.supportEmail)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0a0c0f] border border-[#2a2e39] px-3 py-1.5 text-xs font-mono text-white hover:border-[#2962ff]/50 transition-colors"
            >
              <Mail className="w-3.5 h-3.5 text-[#2962ff]" />
              <span>{settings.supportEmail}</span>
              {copiedField === 'email' ? <Check className="w-3 h-3 text-[#00ff9d]" /> : <Copy className="w-3 h-3 text-[#848e9c]" />}
            </button>
          </div>
        </div>

        {/* Billing Cycle + Coupon Row */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          <div className="inline-flex items-center bg-[#131722] border border-[#2a2e39] rounded-lg p-1 self-start">
            {([
              { id: 'monthly', label: 'Monthly' },
              { id: 'quarterly', label: 'Quarterly (Save 10%)' },
              { id: 'yearly', label: 'Yearly (3 Mo Free)' },
            ] as const).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setBillingCycle(c.id)}
                className={cn(
                  'px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap',
                  billingCycle === c.id
                    ? 'bg-[#2962ff] text-white'
                    : 'text-[#848e9c] hover:text-white'
                )}
              >
                {c.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleApplyCoupon} className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Tag className="w-3.5 h-3.5 text-[#848e9c] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="Enter coupon code"
                maxLength={24}
                className="w-full rounded-lg bg-[#131722] border border-[#2a2e39] pl-8 pr-3 py-1.5 text-xs font-mono text-white placeholder-[#5d606b] focus:outline-none focus:border-[#00ff9d]"
              />
            </div>
            {appliedCoupon ? (
              <button
                type="button"
                onClick={handleRemoveCoupon}
                className="rounded-lg bg-[#1e222d] hover:bg-[#2a2e39] border border-[#2a2e39] px-3 py-1.5 text-xs font-semibold text-[#ef5350]"
              >
                Remove
              </button>
            ) : (
              <button
                type="submit"
                disabled={couponLoading || !couponInput.trim()}
                className="rounded-lg bg-[#00ff9d] hover:bg-[#00e68d] px-4 py-1.5 text-xs font-bold text-black transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                {couponLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Apply'}
              </button>
            )}
          </form>
        </div>

        {couponMsg && (
          <div
            className={cn(
              'px-3.5 py-2 rounded-lg text-xs border',
              couponMsg.ok
                ? 'bg-[#10b981]/10 border-[#10b981]/30 text-[#10b981]'
                : 'bg-red-500/10 border-red-500/30 text-red-300'
            )}
          >
            {couponMsg.text}
          </div>
        )}

        {/* Two Pricing Plan Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {(['india_pro', 'global_all'] as const).map((planId) => {
            const plan = PRICING_PLANS[planId];
            const { base, finalPrice, hasDiscount } = getCyclePrice(planId, billingCycle);
            const isPopular = planId === 'global_all';
            const isSelected = selectedPlan === planId;

            return (
              <div
                key={planId}
                onClick={() => setSelectedPlan(planId)}
                className={cn(
                  'rounded-xl bg-[#131722] border p-6 flex flex-col justify-between gap-6 transition-colors cursor-pointer',
                  isPopular
                    ? 'border-[#00ff9d]/60'
                    : isSelected
                      ? 'border-[#2962ff]'
                      : 'border-[#2a2e39] hover:border-[#363c4e]'
                )}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-bold text-white">{plan.name}</h3>
                      <p className="text-xs text-[#848e9c] mt-0.5">{plan.audience}</p>
                    </div>
                    {isPopular && (
                      <span className="text-[11px] font-semibold text-[#00ff9d]">
                        Best Value
                      </span>
                    )}
                  </div>

                  <div className="flex items-baseline gap-2 tabular-nums">
                    {hasDiscount && (
                      <span className="text-lg font-mono text-[#848e9c] line-through">
                        ₹{base.toLocaleString('en-IN')}
                      </span>
                    )}
                    <span className="text-3xl font-bold font-mono text-white">
                      ₹{finalPrice.toLocaleString('en-IN')}
                    </span>
                    <span className="text-xs text-[#848e9c]">
                      / {billingCycle === 'monthly' ? 'month' : billingCycle === 'quarterly' ? '3 months' : 'year'}
                    </span>
                  </div>

                  <div className="text-xs text-[#00ff9d] font-medium">
                    Markets: {plan.marketLabel}
                  </div>

                  <ul className="space-y-2 pt-2 border-t border-[#1e222d]">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2 text-xs text-[#d1d4dc]">
                        <Check className="w-3.5 h-3.5 text-[#00ff9d] shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2 pt-2">
                  <a
                    href={buildWhatsAppLink(planId)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      'w-full inline-flex items-center justify-center gap-2 rounded-lg py-2.5 px-4 text-sm font-bold transition-colors',
                      isPopular
                        ? 'bg-[#00ff9d] hover:bg-[#00e68d] text-black'
                        : 'bg-[#2962ff] hover:bg-[#1e53e5] text-white'
                    )}
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>WhatsApp for UPI ({plan.name})</span>
                  </a>
                  <a
                    href={buildMailtoLink(planId)}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#1e222d] hover:bg-[#2a2e39] border border-[#2a2e39] py-2 px-4 text-xs font-semibold text-[#d1d4dc] hover:text-white transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Request via Email ({settings.supportEmail})</span>
                  </a>
                </div>
              </div>
            );
          })}
        </div>

        {/* Referral Rewards Card */}
        <div className="rounded-xl bg-[#131722] border border-[#2a2e39] p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Gift className="w-4 h-4 text-[#ffaa00]" />
              <span>Refer Friends &amp; Earn Free Subscription Days</span>
            </div>
            <p className="text-xs text-[#848e9c]">
              Share your code below. When a friend subscribes using your code, message us on WhatsApp to claim <strong className="text-white">+7 bonus days</strong> on your plan.
              {profile.referralBonusDays > 0 && (
                <span className="text-[#00ff9d] font-semibold"> Earned so far: +{profile.referralBonusDays} days.</span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => copyText('ref', profile.referralCode)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0a0c0f] border border-[#2a2e39] px-3 py-2 text-xs font-mono font-bold text-[#00ff9d]"
            >
              <span>{profile.referralCode}</span>
              {copiedField === 'ref' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5 text-[#848e9c]" />}
            </button>
            <a
              href={`https://wa.me/?text=${referralShareText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1e222d] hover:bg-[#2a2e39] border border-[#2a2e39] px-3 py-2 text-xs font-semibold text-white"
            >
              <span>Share</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
