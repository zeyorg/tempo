import { Alert } from 'react-native';
import type { LegacyBackup } from '../../storage/legacyBackupStore';
import { describeLegacyItems } from './legacyBackup';
import type { LegacyItemCounts } from './legacyBackup';

export interface LegacyBackupChoices {
  onAdd: () => void;
  onKeep: () => void;
  onDelete: () => void;
}

/** Plain-language copy for the old-data prompt (F-058). The user decides; nothing is merged silently. */
export function legacyBackupPromptText(counts: LegacyItemCounts): { title: string; message: string } {
  return {
    title: 'Old data on this phone',
    message: `Found ${describeLegacyItems(counts)} saved on this phone before you signed in. They aren't in your account yet. A copy stays on this phone; deleting your account removes it.`,
  };
}

/**
 * Shows the three-way choice as a native alert. It cannot be dismissed by accident:
 * there is no tap-outside or back-button dismissal, and deleting needs a second confirmation.
 */
export function showLegacyBackupPrompt(backup: LegacyBackup, choices: LegacyBackupChoices): void {
  const counts = { reps: backup.missingReps, notes: backup.missingNotes };
  const { title, message } = legacyBackupPromptText(counts);
  Alert.alert(
    title,
    message,
    [
      { text: 'Add to my account', onPress: choices.onAdd },
      { text: 'Keep my account only', onPress: choices.onKeep },
      { text: 'Delete the old data', style: 'destructive', onPress: () => confirmDelete(counts, choices.onDelete) },
    ],
    { cancelable: false },
  );
}

function confirmDelete(counts: LegacyItemCounts, onDelete: () => void): void {
  Alert.alert(
    'Delete the old data?',
    `This removes ${describeLegacyItems(counts)} from this phone for good. It can't be undone. Your account isn't affected.`,
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: onDelete },
    ],
    { cancelable: false },
  );
}
