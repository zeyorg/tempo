import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { DISPLAY_FONT } from '../lib/fonts';

const SIZE = 240;
const STROKE = 14;
const RADIUS = (SIZE - STROKE) / 2;
const CIRC = 2 * Math.PI * RADIUS;

export interface StaminaRingProps {
  durationMinutes: number;
  completionsHit: number; // partial allowed
  completionsRequired: number;
  level: number;
  levelLabel: string;
  isMaxLevel: boolean;
  reachTarget: number;
  capacityRemaining: number; // 0..100
  loggedToday: boolean;
}

const LEVEL_COPY = ['Starter', 'Warm-up', 'Builder', 'Steady', 'Focused', 'Deep Work', 'Expert', 'Elite', 'Peak'];

export function StaminaRing(props: StaminaRingProps) {
  const {
    durationMinutes,
    completionsHit,
    completionsRequired,
    level,
    isMaxLevel,
    reachTarget,
    capacityRemaining,
    loggedToday,
  } = props;

  const wholeRequired = Math.max(1, completionsRequired);
  // For segmented look: 4–8 visible arcs
  const gapDeg = wholeRequired <= 1 ? 0 : Math.min(8, 28 / wholeRequired);
  const totalGap = gapDeg * wholeRequired;
  const segDeg = (360 - totalGap) / wholeRequired;

  const filledFull = Math.floor(completionsHit);
  const partial = Math.min(1, completionsHit - filledFull);

  const segments: Array<{ angle: number; fill: number }> = [];
  for (let i = 0; i < wholeRequired; i += 1) {
    let fill = 0;
    if (i < filledFull) fill = 1;
    else if (i === filledFull) fill = partial;
    segments.push({ angle: i * (segDeg + gapDeg) - 90 + gapDeg / 2, fill });
  }

  // Tank arc — depletion: thin underlying ring showing capacity left.
  // We'll show it as faint inner ring color.
  const tankRatio = Math.max(0, Math.min(100, capacityRemaining)) / 100;

  return (
    <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={SIZE} height={SIZE}>
        {/* Tank ring (faint, inner-ish) */}
        <G rotation={-90} originX={SIZE / 2} originY={SIZE / 2}>
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS - 14}
            stroke="#d1cabf"
            strokeWidth={3}
            fill="transparent"
            opacity={0.6}
          />
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS - 14}
            stroke="#5c8567"
            strokeWidth={3}
            fill="transparent"
            strokeDasharray={`${CIRC * tankRatio} ${CIRC}`}
            strokeLinecap="round"
            opacity={0.85}
          />
        </G>

        {/* Stamina segments */}
        {segments.map((seg, idx) => {
          const arcLen = (segDeg / 360) * CIRC;
          const fillLen = arcLen * seg.fill;
          const baseDash = `${arcLen} ${CIRC}`;
          const fillDash = `${fillLen} ${CIRC}`;
          return (
            <G key={idx} rotation={seg.angle} originX={SIZE / 2} originY={SIZE / 2}>
              {/* Inactive base segment */}
              <Circle
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={RADIUS}
                stroke="#d1cabf"
                strokeWidth={STROKE}
                fill="transparent"
                strokeDasharray={baseDash}
                strokeLinecap="round"
                strokeDashoffset={0}
              />
              {/* Filled portion */}
              {seg.fill > 0 && (
                <Circle
                  cx={SIZE / 2}
                  cy={SIZE / 2}
                  r={RADIUS}
                  stroke="#a33028"
                  strokeWidth={STROKE}
                  fill="transparent"
                  strokeDasharray={fillDash}
                  strokeLinecap="round"
                  strokeDashoffset={0}
                />
              )}
            </G>
          );
        })}
      </Svg>

      {/* Center content (absolutely positioned over the SVG) */}
      <View pointerEvents="none" style={{ position: 'absolute', alignItems: 'center', justifyContent: 'center' }}>
        <Text
          className="text-[10px] font-bold uppercase tracking-widest text-ink-faint"
          style={{ fontVariant: ['tabular-nums'] }}
        >
          Level {level} · {LEVEL_COPY[level - 1] ?? 'Starter'}
        </Text>
        <Text
          className="text-center font-light text-ink"
          style={{
            fontFamily: DISPLAY_FONT,
            fontSize: 64,
            lineHeight: 72,
            paddingBottom: 4,
            opacity: loggedToday ? 1 : 0.82,
            fontVariant: ['tabular-nums'],
          }}
          numberOfLines={1}
        >
          {durationMinutes}
        </Text>
        <Text className="-mt-1 text-sm font-semibold uppercase tracking-wider text-ink-mute">min target</Text>
        <View className="mt-3 items-center">
          {isMaxLevel ? (
            <Text className="text-xs font-bold uppercase tracking-wide text-sage">Top tier — keep training</Text>
          ) : (
            <Text className="text-[10px] font-normal tracking-wide text-ink-faint" style={{ fontVariant: ['tabular-nums'] }}>
              {Math.floor(completionsHit)}/{completionsRequired} clean to reach {reachTarget}m
            </Text>
          )}
        </View>
      </View>
    </View>
  );
}
