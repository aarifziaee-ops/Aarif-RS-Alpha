import React from 'react';
import { Clock, MessageCircle, ArrowUpRight, X } from 'lucide-react';
import { AccessEvaluation, AppSettings } from '../lib/subscription';

interface RenewalBannerProps {
  access: AccessEvaluation;
  userEmail: string;
  settings: AppSettings;
  onOpenUpgrade: () => void;
  onDismiss: () => void;
}

export function RenewalBanner({
  access,
  userEmail,
  settings,
  onOpenUpgrade,
  onDismiss,
}: RenewalBannerProps) {
  if (!access.isExpiringSoon) return null;

  const label = access.isTrial ? 'free trial' : 'subscription';
  const timeText =
    access.daysRemaining <= 1
      ? access.hoursRemaining <= 1
        ? 'less than 1 hour'
        : `${access.hoursRemaining} hours`
      : `${access.daysRemaining} days`;

  const waMessage = encodeURIComponent(
    `Hi, my Aarif RS Alpha ${label} expires in ${timeText}. Registered email: ${userEmail}. Please share UPI details to renew my plan.`
  );
  const waHref = `https://wa.me/${settings.whatsappNumber.replace(/\D/g, '')}?text=${waMessage}`;

  return (
    <div className="bg-[#1b160b] border-b border-[#ffaa00]/40 px-3 sm:px-5 py-2 text-xs text-[#fcd34d] flex flex-wrap items-center justify-between gap-2 shrink-0 z-20">
      <div className="flex items-center gap-2 min-w-0">
        <Clock className="w-4 h-4 text-[#ffaa00] shrink-0" />
        <p className="text-[11px] sm:text-xs leading-snug">
          Your {label} ends in <strong className="text-white tabular-nums">{timeText}</strong>. Renew via UPI on WhatsApp or apply a discount coupon to keep uninterrupted access.
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded bg-[#00ff9d] hover:bg-[#00e68d] px-2.5 py-1 text-[11px] font-bold text-black transition-colors whitespace-nowrap"
        >
          <MessageCircle className="w-3.5 h-3.5" />
          <span>Renew on WhatsApp</span>
        </a>
        <button
          type="button"
          onClick={onOpenUpgrade}
          className="inline-flex items-center gap-1 rounded bg-[#2a2e39] hover:bg-[#363c4e] border border-[#434651] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors whitespace-nowrap"
        >
          <span>View Plans</span>
          <ArrowUpRight className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="p-1 text-[#848e9c] hover:text-white rounded"
          title="Dismiss reminder"
          aria-label="Dismiss reminder"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
