import SwiftData
import SwiftUI

@main
struct PrompterApp: App {
  var body: some Scene {
    WindowGroup {
      RootView()
    }
    .modelContainer(for: [Script.self, Recording.self])
  }
}
