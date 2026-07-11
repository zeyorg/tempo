internal import ExpoModulesCore
import UIKit

class NativeTabBar: Module {
  deinit {}

  func definition() -> ModuleDefinition {
    Name("NativeTabBar")

    View(NativeTabBarView.self) {
      Events("onSelectTab")

      Prop("selectedIndex") { (view, selectedIndex: Int) in
        view.select(index: selectedIndex)
      }
    }
  }
}

final class NativeTabBarView: ExpoView, UITabBarDelegate {
  let onSelectTab = EventDispatcher()

  private let tabBar = UITabBar()
  private lazy var tabItems: [UITabBarItem] = [
    tabItem(title: "Home", image: homeImage(filled: false), selectedImage: homeImage(filled: true), tag: 0),
    tabItem(title: "Reps", symbol: "list.bullet", selectedSymbol: "list.bullet", tag: 1),
    tabItem(title: "Reset", symbol: "heart", selectedSymbol: "heart.fill", tag: 2),
    tabItem(title: "You", symbol: "person", selectedSymbol: "person.fill", tag: 3),
  ]

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)

    backgroundColor = .clear
    tabBar.backgroundColor = .clear
    tabBar.isTranslucent = true
    tabBar.tintColor = UIColor(red: 0.64, green: 0.19, blue: 0.16, alpha: 1)
    tabBar.unselectedItemTintColor = .label
    tabBar.delegate = self
    tabBar.items = tabItems
    tabBar.selectedItem = tabItems[0]
    tabBar.translatesAutoresizingMaskIntoConstraints = false

    addSubview(tabBar)
    NSLayoutConstraint.activate([
      tabBar.leadingAnchor.constraint(equalTo: leadingAnchor),
      tabBar.trailingAnchor.constraint(equalTo: trailingAnchor),
      tabBar.topAnchor.constraint(equalTo: topAnchor),
      tabBar.bottomAnchor.constraint(equalTo: bottomAnchor),
    ])
  }

  deinit {}

  func select(index: Int) {
    guard tabItems.indices.contains(index) else { return }
    tabBar.selectedItem = tabItems[index]
  }

  func tabBar(_ tabBar: UITabBar, didSelect item: UITabBarItem) {
    onSelectTab(["index": item.tag])
  }

  private func tabItem(title: String, symbol: String, selectedSymbol: String, tag: Int) -> UITabBarItem {
    tabItem(
      title: title,
      image: UIImage(systemName: symbol),
      selectedImage: UIImage(systemName: selectedSymbol),
      tag: tag
    )
  }

  private func tabItem(title: String, image: UIImage?, selectedImage: UIImage?, tag: Int) -> UITabBarItem {
    let item = UITabBarItem(title: title, image: image, selectedImage: selectedImage)
    item.tag = tag
    return item
  }

  private func homeImage(filled: Bool) -> UIImage {
    let renderer = UIGraphicsImageRenderer(size: CGSize(width: 24, height: 24))
    return renderer.image { context in
      let path = UIBezierPath()
      path.move(to: CGPoint(x: 4, y: 11))
      path.addLine(to: CGPoint(x: 12, y: 4))
      path.addLine(to: CGPoint(x: 20, y: 11))
      path.addLine(to: CGPoint(x: 20, y: 20))
      path.addLine(to: CGPoint(x: 14, y: 20))
      path.addLine(to: CGPoint(x: 14, y: 14))
      path.addLine(to: CGPoint(x: 10, y: 14))
      path.addLine(to: CGPoint(x: 10, y: 20))
      path.addLine(to: CGPoint(x: 4, y: 20))
      path.close()

      if filled {
        UIColor.black.setFill()
        path.fill()
        context.cgContext.setBlendMode(.clear)
        UIBezierPath(rect: CGRect(x: 10, y: 14, width: 4, height: 6)).fill()
      } else {
        UIColor.black.setStroke()
        path.lineWidth = 1.8
        path.lineCapStyle = .round
        path.lineJoinStyle = .round
        path.stroke()
      }
    }.withRenderingMode(.alwaysTemplate)
  }
}
