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
  let wrapUpDate = s.virtualStartDate.addingTimeInterval(TimeInterval(targetSeconds + 15 * 60))
  return s.isPaused ? s.pausedElapsedSeconds >= targetSeconds + 15 * 60 : Date() >= wrapUpDate
}

// Text(timerInterval:) reserves its digit width for the WORST CASE value
// across the ENTIRE given range, not the current value -- it has to know
// upfront whether it'll ever need an hours column so the layout doesn't jump
// mid-tick (e.g. 59:59 -> 1:00:00). Crucially, the ticking glyphs don't
// appear to hug the trailing edge of that reservation the way a plain Text
// does, so whenever the reserved worst case is much wider than what's
// actually showing, a visible gap opens up between the digits and the box's
// true right edge -- this is why MainTimeView's countdown branch (bounded to
// virtualStartDate...td, i.e. the rep's own target -- so "worst case" is
// close to "current value" for most of the countdown) renders correctly,
// while a flat Date.distantFuture or even a flat 99-hour ceiling badly
// overshoots the actual value early in a rep (e.g. "0:07" reserved against a
// 99-hour worst case). Scaling the overtime ceiling to the rep's own target
// keeps the reservation close to what's plausible for that rep instead of a
// one-size-fits-all constant, while still capping at a sane absolute ceiling
// (double-digit hours) for the rare very-long or untargeted rep.
private func overtimeCeiling(_ targetSeconds: Int) -> TimeInterval {
  guard targetSeconds > 0 else { return 6 * 3600 } // untargeted: no natural scale, use a generous flat default
  return min(max(TimeInterval(targetSeconds) * 2, 1800), 99 * 3600)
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
// what either Text wants internally.
//
// `.minimumScaleFactor` looked like the obvious companion (shrink to fit
// instead of clip), but it made things WORSE specifically for count-up
// (countsDown: false) text: the shrink is a scale transform anchored at the
// center of the view's own (inflated) ideal box, not at the frame's trailing
// edge. Since Text(timerInterval:) reports its ideal width as the WORST CASE
// across the entire range, that box is often much wider than the frame we
// gave it -- scaling it down from ITS OWN center pulls the visible digits
// away from the frame's right edge instead of keeping them pinned there.
// Static text (paused) and countsDown: true (the countdown, whose ideal
// width tracks its current value closely all the way through) never needed
// meaningful shrinking, so this never showed up for them -- only for
// countsDown: false, whose ideal is almost always much larger than its
// current early-rep value. Dropping minimumScaleFactor and relying on the
// tight, correctly-bounded width alone (accepting a rare truncation via
// lineLimit(1) instead of a shrink, for the pathological case) is what
// actually keeps the box's own edges -- not a scaled-down copy of them --
// aligned. Column widths are parameterized (not one shared constant)
// because MainTimeView/TotalElapsedView are reused at three very different
// font sizes -- lock screen (.title), Dynamic Island compact (.caption),
// and Dynamic Island expanded (.title2) -- and a single width sized for one
// would either cramp or waste space at the others.

// Big primary number: remaining (countdown) before target, "+overtime" after.
private struct MainTimeView: View {
  let state: TempoLiveActivityAttributes.ContentState
  let targetSeconds: Int
  var columnWidth: CGFloat = 92

  var body: some View {
    let td = repTargetDate(state, targetSeconds)
    let text: Text
    if repIsOvertime(state, targetSeconds) {
      text = state.isPaused
        ? Text("+") + Text(formatRemaining(max(0, state.pausedElapsedSeconds - targetSeconds)))
        : Text("+") + Text("\(timerInterval: td...td.addingTimeInterval(overtimeCeiling(targetSeconds)), countsDown: false)")
    } else if state.isPaused {
      text = Text(formatRemaining(max(0, targetSeconds - state.pausedElapsedSeconds)))
    } else {
      text = Text("\(timerInterval: state.virtualStartDate...td, countsDown: true)")
    }
    return text
      .monospacedDigit()
      .lineLimit(1)
      .frame(width: columnWidth, alignment: .trailing)
  }
}

// Small secondary number: total elapsed (target + overtime), e.g. 15:30.
private struct TotalElapsedView: View {
  let state: TempoLiveActivityAttributes.ContentState
  let targetSeconds: Int
  var columnWidth: CGFloat = 66

  var body: some View {
    let td = repTargetDate(state, targetSeconds)
    // Before target is hit, elapsed's own worst case IS the target (elapsed
    // caps out at target the instant remaining hits 0) -- the exact same
    // bound MainTimeView's countdown already uses, so reusing it here keeps
    // the two numbers' reservations (and therefore alignment) in sync. Only
    // once in overtime does elapsed need to keep growing past that.
    let upperBound = repIsOvertime(state, targetSeconds)
      ? td.addingTimeInterval(overtimeCeiling(targetSeconds))
      : td
    let text = state.isPaused
      ? Text(formatRemaining(state.pausedElapsedSeconds))
      : Text("\(timerInterval: state.virtualStartDate...upperBound, countsDown: false)")
    return text
      .monospacedDigit()
      .lineLimit(1)
      .frame(width: columnWidth, alignment: .trailing)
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
          // No minimumScaleFactor cushion anymore (see the comment above these
          // views), so these need to comfortably fit the realistic max at full
          // .title scale directly -- single-digit hour + "+", e.g. "+1:23:45".
          MainTimeView(state: context.state, targetSeconds: targetSeconds, columnWidth: 128)
            .font(.system(.title, design: .monospaced).weight(.semibold))
            .monospacedDigit()
            .foregroundStyle(ink)
            .opacity(context.state.isPaused ? 0.55 : 1)
          TotalElapsedView(state: context.state, targetSeconds: targetSeconds, columnWidth: 90)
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
    // Compact leading is the tightest real estate in the whole widget --
    // narrow column, small font.
    MainTimeView(state: context.state, targetSeconds: context.state.targetMinutes * 60, columnWidth: 54)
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

      VStack(alignment: .trailing, spacing: 0) {
        MainTimeView(state: context.state, targetSeconds: context.state.targetMinutes * 60, columnWidth: 108)
          .font(.system(.title2, design: .monospaced).weight(.semibold))
          .monospacedDigit()
          .opacity(context.state.isPaused ? 0.55 : 1)
        TotalElapsedView(state: context.state, targetSeconds: context.state.targetMinutes * 60, columnWidth: 76)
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
