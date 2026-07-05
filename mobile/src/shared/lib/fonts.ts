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
