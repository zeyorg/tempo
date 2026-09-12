import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

const planSource = fs.readFileSync(path.join(__dirname, '../src/screens/PlanSessionScreen.tsx'), 'utf8');
const settingsSource = fs.readFileSync(path.join(__dirname, '../src/screens/SettingsScreen.tsx'), 'utf8');
const categoriesSource = fs.readFileSync(path.join(__dirname, '../src/screens/CategoryManagementScreen.tsx'), 'utf8');

test('plan session persists new custom durations through its parent callback', () => {
  assert.match(planSource, /onAddCustomDuration\?: \(duration: number\) => void;/);
  assert.match(planSource, /onAddCustomDuration\?\.\(minutes\);/);
});

test('plan session premium-gates scheduled rep creation', () => {
  assert.match(planSource, /onPress=\{\(\) => premium \? setShowSchedulePanel\(true\) : setPaywallOpen\(true\)\}/);
  assert.match(planSource, /accessibilityLabel=\{premium \? 'Make scheduled rep' : 'Make scheduled rep, Premium feature'\}/);
  assert.match(planSource, /const saveScheduledRep = \(\) => \{\s*if \(!premium\)/);
});

test('settings saves custom escape routes on blur instead of every keystroke', () => {
  const field = settingsSource.slice(
    settingsSource.indexOf('value={customRoute}'),
    settingsSource.indexOf('placeholder="Custom escape route"'),
  );
  assert.match(field, /onChangeText=\{value => \{\s*customRouteDirtyRef\.current = true;\s*setCustomRoute\(value\);\s*\}\}/);
  assert.match(field, /onBlur=\{saveCustomRoute\}/);
  assert.doesNotMatch(field, /updatePref\(/);
});

test('category management follows incoming category updates', () => {
  assert.match(categoriesSource, /useEffect\(\(\) => \{\s*setDraft\(\[\.\.\.categories\]\);/);
});

test('category name fields expose and explain the synced length limit', () => {
  assert.match(categoriesSource, /maxLength=\{CATEGORY_NAME_MAX_LENGTH\}/);
  assert.match(categoriesSource, /accessibilityHint=\{`Maximum \$\{CATEGORY_NAME_MAX_LENGTH\} characters`\}/);
  assert.match(categoriesSource, /Maximum \$\{CATEGORY_NAME_MAX_LENGTH\} characters reached/);
});

test('custom route adopts incoming sync until the user edits its local draft', () => {
  assert.match(settingsSource, /customRouteDirtyRef/);
  assert.match(settingsSource, /if \(!customRouteDirtyRef\.current\)/);
  assert.match(settingsSource, /\[prefs\.customDefaultEscapeRoute\]/);
  assert.match(settingsSource, /customRouteDirtyRef\.current = true/);
  assert.match(settingsSource, /customRouteDirtyRef\.current = false/);
});
