import React from 'react';
import type { ComponentProps } from 'react';
import { Platform, Switch } from 'react-native';
import { COLORS } from '../lib/colors';

type SwitchProps = ComponentProps<typeof Switch>;
type CrossPlatformSwitchProps = SwitchProps & { activeThumbColor?: string };
const CrossPlatformSwitch = Switch as React.ComponentType<CrossPlatformSwitchProps>;

/** Keeps React Native Web's on-state thumb on Tempo's neutral surface color. */
export function AppSwitch(props: SwitchProps) {
  return (
    <CrossPlatformSwitch
      {...props}
      style={[props.style, { alignSelf: 'center' }]}
      thumbColor={props.thumbColor ?? COLORS.paperLift}
      activeThumbColor={Platform.OS === 'web' ? COLORS.paperLift : undefined}
    />
  );
}
