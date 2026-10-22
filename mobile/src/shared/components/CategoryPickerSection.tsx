import React from 'react';
import { Text, View } from 'react-native';
import { Settings2 } from 'lucide-react-native';
import { StatLabel } from '../../components';
import { isPremiumUser } from '../lib/premium';
import { RepCategory, UserPreferences } from '../types';
import { MotionPressable } from './MotionPressable';
import { PremiumLockedRow } from './PremiumSignal';
import { COLORS } from '../lib/colors';

export function CategoryPickerSection({
  categories,
  selectedName,
  onSelect,
  preferences,
  hasPremiumEntitlement = false,
  onManage,
  onLockedPress,
}: {
  categories: RepCategory[];
  selectedName: string | null;
  onSelect: (name: string | null) => void;
  preferences?: UserPreferences;
  hasPremiumEntitlement?: boolean;
  onManage?: () => void;
  onLockedPress: () => void;
}) {
  const premium = isPremiumUser(preferences, hasPremiumEntitlement);

  if (!premium) {
    return (
      <View className="mb-5">
        <StatLabel>Category</StatLabel>
        <PremiumLockedRow
          title="Tag this rep"
          detail="Unlock per-category return patterns and see which projects pull you back fastest."
          actionLabel="Unlock pattern"
          onPress={onLockedPress}
          accessibilityLabel="Unlock rep categories with Premium"
          className="mt-2"
        />
      </View>
    );
  }

  return (
    <View className="mb-5">
      <View className="mb-2 flex-row items-center justify-between">
        <StatLabel className="mb-0">Category</StatLabel>
        {onManage && (
          <MotionPressable
            onPress={onManage}
            accessibilityRole="button"
            accessibilityLabel="Manage categories"
            className="flex-row items-center gap-1 rounded-md px-2 py-1"
          >
            <Settings2 size={12} color={COLORS.inkSoft} />
            <Text className="text-xs font-semibold text-ink-mute">Manage</Text>
          </MotionPressable>
        )}
      </View>
      <View className="flex-row flex-wrap gap-2">
        <CategoryChip
          label="None"
          color={null}
          active={!selectedName}
          onPress={() => onSelect(null)}
        />
        {categories.map(category => (
          <CategoryChip
            key={category.id}
            label={category.name}
            color={category.color}
            active={selectedName === category.name}
            onPress={() => onSelect(category.name)}
          />
        ))}
      </View>
    </View>
  );
}

function CategoryChip({
  label,
  color,
  active,
  onPress,
}: {
  label: string;
  color: string | null;
  active: boolean;
  onPress: () => void;
}) {
  const borderStyle = color && active ? { borderColor: color } : undefined;
  return (
    <MotionPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
      className={
        'min-h-10 flex-row items-center gap-2 rounded-full border px-3 py-2 ' +
        (active ? 'bg-paper border-ember' : 'border-rule bg-paper-lift')
      }
      style={borderStyle}
    >
      {color && <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />}
      <Text className={'text-sm font-semibold ' + (active ? 'text-ink' : 'text-ink-mute')}>{label}</Text>
    </MotionPressable>
  );
}
