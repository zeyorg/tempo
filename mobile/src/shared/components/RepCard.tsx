import React from 'react';
import { Text, View } from 'react-native';
import { format } from 'date-fns';
import { Activity, Route as RouteIcon } from 'lucide-react-native';
import { formatDuration } from '../lib/format';
import { getRepCardTargetStats } from '../lib/repCardStats';
import { getRepStatus, getUrgeCount } from '../lib/trainingMetrics';
import { resolveSessionCategoryColor, resolveSessionCategoryLabel } from '../lib/categories';
import { RepCategory, SessionData } from '../types';
import { MotionPressable } from './MotionPressable';
import { DISPLAY_FONT_BOLD } from '../lib/fonts';
import { COLORS } from '../lib/colors';

function statusPill(session: SessionData): { label: string; className: string } {
  if (session.isManual) return { label: 'history', className: 'border-rule bg-paper-lift text-ink-mute' };
  const status = getRepStatus(session);
  if (status === 'failed') return { label: 'escaped', className: 'border-ember/40 bg-ember/15 text-ember' };
  if (status === 'completed') return { label: 'complete', className: 'border-sage/40 bg-sage/10 text-sage-deep' };
  if (status === 'recovery') return { label: 'reset', className: 'border-sage/40 bg-sage/10 text-sage-deep' };
  if (status === 'returned') return { label: 'returned', className: 'border-ember/40 bg-ember/10 text-clay-deep' };
  return { label: 'logged', className: 'border-rule bg-paper-lift text-ink-mute' };
}

function kindLabel(session: SessionData): string {
  if (session.isManual) return 'Manual log';
  if (session.mode === 'Recovery') return 'Reset';
  if (session.depth === 'Shallow') return 'Light Rep';
  return 'Focus Rep';
}

export function RepCard({
  session,
  onPress,
  highlight = false,
  categories,
}: {
  session: SessionData;
  onPress?: () => void;
  highlight?: boolean;
  categories: RepCategory[];
}) {
  const pill = statusPill(session);
  const urges = getUrgeCount(session);
  const minutes = Math.max(1, Math.round((session.durationSeconds || 0) / 60));
  // No fallback to the session's own duration (F-116) -- see repCardStats.ts.
  const { target, efficiency } = getRepCardTargetStats(session.targetDurationMinutes, minutes);
  const date = new Date(session.startTime);
  const day = format(date, 'MMM d').toUpperCase();
  const time = format(date, 'h:mm a');
  const route = session.actualEscapeRoute && session.actualEscapeRoute !== 'None' ? session.actualEscapeRoute : null;
  const categoryLabel = resolveSessionCategoryLabel(session, categories);
  const categoryColor = resolveSessionCategoryColor(session, categories);
  const showCategory = Boolean(session.category);

  const Container = onPress ? MotionPressable : View;
  const containerProps = onPress
    ? {
        onPress,
        accessibilityRole: 'button' as const,
      }
    : {};

  return (
    <Container
      {...containerProps}
      className={
        'overflow-hidden rounded-2xl border bg-paper-lift ' +
        (highlight ? 'border-ember' : 'border-rule')
      }
    >
      {/* Header strip — datestamp + status */}
      <View className="flex-row items-center justify-between border-b border-rule bg-paper px-5 py-3">
        <Text className="text-sm font-bold text-ink" style={{ fontVariant: ['tabular-nums'] }}>{time}</Text>
        <Text className={`rounded-full border px-2.5 py-1 text-xs font-bold uppercase tracking-wider ${pill.className}`}>
          {pill.label}
        </Text>
      </View>

      <View className="p-5">
        {/* Goal — like a workout title */}
        <Text
          className="mb-1 text-xl font-semibold text-ink"
          style={{ fontFamily: DISPLAY_FONT_BOLD, lineHeight: 26, paddingBottom: 2 }}
          numberOfLines={3}
        >
          {session.goal || 'Focus rep'}
        </Text>
        <View className="mb-4 flex-row items-center gap-2">
          <Activity size={12} color={COLORS.inkSoft} />
          <Text className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
            {kindLabel(session)}
            {session.mode && session.mode !== 'Recovery' ? ` · ${session.mode}` : ''}
            {session.depth && session.mode !== 'Recovery' ? ` · ${session.depth}` : ''}
          </Text>
        </View>

        {showCategory && (
          <View
            className="mb-3 flex-row items-center gap-1.5 self-start rounded-full border px-2.5 py-1"
            style={categoryColor ? { borderColor: `${categoryColor}66`, backgroundColor: `${categoryColor}1A` } : undefined}
          >
            {categoryColor && <View className="h-2 w-2 rounded-full" style={{ backgroundColor: categoryColor }} />}
            <Text className="text-xs font-semibold text-ink-mute">{categoryLabel}</Text>
          </View>
        )}

        {/* Stat row */}
        <View className="flex-row gap-2">
          <Stat label="Time" value={formatDuration(session.durationSeconds)} />
          <Stat label="Target" value={target ? formatDuration(target * 60) : 'No target'} muted />
          <Stat label="Urges" value={String(urges)} accent={urges > 0 ? 'ember' : undefined} />
          {efficiency !== null && session.mode !== 'Recovery' && (
            <Stat label="Hit" value={`${efficiency}%`} muted />
          )}
        </View>

        {/* Optional route chip */}
        {route && (
          <View className="mt-3 flex-row items-center gap-1.5 self-start rounded-full border border-clay/40 bg-clay/10 px-2.5 py-1">
            <RouteIcon size={11} color="#a37a4f" />
            <Text className="text-xs font-semibold text-clay-deep">Took: {route}</Text>
          </View>
        )}

        {/* Tags */}
        {!!session.reflectionTags?.length && (
          <View className="mt-3 flex-row flex-wrap gap-2">
            {session.reflectionTags.slice(0, 4).map(tag => (
              <View key={tag} className="min-h-7 justify-center rounded-full border border-rule bg-paper px-2.5 py-1">
                <Text className="text-xs font-semibold text-ink-mute">{tag}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Reflection */}
        {!!session.reflectionNote && (
          <Text className="mt-3 text-sm italic leading-5 text-ink-mute" numberOfLines={3}>
            “{session.reflectionNote}”
          </Text>
        )}
      </View>
    </Container>
  );
}

function Stat({ label, value, muted, accent }: { label: string; value: string; muted?: boolean; accent?: 'ember' }) {
  return (
    <View className="flex-1 items-start rounded-lg border border-rule bg-paper px-2.5 py-2">
      <Text className="text-xs font-bold uppercase tracking-wide text-ink-faint">{label}</Text>
      <Text
        className={
          'mt-0.5 text-base font-bold ' +
          (accent === 'ember' ? 'text-ember' : muted ? 'text-ink-mute' : 'text-ink')
        }
        style={{ fontVariant: ['tabular-nums'] }}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
      >
        {value}
      </Text>
    </View>
  );
}
