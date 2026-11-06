const permissionFs = require('fs');
const permissionPath = require('path');
const permissionTs = require('typescript');

const permissionFile = permissionPath.join(__dirname, '../src/app/AppRoot.tsx');
const permissionSource = permissionTs.createSourceFile(permissionFile, permissionFs.readFileSync(permissionFile, 'utf8'), permissionTs.ScriptTarget.Latest, true, permissionTs.ScriptKind.TSX);
let permissionHandler: any;
function findPermissionHandler(node: any) {
  if (permissionTs.isVariableDeclaration(node) && node.name.getText(permissionSource) === 'handleUpdatePreferences') permissionHandler = node.initializer;
  permissionTs.forEachChild(node, findPermissionHandler);
}
findPermissionHandler(permissionSource);
if (!permissionHandler) throw new Error('Settings preference callback missing');
const permissionCode = permissionTs.transpileModule(`return (${permissionHandler.getText(permissionSource)});`, { compilerOptions: { target: permissionTs.ScriptTarget.ES2020 } }).outputText;

async function settingsPermissionScenario(change: 'none' | 'disable' | 'owner', granted: boolean) {
  let state: any = { preferences: { notificationsEnabled: false }, sessions: [] };
  let resolvePermission!: (value: boolean) => void;
  const pending = new Promise<boolean>(resolve => { resolvePermission = resolve; });
  const calls: Array<{ owner: string | null; enabled: boolean }> = [];
  const notificationPreferenceGenerationRef = { current: 0 };
  const notificationEnabledRequestGenerationRef = { current: 0 };
  const revenueCatAccountGenerationRef = { current: 0 };
  const authenticatedOwnerIdRef = { current: 'owner-a' };
  const ownerIdRef = { current: 'owner-a' };
  const userStateRef = { current: state };
  const invoke = (preferences: any) => {
    // Fixture stub: generation fencing is outside this permission race test.
    const bumpReminderGeneration = () => {};
    const scope = { bumpReminderGeneration,
      userState: state, userStateRef, notificationPreferenceGenerationRef, notificationEnabledRequestGenerationRef, revenueCatAccountGenerationRef,
      authenticatedOwnerIdRef, ownerIdRef, isAccountBoundaryInProgress: () => false,
      setUserState: (update: any) => { state = update(state); userStateRef.current = state; },
      requestNotificationPermission: () => pending,
      applyReminderReconciliation: async (owner: string | null) => {
        calls.push({ owner, enabled: userStateRef.current.preferences.notificationsEnabled });
      },
      recordTrainingFrequencyChange: () => [],
    };
    Function(...Object.keys(scope), permissionCode)(...Object.values(scope))(preferences);
  };
  invoke({ notificationsEnabled: true });
  if (change === 'disable') invoke({ notificationsEnabled: false });
  if (change === 'owner') {
    authenticatedOwnerIdRef.current = 'owner-b';
    ownerIdRef.current = 'owner-b';
    revenueCatAccountGenerationRef.current++;
    state = { preferences: { notificationsEnabled: true, notificationsAsked: false }, sessions: [] };
    userStateRef.current = state;
  }
  resolvePermission(granted);
  await pending;
  await Promise.resolve();
  return { state, calls };
}

async function delayedSettingsScenario(repeat: boolean) {
  let state: any = { preferences: { notificationsEnabled: false, trainingDays: [1] }, sessions: [] };
  const userStateRef = { current: state };
  const notificationPreferenceGenerationRef = { current: 0 };
  const notificationEnabledRequestGenerationRef = { current: 0 };
  const revenueCatAccountGenerationRef = { current: 0 };
  const ownerIdRef = { current: 'a' };
  const authenticatedOwnerIdRef = { current: 'a' };
  let resolve!: (value: boolean) => void;
  const pending = new Promise<boolean>(done => { resolve = done; });
  const calls: any[] = [];
  let permissionRequests = 0;
  const updates: any[] = [];
  const render = () => {
    // Fixture stub: generation fencing is outside this permission race test.
    const bumpReminderGeneration = () => {};
    const scope = { bumpReminderGeneration, userState: state, userStateRef, notificationPreferenceGenerationRef, notificationEnabledRequestGenerationRef, revenueCatAccountGenerationRef, ownerIdRef, authenticatedOwnerIdRef,
      isAccountBoundaryInProgress: () => false, setUserState: (update: any) => { state = update(state); userStateRef.current = state; },
      requestNotificationPermission: () => { permissionRequests++; return pending; }, recordTrainingFrequencyChange: () => [],
      applyReminderReconciliation: async (owner: string | null) => calls.push({ owner, preferences: userStateRef.current.preferences, sessions: userStateRef.current.sessions }) };
    return Function(...Object.keys(scope), permissionCode)(...Object.values(scope));
  };
  const flush = () => { for (const update of updates.splice(0)) state = update(state); userStateRef.current = state; };
  const handler = render();
  handler({ ...state.preferences, notificationsEnabled: true });
  if (repeat) handler({ ...state.preferences, notificationsEnabled: true });
  flush();
  if (!repeat) {
    state = { ...state, sessions: [{ id: 'new-rep' }] };
    userStateRef.current = state;
    render()({ ...state.preferences, trainingDays: [3] });
    flush();
  }
  calls.length = 0;
  resolve(true);
  await pending;
  await Promise.resolve();
  return { state, calls };
}

test('Settings delayed grant uses current training days and sessions', async () => {
  const { calls } = await delayedSettingsScenario(false);
  assert.deepEqual(calls, [{ owner: 'a', preferences: { notificationsEnabled: true, trainingDays: [3] }, sessions: [{ id: 'new-rep' }] }]);
});

test('Settings repeated enable before rerender keeps the permission request valid', async () => {
  const { calls } = await delayedSettingsScenario(true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].preferences.notificationsEnabled, true);
});

test('Settings permission grant schedules an ordinary enable', async () => {
  const result = await settingsPermissionScenario('none', true);
  assert.equal(result.state.preferences.notificationsEnabled, true);
  assert.deepEqual(result.calls, [{ owner: 'owner-a', enabled: true }]);
});

test('Settings ignores a permission grant after a newer disable', async () => {
  const result = await settingsPermissionScenario('disable', true);
  assert.equal(result.state.preferences.notificationsEnabled, false);
  assert.deepEqual(result.calls, [{ owner: 'owner-a', enabled: false }]);
});

test('Settings ignores a permission denial after a newer disable', async () => {
  const result = await settingsPermissionScenario('disable', false);
  assert.deepEqual(result.state.preferences, { notificationsEnabled: false });
  assert.deepEqual(result.calls, [{ owner: 'owner-a', enabled: false }]);
});

test('Settings ignores a permission denial after switching owners', async () => {
  const result = await settingsPermissionScenario('owner', false);
  assert.deepEqual(result.state.preferences, { notificationsEnabled: true, notificationsAsked: false });
  assert.deepEqual(result.calls, []);
});

test('Settings ignores a permission grant after switching owners', async () => {
  const result = await settingsPermissionScenario('owner', true);
  assert.deepEqual(result.calls, []);
});
