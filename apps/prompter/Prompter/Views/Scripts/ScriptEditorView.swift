import SwiftUI

struct ScriptEditorView: View {
  @Bindable var script: Script
  @AppStorage(PrompterSettings.autoWPMKey) private var wpm = PrompterSettings.defaultAutoWPM
  @FocusState private var focus: Field?
  @State private var showRecorder = false

  private enum Field { case title, body }

  var body: some View {
    VStack(spacing: 0) {
      TextField("Title", text: $script.title)
        .font(.title2.weight(.semibold))
        .focused($focus, equals: .title)
        .submitLabel(.next)
        .onSubmit { focus = .body }
        .padding(.horizontal, 20)
        .padding(.top, 8)
        .padding(.bottom, 4)

      TextEditor(text: $script.body)
        .font(.body)
        .focused($focus, equals: .body)
        .scrollContentBackground(.hidden)
        .padding(.horizontal, 16)
        .overlay(alignment: .topLeading) {
          if script.body.isEmpty {
            Text("Your script. Write it in paragraphs; every line break starts a new one.")
              .foregroundStyle(.tertiary)
              .padding(.horizontal, 21)
              .padding(.top, 8)
              .allowsHitTesting(false)
          }
        }
    }
    .navigationTitle(script.displayTitle)
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItemGroup(placement: .keyboard) {
        Text(footer)
          .font(.footnote)
          .foregroundStyle(.secondary)
        Spacer()
        Button("Done") { focus = nil }
      }
    }
    .safeAreaInset(edge: .bottom) {
      VStack(spacing: 8) {
        Text(footer)
          .font(.footnote)
          .foregroundStyle(.secondary)
        Button {
          UIImpactFeedbackGenerator(style: .medium).impactOccurred()
          focus = nil
          showRecorder = true
        } label: {
          Label("Record", systemImage: "record.circle")
            .font(.headline)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 6)
        }
        .buttonStyle(.borderedProminent)
        .tint(.red)
      }
      .padding(.horizontal, 20)
      .padding(.vertical, 12)
      .background(.bar)
    }
    .onChange(of: script.title) { script.updatedAt = .now }
    .onChange(of: script.body) { script.updatedAt = .now }
    .onAppear {
      if script.body.isEmpty { focus = script.title.isEmpty ? .title : .body }
      #if DEBUG
      if ProcessInfo.processInfo.environment["PROMPTER_OPEN"] == "recorder" { showRecorder = true }
      #endif
    }
    .fullScreenCover(isPresented: $showRecorder) {
      RecorderView(script: script)
    }
  }

  private var footer: String {
    let seconds = script.estimatedSeconds(wpm: wpm)
    let duration = seconds < 60 ? "\(seconds) s" : String(format: "%d:%02d", seconds / 60, seconds % 60)
    return "\(script.wordCount) words · about \(duration) at \(wpm) wpm"
  }
}
