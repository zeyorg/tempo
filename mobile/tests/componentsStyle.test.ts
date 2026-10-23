import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

const componentsSource = fs.readFileSync(
  path.join(__dirname, '../src/components/index.tsx'),
  'utf8',
);
const dashboardSource = fs.readFileSync(
  path.join(__dirname, '../src/screens/DashboardScreen.tsx'),
  'utf8',
);
const analyticsSource = fs.readFileSync(
  path.join(__dirname, '../src/screens/AnalyticsScreen.tsx'),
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

test('scheduled-rep edit keeps its 28pt visual size and has a 44pt target with unchanged accessibility', () => {
  assert.match(
    dashboardSource,
    /accessibilityRole="button"\s+accessibilityLabel="Edit scheduled rep"\s+className="h-7 w-7 items-center justify-center"\s+hitSlop=\{\{ top: 12, bottom: 4, left: 8, right: 8 \}\}/,
  );
});

test('Analytics week arrows keep 36pt visual frames and have 44pt non-overlapping targets', () => {
  assert.match(
    analyticsSource,
    /accessibilityRole="button"\s+accessibilityLabel="Show previous week"\s+className="h-9 w-9 items-center justify-center rounded-lg border border-rule bg-paper"\s+hitSlop=\{\{ top: 4, bottom: 4, left: 8, right: 0 \}\}/,
  );
  assert.match(
    analyticsSource,
    /accessibilityRole="button"\s+accessibilityLabel="Show next week"\s+className="h-9 w-9 items-center justify-center rounded-lg border border-rule bg-paper"\s+hitSlop=\{\{ top: 4, bottom: 4, left: 0, right: 8 \}\}/,
  );
});

// The nearest opening <Text ...> tag before each occurrence of `marker` in a screen's source. It is not checked to enclose the marker.
// shortcut: the scan stops at the first '>', and takes the nearest '<Text' before each marker without checking it encloses the marker (so a closed sibling <Text>, a closed nested <Text>, or <TextInput can match), returns '' when no '<Text' precedes a marker, and lets an earlier '>' or a nested tag hide the real prop, upgrade to a JSX parser if a guard needs exact tags.
function openingTagsBefore(source: string, marker: string): string[] {
  const tags: string[] = [];
  for (let at = source.indexOf(marker); at !== -1; at = source.indexOf(marker, at + marker.length)) {
    const tagStart = source.lastIndexOf('<Text', at);
    tags.push(source.slice(tagStart, source.indexOf('>', tagStart) + 1));
  }
  return tags;
}

test('openingTagsBefore reads the nearest opening tag before every marker occurrence', () => {
  const marker = '{Math.round(rangeReturnRate * 100)}%';
  // Each wrong scan fails here: first <Text (<Text a>), last <Text (<Text c>), nearest < (<View />),
  // one tag repeated for every marker, or duplicate tags collapsed.
  const input = `<Text a>x</Text><Text b>x<View />${marker}${marker}</Text><Text d>${marker}</Text><Text c>x</Text>`;
  assert.deepStrictEqual(openingTagsBefore(input, marker), ['<Text b>', '<Text b>', '<Text d>']);
});

test('Return rate percentage does not disable font scaling or lock to one line', () => {
  const tags = openingTagsBefore(analyticsSource, '{Math.round(rangeReturnRate * 100)}%');
  assert.equal(tags.length, 1);
  for (const tag of tags) {
    assert.doesNotMatch(tag, /allowFontScaling/);
    assert.doesNotMatch(tag, /numberOfLines/);
    assert.match(tag, /lineHeight: TYPE_STYLES\.body24\.lineHeight/);
  }
});
