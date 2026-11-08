import { createAccountDeletionOperationId, isAccountDeletionOperationId } from '../src/shared/lib/accountDeletionOperation';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

test('account deletion operation ids are valid, unique and deterministic from injected inputs', () => {
  const first = createAccountDeletionOperationId(1000, () => 0.5);
  const second = createAccountDeletionOperationId(1000, () => 0.5);
  assert.ok(isAccountDeletionOperationId(first));
  assert.ok(isAccountDeletionOperationId(second));
  assert.notStrictEqual(first, second, 'a repeated clock and random source still yields a new sequence');

  const ids = new Set(Array.from({ length: 1000 }, () => createAccountDeletionOperationId()));
  assert.strictEqual(ids.size, 1000);
  for (const id of ids) assert.ok(isAccountDeletionOperationId(id), id);
});

test('operation id validation rejects short, empty, spaced and non-string values', () => {
  for (const value of ['', 'short', 'bad id with spaces', 'bad/id', 'bad.id', null, undefined, 42, {}, []]) {
    assert.strictEqual(isAccountDeletionOperationId(value), false, String(value));
  }
  assert.strictEqual(isAccountDeletionOperationId('del-abc-123'), true);
  assert.strictEqual(isAccountDeletionOperationId('A'.repeat(128)), true);
  assert.strictEqual(isAccountDeletionOperationId('A'.repeat(129)), false);
});
