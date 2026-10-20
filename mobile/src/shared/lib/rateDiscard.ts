import type { SessionData } from '../types';

// Discard from Rate applies only to an unsaved timer rep with no urge and no recorded Escaped or Returned
// outcome; manual and recovered entries have their own paths.
export function canDiscardRateRep(session: Partial<SessionData>, hasUrge: boolean): boolean {
  const noEscapeOrReturn = session.outcome === undefined || session.outcome === 'completed';
  return session.mode !== 'Recovery' && session.recoveredFromStaleRep !== true && !session.isManual && !hasUrge && noEscapeOrReturn;
}
