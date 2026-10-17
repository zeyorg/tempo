// Real addresses can use non-ASCII letters ("josé@example.com", "bücher.de").
// Any non-ASCII character is allowed here; the server has the final say.
const LOCAL_PART_PATTERN = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~\u0080-\uFFFF-]+$/;
const DOMAIN_LABEL_PATTERN = /^[A-Za-z0-9\u0080-\uFFFF](?:[A-Za-z0-9\u0080-\uFFFF-]*[A-Za-z0-9\u0080-\uFFFF])?$/;

export function isValidEmail(value: string): boolean {
  const email = value.trim();
  if (email.length > 254) return false;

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
