import { UserState } from '../shared/types';

export const USER_STATE_KEY = 'tempo_user_state';
export const ACCOUNT_RESET_PENDING_KEY = 'tempo_account_reset_pending';

const STORAGE_VERSION = 2;
const RESET_MARKER_VERSION = 1;
export type CacheOwner = string | null | 'legacy-unknown';

interface PendingResetMarker {
  version: 1;
  status: 'pending';
  freshState: UserState;
}

interface CancelledResetMarker {
  version: 1;
  status: 'cancelled';
}

export interface LoadedUserState {
  state: UserState;
  ownerId: CacheOwner;
}

export interface UserStateStorageBackend {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isUserState(value: unknown): value is UserState {
  return (
    isRecord(value) &&
    Array.isArray(value.sessions) &&
    typeof value.onboardingComplete === 'boolean'
  );
}

function parseOwner(value: unknown): CacheOwner | undefined {
  return value === null || value === 'legacy-unknown' || typeof value === 'string'
    ? value
    : undefined;
}

function parseStoredState(saved: string): LoadedUserState | null {
  try {
    const parsed = JSON.parse(saved) as unknown;
    if (isRecord(parsed) && parsed.version === STORAGE_VERSION && isUserState(parsed.state)) {
      const ownerId = parseOwner(parsed.ownerId);
      return ownerId === undefined ? null : { state: parsed.state, ownerId };
    }
    if (isRecord(parsed) && parsed.version === 1 && isUserState(parsed.state)) {
      const hasOwner = Object.prototype.hasOwnProperty.call(parsed, 'ownerId');
      const ownerId = hasOwner ? parseOwner(parsed.ownerId) : 'legacy-unknown';
      return ownerId === undefined ? null : { state: parsed.state, ownerId };
    }
    // Pre-envelope builds also cannot prove that a cache was never account-linked.
    if (isUserState(parsed)) return { state: parsed, ownerId: 'legacy-unknown' };
    return null;
  } catch {
    return null;
  }
}

function parseResetMarker(saved: string): PendingResetMarker | CancelledResetMarker | null {
  try {
    const parsed = JSON.parse(saved) as unknown;
    if (!isRecord(parsed) || parsed.version !== RESET_MARKER_VERSION) return null;
    if (parsed.status === 'cancelled') return { version: 1, status: 'cancelled' };
    if (parsed.status === 'pending' && isUserState(parsed.freshState)) {
      return { version: 1, status: 'pending', freshState: parsed.freshState };
    }
    return null;
  } catch {
    return null;
  }
}

export function createUserStateStore(backend: UserStateStorageBackend) {
  const save = async (state: UserState, ownerId: CacheOwner = null): Promise<void> => {
    await backend.setItem(USER_STATE_KEY, JSON.stringify({
      version: STORAGE_VERSION,
      state,
      ownerId,
    }));
  };

  return {
    async load(): Promise<LoadedUserState | null> {
      const resetPending = await backend.getItem(ACCOUNT_RESET_PENDING_KEY);
      if (resetPending) {
        const marker = parseResetMarker(resetPending);
        if (marker?.status === 'cancelled') {
          try {
            await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
          } catch {
            // Safe to retain: the marker still says cancelled on the next load.
          }
          const saved = await backend.getItem(USER_STATE_KEY);
          return saved ? parseStoredState(saved) : null;
        }
        if (marker?.status === 'pending') {
          try {
            await save(marker.freshState, null);
            await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
          } catch {
            // The marker retains the intended replacement for the next launch.
          }
          return { state: marker.freshState, ownerId: null };
        }
        // Never reveal a pre-reset cache after an interrupted sign-out/delete.
        // Legacy timestamp markers lack a replacement state, so preserve the
        // prior privacy-safe behavior while upgrading from the first build.
        try {
          await backend.removeItem(USER_STATE_KEY);
          await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
        } catch {
          // Returning null remains privacy-safe and lets AppRoot write fresh state.
        }
        return null;
      }
      const saved = await backend.getItem(USER_STATE_KEY);
      return saved ? parseStoredState(saved) : null;
    },
    save,
    async prepareAccountReset(freshState: UserState): Promise<void> {
      await backend.setItem(ACCOUNT_RESET_PENDING_KEY, JSON.stringify({
        version: RESET_MARKER_VERSION,
        status: 'pending',
        freshState,
      } satisfies PendingResetMarker));
    },
    async cancelAccountReset(): Promise<void> {
      try {
        await backend.setItem(ACCOUNT_RESET_PENDING_KEY, JSON.stringify({
          version: RESET_MARKER_VERSION,
          status: 'cancelled',
        } satisfies CancelledResetMarker));
      } catch (writeError) {
        // If overwrite is unavailable, direct removal is still a safe cancel.
        try {
          await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
          return;
        } catch {
          throw writeError;
        }
      }
      try {
        await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
      } catch {
        // The durable cancelled state is sufficient; cleanup can retry later.
      }
    },
    async completeAccountReset(freshState: UserState): Promise<void> {
      await save(freshState, null);
      await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
    },
    async clearForRecovery(): Promise<void> {
      // Remove the potentially corrupt primary payload first. A leftover reset
      // marker can only restore its explicit fresh state or remain cancelled.
      await backend.removeItem(USER_STATE_KEY);
      await backend.removeItem(ACCOUNT_RESET_PENDING_KEY);
    },
  };
}
