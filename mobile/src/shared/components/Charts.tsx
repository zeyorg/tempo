import React, { ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { motion, useReducedMotionPreference } from '../lib/motion';
import { arc as d3Arc, pie as d3Pie, PieArcDatum } from 'd3-shape';
import { COLORS } from '../lib/colors';
import { computeLineChartGeometry, computeSegmentCounts, getActiveChartPoint } from '../lib/chartMath';

const PAPER = COLORS.paper;
const RULE = COLORS.ruleSoft;
const UI_FONT = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const CHART_ENTRANCE_DURATION_MS = 420;

export type DonutChartSlice = {
  key: string;
  value: number;
  color: string;
};

const easeOut = Easing.out(Easing.cubic);

function useChartEntrance(delay = 0) {
  const reduceMotion = useReducedMotionPreference();
  const entrance = useSharedValue(0);
  // `reduceMotion` starts false and can flip asynchronously (see motion.ts).
  // Without a guard, that flip re-runs this effect and resets `entrance` back
  // to 0 before re-animating it to 1, producing a visible snap/flash restart
  // on every chart (F-073). Only the first run (whichever `reduceMotion`
  // value it sees) should drive the entrance; a later flip must not replay it.
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    entrance.value = reduceMotion
      ? withTiming(1, { duration: motion.duration.instant })
      : withDelay(delay, withTiming(1, { duration: CHART_ENTRANCE_DURATION_MS, easing: easeOut }));
  }, [delay, reduceMotion, entrance]);

  return useAnimatedStyle(() => ({
    opacity: entrance.value,
    transform: [{ scale: 0.96 + entrance.value * 0.04 }],
  }));
}

export function DonutChart({
  slices,
  size = 116,
  innerRadius = 34,
  outerRadius = 52,
  padAngle = 0.035,
  children,
}: {
  slices: DonutChartSlice[];
  size?: number;
  innerRadius?: number;
  outerRadius?: number;
  padAngle?: number;
  children?: ReactNode;
}) {
  const chartStyle = useChartEntrance();
  const visibleSlices = slices.filter(slice => slice.value > 0);
  const arcs = useMemo(() => {
    const pie = d3Pie<DonutChartSlice>()
      .value(slice => slice.value)
      .sort(null)
      .padAngle(padAngle);
    const path = d3Arc<PieArcDatum<DonutChartSlice>>()
      .innerRadius(innerRadius)
      .outerRadius(outerRadius)
      .cornerRadius(5);

    return pie(visibleSlices).map(slice => ({
      key: slice.data.key,
      color: slice.data.color,
      d: path(slice) || '',
    }));
  }, [innerRadius, outerRadius, padAngle, visibleSlices]);

  return (
    <Animated.View style={[{ width: size, height: size }, chartStyle]}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <G transform={`translate(${size / 2}, ${size / 2})`}>
          <Path
            d={d3Arc()({
              innerRadius,
              outerRadius,
              startAngle: 0,
              endAngle: Math.PI * 2,
            }) || ''}
            fill={PAPER}
          />
          {arcs.map(slice => (
            <Path key={slice.key} d={slice.d} fill={slice.color} />
          ))}
        </G>
      </Svg>
      {children && (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' }}>
          {children}
        </View>
      )}
    </Animated.View>
  );
}

export function ProgressArc({
  value,
  size = 124,
  strokeWidth = 15,
  color,
  trackColor = RULE,
  children,
  sweep = 260,
}: {
  value: number;
  size?: number;
  strokeWidth?: number;
  color: string;
  trackColor?: string;
  children?: ReactNode;
  sweep?: number;
}) {
  const chartStyle = useChartEntrance(40);
  const clamped = Math.max(0, Math.min(1, value));
  const radius = size / 2 - 4;
  const innerRadius = radius - strokeWidth;
  const halfSweep = (sweep * Math.PI / 180) / 2;
  const startAngle = -halfSweep;
  const endAngle = halfSweep;
  const progressEndAngle = startAngle + (endAngle - startAngle) * clamped;
  const path = d3Arc()
    .innerRadius(innerRadius)
    .outerRadius(radius)
    .cornerRadius(strokeWidth / 2);
  const track = path({ innerRadius, outerRadius: radius, startAngle, endAngle }) || '';
  const progress = clamped > 0.01
    ? path({ innerRadius, outerRadius: radius, startAngle, endAngle: progressEndAngle }) || ''
    : '';

  return (
    <Animated.View style={[{ width: size, height: size }, chartStyle]}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <G transform={`translate(${size / 2}, ${size / 2})`}>
          <Path d={track} fill={trackColor} opacity={0.55} />
          {!!progress && <Path d={progress} fill={color} />}
        </G>
      </Svg>
      {children && (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' }}>
          {children}
        </View>
      )}
    </Animated.View>
  );
}

export function SegmentedProgressArc({
  total,
  filled,
  size = 124,
  strokeWidth = 15,
  color,
  trackColor = RULE,
  children,
  sweep = 260,
  gapDegrees = 4,
}: {
  total: number;
  filled: number;
  size?: number;
  strokeWidth?: number;
  color: string;
  trackColor?: string;
  children?: ReactNode;
  sweep?: number;
  gapDegrees?: number;
}) {
  const chartStyle = useChartEntrance(40);
  // See chartMath.ts's computeSegmentCounts for why this needs an explicit
  // finite guard rather than trusting Math.max(1, ...) alone (F-115).
  const { segmentCount, filledCount } = computeSegmentCounts(total, filled);
  const radius = size / 2 - 4;
  const innerRadius = radius - strokeWidth;
  const halfSweep = (sweep * Math.PI / 180) / 2;
  const startAngle = -halfSweep;
  const endAngle = halfSweep;
  const gap = gapDegrees * Math.PI / 180;
  const segmentSweep = (endAngle - startAngle - gap * (segmentCount - 1)) / segmentCount;
  const path = d3Arc()
    .innerRadius(innerRadius)
    .outerRadius(radius)
    .cornerRadius(Math.max(3, Math.round(strokeWidth * 0.28)));
  const segments = Array.from({ length: segmentCount }, (_, index) => {
    const segmentStart = startAngle + index * (segmentSweep + gap);
    const segmentEnd = segmentStart + segmentSweep;
    return {
      key: index,
      d: path({ innerRadius, outerRadius: radius, startAngle: segmentStart, endAngle: segmentEnd }) || '',
      fill: index < filledCount ? color : trackColor,
      opacity: index < filledCount ? 1 : 0.55,
    };
  });

  return (
    <Animated.View style={[{ width: size, height: size }, chartStyle]}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <G transform={`translate(${size / 2}, ${size / 2})`}>
          {segments.map(segment => (
            <Path key={segment.key} d={segment.d} fill={segment.fill} opacity={segment.opacity} />
          ))}
        </G>
      </Svg>
      {children && (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' }}>
          {children}
        </View>
      )}
    </Animated.View>
  );
}

export function LineChart({
  values,
  labels,
  width = 300,
  height = 150,
  color,
  fillColor,
  trackColor = RULE,
}: {
  values: number[];
  labels?: string[];
  width?: number;
  height?: number;
  color: string;
  fillColor: string;
  trackColor?: string;
}) {
  const chartStyle = useChartEntrance(40);
  const rawGradientId = useId();
  const gradientId = `lineChartFill-${rawGradientId.replace(/:/g, '')}`;
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const labelWidth = 36;
  const padX = labelWidth + 10;
  const padY = 16;
  const innerHeight = height - padY * 2;
  // See chartMath.ts's computeLineChartGeometry: a non-finite value
  // (null/undefined/NaN) becomes a gap rather than a false-zero dip or a
  // corrupted SVG path (F-114). Gapped points are never rendered as a dot,
  // tooltip target, or accessibility label -- only real values are.
  const { validPoints, linePath: line, areaPath: area } = computeLineChartGeometry(
    values,
    width,
    height,
    padX,
    padY,
  );
  const activePoint = getActiveChartPoint(validPoints, activeIndex);
  const activeValue = activePoint ? activePoint.value : null;
  const activeLabel = activePoint === null ? '' : labels?.[activePoint.index] || `Week ${activePoint.index + 1}`;

  return (
    <Animated.View style={[{ width: '100%', aspectRatio: width / height, position: 'relative' }, chartStyle]}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`}>
        <Defs>
          <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={fillColor} stopOpacity="0.36" />
            <Stop offset="1" stopColor={fillColor} stopOpacity="0.04" />
          </LinearGradient>
        </Defs>
        {[0, 0.5, 1].map(step => {
          const y = padY + step * innerHeight;
          const label = `${Math.round((1 - step) * 100)}%`;
          return (
            <G key={step}>
              <Path
                d={`M${padX},${y} L${width - 10},${y}`}
                stroke={trackColor}
                strokeWidth={1}
                opacity={0.75}
              />
              <SvgText x={labelWidth} y={y + 4} fill={COLORS.ink} fontFamily={UI_FONT} fontSize={11} fontWeight="700" textAnchor="end">
                {label}
              </SvgText>
            </G>
          );
        })}
        {!!area && <Path d={area} fill={`url(#${gradientId})`} />}
        {!!line && <Path d={line} fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />}
        {validPoints.map((point, index) => (
          <Circle key={point.index} cx={point.x} cy={point.y} r={index === validPoints.length - 1 ? 4.5 : 3} fill={color} />
        ))}
      </Svg>
      {validPoints.map((point, index) => (
        <Pressable
          key={point.index}
          accessibilityRole="button"
          accessibilityLabel={`${labels?.[point.index] || `Week ${point.index + 1}`}: ${Math.round(point.value * 100)}% return rate`}
          onHoverIn={() => setActiveIndex(index)}
          onHoverOut={() => setActiveIndex(null)}
          onPress={() => setActiveIndex(index)}
          style={{
            position: 'absolute',
            left: `${(point.x / width) * 100}%`,
            top: `${(point.y / height) * 100}%`,
            width: 28,
            height: 28,
            marginLeft: -14,
            marginTop: -14,
          }}
        />
      ))}
      {activePoint && activeValue !== null && (
        <View
          pointerEvents="none"
          className="rounded-lg border border-rule bg-paper px-2 py-1"
          style={{
            position: 'absolute',
            left: `${(activePoint.x / width) * 100}%`,
            top: `${(activePoint.y / height) * 100}%`,
            transform: [{ translateX: -38 }, { translateY: -46 }],
          }}
        >
          <Text maxFontSizeMultiplier={1.3} className="text-xs font-bold text-ink">{activeLabel}</Text>
          <Text maxFontSizeMultiplier={1.3} className="text-xs font-extrabold text-ink" style={{ fontVariant: ['tabular-nums'] }}>
            {Math.round(activeValue * 100)}%
          </Text>
        </View>
      )}
    </Animated.View>
  );
}
