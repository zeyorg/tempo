declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const { isValidEmail, runEmailSubmit } = require('../src/shared/lib/email');

test('email validation accepts an ordinary trimmed address', () => {
  assert.strictEqual(isValidEmail('  zey@example.com  '), true);
  assert.strictEqual(isValidEmail('student+tempo@school.edu.ph'), true);
});

test('email validation rejects missing parts, whitespace, and oversized input', () => {
  for (const value of ['zey', 'zey@', '@example.com', 'zey@example', 'z ey@example.com', `a@${'b'.repeat(252)}.com`]) {
    assert.strictEqual(isValidEmail(value), false, value);
  }
});

test('email validation rejects malformed local parts and domain labels', () => {
  for (const value of [
    '.a@example.com',
    'a.@example.com',
    'a..b@example.com',
    'a@-example.com',
    'a@example-.com',
    'a@exam_ple.com',
  ]) {
    assert.strictEqual(isValidEmail(value), false, value);
  }
});

test('email validation accepts non-ASCII letters in real addresses', () => {
  for (const value of ['josé@example.com', 'müller@bücher.de', 'user@xn--bcher-kva.de']) {
    assert.strictEqual(isValidEmail(value), true, value);
  }
});

test('email validation rejects whitespace, invisible characters, and emoji inside an otherwise valid address', () => {
  for (const value of [
    'a\u00A0b@example.com',
    'a\u3000b@example.com',
    'a\u2028b@example.com',
    'a\u200Bb@example.com',
    'a\u202Eb@example.com',
    'a\u00ADb@example.com',
    'a\uFEFFb@example.com',
    'a\u0085b@example.com',
    'a\uD83D\uDE00@example.com',
    'user@exa\u200Bmple.com',
  ]) {
    assert.strictEqual(isValidEmail(value), false, JSON.stringify(value));
  }
});

for (const flow of ['sign in', 'sign up']) {
  test(`${flow} submission executes one request and one success callback for same-task double submit`, async () => {
    const guard = { current: false };
    const loading: boolean[] = [];
    let requests = 0;
    let successes = 0;
    let releaseRequest: (() => void) | undefined;
    const pendingRequest = new Promise<void>(resolve => { releaseRequest = resolve; });
    const operation = async () => {
      requests += 1;
      await pendingRequest;
      successes += 1;
    };

    const first = runEmailSubmit({ guard, setLoading: (value: boolean) => loading.push(value), operation, onUnexpectedError: () => {} });
    const second = runEmailSubmit({ guard, setLoading: (value: boolean) => loading.push(value), operation, onUnexpectedError: () => {} });
    assert.strictEqual(await second, false);
    assert.strictEqual(requests, 1);
    releaseRequest?.();
    assert.strictEqual(await first, true);
    assert.strictEqual(successes, 1);
    assert.deepStrictEqual(loading, [true, false]);
    assert.strictEqual(guard.current, false);
  });
}

for (const [flow, failurePoint] of [['sign in', 'auth'], ['sign up', 'onSuccess']] as const) {
  test(`${flow} releases its guard after thrown ${failurePoint} and permits retry`, async () => {
    const guard = { current: false };
    const loading: boolean[] = [];
    let authAttempts = 0;
    let successAttempts = 0;
    let errors = 0;
    const authenticate = async () => {
      authAttempts += 1;
      if (failurePoint === 'auth' && authAttempts === 1) throw new Error('auth failed');
    };
    const onSuccess = async () => {
      successAttempts += 1;
      if (failurePoint === 'onSuccess' && successAttempts === 1) throw new Error('onSuccess failed');
    };
    const options = {
      guard,
      setLoading: (value: boolean) => loading.push(value),
      operation: async () => {
        await authenticate();
        await onSuccess();
      },
      onUnexpectedError: () => { errors += 1; },
    };

    assert.strictEqual(await runEmailSubmit(options), false);
    assert.strictEqual(guard.current, false);
    assert.strictEqual(await runEmailSubmit(options), true);
    assert.strictEqual(authAttempts, 2);
    assert.strictEqual(successAttempts, failurePoint === 'auth' ? 1 : 2);
    assert.strictEqual(errors, 1);
    assert.deepStrictEqual(loading, [true, false, true, false]);
  });
}
