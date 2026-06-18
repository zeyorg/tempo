import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { arc as d3Arc } from 'd3-shape';
import { DISPLAY_FONT } from '../lib/fonts';

const SIZE = 260;
const STROKE = 14;
const RADIUS = (SIZE - STROKE) / 2;
const SEGMENT_GAP = 8;
const SEGMENT_CORNER_RADIUS = 4;

export interface StaminaRingProps {
  durationMinutes: number;
  completionsHit: number; // partial allowed
  completionsRequired: number;
  level: number;
  levelLabel: string;
  isMaxLevel: boolean;
  reachTarget: number;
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
    loggedToday,
  } = props;

  const wholeRequired = Math.max(1, completionsRequired);
  // Keep segment gaps visibly consistent as rep requirements increase.
  const gapRad = wholeRequired <= 1 ? 0 : SEGMENT_GAP / RADIUS;
  const totalGap = gapRad * wholeRequired;
  const segRad = ((Math.PI * 2) - totalGap) / wholeRequired;
  const segmentPath = d3Arc()
    .innerRadius(RADIUS - STROKE / 2)
    .outerRadius(RADIUS + STROKE / 2)
    .cornerRadius(SEGMENT_CORNER_RADIUS);

  const segments: Array<{ startAngle: number; endAngle: number; fillEndAngle: number; fill: number }> = [];
  for (let i = 0; i < wholeRequired; i += 1) {
    const fill = Math.max(0, Math.min(1, completionsHit - i));
    const startAngle = i * (segRad + gapRad) + gapRad / 2;
    const endAngle = startAngle + segRad;
    segments.push({ startAngle, endAngle, fillEndAngle: startAngle + segRad * fill, fill });
  }

  return (
    <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={SIZE} height={SIZE}>
        {/* Inner sage ring - static full circle */}
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS - 14}
          stroke="#5c8567"
          strokeWidth={3}
          fill="transparent"
          opacity={0.85}
        />

        {isMaxLevel ? (
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            stroke="#a33028"
            strokeWidth={STROKE}
            fill="transparent"
            strokeLinecap="round"
            opacity={0.9}
          />
        ) : null}

        {/* Stamina segments */}
        <G transform={`translate(${SIZE / 2}, ${SIZE / 2})`}>
          {!isMaxLevel && segments.map((seg, idx) => {
            const basePath = segmentPath({
              innerRadius: RADIUS - STROKE / 2,
              outerRadius: RADIUS + STROKE / 2,
              startAngle: seg.startAngle,
              endAngle: seg.endAngle,
            }) || '';
            const fillPath = seg.fill > 0
              ? segmentPath({
                  innerRadius: RADIUS - STROKE / 2,
                  outerRadius: RADIUS + STROKE / 2,
                  startAngle: seg.startAngle,
                  endAngle: seg.fillEndAngle,
                }) || ''
              : '';
            return (
              <React.Fragment key={idx}>
                <Path d={basePath} fill="#d1cabf" />
                {!!fillPath && <Path d={fillPath} fill="#a33028" />}
              </React.Fragment>
            );
          })}
        </G>
      </Svg>

      {/* Center content (absolutely positioned over the SVG) */}
      <View pointerEvents="none" style={{ position: 'absolute', alignItems: 'center', justifyContent: 'center' }}>
        <Text
          className="text-[10px] font-bold uppercase tracking-widest text-ink-faint"
          style={{ fontVariant: ['tabular-nums'] }}
        >
          Level {level} - {LEVEL_COPY[level - 1] ?? 'Starter'}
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
        <View className="mt-2 items-center" style={{ maxWidth: 156 }}>
          {isMaxLevel ? (
            <Text className="text-[11px] font-bold uppercase tracking-wide text-sage">Top tier, keep training</Text>
          ) : (
            <Text className="text-[10px] font-normal tracking-wide text-ink-faint" style={{ fontVariant: ['tabular-nums'] }}>
              {completionsHit}/{completionsRequired} reps toward {reachTarget}m
            </Text>
          )}
        </View>
      </View>
    </View>
  );
}
