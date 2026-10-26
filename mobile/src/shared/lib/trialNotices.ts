import type { PremiumPeriod } from '../../modules/revenueCat';
import { formatPaywallDate, PAYWALL_TRIAL } from '../constants/paywall';

export type TrialNotice = { kind: 'started' } | { kind: 'welcome' } | { kind: 'cancelled'; endsAt: Date };

// Calm and factual: each line says what happened and what the user keeps. No sales or urgency language.
export function trialNoticeText(notice: TrialNotice): string {
  switch (notice.kind) {
    case 'started':
      return `Your ${PAYWALL_TRIAL.trialDays}-day Premium trial is active. Full access unlocked.`;
    case 'welcome':
      return 'Welcome to Premium';
    case 'cancelled':
      return `You've canceled. Premium access continues until ${formatPaywallDate(notice.endsAt)}.`;
  }
}

export type TrialNoticeStore = {
  getWelcomeOwner: () => Promise<string | null>;
  setWelcomeOwner: (ownerId: string | null) => Promise<void>;
  getCancelNotice: () => Promise<string | null>;
  setCancelNotice: (key: string) => Promise<void>;
};

type TrialState = { ownerId: string; period: PremiumPeriod; cancelledTrialEndsAt: Date | null; isCurrent?: () => boolean };

// Runs on each entitlement read. The Day 7 welcome follows only a trial this device started; once that trial is no
// longer running, its record clears either way, so the welcome is never shown twice. The cancel notice is keyed by the
// trial's end date, so it shows once per cancelled trial.
export async function announceTrialState({ ownerId, period, cancelledTrialEndsAt, store, show, isCurrent = () => true }: TrialState & {
  store: TrialNoticeStore;
  show: (notice: TrialNotice) => void;
}): Promise<void> {
  if (!isCurrent()) return;
  const welcomeOwner = await store.getWelcomeOwner();
  if (!isCurrent()) return;
  if (welcomeOwner === ownerId && period !== 'trial') {
    await store.setWelcomeOwner(null);
    if (!isCurrent()) return;
    if (period === 'paid') show({ kind: 'welcome' });
  }
  if (cancelledTrialEndsAt) {
    const key = String(cancelledTrialEndsAt.getTime());
    const cancelNotice = await store.getCancelNotice();
    if (!isCurrent()) return;
    if (cancelNotice !== key) {
      await store.setCancelNotice(key);
      if (!isCurrent()) return;
      show({ kind: 'cancelled', endsAt: cancelledTrialEndsAt });
    }
  }
}

// Announcements run one at a time: two reads that both see a paid period before either clears the record would show the welcome twice.
export function createTrialNoticeAnnouncer(store: TrialNoticeStore, show: (notice: TrialNotice) => void) {
  let queue: Promise<void> = Promise.resolve();
  return (state: TrialState): Promise<void> => {
    const run = queue.then(() => announceTrialState({ ...state, store, show }));
    queue = run.catch(() => undefined);
    return run;
  };
}
