package expo.modules.hapticengine

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class HapticEngine : Module() {
  private val vibrator: Vibrator? by lazy {
    val ctx = appContext.reactContext ?: return@lazy null
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val mgr = ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
      mgr?.defaultVibrator
    } else {
      @Suppress("DEPRECATION")
      ctx.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
    }
  }

  private fun vibrate(timings: LongArray, amplitudes: IntArray): Boolean {
    val v = vibrator ?: return false
    return try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        v.vibrate(VibrationEffect.createWaveform(timings, amplitudes, -1))
      } else {
        @Suppress("DEPRECATION")
        v.vibrate(timings, -1)
      }
      true
    } catch (_: RuntimeException) {
      false
    }
  }

  override fun definition() = ModuleDefinition {
    Name("HapticEngine")

    Function("play") { moment: String ->
      when (moment) {
        // Light single — rep begins
        "start" -> vibrate(
          longArrayOf(0, 40),
          intArrayOf(0, 80)
        )
        // Double pulse — attention needed
        "urge" -> vibrate(
          longArrayOf(0, 50, 80, 60),
          intArrayOf(0, 130, 0, 155)
        )
        // Rising trio — urge surfed
        "surfComplete" -> vibrate(
          longArrayOf(0, 40, 60, 50, 60, 70),
          intArrayOf(0, 80, 0, 125, 0, 185)
        )
        // Heavy single — clean finish
        "complete" -> vibrate(
          longArrayOf(0, 80),
          intArrayOf(0, 255)
        )
        // Escalating build then heavy — the return
        "return" -> vibrate(
          longArrayOf(0, 35, 55, 45, 55, 55, 55, 90),
          intArrayOf(0, 70, 0, 115, 0, 160, 0, 255)
        )
        else -> false
      }
    }
  }
}
