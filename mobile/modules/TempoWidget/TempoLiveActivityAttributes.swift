import ActivityKit
import Foundation

// Widget extension copy — must stay structurally identical to the main app copy
// in mobile/modules/inline/LiveActivity.swift
public struct TempoLiveActivityAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    public var endDate: Date
    public var isPaused: Bool
    public var remainingSecondsWhenPaused: Int
  }

  public var goal: String
  public var repNumber: Int
  public var targetMinutes: Int
  public var startTime: Date
}
