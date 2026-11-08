const withNotificationsEnabled = (s: any) => ({ ...s, preferences: { ...(s.preferences || {}), notificationsEnabled: true } });
const primerFs = require('fs');
const primerPath = require('path');
const primerTs = require('typescript');
const primerSource = primerTs.createSourceFile('AppRoot.tsx', primerFs.readFileSync(primerPath.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8'), primerTs.ScriptTarget.Latest, true, primerTs.ScriptKind.TSX);
let primerExpression: any;
let primerSettingsExpression: any;
function findPrimerCallbacks(node: any) {
  if (primerTs.isJsxSelfClosingElement(node) && node.tagName.getText(primerSource) === 'NotificationPrimer') {
    const attribute = node.attributes.properties.find((p: any) => primerTs.isJsxAttribute(p) && p.name.getText(primerSource) === 'onEnable');
    primerExpression = attribute?.initializer?.expression;
  }
  if (primerTs.isVariableDeclaration(node) && node.name.getText(primerSource) === 'handleUpdatePreferences') primerSettingsExpression = node.initializer;
  primerTs.forEachChild(node, findPrimerCallbacks);
}
findPrimerCallbacks(primerSource);
if (!primerExpression || !primerSettingsExpression) throw new Error('Primer or settings callback missing');
function bindPrimerCallback(expression: any, scope: any) {
  const code = primerTs.transpileModule(`return (${expression.getText(primerSource)});`, { compilerOptions: { target: primerTs.ScriptTarget.ES2020 } }).outputText;
  return Function(...Object.keys(scope), code)(...Object.values(scope));
}

async function primerPermissionScenario(change: 'none' | 'disable' | 'owner', granted: boolean) {
  let state: any = { preferences: { notificationsEnabled: false, trainingTime: '09:00' }, sessions: [] };
  const userStateRef = { current: state };
  const notificationPreferenceGenerationRef = { current: 0 };
  const revenueCatAccountGenerationRef = { current: 0 };
  const ownerIdRef = { current: 'a' };
  const authenticatedOwnerIdRef = { current: 'a' };
  let resolve!: (value: boolean) => void;
  const pending = new Promise<boolean>(done => { resolve = done; });
  const calls: any[] = [];
  let rating = 0;
  // Fixture stub: generation fencing is outside this permission race test.
  const scope: any = { bumpReminderGeneration: () => {},
    userState: state, userStateRef, notificationPreferenceGenerationRef, revenueCatAccountGenerationRef, ownerIdRef, authenticatedOwnerIdRef, withNotificationsEnabled,
    isAccountBoundaryInProgress: () => false,
    setUserState: (update: any) => { state = update(state); userStateRef.current = state; },
    requestNotificationPermission: () => pending,
    applyReminderReconciliation: (preferences: any) => { calls.push(preferences); return Promise.resolve(); },
    recordTrainingFrequencyChange: () => [], setShowNotificationPrimer: () => {},
    requestQueuedAppStoreRating: () => { rating++; }, console,
  };
  bindPrimerCallback(primerExpression, scope)();
  if (change === 'disable') {
    state = { ...state, preferences: { ...state.preferences, notificationsEnabled: true } };
    userStateRef.current = state;
    scope.userState = state;
    bindPrimerCallback(primerSettingsExpression, scope)({ ...state.preferences, notificationsEnabled: false });
    calls.length = 0;
  }
  if (change === 'owner') {
    ownerIdRef.current = 'b';
    authenticatedOwnerIdRef.current = 'b';
    revenueCatAccountGenerationRef.current++;
    state = { preferences: { notificationsEnabled: false, trainingTime: '07:00' }, sessions: [] };
    userStateRef.current = state;
  }
  const before = structuredClone(state);
  resolve(granted);
  await pending;
  await Promise.resolve();
  return { state, before, calls, rating };
}

test('primer queued reconciliation reads current state and rejects a later disable or owner switch', async () => {
  for (const change of ['none', 'schedule', 'settings', 'disable', 'owner'] as const) {
    let state: any = { preferences: { notificationsEnabled: false, trainingTime: '09:00' }, sessions: [] };
    const userStateRef = { current: state };
    const notificationPreferenceGenerationRef = { current: 0 };
    const revenueCatAccountGenerationRef = { current: 0 };
    const ownerIdRef = { current: 'a' };
    const authenticatedOwnerIdRef = { current: 'a' };
    const updates: any[] = [];
    let queued: any;
    // Fixture stub: generation fencing is outside this permission race test.
  const scope: any = { bumpReminderGeneration: () => {},
      userState: state, userStateRef, notificationPreferenceGenerationRef, revenueCatAccountGenerationRef, ownerIdRef, authenticatedOwnerIdRef, withNotificationsEnabled,
      isAccountBoundaryInProgress: () => false,
      setUserState: (update: any) => updates.push(update),
      requestNotificationPermission: async () => true,
      applyReminderReconciliation: (preferences: any, sessions: any, getCurrent: any) => { queued = { preferences, sessions, getCurrent }; return Promise.resolve(); },
      recordTrainingFrequencyChange: () => [], setShowNotificationPrimer: () => {}, requestQueuedAppStoreRating: () => {}, console,
    };
    bindPrimerCallback(primerExpression, scope)();
    await Promise.resolve();
    assert.ok(queued);
    const primerQueued = queued;
    assert.equal(userStateRef.current.preferences.notificationsEnabled, false, 'the mirror is not written before React commits; reconciliation layers the grant');
    if (change === 'schedule') userStateRef.current = { preferences: { notificationsEnabled: true, trainingTime: '07:35' }, sessions: [{ id: 'new' }] };
    if (change === 'disable') {
      scope.userState = userStateRef.current;
      bindPrimerCallback(primerSettingsExpression, scope)({ ...userStateRef.current.preferences, notificationsEnabled: false });
    }
    if (change === 'settings') {
      scope.userState = userStateRef.current;
      bindPrimerCallback(primerSettingsExpression, scope)({ ...userStateRef.current.preferences, notificationsEnabled: true, trainingTime: '08:30' });
    }
    if (change === 'owner') ownerIdRef.current = 'b';
    assert.equal(typeof primerQueued.getCurrent, 'function');
    const current = primerQueued.getCurrent();
    if (change === 'disable' || change === 'owner') assert.equal(current, null);
    else if (change === 'schedule') assert.deepEqual(current, { preferences: { notificationsEnabled: true, trainingTime: '07:35' }, sessions: [{ id: 'new' }] });
    else if (change === 'settings') assert.equal(current, null); // a Settings enable bumps the generation; its own permission path reconciles
    else assert.equal(current.preferences.notificationsEnabled, true);
    for (const update of updates) state = update(state);
    if (change === 'disable') assert.equal(state.preferences.notificationsEnabled, false);
    if (change === 'settings') {
      assert.equal(state.preferences.notificationsEnabled, true);
      assert.equal(state.preferences.trainingTime, '08:30');
    }
  }
});

for (const granted of [true, false]) {
  test(`primer ${granted ? 'grant' : 'denial'} without interleaving saves its result`, async () => {
    const result = await primerPermissionScenario('none', granted);
    assert.equal(result.state.preferences.notificationsEnabled, granted);
    assert.equal(result.state.preferences.notificationsDeferred, !granted);
    assert.equal(result.calls.length, granted ? 1 : 0);
    assert.equal(result.rating, 1);
  });
  for (const change of ['disable', 'owner'] as const) {
    test(`primer ignores delayed ${granted ? 'grant' : 'denial'} after ${change}`, async () => {
      const result = await primerPermissionScenario(change, granted);
      assert.deepEqual(result.state, result.before);
      assert.deepEqual(result.calls, []);
      assert.equal(result.rating, 1); // sequencing only; the rating's own owner guard rejects a changed owner
    });
  }
}
