internal import ExpoModulesCore
import CoreHaptics
import Foundation

class HapticEngine: Module {
  private var engine: CHHapticEngine?
  private var activePlayer: CHHapticPatternPlayer?
  private var supportsHaptics = false

  // Core Haptics stops the engine on audio interruption, media-services reset,
  // or when the system reclaims the haptic hardware. `stoppedHandler` is the
  // documented place to restart it (P2-02), but an engine that stops again the
  // moment it starts would otherwise restart forever, so attempts are
  // budgeted: a fresh budget per play() call, at most maxRestartAttempts
  // consecutive automatic retries. stateLock guards the budget and the player,
  // because the stop callback arrives on a Core Haptics queue rather than the
  // module's own.
  private let stateLock = NSLock()
  private var restartAttempts = 0
  private static let maxRestartAttempts = 3
  private static let restartDelay: TimeInterval = 0.25

  private func boot() {
    guard CHHapticEngine.capabilitiesForHardware().supportsHaptics else { return }
    supportsHaptics = true
    do {
      let e = try CHHapticEngine()
      e.resetHandler = { [weak self] in
        // Media services were reset. The engine object is still valid, so a
        // plain restart is enough; the old player is dead either way.
        self?.clearPlayer()
        try? self?.engine?.start()
      }
      e.stoppedHandler = { [weak self] _ in
        self?.scheduleRestart()
      }
      try e.start()
      engine = e
    } catch {
      supportsHaptics = false
    }
  }

  private func clearPlayer() {
    stateLock.lock()
    activePlayer = nil
    stateLock.unlock()
  }

  private func resetRestartBudget() {
    stateLock.lock()
    restartAttempts = 0
    stateLock.unlock()
  }

  // Restarts a stopped engine off the stop callback, after a short delay so an
  // interrupted audio session has settled. Gives up once the budget is spent
  // instead of spinning; the next play() resets the budget and tries again.
  private func scheduleRestart() {
    clearPlayer()
    stateLock.lock()
    let attempt = restartAttempts
    restartAttempts += 1
    stateLock.unlock()
    guard attempt < Self.maxRestartAttempts else { return }
    DispatchQueue.main.asyncAfter(deadline: .now() + Self.restartDelay) { [weak self] in
      guard let self, self.supportsHaptics, let engine = self.engine else { return }
      try? engine.start()
    }
  }

  private func transient(_ intensity: Float, _ sharpness: Float, at t: TimeInterval) -> CHHapticEvent {
    CHHapticEvent(
      eventType: .hapticTransient,
      parameters: [
        CHHapticEventParameter(parameterID: .hapticIntensity, value: intensity),
        CHHapticEventParameter(parameterID: .hapticSharpness, value: sharpness),
      ],
      relativeTime: t
    )
  }

  private func fire(_ events: [CHHapticEvent]) -> Bool {
    guard supportsHaptics, let engine else { return false }
    // Each play() is an explicit user-visible moment, so it gets a fresh
    // restart budget -- recovery can never loop without another play call.
    resetRestartBudget()
    stateLock.lock()
    let player = activePlayer
    stateLock.unlock()
    try? player?.stop(atTime: CHHapticTimeImmediate)
    do {
      let pattern = try CHHapticPattern(events: events, parameters: [])
      let nextPlayer = try engine.makePlayer(with: pattern)
      try nextPlayer.start(atTime: CHHapticTimeImmediate)
      stateLock.lock()
      activePlayer = nextPlayer
      stateLock.unlock()
      return true
    } catch {
      clearPlayer()
      // The engine may have been stopped without the stop callback landing
      // (e.g. it stopped while the app was suspended). Recover for the next
      // play instead of leaving haptics dead until the next app launch.
      scheduleRestart()
      return false
    }
  }

  func definition() -> ModuleDefinition {
    Name("HapticEngine")

    OnCreate { boot() }

    Function("play") { (moment: String) -> Bool in
      switch moment {
      case "start":
        // Light single tap — rep begins
        return fire([transient(0.4, 0.6, at: 0)])

      case "urge":
        // Double pulse — attention needed
        return fire([
          transient(0.6, 0.5, at: 0),
          transient(0.75, 0.5, at: 0.15),
        ])

      case "surfComplete":
        // Rising trio — you surfed the urge
        return fire([
          transient(0.4, 0.4, at: 0),
          transient(0.62, 0.55, at: 0.1),
          transient(0.85, 0.7, at: 0.22),
        ])

      case "complete":
        // Heavy single — clean finish
        return fire([transient(1.0, 0.7, at: 0)])

      case "return":
        // Escalating build then heavy hit — the return moment
        return fire([
          transient(0.35, 0.3, at: 0),
          transient(0.55, 0.4, at: 0.1),
          transient(0.75, 0.55, at: 0.22),
          transient(1.0, 0.8, at: 0.38),
        ])

      default:
        return false
      }
    }
  }
}
