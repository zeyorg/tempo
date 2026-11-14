import React, { useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Check, ChevronRight } from 'lucide-react-native';
import { format } from 'date-fns';
import { PauseBlock, SessionData } from '../types';
import { getRepStatus } from '../lib/trainingMetrics';
import { formatDuration } from '../lib/format';
import { motion, useReducedMotionPreference } from '../lib/motion';
import { MotionPressable } from './MotionPressable';
import { COLORS } from '../lib/colors';

const ROW_THRESHOLD = 5;
// Fallback before the detail line's own onLayout measurement lands (fires on
// first mount regardless of open state, so this is only ever visible for a
// single frame) -- enough for one short line.
const DETAIL_HEIGHT_FALLBACK = 20;

function isOutcomeClean(session: SessionData) {
  const status = getRepStatus(session);
  return status === 'completed' || status === 'returned' || status === 'recovery';
}

function elapsedSecondsOf(pause: PauseBlock, session: SessionData) {
  return typeof pause.pausedAtElapsedSeconds === 'number'
    ? pause.pausedAtElapsedSeconds
    : Math.max(0, (pause.startTime - session.startTime) / 1000);
}

function detailSentence(pause: PauseBlock) {
  // Recalled urges have a synthesized startTime/durationSeconds placeholder,
  // not a measured event -- never present that fabricated precision as fact (F-046).
  if (pause.recalled) {
    return typeof pause.returnedToFocusAtElapsedSeconds === 'number'
      ? 'Remembered afterward and marked as returned. Exact time and return length weren’t recorded live.'
      : 'Remembered afterward. Exact time wasn’t recorded live.';
  }
  const at = format(pause.startTime, 'h:mm a');
  if (pause.type === 'valid') {
    const until = format(pause.startTime + pause.durationSeconds * 1000, 'h:mm a');
    return `Manual pause from ${at} to ${until}. Not counted as an urge.`;
  }
  if (pause.type === 'background') {
    return `App was in the background at ${at} for ${formatDuration(pause.durationSeconds)}.`;
  }
  if (typeof pause.returnedToFocusAtElapsedSeconds === 'number') {
    return `Urge fired at ${at}. Returned to focus after ${pause.durationSeconds} seconds.`;
  }
  return `Urge fired at ${at}. Rep ended before returning.`;
}

// `standalone` drops the spine dot in favor of an inline one -- the absolute
// dot-on-spine treatment only reads correctly when there's a line to sit on.
function TimelineRow({ pause, session, standalone }: { pause: PauseBlock; session: SessionData; standalone?: boolean }) {
  const [open, setOpen] = useState(false);
  const progress = useSharedValue(0);
  const contentHeight = useSharedValue(DETAIL_HEIGHT_FALLBACK);
  const reduceMotion = useReducedMotionPreference();

  const toggle = () => {
    const next = !open;
    setOpen(next);
    progress.value = withTiming(next ? 1 : 0, { duration: reduceMotion ? motion.duration.instant : motion.duration.fast });
  };

  const detailStyle = useAnimatedStyle(() => ({
    maxHeight: progress.value * contentHeight.value,
    opacity: progress.value,
  }));

  const isValid = pause.type === 'valid';
  const isBackground = pause.type === 'background';
  const isReturned = pause.type === 'urge' && typeof pause.returnedToFocusAtElapsedSeconds === 'number';
  const minutesIn = Math.floor(elapsedSecondsOf(pause, session) / 60);
  const dotColor = isValid || isBackground ? COLORS.inkSoft : isReturned ? COLORS.sage : COLORS.rust;
  const dot = <View className="h-2.5 w-2.5 rounded-full border-2 border-paper" style={{ backgroundColor: dotColor }} />;

  return (
    <View className={standalone ? undefined : 'relative mb-4'}>
      {!standalone && <View className="absolute -left-[22px] top-[3px]">{dot}</View>}
      <MotionPressable onPress={toggle} accessibilityRole="button" accessibilityState={{ expanded: open }} className={isValid ? 'opacity-75' : undefined}>
        <View className="flex-row items-center gap-2">
          {standalone && dot}
          <Text className="w-11 text-xs text-ink-faint" style={{ fontVariant: ['tabular-nums'] }}>{minutesIn}m in</Text>
          <Text className="flex-1 text-sm text-ink" numberOfLines={1}>
            {isValid ? `Paused, ${formatDuration(pause.durationSeconds)}` : isBackground ? 'App backgrounded' : pause.category || 'Urge'}
          </Text>
          {!isValid && !isBackground && (
            <View className={`rounded-full px-2 py-0.5 ${isReturned ? 'bg-sage/15' : 'bg-rust/15'}`}>
              <Text className={`text-xs font-semibold ${isReturned ? 'text-sage-deep' : 'text-rust-deep'}`}>
                {isReturned
                  ? pause.recalled ? 'Returned' : `Returned · ${pause.durationSeconds}s`
                  : 'Escaped'}
              </Text>
            </View>
          )}
          <ChevronRight size={14} color={COLORS.inkSoft} />
        </View>
      </MotionPressable>
      <Animated.View style={detailStyle} className="overflow-hidden">
        <Text
          onLayout={e => { contentHeight.value = e.nativeEvent.layout.height; }}
          className="pt-1.5 text-xs leading-4 text-ink-faint"
        >
          {detailSentence(pause)}
        </Text>
      </Animated.View>
    </View>
  );
}

export function RepTimeline({ session }: { session: SessionData }) {
  const [expanded, setExpanded] = useState(false);
  const pauses = session.pauses || [];
  const clean = isOutcomeClean(session);
  const legacyRoute = pauses.length === 0 && session.actualEscapeRoute && session.actualEscapeRoute !== 'None'
    ? session.actualEscapeRoute
    : null;

  if (pauses.length === 0 && !legacyRoute) {
    return (
      <View>
        <View className="relative mb-2 h-1.5 rounded-full bg-rule">
          <View
            className="absolute left-0 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-paper"
            style={{ borderColor: clean ? COLORS.sage : COLORS.rust }}
          />
          <View
            className="absolute right-0 top-1/2 h-2.5 w-2.5 translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ backgroundColor: clean ? COLORS.sage : COLORS.rust }}
          />
        </View>
        <View className="flex-row items-center gap-2">
          {clean && <Check size={15} color={COLORS.sage} />}
          <Text className="text-sm text-ink-mute">{clean ? 'No pauses, straight through.' : 'No pauses logged.'}</Text>
        </View>
      </View>
    );
  }

  const durationSeconds = session.durationSeconds || 1;
  const targetSeconds = (session.targetDurationMinutes || 0) * 60;
  const showTargetTick = targetSeconds > 0 && targetSeconds < durationSeconds;
  const visiblePauses = expanded ? pauses : pauses.slice(0, ROW_THRESHOLD);
  const hiddenCount = pauses.length - visiblePauses.length;
  const totalRows = pauses.length + (legacyRoute ? 1 : 0);

  // A single event has no "shape" to show and nothing for a spine to connect --
  // both the proportional rail and the connecting line read as visual noise
  // (an almost-empty bar, a stray line hanging off one row) rather than signal.
  if (totalRows === 1) {
    return legacyRoute ? (
      <View>
        <View className="flex-row items-center gap-2">
          <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: COLORS.rust }} />
          <Text className="flex-1 text-sm text-ink">{legacyRoute}</Text>
          <View className="rounded-full bg-rust/15 px-2 py-0.5">
            <Text className="text-xs font-semibold text-rust-deep">Escaped</Text>
          </View>
        </View>
        <Text className="pt-1.5 pl-[18px] text-xs leading-4 text-ink-faint">Logged after the fact, no live pause data.</Text>
      </View>
    ) : (
      <TimelineRow pause={pauses[0]} session={session} standalone />
    );
  }

  return (
    <View>
      {pauses.length > 1 && (
        <>
          <View className="relative mb-2 h-1.5 rounded-full bg-rule">
            <View
              className="absolute left-0 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-paper"
              style={{ borderColor: clean ? COLORS.sage : COLORS.rust }}
            />
            {showTargetTick && (
              <View
                className="absolute -top-1 h-3.5 w-0.5 bg-ink-soft opacity-40"
                style={{ left: `${Math.min(100, (targetSeconds / durationSeconds) * 100)}%` }}
              />
            )}
            {pauses.map((pause, index) => {
              const pct = Math.min(100, Math.max(0, (elapsedSecondsOf(pause, session) / durationSeconds) * 100));
              const isReturned = pause.type === 'urge' && typeof pause.returnedToFocusAtElapsedSeconds === 'number';
              const color = pause.type === 'valid' || pause.type === 'background' ? COLORS.inkSoft : isReturned ? COLORS.sage : COLORS.rust;
              return (
                <View
                  key={index}
                  className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full"
                  style={{ left: `${pct}%`, backgroundColor: color }}
                />
              );
            })}
            <View
              className="absolute right-0 top-1/2 h-2.5 w-2.5 translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{ backgroundColor: clean ? COLORS.sage : COLORS.rust }}
            />
          </View>
          <View className="relative mb-3 h-3">
            <Text className="absolute left-0 text-[10px] text-ink-soft-strong">Start</Text>
            {showTargetTick && (
              <Text
                className="absolute -translate-x-1/2 text-[10px] text-ink-soft-strong"
                style={{ left: `${Math.min(100, (targetSeconds / durationSeconds) * 100)}%` }}
              >
                Target
              </Text>
            )}
            <Text className="absolute right-0 text-[10px] text-ink-soft-strong">End</Text>
          </View>
        </>
      )}

      <View className="mt-3 pl-[22px]">
        <View className="absolute left-[3px] top-[3px] bottom-[3px] w-0.5 bg-rule" />
        {visiblePauses.map((pause, index) => <TimelineRow key={index} pause={pause} session={session} />)}

        {legacyRoute && (
          <View className="relative mb-4">
            <View className="absolute -left-[22px] top-[3px] h-2.5 w-2.5 rounded-full" style={{ backgroundColor: COLORS.rust }} />
            <View className="flex-row items-center gap-2">
              <Text className="w-11 text-xs text-ink-soft-strong">&mdash;</Text>
              <Text className="flex-1 text-sm text-ink">{legacyRoute}</Text>
              <View className="rounded-full bg-rust/15 px-2 py-0.5">
                <Text className="text-xs font-semibold text-rust-deep">Escaped</Text>
              </View>
            </View>
            <Text className="pt-1.5 text-xs leading-4 text-ink-faint">Logged after the fact, no live pause data.</Text>
          </View>
        )}
      </View>

      {hiddenCount > 0 && (
        <MotionPressable onPress={() => setExpanded(true)} accessibilityRole="button" className="mt-1 pl-[22px]">
          <Text className="text-xs font-semibold text-ember">Show {hiddenCount} more</Text>
        </MotionPressable>
      )}
      {expanded && pauses.length > ROW_THRESHOLD && (
        <MotionPressable onPress={() => setExpanded(false)} accessibilityRole="button" className="mt-1 pl-[22px]">
          <Text className="text-xs font-semibold text-ember">Show less</Text>
        </MotionPressable>
      )}
    </View>
  );
}
