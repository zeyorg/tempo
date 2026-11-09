import { COLORS } from '../shared/lib/colors';
// Shared chrome for the Reacticx V2 auth screens (Sign Up / Sign In / Reset
// Password): the Skia grid background, responsive helper, and the common
// input/button/footer styles. Extracted verbatim from the original SignUpScreen
// so all three screens stay pixel-identical. Do not redesign.
import React, { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View, type ScaledSize } from 'react-native';
import { AntDesign } from '@expo/vector-icons';
import { AppleAuthenticationButton, AppleAuthenticationButtonStyle, AppleAuthenticationButtonType } from 'expo-apple-authentication';
import { DISPLAY_FONT } from '../shared/lib/fonts';
import { runEmailSubmit } from '../shared/lib/email';
import { signInWithAppleNative } from '../supabase/auth';
import {
  Canvas,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Skia,
  vec,
  type SkPaint,
  type SkPath,
} from '@shopify/react-native-skia';

// Apple button handler shared by Sign In and Sign Up. The guard ref blocks a
// second tap before the loading state renders; a thrown error (network, native
// module) shows a message instead of an unhandled rejection.
export function runAppleSignIn({
  guard,
  setLoading,
  setError,
  onSuccess,
}: {
  guard: { current: boolean };
  setLoading: (loading: boolean) => void;
  setError: (message: string | null) => void;
  onSuccess: () => void | Promise<void>;
}): Promise<boolean> {
  setError(null);
  return runEmailSubmit({
    guard,
    setLoading,
    operation: async () => {
      // Dismissing Apple's sheet is not an error.
      const result = await signInWithAppleNative();
      if (result.ok) await onSuccess();
      else if (!result.cancelled) setError(result.message);
    },
    onUnexpectedError: () => setError('Could not sign in with Apple. Check your connection and try again.'),
  });
}

export type ResponsiveBreakpoint = 'compact' | 'medium' | 'expanded';

export type ResponsiveScreen = ScaledSize & {
  breakpoint: ResponsiveBreakpoint;
  rf: (value: number) => number;
  rv: <T,>(values: Record<ResponsiveBreakpoint, T>) => T;
};

export function useResponsive(): ResponsiveScreen {
  const size = useWindowDimensions();
  const breakpoint: ResponsiveBreakpoint = size.width < 420 ? 'compact' : size.width < 768 ? 'medium' : 'expanded';

  return {
    ...size,
    breakpoint,
    rf: value => value,
    rv: values => values[breakpoint],
  };
}

interface IGridBackground {
  cellSize?: number;
  lineColor?: string;
  lineWidth?: number;
  backgroundColor?: string;
  showVignette?: boolean;
  showTopFade?: boolean;
  showBottomFade?: boolean;
  children?: React.ReactNode;
}

export const GridBackground: React.FC<IGridBackground> = ({
  cellSize = 60,
  lineColor = '#ddd4c4',
  lineWidth = StyleSheet.hairlineWidth,
  backgroundColor = COLORS.paper,
  showVignette = true,
  showTopFade = true,
  showBottomFade = true,
  children,
}) => {
  const { width, height }: ScaledSize = useWindowDimensions();

  // ponytail: @shopify/react-native-skia has no CanvasKit/WASM loader wired for
  // web in this app, and a bare <Canvas> blanks the whole subtree there. The grid
  // is decorative, so on web we render the same paper background without Skia.
  // Native is untouched and stays pixel-identical. Drop this guard if/when web
  // Skia is set up (LoadSkiaWeb / WithSkiaWeb).
  const skiaEnabled = Platform.OS !== 'web';

  const gridPath = useMemo<SkPath | null>(() => {
    if (!skiaEnabled) return null; // Skia is undefined on web — never touch it there.
    const path = Skia.Path.Make();

    const cols = Math.ceil(width / cellSize);
    for (let i = 0; i <= cols; i++) {
      const x = i * cellSize;
      path.moveTo(x, 0);
      path.lineTo(x, height);
    }
    const rows = Math.ceil(height / cellSize);
    for (let j = 0; j <= rows; j++) {
      const y = j * cellSize;
      path.moveTo(0, y);
      path.lineTo(width, y);
    }

    return path;
  }, [width, height, cellSize, skiaEnabled]);

  const gridPaint = useMemo<SkPaint | null>(() => {
    if (!skiaEnabled) return null;
    const paint = Skia.Paint();
    paint.setColor(Skia.Color(lineColor));
    paint.setStrokeWidth(lineWidth);
    paint.setStyle(1);
    paint.setAntiAlias(true);
    return paint;
  }, [lineColor, lineWidth, skiaEnabled]);

  if (!skiaEnabled) {
    return <View style={[authStyles.gridContainer, { backgroundColor }]}>{children}</View>;
  }

  return (
    <View style={[authStyles.gridContainer, { backgroundColor }]}>
      <Canvas style={StyleSheet.absoluteFill}>
        <Path path={gridPath!} paint={gridPaint!} />

        {showTopFade && (
          <Rect x={0} y={0} width={width} height={height * 0.35}>
            <LinearGradient start={vec(0, 0)} end={vec(0, height * 0.35)} colors={[`${COLORS.paper}ff`, `${COLORS.paper}00`]} />
          </Rect>
        )}

        {showVignette && (
          <Rect x={0} y={0} width={width} height={height}>
            <RadialGradient c={vec(width / 2, height * 0.7)} r={Math.max(width, height) * 0.6} colors={['#00000000', `${COLORS.clay}33`]} />
          </Rect>
        )}

        {showBottomFade && (
          <Rect x={0} y={height * 0.1} width={width} height={height * 0.9}>
            <LinearGradient start={vec(0, height * 0.1)} end={vec(0, height)} colors={[`${COLORS.paper}00`, `${COLORS.paper}ff`]} />
          </Rect>
        )}
      </Canvas>
      {children}
    </View>
  );
};

// iOS uses Apple's system button for its approved styling. Elsewhere the custom
// button carries Apple's approved "Sign in/up with Apple" wording.
export function AppleSignInButton({
  screen,
  buttonType,
  onPress,
}: {
  screen: ResponsiveScreen;
  buttonType: AppleAuthenticationButtonType;
  onPress: () => void;
}) {
  if (Platform.OS === 'ios') {
    return (
      <AppleAuthenticationButton
        buttonType={buttonType}
        buttonStyle={AppleAuthenticationButtonStyle.WHITE_OUTLINE}
        cornerRadius={15}
        onPress={onPress}
        style={authStyles.appleNativeButton}
      />
    );
  }
  const label = buttonType === AppleAuthenticationButtonType.SIGN_UP ? 'Sign up with Apple' : 'Sign in with Apple';
  const padH = screen.rv<number>({ compact: 45, medium: 20, expanded: screen.width * 0.15 });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[authStyles.socialLoginButton, { paddingHorizontal: padH }]}
    >
      <AntDesign name="apple" size={22} color="#111111" />
      <Text style={[authStyles.socialIconsText, { fontFamily: DISPLAY_FONT }]}>{label}</Text>
    </Pressable>
  );
}

// Shared styles for the auth screens — identical values to the original
// SignUpScreen so Sign In / Reset Password match exactly.
export const authStyles = StyleSheet.create({
  gridContainer: {
    flex: 1,
    position: 'relative',
  },
  container: {
    flex: 1,
  },
  scrollContainer: {
    paddingHorizontal: 18,
    paddingBottom: 18,
  },
  backButton: {
    alignItems: 'center',
    backgroundColor: COLORS.paperLift,
    borderColor: '#ddd4c4',
    borderRadius: 999,
    borderWidth: 1,
    height: 42,
    justifyContent: 'center',
    left: 18,
    position: 'absolute',
    top: 10,
    width: 42,
  },
  heading: {
    gap: 4,
  },
  headingLabel: {
    color: '#1e1714',
    letterSpacing: -0.5,
  },
  headingSubtitle: {
    color: '#2e2622',
  },
  inputFieldBoxContainer: {
    gap: 9,
  },
  inputLabelField: {
    color: '#1e1714',
  },
  inputContainer: {
    height: 50,
    backgroundColor: COLORS.paperLift,
    borderColor: '#ddd4c4',
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
    marginBottom: 10,
  },
  textInput: {
    flex: 1,
    paddingHorizontal: 16,
    color: '#1e1714',
  },
  inputSecureFieldContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  eyeIconContainer: {
    paddingRight: 20,
  },
  tos: {
    color: '#2e2622',
    letterSpacing: -0.3,
  },
  errorText: {
    color: '#a33028',
    letterSpacing: -0.2,
  },
  successText: {
    color: COLORS.sageDeep,
    letterSpacing: -0.2,
  },
  forgotPassword: {
    color: '#a33028',
    textAlign: 'right',
    textDecorationLine: 'underline',
  },
  signUpButton: {
    backgroundColor: '#a33028',
    paddingVertical: 16,
    borderRadius: 99,
    alignItems: 'center',
  },
  signUpButtonText: {
    color: '#f8f2e6',
  },
  dividerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  divider: {
    height: 0.28,
    backgroundColor: '#ddd4c4',
  },
  dividerText: {
    color: '#2e2622',
    fontSize: 14,
  },
  socialButtonContainer: {
    gap: 12,
  },
  socialLoginButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    gap: 12,
    justifyContent: 'center',
    borderColor: '#ddd4c4',
    borderWidth: 0.5,
    paddingVertical: 11,
    borderRadius: 15,
  },
  appleNativeButton: {
    height: 44,
  },
  socialIconsText: {
    color: '#111111',
    fontSize: 16,
  },
  footerText: {
    textAlign: 'center',
    color: '#2e2622',
    marginTop: 8,
  },
  loginText: {
    color: '#a33028',
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
});
