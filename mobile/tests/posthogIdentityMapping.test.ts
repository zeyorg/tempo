// TEM-276: the private identity mapping is written by the supabase layer. These tests pin its
// insert-only contract and its refusal signal; shared/lib/posthog.ts only sees the injected writer.
export {};

declare const test: (name: string, fn: () => void | Promise<void>) => void;

type Upsert = { table: string; payload: Record<string, unknown>; options: unknown };

function loadMappingWriter(writeError: { message: string } | null = null) {
  const writerPath = require.resolve('../src/supabase/posthogIdentityMapping');
  delete require.cache[writerPath];
  const upserts: Upsert[] = [];
  const supabase = {
    from(table: string) {
      return {
        upsert: async (payload: Record<string, unknown>, options: unknown) => {
          upserts.push({ table, payload, options });
          return { error: writeError };
        },
      };
    },
  };

  // Scoped to the writer's own './client' import, so the real Supabase client never loads.
  const Module = require('module');
  const previousLoad = Module._load;
  Module._load = function patchedLoad(request: string, parent: { filename?: string } | null, isMain: boolean) {
    const fromWriter = parent?.filename?.replace(/\\/g, '/').endsWith('/src/supabase/posthogIdentityMapping.ts');
    if (fromWriter && request === './client') return { supabase };
    return previousLoad.call(this, request, parent, isMain);
  };
  try {
    const mod = require(writerPath) as typeof import('../src/supabase/posthogIdentityMapping');
    return { persist: mod.persistPosthogIdentityMapping, upserts };
  } finally {
    Module._load = previousLoad;
  }
}

test('the mapping write is insert-only: a repeated user and analytics ID pair is ignored, not updated', async () => {
  const { persist, upserts } = loadMappingWriter();
  assert.strictEqual(await persist('user-a', '00000000-0000-4000-8000-000000000001'), true);
  assert.deepStrictEqual(upserts, [
    {
      table: 'posthog_identity_mappings',
      payload: { user_id: 'user-a', analytics_id: '00000000-0000-4000-8000-000000000001' },
      options: { onConflict: 'user_id,analytics_id', ignoreDuplicates: true },
    },
  ]);
});

test('a refused mapping write reports false so PostHog stays off', async () => {
  const { persist } = loadMappingWriter({ message: 'row-level security denied the insert' });
  assert.strictEqual(await persist('user-a', '00000000-0000-4000-8000-000000000001'), false);
});
