import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, useWindowDimensions, View, ViewStyle } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { motion, useReducedMotionPreference } from '../lib/motion';
import {
  DEFAULT_DISMISS_DISTANCE,
  DEFAULT_DISMISS_VELOCITY,
  resolveSheetDragOffset,
  shouldDismissSheet,
} from '../lib/sheetGesture';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface DraggableSheetProps {
  visible: boolean;
  /** Called once the sheet should be considered dismissed (drag past threshold, flick, or backdrop tap). */
  onClose: () => void;
  /**
   * Header content rendered inside the drag zone, directly under the grab handle.
   * Grabbing here (or the handle) drags the sheet. Leave the scrolling body in `children`.
   */
  grip?: React.ReactNode;
  /** Body rendered below the drag zone. Not draggable, so an inner ScrollView keeps working. */
  children?: React.ReactNode;
  /** Make the entire sheet draggable. Use for short sheets with no scroll region. */
  fullDrag?: boolean;
  showHandle?: boolean;
  handleClassName?: string;
  sheetClassName?: string;
  sheetStyle?: ViewStyle;
  containerStyle?: ViewStyle;
  backdropColor?: string;
  backdropClassName?: string;
  zIndex?: number;
  /** How far (px) the sheet must be dragged down to dismiss on release. */
  dismissDistance?: number;
  /** Downward flick velocity (px/s) that dismisses regardless of distance. */
  dismissVelocity?: number;
  accessibilityLabel?: string;
  /** Let touches pass through the overlay outside the sheet (small sheets that sit over live UI). */
  pointerEventsBoxNone?: boolean;
  /** Present above an existing native modal instead of relying on local z-index. */
  presentInModal?: boolean;
}

export function DraggableSheet({
  visible,
  onClose,
  grip,
  children,
  fullDrag = false,
  showHandle = true,
  handleClassName = 'bg-rule',
  sheetClassName,
  sheetStyle,
  containerStyle,
  backdropColor = 'rgba(20,14,10,0.5)',
  backdropClassName,
  zIndex = 100,
  dismissDistance = DEFAULT_DISMISS_DISTANCE,
  dismissVelocity = DEFAULT_DISMISS_VELOCITY,
  accessibilityLabel = 'Close sheet',
  pointerEventsBoxNone = false,
  presentInModal = false,
}: DraggableSheetProps) {
  const reduceMotion = useReducedMotionPreference();
  const { height: windowHeight } = useWindowDimensions();
  const [rendered, setRendered] = useState(visible);
  const translateY = useSharedValue(windowHeight);
  const sheetHeight = useSharedValue(windowHeight);
  // Sheet position captured at the start of each drag gesture (F-117 below).
  const dragStartOffset = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      setRendered(true);
      translateY.value = withTiming(0, {
        duration: reduceMotion ? 0 : motion.duration.standard,
        easing: motion.easing.out,
      });
    } else if (rendered) {
      translateY.value = withTiming(
        sheetHeight.value || windowHeight,
        { duration: reduceMotion ? 0 : motion.duration.standard, easing: motion.easing.inOut },
        finished => {
          if (finished) runOnJS(setRendered)(false);
        },
      );
    }
    // Drive enter/exit purely off `visible`; `rendered` is read as the latest closure value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const pan = Gesture.Pan()
    .activeOffsetY([-15, 15])
    .failOffsetX([-24, 24])
    .onStart(() => {
      // Capture the sheet's current position as the base for this drag.
      // Without this, onUpdate wrote the gesture's raw translationY straight
      // into translateY -- grabbing the sheet mid-animation (e.g. still
      // sliding in, or mid spring-back from a rejected dismiss) snapped it
      // instantly to a position relative to 0, not to where it actually was
      // (F-117).
      dragStartOffset.value = translateY.value;
    })
    .onUpdate(event => {
      translateY.value = dragStartOffset.value + resolveSheetDragOffset(event.translationY);
    })
    .onEnd(event => {
      if (shouldDismissSheet(event.translationY, event.velocityY, dismissDistance, dismissVelocity)) {
        translateY.value = withTiming(
          sheetHeight.value || windowHeight,
          { duration: reduceMotion ? 0 : motion.duration.exit, easing: motion.easing.inOut },
          finished => {
            if (finished) {
              // Unmount directly from here instead of relying on the
              // `visible` prop flipping back through the effect below --
              // that path replayed a second, redundant close animation
              // before it finally unmounted, leaving an invisible
              // touch-absorbing overlay mounted for the extra duration
              // (F-118). Setting `rendered` false here first means that
              // once `onClose` flips `visible`, the effect's
              // `else if (rendered)` branch is already false and does
              // nothing.
              runOnJS(setRendered)(false);
              runOnJS(onClose)();
            }
          },
        );
      } else {
        translateY.value = withSpring(0, { damping: 20, stiffness: 220, mass: 0.6 });
      }
    });

  const sheetAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const backdropAnimStyle = useAnimatedStyle(() => {
    const progress = sheetHeight.value > 0 ? translateY.value / sheetHeight.value : 0;
    return { opacity: interpolate(progress, [0, 1], [1, 0], Extrapolation.CLAMP) };
  });

  if (!rendered) return null;

  const Handle = showHandle ? (
    <View className="items-center pb-2 pt-3">
      <View className={`h-1 w-10 rounded-full ${handleClassName}`} />
    </View>
  ) : null;

  const sheet = (
    <View
      pointerEvents={pointerEventsBoxNone ? 'box-none' : 'auto'}
      style={[
        { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex, justifyContent: 'flex-end' },
        containerStyle,
      ]}
    >
      <AnimatedPressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={[{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: backdropColor }, backdropAnimStyle]}
        className={backdropClassName}
      />
      <Animated.View
        onLayout={event => {
          sheetHeight.value = event.nativeEvent.layout.height;
        }}
        style={[sheetAnimStyle, sheetStyle]}
        className={sheetClassName}
      >
        {fullDrag ? (
          <GestureDetector gesture={pan}>
            <View>
              {Handle}
              {grip}
              {children}
            </View>
          </GestureDetector>
        ) : (
          <>
            <GestureDetector gesture={pan}>
              <View>
                {Handle}
                {grip}
              </View>
            </GestureDetector>
            {children}
          </>
        )}
      </Animated.View>
    </View>
  );

  // The iOS tab bar is a native sibling of the React screen tree, so a sheet's
  // local zIndex cannot cover it. A transparent native modal owns the top layer.
  if (Platform.OS === 'ios' || presentInModal) {
    return (
      <Modal transparent visible animationType="none" presentationStyle="overFullScreen" onRequestClose={onClose}>
        {sheet}
      </Modal>
    );
  }

  return sheet;
}
