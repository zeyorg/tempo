import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { DISPLAY_FONT, DISPLAY_FONT_BOLD } from '../shared/lib/fonts';
import { signInWithGoogleNative, signInWithOAuth, type OAuthProvider } from '../supabase/auth';
import { GridBackground, OAuthButtons, authStyles as styles, useResponsive } from './authShared';

export function SignInView({
  onBack,
  onCreateAccount,
  onSuccess,
}: {
  onBack: () => void;
  onCreateAccount: () => void;
  onSuccess: () => Promise<void>;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const screen = useResponsive();

  const handleOAuth = async (provider: OAuthProvider) => {
    if (loading) return;
    setError(null);
    setLoading(true);
    const result = provider === 'google' ? await signInWithGoogleNative() : await signInWithOAuth(provider);
    if (result.ok) await onSuccess();
    else setError(result.message);
    setLoading(false);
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
            <Text style={[styles.headingLabel, { fontSize: screen.rf(40), fontFamily: DISPLAY_FONT_BOLD }]}>
              Welcome Back
            </Text>
            <Text
              style={[
                styles.headingSubtitle,
                { fontFamily: DISPLAY_FONT, fontSize: screen.rv({ compact: screen.rf(13), medium: 15, expanded: 17 }) },
              ]}
            >
              Sign in with Google to pick up your training right where you left off.
            </Text>
          </View>

          <View style={[styles.socialButtonContainer, { paddingTop: screen.rv<number>({ compact: 34, medium: 38, expanded: 42 }), opacity: loading ? 0.7 : 1 }]}>
            <OAuthButtons screen={screen} onPress={handleOAuth} />
          </View>

          {error ? (
            <Text accessibilityLabel="Sign in error" style={[styles.errorText, { fontFamily: DISPLAY_FONT, fontSize: screen.rf(13), marginTop: 14 }]}>
              {error}
            </Text>
          ) : null}

          <Pressable accessibilityRole="button" onPress={onCreateAccount} style={{ marginTop: 18 }}>
            <Text style={[styles.footerText, { fontFamily: DISPLAY_FONT, fontSize: screen.rf(14) }]}>
              New here? <Text style={styles.loginText}>Create Account</Text>
            </Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </GridBackground>
  );
}
