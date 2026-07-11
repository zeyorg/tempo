import React from 'react';
import { NativeSyntheticEvent, Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NavScreen } from '../components';
import { shouldUseFloatingNav } from './floatingNavSupport';

type FloatingNavBarModule = {
  isSupported(): boolean;
};

type NativeFloatingNavBarProps = {
  screen: string;
  style?: StyleProp<ViewStyle>;
  onSelectTab: (event: NativeSyntheticEvent<{ screen: string }>) => void;
};

const NAV_SCREENS: readonly NavScreen[] = ['dashboard', 'log', 'recovery', 'profile'];

let nativeModule: FloatingNavBarModule | null | undefined;
let nativeView: React.ComponentType<NativeFloatingNavBarProps> | null | undefined;

function getNativeModule(): FloatingNavBarModule | null {
  if (nativeModule !== undefined) return nativeModule;
  if (Platform.OS !== 'ios') return (nativeModule = null);

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireNativeModule } = require('expo');
    nativeModule = requireNativeModule('FloatingNavBar') as FloatingNavBarModule;
  } catch {
    nativeModule = null;
  }
  return nativeModule;
}

function getNativeView(): React.ComponentType<NativeFloatingNavBarProps> | null {
  if (nativeView !== undefined) return nativeView;
  if (!getNativeModule()) return (nativeView = null);

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireNativeView } = require('expo') as {
      requireNativeView: (moduleName: string, viewName: string) => React.ComponentType<NativeFloatingNavBarProps>;
    };
    nativeView = requireNativeView('FloatingNavBar', 'FloatingNavBarView');
  } catch {
    nativeView = null;
  }
  return nativeView ?? null;
}

export function isFloatingNavSupported(): boolean {
  const module = getNativeModule();
  return shouldUseFloatingNav(Platform.OS, module?.isSupported() === true) && getNativeView() !== null;
}

export function FloatingNavBar({ screen, onNavigate }: { screen: string; onNavigate: (screen: NavScreen) => void }) {
  const insets = useSafeAreaInsets();
  const NativeFloatingNavBar = getNativeView();
  if (!NativeFloatingNavBar) return null;

  return (
    <View
      style={[styles.container, { bottom: Math.max(insets.bottom - 14, 8) }]}
      pointerEvents="box-none"
    >
      <NativeFloatingNavBar
        screen={screen}
        style={styles.nav}
        onSelectTab={({ nativeEvent }) => {
          const selected = nativeEvent.screen as NavScreen;
          if (NAV_SCREENS.includes(selected)) onNavigate(selected);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    right: 0,
    left: 0,
  },
  nav: {
    height: 68,
  },
});
