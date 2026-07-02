import { EscapeRoute, RepOutcome, SessionMode, SessionType } from '../shared/types';

export type AppScreen =
  | 'onboarding'
  | 'push-permission'
  | 'dashboard'
  | 'customize'
  | 'ritual'
  | 'log'
  | 'profile'
  | 'recovery'
  | 'timer'
  | 'rate'
  | 'shutdown'
  | 'settings'
  | 'signUp'
  | 'signIn'
  | 'resetPassword'
  | 'devtools'
  | 'categoryManagement';

export type LastSavedReward = {
  outcome: RepOutcome | 'recovery';
  goal: string;
  durationMinutes: number;
  type: SessionType;
  mode: SessionMode;
  depth: 'Deep' | 'Shallow';
  predictedEscapeRoute?: EscapeRoute;
  actualEscapeRoute?: EscapeRoute;
};
