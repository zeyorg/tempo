declare const require: (moduleName: string) => unknown;
declare const __dirname: string;
declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

// Loaded inside each test so a missing module fails that test by name, not the whole run.
type Feedback = typeof import('../src/shared/lib/feedback');
const load = (): Feedback => require('../src/shared/lib/feedback') as Feedback;
const fs = require('fs') as { readdirSync(dir: string): string[]; readFileSync(file: string, encoding: string): string };
const path = require('path') as { join(...parts: string[]): string };

const USER = '11111111-1111-4111-8111-111111111111';
const OTHER_USER = '22222222-2222-4222-8222-222222222222';

type OwnerSafeFeedback = (
  deps: {
    client: ReturnType<typeof fakeClient>['client'];
    track: (event: 'feedback_sent') => unknown;
    getSyncUserId: () => Promise<string | null>;
    getCurrentOwnerId: () => string | null;
    isAccountBoundaryInProgress: () => boolean;
  },
  input: { expectedOwnerId: string | null; text: string; appVersion: string; platform: string },
) => Promise<{ ok: true } | { ok: false; reason: 'signed_out' | 'invalid' | 'retry' }>;

function fakeClient(outcome: { error: unknown } | 'throw' = { error: null }) {
  const inserts: Array<Record<string, unknown>> = [];
  const tables: string[] = [];
  const selectCalls: Array<Record<string, unknown>> = [];
  const client = {
    from(table: string) {
      tables.push(table);
      return {
        insert(row: Record<string, unknown>) {
          inserts.push(row);
          const pending = outcome === 'throw'
            ? Promise.reject(new Error('network down'))
            : Promise.resolve(outcome);
          return Object.assign(pending, {
            select: () => {
              selectCalls.push(row);
              return pending;
            },
          });
        },
      };
    },
  };
  return { client, inserts, tables, selectCalls };
}

function fakeTrack() {
  const calls: unknown[][] = [];
  return { track: (...args: unknown[]) => { calls.push(args); return true; }, calls };
}

function input(overrides: { userId?: string | null; text?: string } = {}) {
  return { userId: USER, text: 'Tempo felt strict today', appVersion: '0.1.0', platform: 'ios', ...overrides };
}

test('feedback body is trimmed before it is stored', () => {
  const { feedbackBody } = load();
  assert.strictEqual(feedbackBody('  keep this  \n'), 'keep this');
});

test('empty and whitespace-only feedback is rejected', () => {
  const { feedbackBody } = load();
  assert.strictEqual(feedbackBody(''), null);
  assert.strictEqual(feedbackBody('   \t\n '), null);
});

test('feedback table rejects whitespace-only bodies at the database boundary', () => {
  const migrations = path.join(__dirname, '../supabase/migrations');
  const sql = fs.readdirSync(migrations)
    .filter(file => file.endsWith('_feedback_body_nonblank.sql'))
    .map(file => fs.readFileSync(path.join(migrations, file), 'utf8'))
    .join('\n');
  assert.ok(sql.includes('not_really_feedback_body_nonblank_check'));
  assert.ok(sql.includes("body ~ '[^[:space:]]'"));
});

test('feedback of exactly 1000 characters is accepted and 1001 is rejected', () => {
  const { feedbackBody } = load();
  assert.strictEqual(feedbackBody('x'.repeat(1000)), 'x'.repeat(1000));
  assert.strictEqual(feedbackBody('x'.repeat(1001)), null);
});

test('the limit counts code points, so 1000 emoji are accepted and 1001 are rejected', () => {
  const { feedbackBody, feedbackLength } = load();
  const emoji = '\u{1F600}'; // 2 UTF-16 units, 1 code point: the way Postgres char_length counts
  assert.strictEqual(feedbackLength(emoji.repeat(1000)), 1000);
  assert.strictEqual(feedbackBody(emoji.repeat(1000)), emoji.repeat(1000));
  assert.strictEqual(feedbackBody(emoji.repeat(1001)), null);
});

test('whitespace around a 1000-character body does not count toward the limit', () => {
  const { feedbackBody } = load();
  const body = 'y'.repeat(1000);
  assert.strictEqual(feedbackBody(`   ${body}   `), body);
});

test('submit inserts exactly the four documented columns with the trimmed body', async () => {
  const { submitFeedback } = load();
  const { client, inserts, tables } = fakeClient();
  const { track } = fakeTrack();
  await submitFeedback({ client, track }, input({ text: '  trim me  ' }));
  assert.deepStrictEqual(tables, ['not_really_feedback']);
  assert.strictEqual(inserts.length, 1);
  assert.deepStrictEqual(Object.keys(inserts[0]).sort(), ['app_version', 'body', 'platform', 'user_id']);
  assert.deepStrictEqual(inserts[0], { user_id: USER, body: 'trim me', app_version: '0.1.0', platform: 'ios' });
});

test('does not submit account A feedback when the owner changes to B during auth lookup', async () => {
  const submitForOwner = (load() as unknown as { submitFeedbackForCurrentOwner?: OwnerSafeFeedback }).submitFeedbackForCurrentOwner;
  assert.strictEqual(typeof submitForOwner, 'function');
  const { client, inserts } = fakeClient();
  const { track } = fakeTrack();
  let currentOwner: string | null = USER;
  let resolveAuthUser!: (userId: string | null) => void;
  const authUser = new Promise<string | null>(resolve => { resolveAuthUser = resolve; });
  const submission = submitForOwner!({
    client,
    track,
    getSyncUserId: () => authUser,
    getCurrentOwnerId: () => currentOwner,
    isAccountBoundaryInProgress: () => false,
  }, { expectedOwnerId: USER, text: 'Account A private note', appVersion: '0.1.0', platform: 'ios' });

  currentOwner = OTHER_USER;
  resolveAuthUser(OTHER_USER);
  assert.deepStrictEqual(await submission, { ok: false, reason: 'signed_out' });
  assert.deepStrictEqual(inserts, []);
});

test('submits feedback when auth lookup still matches the form owner', async () => {
  const submitForOwner = (load() as unknown as { submitFeedbackForCurrentOwner?: OwnerSafeFeedback }).submitFeedbackForCurrentOwner;
  assert.strictEqual(typeof submitForOwner, 'function');
  const { client, inserts } = fakeClient();
  const { track } = fakeTrack();
  const result = await submitForOwner!({
    client,
    track,
    getSyncUserId: async () => USER,
    getCurrentOwnerId: () => USER,
    isAccountBoundaryInProgress: () => false,
  }, { expectedOwnerId: USER, text: 'Current account note', appVersion: '0.1.0', platform: 'ios' });

  assert.deepStrictEqual(result, { ok: true });
  assert.strictEqual(inserts[0]?.user_id, USER);
});

test('submit never chains select after the insert', async () => {
  const { submitFeedback } = load();
  const { client, selectCalls } = fakeClient();
  const { track } = fakeTrack();
  await submitFeedback({ client, track }, input());
  assert.strictEqual(selectCalls.length, 0);
});

test('a successful insert returns ok and tracks feedback_sent exactly once with no properties', async () => {
  const { submitFeedback } = load();
  const { client } = fakeClient();
  const { track, calls } = fakeTrack();
  const result = await submitFeedback({ client, track }, input());
  assert.deepStrictEqual(result, { ok: true });
  assert.deepStrictEqual(calls, [['feedback_sent']]);
});

test('a failed insert returns a retry result and does not track', async () => {
  const { submitFeedback } = load();
  const { client } = fakeClient({ error: { message: 'permission denied' } });
  const { track, calls } = fakeTrack();
  const result = await submitFeedback({ client, track }, input());
  assert.deepStrictEqual(result, { ok: false, reason: 'retry' });
  assert.deepStrictEqual(calls, []);
});

test('a rejected insert returns a retry result instead of throwing', async () => {
  const { submitFeedback } = load();
  const { client } = fakeClient('throw');
  const { track, calls } = fakeTrack();
  const result = await submitFeedback({ client, track }, input());
  assert.deepStrictEqual(result, { ok: false, reason: 'retry' });
  assert.deepStrictEqual(calls, []);
});

test('a throwing analytics call does not turn a saved feedback into a retry', async () => {
  const { submitFeedback } = load();
  const { client, inserts } = fakeClient();
  const result = await submitFeedback({ client, track: () => { throw new Error('analytics down'); } }, input());
  assert.strictEqual(inserts.length, 1);
  assert.deepStrictEqual(result, { ok: true });
});

test('a signed-out submit returns signed_out and never touches the client', async () => {
  const { submitFeedback } = load();
  const { client, tables, inserts } = fakeClient();
  const { track, calls } = fakeTrack();
  const result = await submitFeedback({ client, track }, input({ userId: null }));
  assert.deepStrictEqual(result, { ok: false, reason: 'signed_out' });
  assert.deepStrictEqual(tables, []);
  assert.deepStrictEqual(inserts, []);
  assert.deepStrictEqual(calls, []);
});

test('blank feedback returns invalid and never touches the client', async () => {
  const { submitFeedback } = load();
  const { client, tables } = fakeClient();
  const { track, calls } = fakeTrack();
  const result = await submitFeedback({ client, track }, input({ text: '   ' }));
  assert.deepStrictEqual(result, { ok: false, reason: 'invalid' });
  assert.deepStrictEqual(tables, []);
  assert.deepStrictEqual(calls, []);
});

test('over-limit feedback returns invalid and never touches the client', async () => {
  const { submitFeedback } = load();
  const { client, tables } = fakeClient();
  const { track, calls } = fakeTrack();
  const result = await submitFeedback({ client, track }, input({ text: 'x'.repeat(1001) }));
  assert.deepStrictEqual(result, { ok: false, reason: 'invalid' });
  assert.deepStrictEqual(tables, []);
  assert.deepStrictEqual(calls, []);
});
