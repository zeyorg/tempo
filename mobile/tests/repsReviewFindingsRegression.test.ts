import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { format } from 'date-fns';
import { dayKeyToLocalNoonDate, formatLocalDayKey, addCalendarMonths, getMonthGridDayKeys } from '../src/shared/lib/calendar';
import { validatePlanDraft, getDefaultPlanTime, getPlanEditorLocks, getPlanReminderTimingNotice, PLAN_DURATION_CHOICES } from '../src/shared/lib/planEditor';

function loadScreen(file: string, stateOverrides: unknown[] = []) {
  const source = fs.readFileSync(path.join(__dirname, '../src/screens', file), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true } }).outputText;
  let index = 0;
  const React = { createElement: (type: any, props: any, ...children: any[]) => ({ type, props: { ...props, children } }), useState: (initial: any) => [stateOverrides[index++] ?? (typeof initial === 'function' ? initial() : initial), () => {}] };
  const component = () => null;
  const fakeRequire = (name: string): any => {
    if (name === 'react') return { __esModule: true, default: React, ...React };
    if (name === 'date-fns') return { format };
    if (name.endsWith('/calendar')) return { dayKeyToLocalNoonDate, formatLocalDayKey, addCalendarMonths, getMonthGridDayKeys };
    if (name.endsWith('/planEditor')) return { validatePlanDraft, getDefaultPlanTime, getPlanEditorLocks, getPlanReminderTimingNotice, PLAN_DURATION_CHOICES, formatPlanFocusLabel: () => 'Deep', formatPlanTime: (s: string) => s, getPlanTiming: () => 'today' };
    if (name.endsWith('/trainingMetrics')) return { getRepStatus: () => 'completed', getUrgeCount: () => 2 };
    if (name.endsWith('/categories')) return { resolveSessionCategoryLabel: () => 'Study', resolveSessionCategoryColor: () => null };
    if (name === 'react-native') return { Platform: { OS: 'web' }, StyleSheet: { create: (x: any) => x, absoluteFill: {} }, useWindowDimensions: () => ({ height: 800 }), View: 'View', Text: 'Text', ScrollView: 'ScrollView', Modal: 'Modal', Pressable: 'Pressable' };
    if (name === 'react-native-safe-area-context') return { useSafeAreaInsets: () => ({ bottom: 0 }) };
    if (name.endsWith('/premium')) return { isPremiumUser: () => true };
    if (name.endsWith('/colors')) return { COLORS: {} };
    return new Proxy({ __esModule: true, default: component }, { get: (target, key) => key in target ? (target as any)[key] : component });
  };
  const exports: any = {};
  new Function('require', 'exports', code)(fakeRequire, exports);
  return exports;
}

test('cleared web plan date renders and stays invalid instead of throwing', () => {
  const { PlanRepEditor } = loadScreen('PlanRepEditor.tsx', ['Goal', '']);
  assert.doesNotThrow(() => PlanRepEditor({ rep: null, initialDayKey: '2026-11-06', todayDayKey: '2026-11-06', categories: [], hasPremiumEntitlement: true }));
});

test('completed row announces the visible details', () => {
  const { CompletedRow } = loadScreen('components/RepsCalendarParts.tsx');
  const session = { goal: 'Read', startTime: '2026-11-06T10:00:00', durationSeconds: 1500, targetDurationMinutes: 30, category: 'Study', planReference: { id: 'p' } };
  for (const compact of [false, true]) {
    const row = CompletedRow({ session, categories: [], compact, onOpen: () => {} });
    const label = row.props.accessibilityLabel;
    for (const part of ['Read', '10:00 AM', '25', 'Study', 'Clean']) assert.ok(label.includes(part), `${compact}: ${label} lacks ${part}`);
    if (!compact) for (const part of ['30', '2', 'plan']) assert.ok(label.includes(part), `${label} lacks ${part}`);
  }
});

test('calendar controls have allocated minimum touch bounds', () => {
  const { RepsScopeToggle, RepsWeekStrip, RepsMonthSheet, PlanRow, RepsSectionNote } = loadScreen('components/RepsCalendarParts.tsx');
  function nodes(tree: any): any[] { if (!tree || typeof tree !== 'object') return []; return [tree, ...nodes(tree.props?.grip), ...(tree.props?.children ?? []).flat(Infinity).flatMap(nodes)]; }
  const week = RepsWeekStrip({ weekDayKeys: ['2026-11-06'], selectedDayKey: '2026-11-06', todayDayKey: '2026-11-06', markers: new Map(), rangeLabel: 'Week', onSelect() {}, onPreviousWeek() {}, onNextWeek() {}, onToday() {} });
  const today = nodes(week).find(x => x.props?.accessibilityLabel === 'Go to today');
  assert.match(today.props.className, /min-h-11/);
  const scope = RepsScopeToggle({ scope: 'day', onChange() {} });
  assert.match(scope.props.className, /h-11/);
  const row = PlanRow({ entry: { dayKey: '2026-11-06', goal: 'Read', durationMinutes: 25 }, todayDayKey: '2026-11-06', categories: [], onStart() {}, onOpenActions() {} });
  for (const node of nodes(row).filter(x => /^(More actions|Start )/.test(x.props?.accessibilityLabel ?? ''))) assert.match(node.props.className, /(?:h-11|min-h-11)/);
  const note = RepsSectionNote({ children: 'Empty', action: { label: 'Clear', onPress() {} } });
  assert.match(nodes(note).find(x => x.props?.accessibilityRole === 'button').props.className, /min-h-11/);
  const sheet = RepsMonthSheet({ visible: true, anchorDayKey: '2026-11-06', selectedDayKey: '2026-11-06', todayDayKey: '2026-11-06', markersFor: () => new Map(), onAnchorChange() {}, onToday() {}, onSelectDay() {}, onClose() {} });
  for (const name of ['Close calendar', 'Go to today in calendar']) assert.match(nodes(sheet).find(x => x.props?.accessibilityLabel === name).props.className, /(?:h-11|min-h-11)/);
});
