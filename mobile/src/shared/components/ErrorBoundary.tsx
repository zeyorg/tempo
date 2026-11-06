import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../../components';
import { UnconfirmedAccountDeletionError } from '../../storage';
import { captureAnalyticsException } from '../lib/posthog';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  unconfirmedDeletion: boolean;
  retryAttempted: boolean;
}

const INITIAL_STATE: ErrorBoundaryState = {
  hasError: false,
  unconfirmedDeletion: false,
  retryAttempted: false,
};

// Last-resort net for uncaught render errors. The first failure gets one safe
// remount; repeated failures direct the user to support without clearing data.
// shortcut: local reset is disabled until recovery storage races are fixed.
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = INITIAL_STATE;

  static getDerivedStateFromError(error: unknown) {
    return { hasError: true, unconfirmedDeletion: error instanceof UnconfirmedAccountDeletionError };
  }

  componentDidCatch(error: unknown, info: { componentStack: string }) {
    captureAnalyticsException(error);
    console.error('[ErrorBoundary] Uncaught render error:', error, info.componentStack);
  }

  private retry = () => {
    this.setState({
      hasError: false,
      retryAttempted: true,
    });
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    if (this.state.unconfirmedDeletion) {
      return (
        <View style={styles.container} className="bg-paper">
          <View style={styles.content}>
            <Text style={styles.title} className="text-ink">Account deletion needs attention</Text>
            <Text selectable style={styles.body} className="text-ink-mute">
              Do not reset or reinstall Tempo. Contact support@focustempo.app for help.
            </Text>
          </View>
        </View>
      );
    }

    const repeatedFailure = this.state.retryAttempted;
    return (
      <View style={styles.container} className="bg-paper">
        <View style={styles.content}>
          <Text style={styles.title} className="text-ink">
            {repeatedFailure ? 'Tempo could not reopen' : 'Something went wrong'}
          </Text>
          <Text selectable style={styles.body} className="text-ink-mute">
            {repeatedFailure
              ? 'Do not reset or reinstall Tempo. Contact support@focustempo.app for help.'
              : 'Tempo hit an error while opening this screen. Try once more; your saved reps stay on this device.'}
          </Text>
          <View style={styles.actions}>
            <Button onPress={this.retry}>Try Again</Button>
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
  actions: {
    width: '100%',
    marginTop: 16,
  },
});
