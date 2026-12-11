// Pure form validation for login / signup. Kept free of React and Supabase so it is easy to test.

export type AuthErrorKey = "emailInvalid" | "passwordShort" | "passwordMismatch" | "consentRequired";

export const MIN_PASSWORD_LENGTH = 8;

// Deliberately simple: one "@", something on both sides, a dot in the domain, no spaces.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateLogin(email: string, password: string): AuthErrorKey | null {
  if (!EMAIL_RE.test(normalizeEmail(email))) return "emailInvalid";
  if (password.length < 1) return "passwordShort";
  return null;
}

/** `consented`: the user ticked the box agreeing to the privacy policy and storage outside Egypt. Defaults to true for callers that don't ask. */
export function validateSignup(email: string, password: string, confirm: string, consented = true): AuthErrorKey | null {
  if (!EMAIL_RE.test(normalizeEmail(email))) return "emailInvalid";
  if (password.length < MIN_PASSWORD_LENGTH) return "passwordShort";
  if (password !== confirm) return "passwordMismatch";
  if (!consented) return "consentRequired";
  return null;
}
