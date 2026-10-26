import { PAYWALL_TRIAL } from '../constants/paywall';

export type TrialNotice = { kind: 'started' };

// Calm and factual: each line says what happened and what the user keeps. No sales or urgency language.
export function trialNoticeText(notice: TrialNotice): string {
  switch (notice.kind) {
    case 'started':
      return `Your ${PAYWALL_TRIAL.trialDays}-day Premium trial is active. Full access unlocked.`;
  }
}
