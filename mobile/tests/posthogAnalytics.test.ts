// TEM-276 consent-gated PostHog foundation. The module runs against a fake SDK whose
// capture path mirrors the SDK's processBeforeEnqueue, so before_send is exercised too.
export {};

import fs from 'fs';
import path from 'path';
import {
  ANALYTICS_COLLECTION_ENABLED,
  ANALYTICS_CONSENT_UI_ENABLED,
} from '../src/shared/constants/posthog';

declare const test: (name: string, fn: () => void | Promise<void>) => void;


type Stored = Map<string, string>;
type Sent = { event: string; properties: Record<string, unknown>; $set?: unknown; $set_once?: unknown };
type Analytics = typeof import('../src/shared/lib/posthog');

function loadAnalytics(options: {
  key?: string;
  host?: string;
  storage?: Stored;
  mappingError?: { code: string; message?: string } | null;
  ownerId?: string | null;
  sdkDistinctId?: string;
  collectionEnabled?: boolean;
} = {}) {
  const libPath = require.resolve('../src/shared/lib/posthog');
  const constantsPath = require.resolve('../src/shared/constants/posthog');
  delete require.cache[libPath];
  delete require.cache[constantsPath];

  const storage: Stored = options.storage ?? new Map<string, string>();
  const clients: FakePostHog[] = [];
  const appStateListeners: Array<(state: string) => void> = [];
  const mappingWrites: Array<{ userId: string; analyticsId: string }> = [];
  const steps: string[] = [];
  let analyticsIdCounter = 0;
  const newAnalyticsId = () => `00000000-0000-4000-8000-${String(++analyticsIdCounter).padStart(12, '0')}`;
  // Stands in for the supabase-layer writer that AppRoot injects. A refused write reports false.
  const writeMapping = async (userId: string, analyticsId: string): Promise<boolean> => {
    steps.push('mapping');
    mappingWrites.push({ userId, analyticsId });
    return !options.mappingError;
  };

  class FakePostHog {
    readonly key: string;
    readonly sdkOptions: Record<string, any>;
    optedOut: boolean;
    resetCount = 0;
    identifyCalls = 0;
    sent: Sent[] = [];
    readonly persisted = new Map<string, unknown>();
    queuesAtReset: Record<string, unknown> = {};
    // Session-level properties the SDK merges into every event (screen() registers $screen_name here).
    sessionProps: Record<string, unknown> = {};

    constructor(key: string, sdkOptions: Record<string, any>) {
      this.key = key;
      this.sdkOptions = sdkOptions;
      this.persisted.set('distinct_id', options.sdkDistinctId ?? sdkOptions.bootstrap?.distinctId ?? newAnalyticsId());
      // defaultOptIn: false starts the SDK opted out; the module must opt in after consent.
      this.optedOut = sdkOptions.defaultOptIn === false;
      steps.push('construct');
      clients.push(this);
    }

    ready() {
      return Promise.resolve();
    }

    optIn() {
      this.optedOut = false;
    }

    optOut() {
      this.optedOut = true;
    }

    getPersistedProperty(key: string) {
      return this.persisted.get(key);
    }

    setPersistedProperty(key: string, value: unknown | null) {
      if (value === null) this.persisted.delete(key);
      else this.persisted.set(key, value);
    }

    // The SDK's reset() clears the persisted opt-in, so the state falls back to defaultOptIn.
    reset() {
      this.resetCount += 1;
      steps.push('reset');
      const queueKeys = ['queue', 'ai_queue', 'ai_capture_queue', 'logs_queue'];
      this.queuesAtReset = Object.fromEntries(queueKeys.map(key => [key, this.persisted.get(key)]));
      const queues = new Map([...this.persisted].filter(([key]) => queueKeys.includes(key)));
      this.persisted.clear();
      for (const [key, value] of queues) this.persisted.set(key, value);
      this.persisted.set('distinct_id', newAnalyticsId());
      this.optedOut = !(this.sdkOptions.defaultOptIn ?? true);
    }

    getDistinctId() {
      return this.persisted.get('distinct_id') as string;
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

    captureException(error: unknown) {
      const exception = error instanceof Error ? error : new Error(String(error));
      this.capture('$exception', {
        $exception_list: [{ type: exception.name, value: exception.message }],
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
    'expo-crypto': { randomUUID: newAnalyticsId },
    'posthog-react-native': {
      PostHog: FakePostHog,
      PostHogPersistedProperty: { Queue: 'queue', AiQueue: 'ai_queue', AiCaptureQueue: 'ai_capture_queue', LogsQueue: 'logs_queue' },
    },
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
  const previousHost = process.env.EXPO_PUBLIC_POSTHOG_HOST;
  if (options.key === undefined) delete process.env.EXPO_PUBLIC_POSTHOG_KEY;
  else process.env.EXPO_PUBLIC_POSTHOG_KEY = options.key;
  process.env.EXPO_PUBLIC_POSTHOG_HOST = options.host ?? 'https://eu.i.posthog.com';
  let mod: Analytics;
  try {
    const constants = require(constantsPath) as { ANALYTICS_COLLECTION_ENABLED?: boolean };
    constants.ANALYTICS_COLLECTION_ENABLED = options.collectionEnabled ?? true;
    mod = require(libPath) as Analytics;
    mod.setPosthogIdentityMappingWriter(writeMapping);
    void mod.setAnalyticsIdentityOwner(options.ownerId === undefined ? 'user-a' : options.ownerId);
  } finally {
    if (previousKey === undefined) delete process.env.EXPO_PUBLIC_POSTHOG_KEY;
    else process.env.EXPO_PUBLIC_POSTHOG_KEY = previousKey;
    if (previousHost === undefined) delete process.env.EXPO_PUBLIC_POSTHOG_HOST;
    else process.env.EXPO_PUBLIC_POSTHOG_HOST = previousHost;
  }

  return {
    mod,
    clients,
    storage,
    mappingWrites,
    steps,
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

test('identity mapping failure keeps the PostHog client and capture disabled', async () => {
  const { mod, clients, mappingWrites } = loadAnalytics({
    key: 'phc_test_key',
    mappingError: { code: '42501', message: 'row-level security denied the insert' },
  });
  await mod.setAnalyticsIdentityOwner('user-a');
  await mod.setAnalyticsConsent(true);

  assert.strictEqual(mappingWrites.length, 1);
  assert.strictEqual(mappingWrites[0].userId, 'user-a');
  assert.match(mappingWrites[0].analyticsId, /^[0-9a-f-]{36}$/i);
  assert.notStrictEqual(mappingWrites[0].analyticsId, 'user-a');
  assert.strictEqual(clients.length, 0);
  assert.strictEqual(mod.track('onboarding_started'), false);
});

test('granting consent writes an insert-only private mapping before creating the PostHog client', async () => {
  const { mod, clients, mappingWrites, steps } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(clients.length, 1);
  assert.deepStrictEqual(steps, ['mapping', 'construct']);
  assert.strictEqual(mappingWrites.length, 1);
  assert.strictEqual(mappingWrites[0].userId, 'user-a');
  assert.strictEqual(mappingWrites[0].analyticsId, clients[0].sdkOptions.bootstrap.distinctId);
  assert.notStrictEqual(mappingWrites[0].analyticsId, 'user-a');
  assert.strictEqual(mod.track('onboarding_started'), true);
  assert.deepStrictEqual(clients[0].sent.map(sent => sent.event), ['onboarding_started']);
});

test('posthog.ts imports no Supabase code and names no identity table', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/shared/lib/posthog.ts'), 'utf8');
  assert.ok(!/from\s+['"][^'"]*supabase/.test(source), 'shared/lib does not import the supabase layer');
  assert.ok(!source.includes('posthog_identity_mappings'), 'the mapping table is written from the supabase layer');
});

test('a mapping writer that rejects keeps the PostHog client and capture disabled', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  mod.setPosthogIdentityMappingWriter(async () => {
    throw new Error('network unavailable');
  });
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(clients.length, 0);
  assert.strictEqual(mod.track('onboarding_started'), false);
});

test('without an injected mapping writer (Supabase not configured) nothing starts and no local identity is read or written', async () => {
  class ReadSpyStorage extends Map<string, string> {
    readKeys: string[] = [];

    override get(key: string): string | undefined {
      this.readKeys.push(key);
      return super.get(key);
    }
  }
  const storage = new ReadSpyStorage();
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key', storage });
  mod.setPosthogIdentityMappingWriter(null);
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(clients.length, 0);
  assert.ok(!storage.readKeys.includes('tempo_posthog_identity'), 'the local identity is not read');
  assert.strictEqual(storage.has('tempo_posthog_identity'), false, 'the local identity is not written');
  assert.strictEqual(mod.track('onboarding_started'), false);
});

test('consent without a verified owner creates no mapping or client', async () => {
  const { mod, clients, mappingWrites } = loadAnalytics({ key: 'phc_test_key', ownerId: null });
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(mappingWrites.length, 0);
  assert.strictEqual(clients.length, 0);
  assert.strictEqual(mod.track('onboarding_started'), false);
});

test('a stale SDK identity is reset and remapped before capture is enabled', async () => {
  const staleId = '00000000-0000-4000-8000-000000000099';
  const { mod, clients, mappingWrites, steps } = loadAnalytics({ key: 'phc_test_key', sdkDistinctId: staleId });
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(clients.length, 1);
  assert.deepStrictEqual(steps, ['mapping', 'construct', 'reset', 'mapping']);
  assert.strictEqual(mappingWrites.length, 2);
  assert.notStrictEqual(clients[0].getDistinctId(), staleId);
  assert.strictEqual(clients[0].optedOut, false);
  assert.strictEqual(mod.track('onboarding_started'), true);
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

test('a missing or unapproved EXPO_PUBLIC_POSTHOG_HOST keeps analytics fully off', async () => {
  for (const host of ['', 'https://us.i.posthog.com']) {
    const { mod, clients, mappingWrites } = loadAnalytics({ key: 'phc_test_key', host });
    await mod.setAnalyticsConsent(true);
    assert.strictEqual(mappingWrites.length, 0);
    assert.strictEqual(clients.length, 0);
    assert.strictEqual(mod.track('onboarding_started'), false);
  }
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

test('paywall events accept only static surfaces and plan values', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);

  for (const surface of ['onboarding', 'analytics', 'log', 'plan_session', 'settings', 'ritual']) {
    assert.strictEqual(mod.track('paywall_viewed', { surface }), true);
  }
  assert.strictEqual(mod.track('paywall_viewed', { surface: 'account_email@example.com' }), false);
  assert.strictEqual(mod.track('paywall_viewed', { surface: 'analytics', route: 'CANARY_ROUTE' }), false);
  assert.strictEqual(mod.track('paywall_plan_selected', { surface: 'onboarding', plan: 'annual' }), true);
  assert.strictEqual(mod.track('paywall_continue', { surface: 'settings', plan: 'weekly' }), true);
  assert.strictEqual(mod.track('paywall_dismissed', { surface: 'ritual', plan: 'monthly' }), true);
  assert.strictEqual(mod.track('paywall_plan_selected', { surface: 'analytics', plan: 'lifetime' }), false);
  assert.strictEqual(mod.track('paywall_continue', { surface: 'CANARY_SURFACE', plan: 'annual' }), false);
  assert.strictEqual(mod.track('paywall_dismissed', { surface: 'log', plan: 'annual', goal: 'CANARY_GOAL' }), false);
  assert.ok(!JSON.stringify(clients[0].sent).includes('CANARY'));
});

test('rep return-loop events accept only their static properties', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(mod.track('urge_logged', { context: 'during_rep' }), true);
  assert.strictEqual(mod.track('urge_logged', { context: 'outside_rep' }), true);
  assert.strictEqual(mod.track('urge_logged', { context: 'CANARY_ROUTE' }), false);
  assert.strictEqual(mod.track('urge_surf_started'), true);
  assert.strictEqual(mod.track('urge_surf_started', { route_name: 'CANARY_ROUTE' }), false);
  assert.strictEqual(mod.track('rep_returned'), true);
  assert.strictEqual(mod.track('reset_completed'), true);
  assert.strictEqual(mod.track('analytics_viewed'), true);
  assert.deepStrictEqual(clients[0].sent.map(sent => [sent.event, sent.properties]), [
    ['urge_logged', { context: 'during_rep' }],
    ['urge_logged', { context: 'outside_rep' }],
    ['urge_surf_started', {}],
    ['rep_returned', {}],
    ['reset_completed', {}],
    ['analytics_viewed', {}],
  ]);
  assert.ok(!JSON.stringify(clients[0].sent).includes('CANARY'));
});

test('urge_surf_completed accepts no properties and rejects route data', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(mod.track('urge_surf_completed', { route_name: 'CANARY_ROUTE' }), false);
  assert.strictEqual(mod.track('urge_surf_completed'), true);
  assert.deepStrictEqual(clients[0].sent.map(sent => [sent.event, sent.properties]), [
    ['urge_surf_completed', {}],
  ]);
  assert.ok(!JSON.stringify(clients[0].sent).includes('CANARY_ROUTE'));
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
  assert.strictEqual(mod.track('rep_started', { source: 'recommended', mode: 'Moderate' }), false);
  assert.strictEqual(mod.track('rep_started', { source: 'planned', mode: 'Turbo' }), false);
  assert.strictEqual(mod.track('rep_saved', { outcome: 'great', countable: true, duration_bucket: '900s+' }), false);
  assert.strictEqual(mod.track('rep_saved', { outcome: 'clean', countable: 'yes', duration_bucket: '900s+' }), false);
  assert.strictEqual(mod.track('rep_saved', { outcome: 'clean', countable: true, duration_bucket: '15m' }), false);
  assert.strictEqual(mod.track('rep_saved', { outcome: 'returned', countable: true, duration_bucket: '60-299s', urge_count_bucket: '3' }), false);
  assert.deepStrictEqual(clients[0].sent, []);
});

test('track accepts a valid rep_saved event and captures only its allowlisted properties', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(
    mod.track('rep_saved', { outcome: 'returned', countable: true, duration_bucket: '300-899s', urge_count_bucket: '1' }),
    true,
  );
  assert.deepStrictEqual(clients[0].sent[0].event, 'rep_saved');
  assert.deepStrictEqual(clients[0].sent[0].properties, {
    outcome: 'returned',
    countable: true,
    duration_bucket: '300-899s',
    urge_count_bucket: '1',
  });
});

test('log_entry_edited accepts no properties and drops user content', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(mod.track('log_entry_edited'), true);
  assert.strictEqual(mod.track('log_entry_edited', { goal: 'private note' }), false);
  assert.deepStrictEqual(clients[0].sent.map(sent => [sent.event, sent.properties]), [
    ['log_entry_edited', {}],
  ]);
});

test('feedback_sent is a content-free event for the private feedback flow', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(mod.track('feedback_sent'), true);
  assert.strictEqual(mod.track('feedback_sent', { body: 'private feedback' }), false);
  assert.deepStrictEqual(clients[0].sent.map(sent => [sent.event, sent.properties]), [
    ['feedback_sent', {}],
  ]);
});

test('analytics_consent_changed records opt-in only and stops after revocation', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(mod.track('analytics_consent_changed', { choice: 'granted' }), true);
  assert.strictEqual(mod.track('analytics_consent_changed', { choice: 'denied' }), false);
  await mod.setAnalyticsConsent(false);
  assert.strictEqual(mod.track('analytics_consent_changed', { choice: 'granted' }), false);
  assert.deepStrictEqual(clients[0].sent.map(sent => [sent.event, sent.properties]), [
    ['analytics_consent_changed', { choice: 'granted' }],
  ]);
});

test('rep_started captures a static planned-duration bucket with source and mode', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(mod.track('rep_started', {
    source: 'quick_rep',
    mode: 'Light',
    planned_duration_bucket: '300-899s',
  }), true);
  assert.strictEqual(mod.track('rep_started', {
    source: 'quick_rep',
    mode: 'Light',
    planned_duration_bucket: '15m',
  }), false);
  assert.deepStrictEqual(clients[0].sent.map(sent => [sent.event, sent.properties]), [
    ['rep_started', { source: 'quick_rep', mode: 'Light', planned_duration_bucket: '300-899s' }],
  ]);
});

test('rep_started allows the onboarding sample without inventing a session mode', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(mod.track('rep_started', {
    source: 'onboarding_sample',
    planned_duration_bucket: '<60s',
  }), true);
  assert.deepStrictEqual(clients[0].sent.map(sent => sent.properties), [{
    source: 'onboarding_sample',
    planned_duration_bucket: '<60s',
  }]);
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
      { type: 'AggregateError', value: 'CANARY_AGGREGATE_MESSAGE' },
      { type: 'CANARY_EMAIL@example.com', value: 'CANARY_TYPE_MESSAGE' },
    ],
    $exception_level: 'fatal',
    $exception_steps: [{ message: 'CANARY_STEP', timestamp: '2026-10-23T00:00:00.000Z' }],
    $exception_component_stack: 'CANARY_COMPONENT',
    $exception_fingerprint: 'CANARY_FINGERPRINT',
    $issue_name: 'CANARY_ISSUE_NAME',
    $issue_description: 'CANARY_ISSUE_DESCRIPTION',
    extra: 'CANARY_EXTRA_PROPERTY',
    $lib: 'posthog-react-native',
  });
  assert.deepStrictEqual(clients[0].sent[0].properties, {
    $exception_list: [{ type: 'TypeError' }, { type: 'AggregateError' }, { type: 'Error' }],
    $lib: 'posthog-react-native',
  });
  assert.ok(!JSON.stringify(clients[0].sent).includes('CANARY'));
});

test('captureAnalyticsException is consent-gated and redacts caught error messages', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  const error = new TypeError('CANARY_EXCEPTION_MESSAGE');
  assert.strictEqual(mod.captureAnalyticsException(error), false);
  await mod.setAnalyticsConsent(true);
  assert.strictEqual(mod.captureAnalyticsException(error), true);
  assert.deepStrictEqual(clients[0].sent.map(sent => [sent.event, sent.properties]), [
    ['$exception', { $exception_list: [{ type: 'TypeError' }] }],
  ]);
  assert.ok(!JSON.stringify(clients[0].sent).includes('CANARY_EXCEPTION_MESSAGE'));
  await mod.setAnalyticsConsent(false);
  assert.strictEqual(mod.captureAnalyticsException(error), false);
  assert.strictEqual(clients[0].sent.length, 1);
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
  assert.strictEqual(await restored.mod.restoreAnalyticsConsent(), true);
  assert.strictEqual(restored.clients.length, 1);
  assert.strictEqual(restored.mod.track('onboarding_started'), true);
  await restored.mod.setAnalyticsConsent(false);

  const relaunched = loadAnalytics({ key: 'phc_test_key', storage });
  assert.strictEqual(await relaunched.mod.restoreAnalyticsConsent(), false);
  assert.strictEqual(relaunched.clients.length, 0);
  assert.strictEqual(relaunched.mod.track('onboarding_started'), false);
});

test('analytics collection and consent UI ship enabled, and a disabled override still blocks a saved grant', async () => {
  assert.strictEqual(ANALYTICS_COLLECTION_ENABLED, true);
  assert.strictEqual(ANALYTICS_CONSENT_UI_ENABLED, true);

  const storage = new Map<string, string>([['tempo_analytics_consent', 'granted']]);
  const { mod, clients, mappingWrites, steps } = loadAnalytics({
    key: 'phc_test_key',
    storage,
    collectionEnabled: false,
  });

  assert.strictEqual(await mod.restoreAnalyticsConsent(), true);
  assert.strictEqual(storage.get('tempo_analytics_consent'), 'granted');
  assert.strictEqual(clients.length, 0);
  assert.deepStrictEqual(mappingWrites, []);
  assert.deepStrictEqual(steps, []);
  assert.strictEqual(mod.track('onboarding_started'), false);
  assert.strictEqual(mod.trackScreen('dashboard'), false);
  assert.strictEqual(mod.captureAnalyticsException(new Error('private error')), false);
});

test('a failed revoke write retries persisting denied consent', async () => {
  class FailFirstDeniedWrite extends Map<string, string> {
    deniedWriteAttempts = 0;

    override set(key: string, value: string): this {
      if (key === 'tempo_analytics_consent' && value === 'denied' && ++this.deniedWriteAttempts === 1) {
        throw new Error('temporary storage failure');
      }
      return super.set(key, value);
    }
  }

  const storage = new FailFirstDeniedWrite();
  const { mod } = loadAnalytics({ key: 'phc_test_key', storage });
  await mod.setAnalyticsConsent(true);

  await mod.setAnalyticsConsent(false);

  assert.strictEqual(storage.deniedWriteAttempts, 2);
  assert.strictEqual(storage.get('tempo_analytics_consent'), 'denied');
  assert.strictEqual(mod.track('onboarding_started'), false);
});

test('a failed revoke write removes a stale grant before a later launch', async () => {
  class FailDeniedWrites extends Map<string, string> {
    failDeniedWrites = false;
    deniedWriteAttempts = 0;

    override set(key: string, value: string): this {
      if (this.failDeniedWrites && key === 'tempo_analytics_consent' && value === 'denied') {
        this.deniedWriteAttempts += 1;
        throw new Error('storage unavailable');
      }
      return super.set(key, value);
    }
  }

  const storage = new FailDeniedWrites();
  const before = loadAnalytics({ key: 'phc_test_key', storage, collectionEnabled: true });
  await before.mod.setAnalyticsConsent(true);
  storage.failDeniedWrites = true;

  await before.mod.setAnalyticsConsent(false);

  assert.strictEqual(storage.deniedWriteAttempts, 2);
  assert.strictEqual(storage.has('tempo_analytics_consent'), false);

  const relaunched = loadAnalytics({ key: 'phc_test_key', storage, collectionEnabled: true });
  assert.strictEqual(await relaunched.mod.restoreAnalyticsConsent(), false);
  assert.strictEqual(relaunched.clients.length, 0);
  assert.strictEqual(relaunched.mod.track('onboarding_started'), false);
});

test('a failed revoke cannot be undone by restoring stale stored consent in the same session', async () => {
  class FailDeniedWrites extends Map<string, string> {
    failDeniedWrites = false;
    failConsentRemove = false;
    deniedWriteAttempts = 0;

    override set(key: string, value: string): this {
      if (this.failDeniedWrites && key === 'tempo_analytics_consent' && value === 'denied') {
        this.deniedWriteAttempts += 1;
        throw new Error('storage unavailable');
      }
      return super.set(key, value);
    }

    override delete(key: string): boolean {
      if (this.failConsentRemove && key === 'tempo_analytics_consent') {
        throw new Error('storage unavailable');
      }
      return super.delete(key);
    }
  }

  const storage = new FailDeniedWrites();
  const { mod } = loadAnalytics({ key: 'phc_test_key', storage });
  await mod.setAnalyticsConsent(true);
  storage.failDeniedWrites = true;
  storage.failConsentRemove = true;

  await assert.rejects(mod.setAnalyticsConsent(false), /storage unavailable/);

  assert.strictEqual(storage.deniedWriteAttempts, 2);
  assert.strictEqual(storage.get('tempo_analytics_consent'), 'granted');
  assert.strictEqual(await mod.restoreAnalyticsConsent(), false);
  assert.strictEqual(mod.track('onboarding_started'), false);
});

test('resetAnalyticsIdentity is safe before any client exists', () => {
  const { mod } = loadAnalytics({ key: 'phc_test_key' });
  assert.doesNotThrow(() => mod.resetAnalyticsIdentity());
});

test('resetAnalyticsIdentity clears all queued PostHog data before the SDK reset', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  const queueKeys = ['queue', 'ai_queue', 'ai_capture_queue', 'logs_queue'];
  for (const key of queueKeys) clients[0].setPersistedProperty(key, [{ event: 'rep_saved' }]);

  mod.resetAnalyticsIdentity();

  assert.deepStrictEqual(clients[0].queuesAtReset, {
    queue: undefined,
    ai_queue: undefined,
    ai_capture_queue: undefined,
    logs_queue: undefined,
  });
  assert.deepStrictEqual(queueKeys.map(key => clients[0].getPersistedProperty(key)), [undefined, undefined, undefined, undefined]);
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

test('analytics identity reset policy covers account switches and sign-out without resetting initial sessions', () => {
  const { mod } = loadAnalytics();
  const shouldReset = Reflect.get(mod, 'shouldResetAnalyticsIdentity') as
    ((event: string, previousUserId: string | null | undefined, nextUserId: string | null) => boolean) | undefined;
  assert.strictEqual(typeof shouldReset, 'function', 'auth boundary reset policy exists');
  if (!shouldReset) return;

  assert.strictEqual(shouldReset('INITIAL_SESSION', undefined, 'user-a'), false);
  assert.strictEqual(shouldReset('TOKEN_REFRESHED', 'user-a', 'user-a'), false);
  assert.strictEqual(shouldReset('SIGNED_IN', null, 'user-a'), true);
  assert.strictEqual(shouldReset('SIGNED_IN', 'user-a', 'user-b'), true);
  assert.strictEqual(shouldReset('SIGNED_OUT', 'user-a', null), true);
});

test('a reset keeps capture disabled until the next owner has a private mapping', async () => {
  const { mod, clients, mappingWrites } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  const previousId = clients[0].getDistinctId();
  mod.resetAnalyticsIdentity();
  assert.strictEqual(clients[0].optedOut, true);
  assert.strictEqual(mod.track('onboarding_started'), false);
  await mod.setAnalyticsIdentityOwner('user-b');
  assert.strictEqual(mappingWrites.length, 2);
  assert.notStrictEqual(clients[0].getDistinctId(), previousId);
  assert.strictEqual(clients[0].optedOut, false);
  assert.strictEqual(mod.track('onboarding_started'), true);
  assert.deepStrictEqual(clients[0].sent.map(sent => sent.event), ['onboarding_started']);
});

test('revoking consent clears queued events before a later grant', async () => {
  const { mod, clients } = loadAnalytics({ key: 'phc_test_key' });
  await mod.setAnalyticsConsent(true);
  for (const key of ['queue', 'ai_queue', 'ai_capture_queue', 'logs_queue']) {
    clients[0].setPersistedProperty(key, [{ event: 'rep_saved' }]);
  }
  await mod.setAnalyticsConsent(false);
  assert.deepStrictEqual(['queue', 'ai_queue', 'ai_capture_queue', 'logs_queue'].map(key => clients[0].getPersistedProperty(key)), [undefined, undefined, undefined, undefined]);
  await mod.setAnalyticsConsent(true);
  assert.deepStrictEqual(clients[0].sent, []);
});

test('a reset after a relaunch with a stored grant stays off until the owner is remapped', async () => {
  const storage = new Map<string, string>();
  const before = loadAnalytics({ key: 'phc_test_key', storage });
  await before.mod.setAnalyticsConsent(true);
  const relaunched = loadAnalytics({ key: 'phc_test_key', storage });
  await relaunched.mod.restoreAnalyticsConsent();
  relaunched.mod.resetAnalyticsIdentity();
  assert.strictEqual(relaunched.mod.track('onboarding_started'), false);
  await relaunched.mod.setAnalyticsIdentityOwner('user-a');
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

test('an auth ID canary never reaches the SDK identity or any captured payload (TEM-298)', async () => {
  const authId = 'CANARY_AUTH_ID_0c5e';
  const { mod, clients, mappingWrites } = loadAnalytics({ key: 'phc_test_key', ownerId: authId });
  await mod.setAnalyticsConsent(true);
  // The auth ID only goes to the private mapping writer, never to PostHog.
  assert.strictEqual(mappingWrites[0].userId, authId);
  const client = clients[0];
  assert.ok(!client.getDistinctId().includes(authId));
  assert.ok(!JSON.stringify(client.sdkOptions).includes(authId));
  mod.track('rep_saved', { outcome: 'returned', countable: true, duration_bucket: '300-899s', urge_count_bucket: '1' });
  mod.trackScreen('timer');
  mod.captureAnalyticsException(new Error(`failed for ${authId}`));
  client.capture('$exception', { $exception_list: [{ type: 'Error', value: authId }], $user_id: authId, distinct_id: authId });
  assert.strictEqual(client.sent.length, 4);
  assert.ok(!JSON.stringify(client.sent).includes(authId));
  assert.strictEqual(client.identifyCalls, 0);
});
