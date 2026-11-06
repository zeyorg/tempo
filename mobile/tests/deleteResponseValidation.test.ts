export {};

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

test('deleteAccount accepts only the server success response body', async () => {
  const client = require('../src/supabase/client');
  const original = { supabase: client.supabase, configured: client.isSupabaseConfigured };
  client.isSupabaseConfigured = true;
  try {
    const { deleteAccount } = require('../src/supabase/auth');
    for (const data of [null, undefined, {}, { ok: false }, { ok: 'true' }, 'ok']) {
      client.supabase = { functions: { invoke: async () => ({ data, error: null }) } };
      const outcome = await deleteAccount();
      assert.strictEqual(outcome.ok, false, `accepted ${JSON.stringify(data)}`);
    }
    client.supabase = { functions: { invoke: async () => ({ data: { ok: true }, error: null }) } };
    assert.deepStrictEqual(await deleteAccount(), { ok: true });
  } finally {
    client.supabase = original.supabase;
    client.isSupabaseConfigured = original.configured;
  }
});
