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
private let ink   = Color(red: 0x1e / 255, green: 0x17 / 255, blue: 0x14 / 255)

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

struct TempoLockScreenView: View {
  let context: ActivityViewContext<TempoLiveActivityAttributes>

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(spacing: 6) {
        TempoMark()
          .frame(width: 15, height: 15)
        Text("TEMPO")
          .font(.system(size: 12, weight: .heavy))
          .tracking(1.2)
          .foregroundColor(ember)
      }

      HStack(spacing: 16) {
        VStack(alignment: .leading, spacing: 2) {
          Text("Rep \(context.attributes.repNumber)")
            .font(.caption2.weight(.semibold))
            .foregroundColor(ink.opacity(0.5))

          Text(context.attributes.goal)
            .font(.caption)
            .foregroundColor(ink.opacity(0.9))
            .lineLimit(1)
        }

        Spacer()

        RemainingTimeText(state: context.state)
          .font(.system(.title2, design: .monospaced).weight(.semibold))
          .monospacedDigit()
          .foregroundColor(ink)
          .multilineTextAlignment(.trailing)
      }
    }
    .padding(.vertical, 12)
    .padding(.horizontal, 12)
    .background(paper)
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
    HStack {
      VStack(alignment: .leading, spacing: 3) {
        HStack(spacing: 4) {
          TempoMark()
            .frame(width: 11, height: 11)
          Text("TEMPO")
            .font(.system(size: 9, weight: .heavy))
            .tracking(1)
            .foregroundColor(ember)
        }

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
