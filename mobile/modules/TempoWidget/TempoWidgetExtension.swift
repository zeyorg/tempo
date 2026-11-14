import ActivityKit
import SwiftUI
import WidgetKit

// MARK: - Helpers

// Mirrors Text(timerInterval:)'s own default showsHours behavior (Apple docs:
// "include an hours component if there are more than 60 minutes left") so the
// paused (plain-string) and running (system-rendered) numbers never disagree
// on format at the same duration.
private func formatRemaining(_ seconds: Int) -> String {
  let clamped = max(0, seconds)
  let h = clamped / 3600
  let m = (clamped % 3600) / 60
  let s = clamped % 60
  return h > 0 ? String(format: "%d:%02d:%02d", h, m, s) : String(format: "%d:%02d", m, s)
}

// Exact tokens from mobile/tailwind.config.js -- keep in sync.
private let ember = Color(red: 0xa3 / 255, green: 0x30 / 255, blue: 0x28 / 255)
private let paper = Color(red: 0xf8 / 255, green: 0xf2 / 255, blue: 0xe6 / 255)
private let sage = Color(red: 0x5c / 255, green: 0x85 / 255, blue: 0x67 / 255)
private let ink = Color(red: 0x1e / 255, green: 0x17 / 255, blue: 0x14 / 255)
private let inkMute = Color(red: 0x2e / 255, green: 0x26 / 255, blue: 0x22 / 255)

// The real Tempo mark. TempoLogoAsset.image decodes the exact logo from
// assets/TempoLogo.svg (see TempoLogoAsset.swift).
private struct TempoMark: View {
  var body: some View {
    (TempoLogoAsset.image ?? Image(systemName: "circle.circle"))
      .resizable()
      .aspectRatio(contentMode: .fit)
  }
}

// MARK: - Timer displays
//
// Everything ticks natively off ContentState.virtualStartDate, so no per-second
// pushes are needed. Counts DOWN to target, then flips to a "+overtime" count-up
// (never negative). Freezes on the paused snapshot while paused.

private func repTargetDate(_ s: TempoLiveActivityAttributes.ContentState, _ targetSeconds: Int) -> Date {
  s.virtualStartDate.addingTimeInterval(TimeInterval(targetSeconds))
}

private func repIsOvertime(_ s: TempoLiveActivityAttributes.ContentState, _ targetSeconds: Int) -> Bool {
  if targetSeconds <= 0 { return true }
  return s.isPaused ? s.pausedElapsedSeconds >= targetSeconds : Date() >= repTargetDate(s, targetSeconds)
}

// A rep left running well past its target (target + 15 min). Purely
// informational — the neutral "open Tempo to wrap up" hint, never scoring.
private func repIsLongIdle(_ s: TempoLiveActivityAttributes.ContentState, _ targetSeconds: Int) -> Bool {
  let wrapUpDate = s.virtualStartDate.addingTimeInterval(TimeInterval(targetSeconds + s.wrapUpBufferSeconds))
  return s.isPaused ? s.pausedElapsedSeconds >= targetSeconds + s.wrapUpBufferSeconds : Date() >= wrapUpDate
}

// EARLIER ATTEMPTS (kept for anyone re-litigating this) all tried to force an
// explicit `.frame(width:, alignment: .trailing)` around the number to match:
// `minWidth` (a floor, not a cap -- a view whose own ideal width already
// exceeds it just grows past it, so it never actually bound Text(timerInterval:),
// which reports an inflated ideal width so iOS can redraw its digits live
// without re-invoking this view -- see Apple Developer Forums thread 735125),
// an exact `width`, minimumScaleFactor added then removed, a wider column, and
// re-bounding the range from Date.distantFuture down to the rep's own target.
// The countDOWN direction responded to an exact width+trailing frame; the
// countUP direction (countsDown: false) never did, through five isolated
// experiments producing a byte-identical result every time. countsDown: false
// has long-documented, still-unresolved alignment bugs in widgets/Live
// Activities specifically (Apple Developer Forums threads 713446, 758531) --
// confirmed by an Apple DTS engineer on 758531, whose own suggested
// workaround (fixed width) still exhibits "empty space... when the timer
// displays fewer digits," i.e. exactly this symptom.
//
// The actual fix isn't a better frame -- it's not fighting for a frame at
// all. Every one of the above attempts tried to make the number's TRAILING
// edge line up with something (a column width, a card edge). That's the
// single ingredient every broken variant shared. Apps that don't have this
// problem (checked Granola's Live Activity as a working reference) don't
// right-anchor a live number in its own box next to other content -- the
// number is just the last thing in a natural reading flow, so only its
// LEADING edge is ever pinned to anything, and its trailing edge is free to
// grow or shrink into open space with nothing depending on its exact width.
//
// So neither TimeView below applies a frame or alignment to the number
// itself anymore. Both are placed as a plain, naturally-sized leading
// element followed by a Spacer() and then fixed-size sibling content (see
// TempoLockScreenView) -- so there is exactly one anchor point (leading),
// never two competing ones. This applies to the still-live countDOWN
// number: even though the countdown mostly renders correctly, TEM-252
// documented a rare drift the instant remaining time crosses the 60-minute
// format boundary while backgrounded. Removing its frame doesn't change the
// underlying OS quirk, but it removes the one thing an observer could
// visibly disagree with -- there's no longer a precise trailing position
// for it to visibly miss.
//
// Given that, the overtime "+" number (running, not paused) went back to
// the live Text(timerInterval:countsDown: false) primitive instead of
// static text -- worth re-testing since the earlier five failed attempts
// all still had SOME frame/alignment on it, and the DTS-confirmed bug
// (thread 758531) was specifically triggered by a frame. If it still
// misbehaves without one, the fallback is StaticTimeView (still used
// for the paused+overtime case, which should never tick anyway).
private struct StaticTimeView: View {
  let text: String

  var body: some View {
    Text(text)
      .monospacedDigit()
      .lineLimit(1)
  }
}

// Big primary number: remaining (countdown) before target, "+overtime" after.
// Deliberately carries no frame/alignment of its own -- see the comment
// above StaticTimeView for why. Callers place this as a naturally-sized
// leading element followed by a Spacer(), never boxed to a fixed width.
private struct MainTimeView: View {
  let state: TempoLiveActivityAttributes.ContentState
  let targetSeconds: Int

  var body: some View {
    let td = repTargetDate(state, targetSeconds)
    if repIsOvertime(state, targetSeconds) {
      if state.isPaused {
        let overSeconds = max(0, state.pausedElapsedSeconds - targetSeconds)
        StaticTimeView(text: "+\(formatRemaining(overSeconds))")
      } else {
        // Re-trying the live count-up primitive now that nothing carries a
        // frame/alignment for it to fight (see the comment above
        // StaticTimeView) -- the confirmed Apple bug was specifically about
        // countsDown: false ignoring an explicit frame, so now that there's
        // no frame anywhere in this view, it may tick correctly on its own.
        // Ticks natively off td (the target-crossing moment) with no JS/app
        // involvement, so it stays in lockstep with the app's own elapsed
        // math for as long as virtualStartDate itself is accurate -- which
        // the startActivity seeding fix and ActivityUpdateSerializer above
        // now guarantee. Upper-bounded generously (24h past target) since
        // overtime has no natural ceiling.
        Text("+\(timerInterval: td...td.addingTimeInterval(24 * 60 * 60), countsDown: false)")
          .monospacedDigit()
          .lineLimit(1)
      }
    } else if state.isPaused {
      StaticTimeView(text: formatRemaining(max(0, targetSeconds - state.pausedElapsedSeconds)))
    } else {
      Text("\(timerInterval: state.virtualStartDate...td, countsDown: true)")
        .monospacedDigit()
        .lineLimit(1)
    }
  }
}

// MARK: - Lock Screen / StandBy view

// The mark itself has no background baked into TempoLogo.svg -- sits directly
// on the card's own cream background rather than a separate boxed tile.
private struct TempoIconTile: View {
  var size: CGFloat = 46

  var body: some View {
    TempoMark()
      .padding(size * 0.13)
      .frame(width: size, height: size)
  }
}

// Square icon-only buttons sitting beside the timer instead of a full-width
// labeled row below it -- keeps them fixed-size siblings the timer's Spacer
// can measure against, rather than a second block whose own width has to
// agree with the timer's (see the comment above StaticTimeView). Resume
// (while paused), or Pause + "I want to escape" side by side (while running)
// -- pause is a plain step-away with no scoring effect, kept distinct from
// the escape route so it never gets logged as an urge. Recovery resets get
// the same Pause action but never the escape button -- there's no urge to
// surf during a reset.
// iOS 17+ only (LiveActivityIntent); older iOS just doesn't show these.
@available(iOS 17.0, *)
private struct LockScreenActionButtons: View {
  let context: ActivityViewContext<TempoLiveActivityAttributes>

  private static let size: CGFloat = 38

  var body: some View {
    HStack(spacing: 8) {
      if context.state.isPaused {
        Button(intent: ResumeRepIntent(activityId: context.activityID)) {
          Image(systemName: "play.fill")
            .font(.system(size: 15, weight: .semibold))
            .frame(width: Self.size, height: Self.size)
        }
        .tint(sage)
        .accessibilityLabel("Resume")
      } else {
        Button(intent: PauseRepIntent(activityId: context.activityID)) {
          Image(systemName: "pause.fill")
            .font(.system(size: 15, weight: .semibold))
            .frame(width: Self.size, height: Self.size)
        }
        // The card background is a fixed cream (activityBackgroundTint(paper)
        // below), not the system's adaptive material, so this needs a fixed
        // dark tint too -- .primary would still flip white in system dark
        // mode and disappear against a card that no longer follows system
        // appearance.
        .tint(ink)
        .accessibilityLabel("Pause")

        if !context.attributes.isRecovery {
          Button(intent: LogUrgeIntent(activityId: context.activityID)) {
            Image(systemName: "hand.raised.fill")
              .font(.system(size: 15, weight: .semibold))
              .frame(width: Self.size, height: Self.size)
          }
          .tint(ember)
          .accessibilityLabel("I want to escape")
        }
      }
    }
  }
}

struct TempoLockScreenView: View {
  let context: ActivityViewContext<TempoLiveActivityAttributes>

  var body: some View {
    let targetSeconds = context.state.targetMinutes * 60
    VStack(alignment: .leading, spacing: 10) {
      HStack(spacing: 12) {
        TempoIconTile(size: 40)

        VStack(alignment: .leading, spacing: 2) {
          HStack(spacing: 5) {
            Text(context.attributes.isRecovery ? "Recovery" : "Rep \(context.attributes.repNumber)")
              .font(.caption2.weight(.semibold))
              .foregroundStyle(inkMute)
            if context.state.isPaused {
              Text("PAUSED")
                .font(.system(size: 9, weight: .heavy))
                .tracking(0.5)
                .foregroundStyle(ember)
            }
          }

          Text(context.attributes.goal)
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(ink)
            .lineLimit(1)

          if repIsLongIdle(context.state, targetSeconds) {
            Text("Open Tempo to wrap up")
              .font(.caption2)
              .foregroundStyle(inkMute)
              .lineLimit(1)
          }
        }
      }

      // The timer is a plain, naturally-sized leading element -- its own
      // leading edge is the only thing pinned to anything (the row's start).
      // The Spacer absorbs whatever's left before the fixed-size action
      // buttons, so nothing needs the timer's exact width to lay itself out
      // (see the comment above StaticTimeView).
      HStack(spacing: 10) {
        MainTimeView(state: context.state, targetSeconds: targetSeconds)
          .font(.system(.title, design: .monospaced).weight(.semibold))
          .monospacedDigit()
          .foregroundStyle(ink)
          .opacity(context.state.isPaused ? 0.55 : 1)

        Spacer(minLength: 8)

        // P2-09: hiding the buttons on iOS 16.2 to 16.x is intentional, not a
        // gap. Interactive Live Activity buttons require Button(intent:),
        // which requires LiveActivityIntent, which is iOS 17+. There is no
        // 16.x equivalent that can run app code from a lock-screen control, so
        // those versions get the timer and status only, with no dead buttons.
        // Remove this gate only if the deployment target rises to 17.0.
        if #available(iOS 17.0, *) {
          LockScreenActionButtons(context: context)
        }
      }
    }
    .padding(.vertical, 12)
    .padding(.horizontal, 14)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    // iOS 26 treats activityBackgroundTint as a glass tint, which saturates
    // the cream toward mustard over dark wallpapers. A solid fill can't be re-tinted.
    .background(paper)
  }
}

// MARK: - Dynamic Island views

struct TempoDynamicIslandCompact: View {
  let context: ActivityViewContext<TempoLiveActivityAttributes>

  var body: some View {
    // Compact leading is the tightest real estate in the whole widget --
    // small font, and its own isolated Dynamic Island region with nothing
    // else beside it to disagree with.
    MainTimeView(state: context.state, targetSeconds: context.state.targetMinutes * 60)
      .font(.system(.caption, design: .monospaced).weight(.medium))
      .monospacedDigit()
      .foregroundColor(ember)
      .opacity(context.state.isPaused ? 0.55 : 1)
  }
}

struct TempoDynamicIslandExpanded: View {
  let context: ActivityViewContext<TempoLiveActivityAttributes>

  var body: some View {
    HStack(spacing: 10) {
      TempoIconTile(size: 38)

      VStack(alignment: .leading, spacing: 2) {
        HStack(spacing: 5) {
          Text(context.attributes.isRecovery
            ? "Recovery · \(context.state.targetMinutes)m"
            : "Rep \(context.attributes.repNumber) · \(context.state.targetMinutes)m")
            .font(.caption.weight(.semibold))
            .foregroundColor(.primary)
          if context.state.isPaused {
            Text("PAUSED")
              .font(.system(size: 9, weight: .heavy))
              .tracking(0.5)
              .foregroundColor(ember)
          }
        }

        Text(context.attributes.goal)
          .font(.caption2)
          .foregroundColor(.secondary)
          .lineLimit(1)
      }

      Spacer()

      // No competing frame on the number itself -- it's naturally sized and
      // simply the last thing the Spacer above pushed to the trailing side
      // (see the comment above StaticTimeView).
      MainTimeView(state: context.state, targetSeconds: context.state.targetMinutes * 60)
        .font(.system(.title2, design: .monospaced).weight(.semibold))
        .monospacedDigit()
        .opacity(context.state.isPaused ? 0.55 : 1)
    }
    .padding(.horizontal, 12)
    .padding(.vertical, 8)
  }
}

// MARK: - Widget

struct TempoWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: TempoLiveActivityAttributes.self) { context in
      TempoLockScreenView(context: context)
        // Fixed cream in both light and dark mode, deliberately -- the
        // system's own default (nil) is genuine Liquid Glass on iOS 26, but
        // reads as a cold synthetic white rather than matching the app's warm
        // paper tone. All lock-screen text/tints above are fixed ink colors
        // to match, since they'd otherwise still follow system appearance
        // even though this background no longer does.
        .activityBackgroundTint(paper)
        .activitySystemActionForegroundColor(ember)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          TempoDynamicIslandExpanded(context: context)
        }
      } compactLeading: {
        TempoDynamicIslandCompact(context: context)
      } compactTrailing: {
        TempoMark()
          .frame(width: 16, height: 16)
      } minimal: {
        TempoMark()
          .frame(width: 18, height: 18)
      }
    }
  }
}

// MARK: - Entry point

@main
struct TempoWidgetBundle: WidgetBundle {
  var body: some Widget {
    TempoWidget()
  }
}
