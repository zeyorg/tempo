import React from 'react';
import { Text, View } from 'react-native';
import { MotionPressable } from './MotionPressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight, Zap } from 'lucide-react-native';
import { LevelUpPayload } from '../lib/stamina';
import { capacityForLevel } from '../lib/load';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD, TYPE_STYLES } from '../lib/fonts';
import { DraggableSheet } from './DraggableSheet';

const EMBER = '#a33028';

function MiniNode({ level, dimmed, large }: { level: number; dimmed?: boolean; large?: boolean }) {
  const size = large ? 44 : 34;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: EMBER,
        opacity: dimmed ? 0.4 : 1,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: '#f8f2e6', fontSize: large ? 19 : 15, fontFamily: DISPLAY_FONT_BOLD }}>{level}</Text>
    </View>
  );
}

export function LevelUpSheet({
  visible,
  payload,
  onClose,
  onSeePath,
}: {
  visible: boolean;
  payload: LevelUpPayload | null;
  onClose: () => void;
  onSeePath: () => void;
}) {
  const insets = useSafeAreaInsets();
  // Focus Tank capacity caps at DAILY_CAPACITY_POINTS (see load.ts); once a level-up no
  // longer raises capacity, the "Focus Tank grew" framing no longer applies.
  const focusTankGrows = payload
    ? capacityForLevel(payload.nextLevel) > capacityForLevel(payload.prevLevel)
    : false;
  return (
    <DraggableSheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel="Close level milestone"
      backdropColor="rgba(20,14,10,0.48)"
      zIndex={120}
      sheetStyle={{
        backgroundColor: '#f8f2e6',
        borderTopLeftRadius: 26,
        borderTopRightRadius: 26,
        overflow: 'hidden',
      }}
    >
      {payload && (
        <View style={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: Math.max(28, insets.bottom + 12) }}>
          <Text
            style={{
              fontSize: 12,
              fontWeight: '700',
              letterSpacing: 1.8,
              color: EMBER,
              textTransform: 'uppercase',
              marginBottom: 18,
            }}
          >
            {focusTankGrows ? 'Focus Tank grew' : 'Range expanded'}
          </Text>

          {/* Before → after transition */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', columnGap: 16, marginBottom: 18 }}>
            <View style={{ alignItems: 'center', rowGap: 6 }}>
              <MiniNode level={payload.prevLevel} dimmed />
              <Text style={{ fontSize: 12, color: '#3d3530' }}>{payload.prevName}</Text>
            </View>
            <ArrowRight size={20} color={EMBER} strokeWidth={2.4} />
            <View style={{ alignItems: 'center', rowGap: 6 }}>
              <MiniNode level={payload.nextLevel} large />
              <Text style={{ fontSize: 12, color: EMBER, fontWeight: '700' }}>{payload.nextName}</Text>
            </View>
          </View>

          {/* New target + Focus Tank note. Wrapped together so the trailing marginBottom
              stays on this parent (not on the conditional note) — the gap before the CTA
              button stays constant whether or not the note renders. */}
          <View style={{ marginBottom: 20 }}>
            <View
              style={{
                backgroundColor: '#fdf8f0',
                borderRadius: 16,
                borderWidth: 1.5,
                borderColor: EMBER,
                padding: 16,
                marginBottom: 14,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: payload.isMax ? 0 : 12 }}>
                <Text style={{ fontSize: 14, color: '#2e2622', fontWeight: '600' }}>New target</Text>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', columnGap: 4 }}>
                  <Text style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.body30Tight, color: '#1e1714', fontVariant: ['tabular-nums'] }}>
                    {payload.newTarget}
                  </Text>
                  <Text style={{ fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1, color: '#3d3530' }}>
                    min range
                  </Text>
                </View>
              </View>

              {payload.isMax ? (
                <Text style={{ fontSize: 14, fontWeight: '600', color: '#5c8567' }}>Peak tier. No further advancement</Text>
              ) : (
                <>
                  <Text style={{ fontSize: 12, color: '#2e2622', marginBottom: 8 }}>
                    <Text style={{ fontWeight: '700' }}>0/{payload.nextCompletionsRequired}</Text> reps toward Level {payload.nextLevel + 1}
                  </Text>
                  <View style={{ flexDirection: 'row', columnGap: 5 }}>
                    {Array.from({ length: payload.nextCompletionsRequired }).map((_, i) => (
                      <View key={i} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: '#ddd4c4' }} />
                    ))}
                  </View>
                </>
              )}
            </View>

            {focusTankGrows && (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: 'rgba(92,133,103,0.1)',
                  borderRadius: 12,
                  paddingHorizontal: 12,
                  paddingVertical: 11,
                  columnGap: 8,
                }}
              >
                <Zap size={13} color="#5c8567" fill="#5c8567" />
                <Text style={{ fontSize: 12, color: '#5c8567', flex: 1, lineHeight: 17 }}>
                  Your Focus Tank capacity just grew.
                </Text>
              </View>
            )}
          </View>

          {/* Primary CTA */}
          <MotionPressable
            pressScale={0.93}
            onPress={() => {
              onClose();
              onSeePath();
            }}
            accessibilityRole="button"
            accessibilityLabel="See your path. Open the Stamina Ladder"
            style={{
              minHeight: 54,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 15,
              backgroundColor: EMBER,
            }}
          >
            <Text style={{ color: '#f8f2e6', fontSize: 16, fontFamily: DISPLAY_FONT_BOLD }}>See your path</Text>
          </MotionPressable>
        </View>
      )}
    </DraggableSheet>
  );
}
