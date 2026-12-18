import fs from 'fs';
import path from 'path';
import React from 'react';
import ts from 'typescript';

const { renderToStaticMarkup } = require('react-dom/server') as { renderToStaticMarkup: (element: React.ReactElement) => string };

const logSource = fs.readFileSync(path.join(__dirname, '../src/screens/LogScreen.tsx'), 'utf8');

test('empty history uses the current completed rep row as a noninteractive example', () => {
  const empty = logSource.slice(logSource.indexOf('function RepLogEmptyState()'));
  assert.match(empty, /Example rep/);
  assert.match(empty, /pointerEvents="none"/);
  assert.match(empty, /<CompletedRow\s/);
});

test('example exposes its details and renders the card without an interactive row', () => {
  const empty = logSource.slice(logSource.indexOf('function RepLogEmptyState()'));
  assert.match(empty, /accessibilityLabel="Example rep:.*Untangle the auth flow.*25 minutes.*target.*25 minutes.*0 urges.*Clean/i);
  assert.match(empty, /<CompletedRow[\s\S]*?interactive=\{false\}/);
  const rowSource = fs.readFileSync(path.join(__dirname, '../src/screens/components/RepsCalendarParts.tsx'), 'utf8');
  const row = rowSource.slice(rowSource.indexOf('export function CompletedRow('));
  assert.match(row, /interactive\s*=\s*true/);
  assert.match(row, /interactive\s*\?\s*MotionPressable\s*:\s*View/);
});

test('completed row renders a noninteractive example and preserves real row buttons', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/screens/components/RepsCalendarParts.tsx'), 'utf8');
  const row = source.slice(source.indexOf('export function CompletedRow('), source.indexOf('export function PlanRepButton('));
  const javascript = ts.transpileModule(row.replace('export function CompletedRow', 'function CompletedRow'), {
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const View = ({ children }: any) => React.createElement('div', null, children);
  const Text = ({ children }: any) => React.createElement('span', null, children);
  const MotionPressable = ({ children, accessibilityLabel }: any) => React.createElement('button', { 'aria-label': accessibilityLabel }, children);
  const CompletedRow = new Function('React', 'View', 'Text', 'MotionPressable', 'completedStatus', 'getUrgeCount', 'format', 'MoreHorizontal', 'COLORS', 'DISPLAY_FONT_BOLD', 'useWindowDimensions', `${javascript}; return CompletedRow;`)(
    React, View, Text, MotionPressable, () => ({ label: 'Clean', className: '' }), () => 0, () => '10:00 AM', () => null, { inkSoft: '' }, '', () => ({ fontScale: 1, width: 375, height: 812 }),
  );
  const session = { goal: 'Untangle the auth flow', durationSeconds: 1500, targetDurationMinutes: 25, startTime: 0 };
  for (const compact of [false, true]) {
    const props = { session, categories: [], compact, onOpen: () => {} };
    const example = renderToStaticMarkup(React.createElement(CompletedRow, { ...props, interactive: false }));
    const real = renderToStaticMarkup(React.createElement(CompletedRow, props));
    assert.doesNotMatch(example, /<button|tabindex|role="button"/i);
    assert.match(example, /Untangle the auth flow/);
    assert.match(real, compact
      ? /<button aria-label="Completed rep Untangle the auth flow, 10:00 AM, 25 minutes, Clean"/
      : /<button aria-label="Completed rep Untangle the auth flow, 10:00 AM, Clean, Time 25 minutes, Target 25 minutes, Urges 0"/);
  }
});
