import { exportDataNative, NativeExportDeps } from '../src/shared/lib/exportNative';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

function mockDeps(overrides: Partial<NativeExportDeps> = {}) {
  const writeCalls: { fileName: string; content: string }[] = [];
  const shareCalls: { uri: string; options: { mimeType: string; dialogTitle: string; UTI: string } }[] = [];
  const deps: NativeExportDeps = {
    writeFile: async (fileName, content) => {
      writeCalls.push({ fileName, content });
      return `file:///cache/${fileName}`;
    },
    isSharingAvailable: async () => true,
    share: async (uri, options) => {
      shareCalls.push({ uri, options });
    },
    ...overrides,
  };
  return { deps, writeCalls, shareCalls };
}

// F-077: the export payload must actually be written to a real file and that
// file's URI shared -- not pasted as plain share "message" text.

test('exportDataNative writes the payload to a file named and typed correctly, then shares its URI', async () => {
  const { deps, writeCalls, shareCalls } = mockDeps();

  const result = await exportDataNative(
    {
      fileName: 'tempo-reps-2026-09-15.csv',
      content: 'date,goal\n2026-09-15,Ship it\n',
      mimeType: 'text/csv',
      dialogTitle: 'Tempo rep history (CSV)',
      uti: 'public.comma-separated-values-text',
    },
    deps,
  );

  assert.deepStrictEqual(result, { shared: true });

  assert.strictEqual(writeCalls.length, 1);
  assert.strictEqual(writeCalls[0].fileName, 'tempo-reps-2026-09-15.csv');
  assert.strictEqual(writeCalls[0].content, 'date,goal\n2026-09-15,Ship it\n');

  assert.strictEqual(shareCalls.length, 1);
  assert.strictEqual(shareCalls[0].uri, 'file:///cache/tempo-reps-2026-09-15.csv');
  assert.deepStrictEqual(shareCalls[0].options, {
    mimeType: 'text/csv',
    dialogTitle: 'Tempo rep history (CSV)',
    UTI: 'public.comma-separated-values-text',
  });
});

test('exportDataNative passes through the correct JSON filename/mimeType/UTI', async () => {
  const { deps, shareCalls } = mockDeps();

  await exportDataNative(
    {
      fileName: 'tempo-reps-2026-09-15.json',
      content: '[]',
      mimeType: 'application/json',
      dialogTitle: 'Tempo rep history (JSON)',
      uti: 'public.json',
    },
    deps,
  );

  assert.strictEqual(shareCalls[0].options.mimeType, 'application/json');
  assert.strictEqual(shareCalls[0].options.UTI, 'public.json');
});

test('exportDataNative never calls share when the file write throws', async () => {
  const { deps, shareCalls } = mockDeps({
    writeFile: async () => { throw new Error('disk full'); },
  });

  await assert.rejects(() =>
    exportDataNative(
      { fileName: 'x.csv', content: 'a', mimeType: 'text/csv', dialogTitle: 't', uti: 'public.comma-separated-values-text' },
      deps,
    ),
  );
  assert.strictEqual(shareCalls.length, 0);
});

test('exportDataNative reports sharing-unavailable and never calls share when the device cannot share', async () => {
  const { deps, writeCalls, shareCalls } = mockDeps({ isSharingAvailable: async () => false });

  const result = await exportDataNative(
    { fileName: 'x.csv', content: 'a', mimeType: 'text/csv', dialogTitle: 't', uti: 'public.comma-separated-values-text' },
    deps,
  );

  assert.deepStrictEqual(result, { shared: false, reason: 'sharing-unavailable' });
  // The file is still written even if the device can't share -- writing is
  // not itself gated on sharing being available.
  assert.strictEqual(writeCalls.length, 1);
  assert.strictEqual(shareCalls.length, 0);
});
