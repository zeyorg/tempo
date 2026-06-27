import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { BarChart3, Clock3, Database, Lock, Route, RotateCcw, Trophy, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components';
import { PaywallPlan, PAYWALL_PLAN_OPTIONS, PAYWALL_TRIAL } from '../constants/paywall';
import { DraggableSheet } from './DraggableSheet';
import { MotionPressable } from './MotionPressable';
import { PremiumAnalyticsPreview } from './PremiumAnalyticsPreview';

const SAGE = '#5c8567';
const EMBER = '#a33028';
const CLAY = '#a37a4f';
const RUST = '#c2380a';

const FEATURE_GROUPS = [
  {
    icon: BarChart3,
    color: EMBER,
    label: 'Trends',
    detail: 'See your return rate, focus load, and weekly momentum as your reps stack up.',
  },
  {
    icon: Route,
    color: RUST,
    label: 'Urge Patterns',
    detail: 'Find the times, routes, and categories where you escape most — and where you come back.',
  },
  {
    icon: Trophy,
    color: CLAY,
    label: 'Records',
    detail: 'Track clean reps, longest streaks, personal records, and your strongest recovery days.',
  },
  {
    icon: Database,
    color: SAGE,
    label: 'History',
    detail: 'Filter old reps by category, outcome, escape route, and the training windows that matter.',
  },
] as const;

export function UpgradePaywallSheet({
  visible,
  onClose,
  onSelectPlan,
  title = 'See what breaks your focus — and what brings you back.',
  subtitle = 'Your reps already tell a story. Premium shows the patterns behind your returns, escapes, urges, and strongest training windows.',
}: {
  visible: boolean;
  onClose: () => void;
  onSelectPlan: (plan: PaywallPlan) => void;
  title?: string;
  subtitle?: string;
}) {
  const insets = useSafeAreaInsets();
  const selectDefaultPlan = () => onSelectPlan('annual');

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
                <Text className="text-[10px] font-bold uppercase tracking-widest text-ember">Premium analytics</Text>
              </View>
              <Text className="text-xl font-bold leading-6 text-ink">{title}</Text>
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
      <ScrollView
        className="max-h-[58vh] px-5"
        contentContainerStyle={{ paddingTop: insets.top, paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
      >
        <View className="mb-4">
          <PremiumAnalyticsPreview />
        </View>

        <View className="mb-4 flex-row items-center gap-2 rounded-xl border border-sage/25 bg-sage/8 px-3 py-2.5">
          <RotateCcw size={15} color={SAGE} />
          <Text className="flex-1 text-xs font-bold text-ink-mute">
            Premium turns your existing training data into patterns you can act on.
          </Text>
        </View>

        <View className="mb-4 gap-2.5">
          {FEATURE_GROUPS.map(group => {
            const Icon = group.icon;
            return (
              <View key={group.label} className="flex-row gap-3 rounded-xl border border-rule bg-paper-lift px-3 py-3">
                <View className="mt-0.5 h-9 w-9 items-center justify-center rounded-lg bg-paper">
                  <Icon size={18} color={group.color} />
                </View>
                <View className="flex-1">
                  <Text className="text-sm font-semibold text-ink">{group.label}</Text>
                  <Text className="mt-0.5 text-xs leading-5 text-ink-mute">{group.detail}</Text>
                </View>
              </View>
            );
          })}
        </View>

        <Text className="mb-2 text-[10px] font-bold uppercase tracking-widest text-ink-faint">Start with a free trial</Text>
        <View className="mb-3 gap-2">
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
                <View className="flex-row items-center justify-between gap-3">
                  <View className="flex-1">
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

        <Button variant="primary" onPress={selectDefaultPlan} className="mb-3 rounded-xl">Unlock your data</Button>

        <View className="mb-4 flex-row items-center justify-center gap-1.5">
          <Clock3 size={13} color="#3d3530" />
          <Text className="text-center text-xs leading-5 text-ink-faint">
            {PAYWALL_TRIAL.trialDays}-day free trial · {PAYWALL_TRIAL.accessLabel}
          </Text>
        </View>

        <Button variant="ghost" onPress={onClose}>Continue training</Button>
      </ScrollView>
    </DraggableSheet>
  );
}
