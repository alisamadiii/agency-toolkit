import SwiftData
import SwiftUI

/// Lets any screen send the user to a recording.
@Observable
final class AppRouter {
  enum Tab: Hashable { case scripts, recordings }

  var tab: Tab = .scripts
  /// A recording the Recordings tab should open as soon as it can.
  var pendingRecording: Recording?

  func open(_ recording: Recording) {
    pendingRecording = recording
    tab = .recordings
  }
}

struct RootView: View {
  @State private var router = AppRouter()

  var body: some View {
    TabView(selection: $router.tab) {
      ScriptsListView()
        .tabItem { Label("Scripts", systemImage: "text.alignleft") }
        .tag(AppRouter.Tab.scripts)
      RecordingsListView()
        .tabItem { Label("Recordings", systemImage: "film.stack") }
        .tag(AppRouter.Tab.recordings)
    }
    .environment(router)
    #if DEBUG
    .onAppear {
      let open = ProcessInfo.processInfo.environment["PROMPTER_OPEN"] ?? ""
      if ["recordings", "recording", "editor"].contains(where: open.hasPrefix) { router.tab = .recordings }
    }
    #endif
  }
}
