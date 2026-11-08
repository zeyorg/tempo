'use strict';
// Isolated runner for idle-nudge-ownership-harness. Not part of `npm test`.
// Run from mobile/: node tests/idle-nudge-ownership-harness/run.cjs
// Exit code 1 is expected while the "safety:" cases are RED.
const path = require('path');
const { runQueued } = require('../run-tests.cjs');

const queued = [];
global.test = (name, fn) => { queued.push({ name, fn }); };
require('../idleNudgeCoordinator.test.ts');
require(path.join(__dirname, 'ownership.test.ts'));
require(path.join(__dirname, 'recovery.test.ts'));

runQueued(queued).then(({ passed, failed, total }) => {
  console.log(`\n${passed.length} passed, ${failed.length} failed, ${total} total`);
  process.exitCode = failed.length === 0 && total > 0 ? 0 : 1;
});
