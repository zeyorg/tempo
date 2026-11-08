// TEM-330: the review intent is durable and owner-bound. It is committed with the
// qualifying rep, spent only by the owner that earned it, and cleared only after
// the native request resolves. A failed module load or an ambiguous interruption
// retries on the next launch; the recorded decision is to accept a possible
// duplicate request rather than lose the intent. A completed request is not proof
// that iOS displayed a dialog. These tests run the real AppRoot callback against
// injected state; they do not issue a real StoreReview request.
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const ts = require('typescript');
const {
  createPendingRatingRequest,
  isPendingRatingOwnerCurrent,
  isRestartRatingRetry,
  resolvePendingRatingRequest,
  selectPendingRatingIntentForSave,
  shouldRetryPendingRatingOnLaunch,
} = require('../src/shared/lib/ratingIntent');
const { createUserStateStore, USER_STATE_KEY } = require('../src/storage/userStateStore');

const appRoot = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
const source = ts.createSourceFile('AppRoot.tsx', appRoot, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

let fireCallback: any;
function findFire(node: any) {
  if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'requestQueuedAppStoreRating' && ts.isCallExpression(node.initializer)) {
    fireCallback = node.initializer.arguments[0];
  }
  ts.forEachChild(node, findFire);
}
findFire(source);
assert.ok(fireCallback, 'requestQueuedAppStoreRating callback exists');

function bind(node: any, scope: Record<string, unknown>) {
  const code = ts.transpileModule(`return (${node.getText(source)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  return Function(...Object.keys(scope), code)(...Object.values(scope));
}

const APP_VERSION = '1.0.0';
const { AppState } = require('react-native');
const intentFor = (ownerId: string | null, sessionId = 'rep-1', queuedAt = 1_000) => createPendingRatingRequest(
  { ownerId, authenticatedOwnerId: ownerId },
  sessionId,
  APP_VERSION,
  queuedAt,
);

// A host that mirrors AppRoot's owner refs and schedules the callback the same way.
function ratingHost({ owner = 'a', intent = intentFor(owner), request, eligible = true }: {
  owner?: string | null;
  intent?: ReturnType<typeof intentFor> | null;
  request?: (isCurrent: () => boolean) => Promise<boolean>;
  eligible?: boolean;
}) {
  const ownerIdRef = { current: owner as string | null };
  const authenticatedOwnerIdRef = { current: owner as string | null };
  const authIdentityResolvedRef = { current: true };
  const ratingRequestInFlightRef = { current: null as string | null };
  let boundaryInProgress = false;
  let scheduled: (() => Promise<void>) | null = null;
  let requests = 0;
  const activeSessionRef = { current: null };
  const celebrationOverlayActiveRef = { current: false };
  let state: any = {
    preferences: intent ? { pendingRatingRequest: intent } : {},
    sessions: intent ? [{ id: intent.sessionId }] : [],
  };
  const userStateRef = { current: state };
  const setUserState = (update: any) => {
    state = update(state);
    userStateRef.current = state;
  };
  const fakeRequest = request ?? (async () => { requests++; return true; });
  const activeRepGenerationRef = { current: 0 };
  const fire = bind(fireCallback, {
    userStateRef,
    isPendingRatingOwnerCurrent,
    ownerIdRef,
    authenticatedOwnerIdRef,
    authIdentityResolvedRef,
    isAccountBoundaryInProgress: () => boundaryInProgress,
    readRatingIntentOwnerState: () => ({
      ownerId: ownerIdRef.current,
      authenticatedOwnerId: authenticatedOwnerIdRef.current,
      boundaryInProgress,
      authIdentityResolved: true,
    }),
    shouldRequestAppStoreRating: () => eligible,
    ratingRequestInFlightRef,
    activeRepGenerationRef,
    activeSessionRef,
    celebrationOverlayActiveRef,
    AppState,
    requestAppStoreRating: async (isCurrent: () => boolean) => {
      if (request) {
        const result = await request(isCurrent);
        if (result) requests++;
        return result;
      }
      return fakeRequest(isCurrent);
    },
    setUserState,
    APP_VERSION,
    setTimeout: (fn: () => Promise<void>) => { scheduled = fn; return 1; },
  });
  return {
    ownerIdRef,
    authenticatedOwnerIdRef,
    authIdentityResolvedRef,
    ratingRequestInFlightRef,
    userStateRef,
    activeSessionRef,
    celebrationOverlayActiveRef,
    setBoundary: (active: boolean) => { boundaryInProgress = active; },
    fire: () => fire(),
    requestCount: () => requests,
    runScheduled: async () => {
      assert.ok(scheduled, 'a delayed request was scheduled');
      const next = scheduled!;
      scheduled = null;
      await next();
    },
    scheduled: () => scheduled !== null,
  };
}

test('rating intent: an intent carries the owner and the rep that earned it', () => {
  const intent = createPendingRatingRequest({ ownerId: 'a', authenticatedOwnerId: 'a' }, 'rep-9', '1.2.3', 42);
  assert.deepStrictEqual(intent, {
    ownerId: 'a',
    authenticatedOwnerId: 'a',
    sessionId: 'rep-9',
    appVersion: '1.2.3',
    queuedAt: 42,
  });
});

test('rating intent: only the verified earning owner may spend it', () => {
  const intent = intentFor('a');
  const current = (overrides: Record<string, unknown> = {}) => ({
    ownerId: 'a',
    authenticatedOwnerId: 'a',
    boundaryInProgress: false,
    authIdentityResolved: true,
    ...overrides,
  });
  assert.equal(isPendingRatingOwnerCurrent(intent, current()), true);
  assert.equal(isPendingRatingOwnerCurrent(intent, current({ ownerId: 'b', authenticatedOwnerId: 'b' })), false,
    'a later account never spends the previous account\'s intent');
  assert.equal(isPendingRatingOwnerCurrent(intent, current({ authenticatedOwnerId: 'b' })), false);
  assert.equal(isPendingRatingOwnerCurrent(intent, current({ boundaryInProgress: true })), false);
  assert.equal(isPendingRatingOwnerCurrent(intent, current({ authIdentityResolved: false })), false);
  assert.equal(isPendingRatingOwnerCurrent(intentFor(null), current({ ownerId: null, authenticatedOwnerId: null })), true,
    'the guest owner is explicit and can spend its own intent');
  assert.equal(isPendingRatingOwnerCurrent(
    { ...intentFor('legacy-unknown'), authenticatedOwnerId: null },
    current({ ownerId: 'legacy-unknown', authenticatedOwnerId: null }),
  ), true, 'the signed-out local-only cache can spend its own intent');
  assert.equal(isPendingRatingOwnerCurrent({ ...intentFor('a'), ownerId: 'legacy-unknown' }, current({ ownerId: 'legacy-unknown' })), false,
    'a half-switched legacy pair is never spendable');
});

test('rating intent: only an intent from a previous launch is retried on load', () => {
  const sessionStartedAt = 10_000;
  assert.equal(isRestartRatingRetry(intentFor('a', 'rep-1', 9_999), sessionStartedAt), true);
  assert.equal(isRestartRatingRetry(intentFor('a', 'rep-1', 10_000), sessionStartedAt), false,
    'an intent queued in this launch belongs to the celebration, not the launch retry');
  assert.equal(isRestartRatingRetry(intentFor('a', 'rep-1', 10_001), sessionStartedAt), false);
});

test('rating intent: the request fires after the celebration delay and clears the intent on success', async () => {
  const host = ratingHost({ owner: 'a' });
  host.fire();
  assert.equal(host.scheduled(), true);
  assert.equal(host.requestCount(), 0, 'nothing fires synchronously inside the dismissal');
  await host.runScheduled();
  assert.equal(host.requestCount(), 1);
  assert.equal(host.userStateRef.current.preferences.ratingPrompted, true);
  assert.equal(host.userStateRef.current.preferences.ratingPromptedVersion, APP_VERSION);
  assert.equal(host.userStateRef.current.preferences.pendingRatingRequest, undefined);
  // A second call after success has nothing to spend.
  host.fire();
  assert.equal(host.scheduled(), false);
  assert.equal(host.requestCount(), 1);
});

test('rating intent: a failed module load keeps the intent for the next launch', async () => {
  const host = ratingHost({ owner: 'a', request: async () => false });
  host.fire();
  await host.runScheduled();
  assert.equal(host.requestCount(), 0);
  assert.ok(host.userStateRef.current.preferences.pendingRatingRequest, 'the retry intent is retained');
  assert.equal(host.userStateRef.current.preferences.ratingPrompted, undefined,
    'a failed request never records the prompt as spent');
});

test('rating intent: an ambiguous interruption keeps the intent and the retry path can spend it', async () => {
  // First launch: the module failed before the request completed.
  let available = false;
  const host = ratingHost({
    owner: 'a',
    request: async () => {
      if (!available) return false;
      return true;
    },
  });
  host.fire();
  await host.runScheduled();
  const retained = host.userStateRef.current.preferences.pendingRatingRequest;
  assert.ok(retained, 'the intent survives the failure');

  // Next launch: the stored intent is old enough to be retried, and it succeeds.
  assert.equal(isRestartRatingRetry(retained, retained.queuedAt + 1), true);
  available = true;
  const secondLaunch = ratingHost({ owner: 'a', intent: retained });
  secondLaunch.fire();
  await secondLaunch.runScheduled();
  assert.equal(secondLaunch.requestCount(), 1);
  assert.equal(secondLaunch.userStateRef.current.preferences.pendingRatingRequest, undefined);
});

test('rating intent: an owner switch before the delay makes no request and keeps A\'s intent', async () => {
  const host = ratingHost({ owner: 'a' });
  host.fire();
  host.ownerIdRef.current = 'b';
  host.authenticatedOwnerIdRef.current = 'b';
  await host.runScheduled();
  assert.equal(host.requestCount(), 0);
  assert.ok(host.userStateRef.current.preferences.pendingRatingRequest, 'A\'s intent is not spent by B');
});

test('rating intent: an owner switch during the request never records the prompt as spent', async () => {
  let isCurrentSeen: (() => boolean) | null = null;
  const host = ratingHost({
    owner: 'a',
    request: async isCurrent => {
      isCurrentSeen = isCurrent;
      host.ownerIdRef.current = 'b';
      host.authenticatedOwnerIdRef.current = 'b';
      return true;
    },
  });
  host.fire();
  await host.runScheduled();
  assert.ok(isCurrentSeen, 'the native call received the owner check');
  assert.equal((isCurrentSeen as unknown as () => boolean)(), false, 'the completed call is stale');
  assert.equal(host.userStateRef.current.preferences.ratingPrompted, undefined);
  assert.ok(host.userStateRef.current.preferences.pendingRatingRequest);
});

test('rating intent: a boundary in progress defers the request instead of marking it spent', async () => {
  const host = ratingHost({ owner: 'a' });
  host.setBoundary(true);
  host.fire();
  assert.equal(host.scheduled(), false);
  assert.ok(host.userStateRef.current.preferences.pendingRatingRequest);
  // After the boundary clears, the same intent can still be spent.
  host.setBoundary(false);
  host.fire();
  await host.runScheduled();
  assert.equal(host.requestCount(), 1);
});

test('rating intent: the primer and the celebration tail cannot queue the same request twice', async () => {
  const host = ratingHost({ owner: 'a' });
  host.fire();
  host.fire();
  await host.runScheduled();
  assert.equal(host.requestCount(), 1);
});

test('rating intent: a started rep or a live celebration defers the request and keeps the intent', async () => {
  const repHost = ratingHost({ owner: 'a' });
  repHost.fire();
  (repHost.activeSessionRef as { current: unknown }).current = { id: 'next-rep' };
  await repHost.runScheduled();
  assert.equal(repHost.requestCount(), 0);
  assert.ok(repHost.userStateRef.current.preferences.pendingRatingRequest, 'the intent is not spent');

  const celebrationHost = ratingHost({ owner: 'a' });
  celebrationHost.fire();
  celebrationHost.celebrationOverlayActiveRef.current = true;
  await celebrationHost.runScheduled();
  assert.equal(celebrationHost.requestCount(), 0);
  assert.ok(celebrationHost.userStateRef.current.preferences.pendingRatingRequest);
});

test('rating intent: a closed version/cooldown gate clears the intent instead of leaving it dead', async () => {
  const host = ratingHost({ owner: 'a', eligible: false });
  host.fire();
  assert.equal(host.scheduled(), false, 'nothing is scheduled when the gate is closed');
  assert.equal(host.userStateRef.current.preferences.pendingRatingRequest, undefined,
    'an intent that can never fire is cleared');
  assert.equal(host.userStateRef.current.preferences.ratingPrompted, undefined);
});

test('rating intent: a half-switched owner pair can never spend the intent', () => {
  const settled = (overrides: Record<string, unknown> = {}) => ({
    ownerId: 'a',
    authenticatedOwnerId: 'a',
    boundaryInProgress: false,
    authIdentityResolved: true,
    ...overrides,
  });
  assert.equal(isPendingRatingOwnerCurrent(intentFor('a'), settled({ authenticatedOwnerId: null })), false,
    'an A/null observation is not a verified owner');
  assert.equal(isPendingRatingOwnerCurrent(intentFor('a'), settled({ authenticatedOwnerId: 'b' })), false);
  assert.equal(isPendingRatingOwnerCurrent({ ...intentFor('a'), authenticatedOwnerId: null }, settled({ authenticatedOwnerId: null })), false,
    'an A/null intent was minted from an unsettled pair and is never spendable');
});

test('rating intent: a guest intent follows an adopted rep and a foreign intent is cleared', () => {
  const guestIntent = intentFor(null, 'rep-1');
  const adopted = (overrides: Record<string, unknown> = {}) => ({
    ownerId: 'b',
    authenticatedOwnerId: 'b',
    boundaryInProgress: false,
    ...overrides,
  });
  const rebound = resolvePendingRatingRequest(guestIntent, adopted(), true);
  assert.deepStrictEqual(rebound, {
    status: 'rebind',
    intent: { ...guestIntent, ownerId: 'b', authenticatedOwnerId: 'b' },
  });
  assert.equal(resolvePendingRatingRequest(guestIntent, adopted(), false).status, 'clear',
    'a replaced guest state did not adopt the rep, so the intent is cleared');
  assert.equal(resolvePendingRatingRequest(intentFor('a'), adopted(), true).status, 'clear',
    'A\'s intent never follows B, even when a matching rep id is present');
  assert.equal(resolvePendingRatingRequest(guestIntent, adopted({ boundaryInProgress: true }), true).status, 'keep',
    'a boundary holds the decision');
  assert.equal(resolvePendingRatingRequest(guestIntent, adopted({ ownerId: null, authenticatedOwnerId: 'b' }), true).status, 'keep',
    'an uncommitted adoption holds the guest intent');
  assert.equal(resolvePendingRatingRequest(intentFor('a'), adopted({ ownerId: null, authenticatedOwnerId: 'b' }), true).status, 'clear',
    'the sign-out/newer-owner window does not carry A\'s intent into B');
});

test('rating intent: a missing rep clears the intent instead of leaving a dead prompt', () => {
  const current = { ownerId: 'a', authenticatedOwnerId: 'a', boundaryInProgress: false };
  assert.equal(resolvePendingRatingRequest(intentFor('a'), current, false).status, 'clear',
    'a history reset or imported state has no qualifying rep');
  assert.equal(resolvePendingRatingRequest(intentFor('a'), current, true).status, 'keep');
});

test('rating intent: AppRoot reconciles the intent on owner transitions', () => {
  const effectStart = appRoot.indexOf('resolvePendingRatingRequest(intent, {');
  assert.ok(effectStart >= 0, 'the transition effect is wired');
  const effect = appRoot.slice(appRoot.lastIndexOf('useEffect(', effectStart), appRoot.indexOf('}, [userState, activeRepGenerationVersion', effectStart));
  assert.match(effect, /userState\.sessions\.some\(session => session\.id === intent\.sessionId\)/);
  assert.match(effect, /resolution\.status === 'clear'/);
  assert.match(effect, /pendingRatingRequest: resolution\.intent/);
});

test('rating intent: AppRoot retries a previous launch\'s intent only after the launch settles', () => {
  const effectStart = appRoot.indexOf('shouldRetryPendingRatingOnLaunch({');
  assert.ok(effectStart >= 0, 'the launch retry is wired');
  const effect = appRoot.slice(appRoot.lastIndexOf('useEffect(', effectStart), appRoot.indexOf('requestQueuedAppStoreRating();', effectStart) + 1);
  assert.match(effect, /introFinished,/);
  assert.match(effect, /activeSession: activeSession !== null/);
  assert.match(effect, /ratingRestartRetryAttemptedRef\.current === intent\.sessionId/);
});

test('rating intent: save selection keeps an own intent, drops a foreign one, and creates only for a qualifying rep', () => {
  const own = intentFor('a', 'rep-old');
  const foreign = intentFor('b', 'rep-other');
  const base = { savedOwnerId: 'a', shouldQueue: true, sessionId: 'rep-new', appVersion: APP_VERSION, now: 5_000 };

  assert.deepStrictEqual(selectPendingRatingIntentForSave({ ...base, existing: own }), own,
    'a retry intent from an earlier attempt is never overwritten');
  assert.deepStrictEqual(selectPendingRatingIntentForSave({ ...base, existing: foreign }), {
    ownerId: 'a',
    authenticatedOwnerId: 'a',
    sessionId: 'rep-new',
    appVersion: APP_VERSION,
    queuedAt: 5_000,
  }, 'a foreign intent is replaced by this qualifying rep\'s own intent');
  assert.equal(selectPendingRatingIntentForSave({ ...base, existing: foreign, shouldQueue: false }), undefined,
    'a foreign intent is dropped when this rep does not qualify');
  assert.deepStrictEqual(selectPendingRatingIntentForSave({
    ...base,
    existing: { ...intentFor('a'), authenticatedOwnerId: null },
  }), {
    ownerId: 'a',
    authenticatedOwnerId: 'a',
    sessionId: 'rep-new',
    appVersion: APP_VERSION,
    queuedAt: 5_000,
  }, 'a malformed half-switched intent is replaced, never kept as unspendable');
  assert.deepStrictEqual(selectPendingRatingIntentForSave({ ...base, existing: undefined }), {
    ownerId: 'a',
    authenticatedOwnerId: 'a',
    sessionId: 'rep-new',
    appVersion: APP_VERSION,
    queuedAt: 5_000,
  }, 'a qualifying rep creates the intent from the durable cache owner');
  assert.equal(selectPendingRatingIntentForSave({ ...base, existing: undefined, shouldQueue: false }), undefined,
    'a non-qualifying rep leaves no intent');
});

test('rating intent: the launch retry needs a previous launch, a settled UI, and a verified earning owner', () => {
  const owner = { ownerId: 'a', authenticatedOwnerId: 'a', boundaryInProgress: false, authIdentityResolved: true };
  const intent = intentFor('a', 'rep-1', 1_000);
  const base = { intent, sessionStartedAt: 2_000, owner, sessionStillExists: true, introFinished: true, activeSession: false };

  assert.equal(shouldRetryPendingRatingOnLaunch(base), true);
  assert.equal(shouldRetryPendingRatingOnLaunch({ ...base, intent: intentFor('a', 'rep-1', 2_001) }), false,
    'an intent queued this launch belongs to the celebration');
  assert.equal(shouldRetryPendingRatingOnLaunch({ ...base, introFinished: false }), false);
  assert.equal(shouldRetryPendingRatingOnLaunch({ ...base, activeSession: true }), false);
  assert.equal(shouldRetryPendingRatingOnLaunch({ ...base, sessionStillExists: false }), false);
  assert.equal(shouldRetryPendingRatingOnLaunch({ ...base, owner: { ...owner, authenticatedOwnerId: 'b' } }), false);
  assert.equal(shouldRetryPendingRatingOnLaunch({ ...base, owner: { ...owner, boundaryInProgress: true } }), false);
  assert.equal(shouldRetryPendingRatingOnLaunch({ ...base, owner: { ...owner, authIdentityResolved: false } }), false);
});

function memoryBackend({ failWrites = false }: { failWrites?: boolean } = {}) {
  const items = new Map<string, string>();
  return {
    items,
    getItem: async (key: string) => items.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      if (failWrites) throw new Error('disk full');
      items.set(key, value);
    },
    getAllKeys: async () => [...items.keys()],
    removeItem: async (key: string) => { items.delete(key); },
  };
}

const storedState = (intent: ReturnType<typeof intentFor>) => ({
  sessions: [],
  onboardingComplete: true,
  preferences: { pendingRatingRequest: intent },
});

test('rating intent: the real store round-trips the intent inside the owner envelope', async () => {
  const backend = memoryBackend();
  const store = createUserStateStore(backend);
  const intent = intentFor('a', 'rep-store');

  await store.save(storedState(intent), 'a');
  assert.ok(backend.items.get(USER_STATE_KEY), 'the intent was written');
  const loaded = await store.load();
  assert.equal(loaded?.ownerId, 'a');
  assert.deepStrictEqual(loaded?.state.preferences?.pendingRatingRequest, intent);
});

test('rating intent: an unconfirmed save never leaves a durable intent behind', async () => {
  const backend = memoryBackend({ failWrites: true });
  const store = createUserStateStore(backend);

  await assert.rejects(() => store.save(storedState(intentFor('a', 'rep-store')), 'a'));
  assert.equal(backend.items.get(USER_STATE_KEY), undefined, 'nothing reached durable state');
  assert.equal(await store.load(), null);
});
