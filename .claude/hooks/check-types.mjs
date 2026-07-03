#!/usr/bin/env node
// PostToolUse advisory: `npm run lint` in mobile/ is just `tsc --noEmit`. Run it after
// edits under mobile/src so type errors surface immediately instead of at PR time.
import { execSync } from 'node:child_process';
import { join } from 'node:path';

let data = '';
process.stdin.on('data', (c) => (data += c));
process.stdin.on('end', () => {
  let input;
  try {
    input = JSON.parse(data);
  } catch {
    process.exit(0);
  }
  const filePath = String(input?.tool_input?.file_path || '').replace(/\\/g, '/');
  if (!/\/mobile\/src\/.*\.tsx?$/.test(filePath)) process.exit(0);

  const cwd = input.cwd || process.cwd();
  try {
    execSync('npm run lint', { cwd: join(cwd, 'mobile'), stdio: 'pipe', timeout: 55000 });
  } catch (e) {
    const out = (e.stdout?.toString() || '') + (e.stderr?.toString() || '');
    if (out.trim()) {
      console.log('TypeScript errors after this edit (npm run lint in mobile/):\n' + out.slice(0, 4000));
    }
  }
  process.exit(0);
});
