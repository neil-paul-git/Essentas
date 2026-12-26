// Quantities as the user types and sees them, in text fields.

// Accept "1,5" too: many keyboards outside the US type a decimal comma.
export function parseAmount(text: string): number {
  return Number(text.replace(',', '.'));
}

// Two decimals, matching the server (QUANTITY_DECIMALS in backend/app/services/items.py).
export function roundAmount(amount: number): number {
  return Math.round(amount * 100) / 100;
}
