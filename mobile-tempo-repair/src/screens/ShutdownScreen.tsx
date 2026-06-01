import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { ArrowLeft, Moon } from 'lucide-react-native';
import { AppText, Button, IconButton, Screen, StatLabel, TextField } from '../components';
import { DISPLAY_FONT } from '../shared/lib/fonts';
import { ESCAPE_ROUTES } from '../shared/constants/session';
import { getFrictionActionsForRoute } from '../shared/constants/friction';
import { EscapeRoute } from '../shared/types';
import { MotionPressable } from '../shared/components/MotionPressable';

export function ShutdownRitual({
  onComplete,
  onCancel,
}: {
  onComplete: (firstTask: string, openLoops: string, route?: EscapeRoute, frictionActionId?: string) => void;
  onCancel: () => void;
}) {
  const [firstTask, setFirstTask] = useState('');
  const [openLoops, setOpenLoops] = useState('');
  const [route, setRoute] = useState<EscapeRoute>('Phone');
  const [frictionActionId, setFrictionActionId] = useState('');
  const canClose = Boolean(firstTask.trim() || openLoops.trim());
  const friction = getFrictionActionsForRoute(route);

  return (
    <Screen>
      <View className="mb-6 flex-row items-center justify-between">
        <IconButton icon={ArrowLeft} label="Back" onPress={onCancel} />
        <Text className="text-lg font-bold text-ink">Tomorrow's first rep</Text>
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
          Set tomorrow's first rep.
        </Text>
        <AppText className="mt-2 text-sm leading-5 text-ink-mute">
          Write it down so your brain stops carrying it overnight.
        </AppText>
      </View>

      <StatLabel>Tomorrow's first task</StatLabel>
      <TextField value={firstTask} onChangeText={setFirstTask} placeholder="What's the first thing you'll touch?" multiline />

      <StatLabel className="mt-5">Likely escape route</StatLabel>
      <View className="mb-4 flex-row flex-wrap gap-2">
        {ESCAPE_ROUTES.filter(item => item !== 'None').map(item => (
          <MotionPressable
            key={item}
            onPress={() => {
              setRoute(item);
              setFrictionActionId('');
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: route === item }}
            className={'rounded-lg border px-3 py-2 ' + (route === item ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift')}
          >
            <Text className={'text-sm font-semibold ' + (route === item ? 'text-ember' : 'text-ink-mute')}>{item}</Text>
          </MotionPressable>
        ))}
      </View>

      <StatLabel>First friction action</StatLabel>
      <View className="mb-2 gap-2">
        {friction.slice(0, 3).map(action => (
          <MotionPressable
            key={action.id}
            onPress={() => setFrictionActionId(action.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: frictionActionId === action.id }}
            className={'rounded-lg border px-3 py-2 ' + (frictionActionId === action.id ? 'border-clay bg-clay/10' : 'border-rule bg-paper-lift')}
          >
            <Text className={'text-sm font-semibold ' + (frictionActionId === action.id ? 'text-clay' : 'text-ink-mute')}>{action.label}</Text>
          </MotionPressable>
        ))}
      </View>

      <StatLabel className="mt-5">Open loops</StatLabel>
      <TextField value={openLoops} onChangeText={setOpenLoops} placeholder="Anything still in your head — dump it here." multiline className="min-h-32" />

      <Button disabled={!canClose} onPress={() => onComplete(firstTask, openLoops, route, frictionActionId || undefined)} className="mt-5">
        Set tomorrow's first rep
      </Button>
    </Screen>
  );
}
