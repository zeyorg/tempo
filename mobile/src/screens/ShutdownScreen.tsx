import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { ArrowLeft, Moon } from 'lucide-react-native';
import { AppText, Button, IconButton, Screen, StatLabel, TextField } from '../components';
import { DISPLAY_FONT } from '../shared/lib/fonts';

export function ShutdownRitual({
  onComplete,
  onCancel,
}: {
  onComplete: (firstTask: string, openLoops: string) => void;
  onCancel: () => void;
}) {
  const [firstTask, setFirstTask] = useState('');
  const [openLoops, setOpenLoops] = useState('');
  const canClose = Boolean(firstTask.trim() || openLoops.trim());

  return (
    <Screen>
      <View className="mb-6 flex-row items-center justify-between">
        <IconButton icon={ArrowLeft} label="Back" onPress={onCancel} />
        <Text className="text-lg font-bold text-ink">Close the day</Text>
        <View className="h-10 w-10" />
      </View>

      <View className="mb-6 rounded-2xl border border-rule bg-paper-lift p-5">
        <View className="mb-4 h-12 w-12 items-center justify-center rounded-xl bg-paper">
          <Moon size={22} color="#6e6863" />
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
      <TextField value={openLoops} onChangeText={setOpenLoops} placeholder="Anything still in your head — dump it here." multiline className="min-h-32" />

      <Button disabled={!canClose} onPress={() => onComplete(firstTask, openLoops)} className="mt-5">
        Close the day
      </Button>
    </Screen>
  );
}
