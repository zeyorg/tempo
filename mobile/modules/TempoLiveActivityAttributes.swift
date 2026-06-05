import ActivityKit
import Foundation

// Shared between the main app (LiveActivity.swift) and the widget extension.
// Both targets compile an identical copy — ActivityKit matches them by structure.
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
