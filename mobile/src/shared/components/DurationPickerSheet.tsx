import React, { useEffect, useState } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DraggableSheet } from './DraggableSheet';
import { MotionPressable } from './MotionPressable';
import { DurationPickerWheels } from './DurationPickerWheels';
import { confirmDurationPicker, DurationPickerDraft, getDurationMinuteOptions, openDurationPicker, setDurationPickerHours, setDurationPickerMinutes, snapDurationMinutes } from '../lib/durationPicker';
import { formatDurationLabel } from '../lib/dateTime';
import { COLORS } from '../lib/colors';

export interface DurationPickerSheetProps {
  visible: boolean;
  initialMinutes: number;
  onConfirm: (minutes: number) => void;
  onCancel: () => void;
}

const HOUR_OPTIONS = [0, 1, 2, 3];

export function DurationPickerSheet({ visible, initialMinutes, onConfirm, onCancel }: DurationPickerSheetProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [draft, setDraft] = useState<DurationPickerDraft>(() => openDurationPicker(initialMinutes));

  useEffect(() => {
    if (visible) setDraft(openDurationPicker(initialMinutes));
  }, [initialMinutes, visible]);

  const minuteOptions = getDurationMinuteOptions(draft.hours);
  const selectedDuration = confirmDurationPicker(draft);
  const hasLegacyDuration = !draft.hasChanged
    && selectedDuration !== snapDurationMinutes(draft.originalMinutes);
  const pickerWidth = Math.min(320, width - 40);

  return (
    <DraggableSheet
      visible={visible}
      onClose={onCancel}
      presentInModal
      zIndex={95}
      backdropColor="rgba(20,14,10,0.5)"
      accessibilityLabel="Cancel custom duration"
      sheetClassName="rounded-t-3xl border border-rule bg-paper-lift px-5"
      sheetStyle={{ paddingHorizontal: 20, paddingBottom: Math.max(20, insets.bottom + 12), backgroundColor: COLORS.paperLift, borderColor: COLORS.rule, borderWidth: 1, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}
    >
      <View className="mb-2 items-center">
        <Text className="text-center text-lg font-bold text-ink">Custom duration</Text>
        <Text className="mt-0.5 text-center text-sm text-ink-mute" style={{ fontVariant: ['tabular-nums'] }}>{formatDurationLabel(selectedDuration)}</Text>
        {hasLegacyDuration ? (
          <Text className="mt-1 text-center text-xs text-ink-faint">Choose a five-minute value to change it.</Text>
        ) : null}
      </View>
      <View className="mb-2 flex-row flex-wrap justify-between gap-x-2">
        <MotionPressable onPress={onCancel} accessibilityRole="button" accessibilityLabel="Cancel" className="min-h-11 min-w-16 justify-center">
          <Text className="text-base font-semibold text-ink-mute">Cancel</Text>
        </MotionPressable>
        <MotionPressable onPress={() => onConfirm(selectedDuration)} accessibilityRole="button" accessibilityLabel="Done" className="min-h-11 min-w-16 items-end justify-center">
          <Text className="text-base font-bold text-ember">Done</Text>
        </MotionPressable>
      </View>
      <View className="mx-auto mb-1 flex-row" style={{ width: pickerWidth }}>
        <Text className="flex-1 text-center text-xs font-bold uppercase tracking-wide text-ink-faint">Hours</Text>
        <Text className="flex-1 text-center text-xs font-bold uppercase tracking-wide text-ink-faint">Minutes</Text>
      </View>
      <View className="items-center justify-center">
        <DurationPickerWheels
          width={pickerWidth}
          hours={draft.hours}
          minutes={draft.minutes}
          hourOptions={HOUR_OPTIONS}
          minuteOptions={minuteOptions}
          onHoursChange={hours => setDraft(current => setDurationPickerHours(current, hours))}
          onMinutesChange={minutes => setDraft(current => setDurationPickerMinutes(current, minutes))}
        />
      </View>
    </DraggableSheet>
  );
}
