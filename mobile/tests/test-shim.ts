// Explicit re-exports of globals injected by run-tests.cjs, so test files have
// typed imports rather than ambient declare statements.
export const test = globalThis.test as (name: string, fn: () => void) => void;
export const assert: typeof import('assert') = globalThis.assert as typeof import('assert');
