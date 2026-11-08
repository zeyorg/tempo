export {};

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const OPERATION = 'del-response-validation';

test('deleteAccount accepts only the operation-bound server success response body', async () => {
  const client = require('../src/supabase/client');
  const original = { supabase: client.supabase, configured: client.isSupabaseConfigured };
  client.isSupabaseConfigured = true;
  try {
    const { deleteAccount } = require('../src/supabase/auth');
    for (const data of [
      null,
      undefined,
      {},
      { ok: false },
      { ok: 'true' },
      'ok',
      { ok: true },
      { ok: true, outcome: 'deleted' },
      { ok: true, outcome: 'deleted', operationId: 'del-another-operation' },
      { ok: true, outcome: 'not_deleted', operationId: OPERATION },
      { ok: false, outcome: 'deleted', operationId: OPERATION },
    ]) {
      client.supabase = { functions: { invoke: async () => ({ data, error: null }) } };
      const outcome = await deleteAccount(OPERATION);
      assert.strictEqual(outcome.status, 'unknown', `accepted ${JSON.stringify(data)}`);
    }
    client.supabase = {
      functions: { invoke: async () => ({ data: { ok: true, outcome: 'deleted', operationId: OPERATION }, error: null }) },
    };
    assert.deepStrictEqual(await deleteAccount(OPERATION), { status: 'deleted', operationId: OPERATION });
  } finally {
    client.supabase = original.supabase;
    client.isSupabaseConfigured = original.configured;
  }
});
