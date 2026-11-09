import {
  UnreadableUserStateError,
  type LoadedUserState,
} from '../../storage/userStateStore';
import type { PersistenceBarrier } from './persistenceBarrier';

export type UserStateHydrationResult =
  | { status: 'loaded'; loaded: LoadedUserState | null }
  | { status: 'unreadable'; error: UnreadableUserStateError };

export async function hydrateUserStateForApp(
  load: () => Promise<LoadedUserState | null>,
  persistenceBarrier: PersistenceBarrier,
): Promise<UserStateHydrationResult> {
  try {
    const loaded = await load();
    persistenceBarrier.markLoadSucceeded();
    return { status: 'loaded', loaded };
  } catch (error) {
    // Fail closed: any load failure keeps persistence shut instead of starting from an empty state.
    return {
      status: 'unreadable',
      error: error instanceof UnreadableUserStateError ? error : new UnreadableUserStateError('unsupported-format'),
    };
  }
}
