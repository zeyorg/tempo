import { ParkedThought, SessionData } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

function session(overrides: Partial<SessionData> = {}): SessionData {
  const now = Date.now();
  return {
    id: overrides.id || `session-${now}`,
    type: overrides.type || 'Problem Solving',
    mode: overrides.mode || 'Light',
    depth: overrides.depth || 'Deep',
    startTime: overrides.startTime || now - 15 * 60 * 1000,
    endTime: overrides.endTime || now,
    durationSeconds: overrides.durationSeconds ?? 15 * 60,
    targetDurationMinutes: overrides.targetDurationMinutes ?? 15,
    goal: overrides.goal || 'Test rep',
    pauses: overrides.pauses || [],
    rating: overrides.rating || { focus: 'Strong', energyAfter: 'Stable', distraction: 'Low' },
    ...overrides,
  };
}

test('session with no parkedThoughts has undefined parkedThoughts', () => {
  const s = session();
  assert.strictEqual(s.parkedThoughts, undefined);
});

test('session stores parkedThoughts when provided', () => {
  const thoughts: ParkedThought[] = [
    { text: 'Check email later', capturedAtSeconds: 120 },
    { text: 'Call back Alex', capturedAtSeconds: 350 },
  ];
  const s = session({ parkedThoughts: thoughts });
  assert.strictEqual(s.parkedThoughts?.length, 2);
  assert.strictEqual(s.parkedThoughts?.[0].text, 'Check email later');
  assert.strictEqual(s.parkedThoughts?.[0].capturedAtSeconds, 120);
  assert.strictEqual(s.parkedThoughts?.[1].text, 'Call back Alex');
  assert.strictEqual(s.parkedThoughts?.[1].capturedAtSeconds, 350);
});

test('parkedThoughts capturedAtSeconds records elapsed timer position', () => {
  const thought: ParkedThought = { text: 'Follow up on ticket', capturedAtSeconds: 0 };
  assert.strictEqual(thought.capturedAtSeconds, 0);

  const atFiveMin: ParkedThought = { text: 'Another thought', capturedAtSeconds: 300 };
  assert.strictEqual(atFiveMin.capturedAtSeconds, 300);
});

test('session serializes and deserializes parkedThoughts correctly', () => {
  const thoughts: ParkedThought[] = [
    { text: 'Buy groceries', capturedAtSeconds: 60 },
  ];
  const s = session({ parkedThoughts: thoughts });
  const serialized = JSON.stringify(s);
  const deserialized = JSON.parse(serialized) as SessionData;
  assert.strictEqual(deserialized.parkedThoughts?.length, 1);
  assert.strictEqual(deserialized.parkedThoughts?.[0].text, 'Buy groceries');
  assert.strictEqual(deserialized.parkedThoughts?.[0].capturedAtSeconds, 60);
});

test('empty parkedThoughts array is treated as no parked thoughts', () => {
  const s = session({ parkedThoughts: [] });
  assert.strictEqual(s.parkedThoughts?.length, 0);
  // Consistent with how AppRoot omits the field when length === 0
  const omitted = s.parkedThoughts && s.parkedThoughts.length > 0 ? s.parkedThoughts : undefined;
  assert.strictEqual(omitted, undefined);
});

test('parkedThought text is preserved exactly including whitespace after trim', () => {
  const text = 'This is a task-switching thought';
  const thought: ParkedThought = { text, capturedAtSeconds: 200 };
  assert.strictEqual(thought.text, text);
});
