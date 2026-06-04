import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { MotionPressable } from './MotionPressable';

export function ConfirmSheet({
  visible,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  destructive = false,
}: {
  visible: boolean;
  title: string;
  description?: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  destructive?: boolean;
}) {
  if (!visible) return null;

  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 80 }}
    >
      <Pressable
        onPress={onCancel}
        style={{ flex: 1, backgroundColor: 'rgba(247,244,240,0.85)' }}
        accessibilityRole="button"
        accessibilityLabel="Dismiss"
      />
      <View className="rounded-t-2xl border border-rule bg-paper-lift px-5 pb-9 pt-5">
        <Text className="mb-1 text-lg font-bold text-ink">{title}</Text>
        {description ? (
          <Text className="mb-5 text-sm leading-5 text-ink-mute">{description}</Text>
        ) : (
          <View className="mb-5" />
        )}
        <MotionPressable
          onPress={onConfirm}
          accessibilityRole="button"
          className={`mb-2.5 min-h-[52px] items-center justify-center rounded-[14px] ${destructive ? 'bg-rust' : 'bg-ember'}`}
          pressScale={0.985}
        >
          <Text className="text-base font-bold text-paper">{confirmLabel}</Text>
        </MotionPressable>
        <MotionPressable
          onPress={onCancel}
          accessibilityRole="button"
          className="min-h-[52px] items-center justify-center rounded-[14px] border border-rule bg-paper"
          pressScale={0.985}
        >
          <Text className="text-base font-semibold text-ink-mute">{cancelLabel}</Text>
        </MotionPressable>
      </View>
    </View>
  );
}
