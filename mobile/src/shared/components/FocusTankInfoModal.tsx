import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Info } from 'lucide-react-native';
import { DISPLAY_FONT } from '../lib/fonts';

export function FocusTankInfoModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  if (!visible) return null;

  return (
    <View
      className="items-center justify-center px-5"
      style={{
        position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
        zIndex: 200,
        backgroundColor: 'rgba(16, 16, 16, 0.60)',
      }}
    >
      {/* Backdrop tap-to-dismiss */}
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close Focus Tank explanation"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
      />
      <ScrollView
        style={{ width: '100%', maxWidth: 360, zIndex: 1 }}
        contentContainerStyle={{ paddingVertical: 4 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View
          className="w-full rounded-2xl border border-rule bg-paper p-5"
        >
          {/* Icon + title */}
          <View className="mb-4 items-center">
            <View className="mb-3 h-11 w-11 items-center justify-center rounded-full bg-sage/15">
              <Info size={22} color="#5c8567" />
            </View>
            <Text
              className="text-center text-ink"
              style={{ fontFamily: DISPLAY_FONT, fontSize: 20, lineHeight: 26 }}
            >
              What is the Focus Tank?
            </Text>
            <Text className="mt-1 text-center text-sm leading-5 text-ink-mute">
              Your daily output budget.
            </Text>
          </View>

          {/* Rep Cost */}
          <View className="mb-2.5 rounded-xl border border-rule bg-paper-lift p-4">
            <Text className="mb-2.5 text-[10px] font-bold uppercase tracking-widest text-ink-faint">
              Rep Cost
            </Text>
            <View className="mb-2.5 flex-row gap-2">
              <View className="flex-1 items-center rounded-lg border border-sage/30 bg-sage/10 px-3 py-2.5">
                <Text className="text-[10px] font-bold uppercase tracking-widest text-sage/70">Light</Text>
                <Text
                  className="mt-0.5 font-bold text-sage"
                  style={{ fontFamily: DISPLAY_FONT, fontSize: 22, lineHeight: 28 }}
                >
                  1×
                </Text>
              </View>
              <View className="flex-1 items-center rounded-lg border border-ember/30 bg-ember/10 px-3 py-2.5">
                <Text className="text-[10px] font-bold uppercase tracking-widest text-ember/70">Deep</Text>
                <Text
                  className="mt-0.5 font-bold text-ember"
                  style={{ fontFamily: DISPLAY_FONT, fontSize: 22, lineHeight: 28 }}
                >
                  1.5×
                </Text>
              </View>
            </View>
            <Text className="text-xs leading-4 text-ink-faint">
              Based on duration and effort. Deep reps cost 50% more than Light ones.
            </Text>
          </View>

          {/* Fine-Tuning */}
          <View className="mb-2.5 rounded-xl border border-rule bg-paper-lift p-4">
            <Text className="mb-2.5 text-[10px] font-bold uppercase tracking-widest text-ink-faint">
              Fine-Tuning
            </Text>
            <View className="mb-2 flex-row flex-wrap items-center gap-1.5">
              <View className="rounded-md border border-clay/30 bg-clay/10 px-2 py-1">
                <Text className="text-xs font-semibold text-clay">Ratings</Text>
              </View>
              <Text className="text-xs text-ink-faint">adjust cost ·</Text>
              <View className="rounded-md border border-sage/30 bg-sage/10 px-2 py-1">
                <Text className="text-xs font-semibold text-sage">Recovery</Text>
              </View>
              <Text className="text-xs text-ink-faint">restores a little</Text>
            </View>
            <Text className="text-xs leading-4 text-ink-faint">
              Ratings you submit after each rep fine-tune the cost.
            </Text>
          </View>

          {/* Tank Size */}
          <View className="mb-4 rounded-xl border border-rule bg-paper-lift p-4">
            <Text className="mb-2.5 text-[10px] font-bold uppercase tracking-widest text-ink-faint">
              Tank Size
            </Text>
            <View className="mb-1.5 h-1.5 w-full overflow-hidden rounded-full bg-rule">
              <View
                className="h-full rounded-full"
                style={{
                  width: '100%',
                  backgroundColor: '#5c8567',
                  opacity: 0.55,
                }}
              />
            </View>
            <View className="mb-2 flex-row justify-between">
              <View>
                <Text className="text-xs font-bold text-sage">120 pts</Text>
                <Text className="text-[10px] text-ink-faint">Level 1</Text>
              </View>
              <View className="items-end">
                <Text className="text-xs font-bold text-sage">240 pts</Text>
                <Text className="text-[10px] text-ink-faint">Max level</Text>
              </View>
            </View>
            <Text className="text-xs leading-4 text-ink-faint">
              Tank size grows as your stamina level rises.
            </Text>
          </View>

          {/* Close */}
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Got it, close explanation"
            className="min-h-[48px] items-center justify-center rounded-xl bg-sage"
          >
            <Text className="text-base font-semibold text-paper">Got it</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}
