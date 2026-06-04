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
      <View
        style={{
          borderTopLeftRadius: 20,
          borderTopRightRadius: 20,
          borderWidth: 1,
          borderColor: 'rgba(209,202,191,0.6)',
          backgroundColor: '#f0ece6',
          paddingHorizontal: 20,
          paddingBottom: 36,
          paddingTop: 20,
        }}
      >
        <Text style={{ fontSize: 18, fontWeight: '700', color: '#2a2521', marginBottom: 4 }}>
          {title}
        </Text>
        {description ? (
          <Text style={{ fontSize: 13, color: '#6a635d', marginBottom: 20 }}>{description}</Text>
        ) : (
          <View style={{ marginBottom: 20 }} />
        )}
        <MotionPressable
          onPress={onConfirm}
          accessibilityRole="button"
          style={{
            minHeight: 52,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 14,
            backgroundColor: destructive ? '#c2380a' : '#2a2521',
            marginBottom: 10,
          }}
          pressScale={0.985}
        >
          <Text style={{ fontSize: 16, fontWeight: '700', color: '#f7f4f0' }}>{confirmLabel}</Text>
        </MotionPressable>
        <MotionPressable
          onPress={onCancel}
          accessibilityRole="button"
          style={{
            minHeight: 52,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 14,
            borderWidth: 1,
            borderColor: 'rgba(209,202,191,0.6)',
            backgroundColor: '#f7f4f0',
          }}
          pressScale={0.985}
        >
          <Text style={{ fontSize: 16, fontWeight: '600', color: '#6a635d' }}>{cancelLabel}</Text>
        </MotionPressable>
      </View>
    </View>
  );
}
