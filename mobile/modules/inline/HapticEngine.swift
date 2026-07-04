import ExpoModulesCore
import CoreHaptics

public class HapticEngine: Module {
  private var engine: CHHapticEngine?
  private var supportsHaptics = false

  private func boot() {
    guard CHHapticEngine.capabilitiesForHardware().supportsHaptics else { return }
    supportsHaptics = true
    do {
      let e = try CHHapticEngine()
      e.resetHandler = { [weak self] in
        try? self?.engine?.start()
      }
      try e.start()
      engine = e
    } catch {
      supportsHaptics = false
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

  private func fire(_ events: [CHHapticEvent]) {
    guard supportsHaptics, let engine else { return }
    do {
      let pattern = try CHHapticPattern(events: events, parameters: [])
      let player = try engine.makePlayer(with: pattern)
      try player.start(atTime: CHHapticTimeImmediate)
    } catch {}
  }

  public func definition() -> ModuleDefinition {
    Name("HapticEngine")

    OnCreate { boot() }

    Function("play") { (moment: String) in
      switch moment {
      case "start":
        // Light single tap — rep begins
        fire([transient(0.4, 0.6, at: 0)])

      case "urge":
        // Double pulse — attention needed
        fire([
          transient(0.6, 0.5, at: 0),
          transient(0.75, 0.5, at: 0.15),
        ])

      case "surfComplete":
        // Rising trio — you surfed the urge
        fire([
          transient(0.4, 0.4, at: 0),
          transient(0.62, 0.55, at: 0.1),
          transient(0.85, 0.7, at: 0.22),
        ])

      case "complete":
        // Heavy single — clean finish
        fire([transient(1.0, 0.7, at: 0)])

      case "return":
        // Escalating build then heavy hit — the return moment
        fire([
          transient(0.35, 0.3, at: 0),
          transient(0.55, 0.4, at: 0.1),
          transient(0.75, 0.55, at: 0.22),
          transient(1.0, 0.8, at: 0.38),
        ])

      default:
        break
      }
    }
  }
}
