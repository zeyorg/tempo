import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { BarChart3, Lock, Route, RotateCcw, Trophy } from 'lucide-react-native';
import { DonutChart, LineChart } from './Charts';

const EMBER = '#a33028';
const SAGE = '#5c8567';
const CLAY = '#a37a4f';
const RUST = '#c2380a';
const RULE = '#ddd4c4';

const RETURN_TREND = [0.42, 0.52, 0.61, 0.66, 0.72];
const TREND_LABELS = ['May 27', 'Jun 3', 'Jun 10', 'Jun 17', 'Now'];
const ROUTES = [
  { label: 'Phone', value: 13, ratio: 0.78, color: EMBER },
  { label: 'Email', value: 9, ratio: 0.54, color: CLAY },
  { label: 'Switching', value: 7, ratio: 0.42, color: SAGE },
];
const OUTCOMES = [
  { key: 'Clean', value: 18, color: SAGE },
  { key: 'Returned', value: 17, color: EMBER },
  { key: 'Escaped', value: 8, color: RUST },
];

export function PremiumAnalyticsPreview({ compact = false }: { compact?: boolean }) {
  return (
    <View
      className="overflow-hidden rounded-2xl border border-rule bg-paper-lift"
      style={{ minHeight: compact ? 148 : 236 }}
      pointerEvents="none"
      accessible
      accessibilityRole="summary"
      accessibilityLabel="Locked Premium analytics preview. See exactly when and why you escape."
    >
      <View className="absolute -left-8 -top-10 h-28 w-28 rounded-full bg-ember/15" />
      <View className="absolute -bottom-12 -right-6 h-32 w-32 rounded-full bg-sage/15" />

      <View className="p-3 opacity-50" pointerEvents="none" importantForAccessibility="no-hide-descendants">
        <View className="mb-2 flex-row items-center justify-between">
          <View>
            <Text className="text-[10px] font-bold uppercase tracking-widest text-ember">Preview data</Text>
            <Text className="mt-0.5 text-sm font-bold text-ink">Premium analytics layer</Text>
          </View>
          <View className="rounded-full border border-rule bg-paper px-2 py-1">
            <Text className="text-[10px] font-bold text-ink-mute">sample</Text>
          </View>
        </View>

        <View className="flex-row gap-2">
          <View className="flex-1 rounded-xl border border-rule bg-paper px-3 py-2">
            <View className="mb-2 flex-row items-center justify-between">
              <View className="flex-row items-center gap-1.5">
                <RotateCcw size={12} color={SAGE} />
                <Text className="text-[11px] font-bold text-ink">Return rate</Text>
              </View>
              <Text className="text-sm font-black text-ink" style={{ fontVariant: ['tabular-nums'] }}>72%</Text>
            </View>
            <LineChart values={RETURN_TREND} labels={TREND_LABELS} color={SAGE} fillColor={SAGE} trackColor={RULE} height={70} />
          </View>

          <View className="w-[36%] rounded-xl border border-rule bg-paper px-3 py-2">
            <View className="mb-1 flex-row items-center gap-1.5">
              <Trophy size={12} color={EMBER} />
              <Text className="text-[10px] font-bold text-ink">Records</Text>
            </View>
            <Text className="text-lg font-black text-ink" style={{ fontVariant: ['tabular-nums'] }}>42m</Text>
            <Text className="text-[9px] font-semibold text-ink-faint">clean rep</Text>
            <View className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper-lift">
              <View className="h-full rounded-full bg-ember" style={{ width: '74%' }} />
            </View>
          </View>
        </View>

        {!compact && (
          <View className="mt-2 flex-row gap-2">
            <View className="flex-1 rounded-xl border border-rule bg-paper px-3 py-2">
              <View className="mb-2 flex-row items-center gap-1.5">
                <Route size={12} color={RUST} />
                <Text className="text-[11px] font-bold text-ink">Escape routes</Text>
              </View>
              <View className="gap-1.5">
                {ROUTES.map(route => (
                  <View key={route.label} className="gap-1">
                    <View className="flex-row items-center justify-between">
                      <Text className="text-[10px] font-semibold text-ink-mute">{route.label}</Text>
                      <Text className="text-[9px] font-bold text-ink-faint">{route.value}</Text>
                    </View>
                    <View className="h-1.5 overflow-hidden rounded-full bg-paper-lift">
                      <View className="h-full rounded-full" style={{ width: `${Math.round(route.ratio * 100)}%`, backgroundColor: route.color }} />
                    </View>
                  </View>
                ))}
              </View>
            </View>

            <View className="w-[43%] rounded-xl border border-rule bg-paper px-3 py-2">
              <View className="mb-1 flex-row items-center gap-1.5">
                <BarChart3 size={12} color={CLAY} />
                <Text className="text-[10px] font-bold text-ink">Outcomes</Text>
              </View>
              <DonutChart slices={OUTCOMES} size={76} innerRadius={23} outerRadius={35}>
                <Text className="text-sm font-black text-ink" style={{ fontVariant: ['tabular-nums'] }}>43</Text>
                <Text className="text-[8px] font-bold uppercase tracking-wide text-ink-faint">reps</Text>
              </DonutChart>
            </View>
          </View>
        )}
      </View>

      <BlurView intensity={34} tint="light" style={StyleSheet.absoluteFillObject} pointerEvents="none">
        <View className="flex-1 items-center justify-center bg-paper/62 px-5">
          <View className={`${compact ? 'mb-2 h-9 w-9' : 'mb-3 h-12 w-12'} items-center justify-center rounded-full border border-ember/25 bg-paper-lift`} style={{ shadowColor: EMBER, shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 5 } }}>
            <Lock size={compact ? 15 : 20} color={EMBER} strokeWidth={2.2} />
          </View>
          <Text className={`${compact ? 'text-[14px]' : 'text-base'} text-center font-black text-ink`}>See exactly when and why you escape</Text>
          <Text className={`${compact ? 'max-w-[240px] text-[11px] leading-4' : 'max-w-[260px] text-xs leading-5'} mt-1 text-center text-ink-mute`}>
            Unlock the patterns behind your reps, returns, urges, focus load, and strongest training windows.
          </Text>
          <View className={`${compact ? 'mt-2 px-2.5 py-1' : 'mt-3 px-3 py-1.5'} rounded-full bg-ember`}>
            <Text className="text-[11px] font-black text-paper">Unlock your data</Text>
          </View>
        </View>
      </BlurView>
    </View>
  );
}
