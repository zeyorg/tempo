import React, { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD } from '../shared/lib/fonts';
import {
  sendPasswordReset,
  signInWithAppleNative,
  signInWithEmail,
  signInWithGoogleNative,
  signInWithOAuth,
  type OAuthProvider,
} from '../supabase/auth';
import { GridBackground, OAuthButtons, authStyles as styles, useResponsive } from './authShared';
import { COLORS } from '../shared/lib/colors';

// TEMP DIAGNOSTIC — remove once the OTA-update investigation is closed.
let _updatesInfo = 'native module unavailable';
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Updates = Platform.OS === 'web' ? null : require('expo-updates');
  if (Updates) {
    _updatesInfo = Updates.isEmbeddedLaunch
      ? `embedded build (no OTA applied) · runtime ${Updates.runtimeVersion}`
      : `OTA update ${Updates.updateId ?? '?'} · created ${Updates.createdAt ?? '?'}`;
  }
} catch (e: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
  _updatesInfo = `expo-updates threw: ${e?.message ?? e}`;
}

export function SignInView({
  onBack,
  onCreateAccount,
  onSuccess,
}: {
  onBack: () => void;
  onCreateAccount: () => void;
  // Runs the pull→merge→push sequence and navigates on success (owned by AppRoot).
  onSuccess: () => Promise<void>;
}) {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const screen = useResponsive();

  const handleSignIn = async () => {
    if (loading) return;
    setError(null);
    setNotice(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail) return setError('Enter your email.');
    if (!password) return setError('Enter your password.');

    setLoading(true);
    const result = await signInWithEmail(trimmedEmail, password);
    if (!result.ok) {
      setLoading(false);
      setError(result.message);
      return;
    }
    await onSuccess();
    setLoading(false);
  };

  const handleOAuth = async (provider: OAuthProvider) => {
    setError(null);
    setNotice(null);
    const result =
      provider === 'google' ? await signInWithGoogleNative()
      : provider === 'apple' ? await signInWithAppleNative()
      : await signInWithOAuth(provider);
    if (result.ok) await onSuccess();
    else setError(result.message);
  };

  const handleForgotPassword = async () => {
    if (loading) return;
    setError(null);
    setNotice(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail) return setError('Enter your email first.');
    setLoading(true);
    try {
      const result = await sendPasswordReset(trimmedEmail);
      if (result.ok) setNotice('Password reset email sent. Check your inbox.');
      else setError(result.message);
    } finally {
      setLoading(false);
    }
  };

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

          {/* TEMP DIAGNOSTIC — remove once the OTA-update investigation is closed. */}
          <Text style={{ color: '#a33028', fontSize: 10, marginTop: 56 }} selectable>
            DEBUG: {_updatesInfo}
          </Text>

          <View style={styles.heading}>
            <Text style={[styles.headingLabel, { letterSpacing: -0.5, fontSize: screen.rf(40), fontFamily: DISPLAY_FONT_BOLD }]}>
              Welcome Back
            </Text>
            <Text
              style={[
                styles.headingSubtitle,
                { fontFamily: DISPLAY_FONT, fontSize: screen.rv({ compact: screen.rf(13), medium: 15, expanded: 17 }) },
              ]}
            >
              Sign in to pick up your training right where you left off.
            </Text>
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
                  autoComplete="password"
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

            <Pressable accessibilityRole="button" accessibilityLabel="Forgot password" onPress={handleForgotPassword} disabled={loading}>
              <Text style={[styles.forgotPassword, { fontFamily: DISPLAY_FONT_BOLD, fontSize: screen.rf(13) }]}>Forgot Password?</Text>
            </Pressable>

            {error ? (
              <Text accessibilityLabel="Sign in error" style={[styles.errorText, { fontFamily: DISPLAY_FONT, fontSize: screen.rf(13) }]}>
                {error}
              </Text>
            ) : null}
            {notice ? (
              <Text accessibilityLabel="Sign in notice" style={[styles.successText, { fontFamily: DISPLAY_FONT, fontSize: screen.rf(13) }]}>
                {notice}
              </Text>
            ) : null}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sign in"
            disabled={loading}
            onPress={handleSignIn}
            style={[
              styles.signUpButton,
              { marginTop: screen.rv<number>({ compact: 26, medium: 24, expanded: 28 }), opacity: loading ? 0.7 : 1 },
            ]}
          >
            <Text style={[styles.signUpButtonText, { fontSize: screen.rf(15), fontFamily: DISPLAY_FONT_BOLD }]}>
              {loading ? 'Signing in…' : 'Sign In'}
            </Text>
          </Pressable>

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
          <View style={[styles.socialButtonContainer, { paddingTop: screen.rv<number>({ compact: 18, medium: 16, expanded: 18 }) }]}>
            <OAuthButtons screen={screen} onPress={handleOAuth} />
          </View>

          <Pressable accessibilityRole="button" onPress={onCreateAccount} style={{ marginTop: 18 }}>
            <Text style={[styles.footerText, { fontFamily: DISPLAY_FONT, fontSize: screen.rf(14) }]}>
              Don't have an account? <Text style={styles.loginText}>Create Account</Text>
            </Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </GridBackground>
  );
}
