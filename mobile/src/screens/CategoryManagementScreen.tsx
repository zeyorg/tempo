import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Text, TextInput, View } from 'react-native';
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Trash2 } from 'lucide-react-native';
import { AppText, Button, IconButton, Screen, StatLabel } from '../components';
import { CATEGORY_COLOR_PALETTE, UNCATEGORISED_LABEL } from '../shared/constants/categories';
import {
  CATEGORY_NAME_MAX_LENGTH,
  CategoryNameRejection,
  moveCategory,
  pickDefaultCategoryColor,
  validateCategoryName,
} from '../shared/lib/categories';
import { MotionPressable } from '../shared/components/MotionPressable';
import { RepCategory } from '../shared/types';
import { createId } from '../id';
import { COLORS } from '../shared/lib/colors';

function alertRejection(rejection: CategoryNameRejection) {
  if (rejection === 'too_long') {
    Alert.alert?.('Name too long', `Use ${CATEGORY_NAME_MAX_LENGTH} characters or fewer.`);
    return;
  }
  if (rejection === 'reserved') {
    Alert.alert?.(
      'Name reserved',
      `"${UNCATEGORISED_LABEL}" is how Tempo labels reps with no category. Pick a different name.`,
    );
    return;
  }
  if (rejection === 'duplicate') {
    Alert.alert?.('Name in use', 'Pick a different category name.');
  }
}

function CategoryNameField({
  value,
  onChangeText,
  onBlur,
  label,
  placeholder,
  className = '',
}: {
  value: string;
  onChangeText: (value: string) => void;
  onBlur?: () => void;
  label: string;
  placeholder?: string;
  className?: string;
}) {
  const length = Array.from(value).length;
  const atLimit = length === CATEGORY_NAME_MAX_LENGTH;

  return (
    <View className={className}>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onBlur={onBlur}
        placeholder={placeholder}
        accessibilityLabel={label}
        accessibilityHint={`Maximum ${CATEGORY_NAME_MAX_LENGTH} characters`}
        placeholderTextColor="#a8a39d"
        maxLength={CATEGORY_NAME_MAX_LENGTH}
        className="h-12 rounded-lg border border-rule bg-paper-lift px-4 py-3 text-sm text-ink"
      />
      <AppText
        accessibilityLiveRegion={atLimit ? 'polite' : 'none'}
        accessibilityLabel={atLimit
          ? `Maximum ${CATEGORY_NAME_MAX_LENGTH} characters reached`
          : `${CATEGORY_NAME_MAX_LENGTH - length} characters remaining`}
        className={`mt-1 text-right text-xs ${atLimit ? 'text-clay-deep' : 'text-ink-faint'}`}
      >
        {length}/{CATEGORY_NAME_MAX_LENGTH}
      </AppText>
    </View>
  );
}

function ColorSwatch({
  color,
  selected,
  onPress,
}: {
  color: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <MotionPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`Color ${color}`}
      className={'h-10 w-10 items-center justify-center rounded-full border-2 ' + (selected ? 'border-ink' : 'border-transparent')}
    >
      <View className="h-8 w-8 rounded-full" style={{ backgroundColor: color }} />
    </MotionPressable>
  );
}

export function CategoryManagementView({
  categories,
  tombstonedNames = [],
  onSave,
  onBack,
}: {
  categories: RepCategory[];
  /** F-064: names still held by soft-deleted categories — kept out of `categories` (active-only) but still "taken" for duplicate checks. */
  tombstonedNames?: string[];
  onSave: (categories: RepCategory[]) => void;
  onBack: () => void;
}) {
  const [draft, setDraft] = useState<RepCategory[]>(() => [...categories]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingDraftName, setEditingDraftName] = useState('');
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<string>(() => pickDefaultCategoryColor(categories, CATEGORY_COLOR_PALETTE));
  const [showAdd, setShowAdd] = useState(false);

  useEffect(() => {
    setDraft([...categories]);
    setEditingId(current => current && !categories.some(category => category.id === current) ? null : current);
  }, [categories]);

  const editing = useMemo(() => draft.find(category => category.id === editingId) ?? null, [draft, editingId]);

  const persist = (next: RepCategory[]) => {
    setDraft(next);
    onSave(next);
  };

  const updateCategory = (id: string, patch: Partial<RepCategory>) => {
    persist(draft.map(category => (category.id === id ? { ...category, ...patch } : category)));
  };

  const startEdit = (id: string, currentName: string) => {
    setEditingId(id);
    setEditingDraftName(currentName);
  };

  const commitRename = (id: string) => {
    const trimmed = editingDraftName.trim();
    const original = draft.find(c => c.id === id)?.name ?? '';
    if (!trimmed || trimmed === original) return;
    const rejection = validateCategoryName(trimmed, draft, id, tombstonedNames);
    if (rejection) {
      alertRejection(rejection);
      setEditingDraftName(original);
      return;
    }
    updateCategory(id, { name: trimmed });
  };

  const deleteCategory = (id: string) => {
    const target = draft.find(category => category.id === id);
    if (!target) return;
    const runDelete = () => persist(draft.filter(category => category.id !== id));
    if (Alert.alert) {
      Alert.alert(
        `Delete "${target.name}"?`,
        'Reps tagged to this category stay in your log as Uncategorised.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Delete', style: 'destructive', onPress: runDelete },
        ],
      );
      return;
    }
    runDelete();
  };

  const addCategory = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const rejection = validateCategoryName(trimmed, draft, undefined, tombstonedNames);
    if (rejection) {
      alertRejection(rejection);
      return;
    }
    persist([...draft, { id: createId(), name: trimmed, color: newColor }]);
    setNewName('');
    setNewColor(pickDefaultCategoryColor(draft, CATEGORY_COLOR_PALETTE));
    setShowAdd(false);
  };

  return (
    <Screen>
      <View className="mb-6 flex-row items-center justify-between">
        <IconButton icon={ArrowLeft} label="Back" onPress={onBack} />
        <Text className="text-lg font-bold text-ink">Rep categories</Text>
        <View className="h-10 w-10" />
      </View>

      <AppText className="mb-5 text-sm leading-5 text-ink-mute">
        Tag reps to see return rate by project. Deleting a category never removes reps. They show as Uncategorised.
      </AppText>

      <View className="mb-4 rounded-2xl border border-rule bg-paper-lift">
        {draft.map((category, index) => {
          const isEditing = editingId === category.id;
          return (
            <View key={category.id} className={'px-4 py-3 ' + (index < draft.length - 1 ? 'border-b border-rule' : '')}>
              <View className="flex-row items-center gap-3">
                <View className="h-3 w-3 rounded-full" style={{ backgroundColor: category.color }} />
                {isEditing ? (
                  <CategoryNameField
                    value={editingDraftName}
                    onChangeText={setEditingDraftName}
                    onBlur={() => commitRename(category.id)}
                    label={`Rename ${category.name}`}
                    className="flex-1"
                  />
                ) : (
                  <MotionPressable
                    onPress={() => startEdit(category.id, category.name)}
                    accessibilityRole="button"
                    accessibilityLabel={`Rename ${category.name}`}
                    className="min-h-11 flex-1 justify-center"
                  >
                    <Text className="text-base font-semibold text-ink">{category.name}</Text>
                  </MotionPressable>
                )}
                <View className="flex-row items-center gap-1">
                  {index > 0 && (
                    <IconButton
                      icon={ArrowUp}
                      label="Move up"
                      onPress={() => persist(moveCategory(draft, category.id, 'up'))}
                    />
                  )}
                  {index < draft.length - 1 && (
                    <IconButton
                      icon={ArrowDown}
                      label="Move down"
                      onPress={() => persist(moveCategory(draft, category.id, 'down'))}
                    />
                  )}
                  <IconButton icon={Trash2} label={`Delete ${category.name}`} onPress={() => deleteCategory(category.id)} />
                </View>
              </View>

              {isEditing && (
                <View className="mt-3">
                  <StatLabel>Color</StatLabel>
                  <View className="mt-2 flex-row flex-wrap gap-2">
                    {CATEGORY_COLOR_PALETTE.map(color => (
                      <ColorSwatch
                        key={color}
                        color={color}
                        selected={category.color === color}
                        onPress={() => updateCategory(category.id, { color })}
                      />
                    ))}
                  </View>
                </View>
              )}
            </View>
          );
        })}
      </View>

      {showAdd ? (
        <View className="mb-5 rounded-2xl border border-ember/25 bg-ember/5 p-4">
          <StatLabel>New category</StatLabel>
          <CategoryNameField
            value={newName}
            onChangeText={setNewName}
            label="New category name"
            placeholder="e.g. Client work"
            className="mb-3"
          />
          <StatLabel>Color</StatLabel>
          <View className="mb-4 mt-2 flex-row flex-wrap gap-2">
            {CATEGORY_COLOR_PALETTE.map(color => (
              <ColorSwatch
                key={color}
                color={color}
                selected={newColor === color}
                onPress={() => setNewColor(color)}
              />
            ))}
          </View>
          <View className="flex-row gap-3">
            <Button variant="ghost" onPress={() => setShowAdd(false)} className="flex-1">Cancel</Button>
            <Button onPress={addCategory} disabled={!newName.trim()} className="flex-1">Add</Button>
          </View>
        </View>
      ) : (
        <MotionPressable
          onPress={() => {
            setNewColor(pickDefaultCategoryColor(draft, CATEGORY_COLOR_PALETTE));
            setShowAdd(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Add category"
          className="mb-5 min-h-11 flex-row items-center justify-center gap-2 rounded-xl border border-dashed border-rule bg-paper-lift px-4 py-3"
        >
          <Plus size={16} color={COLORS.inkSoft} />
          <Text className="text-sm font-semibold text-ink-mute">Add category</Text>
        </MotionPressable>
      )}

      {editing && (
        <AppText className="text-xs text-ink-faint">Tap the name to rename · pick a color while editing</AppText>
      )}
    </Screen>
  );
}
