import { Alert, Linking, type AlertButton } from 'react-native';

const APPLE_SUBSCRIPTIONS_URL = 'https://apps.apple.com/account/subscriptions/';

type ShowAlert = (title: string, message?: string, buttons?: AlertButton[]) => void;

export function confirmAccountDeletion(
  account: string,
  onDelete: () => void,
  showAlert: ShowAlert = Alert.alert,
  openURL: (url: string) => Promise<unknown> = url => Linking.openURL(url),
): void {
  showAlert(
    'Delete your account?',
    `This permanently deletes ${account} and its synced data. If you have an Apple subscription, billing will continue until you cancel it. Manage your subscription before continuing.`,
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Manage subscription',
        onPress: async () => {
          try {
            await openURL(APPLE_SUBSCRIPTIONS_URL);
          } catch {
            showAlert('Could not open subscriptions', 'Open Settings, tap your name, then Subscriptions to manage your Apple subscription.');
          }
        },
      },
      {
        text: 'Continue',
        style: 'destructive',
        onPress: () => showAlert(
          'Are you sure?',
          'Your account and its synced data will be permanently deleted. There is no way to recover it.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete account', style: 'destructive', onPress: onDelete },
          ],
        ),
      },
    ],
  );
}
