export const COLORS = {
  paper: '#f8f2e6',
  paperLift: '#fdf8f0',
  ink: '#1e1714',
  inkMute: '#2e2622',
  inkFaint: '#3d3530',
  inkSoft: '#867f78',
  // Text-safe soft ink: 4.92:1 on paper. Use for small secondary text;
  // inkSoft itself stays for icons, placeholders, and large display text.
  inkSoftStrong: '#6f6860',
  rule: '#ddd4c4',
  ruleSoft: '#d1cabf',
  ember: '#a33028',
  emberDeep: '#8c2824',
  sage: '#5c8567',
  sageDeep: '#3d6648',
  clay: '#a37a4f',
  // Text-safe clay for small warning/returned labels: 5.93:1 on paper and
  // 4.69:1 on an ember/15 tint, so it holds on the returned pills.
  clayDeep: '#7a5533',
  rust: '#c2380a',
  // Text-safe rust for small overdraw/escaped labels on rust-tinted fills:
  // 6.88:1 on paper and 5.53:1 on a rust/15 tint.
  rustDeep: '#9a2c06',
} as const;

export const CELEBRATION_PALETTE = {
  espresso: '#2a1a14',
  ember: COLORS.ember,
  gold: '#d8a24a',
  paper: COLORS.paper,
  burst: [COLORS.ember, COLORS.sage, COLORS.clay, '#d8a24a'],
  sparks: ['#d8a24a', '#c98a4a', COLORS.clay, '#c25a32'],
  levelLabel: '#f0c4b4',
  kicker: '#c98a6a',
  previousLevel: '#8a7a6c',
  progressLabel: '#b3a290',
  dismiss: '#9a8a7a',
} as const;
