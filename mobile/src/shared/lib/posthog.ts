import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, type AppStateStatus } from 'react-native';
import type { PostHog, PostHogOptions } from 'posthog-react-native';
import {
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

let client: PostHog | null = null;
let consentGranted = false;
// Bumped on every consent change so a slow async read cannot undo a newer decision.
let consentVersion = 0;
let onboardingActive = false;
let onboardingStep: OnboardingStepId = 'hook';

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

function isDev(): boolean {
  return typeof __DEV__ !== 'undefined' && __DEV__;
}

function allowedValue(spec: PropertySpec, value: unknown): boolean {
  if (spec === 'boolean') return typeof value === 'boolean';
  return typeof value === 'string' && spec.includes(value);
}

// The SDK is loaded lazily so nothing from it runs before consent.
async function ensureClient(): Promise<PostHog | null> {
  if (client) return client;
  const { PostHog: PostHogClient } = await import('posthog-react-native');
  if (client) return client;
  // Consent can be revoked while the SDK loads; never construct a client after that.
  if (!consentGranted) return null;
  client = new PostHogClient(POSTHOG_KEY, CLIENT_OPTIONS);
  AppState.addEventListener('change', onAppStateChange);
  return client;
}

async function startClient(): Promise<void> {
  if (isDev() || !POSTHOG_KEY) return;
  const started = await ensureClient();
  if (started && consentGranted) started.optIn();
}

export async function setAnalyticsConsent(granted: boolean): Promise<void> {
  const version = ++consentVersion;
  if (!granted) {
    consentGranted = false;
    onboardingActive = false;
    client?.optOut();
    await AsyncStorage.setItem(CONSENT_STORAGE_KEY, 'denied');
    return;
  }
  await AsyncStorage.setItem(CONSENT_STORAGE_KEY, 'granted');
  if (version !== consentVersion) return;
  consentGranted = true;
  await startClient();
}

// Call once at app launch. Consent stays off unless a previous grant was stored.
export async function restoreAnalyticsConsent(): Promise<void> {
  const version = consentVersion;
  const stored = await AsyncStorage.getItem(CONSENT_STORAGE_KEY);
  if (stored !== 'granted' || version !== consentVersion) return;
  consentGranted = true;
  await startClient();
}

// Call on sign-out and account deletion so the next session starts from a new analytics ID.
export function resetAnalyticsIdentity(): void {
  onboardingActive = false;
  if (!client) return;
  client.reset();
  // reset() clears the stored opt-in, which falls back to defaultOptIn (off); re-apply consent.
  if (consentGranted) client.optIn();
}

export function track(event: string, properties: TrackedProperties = {}): boolean {
  if (!consentGranted || !client || !hasOwn(CUSTOM_EVENT_PROPERTIES, event)) return false;
  const allowed = CUSTOM_EVENT_PROPERTIES[event];
  for (const [key, value] of Object.entries(properties)) {
    if (!hasOwn(allowed, key) || !allowedValue(allowed[key], value)) return false;
  }
  client.capture(event, properties);
  applyOnboardingState(event, properties);
  return true;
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
  if (!consentGranted || !client || !screen) return false;
  void client.screen(screen);
  return true;
}

function exceptionTypes(list: unknown): Array<{ type: string }> | undefined {
  if (!Array.isArray(list)) return undefined;
  return list.map(item => ({ type: typeof item?.type === 'string' ? item.type : 'Error' }));
}

// The SDK's before_send. Runs on every event before it is queued; anything not allowlisted is dropped.
function redactEvent(event: CaptureEvent): CaptureEvent | null {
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
