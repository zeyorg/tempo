import { spawnSync } from 'child_process';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

// shortcut: this custom React host cannot verify native touch delivery; add a device test when available.
for (const [scenario, description] of [
  ['tag', 'a custom tag is rendered and persisted without a save'],
  ['serial', 'a rep is rendered and persisted without a concurrent tag'],
  ['safety', 'a custom tag survives an overlapping rep save'],
]) {
  test(description, () => {
    const child = spawnSync(process.execPath, [path.join(__dirname, 'rate-tag.cjs'), scenario], {
      encoding: 'utf8',
      timeout: 10_000,
      env: { ...process.env },
    });
    assert.strictEqual(child.status, 0, `${child.error ?? ''}\n${child.stdout}\n${child.stderr}`);
    assert.ok(child.stdout.includes(`PASS ${scenario}`), child.stdout);
  });
}
