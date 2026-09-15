/**
 * Native (iOS/Android) data-export orchestration, extracted from AppRoot.tsx
 * so it is directly unit-testable with injected file-write/share dependencies
 * (no React render, no real expo-file-system/expo-sharing native module
 * needed) -- see textInputSheetInput.ts / shutdownCompletion.ts for the same
 * extraction pattern in this codebase.
 *
 * F-077: the export payload must actually be written to a real file and that
 * file's URI shared -- React Native core's `Share.share` only supports a
 * plain text `message` (no `url`/file option), so the previous
 * implementation pasted the entire serialized string as share message text,
 * never producing an actual tempo-reps-<date>.csv/.json file.
 */
export interface NativeExportDeps {
  /** Writes `content` to a file named `fileName` and returns its URI. */
  writeFile: (fileName: string, content: string) => Promise<string>;
  isSharingAvailable: () => Promise<boolean>;
  share: (uri: string, options: { mimeType: string; dialogTitle: string; UTI: string }) => Promise<void>;
}

export interface NativeExportOptions {
  fileName: string;
  content: string;
  mimeType: string;
  dialogTitle: string;
  uti: string;
}

export type NativeExportResult =
  | { shared: true }
  | { shared: false; reason: 'sharing-unavailable' };

export async function exportDataNative(
  options: NativeExportOptions,
  deps: NativeExportDeps,
): Promise<NativeExportResult> {
  const uri = await deps.writeFile(options.fileName, options.content);
  const canShare = await deps.isSharingAvailable();
  if (!canShare) return { shared: false, reason: 'sharing-unavailable' };
  await deps.share(uri, {
    mimeType: options.mimeType,
    dialogTitle: options.dialogTitle,
    UTI: options.uti,
  });
  return { shared: true };
}
