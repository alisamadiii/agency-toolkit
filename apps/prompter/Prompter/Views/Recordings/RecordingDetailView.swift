import SwiftData
import SwiftUI

/// One recording: watch it, send it to Photos, share it, or open the editor.
struct RecordingDetailView: View {
  @Environment(\.modelContext) private var context
  @Environment(\.dismiss) private var dismiss
  let recording: Recording

  @State private var model: EditorModel?
  @State private var flow = ExportFlow()
  @State private var showEditor = false
  @State private var confirmDelete = false
  @State private var scrubValue: Double?

  var body: some View {
    VStack(spacing: 14) {
      if let model {
        if let error = model.loadError {
          ContentUnavailableView("Can't Play This Recording", systemImage: "exclamationmark.triangle", description: Text(error))
        } else {
          EditorPreview(model: model)
            .overlay {
              if model.isLoading { ProgressView() }
            }
            .padding(.horizontal, 16)
          transport(model)
          actions
        }
      } else {
        ProgressView()
          .frame(maxHeight: .infinity)
      }
    }
    .padding(.bottom, 12)
    .background(Color(.systemGroupedBackground))
    .navigationTitle(recording.displayTitle)
    .navigationBarTitleDisplayMode(.inline)
    .toolbar(.hidden, for: .tabBar)
    .toolbar {
      ToolbarItem(placement: .primaryAction) {
        Menu("More", systemImage: "ellipsis.circle") {
          Section(info) {
            Button("Delete Recording", systemImage: "trash", role: .destructive) { confirmDelete = true }
          }
        }
      }
    }
    .task {
      guard model == nil else { return }
      let model = EditorModel(recordingID: recording.id, project: recording.project)
      model.onChange = { [recording] project in recording.project = project }
      self.model = model
      await model.load()
      #if DEBUG
      if ProcessInfo.processInfo.environment["PROMPTER_OPEN"] == "editor" { showEditor = true }
      #endif
    }
    .onDisappear {
      if !showEditor { model?.pause() }
    }
    .fullScreenCover(isPresented: $showEditor) {
      if let model {
        EditorView(model: model, recording: recording)
      }
    }
    .confirmationDialog("Delete this recording?", isPresented: $confirmDelete, titleVisibility: .visible) {
      Button("Delete Recording", role: .destructive) {
        model?.close()
        RecordingStore.delete(recording.id)
        context.delete(recording)
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        dismiss()
      }
    } message: {
      Text(recording.savedToPhotosAt == nil
        ? "It is not in Photos, so this removes the only copy."
        : "The copy you saved to Photos stays there.")
    }
    .exportFlow(flow)
  }

  private var info: String {
    let size = ByteCountFormatter.string(fromByteCount: RecordingStore.fileSize(of: recording.id), countStyle: .file)
    let date = recording.createdAt.formatted(date: .abbreviated, time: .shortened)
    return "\(date) · \(size)"
  }

  private func transport(_ model: EditorModel) -> some View {
    HStack(spacing: 12) {
      Button {
        model.togglePlay()
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
      } label: {
        Image(systemName: model.isPlaying ? "pause.fill" : "play.fill")
          .font(.title3)
          .contentTransition(.symbolEffect(.replace))
          .frame(width: 36, height: 36)
      }
      Text((scrubValue ?? model.time).clock)
        .font(.footnote.monospacedDigit())
        .foregroundStyle(.secondary)
      Slider(
        value: Binding(
          get: { scrubValue ?? model.time },
          set: { value in
            scrubValue = value
            model.seek(to: value)
          }
        ),
        in: 0...max(model.duration, 0.1)
      ) { editing in
        if editing {
          model.beginScrub()
        } else {
          scrubValue = nil
          model.endScrub(resume: true)
        }
      }
      Text(model.duration.clock)
        .font(.footnote.monospacedDigit())
        .foregroundStyle(.secondary)
    }
    .padding(.horizontal, 16)
  }

  private var actions: some View {
    VStack(spacing: 10) {
      Button {
        model?.pause()
        flow.run(.photos, recording: recording)
      } label: {
        Label(recording.savedToPhotosAt == nil ? "Save to Photos" : "Save to Photos Again", systemImage: "square.and.arrow.down")
          .font(.headline)
          .frame(maxWidth: .infinity)
          .padding(.vertical, 6)
      }
      .buttonStyle(.borderedProminent)

      HStack(spacing: 10) {
        Button {
          model?.pause()
          UIImpactFeedbackGenerator(style: .light).impactOccurred()
          showEditor = true
        } label: {
          Label("Edit", systemImage: "scissors")
            .frame(maxWidth: .infinity)
            .padding(.vertical, 4)
        }
        Button {
          model?.pause()
          flow.run(.share, recording: recording)
        } label: {
          Label("Share", systemImage: "square.and.arrow.up")
            .frame(maxWidth: .infinity)
            .padding(.vertical, 4)
        }
      }
      .buttonStyle(.bordered)
      .font(.subheadline.weight(.semibold))
    }
    .disabled(flow.isBusy || model?.loadError != nil)
    .padding(.horizontal, 16)
  }
}
