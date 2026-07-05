import React, { useEffect, useState } from 'react';
import { Linking, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronDown, ChevronRight, Clock3, RotateCcw, ShieldCheck, Target, X } from 'lucide-react-native';
import { MotionPressable } from './MotionPressable';
import { PremiumAnalyticsPreview } from './PremiumAnalyticsPreview';
import { TempoLogo } from './TempoLogo';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD } from '../lib/fonts';
import { motion, useReducedMotionPreference } from '../lib/motion';
import { PaywallPlan, PaywallPlanOption, PAYWALL_PLAN_OPTIONS, PAYWALL_TRIAL } from '../constants/paywall';
import { FocusArchetypeLabel } from '../types';

const SAGE = '#5c8567';
const CLAY = '#a37a4f';
const EMBER = '#a33028';
const PAYWALL_ENTRANCE_STAGGER_MS = 80;
const PAYWALL_CONTINUE_DELAY_MS = 260;

const PAYWALL_FEATURES = [
  { icon: RotateCcw, iconColor: SAGE, label: "See if you're improving", detail: 'Track return rate, urges, and consistency over time.', primary: true },
  { icon: Target, iconColor: CLAY, label: 'Find when you escape', detail: 'Spot your hardest hours and strongest return windows.', primary: false },
  { icon: Clock3, iconColor: EMBER, label: 'Train at the right time', detail: 'Find the windows where focus comes back fastest.', primary: false },
] as const;

function PaywallEntrance({ children, index, reduceMotion }: { children: React.ReactNode; index: number; reduceMotion: boolean }) {
  const opacity = useSharedValue(reduceMotion ? 1 : 0);
  const translateY = useSharedValue(reduceMotion ? 0 : 16);

  useEffect(() => {
    if (reduceMotion) { opacity.value = 1; translateY.value = 0; return; }
    const delay = index * PAYWALL_ENTRANCE_STAGGER_MS;
    opacity.value = withDelay(delay, withTiming(1, { duration: motion.duration.standard, easing: Easing.out(Easing.cubic) }));
    translateY.value = withDelay(delay, withTiming(0, { duration: motion.duration.standard, easing: Easing.out(Easing.cubic) }));
  }, [index, opacity, reduceMotion, translateY]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ translateY: translateY.value }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

function PaywallFeature({ icon: Icon, iconColor, label, detail, compact, primary = false, showDivider = false }: {
  icon: typeof Clock3; iconColor: string; label: string; detail: string; compact: boolean; primary?: boolean; showDivider?: boolean;
}) {
  return (
    <View>
      <View className={`flex-row items-start ${primary ? (compact ? 'gap-3 pb-3' : 'gap-3.5 pb-4') : (compact ? 'gap-3 pb-2.5' : 'gap-3.5 pb-3.5')}`}>
        <View
          className={`mt-0.5 items-center justify-center rounded-xl ${primary ? (compact ? 'h-9 w-9' : 'h-10 w-10') : (compact ? 'h-8 w-8' : 'h-9 w-9')}`}
          style={{ backgroundColor: `${iconColor}${primary ? '1c' : '12'}` }}
        >
          <Icon size={primary ? (compact ? 16 : 18) : (compact ? 15 : 17)} color={iconColor} strokeWidth={1.9} />
        </View>
        <View className="min-w-0 flex-1">
          <Text className="font-bold text-ink" style={{ fontSize: primary ? (compact ? 14.5 : 15.5) : (compact ? 13.5 : 14.5) }}>{label}</Text>
          <Text className="mt-1 text-ink-mute" style={{ fontSize: primary ? (compact ? 12 : 13) : (compact ? 11.5 : 12.5), lineHeight: primary ? 17 : 16 }}>{detail}</Text>
        </View>
      </View>
      {showDivider && <View className="mb-4 h-px bg-rule/50" />}
    </View>
  );
}

function PlanRow({ plan, selected, onPress, compact }: { plan: PaywallPlanOption; selected: boolean; onPress: () => void; compact: boolean }) {
  return (
    <View style={plan.badge ? { marginTop: 10, overflow: 'visible' } : undefined}>
      <MotionPressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        className={`flex-row items-center justify-between rounded-xl border px-4 ${compact ? 'py-3' : 'py-3.5'} ${selected ? 'border-ember bg-ember/5' : 'border-rule bg-paper-lift'}`}
        pressScale={0.985}
      >
        <View className="min-w-0 flex-1 flex-row items-center gap-3">
          <View className={`h-4 w-4 items-center justify-center rounded-full border-2 ${selected ? 'border-ember' : 'border-rule'}`}>
            {selected && <View className="h-2 w-2 rounded-full bg-ember" />}
          </View>
          <View className="min-w-0 flex-1">
            <Text className={`${compact ? 'text-sm' : 'text-[14.5px]'} font-bold ${selected ? 'text-ink' : 'text-ink-mute'}`}>{plan.label}</Text>
            <Text className={`${compact ? 'text-xs' : 'text-[13px]'} mt-0.5 leading-4 text-ink-mute`}>{plan.billing}</Text>
          </View>
        </View>
        <View className="ml-3 items-end">
          <View className="flex-row items-baseline gap-0.5">
            <Text
              className={selected ? 'text-ink' : 'text-ink-mute'}
              style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: compact ? 22 : 25, lineHeight: compact ? 26 : 29, fontVariant: ['tabular-nums'] }}
            >
              {plan.primaryPrice}
            </Text>
            <Text className="text-xs text-ink-faint">{plan.primaryCadence}</Text>
          </View>
        </View>
      </MotionPressable>
      {plan.badge && (
        <View style={{ position: 'absolute', top: 0, right: 26, zIndex: 1, transform: [{ translateY: -7 }] }}>
          <View className="rounded-full border border-sage/60 bg-paper px-2.5 py-0.5">
            <Text className="text-[10px] font-medium tracking-wide text-sage" numberOfLines={1}>{plan.badge}</Text>
          </View>
        </View>
      )}
    </View>
  );
}

function TrustRow({ selectedPlan }: { selectedPlan: PaywallPlan }) {
  const plan = PAYWALL_PLAN_OPTIONS[selectedPlan];
  return (
    <View className="mb-2 items-center gap-1">
      <View className="flex-row items-center justify-center gap-1.5">
        <ShieldCheck size={14} color={SAGE} strokeWidth={2} />
        <Text className="text-[12px] font-bold text-ink-mute">No commitment · cancel anytime</Text>
      </View>
      <Text className="text-[11px] text-ink-faint">{plan.label.replace(' plan', '')} selected</Text>
    </View>
  );
}

export function FooterLinks({
  onRestorePurchases,
}: {
  onRestorePurchases?: () => void;
}) {
  return (
    <View className="mt-1 flex-row items-center justify-center gap-2">
      <MotionPressable accessibilityRole="button" onPress={onRestorePurchases} hitSlop={8}>
        <Text className="text-[10px] font-semibold text-ink-faint">Restore purchases</Text>
      </MotionPressable>
      <View className="h-1 w-1 rounded-full bg-rule" />
      <MotionPressable accessibilityRole="link" onPress={() => Linking.openURL('https://tempo.app/terms')} hitSlop={8}>
        <Text className="text-[10px] font-semibold text-ink-faint">Terms</Text>
      </MotionPressable>
      <View className="h-1 w-1 rounded-full bg-rule" />
      <MotionPressable accessibilityRole="link" onPress={() => Linking.openURL('https://tempo.app/privacy')} hitSlop={8}>
        <Text className="text-[10px] font-semibold text-ink-faint">Privacy</Text>
      </MotionPressable>
    </View>
  );
}

export function PaywallContinueButton({ label = 'Continue', onPress }: { label?: string; onPress: () => void }) {
  const reduceMotion = useReducedMotionPreference();
  const opacity = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) { opacity.value = 1; return; }
    opacity.value = withDelay(PAYWALL_CONTINUE_DELAY_MS, withTiming(1, { duration: motion.duration.standard, easing: Easing.out(Easing.cubic) }));
  }, [opacity, reduceMotion]);

  const entranceStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View style={[{ borderRadius: 8, backgroundColor: '#a33028', overflow: 'hidden', minHeight: 60 }, entranceStyle]}>
      <MotionPressable
        accessibilityRole="button"
        onPress={onPress}
        pressScale={0.985}
        style={{ flex: 1, minHeight: 60, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 16 }}
      >
        <Text className="text-center text-[17px] font-bold text-paper" numberOfLines={1}>{label}</Text>
        <View style={{ position: 'absolute', right: 20, height: 32, width: 32, alignItems: 'center', justifyContent: 'center' }}>
          <ChevronRight size={23} color="#f7f4f0" strokeWidth={2.7} />
        </View>
      </MotionPressable>
    </Animated.View>
  );
}

/**
 * The full paywall UI — header, preview, features, plan selection, CTA, footer.
 * Used in both onboarding (inline scroll) and mid-app (full-screen modal).
 */
export function PaywallView({
  archetypeLabel = null,
  selectedPlan,
  onSelectPlan,
  onContinue,
  onClose,
  onViewAllPlans,
  continueLabel = 'Start 7-day free trial',
}: {
  archetypeLabel?: FocusArchetypeLabel | null;
  selectedPlan: PaywallPlan;
  onSelectPlan: (plan: PaywallPlan) => void;
  onContinue: () => void;
  onClose: () => void;
  onViewAllPlans?: () => void;
  continueLabel?: string;
}) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotionPreference();
  const compact = height < 820;
  const planCompact = compact;
  const [showWeeklyPlan, setShowWeeklyPlan] = useState(false);
  const showAllPlans = showWeeklyPlan || selectedPlan === 'weekly';
  const visiblePlans: PaywallPlan[] = showAllPlans ? ['annual', 'monthly', 'weekly'] : ['annual', 'monthly'];

  const headlineMain = archetypeLabel ? `You're a ${archetypeLabel}.` : `Train the return.`;
  const headlineSub = archetypeLabel
    ? `Premium reveals when you escape, when you return, and when you focus best.`
    : `Premium shows what breaks your focus and what brings you back.`;

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20), paddingHorizontal: 20, paddingTop: 8 }}
      keyboardShouldPersistTaps="handled"
    >
      {/* Header — logo + close */}
      <View className={`${compact ? 'mb-3' : 'mb-4'} flex-row items-center justify-between`}>
        <View className="flex-row items-center">
          <View
            className="items-center justify-center"
            style={{ width: compact ? 64 : 76, height: compact ? 64 : 76, marginLeft: -7, marginRight: -2 }}
          >
            <TempoLogo size={compact ? 34 : 40} />
          </View>
          <View className="flex-row items-baseline gap-2">
            <Text
              className="text-ink"
              style={{ fontFamily: DISPLAY_FONT, fontWeight: '500', fontSize: compact ? 22 : 26, lineHeight: compact ? 26 : 30, paddingBottom: 1 }}
            >
              Tempo
            </Text>
            <View className="rounded-full border border-ember/70 px-2 py-0.5">
              <Text className="text-[10px] font-bold uppercase tracking-widest text-ember">Premium</Text>
            </View>
          </View>
        </View>
        <MotionPressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={12}
          className={`${compact ? 'h-9 w-9' : 'h-10 w-10'} items-center justify-center rounded-full bg-paper-lift`}
          pressScale={0.96}
        >
          <X size={18} color="#867f78" strokeWidth={2} />
        </MotionPressable>
      </View>

      {/* Headline + trial badge */}
      <View className={compact ? 'mb-3' : 'mb-4'}>
        <Text
          className="text-ink"
          style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: compact ? 24 : 30, lineHeight: compact ? 29 : 36, paddingBottom: 2 }}
        >
          {headlineMain}
        </Text>
        <Text className="mt-1 text-ink-mute" style={{ fontSize: compact ? 15 : 16, lineHeight: compact ? 21 : 23 }}>
          {headlineSub}
        </Text>
        <View className={`${compact ? 'mt-2.5' : 'mt-3'} flex-row items-center gap-2 rounded-xl border border-sage/25 bg-sage/8 px-4 py-2.5`}>
          <ShieldCheck size={15} color={SAGE} strokeWidth={2} />
          <Text className="text-[13px] font-bold text-sage">{PAYWALL_TRIAL.trialDays}-day free trial</Text>
          <Text className="ml-auto text-[12px] font-semibold text-ink-mute">No charge today</Text>
        </View>
      </View>

      <View className={compact ? 'mb-4' : 'mb-5'}>
        <PremiumAnalyticsPreview compact />
      </View>

      {/* What you unlock */}
      <View>
        <Text className={`${compact ? 'mb-2.5' : 'mb-3'} text-[10px] font-bold uppercase tracking-widest text-ink-faint`}>
          What you unlock
        </Text>
        <View>
          {PAYWALL_FEATURES.map((feature, index) => (
            <PaywallFeature
              key={feature.label}
              compact={compact}
              showDivider={index === 0}
              {...feature}
            />
          ))}
        </View>
      </View>

      {/* Plan selection */}
      <View className={`${planCompact ? 'mt-2.5 gap-2' : 'mt-3.5 gap-2.5'}`}>
        {visiblePlans.map((planId, index) => (
          <PaywallEntrance key={planId} index={index} reduceMotion={reduceMotion}>
            <PlanRow
              plan={PAYWALL_PLAN_OPTIONS[planId]}
              selected={selectedPlan === planId}
              onPress={() => onSelectPlan(planId)}
              compact={planCompact}
            />
          </PaywallEntrance>
        ))}
        {!showAllPlans && (
          <MotionPressable
            onPress={() => { setShowWeeklyPlan(true); onViewAllPlans?.(); }}
            accessibilityRole="button"
            accessibilityLabel="View all plans"
            className={`${compact ? 'min-h-10 py-2' : 'min-h-11 py-2.5'} flex-row items-center justify-center gap-1.5 rounded-xl border border-rule bg-paper-lift px-3`}
            pressScale={0.985}
          >
            <Text className={`${compact ? 'text-[13px]' : 'text-sm'} font-bold text-ink-mute`}>View all plans</Text>
            <ChevronDown size={14} color="#6a635d" strokeWidth={2.2} />
          </MotionPressable>
        )}
      </View>

      {/* CTA + trust + footer */}
      <View className="mt-4">
        <TrustRow selectedPlan={selectedPlan} />
        <PaywallContinueButton label={continueLabel} onPress={onContinue} />
        <Text className="mt-2 text-center text-[11px] leading-4 text-ink-faint">
          {PAYWALL_PLAN_OPTIONS[selectedPlan].finePrint}. Subscriptions are not live yet.
        </Text>
        <FooterLinks />
      </View>
    </ScrollView>
  );
}
