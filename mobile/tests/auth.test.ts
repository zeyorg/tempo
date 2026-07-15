declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

test('deleteAccount returns ok on success', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  client.isSupabaseConfigured = true;
  client.supabase = {
    functions: { invoke: async () => ({ error: null }) },
  };

  try {
    const { deleteAccount } = require('../src/supabase/auth');
    const outcome = await deleteAccount();
    assert.deepStrictEqual(outcome, { ok: true });
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('deleteAccount maps a function error to a friendly message', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  client.isSupabaseConfigured = true;
  client.supabase = {
    functions: { invoke: async () => ({ error: { message: 'boom' } }) },
  };

  try {
    const { deleteAccount } = require('../src/supabase/auth');
    const outcome = await deleteAccount();
    assert.deepStrictEqual(outcome, { ok: false, message: 'Could not delete your account. Please try again.' });
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('deleteAccount no-ops when Supabase is not configured', async () => {
  const client = require('../src/supabase/client');
  const originalConfigured = client.isSupabaseConfigured;
  client.isSupabaseConfigured = false;

  try {
    const { deleteAccount } = require('../src/supabase/auth');
    const outcome = await deleteAccount();
    assert.strictEqual(outcome.ok, false);
  } finally {
    client.isSupabaseConfigured = originalConfigured;
  }
});
