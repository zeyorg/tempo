import assert from 'assert';
import {
  initialLegacyReviewDialogState,
  beginLegacyReviewOperation,
  endLegacyReviewOperation,
  requestLegacyReviewRelist,
  advanceLegacyReviewGeneration,
  presentLegacyReviewStep,
  closeLegacyReviewStep,
  isLegacyReviewActionCurrent,
} from '../src/shared/lib/legacyReviewDialogState';

declare const test: (name: string, fn: () => void | Promise<void>) => void;

test('a review presents only when no operation is running and no step is open', () => {
  let state = initialLegacyReviewDialogState();
  state = beginLegacyReviewOperation(state);
  assert.strictEqual(presentLegacyReviewStep(state, state.generation, 'copy-1').open, null, 'busy state must not present');
  const ended = endLegacyReviewOperation(state);
  assert.strictEqual(ended.state.busy, 0);
  assert.strictEqual(presentLegacyReviewStep(ended.state, ended.state.generation, 'copy-1').open?.key, 'copy-1');
});

test('requests made while busy coalesce into one re-list after the last operation settles', () => {
  let state = initialLegacyReviewDialogState();
  state = beginLegacyReviewOperation(state);
  state = requestLegacyReviewRelist(state);
  state = requestLegacyReviewRelist(state);
  const first = endLegacyReviewOperation(state);
  assert.strictEqual(first.relistNow, true, 'the settled operation must trigger exactly one re-list');
  assert.strictEqual(first.state.pendingRelist, false);
  const second = endLegacyReviewOperation(first.state);
  assert.strictEqual(second.relistNow, false, 'no further re-list without a new request');
});

test('an open step defers a re-list until the step is closed', () => {
  let state = presentLegacyReviewStep(initialLegacyReviewDialogState(), 0, 'copy-1');
  state = requestLegacyReviewRelist(state);
  assert.strictEqual(state.pendingRelist, true);
  const closed = closeLegacyReviewStep(state);
  assert.strictEqual(closed.open, null);
  assert.strictEqual(closed.pendingRelist, true, 'the request survives the close and runs on the next settle');
});

test('an owner change closes the open step and makes its actions stale', () => {
  const opened = presentLegacyReviewStep(initialLegacyReviewDialogState(), 0, 'copy-1');
  const action = { generation: opened.generation, key: 'copy-1' };
  assert.strictEqual(isLegacyReviewActionCurrent(opened, action), true);
  const changed = advanceLegacyReviewGeneration(opened);
  assert.strictEqual(changed.open, null, 'the stale dialog must close at once');
  assert.strictEqual(changed.pendingRelist, true);
  assert.strictEqual(isLegacyReviewActionCurrent(changed, action), false, 'an action from the old owner must be rejected');
});

test('A to B to A still rejects actions captured under the first A', () => {
  const firstA = presentLegacyReviewStep(initialLegacyReviewDialogState(), 0, 'copy-1');
  const capturedFirstA = { generation: firstA.generation, key: 'copy-1' };
  const b = advanceLegacyReviewGeneration(firstA);
  const secondA = advanceLegacyReviewGeneration(b);
  assert.strictEqual(secondA.generation === firstA.generation, false, 'every transition advances the generation');
  assert.strictEqual(isLegacyReviewActionCurrent(secondA, capturedFirstA), false);
});

test('a stale presentation from an earlier generation is ignored', () => {
  const advanced = advanceLegacyReviewGeneration(initialLegacyReviewDialogState());
  const stale = presentLegacyReviewStep(advanced, 0, 'copy-1');
  assert.strictEqual(stale.open, null, 'a listing started before the owner change must not open');
  assert.strictEqual(stale.pendingRelist, true, 'the stale listing is replaced by a fresh one');
});

test('ending more operations than began never drives the count below zero', () => {
  const ended = endLegacyReviewOperation(initialLegacyReviewDialogState());
  assert.strictEqual(ended.state.busy, 0);
  assert.strictEqual(ended.relistNow, false);
});
