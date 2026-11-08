import fs from 'fs';
import path from 'path';

const source = fs.readFileSync(path.join(__dirname, '../src/shared/components/EmergencyUrgeSheet.tsx'), 'utf8');

test('emergency urge uses a content-sized opaque Tempo sheet with safe-area and scrolling', () => {
  assert.match(source, /<DraggableSheet[\s\S]*?visible=\{visible\}[\s\S]*?onClose=\{onCancel\}/);
  assert.match(source, /sheetStyle=\{\{[\s\S]*?backgroundColor: '#fdf8f0'/);
  assert.match(source, /Math\.max\(\s*\d+,\s*insets\.bottom/);
  assert.match(source, /<ScrollView[\s\S]*?maxHeight/);
  assert.doesNotMatch(source, /<BottomSheet(?:\s|>)/);
});

test('emergency sheet opts into native modal and routes native close to cancel', () => {
  const sheet = fs.readFileSync(path.join(__dirname, '../src/shared/components/DraggableSheet.tsx'), 'utf8');
  assert.match(source, /<DraggableSheet\b(?=[^>]*\bpresentInModal\b)(?=[^>]*onClose=\{onCancel\})[^>]*>/);
  assert.match(sheet, /if \(Platform\.OS === 'ios' \|\| presentInModal\)[\s\S]*?<Modal\b[^>]*onRequestClose=\{onClose\}/);
});
