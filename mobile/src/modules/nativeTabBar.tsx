import React from 'react';
import { NativeSyntheticEvent, Platform, StyleSheet, View } from 'react-native';
import type { NavScreen } from '../components';

type NativeTabBarProps = {
  selectedIndex: number;
  style: object;
  onSelectTab: (event: NativeSyntheticEvent<{ index: number }>) => void;
};

const TAB_SCREENS: readonly NavScreen[] = ['dashboard', 'log', 'recovery', 'profile'];
const NATIVE_TAB_BAR_HEIGHT = 84;

let nativeView: React.ComponentType<NativeTabBarProps> | null | undefined;

function getNativeView(): React.ComponentType<NativeTabBarProps> | null {
  if (nativeView !== undefined) return nativeView;
  if (Platform.OS !== 'ios') return (nativeView = null);

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireNativeView } = require('expo') as {
      requireNativeView: (moduleName: string, viewName: string) => React.ComponentType<NativeTabBarProps>;
    };
    nativeView = requireNativeView('NativeTabBar', 'NativeTabBarView');
  } catch {
    nativeView = null;
  }
  return nativeView ?? null;
}

export function nativeTabBarOverlayHeight(): number {
  return getNativeView() ? NATIVE_TAB_BAR_HEIGHT : 0;
}

export function NativeTabBar({ screen, onNavigate }: { screen: string; onNavigate: (screen: NavScreen) => void }) {
  const NativeView = getNativeView();
  const selectedIndex = TAB_SCREENS.indexOf(screen as NavScreen);
  if (!NativeView || selectedIndex < 0) return null;

  return (
    <View pointerEvents="box-none" style={styles.container}>
      <NativeView
        selectedIndex={selectedIndex}
        style={styles.tabBar}
        onSelectTab={({ nativeEvent }) => {
          const selected = TAB_SCREENS[nativeEvent.index];
          if (selected) onNavigate(selected);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    left: 0,
    height: NATIVE_TAB_BAR_HEIGHT,
  },
  tabBar: {
    flex: 1,
  },
});
