test('active-rep recovery notice offers a retry action without retrying before selection', () => {
  const { presentActiveRepWriteFailure } = require('../src/shared/lib/activeRepWriteNotice');
  let title = '';
  let message = '';
  let buttons: Array<{ text: string; onPress?: () => void }> = [];
  let retries = 0;
  let later = 0;

  presentActiveRepWriteFailure({
    isWeb: false,
    alert: (nextTitle: string, nextMessage: string, nextButtons: Array<{ text: string; onPress?: () => void }>) => {
      title = nextTitle;
      message = nextMessage;
      buttons = nextButtons;
    },
    onRetry: () => { retries += 1; },
    onLater: () => { later += 1; },
  });

  assert.strictEqual(title, 'Rep changes not saved');
  assert.match(message, /could not save or clear this rep/i);
  assert.strictEqual(retries, 0);
  buttons.find(button => button.text === 'Later')?.onPress?.();
  assert.strictEqual(later, 1);
  assert.strictEqual(retries, 0);

  presentActiveRepWriteFailure({
    isWeb: false,
    alert: (_nextTitle: string, _nextMessage: string, nextButtons: Array<{ text: string; onPress?: () => void }>) => { buttons = nextButtons; },
    onRetry: () => { retries += 1; },
    onLater: () => { later += 1; },
  });
  buttons.find(button => button.text === 'Retry')?.onPress?.();
  assert.strictEqual(retries, 1);
});

test('web recovery notice retries only after the user confirms', () => {
  const { presentActiveRepWriteFailure } = require('../src/shared/lib/activeRepWriteNotice');
  let retries = 0;
  let prompts = 0;
  let later = 0;

  presentActiveRepWriteFailure({
    isWeb: true,
    confirm: () => { prompts += 1; return false; },
    alert: () => { throw new Error('web should use confirm when available'); },
    onRetry: () => { retries += 1; },
    onLater: () => { later += 1; },
  });
  assert.strictEqual(prompts, 1);
  assert.strictEqual(retries, 0);
  assert.strictEqual(later, 1);

  presentActiveRepWriteFailure({
    isWeb: true,
    confirm: () => true,
    alert: () => { throw new Error('web should use confirm when available'); },
    onRetry: () => { retries += 1; },
    onLater: () => { later += 1; },
  });
  assert.strictEqual(retries, 1);
  assert.strictEqual(later, 1);
});
