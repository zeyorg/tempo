export interface DevLocalResetDeps {
  isDevBuild: boolean;
  isWeb: boolean;
  cancelScheduledReminders: () => Promise<unknown>;
  listStorageKeys: () => Promise<readonly string[]>;
  removeStorageKeys: (keys: readonly string[]) => Promise<void>;
  reloadApp: () => void;
  onWarning?: (message: string, error: unknown) => void;
}

export const IS_DEV_BUILD = typeof __DEV__ !== 'undefined' && __DEV__;

export const TEMPO_STORAGE_KEY_PREFIX = 'tempo';

export function selectTempoStorageKeys(keys: readonly string[]): string[] {
  return keys.filter(key => key.startsWith(TEMPO_STORAGE_KEY_PREFIX));
}

export async function resetLocalDataForDev(deps: DevLocalResetDeps): Promise<boolean> {
  if (!deps.isDevBuild || deps.isWeb) return false;

  try {
    await deps.cancelScheduledReminders();
  } catch (error) {
    deps.onWarning?.('Failed to cancel scheduled reminders before resetting local data.', error);
  }
  const keys = selectTempoStorageKeys(await deps.listStorageKeys());
  await deps.removeStorageKeys(keys);
  deps.reloadApp();
  return true;
}
