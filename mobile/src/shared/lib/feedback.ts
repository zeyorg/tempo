import type { TablesInsert } from '../../supabase/types.gen';

// Mirrors the not_really_feedback.body CHECK (1 to 1000 characters).
export const FEEDBACK_MAX_LENGTH = 1000;

export type FeedbackInsert = TablesInsert<'not_really_feedback'>;

// The slice of the Supabase client this module uses, so tests can inject a fake.
export type FeedbackClient = {
  from(table: 'not_really_feedback'): {
    insert(row: FeedbackInsert): PromiseLike<{ error: unknown }>;
  };
};

export type FeedbackResult = { ok: true } | { ok: false; reason: 'signed_out' | 'invalid' | 'retry' };

// Array.from splits by code point, which is how Postgres char_length counts; .length counts UTF-16 units.
export function feedbackLength(text: string): number {
  return Array.from(text).length;
}

/** The trimmed body when it can be stored, or null when it is blank or over the limit. */
export function feedbackBody(text: string): string | null {
  const body = text.trim();
  const length = feedbackLength(body);
  return length >= 1 && length <= FEEDBACK_MAX_LENGTH ? body : null;
}

export async function submitFeedback(
  deps: { client: FeedbackClient; track: (event: 'feedback_sent') => unknown },
  input: { userId: string | null; text: string; appVersion: string; platform: string },
): Promise<FeedbackResult> {
  if (!input.userId) return { ok: false, reason: 'signed_out' };
  const body = feedbackBody(input.text);
  if (body === null) return { ok: false, reason: 'invalid' };
  try {
    // No .select() after the insert: the table grants no read to app roles.
    const { error } = await deps.client.from('not_really_feedback').insert({
      user_id: input.userId,
      body,
      app_version: input.appVersion,
      platform: input.platform,
    });
    if (error) return { ok: false, reason: 'retry' };
  } catch {
    return { ok: false, reason: 'retry' };
  }
  try {
    deps.track('feedback_sent');
  } catch {
    // Analytics is best-effort: a saved row must never read as a failed send.
  }
  return { ok: true };
}

export async function submitFeedbackForCurrentOwner(
  deps: {
    client: FeedbackClient;
    track: (event: 'feedback_sent') => unknown;
    getSyncUserId: () => Promise<string | null>;
    getCurrentOwnerId: () => string | null;
    isAccountBoundaryInProgress: () => boolean;
  },
  input: { expectedOwnerId: string | null; text: string; appVersion: string; platform: string },
): Promise<FeedbackResult> {
  const { expectedOwnerId } = input;
  if (!expectedOwnerId || deps.isAccountBoundaryInProgress() || deps.getCurrentOwnerId() !== expectedOwnerId) {
    return { ok: false, reason: 'signed_out' };
  }

  const userId = await deps.getSyncUserId();
  if (
    userId !== expectedOwnerId ||
    deps.getCurrentOwnerId() !== expectedOwnerId ||
    deps.isAccountBoundaryInProgress()
  ) {
    return { ok: false, reason: 'signed_out' };
  }

  return submitFeedback(
    { client: deps.client, track: deps.track },
    { userId: expectedOwnerId, text: input.text, appVersion: input.appVersion, platform: input.platform },
  );
}
