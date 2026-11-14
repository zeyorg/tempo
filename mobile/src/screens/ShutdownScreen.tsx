import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { ArrowLeft, Moon } from 'lucide-react-native';
import { AppText, Button, IconButton, Screen, StatLabel, TextField } from '../components';
import { DISPLAY_FONT } from '../shared/lib/fonts';
import { COLORS } from '../shared/lib/colors';
import { createShutdownCloseController, ShutdownCloseController } from '../shared/lib/shutdownClose';

export function ShutdownRitual({
  onComplete,
  onCancel,
}: {
  onComplete: (firstTask: string, openLoops: string) => void;
  onCancel: () => void;
}) {
  const [firstTask, setFirstTask] = useState('');
  const [openLoops, setOpenLoops] = useState('');
  const [closed, setClosed] = useState(false);
  const canClose = Boolean(firstTask.trim() || openLoops.trim());

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  const controllerRef = useRef<ShutdownCloseController | null>(null);
  if (controllerRef.current === null) {
    controllerRef.current = createShutdownCloseController({
      schedule: (fn, delayMs) => setTimeout(fn, delayMs),
      cancel: handle => clearTimeout(handle as ReturnType<typeof setTimeout>),
      onClosedChange: setClosed,
      onComplete: (task, loops) => onCompleteRef.current(task, loops),
    });
  }

  useEffect(() => () => controllerRef.current?.dispose(), []);

  const complete = () => {
    controllerRef.current?.close(firstTask, openLoops);
  };

  const requestCancel = () => {
    controllerRef.current?.requestCancel(() => onCancelRef.current());
  };

  return (
    <Screen>
      <View className="mb-6 flex-row items-center justify-between">
        {closed ? (
          <View className="h-10 w-10" />
        ) : (
          <IconButton icon={ArrowLeft} label="Back" onPress={requestCancel} />
        )}
        <Text className="text-lg font-bold text-ink">End of day ritual</Text>
        <View className="h-10 w-10" />
      </View>

      {closed && (
        <View className="mb-4 rounded-lg border border-sage/30 bg-sage/15 px-4 py-3">
          <Text className="text-sm font-bold text-sage-deep">Day closed. See you tomorrow.</Text>
        </View>
      )}

      <View className="mb-5 rounded-2xl border border-rule bg-paper-lift p-3">
        <View className="mb-3 h-10 w-10 items-center justify-center rounded-xl bg-paper">
          <Moon size={22} color={COLORS.inkSoft} />
        </View>
        <Text
          className="text-3xl font-semibold text-ink"
          style={{ fontFamily: DISPLAY_FONT, lineHeight: 36, paddingBottom: 4 }}
        >
          Park tomorrow's first move.
        </Text>
        <AppText className="mt-2 text-sm leading-5 text-ink-mute">
          Write it down so your brain stops carrying it overnight.
        </AppText>
      </View>

      <StatLabel>Tomorrow's first task</StatLabel>
      <TextField value={firstTask} onChangeText={setFirstTask} placeholder="What's the first thing you'll touch?" multiline />

      <StatLabel className="mt-5">Open loops</StatLabel>
      <AppText className="mb-2 text-xs leading-5 text-ink-mute">What stayed open today, and what needs to be parked before sleep?</AppText>
      <TextField value={openLoops} onChangeText={setOpenLoops} placeholder="Anything still in your head - dump it here." multiline />

      <Button disabled={!canClose || closed} onPress={complete} className="mt-5">
        Close the day
      </Button>
    </Screen>
  );
}
