internal import ExpoModulesCore
import SwiftUI
import UIKit

class FloatingNavBar: Module {
  func definition() -> ModuleDefinition {
    Name("FloatingNavBar")

    Function("isSupported") { () -> Bool in
      if #available(iOS 26.0, *) { return true }
      return false
    }

    View(FloatingNavBarView.self) {
      Events("onSelectTab")

      Prop("screen") { (view, screen: String) in
        view.update(screen: screen)
      }
    }
  }
}

private final class FloatingNavState: ObservableObject {
  @Published var screen = "dashboard"
  var onSelect: ((String) -> Void)?
}

private struct FloatingNavItem: Identifiable {
  let id: String
  let label: String
  let icon: TempoNavIcon.Kind
}

private struct FloatingNavContent: View {
  @ObservedObject var state: FloatingNavState
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Namespace private var selectionNamespace

  private let tabs = [
    FloatingNavItem(id: "dashboard", label: "Home", icon: .home),
    FloatingNavItem(id: "log", label: "Reps", icon: .reps),
    FloatingNavItem(id: "recovery", label: "Reset", icon: .reset),
    FloatingNavItem(id: "profile", label: "You", icon: .profile),
  ]

  var body: some View {
    glassBar
      .padding(.horizontal, 20)
      .padding(.top, 4)
  }

  @ViewBuilder
  private var glassBar: some View {
    if #available(iOS 26.0, *) {
      GlassEffectContainer(spacing: 8) {
        tabRow.glassEffect(.regular, in: Capsule())
      }
    } else {
      tabRow.background(.ultraThinMaterial, in: Capsule())
    }
  }

  private var tabRow: some View {
    HStack(spacing: 4) {
      ForEach(tabs) { tab in
        let selected = state.screen == tab.id
        Button {
          guard state.screen != tab.id else { return }
          withAnimation(reduceMotion ? nil : .smooth(duration: 0.32)) {
            state.screen = tab.id
          }
          state.onSelect?(tab.id)
        } label: {
          VStack(spacing: 3) {
            TempoNavIcon(kind: tab.icon, color: selected ? .ember : .inactive, selected: selected)
              .frame(width: 22, height: 22)
            Text(tab.label)
              .font(.system(size: 10, weight: .bold))
              .lineLimit(1)
          }
          .foregroundStyle(selected ? Color.ember : Color.inactive)
          .frame(maxWidth: .infinity, minHeight: 52)
          .background {
            if selected, #available(iOS 26.0, *) {
              Capsule()
                .glassEffect(.regular.tint(.white.opacity(0.12)).interactive(), in: Capsule())
                .glassEffectID(tab.id, in: selectionNamespace)
                .glassEffectTransition(.matchedGeometry)
            }
          }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(tab.label)
        .accessibilityAddTraits(selected ? .isSelected : [])
      }
    }
    .padding(6)
    .animation(reduceMotion ? nil : .smooth(duration: 0.32), value: state.screen)
  }
}

private extension Color {
  static let ember = Color(red: 0.64, green: 0.19, blue: 0.16)
  static let inactive = Color(red: 0.53, green: 0.50, blue: 0.47)
}

private struct TempoNavIcon: View {
  enum Kind {
    case home
    case reps
    case reset
    case profile
  }

  let kind: Kind
  let color: Color
  let selected: Bool

  private var stroke: StrokeStyle {
    StrokeStyle(lineWidth: selected ? 2.2 : 1.8, lineCap: .round, lineJoin: .round)
  }

  var body: some View {
    switch kind {
    case .home:
      ZStack {
        housePath.fill(selected ? color : .clear)
        housePath.stroke(color, style: stroke)
        Path { path in
          path.move(to: CGPoint(x: 15, y: 21))
          path.addLine(to: CGPoint(x: 15, y: 13))
          path.addCurve(to: CGPoint(x: 14, y: 12), control1: CGPoint(x: 15, y: 12.45), control2: CGPoint(x: 14.55, y: 12))
          path.addLine(to: CGPoint(x: 10, y: 12))
          path.addCurve(to: CGPoint(x: 9, y: 13), control1: CGPoint(x: 9.45, y: 12), control2: CGPoint(x: 9, y: 12.45))
          path.addLine(to: CGPoint(x: 9, y: 21))
        }
        .stroke(selected ? Color(red: 0.973, green: 0.949, blue: 0.902) : color, style: stroke)
      }
    case .reps:
      Path { path in
        for y in [5.0, 12.0, 19.0] {
          path.move(to: CGPoint(x: 3, y: y))
          path.addLine(to: CGPoint(x: 3.01, y: y))
          path.move(to: CGPoint(x: 8, y: y))
          path.addLine(to: CGPoint(x: 21, y: y))
        }
      }
      .stroke(color, style: stroke)
    case .reset:
      ZStack {
        Path { path in
          path.move(to: CGPoint(x: 2, y: 9.5))
          path.addCurve(to: CGPoint(x: 11.591, y: 5.824), control1: CGPoint(x: 2, y: 6.462), control2: CGPoint(x: 6.294, y: 4.83))
          path.addCurve(to: CGPoint(x: 12.409, y: 5.824), control1: CGPoint(x: 11.817, y: 6.122), control2: CGPoint(x: 12.183, y: 6.122))
          path.addCurve(to: CGPoint(x: 22, y: 9.5), control1: CGPoint(x: 15.706, y: 4.83), control2: CGPoint(x: 22, y: 6.46))
          path.addCurve(to: CGPoint(x: 19, y: 15), control1: CGPoint(x: 22, y: 11.79), control2: CGPoint(x: 20.5, y: 13.5))
          path.addLine(to: CGPoint(x: 13.508, y: 20.313))
          path.addCurve(to: CGPoint(x: 10.508, y: 20.332), control1: CGPoint(x: 12.64, y: 21.153), control2: CGPoint(x: 11.35, y: 21.162))
          path.addLine(to: CGPoint(x: 5, y: 15))
          path.addCurve(to: CGPoint(x: 2, y: 9.5), control1: CGPoint(x: 3.5, y: 13.5), control2: CGPoint(x: 2, y: 11.79))
        }
        .stroke(color, style: stroke)
        Path { path in
          path.move(to: CGPoint(x: 3.22, y: 13))
          path.addLine(to: CGPoint(x: 9.5, y: 13))
          path.addLine(to: CGPoint(x: 10, y: 12))
          path.addLine(to: CGPoint(x: 12, y: 16.5))
          path.addLine(to: CGPoint(x: 14, y: 9.5))
          path.addLine(to: CGPoint(x: 15.5, y: 13))
          path.addLine(to: CGPoint(x: 20.77, y: 13))
        }
        .stroke(color, style: stroke)
      }
    case .profile:
      ZStack {
        Circle()
          .path(in: CGRect(x: 7.6, y: 2.4, width: 8.8, height: 8.8))
          .fill(color)
        Path { path in
          path.addRoundedRect(in: CGRect(x: 5, y: 15, width: 14, height: 5.4), cornerSize: CGSize(width: 1.8, height: 1.8))
        }
        .fill(color)
      }
    }
  }

  private var housePath: Path {
    Path { path in
      path.move(to: CGPoint(x: 15, y: 21))
      path.addLine(to: CGPoint(x: 15, y: 13))
      path.addCurve(to: CGPoint(x: 14, y: 12), control1: CGPoint(x: 15, y: 12.45), control2: CGPoint(x: 14.55, y: 12))
      path.addLine(to: CGPoint(x: 10, y: 12))
      path.addCurve(to: CGPoint(x: 9, y: 13), control1: CGPoint(x: 9.45, y: 12), control2: CGPoint(x: 9, y: 12.45))
      path.addLine(to: CGPoint(x: 9, y: 21))
      path.move(to: CGPoint(x: 3, y: 10))
      path.addCurve(to: CGPoint(x: 3.709, y: 8.472), control1: CGPoint(x: 3, y: 9.415), control2: CGPoint(x: 3.254, y: 8.866))
      path.addLine(to: CGPoint(x: 10.709, y: 2.472))
      path.addCurve(to: CGPoint(x: 13.291, y: 2.472), control1: CGPoint(x: 11.47, y: 1.82), control2: CGPoint(x: 12.53, y: 1.82))
      path.addLine(to: CGPoint(x: 20.291, y: 8.472))
      path.addCurve(to: CGPoint(x: 21, y: 10), control1: CGPoint(x: 20.746, y: 8.866), control2: CGPoint(x: 21, y: 9.415))
      path.addLine(to: CGPoint(x: 21, y: 19))
      path.addCurve(to: CGPoint(x: 19, y: 21), control1: CGPoint(x: 21, y: 20.105), control2: CGPoint(x: 20.105, y: 21))
      path.addLine(to: CGPoint(x: 5, y: 21))
      path.addCurve(to: CGPoint(x: 3, y: 19), control1: CGPoint(x: 3.895, y: 21), control2: CGPoint(x: 3, y: 20.105))
      path.closeSubpath()
    }
  }
}

final class FloatingNavBarView: ExpoView {
  let onSelectTab = EventDispatcher()

  private let state: FloatingNavState
  private let hostingController: UIHostingController<FloatingNavContent>

  required init(appContext: AppContext? = nil) {
    let state = FloatingNavState()
    self.state = state
    self.hostingController = UIHostingController(rootView: FloatingNavContent(state: state))
    super.init(appContext: appContext)

    backgroundColor = .clear
    hostingController.view.backgroundColor = .clear
    hostingController.view.translatesAutoresizingMaskIntoConstraints = false
    addSubview(hostingController.view)
    NSLayoutConstraint.activate([
      hostingController.view.leadingAnchor.constraint(equalTo: leadingAnchor),
      hostingController.view.trailingAnchor.constraint(equalTo: trailingAnchor),
      hostingController.view.topAnchor.constraint(equalTo: topAnchor),
      hostingController.view.bottomAnchor.constraint(equalTo: bottomAnchor),
    ])

    state.onSelect = { [weak self] screen in
      self?.onSelectTab(["screen": screen])
    }
  }

  func update(screen: String) {
    state.screen = screen
  }
}
