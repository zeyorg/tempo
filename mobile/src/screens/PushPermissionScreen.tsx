import React, { useState } from 'react';
import { Alert, Platform, Text, View } from 'react-native';
import { Bell } from 'lucide-react-native';
import { AppText, Button, Screen } from '../components';
import { MotionPressable } from '../shared/components/MotionPressable';
import { DISPLAY_FONT_BOLD } from '../shared/lib/fonts';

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
}: {
  onDone: (didRequest: boolean, granted?: boolean) => void;
}) {
  const [requesting, setRequesting] = useState(false);

  const handleRequest = async () => {
    if (requesting) return;
    setRequesting(true);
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
        <View className="flex-1 items-center justify-center">
          <View className="mb-8 h-24 w-24 items-center justify-center rounded-[28px] border border-ember/25 bg-ember/10">
            <Bell size={48} color="#a33028" strokeWidth={1.9} />
          </View>

          <Text
            className="text-center text-ink"
            style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 36, lineHeight: 41 }}
          >
            Train with reminders.
          </Text>

          <AppText className="mt-5 max-w-[312px] text-center text-base leading-6 text-ink-mute">
            Tempo can remind you when it's time to start a rep - so training happens on your schedule, not whenever you remember.
          </AppText>
        </View>

        <View className="pb-2">
          <Button onPress={handleRequest} disabled={requesting} className="w-full">
            Set my schedule
          </Button>
          <MotionPressable
            onPress={() => onDone(false)}
            accessibilityRole="button"
            className="mt-4 min-h-12 items-center justify-center rounded-lg px-4 py-3"
          >
            <Text className="text-sm font-bold text-ink-mute">Not now</Text>
          </MotionPressable>
        </View>
      </View>
    </Screen>
  );
}
