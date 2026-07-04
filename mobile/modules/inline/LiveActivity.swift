import ExpoModulesCore
import ActivityKit
import Foundation

// Shared between the main app (this file) and the widget extension at
// modules/TempoWidget/TempoLiveActivityAttributes.swift. Both targets compile
// an identical copy -- ActivityKit matches them by structure. Kept in this
// file (rather than its own) because the inline-modules autolinker registers
// every top-level file in modules/inline/ as a module class by filename; a
// standalone plain struct there would fail to compile as a Module.
public struct TempoLiveActivityAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    public var elapsedSeconds: Int
    public var isPaused: Bool
  }

  public var goal: String
  public var repNumber: Int
  public var targetMinutes: Int
  public var startTime: Date
}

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
    // ponytail: TEMPORARY diagnostic throws instead of silent nil, to find why
    // Live Activity isn't appearing on-device despite isSupported() being true.
    // Revert to silent nil-on-failure before merging.
    AsyncFunction("startActivity") { (goal: String, repNumber: Int, targetMinutes: Int) -> String? in
      guard #available(iOS 16.2, *) else {
        throw NSError(domain: "LiveActivity", code: 1, userInfo: [NSLocalizedDescriptionKey: "DEBUG: OS below 16.2"])
      }
      guard ActivityAuthorizationInfo().areActivitiesEnabled else {
        throw NSError(domain: "LiveActivity", code: 2, userInfo: [NSLocalizedDescriptionKey: "DEBUG: areActivitiesEnabled is false"])
      }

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
        throw NSError(domain: "LiveActivity", code: 3, userInfo: [NSLocalizedDescriptionKey: "DEBUG: request() threw: \(error)"])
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
