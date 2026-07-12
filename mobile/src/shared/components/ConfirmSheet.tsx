import React from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MotionPressable } from './MotionPressable';
import { DraggableSheet } from './DraggableSheet';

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
  const insets = useSafeAreaInsets();
  return (
    <DraggableSheet
      visible={visible}
      onClose={onCancel}
      fullDrag
      pointerEventsBoxNone
      zIndex={80}
      backdropColor="rgba(247,244,240,0.85)"
      accessibilityLabel="Dismiss"
      sheetClassName="rounded-t-2xl border border-rule bg-paper-lift px-5"
      sheetStyle={{ paddingBottom: Math.max(36, insets.bottom + 12) }}
    >
        <Text className="mb-1 text-lg font-bold text-ink">{title}</Text>
        {description ? (
          <Text className="mb-5 text-sm leading-5 text-ink-mute">{description}</Text>
        ) : (
          <View className="mb-5" />
        )}
        <MotionPressable
          onPress={onConfirm}
          accessibilityRole="button"
          className={`mb-3 min-h-[52px] items-center justify-center rounded-[14px] ${destructive ? 'bg-rust' : 'bg-ember'}`}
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
    </DraggableSheet>
  );
}
