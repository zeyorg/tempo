import React, { useMemo, useState } from 'react';
import { ScrollView, Text, TextStyle, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MotionPressable } from './MotionPressable';
import { Info } from 'lucide-react-native';
import { FocusTankInfoModal } from './FocusTankInfoModal';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD, TYPE_STYLES } from '../lib/fonts';
import { buildFocusTankBreakdown, buildFocusTankBreakdownForDay, FocusTankBreakdownRow, formatSignedPoints, getFocusTankCapacityFill } from '../lib/focusTankBreakdown';
import { SessionData } from '../types';
import { DraggableSheet } from './DraggableSheet';

const TABULAR_NUMS: TextStyle = { fontVariant: ['tabular-nums'] };

export function FocusTankSheet({
  visible,
  sessions,
  onClose,
  dayStart,
  title,
  onSeeReps,
  premium,
}: {
  visible: boolean;
  sessions: SessionData[];
  premium: boolean;
  onClose: () => void;
  // When set, the sheet shows that past day's tank instead of today's.
  dayStart?: number;
  title?: string;
  onSeeReps?: () => void;
}) {
  const [showInfo, setShowInfo] = useState(false);
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  // Sheet hugs its content but is capped so it never grows unbounded; the body
  // ScrollView scrolls once content exceeds the cap. Pixel cap (not %) so the web
  // preview's unbounded shell can't blow it up.
  const panelMaxHeight = Math.min(Math.round(windowHeight * 0.85), 760);
  const breakdown = useMemo(
    () => (dayStart != null ? buildFocusTankBreakdownForDay(sessions, dayStart, premium) : buildFocusTankBreakdown(sessions, premium)),
    [sessions, dayStart, premium],
  );
  const headerTitle = title ?? "Today's Focus Load";
  const emptyText = dayStart != null ? 'No reps logged that day.' : 'No reps logged yet today.';
  const capacityFill = getFocusTankCapacityFill(breakdown.remainingPercent);

  return (
    <>
    <FocusTankInfoModal visible={showInfo} onClose={() => setShowInfo(false)} premium={premium} />
    <DraggableSheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel="Close focus load sheet"
      sheetStyle={{
        width: '100%',
        maxWidth: 430,
        alignSelf: 'center',
        maxHeight: panelMaxHeight,
        backgroundColor: '#f8f2e6',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        overflow: 'hidden',
      }}
      grip={
        <View className="border-b border-rule px-6 pb-4 pt-3">
          <View className="mb-1.5 flex-row items-center gap-1.5">
            <Text className="text-xs font-bold uppercase tracking-widest text-sage-deep">Focus Tank</Text>
            <MotionPressable
              onPress={() => setShowInfo(true)}
              accessibilityRole="button"
              accessibilityLabel="Learn how the Focus Tank is calculated"
              hitSlop={8}
            >
              <Info size={11} color="#5c8567" />
            </MotionPressable>
          </View>
          <Text className="text-ink" style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.body24Roomy }}>
            {headerTitle}
          </Text>
          <Text className="mt-1 text-sm leading-5 text-ink-mute" style={TABULAR_NUMS}>
            {breakdown.usedPoints}/{breakdown.capacityPoints} focus points daily capacity
          </Text>
        </View>
      }
    >
        <ScrollView
          showsVerticalScrollIndicator={true}
          indicatorStyle="black"
          style={{ flex: 1 }}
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

        <View className="border-t border-rule bg-paper px-6 pt-4" style={{ paddingBottom: Math.max(28, insets.bottom + 12) }}>
          <Text className="text-center text-sm font-semibold text-ink" style={TABULAR_NUMS}>
            <Text>{breakdown.usedPoints}/{breakdown.capacityPoints} focus points daily capacity</Text>
            <Text style={{ color: capacityFill.textColor }}> - {breakdown.remainingPercent}% left</Text>
          </Text>
          {onSeeReps && (
            <MotionPressable
              onPress={onSeeReps}
              accessibilityRole="button"
              accessibilityLabel="See that day's reps"
              className="mt-4 min-h-[52px] items-center justify-center rounded-xl border border-rule bg-paper-lift"
            >
              <Text className="text-base font-bold text-ink">See that day's reps</Text>
            </MotionPressable>
          )}
          <MotionPressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Done"
            className={`${onSeeReps ? 'mt-3' : 'mt-4'} min-h-[52px] items-center justify-center rounded-xl bg-ember`}
          >
            <Text className="text-base text-paper" style={{ fontFamily: DISPLAY_FONT_BOLD }}>Done</Text>
          </MotionPressable>
        </View>
    </DraggableSheet>
    </>
  );
}

function FocusLoadRow({ row }: { row: FocusTankBreakdownRow }) {
  if (row.kind === 'recovery') {
    return (
      <View className="rounded-lg border border-sage/35 bg-sage/15 px-4 py-3">
        <Text className="text-sm font-semibold text-sage-deep" style={TABULAR_NUMS}>{row.label}</Text>
      </View>
    );
  }

  return (
    <View className="rounded-lg border border-rule bg-paper-lift px-4 py-3">
      <View className="mb-3 flex-row items-start justify-between gap-3">
        <Text className="flex-1 text-sm font-semibold text-ink" style={TABULAR_NUMS}>{row.label}</Text>
        <View className="rounded-lg bg-ember/10 px-3 py-1">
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
          label="Energy state"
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
    good: { chip: 'border-sage/30 bg-sage/10', text: 'text-sage-deep' },
    warm: { chip: 'border-clay/30 bg-clay/10', text: 'text-clay-deep' },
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
