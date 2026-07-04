internal import ExpoModulesCore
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
    // While running, the widget ticks itself natively via
    // Text(timerInterval:countsDown:) against endDate — no per-second (or
    // even per-30s) pushes from JS needed. While paused, the widget shows
    // remainingSecondsWhenPaused as a static value instead.
    public var endDate: Date
    public var isPaused: Bool
    public var remainingSecondsWhenPaused: Int
  }

  public var goal: String
  public var repNumber: Int
  public var targetMinutes: Int
  public var startTime: Date
}

class LiveActivity: Module {
  // Maps activity ID → Activity so we can update/end it later
  private var activities: [String: Any] = [:]

  func definition() -> ModuleDefinition {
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

      let targetSeconds = targetMinutes * 60
      let attributes = TempoLiveActivityAttributes(
        goal: goal,
        repNumber: repNumber,
        targetMinutes: targetMinutes,
        startTime: Date()
      )
      let initialState = TempoLiveActivityAttributes.ContentState(
        endDate: Date().addingTimeInterval(TimeInterval(targetSeconds)),
        isPaused: false,
        remainingSecondsWhenPaused: targetSeconds
      )

      guard let activity = try? Activity<TempoLiveActivityAttributes>.request(
        attributes: attributes,
        contentState: initialState,
        pushType: nil
      ) else { return nil }

      activities[activity.id] = activity
      return activity.id
    }

    // Pushes a state update to an active Live Activity. Called on pause/resume
    // (and other rep-state transitions) from JS, not on a timer -- the visual
    // tick while running is entirely native, driven by ContentState.endDate.
    Function("updateActivity") { (activityId: String, elapsedSeconds: Int, isPaused: Bool) in
      guard #available(iOS 16.2, *) else { return }
      guard let raw = activities[activityId],
            let activity = raw as? Activity<TempoLiveActivityAttributes> else { return }
      let targetSeconds = activity.attributes.targetMinutes * 60
      let remaining = max(0, targetSeconds - elapsedSeconds)
      let state = TempoLiveActivityAttributes.ContentState(
        endDate: Date().addingTimeInterval(TimeInterval(remaining)),
        isPaused: isPaused,
        remainingSecondsWhenPaused: remaining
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
          endDate: Date(),
          isPaused: true,
          remainingSecondsWhenPaused: 0
        )
        await activity.end(using: final, dismissalPolicy: .immediate)
      }
    }
  }
}
