import assert from 'assert';
import fs from 'fs';
import path from 'path';

const srcRoot = path.join(__dirname, '../src');
const motionPressable = fs.readFileSync(path.join(srcRoot, 'shared/components/MotionPressable.tsx'), 'utf8');
const tabBar = fs.readFileSync(path.join(srcRoot, 'components/index.tsx'), 'utf8');
const skillStageModal = fs.readFileSync(path.join(srcRoot, 'shared/components/SkillStageModal.tsx'), 'utf8');

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(file);
    return /\.tsx?$/.test(entry.name) ? [file] : [];
  });
}

test('no press shrinks: pressScale is gone from every source file', () => {
  const withShrink = sourceFiles(srcRoot)
    .filter((file) => fs.readFileSync(file, 'utf8').includes('pressScale'))
    .map((file) => path.relative(srcRoot, file));
  assert.deepEqual(withShrink, []);
});

test('MotionPressable sinks on press and returns on release, without scaling', () => {
  assert.ok(motionPressable.includes('translateY.value = withTiming(sinkDepth, { duration: motion.duration.press });'));
  assert.ok(motionPressable.includes('translateY.value = withTiming(0, { duration: PRESS_RELEASE_DURATION_MS });'));
  assert.doesNotMatch(motionPressable, /scale/i);
});

test('the selected tab icon no longer grows', () => {
  assert.ok(!tabBar.includes('scale: 1 + progress.value'));
});

test('the sheet backdrop only dims, and the empty card gives no press feedback', () => {
  assert.ok(skillStageModal.includes('sinkDepth={0}'));
  assert.ok(skillStageModal.includes('<Pressable onPress={() => undefined}'));
  assert.ok(!skillStageModal.includes('<MotionPressable onPress={() => undefined}'));
});
