import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { supabase, isSupabaseConfigured } from './client';
import { getDeviceId } from '../storage/deviceId';

/** TEM-316: offline sign-out during a rep.
 *
 *  Each Live Activity gets a random release key when its push row registers;
 *  the server stores only the key's SHA-256 hash. If sign-out cannot reach the
 *  server, the device signs out anyway, queues {activity, device, key}, and
 *  release-live-activity-push turns the old row off once the network is back.
 *  The key is the only authority left after sign-out, and it can only turn one
 *  row off. A row registered by an older build gets its key on its next upsert
 *  (token refresh, resume, target change); until then offline sign-out refuses. */
export const RELEASE_FUNCTION = 'release-live-activity-push';
const KEYS_STORAGE = 'tempo.liveActivityReleaseKeys.v1';
const PENDING_STORAGE = 'tempo.liveActivityPendingReleases.v1';
// The iOS Keychain survives delete-and-reinstall, so a queued release is not lost with the app.
// SecureStore keys allow only [A-Za-z0-9._-]; this one fits.
const pendingStore = Platform.OS === 'web'
  ? { get: (key: string) => AsyncStorage.getItem(key), set: (key: string, value: string) => AsyncStorage.setItem(key, value) }
  : { get: (key: string) => SecureStore.getItemAsync(key), set: (key: string, value: string) => SecureStore.setItemAsync(key, value) };
// ponytail: rows stop being pushable at rep end plus the wrap-up buffer, far below this; past it a key or intent has nothing left to release.
const RELEASE_TTL_MS = 48 * 60 * 60 * 1000;

type StoredKey = { key: string; createdAt: string };
/** `confirmed` is set only once sign-out succeeded. An unconfirmed entry is sent only when no
 *  account is signed in (a crash after local sign-out), never while the queuing account still is. */
export type PendingRelease = { activityId: string; deviceId: string; releaseKey: string; queuedAt: string; confirmed?: boolean };

function isFresh(iso: string, now: number): boolean {
  const at = Date.parse(iso);
  return Number.isFinite(at) && now - at < RELEASE_TTL_MS;
}

async function readJson<T>(storageKey: string, fallback: T, read = (key: string) => AsyncStorage.getItem(key)): Promise<T> {
  const raw = await read(storageKey);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function readKeys(): Promise<Record<string, StoredKey>> {
  const keys = await readJson<Record<string, StoredKey>>(KEYS_STORAGE, {});
  return keys && typeof keys === 'object' ? keys : {};
}

async function readPending(): Promise<PendingRelease[]> {
  const pending = await readJson<PendingRelease[]>(PENDING_STORAGE, [], pendingStore.get);
  return Array.isArray(pending) ? pending : [];
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

/** Returns the hash to register with the row, minting the key on first use. Null if storage fails. */
export async function getLiveActivityReleaseKeyHash(activityId: string): Promise<string | null> {
  try {
    const now = Date.now();
    const keys = await readKeys();
    let stored = keys[activityId];
    if (!stored) {
      stored = { key: toHex(Crypto.getRandomBytes(32)), createdAt: new Date(now).toISOString() };
      const kept = Object.fromEntries(Object.entries(keys).filter(([, value]) => isFresh(value.createdAt, now)));
      await AsyncStorage.setItem(KEYS_STORAGE, JSON.stringify({ ...kept, [activityId]: stored }));
    }
    return await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, stored.key);
  } catch {
    console.warn('[tempo] failed to prepare live activity release key.');
    return null;
  }
}

export async function hasLiveActivityReleaseKey(activityId: string): Promise<boolean> {
  try {
    return Boolean((await readKeys())[activityId]);
  } catch {
    return false;
  }
}

// ponytail: one global chain for every read-modify-write of the queue; it holds a handful of entries.
let queueLock: Promise<unknown> = Promise.resolve();
function updatePending(change: (pending: PendingRelease[]) => PendingRelease[]): Promise<void> {
  const run = queueLock.then(async () => {
    await pendingStore.set(PENDING_STORAGE, JSON.stringify(change(await readPending())));
  });
  queueLock = run.catch(() => undefined);
  return run;
}

/** Durably queue the release before sign-out. Throws if it cannot be saved, so sign-out can still refuse. */
export async function queueLiveActivityRelease(activityId: string): Promise<void> {
  const stored = (await readKeys())[activityId];
  if (!stored) throw new Error('No release key for this Live Activity.');
  const deviceId = await getDeviceId();
  const entry: PendingRelease = { activityId, deviceId, releaseKey: stored.key, queuedAt: new Date().toISOString(), confirmed: false };
  await updatePending(pending => [...pending.filter(item => item.activityId !== activityId), entry]);
}

/** Sign-out succeeded: the release may now be sent even if another account signs in first. */
export function confirmLiveActivityRelease(activityId: string): Promise<void> {
  return updatePending(pending => pending.map(item => (item.activityId === activityId ? { ...item, confirmed: true } : item)));
}

/** A failed sign-out keeps the account signed in, so its row must stay active. */
export function discardLiveActivityRelease(activityId: string): Promise<void> {
  return updatePending(pending => pending.filter(item => item.activityId !== activityId));
}

async function isSignedOut(): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    return !data.session;
  } catch {
    return false;
  }
}

type ReleaseResult = 'done' | 'retry';

async function sendRelease(entry: PendingRelease): Promise<ReleaseResult> {
  try {
    const { error } = await supabase.functions.invoke(RELEASE_FUNCTION, {
      body: { activityId: entry.activityId, deviceId: entry.deviceId, releaseKey: entry.releaseKey },
    });
    if (!error) return 'done';
    // Only a rejected payload can never succeed. 401/404 (not deployed, gateway), 408, 429, 5xx and offline retry.
    const status = (error as { context?: { status?: number } }).context?.status;
    return status === 400 || status === 403 || status === 413 || status === 422 ? 'done' : 'retry';
  } catch {
    return 'retry';
  }
}

let flushing: Promise<void> | null = null;

/** Send every queued release. Safe to call often: one flush at a time, failures kept for the next call. */
export function flushLiveActivityReleases(): Promise<void> {
  if (!flushing) {
    flushing = flushNow().finally(() => { flushing = null; });
  }
  return flushing;
}

async function flushNow(): Promise<void> {
  if (!isSupabaseConfigured) return;
  let pending: PendingRelease[];
  try {
    pending = await readPending();
  } catch {
    return;
  }
  if (!pending.length) return;
  const now = Date.now();
  const signedOut = pending.some(entry => !entry.confirmed) && await isSignedOut();
  const finished = new Map<string, string>();
  for (const entry of pending) {
    if (!isFresh(entry.queuedAt, now)) finished.set(entry.activityId, entry.queuedAt);
    else if ((entry.confirmed || signedOut) && await sendRelease(entry) === 'done') finished.set(entry.activityId, entry.queuedAt);
  }
  if (!finished.size) return;
  try {
    // Drop only the exact entries handled; one re-queued during this flush survives.
    await updatePending(latest => latest.filter(entry => finished.get(entry.activityId) !== entry.queuedAt));
  } catch {
    console.warn('[tempo] failed to save live activity release progress.');
  }
}
