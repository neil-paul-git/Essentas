// Password rules, shown as a live checklist on the sign-up screen.
// Supabase enforces the same rules server-side (Dashboard -> Auth -> Email: minimum length 8,
// "Letters and digits"). This copy is only for instant feedback; keep the two in sync.
export const PASSWORD_RULES = [
  { label: 'At least 8 characters', test: (pw: string) => pw.length >= 8 },
  { label: 'At least one letter', test: (pw: string) => /[A-Za-z]/.test(pw) },
  { label: 'At least one number', test: (pw: string) => /[0-9]/.test(pw) },
] as const;

export function isValidPassword(password: string): boolean {
  return PASSWORD_RULES.every((rule) => rule.test(password));
}
