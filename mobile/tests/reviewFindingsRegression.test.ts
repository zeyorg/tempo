// Regression tests for two findings whose fix lives inside React components.
// The repo's test runner has no React renderer, so where a behavior cannot be
// executed here it is asserted structurally against the source text — each such
// test says exactly what it does and does not prove.
import fs from 'fs';
import path from 'path';
import { SessionRecommendation } from '../src/shared/lib/recommendation';
import { ScheduledRep } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const read = (p: string) => fs.readFileSync(path.join(__dirname, p), 'utf8');
const dashboard = read('../src/screens/DashboardScreen.tsx');
const appRoot = read('../src/app/AppRoot.tsx');

function scheduled(extra: Partial<ScheduledRep> = {}): ScheduledRep {
  return {
    id: 'sched-1',
    hour: 9,
    minute: 0,
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    durationMinutes: 25,
    mode: 'Moderate',
    depth: 'Deep',
    enabled: true,
    ...extra,
  };
}

// Mirrors DashboardScreen's due-rep -> SessionRecommendation object. The real
// one is inside a component that cannot be rendered here; the structural test
// below pins the source to this shape.
function dueRepRecommendation(dueRep: ScheduledRep): SessionRecommendation {
  return {
    kind: 'focus',
    goal: dueRep.label?.trim() || '',
    type: 'Focus',
    mode: dueRep.mode ?? 'Light',
    depth: dueRep.depth ?? 'Deep',
    durationMinutes: dueRep.durationMinutes,
    ...(dueRep.category ? { category: dueRep.category } : {}),
    reason: 'Scheduled',
  };
}

// ── Finding #3: a Dashboard-started scheduled rep keeps its category ─────────
// Old behavior: the due-rep recommendation omitted category entirely, so a
// scheduled Study rep saved as Uncategorised.

test('#3 a due scheduled rep with a category produces a recommendation carrying it', () => {
  const rec = dueRepRecommendation(scheduled({ category: 'Study', label: 'Chem reading' }));
  assert.strictEqual(rec.category, 'Study');
  assert.strictEqual(rec.durationMinutes, 25);
});

test('#3 a due scheduled rep without a category omits it instead of crashing', () => {
  const rec = dueRepRecommendation(scheduled());
  assert.strictEqual(rec.category, undefined);
  assert.ok(!('category' in rec));
});

test('#3 SessionRecommendation carries an optional category through to handleStartSession', () => {
  // Structural: proves the Dashboard builds category into the due-rep object and
  // that AppRoot forwards rec.category into handleStartSession. It does NOT
  // prove the rendered Dashboard CTA path end to end.
  assert.ok(dashboard.includes('...(dueRep.category ? { category: dueRep.category } : {})'));
  const startRecommended = appRoot.slice(
    appRoot.indexOf('const handleStartRecommended'),
    appRoot.indexOf('const handleStartRecommended') + 800,
  );
  assert.ok(startRecommended.includes('rec.category'));
  assert.ok(startRecommended.includes('rec.scheduledRepId'));
  // category/scheduledRepId are handleStartSession's 11th/12th parameters — a
  // positional mistake would silently pass one as skipRitual, so pin the
  // declared signature too (F-027: scheduledRepId lets a saved session mark
  // its due occurrence consumed).
  const signature = appRoot.slice(appRoot.indexOf('const handleStartSession'), appRoot.indexOf('const now = Date.now();', appRoot.indexOf('const handleStartSession')));
  assert.ok(signature.indexOf('category?: string') < signature.indexOf('scheduledRepId?: string'));
  assert.ok(signature.indexOf('scheduledRepId?: string') < signature.indexOf('source: RepStartSource'));
  assert.ok(signature.includes('onBlocked?: (block: StartRepBlock) => void'));
});

// ── Finding #12: a challenge celebration is queued, not swapped on a timer ───
// Old behavior: a completed challenge replaced the visible celebration's
// content after 2.5s while the component's ~3.2s dismissal timer kept running,
// so the challenge showed for ~700ms and skipped its entrance sequence.

test('#12 the 2.5s celebration content-swap is gone', () => {
  // Structural: proves the timer-based swap no longer exists in AppRoot. It
  // does NOT prove the on-device timing feel.
  assert.ok(!/setTimeout\([^)]*?,\s*2500\s*\)/s.test(appRoot));
  assert.ok(!appRoot.includes('2500'));
});

test('#12 a completed challenge is queued and shown from the dismiss handler', () => {
  // Structural: proves the queued path exists and is drained only after the rep
  // celebration dismisses. Sequencing is asserted by source order, not by
  // running React timers.
  assert.ok(appRoot.includes('setPendingChallengeCelebration({'));
  const dismiss = appRoot.slice(
    appRoot.indexOf('const handleCelebrationDismiss'),
    appRoot.indexOf('const handleLevelUpGlowDone'),
  );
  assert.ok(dismiss.includes('setCelebration(null)'));
  assert.ok(dismiss.indexOf('setCelebration(null)') < dismiss.indexOf('challengeBelongsHere'));
  // The queued challenge must belong to the dismissed moment. A follow-up from
  // another moment is discarded, never surfaced here (TEM-330).
  assert.ok(dismiss.includes('pendingChallengeCelebration.receipt.id === celebration.receipt.id'));
  // The queued challenge mounts a fresh celebration and clears the queue once,
  // so it cannot fire twice or double up sounds/haptics.
  assert.ok(dismiss.includes('setPendingChallengeCelebration(null)'));
  assert.ok(dismiss.includes("outcome: 'challenge'"));
  assert.strictEqual(dismiss.split("outcome: 'challenge'").length - 1, 1);
  // The follow-up is a new earned moment with its own receipt (TEM-330).
  assert.ok(dismiss.includes('receipt: challengeReceipt'));
});
