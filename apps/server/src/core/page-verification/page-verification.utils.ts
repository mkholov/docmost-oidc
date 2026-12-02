import { PeriodUnit, VerificationStatus } from './page-verification.dto';

/**
 * A verification is "expiring" during the last quarter of its period,
 * but at most during the last week before its expiry.
 */
export const EXPIRING_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export function expiringWindowMs(
  verifiedAt: Date | string | null,
  expiresAt: Date | string | null,
): number {
  if (!verifiedAt || !expiresAt) return EXPIRING_WINDOW_MS;
  const period = new Date(expiresAt).getTime() - new Date(verifiedAt).getTime();
  return Math.max(0, Math.min(EXPIRING_WINDOW_MS, period / 4));
}

export function addPeriod(
  from: Date,
  amount: number | null | undefined,
  unit: PeriodUnit | string | null | undefined,
): Date | null {
  if (!amount || !unit) return null;
  const d = new Date(from.getTime());
  switch (unit) {
    case 'day':
      d.setUTCDate(d.getUTCDate() + amount);
      break;
    case 'week':
      d.setUTCDate(d.getUTCDate() + amount * 7);
      break;
    case 'month':
      d.setUTCMonth(d.getUTCMonth() + amount);
      break;
    case 'year':
      d.setUTCFullYear(d.getUTCFullYear() + amount);
      break;
    default:
      return null;
  }
  return d;
}

export function computeStatus(
  v: {
    verifiedAt: Date | string | null;
    expiresAt: Date | string | null;
    invalidatedAt: Date | string | null;
  },
  now = new Date(),
): VerificationStatus {
  if (v.invalidatedAt || !v.verifiedAt) return 'invalidated';
  if (!v.expiresAt) return 'verified';
  const expiresAt = new Date(v.expiresAt).getTime();
  if (expiresAt <= now.getTime()) return 'expired';
  if (
    expiresAt - now.getTime() <=
    expiringWindowMs(v.verifiedAt, v.expiresAt)
  ) {
    return 'expiring';
  }
  return 'verified';
}
