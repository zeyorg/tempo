import fs from 'fs';
import path from 'path';

const source = fs.readFileSync(path.join(__dirname, '../src/screens/PlanRepEditor.tsx'), 'utf8');

test('Plan editor uses a draggable picker and compact category spacing', () => {
  assert.doesNotMatch(source, /One-off|\bPickerSheet\b|<Modal/);
  assert.match(source, /<DraggableSheet[\s\S]*?presentInModal[\s\S]*?accessibilityLabel="Dismiss picker"/);
  assert.match(source, /accessibilityLabel="Close picker"/);
  assert.match(source, /lastPicker/);
  assert.match(source, /openPickerSheet/);
  assert.match(source, /<View className="mt-5">\s*<CategoryPickerSection\s+compact/);
});