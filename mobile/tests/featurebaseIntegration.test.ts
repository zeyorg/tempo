import fs from 'fs';
import path from 'path';
import assert from 'assert';

declare function test(name: string, fn: () => void | Promise<void>): void;
declare const require: (moduleName: string) => unknown;
declare const __dirname: string;

type FeaturebaseConfig = {
  FEATUREBASE_PORTAL_URL: string;
  FEATUREBASE_PRIVACY_URL: string;
  FEATUREBASE_VENDOR_PRIVACY_URL: string;
  FEATUREBASE_COOKIE_POLICY_URL: string;
  FEATUREBASE_TERMS_URL: string;
  FEATUREBASE_FEEDBACK_ENABLED: boolean;
  isFeaturebasePortalUrl: (url: string, portalUrl?: string) => boolean;
  getFeaturebaseNavigationAction: (url: string, portalUrl?: string) => 'in-app' | 'external' | 'block';
  handleFeaturebaseOpenWindow: (
    url: string,
    portalUrl: string,
    navigateInApp: (url: string) => void,
    openExternal: (url: string) => void,
  ) => void;
  handleFeaturebaseNavigationRequest: (
    url: string,
    portalUrl: string,
    openExternal: (url: string) => void,
    isTopFrame?: boolean,
  ) => boolean;
  isFeaturebaseFeedbackAvailable: () => boolean;
  isFeaturebaseBoardAvailable: (enabled: boolean, portalUrl?: string) => boolean;
  openFeaturebaseBoardIfAvailable: (available: boolean, openBoard: () => void) => boolean;
  handleFeaturebaseBack: (canGoBack: boolean, goBack: () => void, onBack: () => void) => void;
};

const loadFeaturebase = () => require('../src/shared/lib/featurebase') as FeaturebaseConfig;
const read = (relative: string) => fs.readFileSync(path.join(__dirname, relative), 'utf8');

test('Featurebase in-app navigation is limited to the exact configured HTTPS origin', () => {
  const featurebase = loadFeaturebase();
  const portalUrl = 'https://portal.example.test/';
  assert.equal(featurebase.isFeaturebasePortalUrl(portalUrl, portalUrl), true);
  assert.equal(featurebase.isFeaturebasePortalUrl('https://portal.example.test/ideas/42', portalUrl), true);
  assert.equal(featurebase.isFeaturebasePortalUrl('http://portal.example.test', portalUrl), false);
  assert.equal(featurebase.isFeaturebasePortalUrl('https://other.example.test', portalUrl), false);
  assert.equal(featurebase.isFeaturebasePortalUrl('https://portal.example.test.evil.test', portalUrl), false);
  assert.equal(featurebase.isFeaturebasePortalUrl('https://user@portal.example.test', portalUrl), false);
  assert.equal(featurebase.isFeaturebasePortalUrl('https://portal.example.test:8443', portalUrl), false);
  assert.equal(featurebase.isFeaturebasePortalUrl('not a URL', portalUrl), false);
});

test('Featurebase is available with the configured Tempo portal URL', () => {
  const featurebase = loadFeaturebase();
  assert.equal(featurebase.FEATUREBASE_PORTAL_URL, 'https://tempo1.featurebase.app/');
  assert.equal(featurebase.FEATUREBASE_FEEDBACK_ENABLED, true);
  assert.equal(featurebase.isFeaturebaseFeedbackAvailable(), true);
  assert.equal(
    featurebase.getFeaturebaseNavigationAction('https://tempo1.featurebase.app/p/example', featurebase.FEATUREBASE_PORTAL_URL),
    'in-app',
  );
  assert.equal(
    featurebase.getFeaturebaseNavigationAction('https://example.com/help', featurebase.FEATUREBASE_PORTAL_URL),
    'external',
  );
  assert.equal(featurebase.getFeaturebaseNavigationAction('https://tempo1.featurebase.app', ''), 'block');
  assert.equal(featurebase.isFeaturebaseBoardAvailable(true, ''), false);
  assert.equal(featurebase.isFeaturebaseBoardAvailable(true, 'http://tempo1.featurebase.app/'), false);
});

test('Featurebase URL policy classifies external HTTP(S) destinations and blocks unsupported schemes', () => {
  const featurebase = loadFeaturebase();
  const portalUrl = 'https://portal.example.test/';
  assert.equal(featurebase.getFeaturebaseNavigationAction('https://portal.example.test/ideas', portalUrl), 'in-app');
  assert.equal(featurebase.getFeaturebaseNavigationAction('https://example.com/help', portalUrl), 'external');
  assert.equal(featurebase.getFeaturebaseNavigationAction('http://example.com/help', portalUrl), 'block');
  assert.equal(featurebase.getFeaturebaseNavigationAction('mailto:hello@example.com', portalUrl), 'block');
  assert.equal(featurebase.getFeaturebaseNavigationAction('javascript:alert(1)', portalUrl), 'block');
  assert.equal(featurebase.getFeaturebaseNavigationAction('not a URL', portalUrl), 'block');
});

test('Featurebase navigation opens external web links outside the WebView and blocks unsupported schemes', () => {
  const featurebase = loadFeaturebase();
  const portalUrl = 'https://portal.example.test/';
  const openedExternally: string[] = [];
  const routeRequest = featurebase.handleFeaturebaseNavigationRequest;
  assert.equal(typeof routeRequest, 'function');

  assert.equal(routeRequest(portalUrl, portalUrl, url => openedExternally.push(url), true), true);
  assert.equal(routeRequest('https://example.com/help', portalUrl, url => openedExternally.push(url), true), false);
  assert.deepEqual(openedExternally, ['https://example.com/help']);
  assert.equal(routeRequest('http://example.com/help', portalUrl, url => openedExternally.push(url), true), false);
  assert.deepEqual(openedExternally, ['https://example.com/help']);
  assert.equal(routeRequest('mailto:hello@example.com', portalUrl, url => openedExternally.push(url), true), false);
  assert.deepEqual(openedExternally, ['https://example.com/help']);
});

test('Featurebase navigation blocks external requests when frame information is missing', () => {
  const featurebase = loadFeaturebase();
  const openedExternally: string[] = [];

  assert.equal(
    featurebase.handleFeaturebaseNavigationRequest(
      'https://example.com/help',
      'https://portal.example.test/',
      url => openedExternally.push(url),
      undefined,
    ),
    false,
  );
  assert.deepEqual(openedExternally, []);
});

test('Featurebase navigation helper keeps portal subframes and blocks external subframes', () => {
  const featurebase = loadFeaturebase();
  const portalUrl = 'https://portal.example.test/';
  const openedExternally: string[] = [];
  const routeRequest = featurebase.handleFeaturebaseNavigationRequest;

  assert.equal(routeRequest('https://portal.example.test/frame', portalUrl, url => openedExternally.push(url), false), true);
  assert.equal(routeRequest('https://embed.example/frame', portalUrl, url => openedExternally.push(url), false), false);
  assert.equal(routeRequest('http://embed.example/frame', portalUrl, url => openedExternally.push(url), false), false);
  assert.equal(routeRequest('javascript:alert(1)', portalUrl, url => openedExternally.push(url), false), false);
  assert.deepEqual(openedExternally, []);
});

test('Featurebase WebView receives only its configured portal URL, without Tempo identity or analytics', () => {
  const screen = read('../src/screens/FeaturebaseBoardScreen.tsx');
  assert.ok(screen.includes('const [activeUrl, setActiveUrl] = useState(url)'));
  assert.ok(screen.includes('source={{ uri: activeUrl }}'));
  assert.ok(screen.includes('handleFeaturebaseNavigationRequest(request.url, url, openExternalLink, request.isTopFrame)'));
  assert.ok(!/\b(headers|injectedJavaScript|userId|sessionId|accessToken|authorization|jwt|apiKey|posthog|supabase|AsyncStorage)\b/i.test(screen));
});

test('Featurebase WebView requests incognito mode without claiming Android storage isolation', () => {
  const screen = read('../src/screens/FeaturebaseBoardScreen.tsx');
  assert.ok(screen.includes('incognito={true}'));
});

test('Featurebase Back returns through WebView history before leaving for Settings', () => {
  const featurebase = loadFeaturebase();
  const actions: string[] = [];
  featurebase.handleFeaturebaseBack(true, () => actions.push('webview'), () => actions.push('settings'));
  assert.deepEqual(actions, ['webview']);
  featurebase.handleFeaturebaseBack(false, () => actions.push('webview'), () => actions.push('settings'));
  assert.deepEqual(actions, ['webview', 'settings']);

  const screen = read('../src/screens/FeaturebaseBoardScreen.tsx');
  assert.ok(screen.includes('handleFeaturebaseBack('));
  assert.ok(screen.includes('navigationState.canGoBack'));
  assert.ok(screen.includes('webViewRef.current?.goBack()'));
  assert.ok(screen.includes("BackHandler.addEventListener('hardwareBackPress'"));
  assert.ok(screen.includes('handleBack();'));
  assert.ok(screen.includes('onPress={handleBack}'));
});

test('Featurebase entry and route are available after the owner enables the board', () => {
  const featurebase = loadFeaturebase();
  assert.equal(featurebase.FEATUREBASE_FEEDBACK_ENABLED, true);
  assert.equal(featurebase.isFeaturebaseFeedbackAvailable(), true);

  const settings = read('../src/screens/SettingsScreen.tsx');
  const appRoot = read('../src/app/AppRoot.tsx');
  const screen = read('../src/screens/FeaturebaseBoardScreen.tsx');
  const routeStart = appRoot.indexOf("if (screen === 'featurebaseBoard')");
  const routeEnd = appRoot.indexOf("if (screen === 'signUp')", routeStart);
  const route = appRoot.slice(routeStart, routeEnd);

  assert.ok(routeStart >= 0, 'AppRoot declares the dedicated route');
  assert.ok(routeEnd > routeStart, 'Featurebase route is bounded before sign-up routing');
  assert.ok(settings.includes('isFeaturebaseFeedbackAvailable() && onOpenProductFeedback'), 'Settings gates the action on the configured portal');
  assert.ok(settings.includes('Public board. Anyone can read, vote, post, and comment.'), 'Settings describes the public board and guest actions');
  assert.ok(route.includes('enabled={isFeaturebaseFeedbackAvailable()}'), 'AppRoot passes the availability gate to the route');
  assert.ok(screen.includes('The feedback board is not available yet.'), 'misconfiguration still has a safe fallback');
  assert.ok(!screen.includes('private feedback through the existing review flow'));
  const gate = screen.indexOf('if (!isFeaturebaseBoardAvailable(enabled))');
  assert.ok(gate >= 0 && gate < screen.indexOf('<FeaturebasePortal'), 'the screen gate blocks loading the portal');
  assert.ok(appRoot.includes('openFeaturebaseBoardIfAvailable(isFeaturebaseFeedbackAvailable(),'), 'the Settings handler uses the tested route guard');
});

test('Featurebase route callback opens only when the portal is available', () => {
  const featurebase = loadFeaturebase();
  const openedScreens: string[] = [];
  assert.equal(featurebase.isFeaturebaseBoardAvailable(true), true);
  assert.equal(featurebase.isFeaturebaseBoardAvailable(true, ''), false);
  assert.equal(featurebase.isFeaturebaseBoardAvailable(true, 'http://tempo1.featurebase.app/'), false);
  assert.equal(featurebase.openFeaturebaseBoardIfAvailable(
    featurebase.isFeaturebaseFeedbackAvailable(),
    () => openedScreens.push('featurebaseBoard'),
  ), true);
  assert.deepEqual(openedScreens, ['featurebaseBoard']);
  assert.equal(featurebase.openFeaturebaseBoardIfAvailable(false, () => openedScreens.push('featurebaseBoard')), false);
  assert.deepEqual(openedScreens, ['featurebaseBoard']);

  const appRoot = read('../src/app/AppRoot.tsx');
  const screen = read('../src/screens/FeaturebaseBoardScreen.tsx');
  assert.ok(appRoot.includes('openFeaturebaseBoardIfAvailable('), 'AppRoot uses the tested route guard');
  const gate = screen.indexOf('if (!isFeaturebaseBoardAvailable(enabled))');
  assert.ok(gate >= 0 && gate < screen.indexOf('<FeaturebasePortal'), 'the screen guard precedes portal mounting');
});

test('Featurebase notice discloses the public, no-account, unmoderated board before the portal action', () => {
  const screen = read('../src/screens/FeaturebaseBoardScreen.tsx');
  const featurebase = loadFeaturebase();
  const disclosure = screen.indexOf('This board is for Tempo product ideas');
  const continueAction = screen.indexOf('I’m 16 or older');

  assert.ok(screen.includes('Tempo is for people aged 16 and older'));
  assert.ok(screen.includes('self-attestation, not age verification'));
  assert.ok(screen.includes('Do not submit account information, work goals, rep or urge details, reflections, health details'));
  assert.ok(screen.includes('Anyone with the link can read it, vote, post an idea, and comment'));
  assert.ok(screen.includes('without a Tempo or Featurebase account'));
  assert.ok(screen.includes('Posts and comments appear immediately'));
  assert.ok(screen.includes('Tempo does not review them before publication'));
  assert.ok(screen.includes('may remove them afterward'));
  assert.ok(screen.includes('may appear in search engines'));
  assert.ok(screen.includes('Tempo does not send your email, account ID'));
  assert.ok(screen.includes('When you vote, post, or comment, Featurebase receives that action or content directly'));
  assert.ok(screen.includes('Featurebase may collect your IP address, device/browser/OS details'));
  assert.ok(screen.includes('marketing/advertising cookies'));
  assert.ok(screen.includes('Featurebase’s Terms say it may use suggestions you submit without restriction or compensation'));
  assert.ok(screen.includes('Deleting your Tempo account does not delete feedback on Featurebase'));
  assert.ok(screen.includes('To report offensive content or request removal, email support@focustempo.app'));
  assert.ok(screen.includes('Guest users do not receive replies or status-change notifications'));
  assert.ok(!screen.includes('requirements have not been confirmed'));
  assert.ok(!screen.includes('moderation timing is not yet confirmed'));
  assert.ok(disclosure >= 0);
  assert.ok(continueAction > disclosure);
  assert.ok(screen.includes('FEATUREBASE_VENDOR_PRIVACY_URL'));
  assert.ok(screen.includes('FEATUREBASE_COOKIE_POLICY_URL'));
  assert.ok(screen.includes('FEATUREBASE_TERMS_URL'));
  assert.ok(screen.includes('onPress={continueToBoard}'));
  assert.ok(screen.includes('backgroundColor: COLORS.ember'));
  assert.ok(screen.includes('{portalOpen ? ('));
  assert.equal(featurebase.FEATUREBASE_PORTAL_URL, 'https://tempo1.featurebase.app/');
  assert.equal(featurebase.FEATUREBASE_PRIVACY_URL, 'https://focustempo.app/privacy.html');
  assert.equal(featurebase.FEATUREBASE_VENDOR_PRIVACY_URL, 'https://help.featurebase.app/en/articles/4744036-privacy-policy');
  assert.equal(featurebase.FEATUREBASE_COOKIE_POLICY_URL, 'https://help.featurebase.app/en/articles/1850646-cookie-policy');
  assert.equal(featurebase.FEATUREBASE_TERMS_URL, 'https://help.featurebase.app/en/articles/5917992-terms-of-service');
  assert.ok(screen.includes('FEATUREBASE_PRIVACY_URL'));
});

test('Featurebase onOpenWindow routes same-origin, external HTTPS, and blocked-scheme targets', () => {
  const featurebase = loadFeaturebase();
  const navigatedWithinPortal: string[] = [];
  const openedExternally: string[] = [];
  const portalUrl = 'https://portal.example.test/';
  const handleOpenWindow = (url: string) => featurebase.handleFeaturebaseOpenWindow(
    url,
    portalUrl,
    targetUrl => navigatedWithinPortal.push(targetUrl),
    targetUrl => openedExternally.push(targetUrl),
  );

  handleOpenWindow('https://portal.example.test/ideas/42');
  handleOpenWindow('https://example.com/help');
  handleOpenWindow('mailto:hello@example.com');
  handleOpenWindow('javascript:alert(1)');

  assert.deepEqual(navigatedWithinPortal, ['https://portal.example.test/ideas/42']);
  assert.deepEqual(openedExternally, ['https://example.com/help']);

  const screen = read('../src/screens/FeaturebaseBoardScreen.tsx');
  assert.ok(screen.includes('handleFeaturebaseOpenWindow(targetUrl, url, setActiveUrl, openExternalLink)'));
  assert.ok(screen.includes('onOpenWindow={event => handleOpenWindow(event.nativeEvent.targetUrl)}'));
});

test('Featurebase native portal uses a single configured origin with loading, retry, error, and external-link handling', () => {
  const screen = read('../src/screens/FeaturebaseBoardScreen.tsx');
  assert.ok(screen.includes("originWhitelist={['*']}"));
  assert.ok(screen.includes('handleFeaturebaseNavigationRequest(request.url, url, openExternalLink, request.isTopFrame)'));
  assert.ok(screen.includes('Linking.openURL(targetUrl)'));
  assert.ok(screen.includes('onLoadEnd={() => setLoading(false)}'));
  assert.ok(screen.includes('if (!navigationState.loading) setLoading(false)'));
  assert.ok(screen.includes('onLoadProgress={event => {'));
  assert.ok(screen.includes('setTimeout(() => setLoading(false), 8000)'));
  assert.ok(screen.includes('onError={() => { setLoading(false); setFailed(true); }}'));
  assert.ok(screen.includes('onPress={retryLoad}'));
  assert.ok(screen.includes("BackHandler.addEventListener('hardwareBackPress'"));
  assert.ok(screen.includes('WebBrowser.openBrowserAsync(FEATUREBASE_PORTAL_URL)'));
});
