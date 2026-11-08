// Binds one deletion attempt to its local marker and remote response. The id is
// an identifier, not a secret: it only has to be unique enough that a delayed
// response from one attempt cannot be applied to another.
const OPERATION_ID_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;
let sequence = 0;

export function createAccountDeletionOperationId(
  now: number = Date.now(),
  random: () => number = Math.random,
): string {
  sequence = (sequence + 1) % 1_000_000;
  const entropy = Math.floor(random() * 0x1_0000_0000).toString(36).padStart(7, '0');
  return `del-${now.toString(36)}-${sequence.toString(36)}-${entropy}`;
}

export function isAccountDeletionOperationId(value: unknown): value is string {
  return typeof value === 'string' && OPERATION_ID_PATTERN.test(value);
}
