package expo.modules.devicelockstate

import android.app.KeyguardManager
import android.content.Context
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Backs the leave-mirror: lets JS distinguish "backgrounded because the
// screen locked" (phone-down, still counts as focusing) from "backgrounded
// while still unlocked" (actively tapped away to another app or the home
// screen) -- mirrors DeviceLockState.swift's role on iOS (F-002). Unlike
// iOS, Android exposes a direct synchronous query for this
// (KeyguardManager.isKeyguardLocked), so no notification-observer/cached-flag
// dance is needed here.
class DeviceLockState : Module() {
  private val keyguardManager: KeyguardManager? by lazy {
    val ctx = appContext.reactContext ?: return@lazy null
    ctx.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
  }

  override fun definition() = ModuleDefinition {
    Name("DeviceLockState")

    Function("isLocked") {
      keyguardManager?.isKeyguardLocked ?: false
    }
  }
}
