import React, { useEffect, useState } from 'react';
import { Platform, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check } from 'lucide-react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { TextField } from '../../components';
import { DraggableSheet } from './DraggableSheet';
import { MotionPressable } from './MotionPressable';
import { COLORS } from '../lib/colors';
import type { ClockTime } from '../lib/dateTime';
import { isValidReminderTimeInput, parseReminderTime, reminderTimeOrDefault, serializeReminderTime } from '../lib/trainingSchedule';

function clockToDate(time: ClockTime): Date {
  const date = new Date();
  date.setHours(time.hour, time.minute, 0, 0);
  return date;
}

// Morning training reminder time, shared by Settings and Onboarding. Native uses
// a 15-minute spinner; web types a 24-hour time. With allowNone (Onboarding), a
// null value means "no morning reminder" and onSave can return null. Saving never
// requests notification permission; the Notifications toggle owns that.
export function ReminderTimeSheet({
  visible,
  value,
  title = 'Reminder time',
  allowNone = false,
  onCancel,
  onSave,
}: {
  visible: boolean;
  value: string | null | undefined;
  title?: string;
  allowNone?: boolean;
  onCancel: () => void;
  onSave: (time: ClockTime | null) => void;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const compact = height < 760;
  const isWeb = Platform.OS === 'web';
  const [nativeTime, setNativeTime] = useState(() => clockToDate(reminderTimeOrDefault(value ?? undefined)));
  const [webText, setWebText] = useState(() => serializeReminderTime(reminderTimeOrDefault(value ?? undefined)));
  const [noReminder, setNoReminder] = useState(allowNone && value === null);

  useEffect(() => {
    if (!visible) return;
    setNativeTime(clockToDate(reminderTimeOrDefault(value ?? undefined)));
    setWebText(serializeReminderTime(reminderTimeOrDefault(value ?? undefined)));
    setNoReminder(allowNone && value === null);
  }, [visible, value, allowNone]);

  const canSave = noReminder || !isWeb || isValidReminderTimeInput(webText);

  const save = () => {
    if (!canSave) return;
    if (noReminder) {
      onSave(null);
      return;
    }
    const time = isWeb
      ? parseReminderTime(webText)
      : { hour: nativeTime.getHours(), minute: nativeTime.getMinutes() };
    if (time) onSave(time);
  };

  return (
    <DraggableSheet
      visible={visible}
      onClose={onCancel}
      presentInModal
      zIndex={95}
      accessibilityLabel="Dismiss reminder time"
      backdropColor="rgba(20,14,10,0.5)"
      sheetClassName="rounded-t-3xl border border-rule bg-paper-lift px-5"
      sheetStyle={{ paddingHorizontal: 20, paddingBottom: Math.max(20, insets.bottom + 12), backgroundColor: COLORS.paperLift, borderColor: COLORS.rule, borderWidth: 1, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}
      grip={(
        <View className="mb-2 flex-row items-center justify-between">
          <MotionPressable
            testID="reminder-time-cancel"
            onPress={onCancel}
            accessibilityRole="button"
            accessibilityLabel="Cancel"
            hitSlop={8}
            className="min-h-11 w-16 justify-center"
          >
            <Text className="text-base font-semibold text-ink-mute">Cancel</Text>
          </MotionPressable>
          <Text className="min-w-0 flex-1 text-center text-lg font-bold text-ink">{title}</Text>
          <MotionPressable
            testID="reminder-time-save"
            onPress={save}
            disabled={!canSave}
            accessibilityRole="button"
            accessibilityLabel="Save reminder time"
            accessibilityState={{ disabled: !canSave }}
            hitSlop={8}
            className="min-h-11 w-16 items-end justify-center"
          >
            <Text className={`text-base font-bold ${canSave ? 'text-ember' : 'text-ink-faint'}`}>Save</Text>
          </MotionPressable>
        </View>
      )}
    >
      <View testID="reminder-time-sheet" className="items-center">
        {allowNone ? (
          <View className="self-stretch">
            <MotionPressable
              testID="reminder-picker-no-reminder"
              onPress={() => setNoReminder(selected => !selected)}
              accessibilityRole="button"
              accessibilityLabel="No morning training reminder"
              accessibilityState={{ selected: noReminder }}
              className="mt-2 min-h-12 flex-row items-center justify-between rounded-xl bg-paper px-4"
            >
              <Text className="text-base text-ink">No morning training reminder</Text>
              <View
                className={`h-6 w-6 items-center justify-center rounded-full border-2 ${noReminder ? 'bg-ember' : 'bg-transparent'}`}
                style={{ borderColor: noReminder ? COLORS.ember : '#6a625e' }}
              >
                {noReminder ? <Check size={14} color="#fff" strokeWidth={2.8} /> : null}
              </View>
            </MotionPressable>
            <Text className="mt-2 text-xs leading-5 text-ink-mute">Other nudges are unaffected.</Text>
            <View className="my-3 h-px bg-rule" />
          </View>
        ) : null}
        {isWeb ? (
          <View className="items-center py-4">
            <TextField
              value={webText}
              onChangeText={next => {
                setWebText(next);
                setNoReminder(false);
              }}
              placeholder="09:00"
              accessibilityLabel="Reminder time, 24-hour"
              maxLength={5}
              className="w-36 text-center"
            />
            <Text className="mt-2 text-xs text-ink-mute">24-hour time, in 15-minute steps.</Text>
          </View>
        ) : (
          <DateTimePicker
            value={nativeTime}
            mode="time"
            display="spinner"
            minuteInterval={15}
            onChange={(_, next) => {
              if (!next) return;
              setNativeTime(next);
              setNoReminder(false);
            }}
            style={{ height: compact ? 144 : 154, alignSelf: 'stretch' }}
          />
        )}
      </View>
    </DraggableSheet>
  );
}
