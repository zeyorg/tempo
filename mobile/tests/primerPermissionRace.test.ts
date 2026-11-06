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
  const notificationEnabledRequestGenerationRef = { current: 0 };
  const revenueCatAccountGenerationRef = { current: 0 };
  const ownerIdRef = { current: 'a' };
  const authenticatedOwnerIdRef = { current: 'a' };
  let resolve!: (value: boolean) => void;
  const pending = new Promise<boolean>(done => { resolve = done; });
  const calls: any[] = [];
  let rating = 0;
  // Fixture stub: generation fencing is outside this permission race test.
  const scope: any = { bumpReminderGeneration: () => {},
    userState: state, userStateRef, notificationPreferenceGenerationRef, notificationEnabledRequestGenerationRef, revenueCatAccountGenerationRef, ownerIdRef, authenticatedOwnerIdRef, withNotificationsEnabled,
    isAccountBoundaryInProgress: () => false,
    setUserState: (update: any) => { state = update(state); userStateRef.current = state; },
    requestNotificationPermission: () => pending,
    applyReminderReconciliation: (preferences: any) => { calls.push(preferences); return Promise.resolve(); },
    recordTrainingFrequencyChange: () => [], setShowNotificationPrimer: () => {},
    fireRatingPromptIfPending: () => { rating++; }, console,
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

test('primer queues owner-scoped reconciliation and preserves concurrent state updates', async () => {
  let state: any = { preferences: { notificationsEnabled: false, trainingTime: '09:00' }, sessions: [] };
  const userStateRef = { current: state };
  const ownerIdRef = { current: 'a' };
  const queuedOwners: string[] = [];
  const updates: Array<(state: any) => any> = [];
  const scope = {
    bumpReminderGeneration: () => {},
    userState: state, userStateRef, ownerIdRef,
    authenticatedOwnerIdRef: { current: 'a' },
    notificationPreferenceGenerationRef: { current: 0 },
    notificationEnabledRequestGenerationRef: { current: 0 },
    revenueCatAccountGenerationRef: { current: 0 },
    isAccountBoundaryInProgress: () => false,
    setUserState: (update: (state: any) => any) => { updates.push(update); },
    requestNotificationPermission: async () => true,
    applyReminderReconciliation: async (owner: string) => { queuedOwners.push(owner); return true; },
    setShowNotificationPrimer: () => {}, fireRatingPromptIfPending: () => {}, console,
  };
  bindPrimerCallback(primerExpression, scope)();
  await Promise.resolve();
  assert.deepStrictEqual(queuedOwners, ['a']);
  assert.equal(userStateRef.current.preferences.notificationsEnabled, false);
  state = { ...state, preferences: { ...state.preferences, trainingTime: '07:35' }, sessions: [{ id: 'new' }] };
  for (const update of updates) state = update(state);
  assert.equal(state.preferences.notificationsEnabled, true);
  assert.equal(state.preferences.trainingTime, '07:35');
  assert.deepStrictEqual(state.sessions, [{ id: 'new' }]);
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
      assert.equal(result.rating, 0); // superseded permission callbacks cannot queue a rating prompt
    });
  }
}
