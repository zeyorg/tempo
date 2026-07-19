import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withDelay, withTiming } from 'react-native-reanimated';
import { TempoLogo } from './TempoLogo';
import { DISPLAY_FONT, TYPE_STYLES } from '../lib/fonts';
import { motion, useReducedMotionPreference } from '../lib/motion';

interface LaunchIntroProps {
  ready: boolean;
  onFadeOutComplete: () => void;
}

const LOGO_DURATION = 260;
const REVEAL_DELAY = 350;
const REVEAL_DURATION = 550;
const INTRO_TOTAL_DURATION = REVEAL_DELAY + REVEAL_DURATION;
// Fixed rather than measured: "Tempo" at body24Loose comfortably fits within
// this width, and a fixed target avoids depending on onLayout firing before
// the reveal container's own animated width settles.
const TEXT_REVEAL_WIDTH = 96;

export function LaunchIntro({ ready, onFadeOutComplete }: LaunchIntroProps) {
  const reduceMotion = useReducedMotionPreference();
  const [introDone, setIntroDone] = useState(reduceMotion);

  const logoOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const logoScale = useSharedValue(reduceMotion ? 1 : 0.95);
  const revealWidth = useSharedValue(0);
  const containerOpacity = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) return;

    logoOpacity.value = withTiming(1, { duration: LOGO_DURATION, easing: motion.easing.out });
    logoScale.value = withTiming(1, { duration: LOGO_DURATION, easing: motion.easing.out });
    revealWidth.value = withDelay(REVEAL_DELAY, withTiming(TEXT_REVEAL_WIDTH, { duration: REVEAL_DURATION, easing: motion.easing.out }));

    const timer = setTimeout(() => setIntroDone(true), INTRO_TOTAL_DURATION);
    return () => clearTimeout(timer);
  }, [reduceMotion]);

  useEffect(() => {
    if (!ready || !introDone) return;
    containerOpacity.value = withTiming(0, { duration: motion.duration.standard, easing: motion.easing.out });
    const timer = setTimeout(onFadeOutComplete, motion.duration.standard);
    return () => clearTimeout(timer);
  }, [ready, introDone]);

  const logoStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
    transform: [{ scale: logoScale.value }],
  }));

  const revealStyle = useAnimatedStyle(() => ({
    width: reduceMotion ? TEXT_REVEAL_WIDTH : revealWidth.value,
  }));

  const containerStyle = useAnimatedStyle(() => ({
    opacity: containerOpacity.value,
  }));

  return (
    <Animated.View style={[{ flex: 1, alignItems: 'center', justifyContent: 'center' }, containerStyle]} className="bg-paper">
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Animated.View style={[{ width: 68, height: 68, alignItems: 'center', justifyContent: 'center' }, logoStyle]}>
          <TempoLogo size={36} />
        </Animated.View>
        <Animated.View style={[{ overflow: 'hidden' }, revealStyle]}>
          <Text
            className="text-ink"
            numberOfLines={1}
            style={{
              fontFamily: DISPLAY_FONT,
              fontWeight: '500',
              ...TYPE_STYLES.body24Loose,
              paddingBottom: 2,
              width: TEXT_REVEAL_WIDTH,
              flexShrink: 0,
            }}
          >
            Tempo
          </Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
}
