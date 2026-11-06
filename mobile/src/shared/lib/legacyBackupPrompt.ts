import { Alert } from 'react-native';
import { LEGACY_BACKUP_KEY } from '../../storage/legacyBackupStore';
import type { LegacyBackup } from '../../storage/legacyBackupStore';
import { describeLegacyItems } from './legacyBackup';
import type { LegacyItemCounts } from './legacyBackup';

export interface LegacyBackupChoices {
  onAdd: () => void;
  onKeepAccountOnly: () => void;
  onCancel?: () => void;
}

export type LegacyDialogButton = { text: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void };
/** Presents a review prompt. AppRoot supplies its app-controlled dialog; the default is the native alert. */
export type LegacyDialogPresenter = (title: string, message: string, buttons: LegacyDialogButton[], options?: { cancelable?: boolean }) => void;

/** Plain-language copy for the old-data prompt (F-058). The user decides; nothing is merged silently. */
export function legacyBackupPromptText(counts: LegacyItemCounts): { title: string; message: string } {
  const items = describeLegacyItems(counts);
  return {
    title: 'Old data on this phone',
    message: (items
      ? `Found ${items} saved on this phone before you signed in. Your account doesn't have them yet. Add to my account adds only the reps and end-of-day notes it is missing.`
      : 'Your account already has everything saved on this phone before you signed in. Add to my account adds nothing new.')
      + ' The old copies stay on this phone. Keep my account only deletes all old copies from this phone.',
  };
}

export function legacyBackupKeepOnlyConfirmationText(): { title: string; message: string } {
  return {
    title: 'Keep my account only?',
    message: 'This permanently deletes all old copies from this phone, including any data that was not added to your account. Your existing account data is not affected. This can\'t be undone.',
  };
}

/**
 * Shows the account-choice prompt as a native alert. It cannot be dismissed by accident:
 * there is no tap-outside or back-button dismissal, and deleting needs a second confirmation.
 */
export function showLegacyBackupPrompt(
  backup: LegacyBackup,
  choices: LegacyBackupChoices,
  showAlert: LegacyDialogPresenter = Alert.alert,
): void {
  const counts = { reps: backup.missingReps, notes: backup.missingNotes };
  const { title, message } = legacyBackupPromptText(counts);
  showAlert(
    title,
    message,
    [
      { text: 'Add to my account', onPress: choices.onAdd },
      { text: 'Keep my account only', style: 'destructive', onPress: () => confirmKeepOnly(choices.onKeepAccountOnly, showAlert, choices.onCancel) },
    ],
    { cancelable: false },
  );
}

function confirmKeepOnly(onKeepAccountOnly: () => void, showAlert: LegacyDialogPresenter, onCancel?: () => void): void {
  const { title, message } = legacyBackupKeepOnlyConfirmationText();
  showAlert(
    title,
    message,
    [
      { text: 'Cancel', style: 'cancel', onPress: onCancel },
      { text: 'Delete all old copies', style: 'destructive', onPress: onKeepAccountOnly },
    ],
    { cancelable: false },
  );
}


export type LegacyCopyReviewEntry = { key: string; index: number; backup: LegacyBackup | null };
export type LegacyCopyReviewAction = 'add' | 'deleteAll' | 'keep' | 'delete' | 'later';
export type LegacyCopyReviewStep = {
  key: string;
  title: string;
  body: string;
  options: { label: string; action: LegacyCopyReviewAction; confirmation?: { title: string; message: string } }[];
};

export function buildLegacyCopyReview(entries: readonly LegacyCopyReviewEntry[]): LegacyCopyReviewStep[] {
  const unreadableEntries = entries.filter(entry => entry.backup === null);
  const unreadable = unreadableEntries.length;
  const unreadableText = `${unreadable} old ${unreadable === 1 ? 'copy cannot' : 'copies cannot'} be read. They are removed only if you choose Keep my account only.`;
  const steps: LegacyCopyReviewStep[] = entries.filter(entry => entry.backup?.status === 'pending')
    .map(entry => {
      if (entry.key === LEGACY_BACKUP_KEY) {
        const text = legacyBackupPromptText({ reps: entry.backup!.missingReps, notes: entry.backup!.missingNotes });
        return {
          key: entry.key,
          title: text.title,
          body: text.message + (unreadable ? ` ${unreadableText}` : ''),
          options: [
            { label: 'Add to my account', action: 'add' as const },
            { label: 'Keep my account only', action: 'deleteAll' as const, confirmation: legacyBackupKeepOnlyConfirmationText() },
          ],
        };
      }
      return {
        key: entry.key,
        title: 'Another old copy',
        body: 'Keep this old copy on this phone or delete it.',
        options: [
          { label: 'Keep', action: 'keep' as const },
          { label: 'Delete', action: 'delete' as const, confirmation: { title: 'Delete this old copy?', message: "This permanently deletes this old copy from this phone. This can't be undone." } },
        ],
      };
    });
  if (unreadable && !steps.some(step => step.key === LEGACY_BACKUP_KEY)) {
    steps.unshift({
      key: unreadableEntries[0].key,
      title: 'Old data on this phone',
      body: `${unreadable} old ${unreadable === 1 ? 'copy cannot' : 'copies cannot'} be read. Choose Keep my account only to delete all old copies from this phone, including any you have not reviewed. Choose Not now to keep everything for now.`,
      options: [{ label: 'Keep my account only', action: 'deleteAll', confirmation: legacyBackupKeepOnlyConfirmationText() }, { label: 'Not now', action: 'later' }],
    });
  }
  return steps;
}

export function nextLegacyCopyReviewStep(
  entries: readonly LegacyCopyReviewEntry[], key: string, action: LegacyCopyReviewAction,
): LegacyCopyReviewStep | null {
  const steps = buildLegacyCopyReview(entries);
  const current = steps.findIndex(step => step.key === key);
  if (current < 0 || !steps[current].options.some(option => option.action === action) || action === 'deleteAll' || action === 'later') return null;
  return steps[current + 1] ?? null;
}
