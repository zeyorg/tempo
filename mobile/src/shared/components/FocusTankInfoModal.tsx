import React from 'react';
import { Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Info } from 'lucide-react-native';
import { DISPLAY_FONT, TYPE_STYLES } from '../lib/fonts';

export function FocusTankInfoModal({
  visible,
  onClose,
  premium,
}: {
  visible: boolean;
  onClose: () => void;
  premium: boolean;
}) {
  const insets = useSafeAreaInsets();

  if (!visible) return null;

  const content = (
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
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }}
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
              style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.body20 }}
            >
              What is the Focus Tank?
            </Text>
            <Text className="mt-1 text-center text-sm leading-5 text-ink-mute">
              Your daily output budget.
            </Text>
          </View>

          {/* Rep Cost */}
          <View className="mb-3 rounded-xl border border-rule bg-paper-lift p-4">
            <Text className="mb-3 text-xs font-bold uppercase tracking-widest text-ink-faint">
              Rep Cost · per minute
            </Text>
            <View className="mb-1.5 flex-row gap-1.5">
              <ModeChip label="Shallow" value="0.25×" color="muted" />
              <ModeChip label="Light" value="0.7×" color="sage" />
            </View>
            <View className="flex-row gap-1.5">
              <ModeChip label="Moderate" value="1×" color="clay" />
              <ModeChip label="Deep" value="1.5×" color="ember" />
            </View>
          </View>

          {/* Ratings */}
          <View className="mb-3 rounded-xl border border-rule bg-paper-lift p-4">
            <Text className="mb-3 text-xs font-bold uppercase tracking-widest text-ink-faint">
              Post-Rep Energy
            </Text>
            <View className="flex-row gap-2">
              <View className="flex-1 items-center rounded-lg border border-sage/30 bg-sage/10 px-2 py-2">
                <Text className="text-xs font-bold uppercase tracking-widest text-sage-deep">Energized</Text>
                <Text className="mt-0.5 font-bold text-sage-deep" style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.body16 }}>−20%</Text>
              </View>
              <View className="flex-1 items-center rounded-lg border border-rule bg-paper px-2 py-2">
                <Text className="text-xs font-bold uppercase tracking-widest text-ink-faint">Stable</Text>
                <Text className="mt-0.5 font-bold text-ink-mute" style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.body16 }}>0%</Text>
              </View>
              <View className="flex-1 items-center rounded-lg border border-ember/30 bg-ember/10 px-2 py-2">
                <Text className="text-xs font-bold uppercase tracking-widest text-ember">Drained</Text>
                <Text className="mt-0.5 font-bold text-ember" style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.body16 }}>+20%</Text>
              </View>
            </View>
            <Text className="mt-2.5 text-xs leading-4 text-ink-faint">
              After each rep you rate how you feel. Feeling drained adds load; energized reduces it.
            </Text>
          </View>

          {/* Recovery */}
          <View className="mb-3 rounded-xl border border-sage/25 bg-sage/8 p-4">
            <Text className="mb-2 text-xs font-bold uppercase tracking-widest text-sage-deep">
              Recovery
            </Text>
            <View className="flex-row items-baseline gap-1.5">
              <Text className="font-bold text-sage" style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.body20 }}>
                −0.75
              </Text>
              <Text className="text-sm font-semibold text-sage-deep">pts / min</Text>
            </View>
            <Text className="mt-1.5 text-xs leading-4 text-ink-faint">
              Recovery can restore up to 30% of today's spent points. It softens the load, but can't refill an empty tank.
            </Text>
          </View>

          {/* Tank Size */}
          <View className="mb-4 rounded-xl border border-rule bg-paper-lift p-4">
            <Text className="mb-3 text-xs font-bold uppercase tracking-widest text-ink-faint">
              Tank Size
            </Text>
            <View className="mb-1.5 h-1.5 w-full overflow-hidden rounded-full bg-rule">
              <View
                className="h-full rounded-full"
                style={{ width: '100%', backgroundColor: '#5c8567', opacity: 0.55 }}
              />
            </View>
            <View className="mb-2 flex-row justify-between">
              <View>
                <Text className="text-xs font-bold text-sage-deep">120 pts</Text>
                <Text className="text-xs text-ink-faint">Level 1</Text>
              </View>
              {premium && (
                <View className="items-end">
                  <Text className="text-xs font-bold text-sage-deep">240 pts</Text>
                  <Text className="text-xs text-ink-faint">Max level</Text>
                </View>
              )}
            </View>
            <Text className="text-xs leading-4 text-ink-faint">
              {premium ? 'Tank size grows as your stamina level rises.' : 'Free tier tops out at Level 4.'}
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

  // FocusTankSheet renders this as a sibling of its parent DraggableSheet, and
  // on iOS that parent promotes itself into a native Modal (a separate native
  // layer the React tree's own zIndex cannot cross). Without the same
  // promotion here, this explanation opened invisibly underneath the sheet
  // (F-048). Presenting it in its own native Modal puts it above the already-
  // presented parent Modal, since it mounts after the parent is already open.
  if (Platform.OS === 'ios') {
    return (
      <Modal transparent visible animationType="none" presentationStyle="overFullScreen" onRequestClose={onClose}>
        {content}
      </Modal>
    );
  }

  return content;
}

type ModeColor = 'muted' | 'sage' | 'clay' | 'ember';

function ModeChip({ label, value, color }: { label: string; value: string; color: ModeColor }) {
  const styles: Record<ModeColor, { border: string; bg: string; text: string; sub: string }> = {
    muted:  { border: 'border-rule',      bg: 'bg-paper',      text: 'text-ink-mute',  sub: 'text-ink-faint' },
    sage:   { border: 'border-sage/30',   bg: 'bg-sage/10',    text: 'text-sage-deep', sub: 'text-sage-deep' },
    clay:   { border: 'border-clay/30',   bg: 'bg-clay/10',    text: 'text-clay-deep', sub: 'text-clay-deep' },
    ember:  { border: 'border-ember/30',  bg: 'bg-ember/10',   text: 'text-ember',     sub: 'text-ember' },
  };
  const s = styles[color];
  return (
    <View className={`flex-1 items-center rounded-lg border px-2 py-2 ${s.border} ${s.bg}`}>
      <Text className={`text-xs font-bold uppercase tracking-widest ${s.sub}`}>{label}</Text>
      <Text className={`mt-0.5 font-bold ${s.text}`} style={{ fontFamily: DISPLAY_FONT, ...TYPE_STYLES.body18 }}>
        {value}
      </Text>
    </View>
  );
}

