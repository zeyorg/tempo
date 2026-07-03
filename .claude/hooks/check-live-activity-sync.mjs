#!/usr/bin/env node
// PostToolUse advisory: CLAUDE.md requires the two TempoLiveActivityAttributes.swift
// copies to stay identical. Warn (don't block) if an edit leaves them diverged.
import { existsSync, readFileSync } from 'node:fs';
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
  if (!filePath.endsWith('TempoLiveActivityAttributes.swift')) process.exit(0);

  const cwd = input.cwd || process.cwd();
  const a = join(cwd, 'mobile/modules/TempoLiveActivityAttributes.swift');
  const b = join(cwd, 'mobile/modules/TempoWidget/TempoLiveActivityAttributes.swift');
  if (!existsSync(a) || !existsSync(b)) process.exit(0);

  if (readFileSync(a, 'utf8') !== readFileSync(b, 'utf8')) {
    console.log(
      'mobile/modules/TempoLiveActivityAttributes.swift and mobile/modules/TempoWidget/TempoLiveActivityAttributes.swift ' +
        'are now out of sync. CLAUDE.md requires both copies to stay identical — update the other one too.'
    );
  }
  process.exit(0);
});
