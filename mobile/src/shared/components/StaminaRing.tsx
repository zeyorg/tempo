import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { arc as d3Arc } from 'd3-shape';
import { DISPLAY_FONT } from '../lib/fonts';
import { COLORS } from '../lib/colors';
import { formatDurationLabel } from '../lib/dateTime';

const DEFAULT_SIZE = 260;
const SEGMENT_GAP = 8;
const SEGMENT_CORNER_RADIUS = 4;

export interface StaminaRingProps {
  durationMinutes: number;
  completionsHit: number; // partial allowed
  completionsRequired: number;
  level: number;
  isMaxLevel: boolean;
  nextLevelLocked?: boolean;
  reachTarget: number;
  loggedToday: boolean;
  size?: number;
}

const LEVEL_COPY = ['Starter', 'Warm-up', 'Builder', 'Steady', 'Focused', 'Deep Work', 'Expert', 'Elite', 'Peak'];

export function StaminaRing(props: StaminaRingProps) {
  const {
    durationMinutes,
    completionsHit,
    completionsRequired,
    level,
    isMaxLevel,
    nextLevelLocked = false,
    reachTarget,
    loggedToday,
    size = DEFAULT_SIZE,
  } = props;

  const stroke = Math.max(11, Math.round(size * 0.054));
  const radius = (size - stroke) / 2;
  const innerRingInset = Math.round(size * 0.054);
  const innerRingStroke = Math.max(2, Math.round(size * 0.012));
  const segmentCornerRadius = Math.max(3, Math.round(size * 0.015));
  const labelSize = Math.max(9, Math.round(size * 0.038));
  const numberSize = Math.round(size * 0.246);
  const numberLineHeight = Math.round(numberSize * 1.12);
  const unitSize = Math.max(12, Math.round(size * 0.054));
  const progressSize = Math.max(9, Math.round(size * 0.038));
  const progressMaxWidth = Math.round(size * 0.6);
  const durationLabel = formatDurationLabel(durationMinutes);
  const hourBasedTarget = durationMinutes >= 60;
  const wholeRequired = Math.max(1, completionsRequired);
  // Keep segment gaps visibly consistent as rep requirements increase.
  const gapRad = wholeRequired <= 1 ? 0 : SEGMENT_GAP / radius;
  const totalGap = gapRad * wholeRequired;
  const segRad = ((Math.PI * 2) - totalGap) / wholeRequired;
  const segmentPath = d3Arc()
    .innerRadius(radius - stroke / 2)
    .outerRadius(radius + stroke / 2)
    .cornerRadius(segmentCornerRadius);

  const segments: Array<{ startAngle: number; endAngle: number; fillEndAngle: number; fill: number }> = [];
  for (let i = 0; i < wholeRequired; i += 1) {
    const fill = Math.max(0, Math.min(1, completionsHit - i));
    const startAngle = i * (segRad + gapRad) + gapRad / 2;
    const endAngle = startAngle + segRad;
    segments.push({ startAngle, endAngle, fillEndAngle: startAngle + segRad * fill, fill });
  }

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        {/* Inner sage ring - static full circle */}
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius - innerRingInset}
          stroke={COLORS.sage}
          strokeWidth={innerRingStroke}
          fill="transparent"
          opacity={0.85}
        />

        {isMaxLevel ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={COLORS.ember}
            strokeWidth={stroke}
            fill="transparent"
            strokeLinecap="round"
            opacity={0.9}
          />
        ) : null}

        {/* Stamina segments */}
        <G transform={`translate(${size / 2}, ${size / 2})`}>
          {!isMaxLevel && segments.map((seg, idx) => {
            const basePath = segmentPath({
              innerRadius: radius - stroke / 2,
              outerRadius: radius + stroke / 2,
              startAngle: seg.startAngle,
              endAngle: seg.endAngle,
            }) || '';
            const fillPath = seg.fill > 0
              ? segmentPath({
                  innerRadius: radius - stroke / 2,
                  outerRadius: radius + stroke / 2,
                  startAngle: seg.startAngle,
                  endAngle: seg.fillEndAngle,
                }) || ''
              : '';
            return (
              <React.Fragment key={idx}>
                <Path d={basePath} fill={COLORS.ruleSoft} />
                {!!fillPath && <Path d={fillPath} fill={COLORS.ember} />}
              </React.Fragment>
            );
          })}
        </G>
      </Svg>

      {/* Center content (absolutely positioned over the SVG) */}
      {/* Top padding keeps the level label clear of the inner ring arc on
          smaller rings, where the centered stack is relatively taller. */}
      <View pointerEvents="none" style={{ position: 'absolute', alignItems: 'center', justifyContent: 'center', paddingTop: Math.round(size * 0.04) }}>
        <Text
          className="text-xs font-bold uppercase tracking-widest text-ink-faint"
          maxFontSizeMultiplier={1.3}
          style={{ fontSize: labelSize, fontVariant: ['tabular-nums'] }}
        >
          Level {level} - {LEVEL_COPY[level - 1] ?? 'Starter'}
        </Text>
        <Text
          className="text-center font-light text-ink"
          style={{
            fontFamily: DISPLAY_FONT,
            fontSize: hourBasedTarget ? Math.round(size * 0.17) : numberSize,
            lineHeight: hourBasedTarget ? Math.round(size * 0.2) : numberLineHeight,
            paddingBottom: Math.max(2, Math.round(size * 0.015)),
            opacity: loggedToday ? 1 : 0.82,
            fontVariant: ['tabular-nums'],
          }}
          numberOfLines={1}
          maxFontSizeMultiplier={1.2}
        >
          {hourBasedTarget ? durationLabel : durationMinutes}
        </Text>
        <Text className="-mt-1 font-semibold uppercase tracking-wider text-ink-mute" maxFontSizeMultiplier={1.3} style={{ fontSize: unitSize }}>{hourBasedTarget ? 'range' : 'min range'}</Text>
        <View className="mt-2 items-center" style={{ maxWidth: progressMaxWidth }}>
          {isMaxLevel ? (
            <Text className={nextLevelLocked ? 'text-center font-bold uppercase tracking-wide text-ember' : 'text-center font-bold uppercase tracking-wide text-sage-deep'} maxFontSizeMultiplier={1.3} style={{ fontSize: progressSize }}>{nextLevelLocked ? 'Premium unlocks Levels 5–9' : 'Top tier, keep training'}</Text>
          ) : (
            <Text className="text-center font-normal tracking-wide text-ink-faint" maxFontSizeMultiplier={1.3} style={{ fontSize: progressSize, fontVariant: ['tabular-nums'] }}>
              {completionsHit}/{completionsRequired} · NEXT {formatDurationLabel(reachTarget).toUpperCase()}
            </Text>
          )}
        </View>
      </View>
    </View>
  );
}
