import React, { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { Bell } from 'lucide-react-native';
import { AppText, Button, Screen } from '../components';
import { MotionPressable } from '../shared/components/MotionPressable';
import { DISPLAY_FONT_BOLD } from '../shared/lib/fonts';

async function requestNativeNotificationPermission(): Promise<boolean | undefined> {
  if (Platform.OS === 'web') return undefined;

  try {
    const Notifications = await import('expo-notifications');
    const { status } = await Notifications.requestPermissionsAsync();
    return status === 'granted';
  } catch {
    return false;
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
    const granted = await requestNativeNotificationPermission();
    onDone(true, granted);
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
