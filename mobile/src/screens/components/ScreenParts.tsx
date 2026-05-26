import React from 'react';
import { Text, View } from 'react-native';
import { Check, Lock, Award } from 'lucide-react-native';
import { AppText } from '../../components';
import { Achievement, SkillStage } from '../../shared/lib/achievements';
import { MotionPressable } from '../../shared/components/MotionPressable';

export function Chip<T extends string>({
  label,
  active,
  onPress,
}: {
  label: T;
  active: boolean;
  onPress: (value: T) => void;
}) {
  return (
    <MotionPressable onPress={() => onPress(label)} className={'rounded-lg border px-3 py-2 ' + (active ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift')}>
      <Text className={active ? 'font-semibold text-clay' : 'font-semibold text-ink-mute'}>{label}</Text>
    </MotionPressable>
  );
}

export function ToggleRow({ label, value, onToggle }: { label: string; value: boolean; onToggle: () => void }) {
  return (
    <MotionPressable onPress={onToggle} className="mb-3 flex-row items-center justify-between rounded-lg border border-rule bg-paper p-3">
      <Text className="flex-1 text-sm font-semibold text-ink">{label}</Text>
      <View className={'h-7 w-7 items-center justify-center rounded-full border ' + (value ? 'border-sage bg-sage' : 'border-rule')}>
        {value && <Check size={16} color="#f7f4f0" />}
      </View>
    </MotionPressable>
  );
}

export function TodayStat({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-1 rounded-lg border border-rule p-3">
      <Text className="text-xs text-ink-faint">{label}</Text>
      <Text className="text-lg font-bold text-ink" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{value}</Text>
    </View>
  );
}

export function TodayOutcomeStat({ completed, returned, failed }: { completed: number; returned: number; failed: number }) {
  return <Text className="text-sm text-ink-mute">{completed} clean / {returned} returned / {failed} broke</Text>;
}

export function MetricCard({
  icon: Icon,
  label,
  value,
  accent,
}: {
  icon?: React.ComponentType<{ size?: number; color?: string }>;
  label: string;
  value: string;
  accent?: string;
}) {
  return (
    <View className="flex-1 rounded-lg border border-rule bg-paper-lift p-3" style={{ minWidth: '46%' }}>
      <View className="mb-2 flex-row items-center gap-2">
        {Icon && <Icon size={15} color="#6e6863" />}
        <Text className="text-xs text-ink-faint">{label}</Text>
      </View>
      <Text className={'text-lg font-bold ' + (accent || 'text-ink')} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72}>
        {value}
      </Text>
    </View>
  );
}

export function CompletionReward({ kind }: { kind: 'complete' | 'return' }) {
  return <AppText className="text-sage">{kind === 'return' ? 'Return saved.' : 'Rep saved.'}</AppText>;
}

export function OutcomeButton({
  title,
  body,
  selected,
  disabled = false,
  onPress,
}: {
  title: string;
  body: string;
  icon: React.ComponentType<{ size?: number; color?: string }>;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
  tone: 'orange' | 'teal';
}) {
  return (
    <MotionPressable disabled={disabled} onPress={onPress} className={'mb-3 rounded-lg border p-4 ' + (selected ? 'border-ember bg-ember/10' : 'border-rule bg-paper-lift')}>
      <Text className="font-bold text-ink">{title}</Text>
      <Text className="mt-1 text-sm text-ink-faint">{body}</Text>
    </MotionPressable>
  );
}

export function LogStat({ label, value, muted, accent }: { label: string; value: string; muted?: boolean; accent?: string }) {
  return (
    <View className="flex-1 rounded-lg border border-rule p-3">
      <Text className="text-xs text-ink-faint">{label}</Text>
      <Text className={'font-bold ' + (accent || (muted ? 'text-ink-mute' : 'text-ink'))} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}>
        {value}
      </Text>
    </View>
  );
}

export function ProgressStat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <View className="flex-1 rounded-lg border border-rule p-3">
      <Text className="text-xs text-ink-faint">{label}</Text>
      <Text className="font-bold text-ink" numberOfLines={1}>{value}</Text>
      <Text className="text-xs text-ink-faint" numberOfLines={1}>{detail}</Text>
    </View>
  );
}

export function SkillStageRow({ stage, index }: { stage: SkillStage; index: number }) {
  const Icon = stage.unlocked ? Check : Lock;
  return (
    <View className="rounded-lg border border-rule p-4">
      <Text className="font-bold text-ink" numberOfLines={1}>{index}. {stage.title}</Text>
      <Text className="mt-1 text-sm text-ink-faint" numberOfLines={2}>{stage.description}</Text>
      <Icon size={16} color={stage.unlocked ? '#5c8567' : '#a8a39d'} />
    </View>
  );
}

export function AchievementTile({ achievement }: { achievement: Achievement }) {
  const Icon = achievement.unlocked ? Award : Lock;
  return (
    <View className="basis-[47%] rounded-lg border border-rule p-4">
      <Icon size={18} color={achievement.unlocked ? '#c75a2c' : '#a8a39d'} />
      <Text className="mt-2 font-bold text-ink" numberOfLines={2}>{achievement.title}</Text>
      <Text className="mt-1 text-xs text-ink-faint">{achievement.progress}/{achievement.target}</Text>
    </View>
  );
}
