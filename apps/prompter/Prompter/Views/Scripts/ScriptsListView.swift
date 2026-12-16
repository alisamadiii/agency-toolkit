import SwiftData
import SwiftUI

struct ScriptsListView: View {
  @Environment(\.modelContext) private var context
  @Query(sort: \Script.updatedAt, order: .reverse) private var scripts: [Script]
  @State private var path = NavigationPath()
  @State private var search = ""
  @State private var pendingDelete: Script?
  @State private var showSettings = false

  private var filtered: [Script] {
    let query = search.trimmingCharacters(in: .whitespaces)
    guard !query.isEmpty else { return scripts }
    return scripts.filter {
      $0.title.localizedCaseInsensitiveContains(query) || $0.body.localizedCaseInsensitiveContains(query)
    }
  }

  var body: some View {
    NavigationStack(path: $path) {
      Group {
        if scripts.isEmpty {
          ContentUnavailableView {
            Label("No Scripts", systemImage: "text.alignleft")
          } description: {
            Text("Write what you want to say, then record yourself while it floats over the camera.")
          } actions: {
            Button("New Script", action: addScript)
              .buttonStyle(.borderedProminent)
          }
        } else {
          List {
            ForEach(filtered) { script in
              NavigationLink(value: script) {
                ScriptRow(script: script)
              }
              .swipeActions(edge: .trailing) {
                Button("Delete", systemImage: "trash", role: .destructive) {
                  pendingDelete = script
                }
              }
            }
          }
          .searchable(text: $search, prompt: "Search scripts")
          .overlay {
            if filtered.isEmpty {
              ContentUnavailableView.search(text: search)
            }
          }
        }
      }
      .navigationTitle("Scripts")
      .navigationDestination(for: Script.self) { script in
        ScriptEditorView(script: script)
      }
      .toolbar {
        ToolbarItem(placement: .topBarLeading) {
          Button("Settings", systemImage: "gearshape") { showSettings = true }
        }
        ToolbarItem(placement: .primaryAction) {
          Button("New Script", systemImage: "plus", action: addScript)
        }
      }
      .sheet(isPresented: $showSettings) {
        SettingsView()
      }
      #if DEBUG
      .onAppear(perform: seedSampleIfAsked)
      #endif
      .confirmationDialog(
        "Delete this script?", isPresented: Binding(get: { pendingDelete != nil }, set: { if !$0 { pendingDelete = nil } }),
        titleVisibility: .visible, presenting: pendingDelete
      ) { script in
        Button("Delete \"\(script.displayTitle)\"", role: .destructive) {
          context.delete(script)
          UINotificationFeedbackGenerator().notificationOccurred(.success)
        }
      } message: { _ in
        Text("Your recordings are kept.")
      }
    }
  }

  #if DEBUG
  /// Simulator convenience: `SIMCTL_CHILD_PROMPTER_SAMPLE=1 xcrun simctl launch …` seeds a script and opens it;
  /// add `SIMCTL_CHILD_PROMPTER_OPEN=recorder` to go straight to the recorder.
  private func seedSampleIfAsked() {
    let env = ProcessInfo.processInfo.environment
    guard env["PROMPTER_SAMPLE"] == "1" else { return }
    let title = "Sample: local business websites"
    let script = scripts.first { $0.title == title } ?? {
      let script = Script(title: title, body: """
        Hello everyone, welcome back to the channel. Today I want to show you how we build websites for local businesses in under seven days.

        First, we pick the business. We look for good reviews and no website at all. Then we design the homepage, write the copy, and launch it on their own domain.

        Second, we add the small things owners forget: a click-to-call button, opening hours, a map, and a review link they can hand out on an NFC card.

        If you want one for your shop, the link is in the description. See you in the next one.
        """)
      context.insert(script)
      return script
    }()
    path.append(script)
  }
  #endif

  private func addScript() {
    UIImpactFeedbackGenerator(style: .light).impactOccurred()
    let script = Script()
    context.insert(script)
    path.append(script)
  }
}

private struct ScriptRow: View {
  let script: Script

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text(script.displayTitle)
        .font(.headline)
        .lineLimit(1)
      if !script.preview.isEmpty {
        Text(script.preview)
          .font(.subheadline)
          .foregroundStyle(.secondary)
          .lineLimit(2)
      }
      HStack(spacing: 6) {
        Text("\(script.wordCount) words")
        Text("·")
        Text(script.updatedAt, format: .relative(presentation: .named))
      }
      .font(.caption)
      .foregroundStyle(.tertiary)
    }
    .padding(.vertical, 2)
  }
}
