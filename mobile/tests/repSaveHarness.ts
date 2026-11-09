import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { createPersistenceBarrier } from '../src/shared/lib/persistenceBarrier';
import { decideRepSavePublication, mergeRepSave } from '../src/shared/lib/repSaveMerge';
import { getRepStatus, guardCleanOutcome, isCountableFocusRep, refusedCleanFallback } from '../src/shared/lib/trainingMetrics';
import { getTodaySummary } from '../src/shared/lib/todaySummary';

// Drives the real handleSaveRating from AppRoot.tsx against the real persistence barrier.
// Only the React, storage-write and UI edges are stubbed; unlisted identifiers resolve to no-ops.

export class TerminalSaveError extends Error {}

export type WriteOutcome = 'ok' | 'transient' | 'terminal';

const appRootPath = path.join(__dirname, '../src/app/AppRoot.tsx');
let compiledHandler: string | null = null;

function handleSaveRatingSource(): string {
  if (compiledHandler) return compiledHandler;
  const file = ts.createSourceFile(appRootPath, fs.readFileSync(appRootPath, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let initializer: ts.Expression | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && node.name.getText(file) === 'handleSaveRating') initializer = node.initializer;
    ts.forEachChild(node, visit);
  };
  visit(file);
  if (!initializer) throw new Error('handleSaveRating missing from AppRoot.tsx');
  compiledHandler = ts.transpileModule(`return (${initializer.getText(file)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  return compiledHandler;
}

const noop = () => undefined;

export function createRepSaveHarness(options: { writes?: WriteOutcome[]; conflict?: boolean; integration?: Record<string, unknown> } = {}) {
  const writes = [...(options.writes ?? [])];
  const barrier = createPersistenceBarrier(error => error instanceof TerminalSaveError);
  barrier.markLoadSucceeded();
  const activeSession: any = {
    id: 'rep-1', mode: 'Focus', durationSeconds: 600, startTime: 1000, endTime: 601000,
    pauses: [], isManual: false, isEmergencyUrge: false, updatedAt: 1000,
  };
  const existing = options.conflict ? [{ ...activeSession, durationSeconds: 999 }] : [];
  const userStateRef: { current: any } = {
    current: { sessions: existing, preferences: {}, onboardingComplete: true, repCategories: [] },
  };
  const ownerIdRef = { current: 'owner-a' };
  const calls = {
    alerts: [] as unknown[][],
    retryScheduled: 0,
    activeRepWrites: [] as unknown[],
    sessionCleared: 0,
    navigations: 0,
    saveAttempts: 0,
    persisted: [] as unknown[],
  };
  const explicit: Record<string, unknown> = {
    ratingOperationGuard: () => true,
    ratingOwnerId: 'owner-a',
    ownerIdRef,
    userStateRef,
    activeSession,
    get userState() { return userStateRef.current; },
    isAccountBoundaryInProgress: () => false,
    nextSemanticEditTime: (time: number) => time + 1,
    guardCleanOutcome,
    refusedCleanFallback,
    getRepStatus,
    isCountableFocusRep,
    persistenceBarrierRef: { current: barrier },
    decideRepSavePublication,
    mergeRepSave,
    saveUserState: async (next: unknown) => {
      calls.saveAttempts++;
      const outcome = writes.shift() ?? 'ok';
      if (outcome === 'transient') throw new Error('transient write failure');
      if (outcome === 'terminal') throw new TerminalSaveError('terminal write failure');
      calls.persisted.push(next);
    },
    prepareUserState: (_previous: unknown, next: unknown) => next,
    syncChallengeProgress: (state: unknown) => ({ state, newlyCompleted: [] }),
    setUserStateRaw: (next: any) => { userStateRef.current = next; },
    schedulePersistenceRetry: () => { calls.retryScheduled++; },
    writeActiveRepWithNotice: async (data: unknown) => { calls.activeRepWrites.push(data); },
    setActiveSession: (value: unknown) => { if (value === null) calls.sessionCleared++; },
    navigate: () => { calls.navigations++; },
    Alert: { alert: (...args: unknown[]) => { calls.alerts.push(args); } },
    didSessionGoOverTarget: () => false,
    getWeeklyConsistency: () => ({ daysTrainedThisWeek: 0 }),
    getTodaySummary,
    getCompletionStats: () => ({ subMinute: false }),
    detectPersonalBest: () => null,
    getCelebrationOutcome: () => null,
    checkNotificationPermissionGranted: () => Promise.resolve(false),
    shouldQueueAppStoreRating: () => false,
    APP_VERSION: '0.0.0',
    premium: false,
  };
  Object.assign(explicit, options.integration);
  const scope = new Proxy(explicit, {
    has: (target, key) => typeof key === 'string' && (key in target || !(key in globalThis)),
    get: (target, key) => {
      if (key in target) return Reflect.get(target, key);
      return typeof key === 'string' ? noop : undefined;
    },
  });
  // Test-only: the interpolated source is this repo's AppRoot.tsx, never runtime input.
  const handleSaveRating = new Function('__scope', `with (__scope) { ${handleSaveRatingSource()} }`)(scope) as
    (rating: number, extras?: Record<string, unknown>) => Promise<unknown>;
  return {
    barrier,
    calls,
    userState: () => userStateRef.current,
    save: (rating = 3, extras?: Record<string, unknown>) => handleSaveRating(rating, extras),
  };
}
