import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

const signIn = fs.readFileSync(path.join(__dirname, '../src/screens/SignInScreen.tsx'), 'utf8');
const signUp = fs.readFileSync(path.join(__dirname, '../src/screens/SignUpScreen.tsx'), 'utf8');
const authShared = fs.readFileSync(path.join(__dirname, '../src/screens/authShared.tsx'), 'utf8');

const screens: [string, string][] = [
  ['sign in', signIn],
  ['sign up', signUp],
];

test('sign in and sign up render no Google provider', () => {
  for (const source of [signIn, signUp, authShared]) {
    assert.match(source, /Apple/);
    assert.doesNotMatch(source, /google/i);
  }
});

test('sign in and sign up never reference signInWithGoogleNative', () => {
  assert.match(authShared, /signInWithAppleNative\(/);
  for (const source of [signIn, signUp, authShared]) {
    assert.doesNotMatch(source, /signInWithGoogleNative/);
  }
});

test('the Apple option sits above the email field on sign in and sign up', () => {
  for (const [name, source] of screens) {
    const apple = source.indexOf('<AppleSignInButton');
    const email = source.indexOf('Email Address');
    assert.ok(apple >= 0 && email >= 0, `${name}: Apple option and email field must both render`);
    assert.ok(apple < email, `${name}: Apple option must come before the email field`);
  }
});

test('an OR divider separates the Apple option from the email form', () => {
  for (const [name, source] of screens) {
    const apple = source.indexOf('<AppleSignInButton');
    const or = source.indexOf('>OR</Text>');
    const email = source.indexOf('Email Address');
    assert.ok(apple >= 0 && or >= 0 && email >= 0, `${name}: Apple option, OR divider and email field must all render`);
    assert.ok(apple < or && or < email, `${name}: order must be Apple, OR, then email`);
  }
});

test('the native Apple button uses SIGN_IN on sign in and SIGN_UP on sign up', () => {
  assert.match(signIn, /buttonType=\{AppleAuthenticationButtonType\.SIGN_IN\}/);
  assert.match(signUp, /buttonType=\{AppleAuthenticationButtonType\.SIGN_UP\}/);
  assert.match(authShared, /<AppleAuthenticationButton[\s\S]*buttonType=\{buttonType\}/);
});

test('a cancelled Apple outcome shows no error on sign in and sign up', () => {
  const start = authShared.indexOf('export function runAppleSignIn');
  const body = authShared.slice(start, authShared.indexOf('export type ResponsiveBreakpoint', start));
  assert.match(body, /signInWithAppleNative\(\)/, 'Apple tap must call signInWithAppleNative');
  assert.match(body, /if \(!result\.cancelled\)\s*setError\(result\.message\);/, 'a cancelled outcome must not set an error');
  assert.match(body, /onUnexpectedError:/, 'a thrown Apple sign-in must show an error');
  for (const [name, source] of screens) {
    const handler = source.slice(source.indexOf('const handleOAuth'));
    assert.match(handler, /runAppleSignIn\(\{ guard: oauthLoadingRef/, `${name}: Apple tap must use the shared handler`);
  }
});

test('the custom Apple button uses Apple-approved wording on web and Android', () => {
  assert.match(authShared, /'Sign in with Apple'/);
  assert.match(authShared, /'Sign up with Apple'/);
  assert.doesNotMatch(authShared, /Continue using Apple/);
});
