// Single source of truth for the display serif used on hero numbers,
// the Tempo wordmark, primary CTAs, and other editorial moments.
//
// We bundle Source Serif 4 (Adobe, SIL OFL) via expo-font so the brand
// reads identically on iOS, Android, and web. The font is loaded in
// AppRoot via useFonts() before the UI renders.
export const DISPLAY_FONT: string = 'SourceSerif4-Regular';
export const DISPLAY_FONT_BOLD: string = 'SourceSerif4-Bold';

export const TYPE_SCALE = {
  body: [12, 14, 16, 18, 20, 24, 30],
  displayHero: [32, 40, 54, 80],
} as const;

export const TYPE_STYLES = {
  body12: { fontSize: TYPE_SCALE.body[0], lineHeight: 16 },
  body14: { fontSize: TYPE_SCALE.body[1], lineHeight: 20 },
  body16: { fontSize: TYPE_SCALE.body[2], lineHeight: 22 },
  body18: { fontSize: TYPE_SCALE.body[3], lineHeight: 22 },
  body20: { fontSize: TYPE_SCALE.body[4], lineHeight: 24 },
  body24: { fontSize: TYPE_SCALE.body[5], lineHeight: 28 },
  body24Loose: { fontSize: TYPE_SCALE.body[5], lineHeight: 30 },
  body24Roomy: { fontSize: TYPE_SCALE.body[5], lineHeight: 31 },
  body24Tall: { fontSize: TYPE_SCALE.body[5], lineHeight: 32 },
  body30Tight: { fontSize: TYPE_SCALE.body[6], lineHeight: 32 },
  body30: { fontSize: TYPE_SCALE.body[6], lineHeight: 34 },
  body30Tall: { fontSize: TYPE_SCALE.body[6], lineHeight: 37 },
  display32: { fontSize: TYPE_SCALE.displayHero[0], lineHeight: 40 },
  display40Tight: { fontSize: TYPE_SCALE.displayHero[1], lineHeight: 40 },
  display40: { fontSize: TYPE_SCALE.displayHero[1], lineHeight: 44 },
  display40Tall: { fontSize: TYPE_SCALE.displayHero[1], lineHeight: 50 },
  display54: { fontSize: TYPE_SCALE.displayHero[2], lineHeight: 58 },
  display80: { fontSize: TYPE_SCALE.displayHero[3], lineHeight: 96 },
  display80Tight: { fontSize: TYPE_SCALE.displayHero[3], lineHeight: 80 },
} as const;
