import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import { AppleAuthenticationButtonType } from 'expo-apple-authentication';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD, TYPE_STYLES } from '../shared/lib/fonts';
import { signInWithAppleNative, signUpOrLinkEmail } from '../supabase/auth';
import { AppleSignInButton, GridBackground, authStyles as styles, useResponsive } from './authShared';
import { COLORS } from '../shared/lib/colors';
import { MIN_PASSWORD_LENGTH } from '../shared/constants/auth';
import { isValidEmail, runEmailSubmit } from '../shared/lib/email';

export function SignUpView({
  onBack,
  onSignIn,
  onSuccess,
}: {
  onBack: () => void;
  onSignIn: () => void;
  // Runs pull→merge→push and navigates on success (owned by AppRoot).
  onSuccess: () => void | Promise<void>;
}) {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const emailLoadingRef = useRef(false);
  const oauthLoadingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [emailTaken, setEmailTaken] = useState(false);
  const [awaitingVerification, setAwaitingVerification] = useState(false);
  const screen = useResponsive();

  const handleSignUp = async () => {
    if (loading || emailLoadingRef.current || oauthLoadingRef.current) return;
    setError(null);
    setEmailTaken(false);
    const trimmedEmail = email.trim();
    if (!trimmedEmail) return setError('Enter your email.');
    if (!isValidEmail(trimmedEmail)) return setError('Enter a valid email address.');
    if (!password) return setError('Enter a password.');
    if (password.length < MIN_PASSWORD_LENGTH) return setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);

    await runEmailSubmit({
      guard: emailLoadingRef,
      setLoading,
      operation: async () => {
        const result = await signUpOrLinkEmail(trimmedEmail, password);
        if (result.ok) {
          if (result.needsEmailConfirmation) {
            setAwaitingVerification(true);
            return;
          }
          await onSuccess(); // keeps the button in its loading state through the push+nav
          return;
        }
        setError(result.message);
        if (result.emailTaken) setEmailTaken(true);
      },
      onUnexpectedError: () => setError('Could not create your account. Check your connection and try again.'),
    });
  };

  const handleOAuth = async () => {
    if (loading || oauthLoadingRef.current || emailLoadingRef.current) return;
    oauthLoadingRef.current = true;
    setLoading(true);
    setError(null);
    try {
      // Dismissing Apple's sheet is not an error.
      const result = await signInWithAppleNative();
      if (result.ok) await onSuccess();
      else if (!result.cancelled) setError(result.message);
    } finally {
      oauthLoadingRef.current = false;
      setLoading(false);
    }
  };

  if (awaitingVerification) {
    return (
      <GridBackground cellSize={55} lineColor="#ddd4c4" showVignette={true} showTopFade={false}>
        <SafeAreaView style={styles.container}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.scrollContainer,
              { paddingTop: screen.rv<number>({ compact: 56, medium: 64, expanded: 72 }) },
            ]}
          >
            <Pressable accessibilityRole="button" accessibilityLabel="Back to sign in" onPress={onSignIn} style={styles.backButton}>
              <Ionicons name="chevron-back" size={24} color="#1e1714" />
            </Pressable>

            <View style={styles.heading}>
              <Text style={[styles.headingLabel, { letterSpacing: -0.5, fontSize: screen.rf(40), fontFamily: DISPLAY_FONT_BOLD }]}>
                Check Your Email
              </Text>
              <Text
                style={[
                  styles.headingSubtitle,
                  { fontFamily: DISPLAY_FONT, fontSize: screen.rv({ compact: TYPE_STYLES.body14.fontSize, medium: TYPE_STYLES.body16.fontSize, expanded: TYPE_STYLES.body18.fontSize }) },
                ]}
              >
                We sent a verification link to {email.trim()}. Tap it to activate your account, then sign in.
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to Sign In"
              onPress={onSignIn}
              style={[styles.signUpButton, { marginTop: screen.rv<number>({ compact: 26, medium: 24, expanded: 28 }) }]}
            >
              <Text style={[styles.signUpButtonText, { fontSize: TYPE_STYLES.body16.fontSize, fontFamily: DISPLAY_FONT_BOLD }]}>Back to Sign In</Text>
            </Pressable>
          </ScrollView>
        </SafeAreaView>
      </GridBackground>
    );
  }

  return (
    <GridBackground cellSize={55} lineColor="#ddd4c4" showVignette={true} showTopFade={false}>
      <SafeAreaView style={styles.container}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContainer,
            { paddingTop: screen.rv<number>({ compact: 56, medium: 64, expanded: 72 }) },
          ]}
        >
          <Pressable accessibilityRole="button" accessibilityLabel="Back to profile" onPress={onBack} style={styles.backButton}>
            <Ionicons name="chevron-back" size={24} color="#1e1714" />
          </Pressable>

          <View style={styles.heading}>
            <Text style={[styles.headingLabel, { letterSpacing: -0.5, fontSize: screen.rf(40), fontFamily: DISPLAY_FONT_BOLD }]}>
              Create Account
            </Text>
            <Text
              style={[
                styles.headingSubtitle,
                { fontFamily: DISPLAY_FONT, fontSize: screen.rv({ compact: TYPE_STYLES.body14.fontSize, medium: TYPE_STYLES.body16.fontSize, expanded: TYPE_STYLES.body18.fontSize }) },
              ]}
            >
              Happy to see you here! Let's start by creating your account.
            </Text>
          </View>

          <View style={[styles.socialButtonContainer, { paddingTop: screen.rv<number>({ compact: 30, medium: 34, expanded: 38 }) }]}>
            <AppleSignInButton screen={screen} buttonType={AppleAuthenticationButtonType.SIGN_UP} onPress={handleOAuth} />
          </View>

          <View style={[styles.dividerContainer, { marginTop: screen.rv<number>({ compact: 22, medium: 20, expanded: 24 }) }]}>
            <View
              style={[
                styles.divider,
                { width: screen.rv<number>({ compact: 120, medium: screen.width * 0.35, expanded: screen.width * 0.4 }) },
              ]}
            />
            <Text style={[styles.dividerText, { fontFamily: DISPLAY_FONT }]}>OR</Text>
            <View
              style={[
                styles.divider,
                { width: screen.rv<number>({ compact: 120, medium: screen.width * 0.35, expanded: screen.width * 0.4 }) },
              ]}
            />
          </View>

          <View
            style={[
              styles.inputFieldBoxContainer,
              { paddingTop: screen.rv<number>({ compact: 30, medium: 34, expanded: 38 }) },
            ]}
          >
            <Text style={[styles.inputLabelField, { fontSize: screen.rf(18), fontFamily: DISPLAY_FONT_BOLD }]}>Email Address</Text>
            <View style={styles.inputContainer}>
              <TextInput
                placeholder="sample@gmail.com"
                placeholderTextColor={COLORS.inkSoft}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                value={email}
                onChangeText={text => { setEmail(text); if (error) setError(null); }}
                editable={!loading}
                style={[styles.textInput, { fontFamily: DISPLAY_FONT }]}
              />
            </View>
            <Text style={[styles.inputLabelField, { fontSize: screen.rf(18), fontFamily: DISPLAY_FONT_BOLD }]}>Password</Text>
            <View style={styles.inputContainer}>
              <View style={styles.inputSecureFieldContainer}>
                <TextInput
                  placeholder="Enter your password"
                  placeholderTextColor={COLORS.inkSoft}
                  secureTextEntry={!passwordVisible}
                  autoCapitalize="none"
                  autoComplete="password-new"
                  value={password}
                  onChangeText={text => { setPassword(text); if (error) setError(null); }}
                  editable={!loading}
                  style={[styles.textInput, { fontFamily: DISPLAY_FONT }]}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'}
                  onPress={() => setPasswordVisible(prev => !prev)}
                  style={styles.eyeIconContainer}
                >
                  <Ionicons name={passwordVisible ? 'eye-off-sharp' : 'eye-sharp'} size={22} color="#2e2622" />
                </Pressable>
              </View>
            </View>

            {error ? (
              <Text accessibilityLabel="Sign up error" style={[styles.errorText, { fontFamily: DISPLAY_FONT, fontSize: TYPE_STYLES.body14.fontSize }]}>
                {error}
              </Text>
            ) : null}
            {emailTaken ? (
              <Pressable accessibilityRole="button" onPress={onSignIn}>
                <Text style={[styles.loginText, { fontFamily: DISPLAY_FONT_BOLD, fontSize: TYPE_STYLES.body14.fontSize }]}>Go to Sign In</Text>
              </Pressable>
            ) : null}

            <Text style={[styles.tos, { fontFamily: DISPLAY_FONT, fontSize: TYPE_STYLES.body14.fontSize }]}>
              I agree to the{' '}
              <Text
                style={{ fontFamily: DISPLAY_FONT_BOLD, textDecorationLine: 'underline' }}
                onPress={() => WebBrowser.openBrowserAsync('https://focustempo.app/terms.html')}
              >
                Terms and Conditions
              </Text>{' '}
              and{' '}
              <Text
                style={{ fontFamily: DISPLAY_FONT_BOLD, textDecorationLine: 'underline' }}
                onPress={() => WebBrowser.openBrowserAsync('https://focustempo.app/privacy.html')}
              >
                Privacy Policy
              </Text>
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sign up"
            disabled={loading}
            onPress={handleSignUp}
            style={[
              styles.signUpButton,
              { marginTop: screen.rv<number>({ compact: 26, medium: 24, expanded: 28 }), opacity: loading ? 0.7 : 1 },
            ]}
          >
            <Text style={[styles.signUpButtonText, { fontSize: TYPE_STYLES.body16.fontSize, fontFamily: DISPLAY_FONT_BOLD }]}>
              {loading ? 'Creating account…' : 'Sign Up'}
            </Text>
          </Pressable>

          <Pressable accessibilityRole="button" onPress={onSignIn} style={{ marginTop: 18 }}>
            <Text style={[styles.footerText, { fontFamily: DISPLAY_FONT, fontSize: screen.rf(14) }]}>
              Already have an account? <Text style={styles.loginText}>Sign In</Text>
            </Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </GridBackground>
  );
}
