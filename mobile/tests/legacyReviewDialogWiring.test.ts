import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void | Promise<void>) => void;

const appRoot = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
const prompt = fs.readFileSync(path.join(__dirname, '../src/shared/lib/legacyBackupPrompt.ts'), 'utf8');

test('the old-copy review presents through the app-controlled dialog, not native alerts', () => {
  const reviewStart = appRoot.indexOf('listLegacyCopies()');
  const reviewEnd = appRoot.indexOf("console.warn('[tempo] legacy backup check failed:'", reviewStart);
  assert.ok(reviewStart > 0 && reviewEnd > reviewStart, 'expected the legacy review effect');
  const review = appRoot.slice(reviewStart, reviewEnd);
  assert.doesNotMatch(review, /Alert\.alert\(/, 'review prompts must not use native alerts');
  const presentations = review.split('presentLegacyDialog(').length - 1;
  assert.ok(presentations >= 7, `expected the review prompts to route through presentLegacyDialog, found ${presentations}`);
});

test('AppRoot hosts one non-dismissable dialog that drains a queue of review prompts', () => {
  assert.match(appRoot, /const \[legacyDialogQueue, setLegacyDialogQueue\] = useState/);
  assert.match(appRoot, /const presentLegacyDialog = useCallback/);
  assert.match(appRoot, /visible=\{legacyDialogQueue\.length > 0\} animationType="fade" onRequestClose=\{\(\) => \{\}\}/);
  assert.match(appRoot, /setLegacyDialogQueue\(queue => queue\.slice\(1\)\);\s*button\.onPress\?\.\(\);/);
});

test('a rep boundary alone does not invalidate the old-copy review owner generation', () => {
  const start = appRoot.lastIndexOf('  useEffect(() => {', appRoot.indexOf('if (ownerGenerationSeenRef.current'));
  const end = appRoot.indexOf('  }, [activeRepGenerationVersion]);', start);
  assert.ok(start >= 0 && end > start, 'expected owner-generation effect');
  const effect = appRoot.slice(start, end) + '  }, [activeRepGenerationVersion]);';
  const ts = require('typescript');
  const ownerGenerationSeenRef = { current: 0 };
  const revenueCatAccountGenerationRef = { current: 0 };
  const legacyBackupPromptShownRef = { current: true };
  let clears = 0;
  let checks = 0;
  const bindings = {
    useEffect: (fn: () => void) => fn(), ownerGenerationSeenRef, revenueCatAccountGenerationRef,
    activeRepGenerationVersion: 1, legacyBackupPromptShownRef,
    setLegacyDialogQueue: () => { clears++; }, setLegacyBackupCheck: () => { checks++; },
  };
  // This evaluates only the checked-in AppRoot effect, never user-provided code.
  const run = () => new Function(...Object.keys(bindings), ts.transpile(effect))(...Object.values(bindings));
  run();
  assert.strictEqual(clears, 0, 'a rep-only generation change must not close the review');
  assert.strictEqual(legacyBackupPromptShownRef.current, true);
  revenueCatAccountGenerationRef.current++;
  run();
  assert.strictEqual(clears, 1, 'an authenticated owner transition closes the old review');
  assert.strictEqual(checks, 1);
  assert.strictEqual(legacyBackupPromptShownRef.current, false);
});

test('an owner generation change closes the review dialog and rearms the review for the new owner', () => {
  assert.match(appRoot, /useEffect\(\(\) => \{\s*if \(ownerGenerationSeenRef\.current === revenueCatAccountGenerationRef\.current\) return;\s*ownerGenerationSeenRef\.current = revenueCatAccountGenerationRef\.current;\s*setLegacyDialogQueue\(\[\]\);\s*legacyBackupPromptShownRef\.current = false;\s*setLegacyBackupCheck\(count => count \+ 1\);\s*\}, \[activeRepGenerationVersion\]\);/);
});

test('the review prompt helpers take an injected dialog presenter instead of the native alert', () => {
  assert.match(prompt, /export type LegacyDialogPresenter/);
  assert.doesNotMatch(prompt, /showAlert: typeof Alert\.alert/);
});
