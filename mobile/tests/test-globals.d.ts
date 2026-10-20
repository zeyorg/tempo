export {};

declare global {
  var test: (name: string, fn: () => void | Promise<void>) => void;
  var assert: typeof import('assert');
}
