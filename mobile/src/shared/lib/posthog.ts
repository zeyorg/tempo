import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { AppState, type AppStateStatus } from 'react-native';
import type { PostHog, PostHogOptions } from 'posthog-react-native';
import {
  APPROVED_POSTHOG_HOST,
  ANALYTICS_COLLECTION_ENABLED,
  CONSENT_STORAGE_KEY,
  CUSTOM_EVENT_PROPERTIES,
  DURATION_BUCKETS,
  ENVELOPE_PROPERTIES,
  LIFECYCLE_EVENTS,
  LIFECYCLE_PROPERTIES,
  ONBOARDING_STEP_IDS,
  POSTHOG_HOST,
  POSTHOG_KEY,
  PropertySpec,
  SCREEN_NAMES,
} from '../constants/posthog';

type DurationBucket = (typeof DURATION_BUCKETS)[number];
type OnboardingStepId = (typeof ONBOARDING_STEP_IDS)[number];
type CaptureEvent = Parameters<Extract<NonNullable<PostHogOptions['before_send']>, (...args: never[]) => unknown>>[0];
type EventProperties = NonNullable<CaptureEvent['properties']>;
type TrackedProperties = Record<string, string | boolean>;
type PersistedProperties = typeof import('posthog-react-native')['PostHogPersistedProperty'];

let client: PostHog | null = null;
let persistedProperties: PersistedProperties | null = null;
let consentGranted = false;
// Bumped on every consent change so a slow async read cannot undo a newer decision.
let consentVersion = 0;
let consentLoaded = false;
const ANALYTICS_ID_STORAGE_KEY = 'tempo_posthog_identity';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let analyticsOwnerId: string | null = null;
let mappedOwnerId: string | null = null;
let mappedAnalyticsId: string | null = null;
let activeAnalyticsId: string | null = null;
let identityVersion = 0;
let identityResetFailed = false;
let clientStartPromise: Promise<void> | null = null;
let clientStartIdentityVersion = -1;
let clientStartConsentVersion = -1;
let onboardingActive = false;
let onboardingStep: OnboardingStepId = 'hook';

export function shouldResetAnalyticsIdentity(
  event: string,
  previousUserId: string | null | undefined,
  nextUserId: string | null,
): boolean {
  return event === 'SIGNED_OUT' || (previousUserId !== undefined && previousUserId !== nextUserId);
}

// Approved options (TEM-276). The client has no captureScreens or captureTouches option, so
// screen views come only from trackScreen and neither is set here.
const CLIENT_OPTIONS: PostHogOptions = {
  host: POSTHOG_HOST,
  disabled: isDev(),
  persistence: 'file',
  defaultOptIn: false,
  enablePersistSessionIdAcrossRestart: false,
  captureAppLifecycleEvents: true,
  personProfiles: 'identified_only',
  before_send: redactEvent,
  // TODO(TEM-276): session replay is off; turning it on needs owner approval and a privacy review.
  enableSessionReplay: false,
  // TODO(TEM-276): touch autocapture is off; it exists only as a PostHogProvider option.
  // TODO(TEM-276): GeoIP is off; project-level IP storage is a separate owner decision.
  disableGeoip: true,
  // TODO(TEM-276): console capture is off ([]); add only reviewed log levels.
  errorTracking: {
    autocapture: { uncaughtExceptions: true, unhandledRejections: true, console: [], nativeCrashes: false },
  },
  // TODO(TEM-276): feature flags are off; turning them on needs a privacy review of flag properties.
  preloadFeatureFlags: false,
  disableRemoteFeatureFlags: true,
  // TODO(TEM-276): surveys are off until the owner approves survey content and targeting.
  disableSurveys: true,
  // Logs stay off: no record leaves the device.
  logs: { beforeSend: () => null },
};

const hasOwn = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);
const STANDARD_ERROR_TYPES = new Set([
  'AggregateError', 'Error', 'EvalError', 'RangeError', 'ReferenceError', 'SyntaxError', 'TypeError', 'URIError',
]);

function isDev(): boolean {
  return typeof __DEV__ !== 'undefined' && __DEV__;
}

function allowedValue(spec: PropertySpec, value: unknown): boolean {
  if (spec === 'boolean') return typeof value === 'boolean';
  return typeof value === 'string' && spec.includes(value);
}

function identityIsMapped(): boolean {
  return Boolean(
    analyticsOwnerId &&
    activeAnalyticsId &&
    mappedOwnerId === analyticsOwnerId &&
    mappedAnalyticsId === activeAnalyticsId,
  );
}

function isCurrentAnalyticsRequest(ownerId: string, ownerVersion: number, grantVersion: number): boolean {
  return consentGranted &&
    consentVersion === grantVersion &&
    identityVersion === ownerVersion &&
    analyticsOwnerId === ownerId &&
    identityMappingWriter !== null;
}

async function getAnalyticsId(ownerId: string, ownerVersion: number, grantVersion: number): Promise<string | null> {
  if (identityResetFailed) return null;
  let analyticsId = activeAnalyticsId;
  if (!analyticsId) {
    let storedIdentity: string | null;
    try {
      storedIdentity = await AsyncStorage.getItem(ANALYTICS_ID_STORAGE_KEY);
    } catch {
      return null;
    }
    if (!isCurrentAnalyticsRequest(ownerId, ownerVersion, grantVersion)) return null;
    if (storedIdentity) {
      try {
        const stored = JSON.parse(storedIdentity) as { user_id?: unknown; analytics_id?: unknown };
        if (stored.user_id === ownerId && typeof stored.analytics_id === 'string' && UUID_PATTERN.test(stored.analytics_id)) {
          analyticsId = stored.analytics_id;
        }
      } catch {
        // Invalid local data is replaced with a fresh random ID.
      }
    }
    analyticsId ??= Crypto.randomUUID();
  }
  if (!UUID_PATTERN.test(analyticsId) || !isCurrentAnalyticsRequest(ownerId, ownerVersion, grantVersion)) return null;
  try {
    await AsyncStorage.setItem(ANALYTICS_ID_STORAGE_KEY, JSON.stringify({ user_id: ownerId, analytics_id: analyticsId }));
  } catch {
    return null;
  }
  if (!isCurrentAnalyticsRequest(ownerId, ownerVersion, grantVersion)) return null;
  activeAnalyticsId = analyticsId;
  return analyticsId;
}

// AppRoot injects the supabase-layer writer so this module imports no Supabase code. Null keeps PostHog off.
type IdentityMappingWriter = (userId: string, analyticsId: string) => Promise<boolean>;
let identityMappingWriter: IdentityMappingWriter | null = null;

export function setPosthogIdentityMappingWriter(writer: IdentityMappingWriter | null): void {
  identityMappingWriter = writer;
}

async function persistAnalyticsIdMapping(userId: string, analyticsId: string): Promise<boolean> {
  return identityMappingWriter ? identityMappingWriter(userId, analyticsId) : false;
}

function clearPersistedQueues(target: PostHog): void {
  if (!persistedProperties) return;
  for (const queue of [persistedProperties.Queue, persistedProperties.AiQueue, persistedProperties.AiCaptureQueue, persistedProperties.LogsQueue]) {
    target.setPersistedProperty(queue, null);
  }
}

async function ensureClient(
  analyticsId: string,
  ownerId: string,
  ownerVersion: number,
  grantVersion: number,
): Promise<PostHog | null> {
  if (client) {
    await client.ready();
    return isCurrentAnalyticsRequest(ownerId, ownerVersion, grantVersion) ? client : null;
  }
  const { PostHog: PostHogClient, PostHogPersistedProperty } = await import('posthog-react-native');
  if (!isCurrentAnalyticsRequest(ownerId, ownerVersion, grantVersion)) return null;
  const candidate = new PostHogClient(POSTHOG_KEY, { ...CLIENT_OPTIONS, bootstrap: { distinctId: analyticsId } });
  await candidate.ready();
  if (!isCurrentAnalyticsRequest(ownerId, ownerVersion, grantVersion)) {
    candidate.optOut();
    return null;
  }
  persistedProperties = PostHogPersistedProperty;
  client = candidate;
  AppState.addEventListener('change', onAppStateChange);
  return candidate;
}

async function startClient(): Promise<void> {
  if (
    !ANALYTICS_COLLECTION_ENABLED ||
    isDev() ||
    !POSTHOG_KEY ||
    POSTHOG_HOST !== APPROVED_POSTHOG_HOST ||
    !identityMappingWriter ||
    !consentGranted ||
    !analyticsOwnerId
  ) return;
  if (clientStartPromise) {
    const pendingOwnerVersion = clientStartIdentityVersion;
    const pendingGrantVersion = clientStartConsentVersion;
    await clientStartPromise;
    if (analyticsOwnerId && consentGranted && (pendingOwnerVersion !== identityVersion || pendingGrantVersion !== consentVersion)) {
      await startClient();
    }
    return;
  }
  const ownerId = analyticsOwnerId;
  const ownerVersion = identityVersion;
  const grantVersion = consentVersion;
  if (identityIsMapped() && client) {
    await client.ready();
    if (isCurrentAnalyticsRequest(ownerId, ownerVersion, grantVersion)) client.optIn();
    return;
  }
  clientStartIdentityVersion = ownerVersion;
  clientStartConsentVersion = grantVersion;
  const start = (async () => {
    try {
      const analyticsId = await getAnalyticsId(ownerId, ownerVersion, grantVersion);
      if (!analyticsId || !isCurrentAnalyticsRequest(ownerId, ownerVersion, grantVersion)) return;
      if (!await persistAnalyticsIdMapping(ownerId, analyticsId) || !isCurrentAnalyticsRequest(ownerId, ownerVersion, grantVersion)) {
        console.warn('[tempo] analytics identity mapping failed; capture remains disabled');
        return;
      }
      activeAnalyticsId = analyticsId;
      const started = await ensureClient(analyticsId, ownerId, ownerVersion, grantVersion);
      if (!started || !isCurrentAnalyticsRequest(ownerId, ownerVersion, grantVersion)) return;
      let actualAnalyticsId = started.getDistinctId();
      if (actualAnalyticsId !== analyticsId) {
        started.optOut();
        mappedOwnerId = null;
        mappedAnalyticsId = null;
        clearPersistedQueues(started);
        started.reset();
        actualAnalyticsId = started.getDistinctId();
        if (!UUID_PATTERN.test(actualAnalyticsId) || !isCurrentAnalyticsRequest(ownerId, ownerVersion, grantVersion)) return;
        try {
          await AsyncStorage.setItem(ANALYTICS_ID_STORAGE_KEY, JSON.stringify({ user_id: ownerId, analytics_id: actualAnalyticsId }));
        } catch {
          return;
        }
        if (!isCurrentAnalyticsRequest(ownerId, ownerVersion, grantVersion)) return;
        activeAnalyticsId = actualAnalyticsId;
        if (!await persistAnalyticsIdMapping(ownerId, actualAnalyticsId) || !isCurrentAnalyticsRequest(ownerId, ownerVersion, grantVersion)) {
          console.warn('[tempo] analytics identity mapping failed; capture remains disabled');
          return;
        }
      }
      if (!isCurrentAnalyticsRequest(ownerId, ownerVersion, grantVersion) || actualAnalyticsId !== activeAnalyticsId) {
        started.optOut();
        return;
      }
      mappedOwnerId = ownerId;
      mappedAnalyticsId = actualAnalyticsId;
      started.optIn();
    } catch {
      if (!identityIsMapped()) {
        mappedOwnerId = null;
        mappedAnalyticsId = null;
        client?.optOut();
      }
      console.warn('[tempo] analytics identity mapping failed; capture remains disabled');
    }
  })();
  clientStartPromise = start;
  try {
    await start;
  } finally {
    if (clientStartPromise === start) {
      clientStartPromise = null;
      clientStartIdentityVersion = -1;
      clientStartConsentVersion = -1;
    }
  }
  if (analyticsOwnerId && consentGranted && (ownerVersion !== identityVersion || grantVersion !== consentVersion)) await startClient();
}

export function setAnalyticsIdentityOwner(userId: string | null): Promise<void> {
  const nextOwnerId = userId?.trim() ? userId : null;
  if (analyticsOwnerId !== nextOwnerId) {
    if (analyticsOwnerId) resetAnalyticsIdentity();
    analyticsOwnerId = nextOwnerId;
    identityVersion += 1;
    mappedOwnerId = null;
    mappedAnalyticsId = null;
  }
  return nextOwnerId && consentGranted ? startClient() : Promise.resolve();
}

export async function setAnalyticsConsent(granted: boolean): Promise<void> {
  const version = ++consentVersion;
  consentLoaded = true;
  if (!granted) {
    consentGranted = false;
    onboardingActive = false;
    client?.optOut();
    if (client) clearPersistedQueues(client);
    try {
      await AsyncStorage.setItem(CONSENT_STORAGE_KEY, 'denied');
    } catch {
      try {
        await AsyncStorage.setItem(CONSENT_STORAGE_KEY, 'denied');
      } catch {
        // A missing preference restores as denied, so remove a stale grant if both writes fail.
        await AsyncStorage.removeItem(CONSENT_STORAGE_KEY);
      }
    }
    return;
  }
  await AsyncStorage.setItem(CONSENT_STORAGE_KEY, 'granted');
  if (version !== consentVersion) return;
  consentGranted = true;
  await startClient();
}

// The first call reads storage; later calls preserve the current process's choice.
export async function restoreAnalyticsConsent(): Promise<boolean> {
  if (consentLoaded) return consentGranted;
  const version = consentVersion;
  const stored = await AsyncStorage.getItem(CONSENT_STORAGE_KEY);
  if (version !== consentVersion) return consentGranted;
  consentLoaded = true;
  if (stored !== 'granted') return false;
  consentGranted = true;
  await startClient();
  return consentGranted;
}

/**
 * Confirmed account deletion removes the persisted analytics identity only when
 * its stored `user_id` is the deleted account. A missing, unreadable or
 * other-owner record is preserved; ownership is never guessed.
 */
export async function clearAnalyticsIdentityForOwner(
  ownerId: string,
  storage: {
    getItem: (key: string) => Promise<string | null>;
    removeItem: (key: string) => Promise<void>;
  } = AsyncStorage,
): Promise<void> {
  const raw = await storage.getItem(ANALYTICS_ID_STORAGE_KEY);
  if (raw === null) return;
  let storedOwner: unknown;
  try {
    const parsed: unknown = JSON.parse(raw);
    storedOwner = typeof parsed === 'object' && parsed !== null
      ? (parsed as { user_id?: unknown }).user_id
      : undefined;
  } catch {
    return;
  }
  if (storedOwner !== ownerId) return;
  await storage.removeItem(ANALYTICS_ID_STORAGE_KEY);
  if (await storage.getItem(ANALYTICS_ID_STORAGE_KEY) !== null) {
    throw new Error('analytics identity removal verification failed');
  }
}

// Call at account boundaries so the next session starts from a new analytics ID.
export function resetAnalyticsIdentity(): void {
  onboardingActive = false;
  analyticsOwnerId = null;
  identityVersion += 1;
  mappedOwnerId = null;
  mappedAnalyticsId = null;
  identityResetFailed = false;
  if (!client) {
    activeAnalyticsId = null;
    return;
  }
  client.optOut();
  clearPersistedQueues(client);
  client.reset();
  activeAnalyticsId = client.getDistinctId();
  if (!UUID_PATTERN.test(activeAnalyticsId)) {
    activeAnalyticsId = null;
    identityResetFailed = true;
  }
}

export function track(event: string, properties: TrackedProperties = {}): boolean {
  if (!consentGranted || !identityIsMapped() || !client || !hasOwn(CUSTOM_EVENT_PROPERTIES, event)) return false;
  const allowed = CUSTOM_EVENT_PROPERTIES[event];
  for (const [key, value] of Object.entries(properties)) {
    if (!hasOwn(allowed, key) || !allowedValue(allowed[key], value)) return false;
  }
  client.capture(event, properties);
  applyOnboardingState(event, properties);
  return true;
}

export function captureAnalyticsException(error: unknown): boolean {
  if (!consentGranted || !identityIsMapped() || !client) return false;
  try {
    client.captureException(error);
    return true;
  } catch {
    return false;
  }
}

// onboarding_exited names the last step, so steps only count while onboarding is active.
function applyOnboardingState(event: string, properties: TrackedProperties): void {
  if (event === 'onboarding_started') {
    onboardingActive = true;
    onboardingStep = 'hook';
  } else if (event === 'onboarding_completed') {
    onboardingActive = false;
  } else if (onboardingActive && (event === 'onboarding_step_viewed' || event === 'onboarding_step_completed')) {
    onboardingStep = properties.step_id as OnboardingStepId;
  }
}

function onAppStateChange(state: AppStateStatus): void {
  if (state === 'background' && onboardingActive) track('onboarding_exited', { step_id: onboardingStep });
}

// Drops the scheme, query, fragment and anything below the first path segment, then checks
// the static route list. Params and IDs never survive, so only AppScreen names can.
function normalizeScreenName(raw: string): (typeof SCREEN_NAMES)[number] | undefined {
  const route = raw.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').split(/[?#]/)[0];
  const first = route.split('/').find(part => part !== '');
  return SCREEN_NAMES.find(name => name === first);
}

export function trackScreen(name: string): boolean {
  const screen = normalizeScreenName(name);
  if (!consentGranted || !identityIsMapped() || !client || !screen) return false;
  void client.screen(screen);
  return true;
}

function exceptionTypes(list: unknown): Array<{ type: string }> | undefined {
  if (!Array.isArray(list)) return undefined;
  return list.map(item => ({ type: typeof item?.type === 'string' && STANDARD_ERROR_TYPES.has(item.type) ? item.type : 'Error' }));
}

// The SDK's before_send. Runs on every event before it is queued; anything not allowlisted is dropped.
function redactEvent(event: CaptureEvent): CaptureEvent | null {
  if (!ANALYTICS_COLLECTION_ENABLED || !consentGranted || !identityIsMapped()) return null;
  const input: EventProperties = event.properties ?? {};
  const kept: EventProperties = {};
  for (const key of ENVELOPE_PROPERTIES) if (input[key] !== undefined) kept[key] = input[key];
  const name = event.event;
  if (hasOwn(CUSTOM_EVENT_PROPERTIES, name)) {
    const allowed = CUSTOM_EVENT_PROPERTIES[name];
    for (const key of Object.keys(allowed)) if (allowedValue(allowed[key], input[key])) kept[key] = input[key];
  } else if (name === '$screen') {
    const screen = typeof input.$screen_name === 'string' ? normalizeScreenName(input.$screen_name) : undefined;
    if (!screen) return null;
    kept.$screen_name = screen;
    const route = typeof input.$current_url === 'string' ? normalizeScreenName(input.$current_url) : undefined;
    if (route) kept.$current_url = route;
  } else if (name === '$exception') {
    // Exception type only: messages, values, stack frames, breadcrumbs and component stacks never leave.
    const types = exceptionTypes(input.$exception_list);
    if (types) kept.$exception_list = types;
  } else if ((LIFECYCLE_EVENTS as readonly string[]).includes(name)) {
    for (const key of LIFECYCLE_PROPERTIES) if (input[key] !== undefined) kept[key] = input[key];
  } else {
    return null;
  }
  return { uuid: event.uuid, event: name, timestamp: event.timestamp, properties: kept };
}

// Bucket edges are fixed by TEM-276: <60, 60-299, 300-899, 900+. Invalid input gets no bucket.
export function durationBucket(seconds: number): DurationBucket | undefined {
  if (!(seconds >= 0)) return undefined;
  if (seconds < 60) return '<60s';
  if (seconds < 300) return '60-299s';
  if (seconds < 900) return '300-899s';
  return '900s+';
}
