import { Linking, Platform } from 'react-native';
import { SessionData, UserPreferences } from '../types';
import { getRepStatus, getSessionEscapeRoute, getUrgeCount, isCountableFocusRep } from './trainingMetrics';

// App Store Connect's numeric app ID, not the bundle identifier.
const IOS_APP_STORE_ID = '6789775308';

const RATING_COOLDOWN_DAYS = 120; // ~Apple's 3-per-year throttle spread evenly

function isReviewEligibleCleanRep(session: SessionData): boolean {
  return !session.isManual &&
    isCountableFocusRep(session) &&
    getRepStatus(session) === 'completed' &&
    getUrgeCount(session) === 0 &&
    getSessionEscapeRoute(session) === null;
}

// expo-store-review loaded dynamically so the web bundle stays healthy, matching the
// plain `await import(...)` pattern used for optional native modules
// expo-notifications. Not the `Function('return import(...)')` eval trick used in
// sounds.ts/notifications.ts — that syntax form isn't valid inside a Function()-constructed
// body on Hermes (native), which is unrelated to why expo-store-review needs hiding from
// Metro at all: it already ships a web-safe implementation, so a plain dynamic import works
// on every platform.
let cachedModule: Promise<typeof import('expo-store-review') | null> | null = null;

function getStoreReview() {
  if (!cachedModule) {
    cachedModule = import('expo-store-review').catch(() => {
      cachedModule = null;
      return null;
    });
  }
  return cachedModule;
}

/** Pure gate: has this app version been asked, and has the cooldown elapsed? */
export function shouldRequestAppStoreRating(preferences: UserPreferences | undefined, appVersion: string): boolean {
  if (Platform.OS === 'web') return false;
  if (preferences?.ratingPromptedVersion === appVersion) return false;
  const promptedAt = preferences?.ratingPromptedAt;
  if (!promptedAt) return true;
  const cooldownMs = RATING_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
  return Date.now() - promptedAt >= cooldownMs;
}

export function shouldQueueAppStoreRating(
  session: SessionData,
  previousSessions: SessionData[],
  preferences: UserPreferences | undefined,
  onboardingComplete: boolean,
  appVersion: string,
): boolean {
  return onboardingComplete &&
    isReviewEligibleCleanRep(session) &&
    !previousSessions.some(isReviewEligibleCleanRep) &&
    shouldRequestAppStoreRating(preferences, appVersion);
}

/** Part A: the ambient/passive call. Never wire this to a button tap — Apple explicitly
 *  warns against calling requestReview() in direct response to user interaction. */
export async function requestAppStoreRating(isCurrent: () => boolean = () => true): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const StoreReview = await getStoreReview();
    if (!StoreReview || !isCurrent()) return false;
    const available = await StoreReview.isAvailableAsync();
    if (!available || !isCurrent()) return false;
    await StoreReview.requestReview();
    return true;
  } catch {
    // Best-effort enhancement — a failure here should never surface to the user.
    return false;
  }
}

/** Part B: permanent Settings row. Deep-links straight to the write-review page and
 *  never calls requestReview(), which would burn one of Apple's throttled 3/year slots.
 *  Returns false when the link cannot be opened. */
export async function openAppStoreReviewPage(): Promise<boolean> {
  try {
    await Linking.openURL(`itms-apps://itunes.apple.com/app/id${IOS_APP_STORE_ID}?action=write-review`);
    return true;
  } catch {
    return false;
  }
}

/** Settings "Rate Tempo" row renders only on iOS: the itms-apps review link does not open elsewhere. */
export function shouldShowRateTempoRow(platform: string): boolean {
  return platform === 'ios';
}

/** Settings "Rate Tempo" row. The failure alert shows in every build, not only __DEV__. */
export async function handleRateTempoPress(
  open: () => Promise<boolean>,
  alert: (title: string, message: string) => void,
): Promise<void> {
  if (!(await open())) alert('Rate Tempo', 'Could not open the App Store review page. Please try again later.');
}
