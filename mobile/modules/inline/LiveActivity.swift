internal import ExpoModulesCore
import ActivityKit
import AppIntents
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
    // Mutable (unlike the Attributes below) so editing the target mid-rep --
    // the +/-1 min controls -- can push an update instead of leaving the
    // lock-screen countdown stuck on the value the rep started with.
    public var targetMinutes: Int
    // How long past target counts as a "long unattended tail" (TEM-254) --
    // passed in from JS's IDLE_WRAP_UP_BUFFER_SECONDS on every push instead of
    // each side hardcoding its own literal, so the two can never silently drift.
    public var wrapUpBufferSeconds: Int
  }

  public var goal: String
  public var repNumber: Int
  public var startTime: Date
  // Recovery resets get the same lock-screen timer as a regular rep, minus
  // the escape route -- there's no urge mechanic to surf during a reset.
  public var isRecovery: Bool
}

// Plain UserDefaults.standard is fine here (no App Group entitlement needed):
// LiveActivityIntent.perform() runs in the MAIN APP's own process, so this is
// same-process communication with consumePendingAction() below, not
// cross-process. An App Group would only be needed if perform() ran in the
// widget extension's process, which it doesn't.
private let pendingActionKey = "tempo.pendingLiveActivityAction"
// Correlates the pending action with the specific rep it was for, so a tap
// that never got consumed (e.g. the app was killed, not just backgrounded)
// can't leak into a later, unrelated rep on the next cold launch.
private let pendingActionActivityIdKey = "tempo.pendingLiveActivityActionActivityId"
// F-001: recorded alongside the action so a cold relaunch can credit/bank
// focus time up to the moment the lock-screen button was actually tapped,
// not up to whenever JS happens to come back and read it -- without this, a
// native Pause is treated as having landed at relaunch (crediting false
// extra focus time) and a native Resume loses every second between the tap
// and relaunch.
private let pendingActionAtMsKey = "tempo.pendingLiveActivityActionAtMs"

private func runningActivity(id: String) -> Activity<TempoLiveActivityAttributes>? {
  Activity<TempoLiveActivityAttributes>.activities.first { $0.id == id }
}

private func recordPendingAction(_ action: String, activityId: String) {
  UserDefaults.standard.set(action, forKey: pendingActionKey)
  UserDefaults.standard.set(activityId, forKey: pendingActionActivityIdKey)
  UserDefaults.standard.set(Date().timeIntervalSince1970 * 1000, forKey: pendingActionAtMsKey)
}

// Serializes every ContentState push for a given activity ID so concurrent
// sources -- JS-triggered updateActivity/endActivity calls and lock-screen
// App Intent taps (which run in this same process, see the comment on
// ResumeRepIntent below) -- can never land out of call order. Previously
// every call spawned its own detached, un-awaited Task, so whichever
// finished last per the OS's own scheduling "won" even if it was the
// older call -- e.g. a lock-screen pause landing, then getting silently
// reverted moments later by a slightly-delayed, stale foreground-resync
// push that was actually queued first.
actor ActivityUpdateSerializer {
  static let shared = ActivityUpdateSerializer()
  private var chains: [String: Task<Void, Never>] = [:]

  @discardableResult
  func enqueue(activityId: String, _ work: @escaping () async -> Void) -> Task<Void, Never> {
    let previous = chains[activityId]
    let task = Task {
      _ = await previous?.value
      await work()
    }
    chains[activityId] = task
    return task
  }

  // Called once an activity is fully ended so the dictionary doesn't grow
  // unbounded across a long app session with many reps.
  func clear(activityId: String) {
    chains.removeValue(forKey: activityId)
  }
}

// Shared by PauseRepIntent and LogUrgeIntent, which both freeze the Live
// Activity's timer on the current elapsed snapshot -- they differ only in
// which pending action they record afterward.
@available(iOS 17.0, *)
private func snapshotPause(activityId: String) async {
  guard let activity = runningActivity(id: activityId) else { return }
  var state = activity.content.state
  state.pausedElapsedSeconds = state.isPaused
    ? state.pausedElapsedSeconds
    : Int(Date().timeIntervalSince(state.virtualStartDate))
  state.isPaused = true
  let content = ActivityContent(state: state, staleDate: nil)
  let task = await ActivityUpdateSerializer.shared.enqueue(activityId: activityId) {
    await activity.update(content)
  }
  await task.value
}

// Interactive Live Activity buttons. Despite modules/TempoWidget/ also
// declaring types named ResumeRepIntent/LogUrgeIntent (needed only so
// Button(intent:) type-checks in the widget's SwiftUI code), iOS always runs
// LiveActivityIntent.perform() in the MAIN APP's process, never the widget
// extension's -- confirmed against community ActivityKit writeups, since
// Apple's own docs don't state this explicitly. The widget's copies are
// inert placeholders and must never contain real logic.
@available(iOS 17.0, *)
struct ResumeRepIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "Resume Rep"

  @Parameter(title: "Activity ID")
  var activityId: String

  init() {}
  init(activityId: String) { self.activityId = activityId }

  func perform() async throws -> some IntentResult {
    if let activity = runningActivity(id: activityId) {
      var state = activity.content.state
      state.virtualStartDate = Date().addingTimeInterval(-Double(state.pausedElapsedSeconds))
      state.isPaused = false
      let content = ActivityContent(state: state, staleDate: nil)
      let task = await ActivityUpdateSerializer.shared.enqueue(activityId: activityId) {
        await activity.update(content)
      }
      await task.value
    }
    recordPendingAction("resume", activityId: activityId)
    return .result()
  }
}

// Plain pause from the lock screen -- distinct from LogUrgeIntent so a user
// who just wants to step away doesn't get that step logged as an urge (which
// would pollute return/escape-route data with something that was never an urge).
@available(iOS 17.0, *)
struct PauseRepIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "Pause Rep"

  @Parameter(title: "Activity ID")
  var activityId: String

  init() {}
  init(activityId: String) { self.activityId = activityId }

  func perform() async throws -> some IntentResult {
    await snapshotPause(activityId: activityId)
    recordPendingAction("pause", activityId: activityId)
    return .result()
  }
}

@available(iOS 17.0, *)
struct LogUrgeIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "I Want To Escape"
  // The widget can't run the real urge-surf breathing screen itself -- that
  // only exists in the app. Rather than the tap just silently freezing the
  // widget's timer, force Tempo to the foreground so consumePendingAction
  // can route straight into triggerUrgeSurf() the instant it opens.
  static var openAppWhenRun: Bool = true

  @Parameter(title: "Activity ID")
  var activityId: String

  init() {}
  init(activityId: String) { self.activityId = activityId }

  func perform() async throws -> some IntentResult {
    await snapshotPause(activityId: activityId)
    recordPendingAction("urge", activityId: activityId)
    return .result()
  }
}

class LiveActivity: Module {
  // Maps activity ID → Activity so we can update/end it later
  private var activities: [String: Any] = [:]

  func definition() -> ModuleDefinition {
    Name("LiveActivity")

    // Fires once a push token is available for a given activity (and again if
    // it ever changes) so JS can hand it to the server -- the piece that lets
    // the countdown-to-overtime flip happen via a real APNs push instead of
    // only the best-effort staleDate re-render while backgrounded (TEM-252).
    Events("onPushToken")

    // Reads and clears a pending action left by ResumeRepIntent/LogUrgeIntent's
    // perform() above (a lock-screen button tap). Only returns it if it was
    // recorded for THIS activityId -- an action left over from a rep that
    // ended or whose app process was killed before it could be consumed must
    // never apply to a later, unrelated rep. Returns { action, atMs } (action
    // is "resume", "pause", or "urge"; atMs is when it was tapped, epoch
    // milliseconds -- F-001), or nil.
    Function("consumePendingAction") { (activityId: String) -> [String: Any]? in
      let defaults = UserDefaults.standard
      let action = defaults.string(forKey: pendingActionKey)
      let forActivityId = defaults.string(forKey: pendingActionActivityIdKey)
      let atMs = defaults.object(forKey: pendingActionAtMsKey) as? Double
      defaults.removeObject(forKey: pendingActionKey)
      defaults.removeObject(forKey: pendingActionActivityIdKey)
      defaults.removeObject(forKey: pendingActionAtMsKey)
      guard forActivityId == activityId, let action = action else { return nil }
      return ["action": action, "atMs": atMs ?? Date().timeIntervalSince1970 * 1000]
    }

    // Returns true if Live Activities are enabled on this device
    Function("isSupported") { () -> Bool in
      if #available(iOS 16.2, *) {
        return ActivityAuthorizationInfo().areActivitiesEnabled
      }
      return false
    }

    // Starts a Live Activity and returns its ID, or nil on failure.
    // initialElapsedSeconds seeds virtualStartDate directly (0 for a fresh
    // rep, nonzero when resuming one already in progress) so the widget
    // never has to be corrected by a second, separately-raced updateActivity
    // call afterward -- that used to leave a real window where the widget
    // ticked from elapsed-0 until whichever native push happened to land
    // second (not guaranteed to be the correcting one).
    AsyncFunction("startActivity") { (goal: String, repNumber: Int, targetMinutes: Int, isRecovery: Bool, initialElapsedSeconds: Int, wrapUpBufferSeconds: Int, initialIsPaused: Bool) -> String? in
      guard #available(iOS 16.2, *) else { return nil }
      guard ActivityAuthorizationInfo().areActivitiesEnabled else { return nil }

      let initialElapsed = max(0, initialElapsedSeconds)
      let initialState = TempoLiveActivityAttributes.ContentState(
        virtualStartDate: Date().addingTimeInterval(-Double(initialElapsed)),
        isPaused: initialIsPaused,
        pausedElapsedSeconds: initialElapsed,
        targetMinutes: targetMinutes,
        wrapUpBufferSeconds: wrapUpBufferSeconds
      )

      let attributes = TempoLiveActivityAttributes(
        goal: goal,
        repNumber: repNumber,
        startTime: Date(),
        isRecovery: isRecovery
      )

      // Same staleDate math as updateActivity below -- re-render at the
      // target-crossing moment (or the wrap-up moment if already past
      // target) so the countdown flips to overtime even if the app is
      // backgrounded and can't push a fresh update at that instant. Must
      // account for initialElapsed directly since a resumed rep can start
      // already minutes in, or even already past target.
      let targetSeconds = targetMinutes * 60
      let wrapUpAt = targetSeconds + wrapUpBufferSeconds
      var staleDate: Date? = nil
      if !initialIsPaused && initialElapsed < targetSeconds {
        staleDate = Date().addingTimeInterval(TimeInterval(targetSeconds - initialElapsed))
      } else if !initialIsPaused && initialElapsed < wrapUpAt {
        staleDate = Date().addingTimeInterval(TimeInterval(wrapUpAt - initialElapsed))
      }

      let content = ActivityContent(state: initialState, staleDate: staleDate)
      guard let activity = try? Activity<TempoLiveActivityAttributes>.request(
        attributes: attributes,
        content: content,
        pushType: .token
      ) else { return nil }

      activities[activity.id] = activity

      // Unmanaged on purpose: this sequence completes on its own once the
      // activity ends, so there's nothing to cancel -- matches how few
      // concurrent Live Activities this app ever has (0 or 1).
      let activityId = activity.id
      Task {
        for await tokenData in activity.pushTokenUpdates {
          let token = tokenData.map { String(format: "%02x", $0) }.joined()
          self.sendEvent("onPushToken", ["activityId": activityId, "token": token])
        }
      }

      return activity.id
    }

    // Pushes a state update. Called on rep-state transitions (pause/resume/urge),
    // when the rep crosses its target, and when the target itself is edited
    // (the +/-1 min controls) -- not on a timer; the visual tick is native.
    // elapsedSeconds is the app's authoritative focus time.
    // AsyncFunction (not Function+Task) deliberately -- wrapping the enqueue
    // call in a freshly-spawned Task defeated the serializer's whole purpose:
    // unstructured Tasks don't preserve creation order, so two back-to-back
    // JS calls could still reach ActivityUpdateSerializer out of order. Being
    // async here means this call's own await enqueue(...) is reached as part
    // of the same execution the JS invocation triggered, preserving call
    // order into the serializer. JS still doesn't need to await it.
    AsyncFunction("updateActivity") { (activityId: String, elapsedSeconds: Int, isPaused: Bool, targetMinutes: Int, wrapUpBufferSeconds: Int) in
      guard #available(iOS 16.2, *) else { return }
      guard let activity = (activities[activityId] as? Activity<TempoLiveActivityAttributes>) ?? runningActivity(id: activityId) else { return }

      let state = TempoLiveActivityAttributes.ContentState(
        virtualStartDate: Date().addingTimeInterval(-Double(elapsedSeconds)),
        isPaused: isPaused,
        pausedElapsedSeconds: elapsedSeconds,
        targetMinutes: targetMinutes,
        wrapUpBufferSeconds: wrapUpBufferSeconds
      )

      // Schedule the next re-render so time-based UI transitions happen even
      // while backgrounded: flip countdown -> overtime at the target moment,
      // then show the "wrap up" hint once well past target.
      let targetSeconds = targetMinutes * 60
      let wrapUpAt = targetSeconds + wrapUpBufferSeconds
      var staleDate: Date? = nil
      if !isPaused {
        if elapsedSeconds < targetSeconds {
          staleDate = Date().addingTimeInterval(TimeInterval(targetSeconds - elapsedSeconds))
        } else if elapsedSeconds < wrapUpAt {
          staleDate = Date().addingTimeInterval(TimeInterval(wrapUpAt - elapsedSeconds))
        }
      }

      let content = ActivityContent(state: state, staleDate: staleDate)
      await ActivityUpdateSerializer.shared.enqueue(activityId: activityId) {
        await activity.update(content)
      }
    }

    // Ends a Live Activity and removes it from the Dynamic Island / lock screen.
    // Looks past the local `activities` dict via runningActivity(id:) (the
    // system-wide list) so this also works for an activity this process never
    // itself started -- e.g. one left running from before the app was killed
    // (TEM-251): the in-memory dict is wiped on every cold launch, but
    // ActivityKit keeps the real Activity alive independent of our process.
    AsyncFunction("endActivity") { (activityId: String) in
      guard #available(iOS 16.2, *) else { return }
      guard let activity = (activities[activityId] as? Activity<TempoLiveActivityAttributes>) ?? runningActivity(id: activityId) else { return }
      activities.removeValue(forKey: activityId)
      let final = TempoLiveActivityAttributes.ContentState(
        virtualStartDate: Date(),
        isPaused: true,
        pausedElapsedSeconds: 0,
        targetMinutes: activity.content.state.targetMinutes,
        wrapUpBufferSeconds: activity.content.state.wrapUpBufferSeconds
      )
      // Awaits any update already queued for this activity (including one
      // just fired moments ago) before ending it, so a final in-flight push
      // can never land after the activity has already dismissed.
      let task = await ActivityUpdateSerializer.shared.enqueue(activityId: activityId) {
        await activity.end(ActivityContent(state: final, staleDate: nil), dismissalPolicy: .immediate)
      }
      await task.value
      await ActivityUpdateSerializer.shared.clear(activityId: activityId)
    }

    // Ends every OTHER Tempo Live Activity still running at the OS level,
    // keeping only keepActivityId (pass nil to end all of them). Covers the
    // "orphan with no matching persisted session" case (TEM-251): a resumed
    // rep's persisted snapshot only remembers its own single prior activity
    // ID, but if AsyncStorage was ever cleared, or a stale/duplicate activity
    // survived some other way, there is no ID at all to call endActivity(id:)
    // with -- this sweeps the OS's own list directly instead of relying on
    // JS to already know what to end.
    AsyncFunction("endOrphanedActivities") { (keepActivityId: String?) in
      guard #available(iOS 16.2, *) else { return }
      for activity in Activity<TempoLiveActivityAttributes>.activities where activity.id != keepActivityId {
        activities.removeValue(forKey: activity.id)
        let final = TempoLiveActivityAttributes.ContentState(
          virtualStartDate: Date(),
          isPaused: true,
          pausedElapsedSeconds: 0,
          targetMinutes: activity.content.state.targetMinutes,
          wrapUpBufferSeconds: activity.content.state.wrapUpBufferSeconds
        )
        let task = await ActivityUpdateSerializer.shared.enqueue(activityId: activity.id) {
          await activity.end(ActivityContent(state: final, staleDate: nil), dismissalPolicy: .immediate)
        }
        await task.value
        await ActivityUpdateSerializer.shared.clear(activityId: activity.id)
      }
    }
  }
}
