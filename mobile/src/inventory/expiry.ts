// Expiry labels, worked out on the phone from the item's dates and the local "today".
// Rules: docs/frontend-notes.md ("Expiry labels").

import type { Item } from '@/api/client';

export type ExpiryStatus = 'expired' | 'soon' | 'fine';

type ExpiryFields = Pick<Item, 'expires_on' | 'expires_on_latest' | 'expiry_estimated'>;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// new Date('2026-12-07') is read as midnight UTC, which is still Dec 6 in US time zones.
// Building the date from its parts gives local midnight instead.
export function parseLocalDate(isoDate: string): Date {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(year, month - 1, day);
}

// The reverse: a Date as local "YYYY-MM-DD". Not toISOString(), which converts to UTC
// first, so an evening in the US would come out as tomorrow's date.
export function toIsoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function localToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

// Whole days from today to the date: 0 = today, -1 = yesterday. Math.round absorbs the
// 23- or 25-hour days around daylight saving changes.
function daysUntil(isoDate: string, today: Date): number {
  return Math.round((parseLocalDate(isoDate).getTime() - today.getTime()) / MS_PER_DAY);
}

export function expiryStatus(item: ExpiryFields, today: Date = localToday()): ExpiryStatus {
  if (!item.expires_on) return 'fine';
  const early = daysUntil(item.expires_on, today);
  // A confirmed date has no late end, so its range is a single day.
  const late = item.expires_on_latest ? daysUntil(item.expires_on_latest, today) : early;

  if (late < 0) return 'expired';
  if (early <= 1) return 'soon'; // today, tomorrow, or inside an estimate's range
  return 'fine';
}

export function expiryLabel(item: ExpiryFields, today: Date = localToday()): string {
  if (!item.expires_on) return 'No date';
  const days = daysUntil(item.expires_on, today);

  if (expiryStatus(item, today) === 'expired') {
    const lateDays = item.expires_on_latest ? daysUntil(item.expires_on_latest, today) : days;
    return lateDays === -1 ? 'Expired yesterday' : `Expired ${-lateDays} days ago`;
  }
  if (item.expiry_estimated) {
    // Today is inside the estimated range: no single day to count down to.
    if (days <= 0) return 'Use soon';
    return days === 1 ? '~1 day left' : `~${days} days left`;
  }
  if (days === 0) return 'Expires today';
  if (days === 1) return 'Expires tomorrow';
  return `${days} days left`;
}
