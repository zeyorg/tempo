import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Lock, RotateCcw, Target, TrendingUp, X } from 'lucide-react-native';
import { Button } from '../../components';
import { PaywallPlan, PAYWALL_PLAN_OPTIONS, PAYWALL_TRIAL } from '../constants/paywall';
import { DraggableSheet } from './DraggableSheet';
import { MotionPressable } from './MotionPressable';

const SAGE = '#5c8567';
const EMBER = '#a33028';
const CLAY = '#a37a4f';

const FEATURES = [
  { icon: RotateCcw, color: SAGE, label: 'Per-category analytics', detail: 'See return rate and rep count for each project you track.' },
  { icon: TrendingUp, color: EMBER, label: 'Tag reps to categories', detail: 'Know which work types cost you focus — and which you return from.' },
  { icon: Target, color: CLAY, label: 'Filter your log by project', detail: 'Slice rep history by category without losing any data.' },
];

export function UpgradePaywallSheet({
  visible,
  onClose,
  onSelectPlan,
  title = 'Unlock rep categories',
  subtitle = 'Tag reps to projects and see where your focus holds — or slips.',
}: {
  visible: boolean;
  onClose: () => void;
  onSelectPlan: (plan: PaywallPlan) => void;
  title?: string;
  subtitle?: string;
}) {
  return (
    <DraggableSheet
      visible={visible}
      onClose={onClose}
      sheetClassName="rounded-t-2xl border-t border-rule bg-paper"
      accessibilityLabel="Premium upgrade"
      grip={(
        <View className="px-5 pb-2 pt-1">
          <View className="flex-row items-start justify-between">
            <View className="flex-1 pr-3">
              <View className="mb-2 flex-row items-center gap-2">
                <View className="h-8 w-8 items-center justify-center rounded-full border border-ember/30 bg-ember/10">
                  <Lock size={15} color={EMBER} />
                </View>
                <Text className="text-[10px] font-bold uppercase tracking-widest text-ember">Premium</Text>
              </View>
              <Text className="text-xl font-bold text-ink">{title}</Text>
              <Text className="mt-1 text-sm leading-5 text-ink-mute">{subtitle}</Text>
            </View>
            <MotionPressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close"
              className="h-10 w-10 items-center justify-center rounded-full border border-rule bg-paper-lift"
            >
              <X size={18} color="#2a2521" />
            </MotionPressable>
          </View>
        </View>
      )}
    >
      <ScrollView className="max-h-[52vh] px-5 pb-6" showsVerticalScrollIndicator={false}>
        <View className="mb-4 gap-3">
          {FEATURES.map(feature => {
            const Icon = feature.icon;
            return (
              <View key={feature.label} className="flex-row gap-3 rounded-xl border border-rule bg-paper-lift px-3 py-3">
                <View className="mt-0.5 h-9 w-9 items-center justify-center rounded-lg bg-paper">
                  <Icon size={18} color={feature.color} />
                </View>
                <View className="flex-1">
                  <Text className="text-sm font-semibold text-ink">{feature.label}</Text>
                  <Text className="mt-0.5 text-xs leading-5 text-ink-mute">{feature.detail}</Text>
                </View>
              </View>
            );
          })}
        </View>

        <Text className="mb-2 text-[10px] font-bold uppercase tracking-widest text-ink-faint">Start with a free trial</Text>
        <View className="mb-4 gap-2">
          {(['annual', 'monthly'] as PaywallPlan[]).map(planId => {
            const plan = PAYWALL_PLAN_OPTIONS[planId];
            return (
              <MotionPressable
                key={planId}
                onPress={() => onSelectPlan(planId)}
                accessibilityRole="button"
                accessibilityLabel={`${plan.label}, ${plan.billing}`}
                className="rounded-xl border border-rule bg-paper-lift px-4 py-3"
                pressScale={0.99}
              >
                <View className="flex-row items-center justify-between">
                  <View>
                    <Text className="text-sm font-semibold text-ink">{plan.label}</Text>
                    <Text className="text-xs text-ink-mute">{plan.finePrint}</Text>
                  </View>
                  <Text className="text-sm font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>
                    {plan.primaryPrice}
                    <Text className="text-xs font-semibold text-ink-mute">{plan.primaryCadence}</Text>
                  </Text>
                </View>
              </MotionPressable>
            );
          })}
        </View>

        <Text className="mb-4 text-center text-xs leading-5 text-ink-faint">
          {PAYWALL_TRIAL.trialDays}-day free trial · {PAYWALL_TRIAL.accessLabel}
        </Text>

        <Button variant="ghost" onPress={onClose}>Not now</Button>
      </ScrollView>
    </DraggableSheet>
  );
}
