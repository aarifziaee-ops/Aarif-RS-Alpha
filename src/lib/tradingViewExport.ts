/**
 * Formats symbols for TradingView's Watchlist Import (.txt) format
 * and triggers a clean browser download.
 */
export function formatTradingViewSymbol(rawSymbol: string): string {
  const s = rawSymbol.trim().toUpperCase();
  if (!s) return '';
  if (s.endsWith('.NS')) {
    return `NSE:${s.replace(/\.NS$/, '')}`;
  }
  if (s.endsWith('.BO')) {
    return `BSE:${s.replace(/\.BO$/, '')}`;
  }
  if (s.endsWith('.KA')) {
    return `PSX:${s.replace(/\.KA$/, '')}`;
  }
  if (s.endsWith('-USD')) {
    return `CRYPTO:${s.replace(/-USD$/, '')}USD`;
  }
  if (s.startsWith('^')) {
    return s;
  }
  return s;
}

export function exportTradingViewWatchlist(symbols: string[], filePrefix = 'aarif_alpha_tv_watchlist'): number {
  const formatted = Array.from(
    new Set(
      symbols
        .map(formatTradingViewSymbol)
        .filter((sym) => sym.length > 0 && !sym.startsWith('^'))
    )
  );

  if (formatted.length === 0) return 0;

  const content = formatted.join(',\n');
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateStr = new Date().toISOString().split('T')[0];
  link.setAttribute('href', url);
  link.setAttribute('download', `${filePrefix}_${dateStr}.txt`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return formatted.length;
}
