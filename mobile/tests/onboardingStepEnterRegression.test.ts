import fs from 'fs';
import path from 'path';

const source = fs.readFileSync(path.join(__dirname, '../src/screens/OnboardingScreen.tsx'), 'utf8');

// This is a source wiring check, not a native rendering test.
test('onboarding value steps mount their enter animation at zero', () => {
  assert.doesNotMatch(source, /stepEnter\.value\s*=\s*0/);
  assert.match(source, /function OnboardingStepEnter\(/);
  assert.match(source, /useSharedValue\(enabled \? 0 : 1\)/);
  assert.match(source, /withTiming\(1,\s*\{\s*duration:\s*280,\s*easing:\s*motion\.easing\.out\s*\}\)/);
  assert.match(source, /<OnboardingStepEnter key=\{step\} enabled=\{step >= 2 && step <= 4\}>/);
});
