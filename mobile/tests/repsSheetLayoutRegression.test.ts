import fs from 'fs';
import path from 'path';

const source = fs.readFileSync(path.join(__dirname, '../src/screens/LogScreen.tsx'), 'utf8');

test('Reps footer clears the native overlay only when the native tab bar exists', () => {
  assert.match(source, /nativeTabBarOverlayHeight\(\)/);
});

test('history filters use a draggable grip with a separate scrolling body', () => {
  const sheet = source.slice(source.indexOf('function FilterSheet('), source.indexOf('const styles = StyleSheet.create'));
  assert.match(sheet, /<DraggableSheet[\s\S]*?grip=\{/);
  assert.match(sheet, /<ScrollView[\s\S]*?<LogCategoryFilterBar/);
  assert.match(sheet, /accessibilityLabel="Close filters"/);
});
