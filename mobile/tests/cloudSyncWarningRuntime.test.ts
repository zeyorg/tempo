const warningFs = require('fs');
const warningPath = require('path');
const warningVm = require('vm');
const warningTs = require('typescript');
const { createCloudSyncAuthorization: createWarningAuthorization } = require('../src/supabase/cloudSyncAuthorization');

type WarningScenario = 'pull' | 'push' | 'owner' | 'foreground';

async function exerciseCloudWarning(which: WarningScenario) {
  const secret = new Error('private-token-and-account-data');
  const warnings: unknown[][] = [];
  const statuses: string[] = [];
  const refs: { current: unknown }[] = [];
  let cursor = 0;
  let effects: (() => void)[] = [];
  let foreground: ((status: string) => void) | undefined;
  let timer: (() => void) | undefined;
  let lookupCount = 0;
  let pushes = 0;
  const authorization = createWarningAuthorization();
  const owner = { current: 'user-1' };
  const result = { verified: true, userId: 'user-1', sameOwner: true, remote: {} };
  const sync = {
    fetchAccountReconciliation: async () => result,
    reconcileForegroundState: async () => result,
    getSyncUserId: async () => {
      lookupCount++;
      if ((which === 'pull' && lookupCount === 1) ||
          (which === 'owner' && lookupCount === 2) ||
          (which === 'foreground' && lookupCount === 2)) throw secret;
      return 'user-1';
    },
    pushState: async () => { pushes++; if (which === 'push') throw secret; },
    resolveForegroundState: (previous: unknown) => previous,
  };
  const react = {
    useRef: (initial: unknown) => refs[cursor++] ?? (refs[cursor - 1] = { current: initial }),
    useCallback: <T,>(callback: T) => callback,
    useEffect: (effect: () => void) => effects.push(effect),
  };
  const filename = warningPath.join(__dirname, '../src/supabase/useCloudSync.ts');
  const output = warningTs.transpileModule(warningFs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: warningTs.ModuleKind.CommonJS, target: warningTs.ScriptTarget.ES2020 },
  }).outputText;
  const module = { exports: {} as { useCloudSync: (state: object, setState: () => void, loading: boolean, ownerRef: typeof owner, auth: typeof authorization, onVerified: undefined, onStatus: (status: import('../src/supabase/cloudSyncAuthorization').CloudSyncStatus) => void) => void } };
  const sandboxRequire = (name: string) => {
    if (name === 'react') return react;
    if (name === 'react-native') return { AppState: { addEventListener: (_: string, cb: (status: string) => void) => { foreground = cb; return { remove() {} }; } } };
    if (name === './client') return { isSupabaseConfigured: true };
    if (name === './sync') return sync;
    if (name === './merge') return { mergeState: (previous: unknown) => previous };
    if (name === './cloudSyncAuthorization') return require('../src/supabase/cloudSyncAuthorization');
    throw new Error(`Unexpected import ${name}`);
  };
  warningVm.runInNewContext(output, {
    exports: module.exports, module, require: sandboxRequire,
    console: { warn: (...args: unknown[]) => warnings.push(args) },
    setTimeout: (callback: () => void) => { timer = callback; return 1; },
    clearTimeout: () => {},
  }, { filename });
  const render = () => {
    cursor = 0;
    effects = [];
    module.exports.useCloudSync({}, () => {}, false, owner, authorization, undefined, status => statuses.push(status.kind));
    effects.forEach(effect => effect());
  };
  const settle = () => new Promise(resolve => setImmediate(resolve));
  render();
  await settle();
  if (which === 'push' || which === 'owner') {
    assert.equal(authorization.isVerifiedFor('user-1'), true);
    render();
    assert.equal(typeof timer, 'function');
    if (timer) timer();
    await settle();
    assert.equal(pushes, which === 'push' ? 1 : 0);
    assert.equal(authorization.isVerifiedFor('user-1'), true);
  } else if (which === 'foreground') {
    assert.equal(authorization.isVerifiedFor('user-1'), true);
    assert.equal(typeof foreground, 'function');
    if (foreground) foreground('active');
    await settle();
    assert.equal(authorization.isVerifiedFor('user-1'), false);
  } else {
    assert.equal(authorization.isVerifiedFor('user-1'), false);
  }
  assert.equal(statuses[statuses.length - 1], 'error');
  const labels = {
    pull: '[tempo] cloud pull failed:',
    push: '[tempo] cloud push failed:',
    owner: '[tempo] cloud push owner check failed:',
    foreground: '[tempo] foreground reconcile failed:',
  };
  assert.equal(warnings.length, 1);
  assert.deepEqual(warnings[0], [labels[which]]);
}

for (const which of ['pull', 'push', 'owner', 'foreground'] as const) {
  test(`cloud sync ${which} warning omits error details and preserves failure handling`, async () => {
    await exerciseCloudWarning(which);
  });
}
