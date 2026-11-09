export const FEATUREBASE_PORTAL_URL = 'https://tempo1.featurebase.app/';
export const FEATUREBASE_PRIVACY_URL = 'https://focustempo.app/privacy.html';
export const FEATUREBASE_VENDOR_PRIVACY_URL = 'https://help.featurebase.app/en/articles/4744036-privacy-policy';
export const FEATUREBASE_COOKIE_POLICY_URL = 'https://help.featurebase.app/en/articles/1850646-cookie-policy';
export const FEATUREBASE_TERMS_URL = 'https://help.featurebase.app/en/articles/5917992-terms-of-service';
// Enabled for the public Tempo portal after owner decisions 1A, 2A, 3B, 4A, 5A, and a Free-plan launch review.
// The Free plan has no pre-publication moderation, so the in-app and portal notices disclose immediate publication.
export const FEATUREBASE_FEEDBACK_ENABLED = true;

export type FeaturebaseNavigationAction = 'in-app' | 'external' | 'block';

function parseUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    return url.hostname ? url : null;
  } catch {
    return null;
  }
}

function hasValidPortalOrigin(portalUrl: string): boolean {
  const configured = parseUrl(portalUrl);
  return Boolean(
    configured
    && configured.protocol === 'https:'
    && !configured.username
    && !configured.password,
  );
}

export function isFeaturebasePortalUrl(url: string, portalUrl = FEATUREBASE_PORTAL_URL): boolean {
  const configured = parseUrl(portalUrl);
  const target = parseUrl(url);
  return Boolean(
    configured
    && target
    && hasValidPortalOrigin(portalUrl)
    && target.protocol === 'https:'
    && !target.username
    && !target.password
    && target.origin === configured.origin,
  );
}

export function getFeaturebaseNavigationAction(
  url: string,
  portalUrl = FEATUREBASE_PORTAL_URL,
): FeaturebaseNavigationAction {
  if (!hasValidPortalOrigin(portalUrl)) return 'block';
  if (isFeaturebasePortalUrl(url, portalUrl)) return 'in-app';

  const target = parseUrl(url);
  if (!target || target.username || target.password) return 'block';
  return target.protocol === 'https:' ? 'external' : 'block';
}

export function handleFeaturebaseOpenWindow(
  url: string,
  portalUrl: string,
  navigateInApp: (url: string) => void,
  openExternal: (url: string) => void,
): void {
  const action = getFeaturebaseNavigationAction(url, portalUrl);
  if (action === 'in-app') navigateInApp(url);
  else if (action === 'external') openExternal(url);
}

export function isFeaturebaseBoardAvailable(
  enabled: boolean,
  portalUrl = FEATUREBASE_PORTAL_URL,
): boolean {
  return enabled && hasValidPortalOrigin(portalUrl);
}

export function openFeaturebaseBoardIfAvailable(
  isAvailable: boolean,
  openBoard: () => void,
): boolean {
  if (!isAvailable) return false;
  openBoard();
  return true;
}

export function handleFeaturebaseBack(
  canGoBack: boolean,
  goBack: () => void,
  onBack: () => void,
): void {
  if (canGoBack) {
    goBack();
    return;
  }
  onBack();
}

export function handleFeaturebaseNavigationRequest(
  url: string,
  portalUrl: string,
  openExternal: (url: string) => void,
  isTopFrame = false,
): boolean {
  const action = getFeaturebaseNavigationAction(url, portalUrl);
  // Unknown frame metadata fails closed; Android's native callback does not report inner-frame requests.
  if (!isTopFrame) return action === 'in-app';
  if (action === 'external') openExternal(url);
  return action === 'in-app';
}

export function isFeaturebaseFeedbackAvailable(): boolean {
  return isFeaturebaseBoardAvailable(FEATUREBASE_FEEDBACK_ENABLED);
}
