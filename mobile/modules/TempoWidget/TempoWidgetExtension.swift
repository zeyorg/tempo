import ActivityKit
import SwiftUI
import WidgetKit

// MARK: - Helpers

private func formatElapsed(_ seconds: Int) -> String {
  let m = seconds / 60
  let s = seconds % 60
  return String(format: "%d:%02d", m, s)
}

private let ember = Color(red: 199 / 255, green: 90 / 255, blue: 44 / 255)
private let paper = Color(red: 247 / 255, green: 244 / 255, blue: 240 / 255)
private let ink   = Color(red: 31  / 255, green: 26  / 255, blue: 22  / 255)

// MARK: - Lock Screen / StandBy view

struct TempoLockScreenView: View {
  let context: ActivityViewContext<TempoLiveActivityAttributes>

  var elapsed: String { formatElapsed(context.state.elapsedSeconds) }
  var target: String  { "\(context.attributes.targetMinutes)m" }

  var body: some View {
    HStack(spacing: 16) {
      // Ember dot
      Circle()
        .fill(ember)
        .frame(width: 10, height: 10)
        .padding(.leading, 4)

      VStack(alignment: .leading, spacing: 2) {
        Text("Rep \(context.attributes.repNumber)")
          .font(.caption2.weight(.semibold))
          .foregroundColor(ember)

        Text(context.attributes.goal)
          .font(.caption)
          .foregroundColor(paper.opacity(0.85))
          .lineLimit(1)
      }

      Spacer()

      VStack(alignment: .trailing, spacing: 2) {
        Text(elapsed)
          .font(.system(.title3, design: .monospaced).weight(.semibold))
          .monospacedDigit()
          .foregroundColor(paper)

        Text("of \(target)")
          .font(.caption2)
          .foregroundColor(paper.opacity(0.55))
      }
      .padding(.trailing, 4)
    }
    .padding(.vertical, 12)
    .padding(.horizontal, 8)
    .background(ink)
  }
}

// MARK: - Dynamic Island views

struct TempoDynamicIslandCompact: View {
  let context: ActivityViewContext<TempoLiveActivityAttributes>

  var body: some View {
    Text(formatElapsed(context.state.elapsedSeconds))
      .font(.system(.caption, design: .monospaced).weight(.medium))
      .monospacedDigit()
      .foregroundColor(ember)
  }
}

struct TempoDynamicIslandExpanded: View {
  let context: ActivityViewContext<TempoLiveActivityAttributes>

  var body: some View {
    HStack {
      VStack(alignment: .leading, spacing: 3) {
        Text("Rep \(context.attributes.repNumber) · \(context.attributes.targetMinutes)m")
          .font(.caption.weight(.semibold))
          .foregroundColor(ember)

        Text(context.attributes.goal)
          .font(.caption2)
          .foregroundColor(.secondary)
          .lineLimit(1)
      }

      Spacer()

      Text(formatElapsed(context.state.elapsedSeconds))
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
