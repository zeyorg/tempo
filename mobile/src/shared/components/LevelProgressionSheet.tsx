import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Check, Zap } from 'lucide-react-native';
import { STAMINA_LEVELS } from '../lib/stamina';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD } from '../lib/fonts';

const LEVEL_NAMES = ['Starter', 'Warm-up', 'Builder', 'Steady', 'Focused', 'Deep Work', 'Expert', 'Elite', 'Peak'];

interface LevelNodeProps {
  isPast: boolean;
  isCurrent: boolean;
  level: number;
}

function LevelNode({ isPast, isCurrent, level }: LevelNodeProps) {
  if (isPast) {
    return (
      <View
        style={{
          width: 30,
          height: 30,
          borderRadius: 15,
          backgroundColor: '#a33028',
          opacity: 0.45,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Check size={13} color="#f8f2e6" strokeWidth={2.5} />
      </View>
    );
  }
  if (isCurrent) {
    return (
      <View
        style={{
          width: 34,
          height: 34,
          borderRadius: 17,
          backgroundColor: '#a33028',
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: '#a33028',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.35,
          shadowRadius: 6,
          elevation: 4,
        }}
      >
        <Text style={{ color: '#f8f2e6', fontSize: 13, fontFamily: DISPLAY_FONT_BOLD }}>
          {level}
        </Text>
      </View>
    );
  }
  return (
    <View
      style={{
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: '#fdf8f0',
        borderWidth: 1.5,
        borderColor: '#ddd4c4',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: '#3d3530', fontSize: 11, fontWeight: '600' }}>{level}</Text>
    </View>
  );
}

export function LevelProgressionSheet({
  visible,
  onClose,
  currentLevel,
  completionsHit,
  completionsRequired,
}: {
  visible: boolean;
  onClose: () => void;
  currentLevel: number;
  completionsHit: number;
  completionsRequired: number;
}) {
  if (!visible) return null;

  return (
    <View
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 100,
        justifyContent: 'flex-end',
      }}
    >
      {/* Backdrop */}
      <Pressable
        onPress={onClose}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(20,14,10,0.48)',
        }}
      />
      {/* Sheet */}
      <View
        style={{
          backgroundColor: '#f8f2e6',
          borderTopLeftRadius: 26,
          borderTopRightRadius: 26,
          height: '88%',
          overflow: 'hidden',
        }}
      >
          {/* Drag handle */}
          <View style={{ alignItems: 'center', paddingTop: 14, paddingBottom: 2 }}>
            <View style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: '#ddd4c4' }} />
          </View>

          {/* Header */}
          <View style={{ paddingHorizontal: 24, paddingTop: 18, paddingBottom: 16 }}>
            <Text
              style={{
                fontSize: 11,
                fontWeight: '700',
                letterSpacing: 1.8,
                color: '#a33028',
                textTransform: 'uppercase',
                marginBottom: 6,
              }}
            >
              Stamina Ladder
            </Text>
            <Text
              style={{
                fontFamily: DISPLAY_FONT,
                fontSize: 26,
                color: '#1e1714',
                lineHeight: 32,
              }}
            >
              Level Progression
            </Text>
            <Text style={{ fontSize: 13, color: '#3d3530', marginTop: 5, lineHeight: 19 }}>
              Complete clean reps at each duration target to advance. Clean means 90%+ duration with 70%+ focus.
            </Text>
          </View>

          {/* Divider */}
          <View style={{ height: 1, backgroundColor: '#ddd4c4', marginHorizontal: 24, marginBottom: 20 }} />

          <ScrollView
            style={{ flex: 1 }}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingTop: 10, paddingBottom: 24 }}
          >
            <View style={{ paddingHorizontal: 24 }}>
              {STAMINA_LEVELS.map((lvl, idx) => {
                const isPast = lvl.level < currentLevel;
                const isCurrent = lvl.level === currentLevel;
                const isFuture = lvl.level > currentLevel;
                const isMax = idx === STAMINA_LEVELS.length - 1;
                const isLast = idx === STAMINA_LEVELS.length - 1;
                const levelName = LEVEL_NAMES[idx] ?? 'Starter';
                const nextLvl = !isMax ? STAMINA_LEVELS[idx + 1] : null;

                return (
                  <View key={lvl.level} style={{ flexDirection: 'row' }}>
                    {/* Left: node + connector */}
                    <View style={{ width: 52, alignItems: 'center' }}>
                      {/* Top spacer so first node doesn't start at the very top */}
                      <View style={{ height: isCurrent ? 0 : 2 }} />
                      <LevelNode isPast={isPast} isCurrent={isCurrent} level={lvl.level} />
                      {!isLast && (
                        <View
                          style={{
                            width: 2,
                            flex: 1,
                            minHeight: 16,
                            backgroundColor: isPast ? '#a33028' : '#ddd4c4',
                            opacity: isPast ? 0.3 : 0.9,
                            marginTop: 3,
                            marginBottom: 3,
                            borderRadius: 1,
                          }}
                        />
                      )}
                    </View>

                    {/* Right: content */}
                    <View
                      style={{
                        flex: 1,
                        paddingBottom: isLast ? 8 : 20,
                        paddingTop: isCurrent ? 0 : 3,
                        marginTop: isCurrent ? -2 : 0,
                      }}
                    >
                      {isCurrent ? (
                        /* Current level card */
                        <View
                          style={{
                            backgroundColor: '#fdf8f0',
                            borderRadius: 18,
                            borderWidth: 1.5,
                            borderColor: '#a33028',
                            padding: 16,
                          }}
                        >
                          {/* Level label + name + duration */}
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'flex-start',
                              justifyContent: 'space-between',
                              marginBottom: 10,
                            }}
                          >
                            <View style={{ flex: 1, paddingRight: 12 }}>
                              <Text
                                style={{
                                  fontSize: 10,
                                  fontWeight: '700',
                                  letterSpacing: 1.5,
                                  textTransform: 'uppercase',
                                  color: '#a33028',
                                  marginBottom: 3,
                                }}
                              >
                                You are here
                              </Text>
                              <Text
                                style={{ fontSize: 20, fontWeight: '700', color: '#1e1714', lineHeight: 24 }}
                              >
                                {levelName}
                              </Text>
                            </View>
                            <View style={{ alignItems: 'flex-end' }}>
                              <Text
                                style={{
                                  fontFamily: DISPLAY_FONT,
                                  fontSize: 38,
                                  color: '#1e1714',
                                  lineHeight: 42,
                                }}
                              >
                                {lvl.durationTarget}
                              </Text>
                              <Text
                                style={{
                                  fontSize: 9,
                                  fontWeight: '700',
                                  textTransform: 'uppercase',
                                  letterSpacing: 1.2,
                                  color: '#3d3530',
                                  marginTop: -2,
                                }}
                              >
                                min target
                              </Text>
                            </View>
                          </View>

                          {/* Progress toward next level */}
                          {!isMax && nextLvl ? (
                            <>
                              <Text style={{ fontSize: 12, color: '#2e2622', marginBottom: 8, lineHeight: 17 }}>
                                <Text style={{ fontWeight: '700' }}>
                                  {Math.floor(completionsHit)}/{completionsRequired}
                                </Text>
                                {' '}clean reps to reach Level {lvl.level + 1} · {nextLvl.durationTarget}m
                              </Text>
                              {/* Pips */}
                              <View style={{ flexDirection: 'row', columnGap: 5 }}>
                                {Array.from({ length: completionsRequired }).map((_, i) => {
                                  const filled = i < Math.floor(completionsHit);
                                  const partial = !filled && i === Math.floor(completionsHit) && completionsHit % 1 > 0;
                                  return (
                                    <View
                                      key={i}
                                      style={{
                                        flex: 1,
                                        height: 7,
                                        borderRadius: 4,
                                        backgroundColor: filled
                                          ? '#a33028'
                                          : partial
                                            ? '#c8766c'
                                            : '#ddd4c4',
                                      }}
                                    />
                                  );
                                })}
                              </View>
                              {completionsHit % 1 > 0 && (
                                <Text style={{ fontSize: 10, color: '#3d3530', marginTop: 5, opacity: 0.75 }}>
                                  Partial rep from a manual log counted
                                </Text>
                              )}
                            </>
                          ) : (
                            <Text style={{ fontSize: 13, fontWeight: '600', color: '#5c8567' }}>
                              Peak tier — keep training
                            </Text>
                          )}

                          {/* Focus tank hint */}
                          <View
                            style={{
                              marginTop: 12,
                              flexDirection: 'row',
                              alignItems: 'center',
                              backgroundColor: 'rgba(92,133,103,0.1)',
                              borderRadius: 10,
                              paddingHorizontal: 10,
                              paddingVertical: 8,
                              columnGap: 7,
                            }}
                          >
                            <Zap size={11} color="#5c8567" fill="#5c8567" />
                            <Text style={{ fontSize: 11, color: '#5c8567', flex: 1, lineHeight: 16 }}>
                              Focus Tank grows with your trained range
                            </Text>
                          </View>
                        </View>
                      ) : (
                        /* Past or future level row */
                        <View style={{ opacity: isPast ? 0.5 : isFuture ? 0.85 : 1 }}>
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 15,
                                fontWeight: '600',
                                color: '#1e1714',
                                flex: 1,
                                paddingRight: 8,
                              }}
                            >
                              {levelName}
                            </Text>
                            <View style={{ flexDirection: 'row', alignItems: 'baseline', columnGap: 3 }}>
                              <Text
                                style={{
                                  fontFamily: DISPLAY_FONT,
                                  fontSize: 24,
                                  color: '#1e1714',
                                }}
                              >
                                {lvl.durationTarget}
                              </Text>
                              <Text
                                style={{
                                  fontSize: 9,
                                  fontWeight: '700',
                                  textTransform: 'uppercase',
                                  letterSpacing: 1,
                                  color: '#3d3530',
                                }}
                              >
                                min
                              </Text>
                            </View>
                          </View>
                          <Text style={{ fontSize: 11, color: '#3d3530', marginTop: 2, lineHeight: 16 }}>
                            {isPast
                              ? 'Completed'
                              : isMax
                                ? 'Max level — no further advancement'
                                : `${lvl.completionsRequired} clean reps to advance`}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>

            {/* Footer explainer */}
            <View
              style={{
                marginHorizontal: 24,
                marginTop: 12,
                padding: 14,
                borderRadius: 13,
                backgroundColor: '#fdf8f0',
                borderWidth: 1,
                borderColor: '#ddd4c4',
              }}
            >
              <Text
                style={{
                  fontSize: 10,
                  fontWeight: '700',
                  textTransform: 'uppercase',
                  letterSpacing: 1.5,
                  color: '#3d3530',
                  marginBottom: 6,
                }}
              >
                Focus Tank
              </Text>
              <Text style={{ fontSize: 12, color: '#2e2622', lineHeight: 18 }}>
                The tank stays abstract on purpose. Higher stamina raises your daily capacity, while longer or harder reps drain more and resets can restore a little.
              </Text>
            </View>
          </ScrollView>

          {/* Close button */}
          <View
            style={{
              paddingHorizontal: 24,
              paddingTop: 14,
              paddingBottom: 28,
              borderTopWidth: 1,
              borderTopColor: '#ddd4c4',
              backgroundColor: '#f8f2e6',
            }}
          >
            <Pressable
              onPress={onClose}
              style={{
                minHeight: 54,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 15,
                backgroundColor: '#a33028',
              }}
            >
              <Text style={{ color: '#f8f2e6', fontSize: 16, fontFamily: DISPLAY_FONT_BOLD }}>
                Done
              </Text>
            </Pressable>
          </View>
        </View>
    </View>
  );
}
