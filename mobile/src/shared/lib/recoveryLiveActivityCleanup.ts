type RecoveryLiveActivityCleanupDependencies = {
  consumePendingAction: (activityId: string) => unknown;
  endActivity: (activityId: string) => unknown;
  endOrphanedActivities: (keepActivityId: string | null) => unknown;
};

export function cleanUpRecoveredLiveActivities(
  activityId: string | null,
  dependencies: RecoveryLiveActivityCleanupDependencies,
): void {
  if (activityId) {
    dependencies.consumePendingAction(activityId);
    dependencies.endActivity(activityId);
  }

  dependencies.endOrphanedActivities(null);
}
