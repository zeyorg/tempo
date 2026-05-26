/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./App.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        paper: '#eaecf0',
        'paper-lift': '#f0f2f5',
        ink: '#2a2521',
        'ink-mute': '#6a635d',
        'ink-faint': '#867f78',
        rule: '#d1cabf',
        ember: '#c75a2c',
        'ember-deep': '#a8431f',
        sage: '#5c8567',
        clay: '#a37a4f',
        rust: '#b04a2a',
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
