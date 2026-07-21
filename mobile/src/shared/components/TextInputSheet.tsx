import React, { useEffect, useState } from 'react';
import { Keyboard, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MotionPressable } from './MotionPressable';
import { DraggableSheet } from './DraggableSheet';
import {
  changeTextInputSheet,
  openTextInputSheet,
  submitTextInputSheet,
  TextInputSheetConfig,
} from './textInputSheetInput';

export interface TextInputSheetProps<T> {
  visible: boolean;
  config: TextInputSheetConfig<T>;
  /** Prefilled text when the sheet opens. */
  initialValue?: string;
  /** Called with the parsed value only when input passes `config.parse`. */
  onSubmit: (value: T) => void;
  /** Called on cancel, backdrop tap, or drag-dismiss. Never changes saved data. */
  onCancel: () => void;
}

/**
 * In-app text entry sheet. Replaces `Alert.prompt` (iOS-only) and
 * `window.prompt` (web-only) so text entry works identically on every platform,
 * Android included.
 */
export function TextInputSheet<T>({
  visible,
  config,
  initialValue = '',
  onSubmit,
  onCancel,
}: TextInputSheetProps<T>) {
  const insets = useSafeAreaInsets();
  const [state, setState] = useState(() => openTextInputSheet(initialValue));
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    if (visible) setState(openTextInputSheet(initialValue));
    // Reset only when the sheet opens; typing must not be clobbered by re-renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', event =>
      setKeyboardHeight(event.endCoordinates?.height ?? 0),
    );
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const handleSubmit = () => {
    const result = submitTextInputSheet(state, config, onSubmit);
    setState(result.state);
    if (result.accepted) {
      Keyboard.dismiss();
      onCancel();
    }
  };

  const handleCancel = () => {
    Keyboard.dismiss();
    onCancel();
  };

  return (
    <DraggableSheet
      visible={visible}
      onClose={handleCancel}
      zIndex={90}
      backdropColor="rgba(247,244,240,0.85)"
      accessibilityLabel="Dismiss"
      sheetClassName="rounded-t-2xl border border-rule bg-paper-lift px-5"
      sheetStyle={{ paddingBottom: Math.max(36, insets.bottom + 12) + keyboardHeight }}
    >
      <Text className="mb-1 text-lg font-bold text-ink">{config.title}</Text>
      {config.description ? (
        <Text className="mb-4 text-sm leading-5 text-ink-mute">{config.description}</Text>
      ) : (
        <View className="mb-4" />
      )}
      <TextInput
        value={state.value}
        onChangeText={text => setState(prev => changeTextInputSheet(prev, text))}
        placeholder={config.placeholder}
        placeholderTextColor="#a89e94"
        keyboardType={config.keyboardType}
        multiline={config.multiline}
        autoFocus
        accessibilityLabel={config.title}
        onSubmitEditing={config.multiline ? undefined : handleSubmit}
        returnKeyType="done"
        className={`mb-2 rounded-[14px] border bg-paper px-4 py-3 text-base text-ink ${
          state.error ? 'border-rust' : 'border-rule'
        }`}
        style={config.multiline ? { minHeight: 88, textAlignVertical: 'top' } : undefined}
      />
      <Text className="mb-3 min-h-[18px] text-xs text-rust">{state.error ?? ''}</Text>
      <MotionPressable
        onPress={handleSubmit}
        accessibilityRole="button"
        className="mb-3 min-h-[52px] items-center justify-center rounded-[14px] bg-ember"
        pressScale={0.985}
      >
        <Text className="text-base font-bold text-paper">{config.confirmLabel}</Text>
      </MotionPressable>
      <MotionPressable
        onPress={handleCancel}
        accessibilityRole="button"
        className="min-h-[52px] items-center justify-center rounded-[14px] border border-rule bg-paper"
        pressScale={0.985}
      >
        <Text className="text-base font-semibold text-ink-mute">{config.cancelLabel}</Text>
      </MotionPressable>
    </DraggableSheet>
  );
}
