import fs from 'fs';
import path from 'path';

const onboardingScreen = fs.readFileSync(path.join(__dirname, '../src/screens/OnboardingScreen.tsx'), 'utf8');
const motionPressable = fs.readFileSync(path.join(__dirname, '../src/shared/components/MotionPressable.tsx'), 'utf8');

test('GuidedRep reveals and enables Continue when reduced motion resolves after mount', () => {
  const guidedRepStart = onboardingScreen.indexOf('function GuidedRep(');
  const guidedRepEnd = onboardingScreen.indexOf('// Faithful copy of TimerScreen', guidedRepStart);
  const guidedRep = onboardingScreen.slice(guidedRepStart, guidedRepEnd);
  const ctaEffectStart = guidedRep.indexOf('// Hold the "You came back"');
  const ctaEffectEnd = guidedRep.indexOf('// Halo breathes', ctaEffectStart);
  const ctaEffect = guidedRep.slice(ctaEffectStart, ctaEffectEnd);

  assert.ok(guidedRepStart >= 0 && guidedRepEnd > guidedRepStart, 'GuidedRep source is present');
  assert.ok(ctaEffectStart >= 0 && ctaEffectEnd > ctaEffectStart, 'Continue reveal effect is present');
  assert.match(ctaEffect, /if \(phase !== 'returned'\) return;/);
  assert.match(ctaEffect, /if \(reduceMotion\) \{[\s\S]*?ctaReveal\.value = 1;[\s\S]*?setCtaReady\(true\);[\s\S]*?return;/);
});

test('MotionPressable registers its animated Pressable for NativeWind className interop', () => {
  assert.match(motionPressable, /import \{\s*cssInterop\s*\} from 'nativewind';/);
  assert.match(motionPressable, /cssInterop\(AnimatedPressable,\s*\{\s*className:\s*'style',?\s*\}\);/);
  assert.match(motionPressable, /className=\{pressableClassName\}/);
});
