import fs from 'fs';
import path from 'path';
import vm from 'vm';
import ts from 'typescript';

test('month markers are computed only while the month sheet is open', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/screens/components/RepsCalendarParts.tsx'), 'utf8');
  const start = source.indexOf('export function RepsMonthSheet(');
  const end = source.indexOf('\nexport function ', start + 1);
  assert.ok(start >= 0 && end > start);
  const code = ts.transpileModule(source.slice(start, end), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React } }).outputText;
  let calls = 0;
  const exports: Record<string, (...args: any[]) => unknown> = {};
  vm.runInNewContext(code, {
    exports,
    React: { createElement: () => null },
    getMonthGridDayKeys: () => [],
    useSafeAreaInsets: () => ({ bottom: 0 }),
    useCalendarGridBleed: () => 0,
    dayKeyToLocalNoonDate: () => new Date(), format: () => '',
    DraggableSheet: null, ScrollView: null, View: null, Text: null, MotionPressable: null,
    X: null, IconCircle: null, ChevronLeft: null, ChevronRight: null, LegendDot: null,
    styles: {}, DISPLAY_FONT_BOLD: '', COLORS: {},
  });
  const props = { anchorDayKey: '2026-10-01', markersFor: () => { calls++; return new Map(); } };
  exports.RepsMonthSheet({ ...props, visible: false });
  assert.equal(calls, 0);
  exports.RepsMonthSheet({ ...props, visible: true });
  assert.equal(calls, 1);
});
