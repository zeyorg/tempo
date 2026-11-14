/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./App.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        paper: '#f8f2e6',
        'paper-lift': '#fdf8f0',
        ink: '#1e1714',
        'ink-mute': '#2e2622',
        'ink-faint': '#3d3530',
        'ink-soft': '#867f78',
        'ink-soft-strong': '#6f6860',
        rule: '#ddd4c4',
        'rule-soft': '#d1cabf',
        ember: '#a33028',
        'ember-deep': '#8c2824',
        sage: '#5c8567',
        'sage-deep': '#3d6648',
        clay: '#a37a4f',
        'clay-deep': '#7a5533',
        rust: '#c2380a',
        'rust-deep': '#9a2c06',
      },
      fontFamily: {
        sans: ['System'],
        mono: ['Menlo'],
        serif: ['Georgia'],
      },
    },
  },
  plugins: [],
};
