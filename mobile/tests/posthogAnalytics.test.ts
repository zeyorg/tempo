// TEM-276 consent-gated PostHog foundation. The module runs against a fake SDK whose
// capture path mirrors the SDK's processBeforeEnqueue, so before_send is exercised too.
export {};

type Stored = Map<string, string>;
type Sent = { event: string; properties: Record<string, unknown>; $set?: unknown; $set_once?: unknown };
type Analytics = typeof import('../src/shared/lib/posthog');

function loadAnalytics(options: { key?: string; storage?: Stored } = {}) {
  const libPath = require.resolve('../src/shared/lib/posthog');
  const constantsPath = require.resolve('../src/shared/constants/posthog');
  delete require.cache[libPath];
  delete require.cache[constantsPath];

  const storage: Stored = options.storage ?? new Map<string, string>();
  const clients: FakePostHog[] = [];
  const appStateListeners: Array<(state: string) => void> = [];

  class FakePostHog {
    readonly key: string;
    readonly sdkOptions: Record<string, any>;
    optedOut: boolean;
    resetCount = 0;
    identifyCalls = 0;
    sent: Sent[] = [];
    // Session-level properties the SDK merges into every event (screen() registers $screen_name here).
    sessionProps: Record<string, unknown> = {};

    constructor(key: string, sdkOptions: Record<string, any>) {
      this.key = key;
      this.sdkOptions = sdkOptions;
      // defaultOptIn: false starts the SDK opted out; the module must opt in after consent.
      this.optedOut = sdkOptions.defaultOptIn === false;
      clients.push(this);
    }

    optIn() {
      this.optedOut = false;
    }

    optOut() {
      this.optedOut = true;
    }

    // The SDK's reset() clears the persisted opt-in, so the state falls back to defaultOptIn.
    reset() {
      this.resetCount += 1;
      this.optedOut = !(this.sdkOptions.defaultOptIn ?? true);
    }

    identify() {
      this.identifyCalls += 1;
    }

    // Mirrors the SDK: screen(name) also registers $screen_name for the session.
    screen(name: string) {
      this.sessionProps.$screen_name = name;
      this.capture('$screen', { $screen_name: name });
    }

    capture(event: string, callerProperties: Record<string, unknown> = {}) {
      if (this.optedOut) return;
      // The SDK merges session properties into every event before before_send runs.
      const properties = { ...this.sessionProps, ...callerProperties };
      const before = this.sdkOptions.before_send;
      const hooks: Array<(e: any) => any> = Array.isArray(before) ? before : before ? [before] : [];
      let result: any = {
        uuid: 'test-uuid',
        event,
        properties,
        $set: properties.$set,
        $set_once: properties.$set_once,
        timestamp: new Date(0),
      };
      for (const hook of hooks) {
        result = hook(result);
        if (!result) return;
      }
      this.sent.push({
        event: result.event,
        properties: result.properties ?? properties,
        $set: result.$set,
        $set_once: result.$set_once,
      });
    }
  }

  const fakes: Record<string, unknown> = {
    '@react-native-async-storage/async-storage': {
      __esModule: true,
      default: {
        getItem: async (key: string) => storage.get(key) ?? null,
        setItem: async (key: string, value: string) => {
          storage.set(key, value);
        },
        removeItem: async (key: string) => {
          storage.delete(key);
        },
      },
    },
    'react-native': {
      AppState: {
        addEventListener: (type: string, listener: (state: string) => void) => {
          if (type === 'change') appStateListeners.push(listener);
          return { remove() {} };
        },
      },
    },
    'posthog-react-native': { PostHog: FakePostHog },
  };

  // Scoped to requests made by the module under test. The wrapper stays installed so a
  // later dynamic import('posthog-react-native') still resolves to this load's fake.
  const Module = require('module');
  const previousLoad = Module._load;
  Module._load = function patchedLoad(request: string, parent: { filename?: string } | null, isMain: boolean) {
    const fromLib = parent?.filename?.replace(/\\/g, '/').endsWith('/src/shared/lib/posthog.ts');
    if (fromLib && Object.prototype.hasOwnProperty.call(fakes, request)) return fakes[request];
    return previousLoad.call(this, request, parent, isMain);
  };

  const previousKey = process.env.EXPO_PUBLIC_POSTHOG_KEY;
  if (options.key === undefined) delete process.env.EXPO_PUBLIC_POSTHOG_KEY;
  else process.env.EXPO_PUBLIC_POSTHOG_KEY = options.key;
  let mod: Analytics;
  try {
    mod = require(libPath) as Analytics;
  } finally {
    if (previousKey === undefined) delete process.env.EXPO_PUBLIC_POSTHOG_KEY;
    else process.env.EXPO_PUBLIC_POSTHOG_KEY = previousKey;
  }

  return {
    mod,
    clients,
    storage,
    emitAppState(state: string) {
      appStateListeners.forEach(listener => listener(state));
    },
  };
}

function withDevFlag<T>(value: boolean, fn: () => Promise<T>): Promise<T> {
  const globals = globalThis as { __DEV__?: boolean };
  globals.__DEV__ = value;
  return fn().finally(() => {
    delete globals.__DEV__;
  });
}

test('durationBucket puts 0 and 59 seconds in the <60s bucket', () => {
  const { mod } = loadAnalytics();
  assert.strictEqual(mod.durationBucket(0), '<60s');
  assert.strictEqual(mod.durationBucket(59), '<60s');
});

test('durationBucket starts 60-299s at 60 and ends it at 299', () => {
  const { mod } = loadAnalytics();
  assert.strictEqual(mod.durationBucket(60), '60-299s');
  assert.strictEqual(mod.durationBucket(299), '60-299s');
});

test('durationBucket starts 300-899s at 300 and ends it at 899', () => {
  const { mod } = loadAnalytics();
  assert.strictEqual(mod.durationBucket(300), '300-899s');
  assert.strictEqual(mod.durationBucket(899), '300-899s');
});

test('durationBucket starts 900s+ at 900', () => {
  const { mod } = loadAnalytics();
  assert.strictEqual(mod.durationBucket(900), '900s+');
  assert.strictEqual(mod.durationBucket(86400), '900s+');
});

test('durationBucket returns undefined for NaN, negative and missing durations', () => {
  const { mod } = loadAnalytics();
  assert.strictEqual(mod.durationBucket(Number.NaN), undefined);
  assert.strictEqual(mod.durationBucket(-1), undefined);
  assert.strictEqual(mod.durationBucket(undefined as unknown as number), undefined);
});

test('no client is created and nothing is captured without consent', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.restoreAnalyticsConsent();
  assert.strictEqual(clients.length, 0);
  assert.strictEqual(mod.track('onboarding_started'), false);
  assert.strictEqual(clients.length, 0);
});

test('granting consent creates one client and the next track is captured', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(clients.length, 1);
  assert.strictEqual(mod.track('onboarding_started'), true);
  assert.deepStrictEqual(clients[0].sent.map(sent => sent.event), ['onboarding_started']);
});

test('an empty EXPO_PUBLIC_POSTHOG_KEY keeps analytics fully off even with consent', async () => {
  const { mod, clients } = loadAnalytics({ key: '' });
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(clients.length, 0);
  assert.strictEqual(mod.track('onboarding_started'), false);
});

test('a missing EXPO_PUBLIC_POSTHOG_KEY keeps analytics fully off even with consent', async () => {
  const { mod, clients } = loadAnalytics();
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(clients.length, 0);
  assert.strictEqual(mod.track('onboarding_started'), false);
});

test('dev builds never create a client, even with consent', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await withDevFlag(true, () => mod.setAnalyticsConsent(true));
  assert.strictEqual(clients.length, 0);
  assert.strictEqual(mod.track('onboarding_started'), false);
});

test('track rejects an unknown event name', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(mod.track('account_deleted'), false);
  assert.deepStrictEqual(clients[0].sent, []);
});

test('track rejects a property that is not on that event allowlist', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(mod.track('onboarding_started', { goal: 'Deep work for thesis' }), false);
  assert.deepStrictEqual(clients[0].sent, []);
});

test('track rejects enum values outside the static lists', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(mod.track('onboarding_step_completed', { step_id: 'name_entry' }), false);
  assert.strictEqual(mod.track('feature_used', { feature_id: 'delete_account' }), false);
  assert.strictEqual(mod.track('rep_started', { source: 'widget', mode: 'Intense' }), false);
  assert.strictEqual(mod.track('rep_started', { source: 'planned', mode: 'Turbo' }), false);
  assert.strictEqual(mod.track('rep_saved', { outcome: 'great', countable: true, duration_bucket: '900s+' }), false);
  assert.strictEqual(mod.track('rep_saved', { outcome: 'clean', countable: 'yes', duration_bucket: '900s+' }), false);
  assert.strictEqual(mod.track('rep_saved', { outcome: 'clean', countable: true, duration_bucket: '15m' }), false);
  assert.deepStrictEqual(clients[0].sent, []);
});

test('track accepts a valid rep_saved event and captures only its allowlisted properties', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(
    mod.track('rep_saved', { outcome: 'returned', countable: true, duration_bucket: '300-899s' }),
    true,
  );
  assert.deepStrictEqual(clients[0].sent[0].event, 'rep_saved');
  assert.deepStrictEqual(clients[0].sent[0].properties, {
    outcome: 'returned',
    countable: true,
    duration_bucket: '300-899s',
  });
});

test('trackScreen sends a static route name through posthog.screen', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(mod.trackScreen('timer'), true);
  assert.deepStrictEqual(
    clients[0].sent.map(sent => [sent.event, sent.properties]),
    [['$screen', { $screen_name: 'timer' }]],
  );
});

test('trackScreen rejects names that are not on the static screen list', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(mod.trackScreen('CANARY_ROUTE'), false);
  assert.strictEqual(mod.trackScreen('adminConsole'), false);
  assert.strictEqual(mod.trackScreen('Timer'), false);
  assert.deepStrictEqual(clients[0].sent, []);
});

test('trackScreen strips params, query strings and ids before the allowlist check', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(mod.trackScreen('timer?repId=CANARY_REP'), true);
  assert.strictEqual(mod.trackScreen('tempo://recovery/CANARY_ID?token=CANARY_TOKEN#frag'), true);
  assert.strictEqual(mod.trackScreen('/dashboard/'), true);
  assert.deepStrictEqual(
    clients[0].sent.map(sent => sent.properties.$screen_name),
    ['timer', 'recovery', 'dashboard'],
  );
  assert.ok(!JSON.stringify(clients[0].sent).includes('CANARY'));
});

test('trackScreen sends nothing without consent', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  assert.strictEqual(mod.trackScreen('dashboard'), false);
  await mod.setAnalyticsConsent(true);
  await mod.setAnalyticsConsent(false);
  assert.strictEqual(mod.trackScreen('dashboard'), false);
  assert.deepStrictEqual(clients[0].sent, []);
});

test('before_send drops SDK events that are not on the approved list', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  const client = clients[0];
  client.capture('$rageclick', { $x: 10, $y: 20, $el_text: 'CANARY_TEXT' });
  client.capture('$autocapture', { $elements: [{ text: 'CANARY_TEXT' }] });
  client.capture('$identify', { $set: { email: 'CANARY_TEXT' } });
  client.capture('$feature_flag_called', { $feature_flag: 'CANARY_TEXT' });
  client.capture('made_up_event', { foo: 'CANARY_TEXT' });
  assert.deepStrictEqual(client.sent, []);
});

test('before_send keeps only SDK envelope keys and allowlisted properties on rep_saved', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  const client = clients[0];
  client.capture('rep_saved', {
    outcome: 'clean',
    countable: true,
    duration_bucket: '900s+',
    goal: 'CANARY_GOAL',
    note: 'CANARY_NOTE',
    label: 'CANARY_LABEL',
    $screen_name: 'CANARY_ROUTE',
    $lib: 'posthog-react-native',
    $session_id: 'session-1',
    $screen_width: 390,
    $active_feature_flags: ['CANARY_FLAG'],
    $set: { email: 'CANARY_EMAIL' },
  });
  assert.deepStrictEqual(client.sent.map(sent => sent.event), ['rep_saved']);
  assert.deepStrictEqual(client.sent[0].properties, {
    outcome: 'clean',
    countable: true,
    duration_bucket: '900s+',
    $lib: 'posthog-react-native',
    $session_id: 'session-1',
  });
  assert.strictEqual(client.sent[0].$set, undefined);
  assert.ok(!JSON.stringify(client.sent).includes('CANARY'));
});

test('before_send strips $set and $set_once so an event cannot change person properties', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  clients[0].capture('rep_started', {
    source: 'quick_rep',
    mode: 'Intense',
    $set: { email: 'CANARY_EMAIL' },
    $set_once: { first_name: 'CANARY_NAME' },
  });
  assert.strictEqual(clients[0].sent[0].$set, undefined);
  assert.strictEqual(clients[0].sent[0].$set_once, undefined);
  assert.ok(!JSON.stringify(clients[0].sent).includes('CANARY'));
});

test('before_send reduces $exception to the exception type and drops message, values, steps and level', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  clients[0].capture('$exception', {
    $exception_list: [
      {
        type: 'TypeError',
        value: 'CANARY_MESSAGE from a rep note',
        mechanism: { type: 'onerror', handled: false, synthetic: false },
        stacktrace: { type: 'raw', frames: [{ filename: 'index.bundle', function: 'CANARY_FN' }] },
      },
    ],
    $exception_level: 'fatal',
    $exception_steps: [{ message: 'CANARY_STEP', timestamp: '2026-10-23T00:00:00.000Z' }],
    $exception_component_stack: 'CANARY_COMPONENT',
    $lib: 'posthog-react-native',
  });
  assert.deepStrictEqual(clients[0].sent[0].properties, {
    $exception_list: [{ type: 'TypeError' }],
    $lib: 'posthog-react-native',
  });
  assert.ok(!JSON.stringify(clients[0].sent).includes('CANARY'));
});

test('before_send drops the deep-link url from Application Opened and keeps lifecycle versions', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  clients[0].capture('Application Opened', {
    url: 'tempo://reset-password?access_token=CANARY_TOKEN#refresh=CANARY',
    $app_version: '1.0.0',
    $lib: 'posthog-react-native',
  });
  clients[0].capture('Application Updated', {
    previous_version: '0.9.0',
    previous_build: '41',
    $app_version: '1.0.0',
    $app_build: '42',
  });
  assert.deepStrictEqual(
    clients[0].sent.map(sent => sent.properties),
    [
      { $app_version: '1.0.0', $lib: 'posthog-react-native' },
      { previous_version: '0.9.0', previous_build: '41', $app_version: '1.0.0', $app_build: '42' },
    ],
  );
  assert.ok(!JSON.stringify(clients[0].sent).includes('CANARY'));
});

test('before_send keeps $screen_name and $current_url only as static route names', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  clients[0].capture('$screen', { $screen_name: 'timer?rep=CANARY_REP', $current_url: 'tempo://timer/CANARY_ID' });
  clients[0].capture('$screen', { $screen_name: 'CANARY_ROUTE' });
  clients[0].capture('$screen', { $screen_name: 'dashboard', $current_url: 'https://example.invalid/CANARY' });
  assert.deepStrictEqual(
    clients[0].sent.map(sent => sent.properties),
    [{ $screen_name: 'timer', $current_url: 'timer' }, { $screen_name: 'dashboard' }],
  );
  assert.ok(!JSON.stringify(clients[0].sent).includes('CANARY'));
});

test('before_send never lets a session-level screen name reach a non-screen event', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  mod.trackScreen('timer');
  mod.track('onboarding_started');
  assert.deepStrictEqual(
    clients[0].sent.map(sent => [sent.event, sent.properties]),
    [
      ['$screen', { $screen_name: 'timer' }],
      ['onboarding_started', {}],
    ],
  );
});

test('no canary text from user content reaches any sent event', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  const canary = 'CANARY_SWEEP_7f2';
  const client = clients[0];
  assert.strictEqual(mod.track('rep_started', { source: canary, mode: 'Intense' }), false);
  assert.strictEqual(mod.track('feature_used', { feature_id: canary }), false);
  assert.strictEqual(mod.trackScreen(`timer?goal=${canary}`), true);
  assert.strictEqual(mod.track('rep_saved', { outcome: 'clean', countable: true, duration_bucket: '60-299s', note: canary }), false);
  assert.strictEqual(mod.track('rep_saved', { outcome: 'clean', countable: true, duration_bucket: '60-299s' }), true);
  client.capture('Application Opened', { url: `tempo://x?t=${canary}` });
  client.capture('$exception', { $exception_list: [{ type: 'Error', value: canary }] });
  assert.strictEqual(client.sent.length, 4);
  assert.ok(!JSON.stringify(client.sent).includes(canary));
});

test('onboarding_exited is sent when the app backgrounds during onboarding, with the last viewed step', async () => {
  const { mod, clients, emitAppState } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  mod.track('onboarding_started');
  mod.track('onboarding_step_viewed', { step_id: 'goal' });
  emitAppState('background');
  assert.deepStrictEqual(clients[0].sent.map(sent => [sent.event, sent.properties]), [
    ['onboarding_started', {}],
    ['onboarding_step_viewed', { step_id: 'goal' }],
    ['onboarding_exited', { step_id: 'goal' }],
  ]);
});

test('onboarding_exited names the hook step when the app backgrounds before any step is viewed', async () => {
  const { mod, clients, emitAppState } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  mod.track('onboarding_started');
  emitAppState('background');
  assert.deepStrictEqual(clients[0].sent.map(sent => [sent.event, sent.properties]), [
    ['onboarding_started', {}],
    ['onboarding_exited', { step_id: 'hook' }],
  ]);
});

test('onboarding_step_completed also moves the step that onboarding_exited reports', async () => {
  const { mod, clients, emitAppState } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  mod.track('onboarding_started');
  mod.track('onboarding_step_completed', { step_id: 'guided_rep' });
  emitAppState('background');
  assert.deepStrictEqual(clients[0].sent[2], {
    event: 'onboarding_exited',
    properties: { step_id: 'guided_rep' },
    $set: undefined,
    $set_once: undefined,
  });
});

test('onboarding_exited never fires before onboarding starts or after it completes', async () => {
  const { mod, clients, emitAppState } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  emitAppState('background');
  mod.track('onboarding_started');
  mod.track('onboarding_completed');
  emitAppState('background');
  assert.deepStrictEqual(clients[0].sent.map(sent => sent.event), ['onboarding_started', 'onboarding_completed']);
});

test('onboarding_exited fires for each background while onboarding is still active', async () => {
  const { mod, clients, emitAppState } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  mod.track('onboarding_started');
  emitAppState('background');
  emitAppState('active');
  emitAppState('background');
  assert.deepStrictEqual(clients[0].sent.map(sent => sent.event), [
    'onboarding_started',
    'onboarding_exited',
    'onboarding_exited',
  ]);
});

test('a step viewed before onboarding starts does not set the step that onboarding_exited reports', async () => {
  const { mod, clients, emitAppState } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  mod.track('onboarding_step_viewed', { step_id: 'paywall' });
  mod.track('onboarding_started');
  emitAppState('background');
  assert.deepStrictEqual(clients[0].sent.map(sent => [sent.event, sent.properties]), [
    ['onboarding_step_viewed', { step_id: 'paywall' }],
    ['onboarding_started', {}],
    ['onboarding_exited', { step_id: 'hook' }],
  ]);
});

test('onboarding_exited does not fire once consent is revoked', async () => {
  const { mod, clients, emitAppState } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  mod.track('onboarding_started');
  await mod.setAnalyticsConsent(false);
  emitAppState('background');
  assert.deepStrictEqual(clients[0].sent.map(sent => sent.event), ['onboarding_started']);
});

test('revoking consent stops capture and the SDK opts out', async () => {
  const { mod, clients, emitAppState } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(mod.track('onboarding_started'), true);
  await mod.setAnalyticsConsent(false);
  assert.strictEqual(mod.track('onboarding_step_viewed', { step_id: 'goal' }), false);
  emitAppState('background');
  assert.strictEqual(clients[0].optedOut, true);
  assert.deepStrictEqual(clients[0].sent.map(sent => sent.event), ['onboarding_started']);
});

test('granting consent again resumes capture on the same SDK client', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  await mod.setAnalyticsConsent(false);
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(clients.length, 1);
  assert.strictEqual(mod.track('onboarding_started'), true);
  assert.deepStrictEqual(clients[0].sent.map(sent => sent.event), ['onboarding_started']);
});

test('a relaunch restores a stored grant, and a stored revoke keeps analytics off', async () => {
  const storage = new Map<string, string>();
  const before = loadAnalytics({ key: 'phc_test_key', storage });
  await before.mod.setAnalyticsConsent(true);

  const restored = loadAnalytics({ key: 'phc_test_key', storage });
  await restored.mod.restoreAnalyticsConsent();
  assert.strictEqual(restored.clients.length, 1);
  assert.strictEqual(restored.mod.track('onboarding_started'), true);
  await restored.mod.setAnalyticsConsent(false);

  const relaunched = loadAnalytics({ key: 'phc_test_key', storage });
  await relaunched.mod.restoreAnalyticsConsent();
  assert.strictEqual(relaunched.clients.length, 0);
  assert.strictEqual(relaunched.mod.track('onboarding_started'), false);
});

test('resetAnalyticsIdentity is safe before any client exists', () => {
  const { mod } = loadAnalytics({ key: 'phc_test_key' });
  assert.doesNotThrow(() => mod.resetAnalyticsIdentity());
});

test('resetAnalyticsIdentity resets the SDK identity and ends onboarding exit tracking', async () => {
  const { mod, clients, emitAppState } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  mod.track('onboarding_started');
  mod.resetAnalyticsIdentity();
  emitAppState('background');
  assert.strictEqual(clients[0].resetCount, 1);
  assert.deepStrictEqual(clients[0].sent.map(sent => sent.event), ['onboarding_started']);
});

test('a reset keeps consented capture on, because the SDK reset clears its opt-in', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  mod.resetAnalyticsIdentity();
  assert.strictEqual(clients[0].optedOut, false);
  assert.strictEqual(mod.track('onboarding_started'), true);
  assert.deepStrictEqual(clients[0].sent.map(sent => sent.event), ['onboarding_started']);
});

test('a reset after a relaunch with a stored grant keeps capture on', async () => {
  const storage = new Map<string, string>();
  const before = loadAnalytics({ key: 'phc_test_key', storage });
  await before.mod.setAnalyticsConsent(true);
  const relaunched = loadAnalytics({ key: 'phc_test_key', storage });
  await relaunched.mod.restoreAnalyticsConsent();
  relaunched.mod.resetAnalyticsIdentity();
  assert.strictEqual(relaunched.mod.track('onboarding_started'), true);
  assert.deepStrictEqual(relaunched.clients[0].sent.map(sent => sent.event), ['onboarding_started']);
});

test('a reset after revoked consent leaves the SDK opted out', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  await mod.setAnalyticsConsent(false);
  mod.resetAnalyticsIdentity();
  assert.strictEqual(clients[0].optedOut, true);
  assert.strictEqual(mod.track('onboarding_started'), false);
  assert.deepStrictEqual(clients[0].sent, []);
});

test('the SDK is created with the approved EU host and privacy options', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  const options = clients[0].sdkOptions;
  assert.deepStrictEqual(
    {
      host: options.host,
      persistence: options.persistence,
      defaultOptIn: options.defaultOptIn,
      enablePersistSessionIdAcrossRestart: options.enablePersistSessionIdAcrossRestart,
      captureAppLifecycleEvents: options.captureAppLifecycleEvents,
      personProfiles: options.personProfiles,
      enableSessionReplay: options.enableSessionReplay,
      disableGeoip: options.disableGeoip,
      preloadFeatureFlags: options.preloadFeatureFlags,
      disableRemoteFeatureFlags: options.disableRemoteFeatureFlags,
      disableSurveys: options.disableSurveys,
      errorTracking: options.errorTracking,
      addTracingHeaders: options.addTracingHeaders,
      captureScreens: options.captureScreens,
      captureTouches: options.captureTouches,
      disabled: options.disabled,
    },
    {
      host: 'https://eu.i.posthog.com',
      persistence: 'file',
      defaultOptIn: false,
      enablePersistSessionIdAcrossRestart: false,
      captureAppLifecycleEvents: true,
      personProfiles: 'identified_only',
      enableSessionReplay: false,
      disableGeoip: true,
      preloadFeatureFlags: false,
      disableRemoteFeatureFlags: true,
      disableSurveys: true,
      errorTracking: {
        autocapture: { uncaughtExceptions: true, unhandledRejections: true, console: [], nativeCrashes: false },
      },
      addTracingHeaders: undefined,
      captureScreens: undefined,
      captureTouches: undefined,
      disabled: false,
    },
  );
  assert.strictEqual(typeof options.before_send, 'function');
  assert.strictEqual(options.logs.beforeSend({ body: 'CANARY' }), null);
});

test('a full consent, screen, event and reset flow never calls identify', async () => {
  const { mod, clients, emitAppState } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  mod.trackScreen('dashboard');
  mod.track('onboarding_started');
  emitAppState('background');
  mod.resetAnalyticsIdentity();
  await mod.setAnalyticsConsent(false);
  assert.strictEqual(clients[0].identifyCalls, 0);
});
