import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

const signInSource = fs.readFileSync(path.join(__dirname, '../src/screens/SignInScreen.tsx'), 'utf8');
const signUpSource = fs.readFileSync(path.join(__dirname, '../src/screens/SignUpScreen.tsx'), 'utf8');
const onboardingSource = fs.readFileSync(path.join(__dirname, '../src/screens/OnboardingScreen.tsx'), 'utf8');
const resetPasswordSource = fs.readFileSync(path.join(__dirname, '../src/screens/ResetPasswordScreen.tsx'), 'utf8');

for (const [screen, source] of [
  ['sign in', signInSource],
  ['sign up', signUpSource],
] as const) {
  test(`${screen} OAuth ignores concurrent taps and always clears loading`, () => {
    assert.match(source, /const oauthLoadingRef = useRef\(false\);/);
    assert.match(source, /if \(loading \|\| oauthLoadingRef\.current(?: \|\| emailLoadingRef\.current)?\) return;/);
    // The shared Apple handler runs through runEmailSubmit's guard, which sets
    // the ref and loading before the await and clears both in its finally.
    assert.match(source, /runAppleSignIn\(\{ guard: oauthLoadingRef, setLoading,/);
  });
}

test('paywall analytics retains the browser test hook without production console noise', () => {
  assert.match(onboardingSource, /target\.__tempoPaywallEvents =/);
  assert.match(onboardingSource, /if \(__DEV__\) console\.info\('\[tempo\.paywall\]', payload\);/);
  assert.doesNotMatch(onboardingSource, /\n\s*console\.info\('\[tempo\.paywall\]', payload\);/);
});

test('onboarding rhythm default matches the visible 3x weekly selection', () => {
  assert.match(onboardingSource, /useState<number \| null>\(3\)/);
  assert.doesNotMatch(onboardingSource, /useState<number \| null>\(null\)/);
});

test('password submission requires the verified recovery user id', () => {
  assert.match(resetPasswordSource, /recoveryUserId: string/);
  assert.match(resetPasswordSource, /updatePassword\(password, recoveryUserId\)/);
});

for (const [screen, source, handler] of [
  ['sign in', signInSource, 'handleSignIn'],
  ['sign up', signUpSource, 'handleSignUp'],
] as const) {
  test(`${screen} email submit uses the executable single-flight controller`, () => {
    const start = source.indexOf(`const ${handler}`);
    const body = source.slice(start, source.indexOf('const handleOAuth', start));
    assert.match(source, /const emailLoadingRef = useRef\(false\);/);
    assert.match(body, /if \(loading \|\| emailLoadingRef\.current/);
    assert.match(body, /runEmailSubmit\(\{[\s\S]*guard: emailLoadingRef,[\s\S]*setLoading,[\s\S]*operation: async \(\) =>/);
    assert.match(body, /onUnexpectedError:/);
    assert.match(body, /isValidEmail\(trimmedEmail\)/);
  });
}

test('forgot-password validates email locally and shares the synchronous guard', () => {
  const start = signInSource.indexOf('const handleForgotPassword');
  const body = signInSource.slice(start, signInSource.indexOf('return (', start));
  assert.match(body, /emailLoadingRef\.current/);
  assert.match(body, /isValidEmail\(trimmedEmail\)/);
});
