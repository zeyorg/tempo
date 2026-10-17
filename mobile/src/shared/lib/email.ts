// Real addresses can use non-ASCII letters ("josé@example.com", "bücher.de").
// Non-ASCII characters are allowed except C1 controls and surrogate pairs
// (emoji). Whitespace and invisible format characters are rejected separately
// below. The server has the final say.
const LOCAL_PART_PATTERN = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~\u00A0-\uD7FF\uE000-\uFFFF-]+$/;
const DOMAIN_LABEL_PATTERN = /^[A-Za-z0-9\u00A0-\uD7FF\uE000-\uFFFF](?:[A-Za-z0-9\u00A0-\uD7FF\uE000-\uFFFF-]*[A-Za-z0-9\u00A0-\uD7FF\uE000-\uFFFF])?$/;
// Whitespace (including U+00A0, U+3000, U+2028, U+FEFF) and invisible format
// characters (zero-width, bidi controls, soft hyphen) never belong in an address.
const WHITESPACE_OR_INVISIBLE = /[\s\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/;

export function isValidEmail(value: string): boolean {
  const email = value.trim();
  if (email.length > 254) return false;
  if (WHITESPACE_OR_INVISIBLE.test(email)) return false;

  const parts = email.split('@');
  if (parts.length !== 2) return false;
  const [localPart, domain] = parts;
  if (
    !localPart
    || localPart.length > 64
    || !LOCAL_PART_PATTERN.test(localPart)
    || localPart.startsWith('.')
    || localPart.endsWith('.')
    || localPart.includes('..')
  ) return false;

  const labels = domain.split('.');
  return domain.length <= 253
    && labels.length >= 2
    && labels.every(label => label.length <= 63 && DOMAIN_LABEL_PATTERN.test(label));
}

export async function runEmailSubmit({
  guard,
  setLoading,
  operation,
  onUnexpectedError,
}: {
  guard: { current: boolean };
  setLoading: (loading: boolean) => void;
  operation: () => Promise<void>;
  onUnexpectedError: () => void;
}): Promise<boolean> {
  if (guard.current) return false;
  guard.current = true;
  setLoading(true);
  try {
    await operation();
    return true;
  } catch {
    onUnexpectedError();
    return false;
  } finally {
    guard.current = false;
    setLoading(false);
  }
}
