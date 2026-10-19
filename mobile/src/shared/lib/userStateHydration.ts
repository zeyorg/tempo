import {
  UnreadableUserStateError,
  type LoadedUserState,
} from '../../storage/userStateStore';
import type { PersistenceBarrier } from './persistenceBarrier';

export type UserStateHydrationResult =
  | { status: 'loaded'; loaded: LoadedUserState | null }
  | { status: 'unreadable'; error: UnreadableUserStateError }
  | { status: 'failed'; error: unknown };

export async function hydrateUserStateForApp(
  load: () => Promise<LoadedUserState | null>,
  persistenceBarrier: PersistenceBarrier,
): Promise<UserStateHydrationResult> {
  try {
    const loaded = await load();
    persistenceBarrier.markLoadSucceeded();
    return { status: 'loaded', loaded };
  } catch (error) {
    if (error instanceof UnreadableUserStateError) {
      return { status: 'unreadable', error };
    }
    return { status: 'failed', error };
  }
}
