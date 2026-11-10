// After an uninstall or a cleared cache, the local rep history is gone while the
// account's history still lives on the server. If the first pull fails (offline,
// or the request errors), Home renders zero reps and a zero streak with no
// explanation, which reads as deleted data. Show one muted line instead, and only
// when a signed-in account actually has no local copy and the pull has failed.
//
// Deliberately narrow:
// - a new signed-in user whose pull is still running never sees it, because the
//   notice requires a failed pull, not merely an unfinished one;
// - a signed-out device never sees it, because there is no account to restore from;
// - a device with local reps never sees it, because there is nothing missing.
export function shouldShowHistoryRestoreNotice({
  signedIn,
  sessionCount,
  syncFailed,
}: {
  signedIn: boolean;
  sessionCount: number;
  syncFailed: boolean;
}): boolean {
  return signedIn && sessionCount === 0 && syncFailed;
}
