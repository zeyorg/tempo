import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { ArrowLeft, Check, Plus, RotateCcw, X, type LucideIcon } from 'lucide-react-native';
import { Card, IconButton, Screen, StatLabel, TextField } from '../components';
import { DEFAULT_URGE_CATEGORIES, ESCAPE_ROUTES, REFLECTION_TAGS } from '../shared/constants/session';
import { formatDuration } from '../shared/lib/format';
import {
  EarlyEndReason,
  EscapeRoute,
  PauseBlock,
  ReflectionTag,
  RepOutcome,
  SessionData,
  SessionRating,
  UnloggedEscape,
} from '../shared/types';
import { escapeRouteToUnloggedEscape } from '../shared/lib/sessionHelpers';
import { MotionPressable } from '../shared/components/MotionPressable';
import { getFrictionActionsForRoute } from '../shared/constants/friction';

function Pill<T extends string>({ value, active, onPress }: { value: T; active: boolean; onPress: (value: T) => void }) {
  const box = active ? 'border-ember bg-ember/15' : 'border-rule bg-paper-lift';
  const text = active ? 'text-ember' : 'text-ink-mute';
  return (
    <MotionPressable onPress={() => onPress(value)} accessibilityRole="button" accessibilityState={{ selected: active }} className={'rounded-lg border px-3 py-2 ' + box}>
      <Text className={'text-sm font-semibold ' + text}>{value}</Text>
    </MotionPressable>
  );
}

const OUTCOME_ICON: Record<RepOutcome, LucideIcon> = {
  completed: Check,
  returned: RotateCcw,
  failed: X,
};

const OUTCOME_LABEL: Record<RepOutcome, string> = {
  completed: 'Clean rep',
  returned: 'Returned after urge',
  failed: 'Escaped / broke',
};

const OUTCOME_COLOR: Record<RepOutcome, string> = {
  completed: '#4a7c59',
  returned: '#a37a4f',
  failed: '#867f78',
};

function OutcomePill({ value, active, onPress }: { value: RepOutcome; active: boolean; onPress: (value: RepOutcome) => void }) {
  const Icon = OUTCOME_ICON[value];
  const box = active
    ? value === 'completed' ? 'border-sage bg-sage/10' : value === 'returned' ? 'border-clay bg-clay/10' : 'border-rust bg-rust/10'
    : 'border-rule bg-paper-lift';
  const text = active
    ? value === 'completed' ? 'text-sage' : value === 'returned' ? 'text-clay' : 'text-rust'
    : 'text-ink-mute';
  const color = active
    ? value === 'completed' ? '#5c8567' : value === 'returned' ? '#a37a4f' : '#b04a2a'
    : OUTCOME_COLOR[value];
  return (
    <MotionPressable
      onPress={() => onPress(value)}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      className={'flex-row items-center gap-2 rounded-lg border px-3 py-2 ' + box}
    >
      <Icon size={14} color={color} strokeWidth={2.5} />
      <Text className={'text-sm font-semibold ' + text}>{OUTCOME_LABEL[value]}</Text>
    </MotionPressable>
  );
}

export function RateSession({
  activeSession,
  onSave,
  onDiscard,
  urgeCategories,
}: {
  activeSession: Partial<SessionData>;
  onSave: (
    rating: SessionRating,
    extras?: {
      earlyEndReason?: EarlyEndReason;
      reflectionTags?: ReflectionTag[];
      reflectionNote?: string;
      unloggedEscape?: UnloggedEscape;
      actualEscapeRoute?: EscapeRoute;
      actualEscapeRoutes?: EscapeRoute[];
      outcome?: RepOutcome;
      updatedPauses?: PauseBlock[];
      parkingLot?: string[];
      returnIntent?: string;
    },
  ) => void;
  onDiscard: () => void;
  urgeCategories?: string[];
}) {
  const effectiveCategories = urgeCategories?.length ? urgeCategories : DEFAULT_URGE_CATEGORIES;
  const isRecovery = activeSession.mode === 'Recovery';
  const durationSeconds = activeSession.durationSeconds || 0;
  const urgePauses = useMemo(
    () => (activeSession.pauses || []).filter(p => p.type === 'urge'),
    [activeSession.pauses],
  );
  const hadUrge = urgePauses.length > 0;

  const inferred: RepOutcome = activeSession.outcome || (isRecovery
    ? 'completed'
    : hadUrge
      ? 'returned'
      : durationSeconds >= (activeSession.targetDurationMinutes || 0) * 60 * 0.9
        ? 'completed'
        : 'failed');

  const [outcome, setOutcome] = useState<RepOutcome>(inferred);
  const [routes, setRoutes] = useState<EscapeRoute[]>(() => activeSession.actualEscapeRoute && activeSession.actualEscapeRoute !== 'None' ? [activeSession.actualEscapeRoute] : []);
  const [note, setNote] = useState('');
  const [helped, setHelped] = useState(activeSession.returnIntent || '');
  const [nextFriction, setNextFriction] = useState('');
  const [tags, setTags] = useState<ReflectionTag[]>([]);
  const [showReflection, setShowReflection] = useState(false);
  const [showEscape, setShowEscape] = useState(hadUrge || outcome !== 'completed');
  const [pauseEdits, setPauseEdits] = useState<Record<number, { category?: string; note?: string }>>(() => {
    const init: Record<number, { category?: string; note?: string }> = {};
    urgePauses.forEach(p => { init[p.startTime] = { category: p.category, note: p.note }; });
    return init;
  });
  const [showUrgeDetail, setShowUrgeDetail] = useState(false);
  const saveLabel = isRecovery ? 'Save Reset' : 'Save Rep';

  const toggleTag = (tag: ReflectionTag) =>
    setTags(prev => (prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]));

  const toggleRoute = (r: EscapeRoute) =>
    setRoutes(prev => (prev.includes(r) ? prev.filter(x => x !== r) : [...prev, r]));

  const rating: SessionRating = {
    effort: outcome === 'failed' ? 'High' : 'Medium',
    focus: outcome === 'failed' ? 'Poor' : outcome === 'returned' ? 'Okay' : 'Strong',
    difficulty: outcome === 'failed' ? 'Hard' : 'Normal',
    energyAfter: isRecovery ? 'Energized' : 'Stable',
    distraction: outcome === 'failed' ? 'High' : outcome === 'returned' ? 'Medium' : 'Low',
  };

  const submit = () => {
    const primary = outcome === 'completed' ? 'None' : routes[0] ?? activeSession.predictedEscapeRoute ?? 'None';
    const updatedPauses = activeSession.pauses?.map(p => {
      if (p.type !== 'urge') return p;
      const edit = pauseEdits[p.startTime];
      if (!edit) return p;
      return { ...p, ...(edit.category ? { category: edit.category } : {}), ...(edit.note ? { note: edit.note } : {}) };
    });
    onSave(rating, {
      outcome,
      actualEscapeRoute: primary,
      actualEscapeRoutes: routes.length > 0 ? routes : undefined,
      unloggedEscape: outcome === 'failed' ? escapeRouteToUnloggedEscape(primary) : 'No',
      reflectionTags: tags,
      reflectionNote: [helped.trim(), nextFriction.trim() ? `Next friction: ${nextFriction.trim()}` : '', note.trim()].filter(Boolean).join('\n') || undefined,
      updatedPauses,
      parkingLot: activeSession.parkingLot,
      returnIntent: outcome === 'returned' ? helped.trim() || activeSession.returnIntent : undefined,
    });
  };

  return (
    <Screen>
      <View className="mb-6 flex-row items-center justify-between">
        <IconButton icon={ArrowLeft} label="Discard" onPress={onDiscard} />
        <Text className="text-lg font-bold text-ink">{saveLabel}</Text>
        <View className="h-10 w-10" />
      </View>

      {/* Duration */}
      <Card className="mb-4">
        <StatLabel>Duration</StatLabel>
        <Text className="text-3xl font-bold text-ink">{formatDuration(durationSeconds)}</Text>
      </Card>

      {/* Outcome picker */}
      {!isRecovery && (
        <View className="mb-4">
          <StatLabel>What happened?</StatLabel>
          <View className="gap-2">
            {(['completed', 'returned', 'failed'] as const).map(item => (
              <OutcomePill key={item} value={item} active={outcome === item} onPress={setOutcome} />
            ))}
          </View>
          {outcome === 'returned' && (
            <View className="mt-3 rounded-lg border border-clay/30 bg-clay/10 p-3">
              <Text className="mb-1 text-sm font-bold text-ink">The comeback is the rep.</Text>
              <Text className="text-xs leading-5 text-ink-mute">Tell Tempo what helped you return, even if it was small.</Text>
            </View>
          )}
        </View>
      )}

      {!isRecovery && outcome === 'returned' && (
        <View className="mb-4">
          <StatLabel>What helped?</StatLabel>
          <TextField value={helped} onChangeText={setHelped} placeholder="I returned to..." multiline />
        </View>
      )}

      {/* Escape route */}
      {!isRecovery && (
        <View className="mb-4">
          {!showEscape ? (
            <MotionPressable
              onPress={() => setShowEscape(true)}
              accessibilityRole="button"
              className="flex-row items-center gap-2 self-start rounded-full border border-clay/40 bg-clay/10 px-4 py-2"
            >
              <Plus size={13} color="#a37a4f" />
              <Text className="text-sm font-semibold text-clay">Add an escape route</Text>
            </MotionPressable>
          ) : (
            <View>
              <View className="mb-2 flex-row items-center justify-between">
                <View>
                  <StatLabel>{outcome === 'failed' ? 'What pulled you?' : 'Which route appeared?'}</StatLabel>
                  <Text className="text-xs text-ink-faint">Pick all that applied</Text>
                </View>
                {routes.length > 0 && (
                  <MotionPressable onPress={() => { setRoutes([]); setShowEscape(false); }} accessibilityRole="button">
                    <Text className="text-xs text-ink-faint">Clear</Text>
                  </MotionPressable>
                )}
              </View>
              <View className="flex-row flex-wrap gap-2">
                {ESCAPE_ROUTES.filter(r => r !== 'None').map(item => (
                  <Pill key={item} value={item} active={routes.includes(item)} onPress={toggleRoute} />
                ))}
              </View>
            </View>
          )}
        </View>
      )}

      {!isRecovery && outcome === 'failed' && (
        <View className="mb-4">
          <StatLabel>Next friction action</StatLabel>
          <TextField
            value={nextFriction}
            onChangeText={setNextFriction}
            placeholder={getFrictionActionsForRoute(routes[0] || activeSession.predictedEscapeRoute)[0]?.label || 'What will make escape 10 seconds harder?'}
            multiline
          />
        </View>
      )}

      {!isRecovery && !!activeSession.parkingLot?.length && (
        <View className="mb-4 rounded-lg border border-rule bg-paper-lift p-3">
          <StatLabel>Parking lot</StatLabel>
          {activeSession.parkingLot.map((item, index) => (
            <Text key={`${item}-${index}`} className="text-xs leading-5 text-ink-mute">- {item}</Text>
          ))}
        </View>
      )}

      {/* Per-urge breakdown */}
      {!isRecovery && hadUrge && (
        <View className="mb-4">
          {!showUrgeDetail ? (
            <MotionPressable
              onPress={() => setShowUrgeDetail(true)}
              accessibilityRole="button"
              className="flex-row items-center gap-2 self-start rounded-full border border-clay/40 bg-clay/10 px-4 py-2"
            >
              <Plus size={13} color="#a37a4f" />
              <Text className="text-sm font-semibold text-clay">
                Label {urgePauses.length} urge{urgePauses.length === 1 ? '' : 's'}
              </Text>
            </MotionPressable>
          ) : (
            <View>
              <View className="mb-3 flex-row items-center justify-between">
                <StatLabel>Urges this rep</StatLabel>
                <Text className="text-xs text-ink-faint">{urgePauses.length} logged</Text>
              </View>
              {urgePauses.map((p, idx) => {
                const elapsed = p.pausedAtElapsedSeconds ?? 0;
                const m = Math.floor(elapsed / 60);
                const s = elapsed % 60;
                const label = m > 0 ? `${m}m ${s}s` : `${s}s`;
                const edit = pauseEdits[p.startTime] || {};
                return (
                  <View
                    key={p.startTime}
                    className={`py-3 ${idx < urgePauses.length - 1 ? 'border-b border-rule' : ''}`}
                  >
                    <Text className="mb-2 text-xs font-bold uppercase tracking-widest text-ink-faint">
                      At {label}
                    </Text>
                    <View className="mb-2 flex-row flex-wrap gap-2">
                      {effectiveCategories.map(cat => {
                        const active = edit.category === cat;
                        return (
                          <MotionPressable
                            key={cat}
                            onPress={() =>
                              setPauseEdits(prev => ({
                                ...prev,
                                [p.startTime]: { ...prev[p.startTime], category: active ? undefined : cat },
                              }))
                            }
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            className={
                              'rounded-lg border px-3 py-2 ' +
                              (active ? 'border-clay bg-clay/15' : 'border-rule bg-paper-lift')
                            }
                          >
                            <Text className={'text-sm font-semibold ' + (active ? 'text-clay' : 'text-ink-mute')}>
                              {cat}
                            </Text>
                          </MotionPressable>
                        );
                      })}
                    </View>
                    <TextField
                      value={edit.note || ''}
                      onChangeText={text =>
                        setPauseEdits(prev => ({
                          ...prev,
                          [p.startTime]: { ...prev[p.startTime], note: text },
                        }))
                      }
                      placeholder="Optional note…"
                    />
                  </View>
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* Tags */}
      {!isRecovery && (
        <View className="mb-5">
          <StatLabel>Tag this rep</StatLabel>
          <View className="flex-row flex-wrap gap-2">
            {REFLECTION_TAGS.map(item => (
              <MotionPressable
                key={item}
                onPress={() => toggleTag(item)}
                accessibilityRole="button"
                accessibilityState={{ selected: tags.includes(item) }}
                className={'rounded-lg border px-3 py-2 ' + (tags.includes(item) ? 'border-sage bg-sage/10' : 'border-rule bg-paper-lift')}
              >
                <Text className={'text-sm ' + (tags.includes(item) ? 'font-semibold text-sage' : 'text-ink-mute')}>{item}</Text>
              </MotionPressable>
            ))}
          </View>
        </View>
      )}

      {/* Save */}
      <MotionPressable
        onPress={submit}
        accessibilityRole="button"
        accessibilityLabel={saveLabel}
        className="mb-4 min-h-[64px] items-center justify-center rounded-2xl bg-ember px-6 py-5"
        pressScale={0.985}
      >
        <Text className="text-center text-lg font-extrabold uppercase tracking-wide text-paper">{saveLabel}</Text>
      </MotionPressable>

      {/* Reflection */}
      {!isRecovery && (
        <MotionPressable
          onPress={() => setShowReflection(prev => !prev)}
          accessibilityRole="button"
          className="mb-3 flex-row items-center justify-center gap-2 self-center rounded-full border border-rule bg-paper-lift px-4 py-2"
        >
          <Plus size={13} color="#6e6863" />
          <Text className="text-xs font-semibold text-ink-mute">Add reflection</Text>
        </MotionPressable>
      )}

      {showReflection && !isRecovery && (
        <TextField value={note} onChangeText={setNote} placeholder="Optional note..." multiline />
      )}
    </Screen>
  );
}
