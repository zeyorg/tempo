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

// The real Tempo mark. TempoLogoAsset.image decodes the exact logo from
// assets/TempoLogo.svg (see TempoLogoAsset.swift).
private struct TempoMark: View {
  var body: some View {
    (TempoLogoAsset.image ?? Image(systemName: "circle.circle"))
      .resizable()
      .aspectRatio(contentMode: .fit)
  }
}

// Countdown text: ticks natively while running (no per-second JS pushes
// needed), freezes on a static value while paused.
private struct RemainingTimeText: View {
  let state: TempoLiveActivityAttributes.ContentState

  var body: some View {
    // Once endDate has passed (target reached) but the activity hasn't been
    // torn down yet, Date.now would be past endDate -- a ClosedRange with
    // lowerBound > upperBound crashes, so fall back to a static "0:00".
    if !state.isPaused, state.endDate > Date() {
      Text(timerInterval: Date.now...state.endDate, countsDown: true)
    } else {
      Text(formatRemaining(state.isPaused ? state.remainingSecondsWhenPaused : 0))
    }
  }
}

// MARK: - Lock Screen / StandBy view

// App-icon-style tile: the Tempo mark on a paper-white rounded square, sitting
// on the Live Activity's Liquid Glass background (like Granola's logo tile).
private struct TempoIconTile: View {
  var size: CGFloat = 46

  var body: some View {
    RoundedRectangle(cornerRadius: size * 0.24, style: .continuous)
      .fill(paper)
      .frame(width: size, height: size)
      .overlay(
        TempoMark().padding(size * 0.13)
      )
  }
}

struct TempoLockScreenView: View {
  let context: ActivityViewContext<TempoLiveActivityAttributes>

  var body: some View {
    HStack(spacing: 12) {
      TempoIconTile(size: 46)

      VStack(alignment: .leading, spacing: 2) {
        Text("Rep \(context.attributes.repNumber)")
          .font(.caption2.weight(.semibold))
          .foregroundStyle(.secondary)

        Text(context.attributes.goal)
          .font(.subheadline.weight(.semibold))
          .foregroundStyle(.primary)
          .lineLimit(1)
      }

      Spacer(minLength: 8)

      RemainingTimeText(state: context.state)
        .font(.system(.title, design: .monospaced).weight(.semibold))
        .monospacedDigit()
        .foregroundStyle(.primary)
        .multilineTextAlignment(.trailing)
    }
    .padding(.vertical, 12)
    .padding(.horizontal, 14)
  }
}

// MARK: - Dynamic Island views

struct TempoDynamicIslandCompact: View {
  let context: ActivityViewContext<TempoLiveActivityAttributes>

  var body: some View {
    RemainingTimeText(state: context.state)
      .font(.system(.caption, design: .monospaced).weight(.medium))
      .monospacedDigit()
      .foregroundColor(ember)
      .frame(minWidth: 44)
  }
}

struct TempoDynamicIslandExpanded: View {
  let context: ActivityViewContext<TempoLiveActivityAttributes>

  var body: some View {
    HStack(spacing: 10) {
      TempoIconTile(size: 38)

      VStack(alignment: .leading, spacing: 2) {
        Text("Rep \(context.attributes.repNumber) · \(context.attributes.targetMinutes)m")
          .font(.caption.weight(.semibold))
          .foregroundColor(.primary)

        Text(context.attributes.goal)
          .font(.caption2)
          .foregroundColor(.secondary)
          .lineLimit(1)
      }

      Spacer()

      RemainingTimeText(state: context.state)
        .font(.system(.title2, design: .monospaced).weight(.semibold))
        .monospacedDigit()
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
        // nil = fall back to the system's default material background, which
        // is Liquid Glass on iOS 26 (matches Granola). Setting an opaque tint
        // here is what made the card look like a flat paper rectangle before.
        .activityBackgroundTint(nil)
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
