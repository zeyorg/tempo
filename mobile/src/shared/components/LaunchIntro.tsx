import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withDelay, withTiming } from 'react-native-reanimated';
import { TempoLogo } from './TempoLogo';
import { DISPLAY_FONT, TYPE_STYLES } from '../lib/fonts';
import { motion, useReducedMotionPreference } from '../lib/motion';

interface LaunchIntroProps {
  ready: boolean;
  onFadeOutComplete: () => void;
}

const REVEAL_DELAY = 400;
const REVEAL_DURATION = 550;
const INTRO_TOTAL_DURATION = REVEAL_DELAY + REVEAL_DURATION;
// Startup can stall (sign-in check or fonts); never hold the logo longer than this.
const LAUNCH_MAX_WAIT_MS = 5000;

// Must match app.json's expo-splash-screen "imageWidth" exactly -- this is
// what makes the native launch screen hand off to this component with zero
// visible size jump. TempoLogo renders at this fixed size the whole time;
// only its wrapper's scale/box animate, so the SVG itself never re-renders.
const LOGO_NATIVE_SIZE = 140;
// Matches the lockup used in the dashboard header (TempoLogo size=36 inside
// a 68x68 box).
const LOGO_FINAL_SIZE = 36;
const LOGO_FINAL_BOX = 68;
const LOGO_FINAL_SCALE = LOGO_FINAL_SIZE / LOGO_NATIVE_SIZE;
const TEXT_REVEAL_WIDTH = 96;

export function LaunchIntro({ ready, onFadeOutComplete }: LaunchIntroProps) {
  const reduceMotion = useReducedMotionPreference();
  const [introDone, setIntroDone] = useState(reduceMotion);
  const [waitCapReached, setWaitCapReached] = useState(false);

  const logoBoxSize = useSharedValue(reduceMotion ? LOGO_FINAL_BOX : LOGO_NATIVE_SIZE);
  const logoInnerScale = useSharedValue(reduceMotion ? LOGO_FINAL_SCALE : 1);
  const revealWidth = useSharedValue(reduceMotion ? TEXT_REVEAL_WIDTH : 0);
  const containerOpacity = useSharedValue(1);

  // `useReducedMotionPreference` always starts at `false` and flips
  // asynchronously once AccessibilityInfo resolves (see motion.ts). If that
  // flip lands mid-animation, this effect re-runs: its cleanup cancels the
  // full-motion completion timer below, and the old code took the
  // `if (reduceMotion) return;` early-return branch without ever scheduling
  // a replacement completion -- so `introDone` never became true and the
  // launch splash hung indefinitely (F-072). `introDoneRef` makes sure
  // whichever branch runs first still reaches `setIntroDone(true)` exactly
  // once, and a later flip can no longer skip that call.
  const introDoneRef = useRef(false);

  useEffect(() => {
    if (introDoneRef.current) return;

    if (reduceMotion) {
      introDoneRef.current = true;
      logoBoxSize.value = LOGO_FINAL_BOX;
      logoInnerScale.value = LOGO_FINAL_SCALE;
      revealWidth.value = TEXT_REVEAL_WIDTH;
      setIntroDone(true);
      return;
    }

    logoBoxSize.value = withDelay(REVEAL_DELAY, withTiming(LOGO_FINAL_BOX, { duration: REVEAL_DURATION, easing: motion.easing.out }));
    logoInnerScale.value = withDelay(REVEAL_DELAY, withTiming(LOGO_FINAL_SCALE, { duration: REVEAL_DURATION, easing: motion.easing.out }));
    revealWidth.value = withDelay(REVEAL_DELAY, withTiming(TEXT_REVEAL_WIDTH, { duration: REVEAL_DURATION, easing: motion.easing.out }));

    const timer = setTimeout(() => {
      introDoneRef.current = true;
      setIntroDone(true);
    }, INTRO_TOTAL_DURATION);
    return () => clearTimeout(timer);
  }, [reduceMotion]);

  useEffect(() => {
    const timer = setTimeout(() => setWaitCapReached(true), LAUNCH_MAX_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if ((!ready && !waitCapReached) || !introDone) return;
    containerOpacity.value = withTiming(0, { duration: motion.duration.standard, easing: motion.easing.out });
    const timer = setTimeout(onFadeOutComplete, motion.duration.standard);
    return () => clearTimeout(timer);
  }, [ready, waitCapReached, introDone]);

  const logoBoxStyle = useAnimatedStyle(() => ({
    width: logoBoxSize.value,
    height: logoBoxSize.value,
  }));

  const logoInnerStyle = useAnimatedStyle(() => ({
    transform: [{ scale: logoInnerScale.value }],
  }));

  const revealStyle = useAnimatedStyle(() => ({
    width: revealWidth.value,
  }));

  const containerStyle = useAnimatedStyle(() => ({
    opacity: containerOpacity.value,
  }));

  return (
    <Animated.View style={[{ flex: 1, alignItems: 'center', justifyContent: 'center' }, containerStyle]} className="bg-paper">
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Animated.View style={[{ alignItems: 'center', justifyContent: 'center' }, logoBoxStyle]}>
          <Animated.View style={logoInnerStyle}>
            <TempoLogo size={LOGO_NATIVE_SIZE} />
          </Animated.View>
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
