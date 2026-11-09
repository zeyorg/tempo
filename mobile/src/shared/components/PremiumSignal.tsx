import React from 'react';
import { Text, View } from 'react-native';
import { ChevronRight, Sparkles } from 'lucide-react-native';
import { MotionPressable } from './MotionPressable';

const EMBER = '#a33028';

export function PremiumSignalIcon({ size = 18 }: { size?: number }) {
  return (
    <View
      className="items-center justify-center rounded-full border border-ember/30 bg-ember/12"
      style={{ width: size + 18, height: size + 18 }}
    >
      <Sparkles size={size} color={EMBER} strokeWidth={2.35} />
    </View>
  );
}

export function PremiumSignalBadge({ label = 'Premium' }: { label?: string }) {
  return (
    <View className="flex-row items-center gap-1.5 rounded-full border border-ember/25 bg-ember/10 px-2.5 py-1">
      <Sparkles size={11} color={EMBER} strokeWidth={2.5} />
      <Text className="text-xs font-black uppercase tracking-wide text-ember">{label}</Text>
    </View>
  );
}

export function PremiumLockedRow({
  title,
  detail,
  actionLabel = 'Premium',
  onPress,
  accessibilityLabel,
  className = '',
  stacked = false,
}: {
  title: string;
  /** Omit for a one-line row where vertical space is tight. */
  detail?: string;
  actionLabel?: string;
  onPress: () => void;
  accessibilityLabel: string;
  className?: string;
  stacked?: boolean;
}) {
  return (
    <MotionPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      className={`${stacked ? 'items-start' : 'flex-row items-center justify-between'} rounded-xl border border-ember/30 bg-ember/8 px-4 py-3 ${className}`}
    >
      <View className={stacked ? 'flex-row items-start gap-3' : 'flex-1 flex-row items-center gap-3 pr-3'}>
        <PremiumSignalIcon size={16} />
        <View className="flex-1">
          <View className={`${detail ? 'mb-0.5 ' : ''}flex-row items-center gap-2`}>
            <Text className="text-sm font-bold text-ink" numberOfLines={1}>{title}</Text>
            {/* One-line rows lack width for the badge; the ember icon carries the Premium signal. */}
            {detail ? <PremiumSignalBadge /> : null}
          </View>
          {detail ? <Text className="text-xs leading-5 text-ink-mute" numberOfLines={stacked ? undefined : 2}>{detail}</Text> : null}
        </View>
      </View>
      <View className={stacked ? 'ml-[46px] mt-2 flex-row items-center gap-1.5' : 'flex-row items-center gap-1.5'}>
        <Text className="text-xs font-black text-ember" numberOfLines={1}>{actionLabel}</Text>
        <ChevronRight size={15} color={EMBER} strokeWidth={2.3} />
      </View>
    </MotionPressable>
  );
}
