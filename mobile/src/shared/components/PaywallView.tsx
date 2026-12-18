import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChevronDown, ChevronRight, RotateCcw, ShieldCheck, Target, X, type LucideIcon } from 'lucide-react-native';
import { MotionPressable } from './MotionPressable';
import { PremiumAnalyticsPreview } from './PremiumAnalyticsPreview';
import { TempoLogo } from './TempoLogo';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD, TYPE_STYLES } from '../lib/fonts';
import { motion, useReducedMotionPreference } from '../lib/motion';
import {
  PaywallPlan,
  PaywallPlanOption,
  PAYWALL_PLAN_OPTIONS,
  PAYWALL_TRIAL,
  getPlanFinePrint,
  getPaywallPresentationCopy,
} from '../constants/paywall';
import {
  PREMIUM_GATE_FEATURE_GROUPS,
  PREMIUM_GATE_HEADLINE,
  PREMIUM_GATE_SUBHEAD,
} from '../constants/premiumGate';
import { FocusArchetypeLabel } from '../types';
import { COLORS } from '../lib/colors';
import { getRevenueCatStatusCopy, type RevenueCatOperationState, type RevenueCatPlanDetails, type RevenueCatResult } from '../../modules/revenueCat';

const SAGE = '#5c8567';
const CLAY = '#a37a4f';
const PAYWALL_ENTRANCE_STAGGER_MS = 80;
const PAYWALL_CONTINUE_DELAY_MS = 260;

const PAYWALL_FEATURE_ICON_META = {
  'Return trends': { icon: RotateCcw, iconColor: SAGE },
  'Urge patterns': { icon: Target, iconColor: CLAY },
} as const satisfies Record<(typeof PREMIUM_GATE_FEATURE_GROUPS)[number]['title'], { icon: LucideIcon; iconColor: string }>;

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

function PaywallFeature({ icon: Icon, iconColor, label, detail, compact }: {
  icon: LucideIcon; iconColor: string; label: string; detail: string; compact: boolean;
}) {
  return (
    <View className="flex-row items-start gap-3">
      <View className={`${compact ? 'h-8 w-8' : 'h-9 w-9'} items-center justify-center rounded-xl`} style={{ backgroundColor: `${iconColor}12` }}>
        <Icon size={compact ? 15 : 17} color={iconColor} strokeWidth={1.9} />
      </View>
      <View className="min-w-0 flex-1">
        <Text className="text-sm font-bold text-ink">{label}</Text>
        <Text className="mt-0.5 text-xs leading-4 text-ink-mute">{detail}</Text>
      </View>
    </View>
  );
}

function PlanRow({ plan, selected, onPress, compact, stacked }: { plan: PaywallPlanOption; selected: boolean; onPress: () => void; compact: boolean; stacked: boolean }) {
  return (
    <View style={plan.badge ? { marginTop: 10, overflow: 'visible' } : undefined}>
      <MotionPressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        className={`${stacked ? 'items-stretch' : 'flex-row items-center justify-between'} rounded-xl border px-4 ${compact ? 'py-3.5' : 'py-4'} ${selected ? 'border-ember bg-ember/5' : 'border-rule bg-paper-lift'}`}
      >
        <View className={`min-w-0 ${stacked ? '' : 'flex-1'} flex-row items-center gap-3`}>
          <View className={`h-4 w-4 items-center justify-center rounded-full border-2 ${selected ? 'border-ember' : 'border-rule'}`}>
            {selected && <View className="h-2 w-2 rounded-full bg-ember" />}
          </View>
          <View className="min-w-0 flex-1">
            <Text className={`text-sm font-bold ${selected ? 'text-ink' : 'text-ink-mute'}`}>{plan.label}</Text>
            <Text className="mt-0.5 text-sm text-ink-mute">{plan.billing}</Text>
          </View>
        </View>
        <View className={stacked ? 'ml-7 mt-2 items-start' : 'ml-3 items-end'}>
          <View className="flex-row items-baseline gap-0.5">
            <Text
              className={selected ? 'text-ink' : 'text-ink-mute'}
              style={{ fontFamily: DISPLAY_FONT_BOLD, ...(compact ? TYPE_STYLES.body24 : TYPE_STYLES.body24Loose), fontVariant: ['tabular-nums'] }}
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
            <Text maxFontSizeMultiplier={1.3} className="text-xs font-medium tracking-wide text-sage-deep" numberOfLines={1}>{plan.badge}</Text>
          </View>
        </View>
      )}
    </View>
  );
}

export function FooterLinks({
  onRestorePurchases,
  billingStatus,
}: {
  onRestorePurchases?: () => void | Promise<RevenueCatResult | void>;
  billingStatus?: RevenueCatOperationState;
}) {
  const restoring = billingStatus?.status === 'restoring';
  return (
    <View className="mt-1 flex-row flex-wrap items-center justify-center gap-2">
      {onRestorePurchases && (
        <>
          <MotionPressable accessibilityRole="button" accessibilityState={{ busy: restoring }} disabled={restoring} onPress={onRestorePurchases} hitSlop={8} className="min-h-11 justify-center">
            <Text className="text-xs font-semibold text-ink-faint">{restoring ? 'Restoring…' : 'Restore purchases'}</Text>
          </MotionPressable>
          <View className="h-1 w-1 rounded-full bg-rule" />
        </>
      )}
      <MotionPressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync('https://focustempo.app/terms.html')} hitSlop={8} className="min-h-11 justify-center">
        <Text className="text-xs font-semibold text-ink-faint">Terms</Text>
      </MotionPressable>
      <View className="h-1 w-1 rounded-full bg-rule" />
      <MotionPressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync('https://focustempo.app/privacy.html')} hitSlop={8} className="min-h-11 justify-center">
        <Text className="text-xs font-semibold text-ink-faint">Privacy</Text>
      </MotionPressable>
    </View>
  );
}

export function PaywallContinueButton({ label = 'Continue', onPress, disabled = false, busy = false, purchase = false }: { label?: string; onPress: () => void; disabled?: boolean; busy?: boolean; purchase?: boolean }) {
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
        accessibilityState={{ disabled, busy }}
        disabled={disabled}
        onPress={onPress}
        style={{ minHeight: 60, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 16 }}
      >
        <Text maxFontSizeMultiplier={1.5} className={`text-center text-lg ${purchase ? 'font-semibold' : 'font-bold'} text-paper`} style={{ marginHorizontal: 24 }}>{label}</Text>
        <View style={{ position: 'absolute', right: 20, height: 32, width: 32, alignItems: 'center', justifyContent: 'center' }}>
          <ChevronRight size={23} color={COLORS.paper} strokeWidth={2.7} />
        </View>
      </MotionPressable>
    </Animated.View>
  );
}

/**
 * The full paywall UI: header, preview, features, plan selection, purchase bar, footer.
 * Used in both onboarding (inline scroll) and mid-app (full-screen modal).
 *
 * The content scrolls in reference order; the purchase action stays visible.
 */
export function PaywallView({
  selectedPlan,
  onSelectPlan,
  onContinue,
  onClose,
  onViewAllPlans,
  onRestorePurchases,
  billingStatus,
  continueLabel,
  revenueCatPlanDetails,
  includeBottomInset = false,
}: {
  archetypeLabel?: FocusArchetypeLabel | null;
  selectedPlan: PaywallPlan;
  onSelectPlan: (plan: PaywallPlan) => void;
  onContinue: () => void | Promise<unknown>;
  onClose: () => void;
  onViewAllPlans?: () => void;
  onRestorePurchases?: () => void | Promise<RevenueCatResult | void>;
  billingStatus?: RevenueCatOperationState;
  revenueCatPlanDetails?: RevenueCatPlanDetails | null;
  continueLabel?: string;
  includeBottomInset?: boolean;
}) {
  const { height, width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const reduceMotion = useReducedMotionPreference();
  const compact = height < 1000;
  const stackFooter = width < 360 || fontScale > 1.2;
  const [showWeeklyShortcut, setShowWeeklyShortcut] = useState(true);
  const scrollRef = useRef<ScrollView>(null);

  const visiblePlans: PaywallPlan[] = ['annual', 'monthly', 'weekly'];
  const selectedOffer = revenueCatPlanDetails?.[selectedPlan];
  const copy = getPaywallPresentationCopy(
    PAYWALL_TRIAL.trialDays,
    selectedOffer?.trialEligibility ?? 'unknown',
    revenueCatPlanDetails?.weekly?.trialEligibility ?? 'unknown',
  );
  const canPurchase = Boolean(selectedOffer?.localizedPrice);
  const canRetryPrice = revenueCatPlanDetails !== undefined && !selectedOffer?.localizedPrice;

  return (
    <View className="flex-1 bg-paper">
      {/* This scroll view uses inline styles; bypass NativeWind's wrapper so its native ref reaches scrollToEnd. */}
      <ScrollView
        cssInterop={false}
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        style={{ flex: 1, minHeight: 0 }}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8 }}
        keyboardShouldPersistTaps="handled"
        onScroll={event => {
          const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
          if (contentOffset.y > 0 && contentOffset.y + layoutMeasurement.height >= contentSize.height - 24) {
            setShowWeeklyShortcut(false);
          }
        }}
        scrollEventThrottle={16}
      >
      {/* Header: logo + close */}
      <View className={`${compact ? 'mb-2.5' : 'mb-4'} flex-row items-start justify-between`}>
        <View className="min-w-0 flex-1 flex-row flex-wrap items-center">
          <View
            className="items-center justify-center"
            style={{ width: compact ? 56 : 80, height: compact ? 52 : 64, marginLeft: -8, marginRight: 0 }}
          >
            <TempoLogo size={compact ? 34 : 40} />
          </View>
          <View className="max-w-full flex-row flex-wrap items-baseline gap-2">
            <Text
              className="text-ink"
              style={{ fontFamily: DISPLAY_FONT, fontWeight: '500', ...(compact ? TYPE_STYLES.body24 : TYPE_STYLES.body30), paddingBottom: 1 }}
            >
              Tempo
            </Text>
            <View className="rounded-full border border-ember/70 px-2 py-0.5">
              <Text maxFontSizeMultiplier={1.3} className="text-xs font-bold uppercase tracking-widest text-ember">Premium</Text>
            </View>
          </View>
        </View>
        <MotionPressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={12}
          className="h-11 w-11 shrink-0 items-center justify-center rounded-full bg-paper-lift"
        >
          <X size={18} color={COLORS.inkSoft} strokeWidth={2} />
        </MotionPressable>
      </View>

      {/* Headline + trial badge */}
      <View className={compact ? 'mb-2.5' : 'mb-4'}>
        <Text
          className="text-ink"
          style={{ fontFamily: DISPLAY_FONT_BOLD, ...(compact ? TYPE_STYLES.body24Loose : TYPE_STYLES.body30Tall), paddingBottom: 2 }}
        >
          {PREMIUM_GATE_HEADLINE}
        </Text>
        <Text className="mt-1 text-ink-mute" style={{ fontSize: compact ? 15 : 16, lineHeight: compact ? 21 : 23 }}>
          {PREMIUM_GATE_SUBHEAD}
        </Text>
        {selectedOffer?.trialEligible && (
          <View className={`${compact ? 'mt-1.5' : 'mt-2'} flex-row items-center gap-2 rounded-xl border border-sage/25 bg-sage/8 px-3 py-1`}>
            <ShieldCheck size={15} color={SAGE} strokeWidth={2} />
            <Text maxFontSizeMultiplier={1.3} className="text-xs font-bold text-sage-deep">{copy.trialBadge}</Text>
            <Text maxFontSizeMultiplier={1.3} className="ml-auto text-xs font-semibold text-ink-mute">No charge today</Text>
          </View>
        )}
      </View>

        <View className="mt-0.5">
          <PremiumAnalyticsPreview compact />
        </View>

        {/* What you unlock */}
        <View className={compact ? 'mt-3.5' : 'mt-5'}>
          <Text className="mb-2.5 text-xs font-bold uppercase tracking-widest text-ink-faint">
            Premium includes
          </Text>
          <View className={compact ? 'gap-2.5' : 'gap-4'}>
            {PREMIUM_GATE_FEATURE_GROUPS.map(feature => {
              const meta = PAYWALL_FEATURE_ICON_META[feature.title];
              return <PaywallFeature key={feature.title} compact={compact} icon={meta.icon} iconColor={meta.iconColor} label={feature.title} detail={feature.detail} />;
            })}
          </View>
        </View>

        {/* Plan selection */}
        <View className={compact ? 'mt-3.5 gap-2' : 'mt-5 gap-3'}>
        {visiblePlans.map((planId, index) => (
          <PaywallEntrance key={planId} index={index} reduceMotion={reduceMotion}>
            <PlanRow
              plan={{
                ...PAYWALL_PLAN_OPTIONS[planId],
                primaryPrice: revenueCatPlanDetails?.[planId]?.localizedPrice ?? '—',
                billing: revenueCatPlanDetails?.[planId]
                  ? PAYWALL_PLAN_OPTIONS[planId].billing
                  : revenueCatPlanDetails === undefined ? 'Loading App Store price…' : 'App Store price unavailable',
              }}
              selected={selectedPlan === planId}
              onPress={() => onSelectPlan(planId)}
              compact={compact}
              stacked={fontScale > 1.3}
            />
          </PaywallEntrance>
        ))}
        </View>

      <FooterLinks onRestorePurchases={onRestorePurchases} billingStatus={billingStatus} />
      </ScrollView>

      <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: includeBottomInset ? Math.max(insets.bottom, 12) : 12, backgroundColor: COLORS.paper, borderTopWidth: 1, borderTopColor: COLORS.rule }}>
        <View style={stackFooter ? { alignItems: 'stretch' } : { flexDirection: 'row', alignItems: 'center' }}>
        <ScrollView style={{ maxHeight: Math.max(40, height * 0.22), flexGrow: 1, flexShrink: 1 }} nestedScrollEnabled>
        <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3} className="mb-2 text-center text-xs leading-4 text-ink-mute">
          {PAYWALL_PLAN_OPTIONS[selectedPlan].label}: {getPlanFinePrint(selectedPlan, selectedOffer?.localizedPrice, selectedOffer?.trialEligibility ?? 'unknown')}.
        </Text>
        {billingStatus && (
          <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3} className="mb-2 text-center text-xs leading-4 text-ink-mute">
            {getRevenueCatStatusCopy(billingStatus.status, billingStatus.message)}
          </Text>
        )}
        </ScrollView>
        {showWeeklyShortcut && selectedPlan !== 'weekly' && (
          <MotionPressable
            onPress={() => {
              onViewAllPlans?.();
              scrollRef.current?.scrollToEnd({ animated: !reduceMotion });
            }}
            accessibilityRole="button"
            accessibilityLabel="See weekly plan"
            style={{ minHeight: 44, justifyContent: 'center', marginLeft: stackFooter ? 0 : 8 }}
          >
            <View className="flex-row items-center gap-1">
              <Text maxFontSizeMultiplier={1.5} className="text-xs font-semibold text-ink-mute">See weekly plan</Text>
              <ChevronDown size={13} color={COLORS.inkSoft} strokeWidth={2.2} />
            </View>
          </MotionPressable>
        )}
        </View>
        <PaywallContinueButton
          purchase
          label={billingStatus?.status === 'refreshing_prices' ? 'Checking price…' : billingStatus?.status === 'purchasing'
            ? 'Starting purchase…'
            : billingStatus?.status === 'pending' ? 'Awaiting approval…' : canRetryPrice ? 'Retry price' : continueLabel ?? copy.ctaLabel}
          disabled={(!canPurchase && !canRetryPrice) || billingStatus?.status === 'purchasing' || billingStatus?.status === 'refreshing_prices' || billingStatus?.status === 'restoring' || billingStatus?.status === 'pending'}
          busy={billingStatus?.status === 'purchasing' || billingStatus?.status === 'refreshing_prices' || billingStatus?.status === 'restoring'}
          onPress={onContinue}
        />
      </View>
    </View>
  );
}
