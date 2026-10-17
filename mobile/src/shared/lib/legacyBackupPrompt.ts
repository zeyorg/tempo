import { Alert } from 'react-native';
import type { LegacyBackup } from '../../storage/legacyBackupStore';
import { describeLegacyItems } from './legacyBackup';
import type { LegacyItemCounts } from './legacyBackup';

export interface LegacyBackupChoices {
  onAdd: () => void;
  onKeepAccountOnly: () => void;
}

/** Plain-language copy for the old-data prompt (F-058). The user decides; nothing is merged silently. */
export function legacyBackupPromptText(counts: LegacyItemCounts): { title: string; message: string } {
  return {
    title: 'Old data on this phone',
    message: `Found ${describeLegacyItems(counts)} saved on this phone before you signed in. They aren't in your account yet. Add to my account copies only the missing reps and end-of-day notes; the old copy stays on this phone. Keep my account only deletes the old copy from this phone.`,
  };
}

export function legacyBackupKeepOnlyConfirmationText(): { title: string; message: string } {
  return {
    title: 'Keep my account only?',
    message: 'This permanently deletes the old copy from this phone, including any data that was not added to your account. Your existing account data is not affected. This can\'t be undone.',
  };
}

/**
 * Shows the account-choice prompt as a native alert. It cannot be dismissed by accident:
 * there is no tap-outside or back-button dismissal, and deleting needs a second confirmation.
 */
export function showLegacyBackupPrompt(
  backup: LegacyBackup,
  choices: LegacyBackupChoices,
  showAlert: typeof Alert.alert = Alert.alert,
): void {
  const counts = { reps: backup.missingReps, notes: backup.missingNotes };
  const { title, message } = legacyBackupPromptText(counts);
  showAlert(
    title,
    message,
    [
      { text: 'Add to my account', onPress: choices.onAdd },
      { text: 'Keep my account only', style: 'destructive', onPress: () => confirmKeepOnly(choices.onKeepAccountOnly, showAlert) },
    ],
    { cancelable: false },
  );
}

function confirmKeepOnly(onKeepAccountOnly: () => void, showAlert: typeof Alert.alert): void {
  const { title, message } = legacyBackupKeepOnlyConfirmationText();
  showAlert(
    title,
    message,
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete old copy', style: 'destructive', onPress: onKeepAccountOnly },
    ],
    { cancelable: false },
  );
}
