import ActivityKit
import Foundation

// Widget extension copy — must stay structurally identical to the main app copy
// in mobile/modules/inline/LiveActivity.swift
public struct TempoLiveActivityAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    public var virtualStartDate: Date
    public var isPaused: Bool
    public var pausedElapsedSeconds: Int
    public var targetMinutes: Int
  }

  public var goal: String
  public var repNumber: Int
  public var startTime: Date
  public var isRecovery: Bool
}
