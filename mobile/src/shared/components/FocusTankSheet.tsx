import React, { useMemo, useRef } from 'react';
import { Modal, PanResponder, Pressable, ScrollView, Text, TextStyle, View } from 'react-native';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD } from '../lib/fonts';
import { buildFocusTankBreakdown, FocusTankBreakdownRow, formatSignedPoints } from '../lib/focusTankBreakdown';
import { SessionData } from '../types';

const TABULAR_NUMS: TextStyle = { fontVariant: ['tabular-nums'] };

export function FocusTankSheet({
  visible,
  sessions,
  onClose,
}: {
  visible: boolean;
  sessions: SessionData[];
  onClose: () => void;
}) {
  const breakdown = useMemo(() => buildFocusTankBreakdown(sessions), [sessions]);
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) => gesture.dy > 8 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dy > 48) onClose();
      },
    })
  ).current;

  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}>
      <View className="flex-1 justify-end">
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close focus load sheet"
          className="absolute inset-0 bg-ink/50"
        />
        <View className="max-h-[88%] overflow-hidden rounded-t-[26px] bg-paper">
          <View {...panResponder.panHandlers} className="items-center pb-2 pt-3">
            <View className="h-1 w-10 rounded-full bg-rule" />
          </View>

          <View className="border-b border-rule px-6 pb-4 pt-3">
            <Text className="mb-1.5 text-[11px] font-bold uppercase tracking-widest text-sage">Focus Tank</Text>
            <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT, fontSize: 27, lineHeight: 34 }}>
              Today's Focus Load
            </Text>
            <Text className="mt-1 text-sm leading-5 text-ink-mute">
              See what each rep used today and how much capacity remains.
            </Text>
          </View>

          <ScrollView
            className="flex-1"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 18, paddingBottom: 20 }}
          >
            {breakdown.rows.length === 0 ? (
              <Text className="py-12 text-center text-sm text-ink-faint">No reps logged yet today.</Text>
            ) : (
              <View className="gap-3">
                {breakdown.rows.map(row => <FocusLoadRow key={row.id} row={row} />)}
              </View>
            )}
          </ScrollView>

          <View className="border-t border-rule bg-paper px-6 pb-7 pt-4">
            <Text className="text-center text-sm font-semibold text-ink-mute" style={TABULAR_NUMS}>
              <Text className="text-ink">{breakdown.usedPoints} pts used</Text>
              <Text> · {breakdown.capacityPoints} pts of daily capacity · </Text>
              <Text className="text-ink">{breakdown.remainingPercent}% remaining</Text>
            </Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Done"
              className="mt-4 min-h-[52px] items-center justify-center rounded-xl bg-ember"
            >
              <Text className="text-base text-paper" style={{ fontFamily: DISPLAY_FONT_BOLD }}>Done</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function FocusLoadRow({ row }: { row: FocusTankBreakdownRow }) {
  if (row.kind === 'recovery') {
    return (
      <View className="rounded-lg border border-sage/25 bg-sage/10 px-4 py-3">
        <Text className="text-sm font-semibold text-sage" style={TABULAR_NUMS}>{row.label}</Text>
      </View>
    );
  }

  return (
    <View className="rounded-lg border border-rule bg-paper-lift px-4 py-3">
      <View className="mb-3 flex-row items-start justify-between gap-3">
        <Text className="flex-1 text-sm font-semibold text-ink" style={TABULAR_NUMS}>{row.label}</Text>
        <Text className="text-sm font-bold text-ink" style={TABULAR_NUMS}>{row.totalCost} pts</Text>
      </View>
      <View className="gap-2">
        <MetricLine label="Duration cost" value={`${row.durationCost} pts`} valueClassName="text-ink" />
        <MetricLine
          label="Intensity delta"
          value={row.intensityDelta === null ? '—' : formatSignedPoints(row.intensityDelta)}
          valueClassName={row.intensityDelta && row.intensityDelta < 0 ? 'text-sage' : row.intensityDelta && row.intensityDelta > 0 ? 'text-clay' : 'text-ink-faint'}
        />
        <MetricLine
          label="Ratings delta"
          value={row.ratingsDelta === null ? 'not rated' : formatSignedPoints(row.ratingsDelta)}
          valueClassName={row.ratingsDelta === null ? 'text-ink-faint' : row.ratingsDelta < 0 ? 'text-sage' : row.ratingsDelta > 0 ? 'text-clay' : 'text-ink-faint'}
        />
      </View>
    </View>
  );
}

function MetricLine({
  label,
  value,
  valueClassName,
}: {
  label: string;
  value: string;
  valueClassName: string;
}) {
  return (
    <View className="flex-row items-center justify-between gap-3">
      <Text className="text-xs text-ink-mute">{label}</Text>
      <Text className={`text-xs font-semibold ${valueClassName}`} style={TABULAR_NUMS}>{value}</Text>
    </View>
  );
}
