import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

// ponytail: last-resort net for uncaught render errors. Without this, a release
// build silently unmounts to a blank white screen with no crash report (RN's
// dev-only red box doesn't exist in production) -- this trades that for a
// screen the user can actually act on.
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: unknown, info: { componentStack: string }) {
    console.error('[ErrorBoundary] Uncaught render error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container} className="bg-paper">
          <Text style={styles.title} className="text-ink">Something went wrong</Text>
          <Text style={styles.body} className="text-ink-mute">
            Your reps are saved. Restarting the app should fix this.
          </Text>
          <Pressable
            onPress={() => this.setState({ hasError: false })}
            style={styles.button}
            className="bg-ember"
          >
            <Text style={styles.buttonText}>Try Again</Text>
          </Pressable>
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
  },
  body: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
  },
  button: {
    marginTop: 16,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 999,
  },
  buttonText: {
    color: '#fdf8f0',
    fontWeight: '700',
    fontSize: 15,
  },
});
