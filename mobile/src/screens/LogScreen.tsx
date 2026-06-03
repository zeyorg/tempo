import React, { useMemo, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { Activity, BookmarkPlus, ChevronLeft, Clock, Dumbbell, HeartPulse, RotateCcw, Shield, Target, Waves } from 'lucide-react-native';
import { format, formatDistanceToNow } from 'date-fns';
import { AppText, Button, Card, IconButton, Screen, StatLabel, TextField } from '../components';
import { formatDuration } from '../shared/lib/format';
import { getRepStatus, getUrgeCount, getValidPauseCount } from '../shared/lib/trainingMetrics';
import {
  LOG_FILTERS,
  LOG_FILTER_LABELS,
  LogFilter,
  filterLogSessions,
  getHiddenShortRunCount,
  getLoggableSessions,
} from '../shared/lib/logFilters';
import { MotionPressable } from '../shared/components/MotionPressable';
import { SessionData, UserState } from '../shared/types';
import { getModeLabel } from '../shared/constants/session';
import { RepCard } from '../shared/components/RepCard';
import { LogStat, MetricCard } from './components/ScreenParts';
import { DISPLAY_FONT } from '../shared/lib/fonts';

function getSessionKindLabel(session: SessionData) {
  if (session.isManual) return 'Manual Log';
  if (session.mode === 'Recovery') return 'Reset';
  if (session.depth === 'Shallow') return 'Light Rep';
  return 'Focus Rep';
}

function getStatusLabel(session: SessionData) {
  if (session.isManual) return 'history';
  const status = getRepStatus(session);
  if (status === 'returned') return 'returned';
  if (status === 'completed') return 'complete';
  if (status === 'recovery') return 'reset';
  return 'failed';
}

function getStatusPillClass(session: SessionData) {
  if (session.isManual) return 'border-rule bg-paper-lift text-ink-mute';
  const status = getRepStatus(session);
  if (status === 'failed') return 'border-rust/40 bg-rust/10 text-rust';
  if (status === 'completed' || status === 'recovery') return 'border-sage/40 bg-sage/10 text-sage';
  if (status === 'returned') return 'border-ember/40 bg-ember/10 text-clay';
  return 'border-rule bg-paper-lift text-ink-mute';
}

function getDetailStatusLabel(session: SessionData) {
  if (session.isManual) return 'Manual History';
  const status = getRepStatus(session);
  if (status === 'returned') return 'Returned after urge';
  if (status === 'completed') return 'Completed rep';
  if (status === 'recovery') return 'Reset';
  return 'Failed rep';
}

export function LogView({
  userState,
  onDeleteSession,
  onResetSessions,
  onUpdateSession,
}: {
  userState: UserState;
  onDeleteSession: (id: string) => void;
  onResetSessions: () => void;
  onUpdateSession: (session: SessionData) => void;
}) {
  const [selected, setSelected] = useState<SessionData | null>(null);
  const [editGoal, setEditGoal] = useState('');
  const [editMinutes, setEditMinutes] = useState('');
  const [filter, setFilter] = useState<LogFilter>('all');

  const allLoggable = useMemo(() => getLoggableSessions(userState.sessions), [userState.sessions]);
  const sessions = useMemo(() => filterLogSessions(userState.sessions, filter), [userState.sessions, filter]);
  const hiddenShortSessionCount = getHiddenShortRunCount(userState.sessions);

  if (selected) {
    const startEdit = () => {
      setEditGoal(selected.goal);
      setEditMinutes(String(Math.round(selected.durationSeconds / 60)));
    };
    const cancelEdit = () => {
      setEditGoal('');
      setEditMinutes('');
    };
    const saveEdit = () => {
      const minutes = Math.max(1, Number(editMinutes) || Math.round(selected.durationSeconds / 60));
      const updated = { ...selected, goal: editGoal.trim() || selected.goal, durationSeconds: minutes * 60 };
      onUpdateSession(updated);
      setSelected(updated);
      cancelEdit();
    };

    return (
      <Screen>
        <View className="mb-6 flex-row items-center gap-3">
          <IconButton icon={ChevronLeft} label="Back" onPress={() => setSelected(null)} />
          <Text className="text-2xl font-semibold text-ink">Rep detail</Text>
        </View>

        <Card className="mb-5 items-center rounded-2xl border-rule bg-paper-lift py-8">
          <Text className={`mb-3 rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-widest ${getStatusPillClass(selected)}`}>
            {getDetailStatusLabel(selected)}
          </Text>
          <Text className="text-center text-2xl font-semibold text-ink">{selected.goal || 'Focus rep'}</Text>
          <AppText className="mt-3 text-xs text-ink-faint">
            {formatDistanceToNow(selected.startTime, { addSuffix: true })} / {format(selected.startTime, 'h:mm a')}
          </AppText>
          <View className="mt-5 flex-row gap-2">
            <Button variant="secondary" onPress={startEdit}>Edit</Button>
            <Button
              variant="danger"
              onPress={() => {
                Alert.alert('Delete this rep?', 'This cannot be undone.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete', style: 'destructive', onPress: () => { onDeleteSession(selected.id); setSelected(null); } },
                ]);
              }}
            >
              Delete
            </Button>
          </View>
        </Card>

        {editGoal !== '' && (
          <Card className="mb-5">
            <StatLabel>Edit Rep</StatLabel>
            <TextField value={editGoal} onChangeText={setEditGoal} multiline />
            <TextField value={editMinutes} onChangeText={setEditMinutes} keyboardType="numeric" className="mt-3" />
            <View className="mt-3 flex-row gap-3">
              <Button variant="teal" onPress={saveEdit} className="flex-1">Save</Button>
              <Button variant="secondary" onPress={cancelEdit} className="flex-1">Cancel</Button>
            </View>
          </Card>
        )}

        <View className="mb-5 flex-row flex-wrap gap-4">
          <MetricCard icon={Clock} label="Actual Time" value={formatDuration(selected.durationSeconds)} />
          <MetricCard icon={Target} label="Target" value={`${selected.targetDurationMinutes || Math.floor(selected.durationSeconds / 60)}m`} />
          <MetricCard icon={Waves} label="Urges" value={String(getUrgeCount(selected))} accent={getUrgeCount(selected) > 0 ? 'text-ember' : undefined} />
          <MetricCard icon={Shield} label="Valid Breaks" value={String(getValidPauseCount(selected))} />
        </View>

        <Card className="rounded-2xl border-rule bg-paper-lift">
          <StatLabel>Signals</StatLabel>
          {selected.isManual && <AppText className="mb-2">Source: Manual history log</AppText>}
          <AppText className="mb-2">Type: {selected.type}</AppText>
          <AppText className="mb-2">Mode: {getModeLabel(selected.mode)}</AppText>
          {selected.earlyEndReason && <AppText className="mb-2">Failure: {selected.earlyEndReason}</AppText>}
          {selected.predictedEscapeRoute && <AppText className="mb-2">Predicted escape: {selected.predictedEscapeRoute}</AppText>}
          {selected.actualEscapeRoute && selected.actualEscapeRoute !== 'None' && <AppText className="mb-2">Actual escape: {selected.actualEscapeRoute}</AppText>}
          {selected.unloggedEscape && selected.unloggedEscape !== 'No' && <AppText className="mb-2">Unlogged escape: {selected.unloggedEscape}</AppText>}
          {!!selected.reflectionTags?.length && <AppText className="mb-2">Tags: {selected.reflectionTags.join(', ')}</AppText>}
          {!!selected.reflectionNote && <AppText>{selected.reflectionNote}</AppText>}
        </Card>

        {selected.parkedThoughts && selected.parkedThoughts.length > 0 && (
          <Card className="mt-5 rounded-2xl border-rule bg-paper-lift">
            <View className="mb-3 flex-row items-center gap-1.5">
              <BookmarkPlus size={13} color="#9a918a" />
              <StatLabel className="mb-0">Parked thoughts · {selected.parkedThoughts.length}</StatLabel>
            </View>
            {selected.parkedThoughts.map((pt, idx) => {
              const m = Math.floor(pt.capturedAtSeconds / 60);
              const s = pt.capturedAtSeconds % 60;
              const timeLabel = m > 0 ? `${m}m ${s}s` : `${s}s`;
              const last = idx === selected.parkedThoughts!.length - 1;
              return (
                <View key={idx} className={`py-2 ${last ? '' : 'border-b border-rule'}`}>
                  <Text className="text-sm leading-5 text-ink">{pt.text}</Text>
                  <Text className="mt-0.5 text-[10px] text-ink-faint">at {timeLabel}</Text>
                </View>
              );
            })}
          </Card>
        )}
      </Screen>
    );
  }

  return (
    <Screen>
      <View className="mb-6 flex-row items-center justify-between">
        <View>
          <Text className="text-ink" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.88} style={{ fontFamily: DISPLAY_FONT, fontSize: 31, lineHeight: 37 }}>Your reps</Text>
          <AppText className="mt-1 text-sm text-ink-mute">Every block you trained, in order.</AppText>
        </View>
        {allLoggable.length > 0 && (
          <IconButton
            icon={RotateCcw}
            label="Reset history"
            onPress={() => {
              Alert.alert('Reset all rep history?', 'This leaves onboarding and shutdown notes in place.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Reset', style: 'destructive', onPress: onResetSessions },
              ]);
            }}
          />
        )}
      </View>

      {allLoggable.length === 0 ? (
        <RepLogEmptyState />
      ) : (
        <>
          <LogFilterBar value={filter} onChange={setFilter} />

          {hiddenShortSessionCount > 0 && (
            <View className="mb-4 rounded-xl border border-rule bg-paper-lift p-3">
              <AppText className="text-xs leading-5 text-ink-faint">
                {hiddenShortSessionCount} very short live {hiddenShortSessionCount === 1 ? 'run is' : 'runs are'} hidden from the log.
              </AppText>
            </View>
          )}

          {sessions.length === 0 ? (
            <FilterEmptyState filter={filter} />
          ) : (
            sessions.map(session => (
              <View key={session.id} className="mb-4">
                <RepCard session={session} onPress={() => setSelected(session)} />
              </View>
            ))
          )}

          <Button
            variant="danger"
            onPress={() => {
              Alert.alert('Reset all rep history?', 'This leaves onboarding and shutdown notes in place.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Reset', style: 'destructive', onPress: onResetSessions },
              ]);
            }}
          >
            Reset History
          </Button>
        </>
      )}
    </Screen>
  );
}

function LogFilterBar({ value, onChange }: { value: LogFilter; onChange: (filter: LogFilter) => void }) {
  return (
    <View className="mb-5 flex-row gap-2" accessibilityRole="tablist">
      {LOG_FILTERS.map(filter => {
        const active = value === filter;
        return (
          <MotionPressable
            key={filter}
            onPress={() => onChange(filter)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={LOG_FILTER_LABELS[filter]}
            className={`min-h-11 flex-1 items-center justify-center rounded-full border px-2 py-2.5 ${active ? 'border-ember bg-ember' : 'border-rule bg-paper-lift'}`}
          >
            <Text className={`text-xs font-bold ${active ? 'text-paper' : 'text-ink-mute'}`}>
              {LOG_FILTER_LABELS[filter]}
            </Text>
          </MotionPressable>
        );
      })}
    </View>
  );
}

const FILTER_EMPTY_COPY: Record<LogFilter, { icon: typeof Activity; title: string; body: string }> = {
  all: { icon: Activity, title: 'Nothing here yet', body: 'Your training shows up here as you finish reps.' },
  reps: { icon: Dumbbell, title: 'No reps in this view', body: 'Focus blocks you complete land here.' },
  urges: { icon: Waves, title: 'No urges logged', body: 'Emergency urge practices you run show up here.' },
  resets: { icon: HeartPulse, title: 'No resets yet', body: 'Recovery sessions show up here.' },
};

function FilterEmptyState({ filter }: { filter: LogFilter }) {
  const { icon: Icon, title, body } = FILTER_EMPTY_COPY[filter];
  return (
    <View className="items-center rounded-2xl border border-rule bg-paper-lift px-5 py-10">
      <View className="mb-4 h-14 w-14 items-center justify-center rounded-full border border-rule bg-paper">
        <Icon size={24} color="#867f78" />
      </View>
      <Text className="mb-1.5 text-center text-lg font-semibold text-ink">{title}</Text>
      <AppText className="text-center text-sm leading-5 text-ink-mute">{body}</AppText>
    </View>
  );
}

function RepLogEmptyState() {
  return (
    <View>
      <View className="mb-5 items-center rounded-2xl border border-ember/30 bg-ember/10 px-5 py-8">
        <View className="mb-4 h-16 w-16 items-center justify-center rounded-full border-2 border-ember/40 bg-paper">
          <Dumbbell size={28} color="#c75a2c" />
        </View>
        <Text className="mb-2 text-center text-2xl font-semibold text-ink">No reps logged yet</Text>
        <AppText className="text-center text-sm leading-5 text-ink-mute" >
          Your training log fills in as you finish reps. Each card shows time, urges, and how you came back.
        </AppText>
      </View>

      <Text className="mb-3 text-[11px] font-bold uppercase tracking-widest text-ink-faint">A rep card will look like this</Text>
      <View className="rounded-2xl border border-dashed border-rule bg-paper-lift p-5 opacity-70">
        <View className="mb-3 flex-row items-start justify-between gap-3">
          <View className="flex-1 flex-row items-center gap-3">
            <View className="h-10 w-10 items-center justify-center rounded-full border border-rule bg-paper-lift">
              <Activity size={20} color="#867f78" />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-medium text-ink-mute">10 minutes ago</Text>
              <Text className="mt-1 text-[10px] font-bold uppercase tracking-wider text-ink-faint">Focus Rep</Text>
            </View>
          </View>
          <Text className="rounded-full border border-sage/40 bg-sage/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-sage">complete</Text>
        </View>
        <Text className="mb-3 text-xl font-semibold text-ink-mute">Untangle the auth flow</Text>
        <View className="mb-3 flex-row flex-wrap gap-1.5">
          <View className="rounded-full border border-rule bg-paper px-2 py-0.5">
            <Text className="text-[10px] font-semibold text-ink-mute">Clear goal</Text>
          </View>
          <View className="rounded-full border border-rule bg-paper px-2 py-0.5">
            <Text className="text-[10px] font-semibold text-ink-mute">Good momentum</Text>
          </View>
        </View>
        <View className="flex-row justify-between border-t border-rule pt-4">
          <LogStat label="Time" value="25m" />
          <LogStat label="Target" value="25m" muted />
          <LogStat label="Urges" value="0" />
        </View>
      </View>
    </View>
  );
}
