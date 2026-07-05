internal import ExpoModulesCore
import UIKit

// Backs the leave-mirror: lets JS distinguish "backgrounded because the
// screen locked" (phone-down, still counts as focusing) from "backgrounded
// while still unlocked" (actively tapped away to another app or the home
// screen). iOS delivers protectedDataWillBecomeUnavailable as part of the
// lock sequence, generally before the app resigns active, so by the time our
// AppState 'background' listener runs in JS this cached flag already
// reflects the right state in the vast majority of cases. There is no public
// API to ask "is the phone locked right now" directly.
class DeviceLockState: Module {
  private var locked = false

  func definition() -> ModuleDefinition {
    Name("DeviceLockState")

    OnCreate {
      NotificationCenter.default.addObserver(
        forName: UIApplication.protectedDataWillBecomeUnavailableNotification,
        object: nil,
        queue: .main
      ) { [weak self] _ in self?.locked = true }

      NotificationCenter.default.addObserver(
        forName: UIApplication.protectedDataDidBecomeAvailableNotification,
        object: nil,
        queue: .main
      ) { [weak self] _ in self?.locked = false }
    }

    Function("isLocked") { () -> Bool in
      self.locked
    }
  }
}
