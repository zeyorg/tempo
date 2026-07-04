import React, { useState } from 'react';
import { Alert, Platform, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { ArrowUp, Bell, CalendarDays, RotateCcw } from 'lucide-react-native';
import { AppText, Button, Screen } from '../components';
import { MotionPressable } from '../shared/components/MotionPressable';
import { DISPLAY_FONT_BOLD } from '../shared/lib/fonts';
import { motion, useReducedMotionPreference } from '../shared/lib/motion';

const EMBER = '#a33028';
const PUSH_TIP_DIALOG_DELAY_MS = 400;


type NotificationPermissionResult = {
  granted: boolean;
  status?: string;
  canAskAgain?: boolean;
  alreadyDetermined?: boolean;
  error?: string;
};

async function requestNativeNotificationPermission(): Promise<NotificationPermissionResult | undefined> {
  if (Platform.OS === 'web') return undefined;

  try {
    const Notifications = await import('expo-notifications');
    const before = await Notifications.getPermissionsAsync();
    console.log('[push-permission] before request', before);

    if (before.status !== 'undetermined' || before.canAskAgain === false) {
      return {
        granted: before.status === 'granted' || before.granted === true,
        status: before.status,
        canAskAgain: before.canAskAgain,
        alreadyDetermined: true,
      };
    }

    const after = await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: true,
        allowSound: true,
      },
    });
    console.log('[push-permission] after request', after);
    return {
      granted: after.status === 'granted' || after.granted === true,
      status: after.status,
      canAskAgain: after.canAskAgain,
    };
  } catch (error) {
    console.warn('[push-permission] request failed', error);
    return {
      granted: false,
      error: error instanceof Error ? error.message : 'Unknown notification permission error',
    };
  }
}

export function PushPermissionScreen({
  onDone,
  trainingFrequency,
}: {
  onDone: (didRequest: boolean, granted?: boolean) => void;
  trainingFrequency?: number;
}) {
  const [requesting, setRequesting] = useState(false);
  const reduceMotion = useReducedMotionPreference();

  const tipOpacity = useSharedValue(0);
  const tipTranslateY = useSharedValue(8);

  const tipStyle = useAnimatedStyle(() => ({
    opacity: tipOpacity.value,
    transform: [{ translateY: tipTranslateY.value }],
  }));

  const freqStr = trainingFrequency === 7 ? 'daily' : `${trainingFrequency}× a week`;
  const headline = trainingFrequency
    ? `You set ${freqStr}.\nWe'll hold you to it.`
    : 'Stay on your\ntraining schedule.';

  const repDuration = trainingFrequency === 7 ? '10-min' : '5-min';

  const handleRequest = async () => {
    if (requesting) return;
    setRequesting(true);

    // Animate the "Tap Allow" tip before the OS dialog fires
    tipOpacity.value = withTiming(1, { duration: reduceMotion ? motion.duration.instant : motion.duration.standard, easing: Easing.out(Easing.cubic) });
    tipTranslateY.value = withTiming(0, { duration: reduceMotion ? motion.duration.instant : motion.duration.standard, easing: Easing.out(Easing.cubic) });

    // Small delay so the tip is visible before the OS dialog appears
    await new Promise(resolve => setTimeout(resolve, reduceMotion ? motion.duration.instant : PUSH_TIP_DIALOG_DELAY_MS));

    const result = await requestNativeNotificationPermission();

    if (__DEV__ && result?.alreadyDetermined) {
      Alert.alert(
        'Notification permission already decided',
        `The OS returned "${result.status}". iOS only shows the notification popup once per app install/permission state, and Expo Go uses Expo Go's permission state while testing.`,
        [{ text: 'Continue', onPress: () => onDone(true, result.granted) }],
      );
      return;
    }

    if (__DEV__ && result?.error) {
      Alert.alert(
        'Notification permission could not open',
        result.error,
        [{ text: 'Continue', onPress: () => onDone(true, false) }],
      );
      return;
    }

    onDone(true, result?.granted);
  };

  return (
    <Screen scroll={false}>
      <View className="flex-1 justify-between">
        <View className="pt-8">
          {/* Icon */}
          <View className="mb-8 h-20 w-20 items-center justify-center rounded-[24px] border border-ember/25 bg-ember/10">
            <Bell size={40} color={EMBER} strokeWidth={1.9} />
          </View>

          {/* Headline */}
          <Text
            className="text-ink"
            style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 34, lineHeight: 40, marginBottom: 8 }}
          >
            {headline}
          </Text>

          {/* Benefit bullets */}
          <View className="mt-6 gap-4">
            <BenefitRow icon={Bell} label="Rep reminders" detail="Timed to your training schedule" />
            <BenefitRow icon={CalendarDays} label="Weekly consistency" detail="See your rhythm without daily pressure" />
            <BenefitRow icon={RotateCcw} label="Weekly check-in" detail="Your return rate, every Sunday" />
          </View>

          {/* Mock iOS notification pill */}
          <View className="mt-7 rounded-xl border border-rule bg-paper-lift px-3 py-2.5">
            <View className="mb-1 flex-row items-center gap-2">
              <View className="h-5 w-5 items-center justify-center rounded-md bg-ember/15">
                <Bell size={11} color={EMBER} strokeWidth={2} />
              </View>
              <Text className="text-xs font-bold text-ink">Tempo</Text>
              <Text className="ml-auto text-[10px] text-ink-faint">now</Text>
            </View>
            <Text className="text-sm font-bold text-ink">Time to train</Text>
            <AppText className="mt-0.5 text-xs leading-4 text-ink-mute">
              Your {repDuration} rep is ready to start.
            </AppText>
          </View>
        </View>

        {/* CTAs */}
        <View className="pb-2">
          <Button onPress={handleRequest} disabled={requesting} className="w-full">
            Set my schedule
          </Button>
          {/* Animated "Tap Allow" tip */}
          <Animated.View
            style={[tipStyle, { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 10 }]}
          >
            <ArrowUp size={13} color={EMBER} strokeWidth={2.2} />
            <Text className="text-xs font-bold text-ember">Tap Allow on the next screen</Text>
          </Animated.View>
          <MotionPressable
            onPress={() => onDone(false)}
            accessibilityRole="button"
            className="mt-3 min-h-12 items-center justify-center rounded-lg px-4 py-3"
          >
            <Text className="text-sm font-bold text-ink-mute">Not now</Text>
          </MotionPressable>
        </View>
      </View>
    </Screen>
  );
}

function BenefitRow({
  icon: Icon,
  label,
  detail,
}: {
  icon: typeof Bell;
  label: string;
  detail: string;
}) {
  return (
    <View className="flex-row items-center gap-3">
      <View className="h-8 w-8 items-center justify-center rounded-xl border border-rule bg-paper">
        <Icon size={15} color={EMBER} strokeWidth={1.8} />
      </View>
      <View className="flex-1">
        <Text className="text-sm font-bold text-ink">{label}</Text>
        <AppText className="mt-0.5 text-xs leading-4 text-ink-mute">{detail}</AppText>
      </View>
    </View>
  );
}
