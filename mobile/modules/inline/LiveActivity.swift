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
    // The widget ticks entirely natively off these -- no per-second pushes.
    // virtualStartDate = (now - elapsedSeconds), so the total elapsed is just
    // "time since virtualStartDate" and SwiftUI's Text(timerInterval:) counts
    // it up on its own. Crossing the target (virtualStartDate + target) flips
    // the display from a countdown to a "+overtime" count-up. While paused we
    // freeze on pausedElapsedSeconds instead of ticking.
    public var virtualStartDate: Date
    public var isPaused: Bool
    public var pausedElapsedSeconds: Int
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

      let attributes = TempoLiveActivityAttributes(
        goal: goal,
        repNumber: repNumber,
        targetMinutes: targetMinutes,
        startTime: Date()
      )
      let initialState = TempoLiveActivityAttributes.ContentState(
        virtualStartDate: Date(),
        isPaused: false,
        pausedElapsedSeconds: 0
      )

      // Re-render at the target moment so the countdown flips to overtime even
      // if the app is backgrounded and can't push an update at that instant.
      let staleDate = Date().addingTimeInterval(TimeInterval(targetMinutes * 60))

      let content = ActivityContent(state: initialState, staleDate: staleDate)
      guard let activity = try? Activity<TempoLiveActivityAttributes>.request(
        attributes: attributes,
        content: content,
        pushType: nil
      ) else { return nil }

      activities[activity.id] = activity
      return activity.id
    }

    // Pushes a state update. Called on rep-state transitions (pause/resume/urge)
    // and when the rep crosses its target -- not on a timer; the visual tick is
    // native. elapsedSeconds is the app's authoritative focus time.
    Function("updateActivity") { (activityId: String, elapsedSeconds: Int, isPaused: Bool) in
      guard #available(iOS 16.2, *) else { return }
      guard let raw = activities[activityId],
            let activity = raw as? Activity<TempoLiveActivityAttributes> else { return }

      let state = TempoLiveActivityAttributes.ContentState(
        virtualStartDate: Date().addingTimeInterval(-Double(elapsedSeconds)),
        isPaused: isPaused,
        pausedElapsedSeconds: elapsedSeconds
      )

      // Schedule the next re-render so time-based UI transitions happen even
      // while backgrounded: flip countdown -> overtime at the target moment,
      // then show the "wrap up" hint once well past target.
      let targetSeconds = activity.attributes.targetMinutes * 60
      let wrapUpAt = targetSeconds + 15 * 60
      var staleDate: Date? = nil
      if !isPaused {
        if elapsedSeconds < targetSeconds {
          staleDate = Date().addingTimeInterval(TimeInterval(targetSeconds - elapsedSeconds))
        } else if elapsedSeconds < wrapUpAt {
          staleDate = Date().addingTimeInterval(TimeInterval(wrapUpAt - elapsedSeconds))
        }
      }

      let content = ActivityContent(state: state, staleDate: staleDate)
      Task { await activity.update(content) }
    }

    // Ends a Live Activity and removes it from the Dynamic Island / lock screen
    Function("endActivity") { (activityId: String) in
      guard #available(iOS 16.2, *) else { return }
      guard let raw = activities[activityId],
            let activity = raw as? Activity<TempoLiveActivityAttributes> else { return }
      activities.removeValue(forKey: activityId)
      let final = TempoLiveActivityAttributes.ContentState(
        virtualStartDate: Date(),
        isPaused: true,
        pausedElapsedSeconds: 0
      )
      Task {
        await activity.end(ActivityContent(state: final, staleDate: nil), dismissalPolicy: .immediate)
      }
    }
  }
}
