import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Gift,
  Plus,
  Search,
  Settings,
  Shield,
  Tag,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { Timestamp } from 'firebase/firestore';
import {
  adminActivatePlan,
  adminDeleteCoupon,
  adminGrantReferralBonusDays,
  adminSaveAppSettings,
  adminSaveCoupon,
  adminSetUserStatus,
  AppSettings,
  Coupon,
  subscribeAllCoupons,
  subscribeAllUsers,
  timestampToMs,
  UserProfile,
} from '../lib/subscription';
import { cn } from './StockTable';

interface AdminPanelProps {
  settings: AppSettings;
}

export function AdminPanel({ settings }: AdminPanelProps) {
  const [tab, setTab] = useState<'users' | 'coupons' | 'settings'>('users');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'trial' | 'active' | 'expired' | 'blocked'>('all');
  const [selectedPlanMap, setSelectedPlanMap] = useState<Record<string, 'india_pro' | 'global_all'>>({});
  const [customDaysMap, setCustomDaysMap] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  // Coupon form state
  const [cCode, setCCode] = useState('');
  const [cType, setCType] = useState<'percent' | 'flat'>('percent');
  const [cValue, setCValue] = useState('20');
  const [cPlan, setCPlan] = useState<'all' | 'india_pro' | 'global_all'>('all');
  const [cMaxUses, setCMaxUses] = useState('100');
  const [cDesc, setCDesc] = useState('Launch Offer');
  const [cExpiry, setCExpiry] = useState('');

  // App Settings form state
  const [psxForUsers, setPsxForUsers] = useState(settings.psxEnabledForUsers);
  const [waNumber, setWaNumber] = useState(settings.whatsappNumber);
  const [supEmail, setSupEmail] = useState(settings.supportEmail);

  useEffect(() => {
    setPsxForUsers(settings.psxEnabledForUsers);
    setWaNumber(settings.whatsappNumber);
    setSupEmail(settings.supportEmail);
  }, [settings]);

  useEffect(() => {
    const unsubUsers = subscribeAllUsers(setUsers);
    const unsubCoupons = subscribeAllCoupons(setCoupons);
    return () => {
      unsubUsers();
      unsubCoupons();
    };
  }, []);

  const showNotice = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const computedUsers = useMemo(() => {
    const now = Date.now();
    return users
      .map((u) => {
        const trialEnd = timestampToMs(u.trialEndsAt) + (u.referralBonusDays || 0) * 86400000;
        const subEnd = timestampToMs(u.subscriptionEndsAt);
        const effEnd = Math.max(trialEnd, subEnd);
        const derivedState: 'trial' | 'active' | 'expired' | 'blocked' =
          u.status === 'blocked'
            ? 'blocked'
            : u.status === 'expired' || effEnd <= now
              ? 'expired'
              : u.status === 'active' && subEnd > now
                ? 'active'
                : 'trial';
        const daysLeft = Math.max(0, Math.ceil((effEnd - now) / 86400000));
        return { user: u, derivedState, effEnd, daysLeft };
      })
      .filter(({ user, derivedState }) => {
        if (statusFilter !== 'all' && derivedState !== statusFilter) return false;
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          user.email.toLowerCase().includes(q) ||
          user.displayName.toLowerCase().includes(q) ||
          user.referralCode.toLowerCase().includes(q) ||
          (user.referredBy || '').toLowerCase().includes(q)
        );
      });
  }, [users, search, statusFilter]);

  const stats = useMemo(() => {
    const now = Date.now();
    let activePaid = 0;
    let activeTrial = 0;
    let expired = 0;
    users.forEach((u) => {
      const subEnd = timestampToMs(u.subscriptionEndsAt);
      const trialEnd = timestampToMs(u.trialEndsAt) + (u.referralBonusDays || 0) * 86400000;
      if (u.status === 'blocked') return;
      if (u.status === 'active' && subEnd > now) activePaid++;
      else if (trialEnd > now && u.status !== 'expired') activeTrial++;
      else expired++;
    });
    return { total: users.length, activePaid, activeTrial, expired };
  }, [users]);

  const handleActivate = async (u: UserProfile, days: number) => {
    const chosenPlan = selectedPlanMap[u.uid] || (u.plan === 'india_pro' ? 'india_pro' : 'global_all');
    try {
      await adminActivatePlan(u, chosenPlan, days, { allowPsx: psxForUsers });
      showNotice(`Activated ${chosenPlan === 'india_pro' ? 'India Pro' : 'Global All-Access'} (+${days} days) for ${u.email}`);
    } catch (e: any) {
      showNotice(`Failed: ${e?.message || 'Permission error'}`);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = cCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const numVal = Number(cValue);
    const numMax = Number(cMaxUses) || 0;
    if (!cleanCode || cleanCode.length < 3 || isNaN(numVal) || numVal <= 0) {
      showNotice('Enter a valid coupon code (min 3 chars) and positive discount value.');
      return;
    }
    try {
      await adminSaveCoupon({
        code: cleanCode,
        type: cType,
        value: numVal,
        applicablePlan: cPlan,
        active: true,
        maxUses: numMax,
        usedCount: 0,
        description: cDesc || 'Promotional discount',
        expiresAt: cExpiry ? Timestamp.fromDate(new Date(`${cExpiry}T23:59:59`)) : null,
        isNew: true,
      });
      setCCode('');
      showNotice(`Created coupon ${cleanCode}`);
    } catch (err: any) {
      showNotice(`Error creating coupon: ${err?.message || 'Error'}`);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminSaveAppSettings({
        psxEnabledForUsers: psxForUsers,
        whatsappNumber: waNumber,
        supportEmail: supEmail,
      });
      showNotice('App settings saved & applied live for all users.');
    } catch (err: any) {
      showNotice(`Error saving settings: ${err?.message || 'Error'}`);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#0a0c0f]">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#1e222d] pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-[#00ff9d]/15 text-[#00ff9d]">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">Owner Admin Console</h2>
              <p className="text-xs text-[#848e9c]">
                Manage user subscriptions, UPI renewals, coupon codes, and PSX visibility
              </p>
            </div>
          </div>

          <div className="inline-flex bg-[#131722] border border-[#2a2e39] rounded-lg p-1 self-start">
            <button
              type="button"
              onClick={() => setTab('users')}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors',
                tab === 'users' ? 'bg-[#2962ff] text-white' : 'text-[#848e9c] hover:text-white'
              )}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Users ({stats.total})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('coupons')}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors',
                tab === 'coupons' ? 'bg-[#2962ff] text-white' : 'text-[#848e9c] hover:text-white'
              )}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>Coupons ({coupons.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('settings')}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors',
                tab === 'settings' ? 'bg-[#2962ff] text-white' : 'text-[#848e9c] hover:text-white'
              )}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Market &amp; Contact</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div className="px-4 py-2.5 rounded-lg bg-[#10b981]/15 border border-[#10b981]/40 text-xs font-semibold text-[#00ff9d]">
            {feedback}
          </div>
        )}

        {/* KPI Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 tabular-nums">
          <div className="p-4 rounded-xl bg-[#131722] border border-[#1e222d]">
            <div className="text-xs text-[#848e9c]">Total Users</div>
            <div className="text-2xl font-bold font-mono text-white mt-1">{stats.total}</div>
          </div>
          <div className="p-4 rounded-xl bg-[#131722] border border-[#1e222d]">
            <div className="text-xs text-[#848e9c]">Active Paid</div>
            <div className="text-2xl font-bold font-mono text-[#00ff9d] mt-1">{stats.activePaid}</div>
          </div>
          <div className="p-4 rounded-xl bg-[#131722] border border-[#1e222d]">
            <div className="text-xs text-[#848e9c]">Active 7-Day Trials</div>
            <div className="text-2xl font-bold font-mono text-[#ffaa00] mt-1">{stats.activeTrial}</div>
          </div>
          <div className="p-4 rounded-xl bg-[#131722] border border-[#1e222d]">
            <div className="text-xs text-[#848e9c]">Expired / Awaiting UPI</div>
            <div className="text-2xl font-bold font-mono text-[#ef5350] mt-1">{stats.expired}</div>
          </div>
        </div>

        {tab === 'users' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3 justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-[#848e9c] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search email, name, or referral code..."
                  className="w-full rounded-lg bg-[#131722] border border-[#2a2e39] pl-9 pr-3 py-2 text-xs text-white placeholder-[#5d606b] focus:outline-none focus:border-[#2962ff]"
                />
              </div>
              <div className="flex items-center gap-1 bg-[#131722] border border-[#2a2e39] rounded-lg p-1 self-start">
                {(['all', 'trial', 'active', 'expired', 'blocked'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatusFilter(s)}
                    className={cn(
                      'px-2.5 py-1 rounded text-xs font-semibold capitalize transition-colors',
                      statusFilter === s ? 'bg-[#2a2e39] text-white' : 'text-[#848e9c] hover:text-white'
                    )}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-[#131722] border border-[#1e222d] overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#1e222d] text-[#848e9c] bg-[#10141d]">
                    <th className="py-3 px-4 font-semibold">User</th>
                    <th className="py-3 px-3 font-semibold">Status &amp; Expiry</th>
                    <th className="py-3 px-3 font-semibold">Referral</th>
                    <th className="py-3 px-3 font-semibold">Assign Plan</th>
                    <th className="py-3 px-4 font-semibold">Quick Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e222d]">
                  {computedUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-[#848e9c]">
                        No matching users found.
                      </td>
                    </tr>
                  ) : (
                    computedUsers.map(({ user, derivedState, effEnd, daysLeft }) => {
                      const chosenPlan =
                        selectedPlanMap[user.uid] ||
                        (user.plan === 'india_pro' ? 'india_pro' : 'global_all');
                      return (
                        <tr key={user.uid} className="hover:bg-[#1e222d]/40">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-white">{user.displayName}</div>
                            <div className="font-mono text-[11px] text-[#848e9c]">{user.email}</div>
                          </td>
                          <td className="py-3 px-3 tabular-nums">
                            <div className="font-semibold">
                              <span
                                className={cn(
                                  derivedState === 'active'
                                    ? 'text-[#00ff9d]'
                                    : derivedState === 'trial'
                                      ? 'text-[#ffaa00]'
                                      : 'text-[#ef5350]'
                                )}
                              >
                                {derivedState.toUpperCase()}
                              </span>
                              <span className="text-[#848e9c] font-normal">
                                {' · '}
                                {user.plan === 'india_pro'
                                  ? 'India Pro'
                                  : user.plan === 'global_all'
                                    ? 'Global All'
                                    : 'Trial'}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#848e9c] font-mono">
                              {effEnd > 0 ? new Date(effEnd).toLocaleDateString() : '—'} ({daysLeft}d left)
                            </div>
                          </td>
                          <td className="py-3 px-3 text-[11px] font-mono">
                            <div className="text-white">{user.referralCode}</div>
                            {user.referredBy && (
                              <div className="text-[#00ff9d]">Ref by: {user.referredBy}</div>
                            )}
                            {user.referralBonusDays > 0 && (
                              <div className="text-[#ffaa00]">+{user.referralBonusDays}d bonus</div>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <select
                              value={chosenPlan}
                              onChange={(e) =>
                                setSelectedPlanMap((prev) => ({
                                  ...prev,
                                  [user.uid]: e.target.value as 'india_pro' | 'global_all',
                                }))
                              }
                              className="rounded bg-[#0a0c0f] border border-[#2a2e39] px-2 py-1 text-xs text-white focus:outline-none focus:border-[#2962ff]"
                            >
                              <option value="india_pro">India Pro (₹999)</option>
                              <option value="global_all">Global All (₹1,499)</option>
                            </select>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleActivate(user, 30)}
                                className="px-2 py-1 rounded bg-[#00ff9d]/15 hover:bg-[#00ff9d]/25 text-[#00ff9d] font-semibold whitespace-nowrap"
                              >
                                +1 Mo
                              </button>
                              <button
                                type="button"
                                onClick={() => handleActivate(user, 90)}
                                className="px-2 py-1 rounded bg-[#00ff9d]/15 hover:bg-[#00ff9d]/25 text-[#00ff9d] font-semibold whitespace-nowrap"
                              >
                                +3 Mo
                              </button>
                              <button
                                type="button"
                                onClick={() => handleActivate(user, 365)}
                                className="px-2 py-1 rounded bg-[#2962ff]/20 hover:bg-[#2962ff]/35 text-[#60a5fa] font-semibold whitespace-nowrap"
                              >
                                +1 Yr
                              </button>
                              <button
                                type="button"
                                onClick={() => adminGrantReferralBonusDays(user, 7)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#ffaa00]/15 hover:bg-[#ffaa00]/25 text-[#ffaa00] font-semibold whitespace-nowrap"
                                title="Grant +7 referral bonus days"
                              >
                                <Gift className="w-3 h-3" />
                                <span>+7d</span>
                              </button>
                              <div className="inline-flex items-center gap-1">
                                <input
                                  type="number"
                                  min={1}
                                  max={1825}
                                  placeholder="Days"
                                  value={customDaysMap[user.uid] || ''}
                                  onChange={(e) =>
                                    setCustomDaysMap((prev) => ({ ...prev, [user.uid]: e.target.value }))
                                  }
                                  className="w-14 rounded bg-[#0a0c0f] border border-[#2a2e39] px-1.5 py-1 text-[11px] font-mono text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const d = parseInt(customDaysMap[user.uid] || '0', 10);
                                    if (d > 0) handleActivate(user, d);
                                  }}
                                  className="px-2 py-1 rounded bg-[#1e222d] hover:bg-[#2a2e39] text-white font-semibold"
                                >
                                  Set
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  adminSetUserStatus(
                                    user.uid,
                                    user.status === 'blocked' ? 'expired' : 'blocked'
                                  )
                                }
                                className="px-2 py-1 rounded bg-red-500/15 hover:bg-red-500/25 text-red-400 font-semibold whitespace-nowrap"
                              >
                                {user.status === 'blocked' ? 'Unblock' : 'Block'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'coupons' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleCreateCoupon}
              className="lg:col-span-4 rounded-xl bg-[#131722] border border-[#1e222d] p-5 space-y-4 self-start"
            >
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#00ff9d]" />
                <span>Create Discount Coupon</span>
              </h3>

              <div>
                <label className="block text-xs text-[#848e9c] mb-1">Coupon Code</label>
                <input
                  type="text"
                  value={cCode}
                  onChange={(e) => setCCode(e.target.value.toUpperCase())}
                  placeholder="e.g. FOUNDER20"
                  maxLength={24}
                  required
                  className="w-full rounded-lg bg-[#0a0c0f] border border-[#2a2e39] px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#00ff9d]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#848e9c] mb-1">Discount Type</label>
                  <select
                    value={cType}
                    onChange={(e) => setCType(e.target.value as 'percent' | 'flat')}
                    className="w-full rounded-lg bg-[#0a0c0f] border border-[#2a2e39] px-3 py-2 text-xs text-white"
                  >
                    <option value="percent">% Off</option>
                    <option value="flat">Flat ₹ Off</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#848e9c] mb-1">Value</label>
                  <input
                    type="number"
                    min={1}
                    value={cValue}
                    onChange={(e) => setCValue(e.target.value)}
                    required
                    className="w-full rounded-lg bg-[#0a0c0f] border border-[#2a2e39] px-3 py-2 text-xs font-mono text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#848e9c] mb-1">Valid On Plan</label>
                  <select
                    value={cPlan}
                    onChange={(e) => setCPlan(e.target.value as 'all' | 'india_pro' | 'global_all')}
                    className="w-full rounded-lg bg-[#0a0c0f] border border-[#2a2e39] px-3 py-2 text-xs text-white"
                  >
                    <option value="all">All Plans</option>
                    <option value="india_pro">India Pro Only</option>
                    <option value="global_all">Global All-Access Only</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#848e9c] mb-1">Max Uses (0=Unlim)</label>
                  <input
                    type="number"
                    min={0}
                    value={cMaxUses}
                    onChange={(e) => setCMaxUses(e.target.value)}
                    className="w-full rounded-lg bg-[#0a0c0f] border border-[#2a2e39] px-3 py-2 text-xs font-mono text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#848e9c] mb-1">Expiry Date (Optional)</label>
                <input
                  type="date"
                  value={cExpiry}
                  onChange={(e) => setCExpiry(e.target.value)}
                  className="w-full rounded-lg bg-[#0a0c0f] border border-[#2a2e39] px-3 py-2 text-xs font-mono text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-[#848e9c] mb-1">Description</label>
                <input
                  type="text"
                  value={cDesc}
                  onChange={(e) => setCDesc(e.target.value)}
                  maxLength={160}
                  className="w-full rounded-lg bg-[#0a0c0f] border border-[#2a2e39] px-3 py-2 text-xs text-white"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-lg bg-[#00ff9d] hover:bg-[#00e68d] text-black font-bold text-xs transition-colors"
              >
                Create Coupon
              </button>
            </form>

            <div className="lg:col-span-8 rounded-xl bg-[#131722] border border-[#1e222d] overflow-x-auto self-start">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#1e222d] text-[#848e9c] bg-[#10141d]">
                    <th className="py-3 px-4 font-semibold">Code</th>
                    <th className="py-3 px-3 font-semibold">Discount</th>
                    <th className="py-3 px-3 font-semibold">Plan</th>
                    <th className="py-3 px-3 font-semibold">Usage</th>
                    <th className="py-3 px-4 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e222d]">
                  {coupons.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-[#848e9c]">
                        No coupons created yet. Create a launch code like FOUNDER20 on the left.
                      </td>
                    </tr>
                  ) : (
                    coupons.map((c) => (
                      <tr key={c.code} className="hover:bg-[#1e222d]/40">
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-white">{c.code}</div>
                          <div className="text-[11px] text-[#848e9c]">{c.description}</div>
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-[#00ff9d] tabular-nums">
                          {c.type === 'percent' ? `${c.value}% OFF` : `₹${c.value} OFF`}
                        </td>
                        <td className="py-3 px-3 text-[#d1d4dc]">
                          {c.applicablePlan === 'all'
                            ? 'All Plans'
                            : c.applicablePlan === 'india_pro'
                              ? 'India Pro'
                              : 'Global All'}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-[#848e9c]">
                          {c.usedCount} / {c.maxUses || '∞'}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                adminSaveCoupon({
                                  ...c,
                                  active: !c.active,
                                  isNew: false,
                                })
                              }
                              className={cn(
                                'inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold',
                                c.active
                                  ? 'bg-[#10b981]/15 text-[#10b981]'
                                  : 'bg-[#2a2e39] text-[#848e9c]'
                              )}
                            >
                              {c.active ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                              <span>{c.active ? 'Active' : 'Paused'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => adminDeleteCoupon(c.code)}
                              className="p-1.5 rounded text-[#848e9c] hover:text-[#ef5350] hover:bg-red-500/10"
                              title="Delete coupon"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'settings' && (
          <form
            onSubmit={handleSaveSettings}
            className="max-w-xl rounded-xl bg-[#131722] border border-[#1e222d] p-6 space-y-5"
          >
            <h3 className="text-base font-bold text-white">Market Visibility &amp; Support Settings</h3>

            <label className="flex items-start justify-between gap-4 p-4 rounded-lg bg-[#0a0c0f] border border-[#2a2e39] cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-white">Enable PSX &amp; PSX Halal for Regular Users</div>
                <p className="text-xs text-[#848e9c] mt-0.5">
                  When OFF, only Admin accounts see Pakistan Stock Exchange (PSX &amp; PSX Halal) for testing. Regular users see India, US, and Crypto only.
                </p>
              </div>
              <input
                type="checkbox"
                checked={psxForUsers}
                onChange={(e) => setPsxForUsers(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#00ff9d]"
              />
            </label>

            <div>
              <label className="block text-xs font-semibold text-[#d1d4dc] mb-1">
                WhatsApp Number (with country code, digits only)
              </label>
              <input
                type="text"
                value={waNumber}
                onChange={(e) => setWaNumber(e.target.value.replace(/\D/g, ''))}
                placeholder="919619048121"
                required
                className="w-full rounded-lg bg-[#0a0c0f] border border-[#2a2e39] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-[#00ff9d]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#d1d4dc] mb-1">
                Support &amp; Renewal Email ID
              </label>
              <input
                type="email"
                value={supEmail}
                onChange={(e) => setSupEmail(e.target.value)}
                placeholder="aarifwaghoo@gmail.com"
                required
                className="w-full rounded-lg bg-[#0a0c0f] border border-[#2a2e39] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-[#00ff9d]"
              />
            </div>

            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-[#00ff9d] hover:bg-[#00e68d] text-black font-bold text-xs transition-colors"
            >
              Save Settings Live
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
