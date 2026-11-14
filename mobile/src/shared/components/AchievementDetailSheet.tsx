import React from 'react';
import { Image, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Lock, Trophy } from 'lucide-react-native';
import { DraggableSheet } from './DraggableSheet';
import { Achievement } from '../lib/achievements';
import { ACHIEVEMENT_IMAGES, ACHIEVEMENT_CATEGORY } from '../lib/achievementDisplay';
import { DISPLAY_FONT_BOLD } from '../lib/fonts';

const RULE = '#ddd4c4';
const INK_SOFT = '#867f78';
const INK_SOFT_STRONG = '#6f6860';
const INK_FAINT = '#3d3530';

export function AchievementDetailSheet({
  achievement,
  visible,
  onClose,
}: {
  achievement: Achievement | null;
  visible: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const category = achievement ? ACHIEVEMENT_CATEGORY[achievement.id] : undefined;
  const image = achievement ? ACHIEVEMENT_IMAGES[achievement.id] : undefined;
  const accent = achievement?.unlocked ? category?.color ?? INK_SOFT : INK_SOFT;
  const labelColor = achievement?.unlocked ? category?.textColor ?? INK_SOFT_STRONG : INK_SOFT_STRONG;

  return (
    <DraggableSheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel="Close achievement detail"
      backdropColor="rgba(20,14,10,0.48)"
      sheetStyle={{
        backgroundColor: '#f8f2e6',
        borderTopLeftRadius: 26,
        borderTopRightRadius: 26,
        overflow: 'hidden',
      }}
    >
      {achievement && (
        <View style={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: Math.max(28, insets.bottom + 12), alignItems: 'center' }}>
          <Text
            style={{
              fontSize: 12,
              fontWeight: '700',
              letterSpacing: 1.8,
              color: labelColor,
              textTransform: 'uppercase',
              marginBottom: 16,
            }}
          >
            {category?.label ?? 'Training record'}
          </Text>

          <View style={{ width: 104, height: 130, alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
            {image ? (
              <Image
                source={image}
                resizeMode="contain"
                style={{ width: 96, height: 120, opacity: achievement.unlocked ? 1 : 0.35 }}
              />
            ) : (
              <Trophy size={48} color={accent} strokeWidth={1.6} style={{ opacity: achievement.unlocked ? 1 : 0.35 }} />
            )}
            {achievement.unlocked ? (
              <View style={{ position: 'absolute', right: 2, top: 4, height: 26, width: 26, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#5c8567' }}>
                <Check size={14} color="#f8f2e6" strokeWidth={2.6} />
              </View>
            ) : (
              <View style={{ position: 'absolute', right: 2, top: 4, height: 26, width: 26, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#867f78' }}>
                <Lock size={13} color="#f8f2e6" strokeWidth={2.2} />
              </View>
            )}
          </View>

          <Text style={{ fontFamily: DISPLAY_FONT_BOLD, fontSize: 20, color: '#1e1714', marginBottom: 8, textAlign: 'center' }}>
            {achievement.title}
          </Text>
          <Text style={{ fontSize: 13, lineHeight: 19, color: INK_FAINT, textAlign: 'center', marginBottom: 20, maxWidth: 260 }}>
            {achievement.description}
          </Text>

          {achievement.target > 1 && (
            <View style={{ width: '100%' }}>
              <Text style={{ fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1, color: INK_FAINT, marginBottom: 8, textAlign: 'center' }}>
                {achievement.progress}/{achievement.target}
              </Text>
              <View style={{ flexDirection: 'row', columnGap: 5 }}>
                {Array.from({ length: achievement.target }).map((_, i) => (
                  <View
                    key={i}
                    style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: i < achievement.progress ? accent : RULE }}
                  />
                ))}
              </View>
            </View>
          )}
        </View>
      )}
    </DraggableSheet>
  );
}
