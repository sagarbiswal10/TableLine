/**
 * Formats a numeric price strictly for UI display (never stored as formatted string in DB).
 */
export function formatPrice(amount: number, currency: string = 'INR'): string {
  const safeAmount = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const hasDecimals = Math.round(safeAmount * 100) % 100 !== 0;

  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currency || 'INR',
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: 2,
    }).format(safeAmount);
  } catch {
    const formatted = hasDecimals ? safeAmount.toFixed(2) : String(Math.round(safeAmount));
    return `${currency} ${formatted}`;
  }
}

export function getCurrencySymbol(currency: string = 'INR'): string {
  try {
    const parts = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currency || 'INR',
      currencyDisplay: 'narrowSymbol',
    }).formatToParts(0);
    return parts.find((p) => p.type === 'currency')?.value ?? currency;
  } catch {
    return currency === 'INR' ? '₹' : `${currency} `;
  }
}

/**
 * Parses a user-entered numeric string into a clean non-negative finite number.
 * Returns NaN if invalid.
 */
export function parseNumericPrice(raw: string | number): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? Math.round(raw * 100) / 100 : Number.NaN;
  }
  const cleaned = raw.trim().replace(/,/g, '');
  if (!cleaned) return Number.NaN;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return Number.NaN;
  return Math.round(parsed * 100) / 100;
}
