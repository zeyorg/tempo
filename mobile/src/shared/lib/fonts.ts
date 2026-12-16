// Single source of truth for the display serif used on hero numbers,
// the Tempo wordmark, primary CTAs, and other editorial moments.
//
// We bundle Source Serif 4 (Adobe, SIL OFL) via expo-font so the brand
// reads identically on iOS, Android, and web. The font is loaded in
// AppRoot via useFonts() before the UI renders.
import { Dimensions } from 'react-native';
import { getLayoutScale } from './layoutScale';

export const DISPLAY_FONT: string = 'SourceSerif4-Regular';
export const DISPLAY_FONT_BOLD: string = 'SourceSerif4-Bold';

export const TYPE_SCALE = {
  body: [12, 14, 16, 18, 20, 24, 30],
  displayHero: [32, 40, 54, 80],
} as const;

// Type styles scale with device width against the 430pt Max design width
// (see layoutScale.ts) so text keeps the same proportions on narrower
// phones instead of filling more of the screen. The scale floors at 0.85,
// so small text stays readable. The OS Dynamic Type multiplier still
// applies on top of these sizes. Computed once from the launch-time
// window width; the app is portrait-locked on phones.
const initialTypeScale = getLayoutScale(Dimensions?.get?.('window')?.width ?? 430);
const S = (value: number) => Math.round(value * initialTypeScale);

export const TYPE_STYLES = {
  body12: { fontSize: S(TYPE_SCALE.body[0]), lineHeight: S(16) },
  body14: { fontSize: S(TYPE_SCALE.body[1]), lineHeight: S(20) },
  body16: { fontSize: S(TYPE_SCALE.body[2]), lineHeight: S(22) },
  body18: { fontSize: S(TYPE_SCALE.body[3]), lineHeight: S(22) },
  body20: { fontSize: S(TYPE_SCALE.body[4]), lineHeight: S(24) },
  body24: { fontSize: S(TYPE_SCALE.body[5]), lineHeight: S(28) },
  body24Loose: { fontSize: S(TYPE_SCALE.body[5]), lineHeight: S(30) },
  body24Roomy: { fontSize: S(TYPE_SCALE.body[5]), lineHeight: S(31) },
  body24Tall: { fontSize: S(TYPE_SCALE.body[5]), lineHeight: S(32) },
  body30Tight: { fontSize: S(TYPE_SCALE.body[6]), lineHeight: S(32) },
  body30: { fontSize: S(TYPE_SCALE.body[6]), lineHeight: S(34) },
  body30Tall: { fontSize: S(TYPE_SCALE.body[6]), lineHeight: S(37) },
  display32: { fontSize: S(TYPE_SCALE.displayHero[0]), lineHeight: S(40) },
  display40Tight: { fontSize: S(TYPE_SCALE.displayHero[1]), lineHeight: S(40) },
  display40: { fontSize: S(TYPE_SCALE.displayHero[1]), lineHeight: S(44) },
  display40Tall: { fontSize: S(TYPE_SCALE.displayHero[1]), lineHeight: S(50) },
  display54: { fontSize: S(TYPE_SCALE.displayHero[2]), lineHeight: S(58) },
  display80: { fontSize: S(TYPE_SCALE.displayHero[3]), lineHeight: S(96) },
  display80Tight: { fontSize: S(TYPE_SCALE.displayHero[3]), lineHeight: S(80) },
} as const;
