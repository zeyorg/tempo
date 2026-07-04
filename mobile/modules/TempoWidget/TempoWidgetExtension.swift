import ActivityKit
import SwiftUI
import WidgetKit

// MARK: - Helpers

private func formatRemaining(_ seconds: Int) -> String {
  let m = seconds / 60
  let s = seconds % 60
  return String(format: "%d:%02d", m, s)
}

private let ember = Color(red: 199 / 255, green: 90 / 255, blue: 44 / 255)
private let paper = Color(red: 247 / 255, green: 244 / 255, blue: 240 / 255)
private let ink   = Color(red: 31  / 255, green: 26  / 255, blue: 22  / 255)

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
        Image(systemName: "flame.fill")
          .font(.system(size: 12, weight: .bold))
          .foregroundColor(ember)
        Text("TEMPO")
          .font(.system(size: 12, weight: .heavy))
          .tracking(1.2)
          .foregroundColor(ember)
      }

      HStack(spacing: 16) {
        VStack(alignment: .leading, spacing: 2) {
          Text("Rep \(context.attributes.repNumber)")
            .font(.caption2.weight(.semibold))
            .foregroundColor(paper.opacity(0.7))

          Text(context.attributes.goal)
            .font(.caption)
            .foregroundColor(paper.opacity(0.9))
            .lineLimit(1)
        }

        Spacer()

        RemainingTimeText(state: context.state)
          .font(.system(.title2, design: .monospaced).weight(.semibold))
          .monospacedDigit()
          .foregroundColor(paper)
          .multilineTextAlignment(.trailing)
      }
    }
    .padding(.vertical, 12)
    .padding(.horizontal, 12)
    .background(ink)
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
          Image(systemName: "flame.fill")
            .font(.system(size: 9, weight: .bold))
          Text("TEMPO")
            .font(.system(size: 9, weight: .heavy))
            .tracking(1)
        }
        .foregroundColor(ember)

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
        Image(systemName: "flame.fill")
          .foregroundColor(ember)
          .imageScale(.small)
      } minimal: {
        Image(systemName: "flame.fill")
          .foregroundColor(ember)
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
