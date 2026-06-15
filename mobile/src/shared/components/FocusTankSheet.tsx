import React, { useMemo, useRef } from 'react';
import { PanResponder, Pressable, ScrollView, Text, TextStyle, useWindowDimensions, View } from 'react-native';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD } from '../lib/fonts';
import { buildFocusTankBreakdown, buildFocusTankBreakdownForDay, FocusTankBreakdownRow, formatSignedPoints } from '../lib/focusTankBreakdown';
import { SessionData } from '../types';

const TABULAR_NUMS: TextStyle = { fontVariant: ['tabular-nums'] };

export function FocusTankSheet({
  visible,
  sessions,
  onClose,
  dayStart,
  title,
  onSeeReps,
}: {
  visible: boolean;
  sessions: SessionData[];
  onClose: () => void;
  // When set, the sheet shows that past day's tank instead of today's.
  dayStart?: number;
  title?: string;
  onSeeReps?: () => void;
}) {
  const { height: windowHeight } = useWindowDimensions();
  const breakdown = useMemo(
    () => (dayStart != null ? buildFocusTankBreakdownForDay(sessions, dayStart) : buildFocusTankBreakdown(sessions)),
    [sessions, dayStart],
  );
  const headerTitle = title ?? "Today's Focus Load";
  const emptyText = dayStart != null ? 'No reps logged that day.' : 'No reps logged yet today.';
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) => gesture.dy > 8 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dy > 48) onClose();
      },
    })
  ).current;

  if (!visible) return null;

  return (
    <View
      className="justify-end"
      style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 100 }}
    >
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close focus load sheet"
        className="absolute inset-0 bg-ink/50"
      />
      <View
        className="max-h-[86%] overflow-hidden rounded-t-[24px] bg-paper"
        style={{ width: '100%', maxWidth: 430, alignSelf: 'center' }}
      >
        <View {...panResponder.panHandlers} className="items-center pb-2 pt-3">
          <View className="h-1 w-10 rounded-full bg-rule" />
        </View>

        <View className="border-b border-rule px-6 pb-4 pt-3">
          <Text className="mb-1.5 text-[11px] font-bold uppercase tracking-widest text-sage">Focus Tank</Text>
          <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT, fontSize: 25, lineHeight: 31 }}>
            {headerTitle}
          </Text>
          <Text className="mt-1 text-sm leading-5 text-ink-mute" style={TABULAR_NUMS}>
            {breakdown.usedPoints}/{breakdown.capacityPoints} pts daily capacity
          </Text>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          style={{ maxHeight: windowHeight * 0.55 }}
          contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 18, paddingBottom: 20 }}
        >
          {breakdown.rows.length === 0 ? (
            <Text className="py-12 text-center text-sm text-ink-faint">{emptyText}</Text>
          ) : (
            <View className="gap-3">
              {breakdown.rows.map(row => <FocusLoadRow key={row.id} row={row} />)}
            </View>
          )}
        </ScrollView>

        <View className="border-t border-rule bg-paper px-6 pb-7 pt-4">
          <Text className="text-center text-sm font-semibold text-ink" style={TABULAR_NUMS}>
            <Text>{breakdown.usedPoints}/{breakdown.capacityPoints} pts daily capacity</Text>
            <Text className="text-ink-mute"> - {breakdown.remainingPercent}% left</Text>
          </Text>
          {onSeeReps && (
            <Pressable
              onPress={onSeeReps}
              accessibilityRole="button"
              accessibilityLabel="See that day's reps"
              className="mt-4 min-h-[52px] items-center justify-center rounded-xl border border-rule bg-paper-lift"
            >
              <Text className="text-base font-bold text-ink">See that day's reps</Text>
            </Pressable>
          )}
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Done"
            className={`${onSeeReps ? 'mt-3' : 'mt-4'} min-h-[52px] items-center justify-center rounded-xl bg-ember`}
          >
            <Text className="text-base text-paper" style={{ fontFamily: DISPLAY_FONT_BOLD }}>Done</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function FocusLoadRow({ row }: { row: FocusTankBreakdownRow }) {
  if (row.kind === 'recovery') {
    return (
      <View className="rounded-lg border border-sage/35 bg-sage/15 px-4 py-3">
        <Text className="text-sm font-semibold text-sage" style={TABULAR_NUMS}>{row.label}</Text>
      </View>
    );
  }

  return (
    <View className="rounded-lg border border-rule bg-paper-lift px-4 py-3">
      <View className="mb-3 flex-row items-start justify-between gap-3">
        <Text className="flex-1 text-sm font-semibold text-ink" style={TABULAR_NUMS}>{row.label}</Text>
        <View className="rounded-lg bg-ember/10 px-2.5 py-1">
          <Text className="text-sm font-bold text-ember" style={TABULAR_NUMS}>{row.totalCost} pts</Text>
        </View>
      </View>
      <View className="gap-2">
        <MetricLine label="Time used" value={`${row.durationCost} pts`} tone="neutral" />
        <MetricLine
          label="Effort mode"
          value={formatEffortModePoints(row.intensityDelta, row.intensityDeltaRaw)}
          tone={row.intensityDeltaRaw < 0 ? 'good' : row.intensityDeltaRaw > 0 ? 'warm' : 'muted'}
        />
        <MetricLine
          label="Post-rep rating"
          value={row.ratingsDelta === null ? 'not rated' : formatSignedPoints(row.ratingsDelta)}
          tone={row.ratingsDelta === null ? 'muted' : row.ratingsDelta < 0 ? 'good' : row.ratingsDelta > 0 ? 'warm' : 'muted'}
        />
      </View>
    </View>
  );
}

function formatEffortModePoints(roundedDelta: number | null, rawDelta: number) {
  if (rawDelta < 0 && roundedDelta === 0) return '<1 pt saved';
  if (rawDelta > 0 && roundedDelta === 0) return '<1 pt added';
  if (roundedDelta === null) return '0 pts';
  return formatSignedPoints(roundedDelta);
}

function MetricLine({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: 'neutral' | 'good' | 'warm' | 'muted';
}) {
  const toneClass = {
    neutral: { chip: 'border-rule bg-paper', text: 'text-ink' },
    good: { chip: 'border-sage/30 bg-sage/10', text: 'text-sage' },
    warm: { chip: 'border-clay/30 bg-clay/10', text: 'text-clay' },
    muted: { chip: 'border-rule bg-paper', text: 'text-ink-faint' },
  }[tone];

  return (
    <View className="flex-row items-center justify-between gap-3">
      <Text className="text-xs text-ink-mute">{label}</Text>
      <View className={`rounded-md border px-2 py-1 ${toneClass.chip}`}>
        <Text className={`text-xs font-semibold ${toneClass.text}`} style={TABULAR_NUMS}>{value}</Text>
      </View>
    </View>
  );
}
