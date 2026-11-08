/**
 * Opt in locally with EXPO_PUBLIC_INTERACTION_TIMING=1 and restart Expo.
 * Only development builds emit. This does not measure native touch dispatch,
 * layout, animation completion, paint, or the first rendered frame.
 *
 * Start at the beginning of the JS onPress callback. Retain the returned token
 * with the intended state transition. In a useLayoutEffect after React commits
 * that exact transition, call commit(token). Cancel superseded, no-op, failed,
 * or unmounted transitions; never commit a token for an unrelated render.
 * useLayoutEffect runs in React's commit phase, not after native presentation.
 * Labels are fixed and contain no dates, identifiers, or state values.
 */
export type Interaction = 'calendar-day' | 'plan-rep' | 'tab' | 'settings';
export type TimingRecord = {
  interaction: Interaction;
  interval: 'js-event-to-react-commit';
  durationMs: number;
};
type Token = object;
type Options = {
  dev: boolean;
  optIn: boolean;
  now: () => number;
  report: (record: TimingRecord) => void;
};

const labels: readonly string[] = ['calendar-day', 'plan-rep', 'tab', 'settings'];

/** Injectable clock and sink for tests. Application code should use interactionTiming. */
export function createInteractionTiming({ dev, optIn, now, report }: Options) {
  const pending = new WeakMap<Token, { interaction: Interaction; started: number }>();
  return {
    start(interaction: Interaction): Token | undefined {
      if (!dev || !optIn || !labels.includes(interaction)) return undefined;
      const started = now();
      if (!Number.isFinite(started)) return undefined;
      const token = {};
      pending.set(token, { interaction, started });
      return token;
    },
    commit(token: Token | undefined): void {
      if (!token) return;
      const entry = pending.get(token);
      if (!entry) return;
      pending.delete(token);
      const durationMs = now() - entry.started;
      if (!Number.isFinite(durationMs) || durationMs < 0) return;
      report({ interaction: entry.interaction, interval: 'js-event-to-react-commit', durationMs });
    },
    cancel(token: Token | undefined): void {
      if (token) pending.delete(token);
    },
  };
}

/** Tracks a transition by its exact committed state. */
export function createPendingInteraction<T>(timing: ReturnType<typeof createInteractionTiming>) {
  let pending: { target: T; token: Token | undefined } | undefined;
  const cancel = () => {
    if (pending) timing.cancel(pending.token);
    pending = undefined;
  };
  return {
    start(interaction: Interaction, target: T) {
      cancel();
      pending = { target, token: timing.start(interaction) };
    },
    observe(target: T) {
      if (pending && !Object.is(pending.target, target)) cancel();
    },
    commit(target: T) {
      if (pending && Object.is(pending.target, target)) {
        const token = pending.token;
        pending = undefined;
        timing.commit(token);
      }
    },
    cancel,
  };
}

declare const __DEV__: boolean;
const hasMonotonicClock = typeof performance !== 'undefined' && typeof performance.now === 'function';
export const interactionTiming = createInteractionTiming({
  dev: typeof __DEV__ !== 'undefined' && __DEV__,
  optIn: process.env.EXPO_PUBLIC_INTERACTION_TIMING === '1' && hasMonotonicClock,
  now: () => performance.now(),
  report: record => console.log('[interaction-timing]', record),
});
