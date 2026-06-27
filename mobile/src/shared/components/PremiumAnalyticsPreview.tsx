import React from 'react';
import { Text, View } from 'react-native';
import { Clock3, Lock, Route, RotateCcw, Trophy } from 'lucide-react-native';

const EMBER = '#a33028';
const SAGE = '#5c8567';
const CLAY = '#a37a4f';
const RUST = '#c2380a';
const INK = '#1e1714';
const INK_MUTE = '#2e2622';
const PAPER = '#f8f2e6';
const PAPER_LIFT = '#fdf8f0';
const RULE = '#ddd4c4';

const DAYPARTS = [
  { label: '6a', value: 27, color: SAGE },
  { label: '10a', value: 48, color: EMBER },
  { label: '2p', value: 37, color: CLAY },
  { label: '8p', value: 20, color: RUST },
];

const ROUTES = [
  { label: 'Phone', value: 'high', color: EMBER },
  { label: 'Tabs', value: 'medium', color: CLAY },
  { label: 'Snack', value: 'low', color: SAGE },
];

const LOAD = [32, 56, 48, 76, 64, 88, 72];

export function PremiumAnalyticsPreview({ compact = false }: { compact?: boolean }) {
  const cardHeight = compact ? 178 : 214;

  return (
    <View
      className="overflow-hidden rounded-2xl border border-rule bg-paper-lift"
      style={{ minHeight: cardHeight }}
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
            <Text className="text-[10px] font-bold uppercase tracking-widest text-ink-faint">Example pattern</Text>
            <Text className="mt-0.5 text-sm font-bold text-ink">Your hidden training layer</Text>
          </View>
          <View className="rounded-full border border-ember/20 bg-ember/10 px-2 py-1">
            <Text className="text-[10px] font-bold text-ember">Premium data</Text>
          </View>
        </View>

        <View className="flex-row gap-2">
          <View className="flex-1 rounded-xl border border-rule bg-paper px-3 py-2">
            <View className="mb-2 flex-row items-center gap-1.5">
              <Clock3 size={12} color={CLAY} />
              <Text className="text-[11px] font-bold text-ink">Return rate by hour</Text>
            </View>
            <View className="flex-row items-end gap-1.5">
              {DAYPARTS.map(item => (
                <View key={item.label} className="flex-1 items-center gap-1">
                  <View className="h-16 w-full justify-end overflow-hidden rounded-full bg-paper-lift">
                    <View className="w-full rounded-full" style={{ height: item.value, backgroundColor: item.color }} />
                  </View>
                  <Text className="text-[9px] font-semibold text-ink-faint">{item.label}</Text>
                </View>
              ))}
            </View>
          </View>

          <View className="w-[37%] gap-2">
            <View className="rounded-xl border border-rule bg-paper px-3 py-2">
              <View className="mb-1 flex-row items-center gap-1.5">
                <RotateCcw size={12} color={SAGE} />
                <Text className="text-[10px] font-bold text-ink">Returns</Text>
              </View>
              <Text className="text-lg font-black text-ink" style={{ fontVariant: ['tabular-nums'] }}>68%</Text>
              <Text className="text-[9px] font-semibold text-ink-faint">recovery trend</Text>
            </View>

            <View className="rounded-xl border border-rule bg-paper px-3 py-2">
              <View className="mb-1 flex-row items-center gap-1.5">
                <Trophy size={12} color={EMBER} />
                <Text className="text-[10px] font-bold text-ink">Record</Text>
              </View>
              <Text className="text-sm font-black text-ink" style={{ fontVariant: ['tabular-nums'] }}>5 clean</Text>
              <Text className="text-[9px] font-semibold text-ink-faint">best streak</Text>
            </View>
          </View>
        </View>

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
                    <View
                      className="h-full rounded-full"
                      style={{
                        width: route.value === 'high' ? '82%' : route.value === 'medium' ? '56%' : '34%',
                        backgroundColor: route.color,
                      }}
                    />
                  </View>
                </View>
              ))}
            </View>
          </View>

          <View className="w-[45%] rounded-xl border border-rule bg-paper px-3 py-2">
            <Text className="mb-2 text-[11px] font-bold text-ink">7-day focus load</Text>
            <View className="h-14 flex-row items-end gap-1">
              {LOAD.map((value, index) => (
                <View key={`${value}-${index}`} className="flex-1 rounded-t-md bg-sage/70" style={{ height: `${value}%` }} />
              ))}
            </View>
            <View className="mt-2 flex-row items-center justify-between">
              <View className="h-2.5 w-2.5 rounded-full bg-sage" />
              <Text className="text-[9px] font-semibold text-ink-faint">reps · urges · returns</Text>
            </View>
          </View>
        </View>
      </View>

      <View className="absolute inset-0 items-center justify-center bg-paper/78 px-5" pointerEvents="none">
        <View className="mb-3 h-12 w-12 items-center justify-center rounded-full border border-ember/25 bg-paper-lift" style={{ shadowColor: EMBER, shadowOpacity: 0.16, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } }}>
          <Lock size={20} color={EMBER} strokeWidth={2.4} />
        </View>
        <Text className="text-center text-base font-black text-ink">See exactly when and why you escape</Text>
        <Text className="mt-1 max-w-[260px] text-center text-xs leading-5 text-ink-mute">
          Unlock the patterns behind your reps, returns, urges, focus load, and strongest training windows.
        </Text>
        <View className="mt-3 rounded-full bg-ember px-3 py-1.5">
          <Text className="text-[11px] font-black text-paper">Unlock your data</Text>
        </View>
      </View>
    </View>
  );
}
