import AppIntents
import ActivityKit

// Placeholder copies of the real intents in mobile/modules/inline/LiveActivity.swift.
// iOS always runs LiveActivityIntent.perform() in the MAIN APP's process, never
// the widget extension's -- these exist ONLY so Button(intent: ResumeRepIntent(...))
// type-checks in TempoWidgetExtension.swift's SwiftUI code. Their perform()
// bodies are never actually invoked in production; do not add real logic here.
// Keep the type signature (name, @Parameter, title, openAppWhenRun) identical
// to the real copy.

@available(iOS 17.0, *)
struct ResumeRepIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "Resume Rep"

  @Parameter(title: "Activity ID")
  var activityId: String

  init() {}
  init(activityId: String) { self.activityId = activityId }

  func perform() async throws -> some IntentResult {
    .result()
  }
}

@available(iOS 17.0, *)
struct PauseRepIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "Pause Rep"

  @Parameter(title: "Activity ID")
  var activityId: String

  init() {}
  init(activityId: String) { self.activityId = activityId }

  func perform() async throws -> some IntentResult {
    .result()
  }
}

@available(iOS 17.0, *)
struct LogUrgeIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "I Want To Escape"
  // Tapping this action must foreground Tempo so the app can present urge surf.
  static var openAppWhenRun: Bool = true

  @Parameter(title: "Activity ID")
  var activityId: String

  init() {}
  init(activityId: String) { self.activityId = activityId }

  func perform() async throws -> some IntentResult {
    .result()
  }
}
