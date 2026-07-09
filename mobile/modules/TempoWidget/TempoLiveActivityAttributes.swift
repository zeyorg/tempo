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
    // How long past target counts as a "long unattended tail" (TEM-254) --
    // passed in from JS's IDLE_WRAP_UP_BUFFER_SECONDS on every push instead of
    // each side hardcoding its own literal, so the two can never silently drift.
    public var wrapUpBufferSeconds: Int
  }

  public var goal: String
  public var repNumber: Int
  public var startTime: Date
  public var isRecovery: Bool
}
