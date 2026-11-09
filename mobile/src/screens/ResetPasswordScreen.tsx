import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD, TYPE_STYLES } from '../shared/lib/fonts';
import { updatePassword } from '../supabase/auth';
import { GridBackground, authStyles as styles, useResponsive } from './authShared';
import { COLORS } from '../shared/lib/colors';
import { MIN_PASSWORD_LENGTH } from '../shared/constants/auth';
import { runEmailSubmit } from '../shared/lib/email';

export function ResetPasswordView({
  recoveryUserId,
  onBack,
  onSuccess,
}: {
  recoveryUserId: string;
  onBack: () => void;
  onSuccess: () => void;
}) {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const submittingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const screen = useResponsive();

  const handleSubmit = async () => {
    if (loading || submittingRef.current) return;
    setError(null);
    if (!password) return setError('Enter a new password.');
    if (password.length < MIN_PASSWORD_LENGTH) return setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
    if (password !== confirm) return setError('Passwords do not match.');

    await runEmailSubmit({
      guard: submittingRef,
      setLoading,
      operation: async () => {
        const result = await updatePassword(password, recoveryUserId);
        if (result.ok) onSuccess();
        else setError(result.message);
      },
      onUnexpectedError: () => setError('Could not update your password. Check your connection and try again.'),
    });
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

          <View style={styles.heading}>
            <Text style={[styles.headingLabel, { letterSpacing: -0.5, fontSize: screen.rf(40), fontFamily: DISPLAY_FONT_BOLD }]}>
              Reset Password
            </Text>
            <Text
              style={[
                styles.headingSubtitle,
                { fontFamily: DISPLAY_FONT, fontSize: screen.rv({ compact: TYPE_STYLES.body14.fontSize, medium: TYPE_STYLES.body16.fontSize, expanded: TYPE_STYLES.body18.fontSize }) },
              ]}
            >
              Choose a new password to finish resetting your account.
            </Text>
          </View>

          <View
            style={[
              styles.inputFieldBoxContainer,
              { paddingTop: screen.rv<number>({ compact: 30, medium: 34, expanded: 38 }) },
            ]}
          >
            <Text style={[styles.inputLabelField, { fontSize: screen.rf(18), fontFamily: DISPLAY_FONT_BOLD }]}>New Password</Text>
            <View style={styles.inputContainer}>
              <View style={styles.inputSecureFieldContainer}>
                <TextInput
                  placeholder="Enter your new password"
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
            <Text style={[styles.inputLabelField, { fontSize: screen.rf(18), fontFamily: DISPLAY_FONT_BOLD }]}>Confirm Password</Text>
            <View style={styles.inputContainer}>
              <TextInput
                placeholder="Re-enter your new password"
                placeholderTextColor={COLORS.inkSoft}
                secureTextEntry={!passwordVisible}
                autoCapitalize="none"
                autoComplete="password-new"
                value={confirm}
                onChangeText={text => { setConfirm(text); if (error) setError(null); }}
                editable={!loading}
                style={[styles.textInput, { fontFamily: DISPLAY_FONT }]}
              />
            </View>

            {error ? (
              <Text accessibilityLabel="Reset password error" style={[styles.errorText, { fontFamily: DISPLAY_FONT, fontSize: TYPE_STYLES.body14.fontSize }]}>
                {error}
              </Text>
            ) : null}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Update password"
            disabled={loading}
            onPress={handleSubmit}
            style={[
              styles.signUpButton,
              { marginTop: screen.rv<number>({ compact: 26, medium: 24, expanded: 28 }), opacity: loading ? 0.7 : 1 },
            ]}
          >
            <Text style={[styles.signUpButtonText, { fontSize: TYPE_STYLES.body16.fontSize, fontFamily: DISPLAY_FONT_BOLD }]}>
              {loading ? 'Updating…' : 'Update Password'}
            </Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </GridBackground>
  );
}
