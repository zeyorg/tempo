import type { PremiumPeriod } from '../../modules/revenueCat';
import { PAYWALL_TRIAL } from '../constants/paywall';

export type TrialNotice = { kind: 'started' } | { kind: 'welcome' };

// Calm and factual: each line says what happened and what the user keeps. No sales or urgency language.
export function trialNoticeText(notice: TrialNotice): string {
  switch (notice.kind) {
    case 'started':
      return `Your ${PAYWALL_TRIAL.trialDays}-day Premium trial is active. Full access unlocked.`;
    case 'welcome':
      return 'Welcome to Premium';
  }
}

export type TrialNoticeStore = {
  getWelcomeOwner: () => Promise<string | null>;
  setWelcomeOwner: (ownerId: string | null) => Promise<void>;
};

// The Day 7 welcome follows only a trial this device started. Once that trial is no longer running, the record
// clears either way, so the welcome is never shown twice.
export async function announceTrialState({ ownerId, period, store, show }: {
  ownerId: string;
  period: PremiumPeriod;
  store: TrialNoticeStore;
  show: (notice: TrialNotice) => void;
}): Promise<void> {
  if (await store.getWelcomeOwner() !== ownerId || period === 'trial') return;
  await store.setWelcomeOwner(null);
  if (period === 'paid') show({ kind: 'welcome' });
}

// Announcements run one at a time: two reads that both see a paid period before either clears the record would show the welcome twice.
export function createTrialNoticeAnnouncer(store: TrialNoticeStore, show: (notice: TrialNotice) => void) {
  let queue: Promise<void> = Promise.resolve();
  return (state: { ownerId: string; period: PremiumPeriod }): Promise<void> => {
    const run = queue.then(() => announceTrialState({ ...state, store, show }));
    queue = run.catch(() => undefined);
    return run;
  };
}
