import React, { useEffect } from 'react';
import { Pressable, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { trialNoticeText, type TrialNotice } from '../lib/trialNotices';
import { PremiumSignalIcon } from './PremiumSignal';

const AUTO_DISMISS_MS = 5000;

// Informational only: no action. Tapping it or waiting dismisses it.
export function TrialNoticeBanner({ notice, onDismiss }: { notice: TrialNotice | null; onDismiss: () => void }) {
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(onDismiss, AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [notice, onDismiss]);

  if (!notice) return null;
  const text = trialNoticeText(notice);
  return (
    <Pressable
      onPress={onDismiss}
      accessibilityRole="alert"
      accessibilityLabel={text}
      style={{ top: insets.top + 8 }}
      className="absolute left-4 right-4 flex-row items-center gap-3 rounded-xl border border-ember/30 bg-paper-lift px-4 py-3"
    >
      <PremiumSignalIcon size={14} />
      <Text className="flex-1 text-sm font-semibold text-ink">{text}</Text>
    </Pressable>
  );
}
