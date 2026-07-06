import ActivityKit
import SwiftUI
import WidgetKit

// MARK: - Helpers

private func formatRemaining(_ seconds: Int) -> String {
  let m = seconds / 60
  let s = seconds % 60
  return String(format: "%d:%02d", m, s)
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
  let wrapUpDate = s.virtualStartDate.addingTimeInterval(TimeInterval(targetSeconds + 15 * 60))
  return s.isPaused ? s.pausedElapsedSeconds >= targetSeconds + 15 * 60 : Date() >= wrapUpDate
}

// `.frame(minWidth:)` is a floor, not a cap -- if a view's own ideal width is
// already larger than minWidth, the frame just grows to that ideal instead of
// clamping to it. A static Text(String) (paused state) has a small ideal
// width, so minWidth padded it up correctly. But Text(timerInterval:) -- even
// interpolated into a string literal -- reports a larger ideal width because
// iOS reserves room to redraw its digits live without re-invoking this view
// (see Apple Developer Forums thread 735125), so minWidth never actually
// bound it: it silently claimed more space, ate into the row's Spacer, and
// dragged the whole trailing block toward center only while running. An exact
// `width` (not `minWidth`) forces both states into an identical box no matter
// what either Text wants internally, which is the actual fix.
private let timeColumnWidth: CGFloat = 76
private let elapsedColumnWidth: CGFloat = 58

// Big primary number: remaining (countdown) before target, "+overtime" after.
private struct MainTimeView: View {
  let state: TempoLiveActivityAttributes.ContentState
  let targetSeconds: Int

  var body: some View {
    let td = repTargetDate(state, targetSeconds)
    if repIsOvertime(state, targetSeconds) {
      HStack(spacing: 1) {
        Text("+")
        if state.isPaused {
          Text(formatRemaining(max(0, state.pausedElapsedSeconds - targetSeconds)))
            .monospacedDigit()
            .frame(width: timeColumnWidth, alignment: .trailing)
        } else {
          Text("\(timerInterval: td...Date.distantFuture, countsDown: false)")
            .monospacedDigit()
            .frame(width: timeColumnWidth, alignment: .trailing)
        }
      }
    } else if state.isPaused {
      Text(formatRemaining(max(0, targetSeconds - state.pausedElapsedSeconds)))
        .monospacedDigit()
        .frame(width: timeColumnWidth, alignment: .trailing)
    } else {
      Text("\(timerInterval: state.virtualStartDate...td, countsDown: true)")
        .monospacedDigit()
        .frame(width: timeColumnWidth, alignment: .trailing)
    }
  }
}

// Small secondary number: total elapsed (target + overtime), e.g. 15:30.
private struct TotalElapsedView: View {
  let state: TempoLiveActivityAttributes.ContentState

  var body: some View {
    if state.isPaused {
      Text(formatRemaining(state.pausedElapsedSeconds))
        .monospacedDigit()
        .frame(width: elapsedColumnWidth, alignment: .trailing)
    } else {
      Text("\(timerInterval: state.virtualStartDate...Date.distantFuture, countsDown: false)")
        .monospacedDigit()
        .frame(width: elapsedColumnWidth, alignment: .trailing)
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

// Resume (while paused), or Pause + "I want to escape" side by side (while
// running) -- pause is a plain step-away with no scoring effect, kept distinct
// from the escape route so it never gets logged as an urge. Present right at
// the instinctive lock-screen phone-grab moment. Recovery resets get the same
// Pause action but never the escape button -- there's no urge to surf during
// a reset.
// iOS 17+ only (LiveActivityIntent); older iOS just doesn't show this row.
@available(iOS 17.0, *)
private struct LockScreenActionRow: View {
  let context: ActivityViewContext<TempoLiveActivityAttributes>

  var body: some View {
    if context.state.isPaused {
      Button(intent: ResumeRepIntent(activityId: context.activityID)) {
        Label("Resume", systemImage: "play.fill")
          .font(.footnote.weight(.semibold))
          .frame(maxWidth: .infinity)
      }
      .tint(sage)
    } else if context.attributes.isRecovery {
      Button(intent: PauseRepIntent(activityId: context.activityID)) {
        Label("Pause", systemImage: "pause.fill")
          .font(.footnote.weight(.semibold))
          .frame(maxWidth: .infinity)
      }
      // The card background is a fixed cream (activityBackgroundTint(paper)
      // below), not the system's adaptive material, so this needs a fixed dark
      // tint too -- .primary would still flip white in system dark mode and
      // disappear against a card that no longer follows system appearance.
      .tint(ink)
    } else {
      HStack(spacing: 8) {
        Button(intent: PauseRepIntent(activityId: context.activityID)) {
          Label("Pause", systemImage: "pause.fill")
            .font(.footnote.weight(.semibold))
            .frame(maxWidth: .infinity)
        }
        .tint(ink)

        Button(intent: LogUrgeIntent(activityId: context.activityID)) {
          Label("I want to escape", systemImage: "hand.raised.fill")
            .font(.footnote.weight(.semibold))
            .frame(maxWidth: .infinity)
        }
        .tint(ember)
      }
    }
  }
}

struct TempoLockScreenView: View {
  let context: ActivityViewContext<TempoLiveActivityAttributes>

  var body: some View {
    let targetSeconds = context.state.targetMinutes * 60
    VStack(spacing: 10) {
      HStack(spacing: 12) {
        TempoIconTile(size: 46)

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

        Spacer(minLength: 8)

        VStack(alignment: .trailing, spacing: 0) {
          MainTimeView(state: context.state, targetSeconds: targetSeconds)
            .font(.system(.title, design: .monospaced).weight(.semibold))
            .monospacedDigit()
            .foregroundStyle(ink)
            .opacity(context.state.isPaused ? 0.55 : 1)
          TotalElapsedView(state: context.state)
            .font(.system(.caption2, design: .monospaced))
            .monospacedDigit()
            .foregroundStyle(inkMute)
        }
      }
      // The parent VStack has no explicit alignment (defaults to .center).
      // The action-button row below forces the whole card to full width via
      // its own maxWidth: .infinity buttons, but without this, this row would
      // just size to its own content and then get centered in that width --
      // and since the trailing timer block's ideal width isn't identical
      // between paused/running, the row's centering point (and thus the whole
      // number block) shifted between states. Forcing this row to fill width
      // too removes the slack it would otherwise be centered within, so the
      // leading side stays pinned left and the Spacer always has real room to
      // push the numbers flush right, in both states.
      .frame(maxWidth: .infinity, alignment: .leading)

      if #available(iOS 17.0, *) {
        LockScreenActionRow(context: context)
      }
    }
    .padding(.vertical, 12)
    .padding(.horizontal, 14)
  }
}

// MARK: - Dynamic Island views

struct TempoDynamicIslandCompact: View {
  let context: ActivityViewContext<TempoLiveActivityAttributes>

  var body: some View {
    MainTimeView(state: context.state, targetSeconds: context.state.targetMinutes * 60)
      .font(.system(.caption, design: .monospaced).weight(.medium))
      .monospacedDigit()
      .foregroundColor(ember)
      .opacity(context.state.isPaused ? 0.55 : 1)
      .frame(minWidth: 48)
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

      VStack(alignment: .trailing, spacing: 0) {
        MainTimeView(state: context.state, targetSeconds: context.state.targetMinutes * 60)
          .font(.system(.title2, design: .monospaced).weight(.semibold))
          .monospacedDigit()
          .opacity(context.state.isPaused ? 0.55 : 1)
        TotalElapsedView(state: context.state)
          .font(.system(.caption2, design: .monospaced))
          .monospacedDigit()
          .foregroundColor(.secondary)
      }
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
