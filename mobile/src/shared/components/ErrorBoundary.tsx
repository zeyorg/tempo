import React from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';
import { Button } from '../../components';
import { clearLocalUserStateForRecovery } from '../../storage';
import { saveActiveRep } from '../../storage/activeRep';
import { captureAnalyticsException } from '../lib/posthog';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  retryAttempted: boolean;
  resetInProgress: boolean;
  resetError: string | null;
}

const INITIAL_STATE: ErrorBoundaryState = {
  hasError: false,
  retryAttempted: false,
  resetInProgress: false,
  resetError: null,
};

// Last-resort net for uncaught render errors. The first failure gets one safe
// remount; a repeated failure offers an explicit, confirmed local-data reset
// so corrupted persisted state cannot trap the user in an infinite loop.
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = INITIAL_STATE;

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: unknown, info: { componentStack: string }) {
    captureAnalyticsException(error);
    console.error('[ErrorBoundary] Uncaught render error:', error, info.componentStack);
  }

  private retry = () => {
    this.setState({
      hasError: false,
      retryAttempted: true,
      resetError: null,
    });
  };

  private resetLocalData = () => {
    if (Platform.OS === 'web') {
      const confirmed = globalThis.confirm?.(
        'Reset local data? This permanently removes reps and settings saved only on this device.',
      );
      if (confirmed) void this.performLocalReset();
      return;
    }
    Alert.alert(
      'Reset local data?',
      'This permanently removes reps and settings saved only on this device. Signed-in cloud data can return after you sign in again.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset Local Data',
          style: 'destructive',
          onPress: () => { void this.performLocalReset(); },
        },
      ],
    );
  };

  private performLocalReset = async () => {
    this.setState({ resetInProgress: true, resetError: null });
    try {
      await saveActiveRep(null);
      await clearLocalUserStateForRecovery();
      this.setState(INITIAL_STATE);
    } catch (error) {
      console.error('[ErrorBoundary] Local recovery reset failed:', error);
      this.setState({
        resetInProgress: false,
        resetError: 'Local data could not be reset. Keep Tempo open and try again.',
      });
    }
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    const repeatedFailure = this.state.retryAttempted;
    return (
      <View style={styles.container} className="bg-paper">
        <View style={styles.content}>
          <Text style={styles.title} className="text-ink">
            {repeatedFailure ? 'Tempo could not reopen' : 'Something went wrong'}
          </Text>
          <Text style={styles.body} className="text-ink-mute">
            {repeatedFailure
              ? 'A damaged on-device cache may be blocking startup. You can reset local data to open Tempo again.'
              : 'Tempo hit an error while opening this screen. Try once more; your saved reps stay on this device.'}
          </Text>
          {repeatedFailure && (
            <Text style={styles.warning} className="text-ink-mute">
              Resetting removes reps and settings saved only on this device. Signed-in cloud data can return after you sign in again.
            </Text>
          )}
          {this.state.resetError && (
            <Text accessibilityRole="alert" style={styles.error} className="text-rust">
              {this.state.resetError}
            </Text>
          )}
          <View style={styles.actions}>
            {repeatedFailure ? (
              <Button
                variant="danger"
                disabled={this.state.resetInProgress}
                onPress={this.resetLocalData}
              >
                {this.state.resetInProgress ? 'Resetting...' : 'Reset Local Data'}
              </Button>
            ) : (
              <Button onPress={this.retry}>Try Again</Button>
            )}
          </View>
        </View>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 48,
  },
  content: {
    width: '100%',
    maxWidth: 440,
    alignItems: 'center',
    gap: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'center',
  },
  body: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
  },
  warning: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
  },
  error: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 20,
  },
  actions: {
    width: '100%',
    marginTop: 16,
  },
});
