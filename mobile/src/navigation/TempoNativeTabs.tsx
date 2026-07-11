import { ReactNode } from 'react';
import type { TempoTabScreen } from './TempoNativeTabs.native';

export type { TempoTabScreen };

export function TempoNativeTabs(_props: {
  screen: TempoTabScreen;
  onNavigate: (screen: TempoTabScreen) => void;
  dashboard: ReactNode;
  log: ReactNode;
  recovery: ReactNode;
  profile: ReactNode;
}) {
  return null;
}
