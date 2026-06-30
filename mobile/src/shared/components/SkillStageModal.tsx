import React from 'react';
import { Modal, Text, View } from 'react-native';
import { SkillStage } from '../lib/achievements';
import { MotionPressable } from './MotionPressable';

export function SkillStageModal({
  stage,
  visible,
  onClose,
}: {
  stage: SkillStage | null;
  visible: boolean;
  onClose: () => void;
}) {
  if (!stage) return null;
  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onClose}>
      <MotionPressable pressScale={0.985} onPress={onClose} className="flex-1 items-center justify-center bg-paper/90 px-6">
        <MotionPressable pressScale={0.985} onPress={() => undefined} className="w-full rounded-2xl border border-rule bg-paper-lift p-6" style={{ maxWidth: 360 }}>
          <Text className="mb-1 text-xs font-bold uppercase tracking-widest text-ember">
            Stage · {stage.label}
          </Text>
          <Text className="mb-3 text-2xl font-semibold text-ink">{stage.title}</Text>
          <Text className="mb-4 text-sm leading-5 text-ink-mute">{stage.description}</Text>
          <View className="mb-4 rounded-lg border border-rule bg-paper p-3">
            <Text className="mb-1 text-[10px] font-bold uppercase tracking-widest text-ink-faint">Progress</Text>
            <Text className="text-sm font-semibold text-ink">{stage.progressLabel}</Text>
          </View>
          <View className="mb-4 rounded-lg border border-sage/40 bg-sage/10 p-3">
            <Text className="mb-1 text-[10px] font-bold uppercase tracking-widest text-sage">Next action</Text>
            <Text className="text-sm leading-5 text-ink">{stage.nextAction}</Text>
          </View>
          <MotionPressable pressScale={0.93} onPress={onClose} className="min-h-12 items-center justify-center rounded-xl bg-ember px-4 py-3">
            <Text className="text-center text-base font-semibold text-paper">Got it</Text>
          </MotionPressable>
        </MotionPressable>
      </MotionPressable>
    </Modal>
  );
}
