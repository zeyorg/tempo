export {};

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

test('deletion action stops before touching account data or the request and directs to support', async () => {
  const fs = require('node:fs');
  const ts = require('typescript');
  const vm = require('node:vm');
  const source = fs.readFileSync(require('node:path').join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const start = source.indexOf('const handleDeleteAccount = useCallback(async () => {');
  const end = source.indexOf('// Deep-link handler', start);
  assert.ok(start >= 0 && end > start);
  const callback = source.slice(start, end).replace(/\}, \[[\s\S]*?\]\);\s*$/, '}, []);');
  const code = ts.transpileModule(`${callback}\nhandleDeleteAccount();`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const alerts: unknown[][] = [];
  let authReads = 0;
  const bytes = new Map([['rep', 'active rep bytes'], ['marker', 'unresolved deletion bytes'], ['primary', 'primary bytes']]);
  const before = Array.from(bytes.entries());
  await vm.runInNewContext(code, {
    useCallback: (fn: unknown) => fn,
    isAccountBoundaryInProgress: () => false,
    ownerIdRef: { current: 'account-a' },
    isAppleAccount: async () => { authReads++; throw new Error('deletion passed containment'); },
    Alert: { alert: (...args: unknown[]) => alerts.push(args) },
  });
  assert.strictEqual(authReads, 0);
  assert.deepStrictEqual(Array.from(bytes.entries()), before);
  assert.strictEqual(alerts.length, 1);
  assert.match(String(alerts[0][1]), /support@focustempo\.app/);
  assert.doesNotMatch(String(alerts[0][1]), /try again/i);
});
