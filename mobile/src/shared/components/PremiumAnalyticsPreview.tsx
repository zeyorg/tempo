import React, { useId } from 'react';
import { Text, View } from 'react-native';
import { BarChart3, BookOpenText, RotateCcw, Trophy } from 'lucide-react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import { DonutChart } from './Charts';
import { COLORS } from '../lib/colors';
import { PREMIUM_GATE_PREVIEW_SECTIONS } from '../constants/premiumGate';

const EMBER = '#a33028';
const SAGE = '#5c8567';
const RUST = '#c2380a';
const RULE = '#ddd4c4';

const RETURN_TREND = [0.42, 0.52, 0.61, 0.66, 0.72];
// Hourly example counts from midnight through 11 AM.
const URGE_BARS = [1, 1, 1, 2, 2, 2, 3, 3, 4, 5, 6, 4];
const MAX_URGE_BAR = Math.max(...URGE_BARS);
const URGE_DISTRIBUTION = [
  { key: 'Phone', value: 38, color: EMBER },
  { key: 'Task', value: 31, color: SAGE },
  { key: 'Other', value: 31, color: RUST },
];

function MiniReturnRateChart({ height }: { height: number }) {
  const rawGradientId = useId();
  const gradientId = `premiumPreviewReturnFill-${rawGradientId.replace(/:/g, '')}`;
  const width = 300;
  const padX = 10;
  const padTop = 14;
  const padBottom = 9;
  const innerWidth = width - padX * 2;
  const innerHeight = height - padTop - padBottom;
  const points = RETURN_TREND.map((value, index) => {
    const x = padX + (index / (RETURN_TREND.length - 1)) * innerWidth;
    const y = padTop + (1 - value) * innerHeight;
    return { x, y };
  });
  const line = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`).join(' ');
  const area = `${line} L${points[points.length - 1].x},${height - padBottom} L${points[0].x},${height - padBottom} Z`;

  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
      <Defs>
        <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={SAGE} stopOpacity="0.38" />
          <Stop offset="1" stopColor={SAGE} stopOpacity="0.05" />
        </LinearGradient>
      </Defs>
      {[0.3, 0.58, 0.86].map((ratio) => {
        const y = padTop + ratio * innerHeight;
        return <Path key={ratio} d={`M${padX},${y} L${width - padX},${y}`} stroke={RULE} strokeWidth={1} opacity={0.7} />;
      })}
      <Path d={area} fill={`url(#${gradientId})`} />
      <Path d={line} fill="none" stroke={COLORS.sageDeep} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      {points.map((point, index) => (
        <Circle key={index} cx={point.x} cy={point.y} r={index === points.length - 1 ? 4.5 : 3} fill={COLORS.sageDeep} />
      ))}
      {points.map((point, index) => (
        <SvgText
          key={`label-${index}`}
          x={point.x}
          y={point.y - 8}
          fill={COLORS.inkMute}
          fontSize="8"
          fontWeight="600"
          textAnchor="middle"
        >
          {Math.round(RETURN_TREND[index] * 100)}%
        </SvgText>
      ))}
    </Svg>
  );
}

export function PremiumAnalyticsPreview({ compact = false }: { compact?: boolean }) {
  const previewSections = PREMIUM_GATE_PREVIEW_SECTIONS.join(', ');

  return (
    <View
      className="overflow-hidden rounded-2xl border border-rule bg-paper-lift"
      style={{ minHeight: compact ? 186 : 246 }}
      pointerEvents="none"
      accessible
      accessibilityRole="summary"
      accessibilityLabel={`Premium analytics preview with example data showing ${previewSections}.`}
    >
      <View className="absolute -left-8 -top-10 h-24 w-24 rounded-full bg-ember/12" />
      <View className="absolute -bottom-12 -right-6 h-28 w-28 rounded-full bg-sage/12" />

      <View className={`${compact ? 'p-2.5' : 'p-3'}`} pointerEvents="none" importantForAccessibility="no-hide-descendants">
        <View className="mb-1.5 flex-row items-center justify-between gap-3">
          <Text maxFontSizeMultiplier={1.2} className="text-xs font-bold uppercase tracking-widest text-ember">Analytics preview</Text>
          <Text maxFontSizeMultiplier={1.2} className="text-xs font-bold text-ink-mute">Example</Text>
        </View>

        <View className="rounded-xl border border-rule bg-paper px-2.5 py-1.5">
          <View className="mb-0.5 flex-row items-center gap-1.5">
            <RotateCcw size={11} color={SAGE} />
            <View className="min-w-0 flex-1">
              <Text maxFontSizeMultiplier={1.2} className="text-xs font-bold text-ink" numberOfLines={1}>Weekly return rate</Text>
              <Text maxFontSizeMultiplier={1.2} className="text-xs leading-3 text-ink-mute" numberOfLines={1}>Returned reps / reps with urges</Text>
            </View>
          </View>
          <MiniReturnRateChart height={compact ? 42 : 64} />
          <View className="flex-row justify-between px-1">
            <Text maxFontSizeMultiplier={1.2} className="text-[10px] text-ink-faint">4 weeks ago</Text>
            <Text maxFontSizeMultiplier={1.2} className="text-[10px] text-ink-faint">This week</Text>
          </View>
        </View>

        <View className="mt-1.5 flex-row gap-1.5">
          <View className="flex-1 rounded-xl border border-rule bg-paper px-2.5 py-1.5">
            <View className="mb-0.5 flex-row flex-wrap items-center justify-between">
              <View className="flex-row items-center gap-1.5">
                <BarChart3 size={11} color={EMBER} />
                <Text maxFontSizeMultiplier={1.2} className="text-xs font-bold text-ink">When urges hit</Text>
              </View>
              <Text maxFontSizeMultiplier={1.2} className="text-xs font-semibold text-ember">10 AM · 6 urges</Text>
            </View>
            <View className="flex-1 flex-row items-end gap-[2px] rounded-lg bg-paper px-1 pb-0 pt-3" style={{ minHeight: 44 }}>
              {URGE_BARS.map((count, index) => {
                const isPeak = count === MAX_URGE_BAR;
                return (
                  <View key={index} className="h-full flex-1 items-center justify-end">
                    <View
                      style={{
                        width: '68%',
                        height: `${(count / MAX_URGE_BAR) * 100}%`,
                        minHeight: 3,
                        borderRadius: 3,
                        backgroundColor: isPeak ? 'rgba(163,48,40,0.86)' : 'rgba(163,48,40,0.38)',
                      }}
                    />
                  </View>
                );
              })}
            </View>
            <View className="flex-row justify-between px-1">
              <Text maxFontSizeMultiplier={1.2} className="text-xs text-ink-mute">12 AM</Text>
              <Text maxFontSizeMultiplier={1.2} className="text-xs text-ink-mute">11 AM</Text>
            </View>
          </View>

          <View className="w-[34%] rounded-xl border border-rule bg-paper px-1.5 py-1.5">
            <Text maxFontSizeMultiplier={1.2} className="text-center text-xs font-bold text-ink" numberOfLines={1}>Top route</Text>
            <View className="mt-0.5 items-center">
              <DonutChart slices={URGE_DISTRIBUTION} size={compact ? 50 : 60} innerRadius={compact ? 17 : 19} outerRadius={compact ? 23 : 28}>
                <Text maxFontSizeMultiplier={1.2} className="text-xs font-bold" style={{ color: '#000000', fontVariant: ['tabular-nums'] }}>38%</Text>
              </DonutChart>
            </View>
            <Text maxFontSizeMultiplier={1.2} className="-mt-0.5 text-center text-xs font-bold text-ink-faint" numberOfLines={1}>Phone</Text>
          </View>
        </View>

        <View className="mt-1.5 flex-row gap-1.5">
          <View className="flex-1 rounded-xl border border-rule bg-paper px-2.5 py-1.5">
            <View className="flex-row items-center gap-1.5">
              <Trophy size={11} color={SAGE} />
              <Text maxFontSizeMultiplier={1.2} className="text-xs font-bold text-ink" numberOfLines={1}>Longest clean rep</Text>
            </View>
            <Text maxFontSizeMultiplier={1.2} className="mt-0.5 text-xs font-bold text-sage-deep" numberOfLines={1}>1 hr 32 min</Text>
          </View>
          <View className="flex-1 rounded-xl border border-rule bg-paper px-2.5 py-1.5">
            <View className="flex-row items-center gap-1.5">
              <BookOpenText size={11} color={EMBER} />
              <Text maxFontSizeMultiplier={1.2} className="text-xs font-bold text-ink" numberOfLines={1}>History</Text>
            </View>
            <Text maxFontSizeMultiplier={1.2} className="mt-0.5 text-xs font-bold text-ember" numberOfLines={1}>42 reps logged</Text>
          </View>
        </View>
      </View>
    </View>
  );
}
