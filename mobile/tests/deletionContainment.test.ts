export {};

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

// Runs AppRoot's real handleDeleteAccount up to its first auth read. Reaching
// isAppleAccount means deletion is enabled and every local-data gate passed.
async function runUntilReauth(barrier: { pending?: boolean; terminal?: boolean }) {
  const fs = require('node:fs');
  const ts = require('typescript');
  const vm = require('node:vm');
  const source = fs.readFileSync(require('node:path').join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const start = source.indexOf('const handleDeleteAccount = useCallback(async () => {');
  const end = source.indexOf('// Deep-link handler', start);
  assert.ok(start >= 0 && end > start);
  const callback = source.slice(start, end).replace(/\}, \[[\s\S]*?\]\);\s*$/, '}, []);');
  const code = ts.transpileModule(`${callback}\nhandleDeleteAccount().catch(() => {});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const alerts: unknown[][] = [];
  let authReads = 0;
  await vm.runInNewContext(code, {
    useCallback: (fn: unknown) => fn,
    isAccountBoundaryInProgress: () => false,
    ownerIdRef: { current: 'account-a' },
    Platform: { OS: 'ios' },
    persistenceBarrierRef: { current: { hasPending: () => !!barrier.pending, hasTerminalError: () => !!barrier.terminal } },
    isAppleAccount: async () => { authReads++; throw new Error('reached re-auth'); },
    Alert: { alert: (...args: unknown[]) => alerts.push(args) },
  });
  return { alerts, authReads };
}

test('deletion is enabled and reaches re-auth when no local write is pending', async () => {
  const { alerts, authReads } = await runUntilReauth({});
  assert.strictEqual(authReads, 1);
  assert.strictEqual(alerts.length, 0);
});

test('deletion waits for a pending local write before touching the account', async () => {
  const { alerts, authReads } = await runUntilReauth({ pending: true });
  assert.strictEqual(authReads, 0);
  assert.strictEqual(alerts.length, 1);
  assert.strictEqual(alerts[0][0], 'Still saving');
});

test('deletion stops when local storage is in a terminal error state', async () => {
  const { alerts, authReads } = await runUntilReauth({ terminal: true });
  assert.strictEqual(authReads, 0);
  assert.strictEqual(alerts[0][0], 'Local data needs attention');
});
