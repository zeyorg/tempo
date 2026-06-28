import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

const componentsSource = fs.readFileSync(
  path.join(__dirname, '../src/components/index.tsx'),
  'utf8',
);

test('shared Button locks primary and teal CTA sizing/typography contract', () => {
  assert.match(componentsSource, /const isPrimaryAction = variant === 'primary' \|\| variant === 'teal';/);
  assert.match(componentsSource, /\? 'min-h-\[56px\] rounded-xl px-5 py-4'/);
  assert.match(componentsSource, /: 'min-h-\[52px\] rounded-xl px-4 py-3'/);
  assert.match(componentsSource, /const textClass = isPrimaryAction \? 'text-base font-bold' : 'text-sm font-bold';/);
});

test('bottom nav selected state has no icon background pill', () => {
  assert.match(
    componentsSource,
    /className="h-7 min-w-10 items-center justify-center rounded-full bg-transparent"/,
  );
  assert.doesNotMatch(componentsSource, /bg-ember\/10/);
  assert.doesNotMatch(componentsSource, /active \? 'bg-[^']+'/);
});

test('Reset nav icon selected state stays ember without a filled icon backdrop', () => {
  assert.match(componentsSource, /fill="none"/);
  assert.match(componentsSource, /stroke=\{active \? '#a33028' : color\}/);
  assert.doesNotMatch(componentsSource, /stroke=\{active \? '#f8f2e6' : color\}/);
});
