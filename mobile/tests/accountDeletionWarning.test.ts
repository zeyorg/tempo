import assert from 'assert';
import { Linking } from 'react-native';
import { confirmAccountDeletion } from '../src/shared/lib/accountDeletionConfirmation';

type Button = { text?: string; onPress?: () => void | Promise<void> };
type Dialog = { title: string; message?: string; buttons?: Button[] };

test('deletion warning offers subscription management without blocking deletion', async () => {
  const dialogs: Dialog[] = [];
  const opened: string[] = [];
  let deleted = 0;
  const show = (title: string, message?: string, buttons?: Button[]) => { dialogs.push({ title, message, buttons }); };
  const open = async (url: string) => { opened.push(url); };
  confirmAccountDeletion('your Tempo account', () => { deleted++; }, show, open);
  assert.match(dialogs[0].message ?? '', /subscription.*billing will continue.*cancel/i);
  assert.deepStrictEqual(dialogs[0].buttons?.map(button => button.text), ['Cancel', 'Manage subscription', 'Continue']);
  dialogs[0].buttons?.find(button => button.text === 'Cancel')?.onPress?.();
  assert.strictEqual(deleted, 0);
  dialogs[0].buttons?.find(button => button.text === 'Manage subscription')?.onPress?.();
  assert.deepStrictEqual(opened, ['https://apps.apple.com/account/subscriptions/']);
  assert.strictEqual(deleted, 0);
  confirmAccountDeletion('your Tempo account', () => { deleted++; }, show, open);
  dialogs[1].buttons?.find(button => button.text === 'Continue')?.onPress?.();
  assert.strictEqual(deleted, 0);
  assert.strictEqual(dialogs[2].title, 'Are you sure?');
  assert.deepStrictEqual(dialogs[2].buttons?.map(button => button.text), ['Cancel', 'Delete account']);
  dialogs[2].buttons?.find(button => button.text === 'Delete account')?.onPress?.();
  assert.strictEqual(deleted, 1);
});

test('subscription management failure shows instructions and never deletes the account', async () => {
  const dialogs: Dialog[] = [];
  let deleted = 0;
  const show = (title: string, message?: string, buttons?: Button[]) => { dialogs.push({ title, message, buttons }); };
  confirmAccountDeletion('your Tempo account', () => { deleted++; }, show, async () => { throw new Error('unavailable'); });
  dialogs[0].buttons?.find(button => button.text === 'Manage subscription')?.onPress?.();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.match(dialogs[1].message ?? '', /Settings.*Subscriptions/i);
  assert.strictEqual(deleted, 0);
});

test('default subscription management retains Linking receiver', async () => {
  const dialogs: Dialog[] = [];
  const calls = (Linking as unknown as { calls: string[] }).calls;
  calls.length = 0;
  confirmAccountDeletion('account', () => assert.fail('deleted'), (title, message, buttons) => { dialogs.push({ title, message, buttons }); });
  const button = dialogs[0].buttons?.find(button => button.text === 'Manage subscription');
  assert.ok(button?.onPress);
  await button.onPress();
  assert.deepStrictEqual(calls, ['https://apps.apple.com/account/subscriptions/']);
});

test('synchronous subscription opening failure shows instructions without deletion', async () => {
  const dialogs: Dialog[] = [];
  let deleted = 0;
  confirmAccountDeletion('account', () => { deleted++; }, (title, message, buttons) => { dialogs.push({ title, message, buttons }); }, () => { throw new Error('unavailable'); });
  const button = dialogs[0].buttons?.find(button => button.text === 'Manage subscription');
  assert.ok(button?.onPress);
  await button.onPress();
  assert.match(dialogs[1].message ?? '', /Settings.*Subscriptions/i);
  assert.strictEqual(deleted, 0);
});
