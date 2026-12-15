import React, { useState } from 'react';
import { Modal, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Check, ChevronDown, ChevronUp, Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react-native';
import { Button, IconButton, Screen, StatLabel, TextField } from '../components';
import { RitualItem, RitualState, UserPreferences } from '../shared/types';
import { MotionPressable } from '../shared/components/MotionPressable';
import { UpgradePaywallSheet } from '../shared/components/UpgradePaywallSheet';
import { PaywallPlan } from '../shared/constants/paywall';
import { type RevenueCatPlanDetails, type RevenueCatResult } from '../modules/revenueCat';
import { isPremiumUser } from '../shared/lib/premium';
import { buildRitualState, getFocusRitualItems, RESET_RITUAL_ITEMS } from '../shared/lib/ritual';
import { fireHaptic } from '../shared/lib/haptics';
import { COLORS } from '../shared/lib/colors';
import { createId } from '../id';

function RitualRow({
  label,
  sub,
  checked,
  active,
  onToggle,
}: {
  label: string;
  sub?: string;
  checked: boolean;
  active: boolean;
  onToggle: () => void;
}) {
  return (
    <MotionPressable
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      className={
        'mb-3 flex-row items-center gap-4 rounded-2xl border p-4 ' +
        (checked ? 'border-sage/25 bg-sage/5' : active ? 'border-ember/40 bg-paper-lift' : 'border-rule bg-paper-lift/70')
      }
    >
      <View
        className={
          'h-8 w-8 items-center justify-center rounded-full border-2 ' +
          (checked ? 'border-sage/70 bg-sage/80' : active ? 'border-ember bg-paper' : 'border-rule bg-paper')
        }
      >
        {checked && <Check size={16} color={COLORS.paper} strokeWidth={3} />}
      </View>
      <View className="flex-1">
        <Text className={'text-base ' + (checked ? 'font-semibold text-ink-mute' : active ? 'font-bold text-ink' : 'font-semibold text-ink')}>
          {label}
        </Text>
        {sub ? (
          <Text className={'mt-0.5 text-xs leading-4 ' + (checked ? 'text-ink-faint' : 'text-ink-mute')}>{sub}</Text>
        ) : null}
      </View>
    </MotionPressable>
  );
}

function RitualEditorSheet({
  visible,
  initialItems,
  onClose,
  onSave,
}: {
  visible: boolean;
  initialItems: RitualItem[];
  onClose: () => void;
  onSave: (items: RitualItem[]) => void;
}) {
  const [items, setItems] = useState<RitualItem[]>(initialItems);
  const [newLabel, setNewLabel] = useState('');

  // Reset the draft to the latest saved items each time the sheet is opened.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible && !wasVisible) {
    setItems(initialItems);
    setNewLabel('');
    setWasVisible(true);
  } else if (!visible && wasVisible) {
    setWasVisible(false);
  }

  const moveItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const next = items.slice();
    [next[index], next[target]] = [next[target], next[index]];
    setItems(next);
    fireHaptic('start');
  };

  const removeItem = (index: number) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, i) => i !== index));
    fireHaptic('start');
  };

  const addItem = () => {
    const label = newLabel.trim();
    if (!label) return;
    setItems([...items, { id: createId(), label }]);
    setNewLabel('');
    fireHaptic('complete');
  };

  const handleSave = () => {
    if (items.length === 0) return;
    onSave(items);
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.paper }} edges={['top', 'bottom']}>
        <Screen>
          <View className="mb-6 flex-row items-center justify-between">
            <IconButton icon={X} label="Cancel" onPress={onClose} />
            <Text className="text-lg font-bold text-ink">Edit checklist</Text>
            <View className="h-11 w-11" />
          </View>

          <Text className="mb-6 text-sm leading-5 text-ink-mute">
            Add, remove, or reorder what you check before a rep starts.
          </Text>

          <StatLabel>Your items</StatLabel>
          <View className="mb-5">
            {items.map((item, index) => (
              <View
                key={item.id}
                className="mb-2 flex-row items-center gap-3 rounded-xl border border-rule bg-paper-lift p-3"
              >
                <View className="flex-1">
                  <Text className="text-sm font-bold text-ink">{item.label}</Text>
                  {item.sub ? <Text className="mt-0.5 text-xs text-ink-mute">{item.sub}</Text> : null}
                </View>
                <View className="flex-row items-center gap-1">
                  <MotionPressable
                    onPress={() => moveItem(index, -1)}
                    disabled={index === 0}
                    accessibilityRole="button"
                    accessibilityLabel={`Move ${item.label} up`}
                    hitSlop={6}
                    className={'h-9 w-9 items-center justify-center rounded-lg ' + (index === 0 ? 'opacity-30' : '')}
                  >
                    <ChevronUp size={16} color={COLORS.inkMute} />
                  </MotionPressable>
                  <MotionPressable
                    onPress={() => moveItem(index, 1)}
                    disabled={index === items.length - 1}
                    accessibilityRole="button"
                    accessibilityLabel={`Move ${item.label} down`}
                    hitSlop={6}
                    className={'h-9 w-9 items-center justify-center rounded-lg ' + (index === items.length - 1 ? 'opacity-30' : '')}
                  >
                    <ChevronDown size={16} color={COLORS.inkMute} />
                  </MotionPressable>
                  <MotionPressable
                    onPress={() => removeItem(index)}
                    disabled={items.length <= 1}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${item.label}`}
                    hitSlop={6}
                    className={'h-9 w-9 items-center justify-center rounded-lg ' + (items.length <= 1 ? 'opacity-30' : '')}
                  >
                    <Trash2 size={16} color={COLORS.rust} />
                  </MotionPressable>
                </View>
              </View>
            ))}
          </View>

          <StatLabel>Add an item</StatLabel>
          <View className="mb-8 flex-row items-center gap-2">
            <TextField
              value={newLabel}
              onChangeText={setNewLabel}
              placeholder="e.g. Water bottle filled"
              className="flex-1"
            />
            <MotionPressable
              onPress={addItem}
              disabled={!newLabel.trim()}
              accessibilityRole="button"
              accessibilityLabel="Add checklist item"
              className={'h-12 w-12 items-center justify-center rounded-lg bg-ember ' + (!newLabel.trim() ? 'opacity-40' : '')}
            >
              <Plus size={20} color={COLORS.paper} />
            </MotionPressable>
          </View>

          <Button onPress={handleSave} disabled={items.length === 0}>
            Save checklist
          </Button>
        </Screen>
      </SafeAreaView>
    </Modal>
  );
}

export function RitualView({
  onStart,
  onBack,
  isRecovery = false,
  countableRepCount = 0,
  preferences,
  onUpdateRitualItems,
  onUpgrade,
  onRestorePurchases,
  hasPremiumEntitlement = false,
  revenueCatPlanDetails,
}: {
  onStart: (ritual: RitualState) => void;
  onBack: () => void;
  isRecovery?: boolean;
  countableRepCount?: number;
  preferences?: UserPreferences;
  onUpdateRitualItems?: (items: RitualItem[]) => void;
  onUpgrade?: (plan: PaywallPlan) => Promise<RevenueCatResult | void>;
  onRestorePurchases?: () => Promise<RevenueCatResult>;
  hasPremiumEntitlement?: boolean;
  revenueCatPlanDetails?: RevenueCatPlanDetails | null;
}) {
  const isPro = isPremiumUser(preferences, hasPremiumEntitlement);
  const focusItems = getFocusRitualItems(preferences);
  const visibleRituals = isRecovery ? RESET_RITUAL_ITEMS : focusItems;

  const [ritual, setRitual] = useState<RitualState>(() => buildRitualState(visibleRituals, false));
  const [editorOpen, setEditorOpen] = useState(false);
  const [paywallOpen, setPaywallOpen] = useState(false);

  const allChecked = visibleRituals.every(item => ritual[item.id]);
  const firstIncompleteId = visibleRituals.find(item => !ritual[item.id])?.id;
  const canSkipRitual = !isRecovery && countableRepCount >= 30;

  const toggle = (id: string) => {
    const next = { ...ritual, [id]: !ritual[id] };
    const isUnlocking = !ritual[id] && visibleRituals.every(item => next[item.id]);

    fireHaptic('start');
    if (isUnlocking) fireHaptic('complete');

    setRitual(next);
  };

  const skipRitual = () => {
    onStart(buildRitualState(visibleRituals, true));
  };

  const handleEditPress = () => {
    if (isPro) {
      setEditorOpen(true);
    } else {
      setPaywallOpen(true);
    }
  };

  const handleSaveRitualItems = (items: RitualItem[]) => {
    onUpdateRitualItems?.(items);
    setEditorOpen(false);
    // Re-check anything already checked that survived the edit; reset the rest.
    setRitual(prev => {
      const next: RitualState = {};
      items.forEach(item => { next[item.id] = prev[item.id] ?? false; });
      return next;
    });
  };

  return (
    <>
      <Screen>
        <View className="mb-8 flex-row items-center justify-between">
          <IconButton icon={ArrowLeft} label="Back" onPress={onBack} />
          <Text className="text-lg font-bold text-ink">{isRecovery ? 'Reset ritual' : 'Pre-rep ritual'}</Text>
          <View className="h-10 w-10" />
        </View>

        <Text className="mb-2 text-2xl font-bold text-ink">{isRecovery ? 'Downshift first.' : 'Set the stage.'}</Text>
        <Text className="mb-6 text-sm leading-5 text-ink-mute">
          {isRecovery
            ? 'One check before the reset starts. Keep it easy enough to actually happen.'
            : 'Check each one before the clock starts. This is how you train, not just track.'}
        </Text>

        {!isRecovery && (
          <View className="mb-3 flex-row flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <StatLabel className="mb-0">Your checklist</StatLabel>
            <MotionPressable
              onPress={handleEditPress}
              accessibilityRole="button"
              accessibilityLabel={isPro ? 'Edit ritual checklist' : 'Edit ritual checklist, Pro feature'}
              className="flex-row items-center gap-1 rounded-md px-2 py-1"
            >
              {!isPro && <Sparkles size={12} color={COLORS.rust} />}
              <Pencil size={12} color={COLORS.inkSoft} />
              <Text className="text-xs font-semibold text-ink-mute">Edit</Text>
            </MotionPressable>
          </View>
        )}

        <View>
          {visibleRituals.map(item => (
            <RitualRow
              key={item.id}
              label={item.label}
              sub={item.sub}
              checked={ritual[item.id]}
              active={firstIncompleteId === item.id}
              onToggle={() => toggle(item.id)}
            />
          ))}
        </View>

        {canSkipRitual && (
          <View className="mt-2 items-center">
            <Button variant="ghost" onPress={skipRitual} className="min-h-0 py-2">
              Skip ritual
            </Button>
            <Text className="mt-1 text-center text-xs leading-4 text-ink-faint">
              You've built the habit. Skip when you don't need the reminder.
            </Text>
          </View>
        )}

        <View className="mt-8">
          <Button disabled={!allChecked} onPress={() => onStart(ritual)}>
            {isRecovery ? 'Start Reset' : 'Start Rep'}
          </Button>
          {allChecked ? (
            <Text className="mt-3 text-center text-xs font-semibold text-sage-deep">The stage is set.</Text>
          ) : (
            <Text className="mt-3 text-center text-xs text-ink-faint">
              {isRecovery ? 'Take the grounding check to begin.' : 'Check each one to begin.'}
            </Text>
          )}
        </View>
      </Screen>

      <RitualEditorSheet
        visible={editorOpen}
        initialItems={focusItems}
        onClose={() => setEditorOpen(false)}
        onSave={handleSaveRitualItems}
      />
      <UpgradePaywallSheet
        surface="ritual"
        visible={paywallOpen}
        hasPremiumEntitlement={hasPremiumEntitlement}
        onClose={() => setPaywallOpen(false)}
        onPurchase={onUpgrade}
        onRestorePurchases={onRestorePurchases}
        revenueCatPlanDetails={revenueCatPlanDetails}
      />
    </>
  );
}
