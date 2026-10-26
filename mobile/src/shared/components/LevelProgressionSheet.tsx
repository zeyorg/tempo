import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Zap } from 'lucide-react-native';
import { isLevelLocked, STAMINA_LEVELS, LEVEL_NAMES } from '../lib/stamina';
import { capacityForLevel } from '../lib/load';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD, TYPE_STYLES } from '../lib/fonts';
import { DraggableSheet } from './DraggableSheet';
import { PremiumSignalBadge } from './PremiumSignal';
import { formatDurationLabel } from '../lib/dateTime';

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
        <Text style={{ color: '#f8f2e6', fontSize: 14, fontFamily: DISPLAY_FONT_BOLD }}>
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
      <Text style={{ color: '#3d3530', fontSize: 12, fontWeight: '600' }}>{level}</Text>
    </View>
  );
}

export function LevelProgressionSheet({
  visible,
  onClose,
  currentLevel,
  completionsHit,
  completionsRequired,
  premium,
  onUpgrade,
}: {
  visible: boolean;
  onClose: () => void;
  currentLevel: number;
  completionsHit: number;
  completionsRequired: number;
  premium: boolean;
  onUpgrade?: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <DraggableSheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel="Close level progression sheet"
      backdropColor="rgba(20,14,10,0.48)"
      sheetStyle={{
        backgroundColor: '#f8f2e6',
        borderTopLeftRadius: 26,
        borderTopRightRadius: 26,
        height: '88%',
        overflow: 'hidden',
      }}
      grip={
        <>
          {/* Header */}
          <View style={{ paddingHorizontal: 24, paddingTop: 18, paddingBottom: 16 }}>
            <Text
              style={{
                fontSize: 12,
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
                ...TYPE_STYLES.body24Tall,
                color: '#1e1714',
              }}
            >
              Level Progression
            </Text>
            <Text style={{ fontSize: 14, color: '#3d3530', marginTop: 5, lineHeight: 19 }}>
              Every live rep at your target duration counts, whether finished clean or returned from an urge. Advance by doing the work. Your quality over time determines if you hold the level.
            </Text>
          </View>

          {/* Divider */}
          <View style={{ height: 1, backgroundColor: '#ddd4c4', marginHorizontal: 24, marginBottom: 20 }} />
        </>
      }
    >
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
                const locked = isLevelLocked(lvl.level, premium);
                const nextLocked = isLevelLocked(lvl.level + 1, premium);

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
                                  fontSize: 12,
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
                                style={{ ...TYPE_STYLES.body20, fontWeight: '700', color: '#1e1714' }}
                              >
                                {levelName}
                              </Text>
                            </View>
                            <View style={{ alignItems: 'flex-end' }}>
                              <Text
                                style={{
                                  fontFamily: DISPLAY_FONT,
                                  ...TYPE_STYLES.display40Tight,
                                  color: '#1e1714',
                                }}
                              >
                                {formatDurationLabel(lvl.durationTarget)}
                              </Text>
                              <Text
                                style={{
                                  fontSize: 12,
                                  fontWeight: '700',
                                  textTransform: 'uppercase',
                                  letterSpacing: 1.2,
                                  color: '#3d3530',
                                  marginTop: -2,
                                }}
                              >
                                target
                              </Text>
                            </View>
                          </View>

                          {/* Progress toward next level; a Premium-locked next level shows the upgrade line instead */}
                          {nextLocked ? (
                            <Pressable
                              onPress={onUpgrade}
                              accessibilityRole="button"
                              accessibilityLabel="Levels 5–9 are part of Premium."
                              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', columnGap: 10 }}
                            >
                              <Text style={{ fontSize: 13, color: '#2e2622', flex: 1, lineHeight: 18 }}>
                                Levels 5–9 are part of Premium.
                              </Text>
                              <PremiumSignalBadge />
                            </Pressable>
                          ) : !isMax && nextLvl ? (
                            <>
                              <Text style={{ fontSize: 12, color: '#2e2622', marginBottom: 8, lineHeight: 17 }}>
                                <Text style={{ fontWeight: '700' }}>
                                  {completionsHit}/{completionsRequired}
                                </Text>
                                {' '}reps toward Level {lvl.level + 1} · {formatDurationLabel(nextLvl.durationTarget)}
                              </Text>
                              {/* Pips */}
                              <View style={{ flexDirection: 'row', columnGap: 5 }}>
                                {Array.from({ length: completionsRequired }).map((_, i) => (
                                  <View
                                    key={i}
                                    style={{
                                      flex: 1,
                                      height: 8,
                                      borderRadius: 4,
                                      backgroundColor: i < completionsHit ? '#a33028' : '#ddd4c4',
                                    }}
                                  />
                                ))}
                              </View>
                            </>
                          ) : (
                            <Text style={{ fontSize: 14, fontWeight: '600', color: '#5c8567' }}>
                              Peak tier. Keep training
                            </Text>
                          )}

                          {/* Focus tank hint — only true while the next level still raises capacity (load.ts caps it at Level 6). */}
                          {capacityForLevel(lvl.level + 1) > capacityForLevel(lvl.level) && !nextLocked && (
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
                              <Text style={{ fontSize: 12, color: '#5c8567', flex: 1, lineHeight: 16 }}>
                                Focus Tank grows with your trained range
                              </Text>
                            </View>
                          )}
                        </View>
                      ) : (
                        /* Past or future level row; a Premium-locked level opens the upgrade */
                        <Pressable
                          onPress={locked ? onUpgrade : undefined}
                          accessibilityRole={locked ? 'button' : undefined}
                          accessibilityLabel={locked ? `Level ${lvl.level}, ${levelName}, ${formatDurationLabel(lvl.durationTarget)} target. Unlock with Premium.` : undefined}
                          style={{ opacity: isPast ? 0.5 : isFuture ? 0.85 : 1 }}
                        >
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 16,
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
                                {formatDurationLabel(lvl.durationTarget)}
                              </Text>
                              <Text
                                style={{
                                  fontSize: 12,
                                  fontWeight: '700',
                                  textTransform: 'uppercase',
                                  letterSpacing: 1,
                                  color: '#3d3530',
                                }}
                              >
                                target
                              </Text>
                            </View>
                          </View>
                          {locked ? (
                            <View style={{ marginTop: 6, alignSelf: 'flex-start' }}>
                              <PremiumSignalBadge />
                            </View>
                          ) : (
                            <Text style={{ fontSize: 12, color: '#3d3530', marginTop: 2, lineHeight: 16 }}>
                              {isPast
                                ? 'Completed'
                                : isMax
                                  ? 'Max level. No further advancement'
                                  : `${lvl.completionsRequired} reps to advance`}
                            </Text>
                          )}
                        </Pressable>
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
                  fontSize: 12,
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
              paddingBottom: Math.max(28, insets.bottom + 12),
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
    </DraggableSheet>
  );
}
