import ExpoModules
import ActivityKit

public class LiveActivity: Module {
  // Maps activity ID → Activity so we can update/end it later
  private var activities: [String: Any] = [:]

  public func definition() -> ModuleDefinition {
    Name("LiveActivity")

    // Returns true if Live Activities are enabled on this device
    Function("isSupported") { () -> Bool in
      if #available(iOS 16.2, *) {
        return ActivityAuthorizationInfo().areActivitiesEnabled
      }
      return false
    }

    // Starts a Live Activity and returns its ID, or nil on failure
    AsyncFunction("startActivity") { (goal: String, repNumber: Int, targetMinutes: Int) -> String? in
      guard #available(iOS 16.2, *) else { return nil }
      guard ActivityAuthorizationInfo().areActivitiesEnabled else { return nil }

      let attributes = TempoLiveActivityAttributes(
        goal: goal,
        repNumber: repNumber,
        targetMinutes: targetMinutes,
        startTime: Date()
      )
      let initialState = TempoLiveActivityAttributes.ContentState(
        elapsedSeconds: 0,
        isPaused: false
      )

      do {
        let activity = try Activity<TempoLiveActivityAttributes>.request(
          attributes: attributes,
          contentState: initialState,
          pushType: nil
        )
        activities[activity.id] = activity
        return activity.id
      } catch {
        return nil
      }
    }

    // Pushes a state update to an active Live Activity (fire-and-forget)
    Function("updateActivity") { (activityId: String, elapsedSeconds: Int, isPaused: Bool) in
      guard #available(iOS 16.2, *) else { return }
      guard let raw = activities[activityId],
            let activity = raw as? Activity<TempoLiveActivityAttributes> else { return }
      let state = TempoLiveActivityAttributes.ContentState(
        elapsedSeconds: elapsedSeconds,
        isPaused: isPaused
      )
      Task { await activity.update(using: state) }
    }

    // Ends a Live Activity and removes it from the Dynamic Island / lock screen
    Function("endActivity") { (activityId: String) in
      guard #available(iOS 16.2, *) else { return }
      guard let raw = activities[activityId],
            let activity = raw as? Activity<TempoLiveActivityAttributes> else { return }
      activities.removeValue(forKey: activityId)
      Task {
        let final = TempoLiveActivityAttributes.ContentState(
          elapsedSeconds: 0,
          isPaused: false
        )
        await activity.end(using: final, dismissalPolicy: .immediate)
      }
    }
  }
}
