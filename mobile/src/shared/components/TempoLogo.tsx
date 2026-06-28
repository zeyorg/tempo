import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

const LOGO_RED = '#a33028';

type TempoLogoProps = {
  size?: number;
};

/**
 * Crisp in-app Tempo mark.
 *
 * The Canva export is kept in assets for reference, but this component redraws
 * the same simple target/return mark with native SVG primitives so small header
 * sizes render cleanly on web and device without PNG/image decode pop-in.
 */
export function TempoLogo({ size = 64 }: TempoLogoProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Circle cx={42} cy={42} r={30} fill="none" stroke={LOGO_RED} strokeWidth={7} />
      <Circle cx={42} cy={42} r={21} fill="none" stroke={LOGO_RED} strokeWidth={6} />
      <Circle cx={42} cy={42} r={12} fill="none" stroke={LOGO_RED} strokeWidth={5} />
      <Circle cx={42} cy={42} r={5.5} fill={LOGO_RED} />
      <Path
        d="M57 50 L83 65"
        stroke={LOGO_RED}
        strokeWidth={8}
        strokeLinecap="butt"
        strokeLinejoin="miter"
      />
    </Svg>
  );
}
