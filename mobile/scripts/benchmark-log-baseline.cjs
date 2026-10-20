'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const { performance } = require('node:perf_hooks');
const ts = require('typescript');

require.extensions['.ts'] = (module, filename) => {
  const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: filename,
  });
  module._compile(output.outputText, filename);
};

const {
  filterLogSessions,
  getLoggableSessions,
  groupLogSessionsByDay,
} = require('../src/shared/lib/logFilters');

const SESSION_COUNT = 5_000;
const REFERENCE_NOW = new Date(2026, 9, 18, 12, 0, 0, 0).getTime();
const WARMUP_BATCHES = 5;
const SAMPLES = 50;
const ITERATIONS_PER_SAMPLE = 10;

function makeFixture() {
  return Array.from({ length: SESSION_COUNT }, (_, index) => {
    const kind = index % 20 === 0 ? 'reset' : index % 10 === 0 ? 'urge' : 'rep';
    const isManual = index % 71 === 0;
    const dayOffset = Math.floor(((index * 1019) % SESSION_COUNT) * 365 / SESSION_COUNT);
    const start = new Date(REFERENCE_NOW);
    start.setDate(start.getDate() - dayOffset);
    start.setHours(6 + index % 6, index * 7 % 60, 0, 0);
    const startTime = start.getTime();
    const durationSeconds = kind === 'rep' && !isManual && index % 31 === 0
      ? 45
      : 900 + index % 7_200;

    return {
      id: `synthetic-session-${index}`,
      type: 'Problem Solving',
      mode: kind === 'reset' ? 'Recovery' : 'Light',
      depth: 'Deep',
      startTime,
      endTime: startTime + durationSeconds * 1_000,
      durationSeconds,
      targetDurationMinutes: 30,
      goal: `Synthetic goal ${index % 20}`,
      isEmergencyUrge: kind === 'urge',
      isManual,
      outcome: index % 9 === 0 ? 'failed' : 'completed',
    };
  });
}

function percentile(samples, quantile) {
  const ordered = [...samples].sort((a, b) => a - b);
  return Number(ordered[Math.ceil(quantile * ordered.length) - 1].toFixed(3));
}

function measure(operation, run) {
  for (let batch = 0; batch < WARMUP_BATCHES; batch++) {
    for (let iteration = 0; iteration < ITERATIONS_PER_SAMPLE; iteration++) run();
  }

  const samples = [];
  let lastResult;
  for (let sample = 0; sample < SAMPLES; sample++) {
    const start = performance.now();
    for (let iteration = 0; iteration < ITERATIONS_PER_SAMPLE; iteration++) lastResult = run();
    samples.push((performance.now() - start) / ITERATIONS_PER_SAMPLE);
  }
  assert.notStrictEqual(lastResult, undefined, `${operation} did not return a result`);
  return { operation, p50Ms: percentile(samples, 0.50), p95Ms: percentile(samples, 0.95) };
}

const sessions = makeFixture();
assert.equal(sessions.length, SESSION_COUNT, 'fixture must contain at least 5,000 sessions');
assert.equal(new Set(sessions.map(session => session.id)).size, SESSION_COUNT, 'fixture IDs must be unique');

const originalIds = sessions.map(session => session.id);
const loggable = getLoggableSessions(sessions);
assert.ok(loggable.length > 0 && loggable.length <= SESSION_COUNT);
for (let index = 1; index < loggable.length; index++) {
  assert.ok(loggable[index - 1].startTime >= loggable[index].startTime, 'loggable sessions must be newest-first');
}
assert.deepEqual(sessions.map(session => session.id), originalIds, 'Log helpers must not reorder the fixture');

const repSessions = filterLogSessions(sessions, 'reps');
assert.ok(repSessions.length > 0 && repSessions.every(session => !session.isEmergencyUrge && session.mode !== 'Recovery'));
const sections = groupLogSessionsByDay(sessions, 'all', REFERENCE_NOW);
assert.equal(sections.length, 7, 'grouping must return the Log seven-day window');
const groupedSessionCount = sections.reduce((total, section) => total + section.sessions.length, 0);
assert.ok(groupedSessionCount > 0 && groupedSessionCount < loggable.length, 'grouping must include only the seven-day window');

const results = [
  measure('sort: getLoggableSessions (hide short live runs + newest-first sort)', () => getLoggableSessions(sessions)),
  measure("filter: filterLogSessions(sessions, 'reps') (includes hide + sort)", () => filterLogSessions(sessions, 'reps')),
  measure("group: groupLogSessionsByDay(sessions, 'all', referenceNow) (includes filter + sort)", () => groupLogSessionsByDay(sessions, 'all', REFERENCE_NOW)),
];

const cpu = os.cpus()[0];
console.log(JSON.stringify({
  generatedAt: new Date().toISOString(),
  fixture: {
    sessions: SESSION_COUNT,
    realUserData: false,
    referenceLocalTime: '2026-10-18 12:00',
    spreadDays: 365,
    kindCounts: {
      reps: sessions.filter(session => !session.isEmergencyUrge && session.mode !== 'Recovery').length,
      urges: sessions.filter(session => session.isEmergencyUrge).length,
      resets: sessions.filter(session => !session.isEmergencyUrge && session.mode === 'Recovery').length,
    },
    loggableSessions: loggable.length,
    matchingReps: repSessions.length,
    sessionsInSevenDayWindow: groupedSessionCount,
  },
  runtime: {
    node: process.version,
    v8: process.versions.v8,
    platform: `${os.type()} ${os.release()} (${process.platform}/${process.arch})`,
    cpu: cpu ? cpu.model : 'unknown',
    logicalCpuCount: os.cpus().length,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  },
  method: {
    warmupCallsPerOperation: WARMUP_BATCHES * ITERATIONS_PER_SAMPLE,
    samplesPerOperation: SAMPLES,
    callsPerSample: ITERATIONS_PER_SAMPLE,
    percentile: 'nearest-rank',
    timing: `performance.now(); each sample reports the mean of ${ITERATIONS_PER_SAMPLE} calls`,
  },
  results,
}, null, 2));
