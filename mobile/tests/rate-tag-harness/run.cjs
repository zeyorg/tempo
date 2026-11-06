const path = require('path');
const root = path.resolve(__dirname, '../..');
// Fail closed if registration or execution stops before the summary.
process.exitCode = 1;
const { runQueued, isTestRunSuccessful } = require(path.join(root, 'tests/run-tests.cjs'));
const tests = [];
global.test = (name, fn) => tests.push({ name, fn });
global.assert = require('assert');
require('./rateTagOverlap.test.ts');
const expected = [
  'a custom tag is rendered and persisted without a save',
  'a rep is rendered and persisted without a concurrent tag',
  'a custom tag survives an overlapping rep save',
];
if (tests.length !== expected.length || expected.some((name, index) => tests[index].name !== name)) {
  throw new Error('Rate tag harness must register all three safety scenarios');
}
runQueued(tests).then(result => {
  console.log(`${result.passed.length} passed, ${result.failed.length} failed, ${result.total} total`);
  process.exitCode = isTestRunSuccessful(result) ? 0 : 1;
}).catch(error => { console.error(error); process.exitCode = 1; });
