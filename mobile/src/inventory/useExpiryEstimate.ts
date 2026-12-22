import { useEffect, useState } from 'react';

import { ApiError, estimateExpiry, type EstimateInput } from '@/api/client';

const DEBOUNCE_MS = 300; // wait for a pause in typing, like the suggestions do
const MIN_LENGTH = 2;

export type EstimateState =
  | { kind: 'idle' } // nothing to ask yet: no name typed, or not enabled
  | { kind: 'loading' }
  | { kind: 'date'; date: string } // "YYYY-MM-DD"
  | { kind: 'none' }; // the server can't estimate this food in this place

// The date the server would fill in for the food on the add form. Asking the server keeps
// the matching rules (canned food, for one) in one place.
export function useExpiryEstimate(
  { name: text, location, foodkeeperId, barcode }: EstimateInput,
  enabled: boolean,
): EstimateState {
  const name = text.trim();
  const asking = enabled && name.length >= MIN_LENGTH;
  const key = `${location}:${foodkeeperId ?? ''}:${name}`;
  const [result, setResult] = useState<{ key: string; date: string | null } | null>(null);

  useEffect(() => {
    if (!asking) return;
    let active = true; // ignore a late answer for an earlier name or place
    const timer = setTimeout(() => {
      estimateExpiry({ name, location, foodkeeperId, barcode })
        .then((estimate) => active && setResult({ key, date: estimate.expires_on }))
        .catch((error: unknown) => {
          // 404 is the normal "no such food". For anything else, null is the cautious answer
          // too: the form then suggests adding a date.
          if (!(error instanceof ApiError && error.status === 404)) {
            console.warn('Expiry estimate failed:', error);
          }
          if (active) setResult({ key, date: null });
        });
    }, DEBOUNCE_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [name, location, foodkeeperId, barcode, key, asking]);

  if (!asking) return { kind: 'idle' };
  if (result?.key !== key) return { kind: 'loading' }; // no answer yet for these inputs
  return result.date ? { kind: 'date', date: result.date } : { kind: 'none' };
}
