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
//
// P2-03 known limit: these protected-data notifications only exist when the
// device has a passcode, because data protection is only active then. On a
// passcode-less device they never post (and isProtectedDataAvailable stays
// true), so a phone-down lock is indistinguishable from an app switch and the
// leave-mirror treats it as an unlocked leave. There is no public API that
// closes that gap, so it stays documented rather than guessed at.
class DeviceLockState: Module {
  // Written from NotificationCenter's .main-queue observers below, read from
  // Function("isLocked") on the JS thread -- the lock keeps both sides safe
  // without forcing isLocked() onto the main queue.
  private let lock = NSLock()
  private var _locked = false
  private var locked: Bool {
    get { lock.lock(); defer { lock.unlock() }; return _locked }
    set { lock.lock(); _locked = newValue; lock.unlock() }
  }

  private var observers: [NSObjectProtocol] = []

  deinit {
    observers.forEach(NotificationCenter.default.removeObserver)
  }

  func definition() -> ModuleDefinition {
    Name("DeviceLockState")

    OnCreate {
      // Seed the flag for a process that was launched in the background while
      // the phone was already locked (e.g. a lock-screen Live Activity tap
      // starting the app): the will-become-unavailable notification fired
      // before these observers existed. No-op on passcode-less devices, where
      // protected data is always available.
      DispatchQueue.main.async { [weak self] in
        guard let self else { return }
        if !UIApplication.shared.isProtectedDataAvailable {
          self.locked = true
        }
      }

      self.observers.append(NotificationCenter.default.addObserver(
        forName: UIApplication.protectedDataWillBecomeUnavailableNotification,
        object: nil,
        queue: .main
      ) { [weak self] _ in self?.locked = true })

      self.observers.append(NotificationCenter.default.addObserver(
        forName: UIApplication.protectedDataDidBecomeAvailableNotification,
        object: nil,
        queue: .main
      ) { [weak self] _ in self?.locked = false })

      // Second chance on passcode devices: if the app is backgrounding and
      // protected data is already unavailable, the will-become notification
      // was missed. Switching apps leaves protected data available, so this
      // never misreads an ordinary app switch as a lock.
      self.observers.append(NotificationCenter.default.addObserver(
        forName: UIApplication.didEnterBackgroundNotification,
        object: nil,
        queue: .main
      ) { [weak self] _ in
        if !UIApplication.shared.isProtectedDataAvailable {
          self?.locked = true
        }
      })
    }

    Function("isLocked") { () -> Bool in
      self.locked
    }
  }
}
