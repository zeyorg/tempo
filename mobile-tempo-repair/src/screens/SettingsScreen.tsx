import React, { useEffect, useState } from 'react';
import { Alert, Platform, Share, Text, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Bell, CalendarDays, Download, Plus, Route as RouteIcon, Target, Trash2, Volume2 } from 'lucide-react-native';
import { AppText, Button, Card, Screen, StatLabel } from '../components';
import { ESCAPE_ROUTES } from '../shared/constants/session';
import { getFrictionActionsForRoute } from '../shared/constants/friction';
import { EscapeRoute, ScheduledRep, UserPreferences, UserState } from '../shared/types';
import { createId } from '../id';
import { MotionPressable } from '../shared/components/MotionPressable';
import { motion, useReducedMotionPreference } from '../shared/lib/motion';
import { DISPLAY_FONT } from '../shared/lib/fonts';

const FOCUS_AREAS = ['Coding Sprint', 'Exam Prep', 'Writing Push', 'Language Learning', 'General Focus', 'Hard Work'];
const DAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function Pill<T extends string>({
  value,
  active,
  onPress,
}: {
  value: T;
  active: boolean;
  onPress: (value: T) => void;
}) {
  const box = active ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift';
  const text = active ? 'text-ember' : 'text-ink-mute';
  return (
    <MotionPressable onPress={() => onPress(value)} accessibilityRole="button" accessibilityState={{ selected: active }} className={'rounded-lg border px-3 py-2 ' + box}>
      <Text className={'text-sm font-semibold ' + text}>{value}</Text>
    </MotionPressable>
  );
}

function Toggle({ value, onChange, label, description }: { value: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  const reduceMotion = useReducedMotionPreference();
  const progress = useSharedValue(value ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(value ? 1 : 0, {
      duration: reduceMotion ? motion.duration.instant : motion.duration.fast,
      easing: motion.easing.out,
    });
  }, [progress, reduceMotion, value]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], ['#d1cabf', '#5c8567']),
  }));
  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * 20 }],
  }));

  return (
    <MotionPressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      className="flex-row items-center justify-between py-3"
    >
      <View className="flex-1 pr-4">
        <Text className="text-sm font-semibold text-ink">{label}</Text>
        {description && <Text className="mt-0.5 text-xs leading-5 text-ink-mute">{description}</Text>}
      </View>
      <Animated.View
        style={[
          {
            height: 28,
            width: 48,
            borderRadius: 999,
            padding: 2,
          },
          trackStyle,
        ]}
      >
        <Animated.View
          style={[
            {
              height: 24,
              width: 24,
              borderRadius: 999,
              backgroundColor: '#f7f4f0',
            },
            thumbStyle,
          ]}
        />
      </Animated.View>
    </MotionPressable>
  );
}

export function SettingsView({
  userState,
  onUpdateGoal,
  onUpdatePreferences,
  onExportData,
  onClearData,
}: {
  userState: UserState;
  onUpdateGoal: (goal: string) => void;
  onUpdatePreferences: (next: UserPreferences) => void;
  onExportData: () => void;
  onClearData: () => void;
}) {
  const prefs = userState.preferences || {};
  const [draft, setDraft] = useState<ScheduledRep>({
    id: '',
    hour: 9,
    minute: 0,
    daysOfWeek: [1, 2, 3, 4, 5],
    durationMinutes: 25,
    label: '',
    enabled: true,
  });
  const [showAdd, setShowAdd] = useState(false);

  const scheduledReps = prefs.scheduledReps || [];
  const defaultFriction = getFrictionActionsForRoute(prefs.defaultEscapeRoute).slice(0, 3);

  const updatePref = (patch: Partial<UserPreferences>) => onUpdatePreferences({ ...prefs, ...patch });

  // Unset training days = every day trains; show that as all-selected.
  const trainingDays = prefs.trainingDays && prefs.trainingDays.length > 0 ? prefs.trainingDays : [0, 1, 2, 3, 4, 5, 6];
  const trainingDaysLabel = trainingDays.length === 7
    ? 'Every day'
    : trainingDays.length === 5 && trainingDays.every(d => d >= 1 && d <= 5)
      ? 'Weekdays'
      : trainingDays.map(d => DAY_LABELS[d]).join(' · ');

  const toggleTrainingDay = (day: number) => {
    const next = trainingDays.includes(day)
      ? trainingDays.filter(d => d !== day)
      : [...trainingDays, day].sort((a, b) => a - b);
    updatePref({ trainingDays: next });
  };

  const toggleDay = (day: number) => {
    setDraft(prev => ({
      ...prev,
      daysOfWeek: prev.daysOfWeek.includes(day)
        ? prev.daysOfWeek.filter(d => d !== day)
        : [...prev.daysOfWeek, day].sort((a, b) => a - b),
    }));
  };

  const adjustTime = (hourDelta: number, minuteDelta: number) => {
    setDraft(prev => {
      let m = prev.minute + minuteDelta;
      let h = prev.hour + hourDelta;
      if (m >= 60) { h += 1; m -= 60; }
      if (m < 0) { h -= 1; m += 60; }
      h = ((h % 24) + 24) % 24;
      return { ...prev, hour: h, minute: m };
    });
  };

  const addRep = () => {
    if (draft.daysOfWeek.length === 0) {
      Alert.alert('Pick at least one day', 'A schedule needs a day to fire on.');
      return;
    }
    const next: ScheduledRep = { ...draft, id: createId() };
    updatePref({ scheduledReps: [...scheduledReps, next] });
    setShowAdd(false);
    setDraft({ id: '', hour: 9, minute: 0, daysOfWeek: [1, 2, 3, 4, 5], durationMinutes: 25, label: '', enabled: true });
  };

  const removeRep = (id: string) => {
    updatePref({ scheduledReps: scheduledReps.filter(r => r.id !== id) });
  };

  const toggleRepEnabled = (id: string) => {
    updatePref({
      scheduledReps: scheduledReps.map(r => (r.id === id ? { ...r, enabled: !r.enabled } : r)),
    });
  };

  return (
    <Screen>
      <View className="mb-5">
        <Text className="text-3xl font-semibold text-ink">How you train</Text>
        <AppText className="text-ink-mute">Tune Tempo to fit your actual day.</AppText>
      </View>

      <StatLabel>Training setup</StatLabel>
      <Card className="mb-5">
        <Text className="mb-3 text-sm font-semibold text-ink">Preferred rep length</Text>
        <View className="mb-4 flex-row flex-wrap gap-2">
          {[5, 10, 15, 25, 45].map(item => (
            <Pill
              key={item}
              value={`${item}m`}
              active={prefs.preferredRepLength === item}
              onPress={() => updatePref({ preferredRepLength: item })}
            />
          ))}
        </View>
        <Text className="mb-2 text-sm font-semibold text-ink">Default friction checklist</Text>
        {defaultFriction.length === 0 ? (
          <Text className="text-xs leading-5 text-ink-mute">Pick a default escape route below to preview its protection actions.</Text>
        ) : (
          defaultFriction.map(action => (
            <Text key={action.id} className="text-xs leading-5 text-ink-mute">- {action.label}</Text>
          ))
        )}
      </Card>

      <StatLabel>Focus area</StatLabel>
      <Card className="mb-5">
        <View className="mb-3 flex-row items-center gap-3">
          <View className="h-9 w-9 items-center justify-center rounded-lg border border-rule bg-paper">
            <Target size={16} color="#c75a2c" />
          </View>
          <Text className="text-sm font-semibold text-ink">{userState.trainingGoal || 'Not set'}</Text>
        </View>
        <View className="flex-row flex-wrap gap-2">
          {FOCUS_AREAS.map(item => (
            <Pill key={item} value={item} active={userState.trainingGoal === item} onPress={onUpdateGoal} />
          ))}
        </View>
      </Card>

      <StatLabel>Training days</StatLabel>
      <Card className="mb-5">
        <View className="mb-3 flex-row items-center gap-3">
          <View className="h-9 w-9 items-center justify-center rounded-lg border border-rule bg-paper">
            <CalendarDays size={16} color="#5c8567" />
          </View>
          <View className="flex-1">
            <Text className="text-sm font-semibold text-ink">{trainingDaysLabel}</Text>
            <Text className="mt-0.5 text-xs text-ink-mute">Rest days never break your streak. Recovery is part of training.</Text>
          </View>
        </View>
        <View className="flex-row gap-1.5">
          {DAY_LABELS.map((label, day) => {
            const active = trainingDays.includes(day);
            return (
              <MotionPressable
                key={day}
                onPress={() => toggleTrainingDay(day)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                className={'flex-1 items-center rounded-lg border py-2 ' + (active ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift')}
              >
                <Text className={'text-xs font-bold ' + (active ? 'text-ember' : 'text-ink-faint')}>{label}</Text>
              </MotionPressable>
            );
          })}
        </View>
      </Card>

      <StatLabel>Default escape route</StatLabel>
      <Card className="mb-5">
        <View className="mb-3 flex-row items-center gap-3">
          <View className="h-9 w-9 items-center justify-center rounded-lg border border-rule bg-paper">
            <RouteIcon size={16} color="#b04a2a" />
          </View>
          <Text className="text-sm font-semibold text-ink">
            {prefs.defaultEscapeRoute && prefs.defaultEscapeRoute !== 'None' ? prefs.defaultEscapeRoute : 'Not set'}
          </Text>
        </View>
        <View className="flex-row flex-wrap gap-2">
          {ESCAPE_ROUTES.filter(item => item !== 'None').map(item => (
            <Pill
              key={item}
              value={item as EscapeRoute}
              active={prefs.defaultEscapeRoute === item}
              onPress={r => updatePref({ defaultEscapeRoute: r })}
            />
          ))}
        </View>
      </Card>

      <StatLabel>Feedback</StatLabel>
      <Card className="mb-5">
        <Toggle
          label="Sound on rep complete"
          description="A soft chime when the timer hits zero."
          value={prefs.soundEnabled !== false}
          onChange={v => updatePref({ soundEnabled: v })}
        />
        <View className="h-px bg-rule" />
        <Toggle
          label="Notifications"
          description="Daily nudges + scheduled reps. Mobile only."
          value={prefs.notificationsEnabled === true}
          onChange={v => updatePref({ notificationsEnabled: v, notificationsAsked: true })}
        />
      </Card>

      <StatLabel>Scheduled reps</StatLabel>
      <Card className="mb-3">
        {scheduledReps.length === 0 && (
          <Text className="mb-3 text-sm text-ink-mute">No reminders yet. Add one to nudge yourself at the same time each day.</Text>
        )}
        {scheduledReps.map((rep, idx) => {
          const hour12 = rep.hour % 12 === 0 ? 12 : rep.hour % 12;
          const ampm = rep.hour < 12 ? 'AM' : 'PM';
          const days = rep.daysOfWeek.length === 7
            ? 'Every day'
            : rep.daysOfWeek.length === 5 && rep.daysOfWeek.every(d => d >= 1 && d <= 5)
              ? 'Weekdays'
              : rep.daysOfWeek.map(d => DAY_LABELS[d]).join(' · ');
          return (
            <View key={rep.id} className={`py-3 ${idx === scheduledReps.length - 1 ? '' : 'border-b border-rule'}`}>
              <View className="flex-row items-center justify-between">
                <Text className="text-base font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>
                  {hour12}:{String(rep.minute).padStart(2, '0')} {ampm}
                </Text>
                <View className="flex-row items-center gap-3">
                  <MotionPressable onPress={() => toggleRepEnabled(rep.id)} accessibilityRole="switch" accessibilityState={{ checked: rep.enabled }}>
                    <View className={'h-6 w-10 rounded-full p-0.5 ' + (rep.enabled ? 'bg-sage' : 'bg-rule')}>
                      <View className={'h-5 w-5 rounded-full bg-paper ' + (rep.enabled ? 'self-end' : 'self-start')} />
                    </View>
                  </MotionPressable>
                  <MotionPressable
                    onPress={() => {
                      Alert.alert('Delete reminder?', 'You can always add it back.', [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Delete', style: 'destructive', onPress: () => removeRep(rep.id) },
                      ]);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Delete reminder"
                    className="h-8 w-8 items-center justify-center"
                  >
                    <Trash2 size={16} color="#b04a2a" />
                  </MotionPressable>
                </View>
              </View>
              <Text className="mt-1 text-xs text-ink-mute">
                {rep.label ? `${rep.label} · ` : ''}{rep.durationMinutes}m · {days}
              </Text>
            </View>
          );
        })}
        {showAdd ? (
          <View className="mt-3 rounded-xl border border-rule bg-paper p-3">
            <StatLabel>Time</StatLabel>
            <View className="mb-4 flex-row items-center justify-center gap-3">
              <MotionPressable
                onPress={() => adjustTime(-1, 0)}
                className="h-10 w-10 items-center justify-center rounded-lg border border-rule bg-paper-lift"
                accessibilityRole="button"
              >
                <Text className="text-lg text-ink">−h</Text>
              </MotionPressable>
              <Text
                className="text-2xl font-bold text-ink"
                style={{ fontFamily: DISPLAY_FONT, fontVariant: ['tabular-nums'], lineHeight: 32, paddingBottom: 4 }}
              >
                {String(draft.hour).padStart(2, '0')}:{String(draft.minute).padStart(2, '0')}
              </Text>
              <MotionPressable
                onPress={() => adjustTime(1, 0)}
                className="h-10 w-10 items-center justify-center rounded-lg border border-rule bg-paper-lift"
                accessibilityRole="button"
              >
                <Text className="text-lg text-ink">+h</Text>
              </MotionPressable>
              <MotionPressable
                onPress={() => adjustTime(0, -5)}
                className="h-10 w-10 items-center justify-center rounded-lg border border-rule bg-paper-lift"
                accessibilityRole="button"
              >
                <Text className="text-lg text-ink">−5</Text>
              </MotionPressable>
              <MotionPressable
                onPress={() => adjustTime(0, 5)}
                className="h-10 w-10 items-center justify-center rounded-lg border border-rule bg-paper-lift"
                accessibilityRole="button"
              >
                <Text className="text-lg text-ink">+5</Text>
              </MotionPressable>
            </View>

            <StatLabel>Days</StatLabel>
            <View className="mb-4 flex-row gap-1.5">
              {DAY_LABELS.map((label, day) => (
                <MotionPressable
                  key={day}
                  onPress={() => toggleDay(day)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: draft.daysOfWeek.includes(day) }}
                  className={
                    'flex-1 items-center rounded-lg border py-2 ' +
                    (draft.daysOfWeek.includes(day) ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift')
                  }
                >
                  <Text className={'text-xs font-bold ' + (draft.daysOfWeek.includes(day) ? 'text-ember' : 'text-ink-mute')}>
                    {label}
                  </Text>
                </MotionPressable>
              ))}
            </View>

            <StatLabel>Duration</StatLabel>
            <View className="mb-4 flex-row flex-wrap gap-2">
              {[10, 15, 25, 45, 60].map(item => (
                <MotionPressable
                  key={item}
                  onPress={() => setDraft(prev => ({ ...prev, durationMinutes: item }))}
                  accessibilityRole="button"
                  accessibilityState={{ selected: draft.durationMinutes === item }}
                  className={
                    'rounded-lg border px-3 py-2 ' +
                    (draft.durationMinutes === item ? 'border-ember bg-ember' : 'border-rule bg-paper-lift')
                  }
                >
                  <Text
                    className={draft.durationMinutes === item ? 'font-semibold text-paper' : 'font-semibold text-ink-mute'}
                    style={{ fontVariant: ['tabular-nums'] }}
                  >
                    {item}m
                  </Text>
                </MotionPressable>
              ))}
            </View>

            <View className="flex-row gap-3">
              <Button variant="teal" onPress={addRep} className="flex-1">Add</Button>
              <Button variant="secondary" onPress={() => setShowAdd(false)} className="flex-1">Cancel</Button>
            </View>
          </View>
        ) : (
          <MotionPressable
            onPress={() => setShowAdd(true)}
            accessibilityRole="button"
            className="mt-3 flex-row items-center justify-center gap-2 rounded-xl border border-dashed border-rule py-3"
          >
            <Plus size={16} color="#2a2521" />
            <Text className="text-sm font-bold text-ink">Add reminder</Text>
          </MotionPressable>
        )}
      </Card>
      {Platform.OS === 'web' && (
        <AppText className="mb-5 px-1 text-[11px] leading-5 text-ink-mute">
          Note: reminders only fire on the iOS/Android app — the web preview is for layout.
        </AppText>
      )}

      <StatLabel>Your data</StatLabel>
      <Card className="mb-5">
        <MotionPressable onPress={onExportData} accessibilityRole="button" className="flex-row items-center justify-between py-3">
          <View className="flex-row items-center gap-3">
            <View className="h-9 w-9 items-center justify-center rounded-lg border border-rule bg-paper">
              <Download size={16} color="#2a2521" />
            </View>
            <View>
              <Text className="text-sm font-semibold text-ink">Export my data</Text>
              <Text className="mt-0.5 text-xs text-ink-mute">All reps, urges, notes — as JSON.</Text>
            </View>
          </View>
        </MotionPressable>
        <View className="h-px bg-rule" />
        <MotionPressable
          onPress={() => {
            Alert.alert(
              'Erase all rep data?',
              'This removes every rep, urge, reflection, and challenge. Onboarding stays in place. This cannot be undone.',
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Erase', style: 'destructive', onPress: onClearData },
              ],
            );
          }}
          accessibilityRole="button"
          className="flex-row items-center gap-3 py-3"
        >
          <View className="h-9 w-9 items-center justify-center rounded-lg border border-rust/40 bg-rust/10">
            <Trash2 size={16} color="#b04a2a" />
          </View>
          <View>
            <Text className="text-sm font-semibold text-rust">Erase rep data</Text>
            <Text className="mt-0.5 text-xs text-ink-mute">Keeps onboarding, drops history.</Text>
          </View>
        </MotionPressable>
      </Card>
    </Screen>
  );
}
