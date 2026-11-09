import { liveElapsedSeconds, urgeSecondsLeft, URGE_SURF_SECONDS } from '../src/screens/timerClock';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const NOW = 1_700_000_000_000;

test('urge countdown: derived from pauseStart, survives a frozen interval', () => {
  assert.strictEqual(urgeSecondsLeft(NOW, NOW), URGE_SURF_SECONDS);
  assert.strictEqual(urgeSecondsLeft(NOW - 999, NOW), 30);
  assert.strictEqual(urgeSecondsLeft(NOW - 12_400, NOW), 18);
  // 2 minutes in the background: clamps at 0 rather than resuming mid-count.
  assert.strictEqual(urgeSecondsLeft(NOW - 120_000, NOW), 0);
  // A clock that moved backwards never adds time beyond the full window.
  assert.strictEqual(urgeSecondsLeft(NOW + 5_000, NOW), 30);
  assert.strictEqual(urgeSecondsLeft(null, NOW), 30);
});

test('finish elapsed: a 60.7s rep counts as 60, not the stale 59 from the last tick', () => {
  assert.strictEqual(liveElapsedSeconds(0, NOW - 60_700, NOW), 60);
  assert.strictEqual(liveElapsedSeconds(45_000, NOW - 15_900, NOW), 60);
  // Paused/urge: only banked time counts.
  assert.strictEqual(liveElapsedSeconds(61_500, null, NOW), 61);
});
