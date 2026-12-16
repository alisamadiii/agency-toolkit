import SwiftData
import SwiftUI

struct RecordingsListView: View {
  @Environment(\.modelContext) private var context
  @Environment(AppRouter.self) private var router
  @Query(sort: \Recording.createdAt, order: .reverse) private var recordings: [Recording]
  @State private var path = NavigationPath()
  @State private var pendingDelete: Recording?
  @State private var flow = ExportFlow()

  private let columns = [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)]

  var body: some View {
    NavigationStack(path: $path) {
      Group {
        if recordings.isEmpty {
          ContentUnavailableView {
            Label("No Recordings", systemImage: "film.stack")
          } description: {
            Text("Record a script and it shows up here. Nothing goes to Photos until you send it.")
          } actions: {
            Button("Go to Scripts") { router.tab = .scripts }
              .buttonStyle(.borderedProminent)
          }
        } else {
          ScrollView {
            LazyVGrid(columns: columns, spacing: 16) {
              ForEach(recordings) { recording in
                NavigationLink(value: recording) {
                  RecordingCard(recording: recording)
                }
                .buttonStyle(.plain)
                .contextMenu {
                  Button("Save to Photos", systemImage: "square.and.arrow.down") { flow.run(.photos, recording: recording) }
                  Button("Share", systemImage: "square.and.arrow.up") { flow.run(.share, recording: recording) }
                  Button("Duplicate", systemImage: "plus.square.on.square") { duplicate(recording) }
                  Divider()
                  Button("Delete", systemImage: "trash", role: .destructive) { pendingDelete = recording }
                }
              }
            }
            .padding(16)
          }
          .background(Color(.systemGroupedBackground))
        }
      }
      .navigationTitle("Recordings")
      .navigationDestination(for: Recording.self) { recording in
        RecordingDetailView(recording: recording)
      }
      .confirmationDialog(
        "Delete this recording?", isPresented: Binding(get: { pendingDelete != nil }, set: { if !$0 { pendingDelete = nil } }),
        titleVisibility: .visible, presenting: pendingDelete
      ) { recording in
        Button("Delete Recording", role: .destructive) { delete(recording) }
      } message: { recording in
        Text(recording.savedToPhotosAt == nil
          ? "It is not in Photos, so this removes the only copy."
          : "The copy you saved to Photos stays there.")
      }
      .exportFlow(flow)
      .onChange(of: router.pendingRecording, initial: true) { _, recording in
        guard let recording else { return }
        router.pendingRecording = nil
        path = NavigationPath([recording])
      }
      #if DEBUG
      .task { await seedSampleIfAsked() }
      #endif
    }
  }

  private func delete(_ recording: Recording) {
    RecordingStore.delete(recording.id)
    context.delete(recording)
    UINotificationFeedbackGenerator().notificationOccurred(.success)
  }

  private func duplicate(_ recording: Recording) {
    let copy = Recording(duration: recording.duration, scriptTitle: recording.scriptTitle)
    do {
      try RecordingStore.duplicate(recording.id, to: copy.id)
      copy.editData = recording.editData
      context.insert(copy)
      UIImpactFeedbackGenerator(style: .light).impactOccurred()
    } catch {
      flow.errorMessage = error.localizedDescription
    }
  }

  #if DEBUG
  /// Simulator convenience: `SIMCTL_CHILD_PROMPTER_OPEN=recordings|recording|editor` makes a sample clip,
  /// since the simulator can't record one, and opens that screen.
  private func seedSampleIfAsked() async {
    let open = ProcessInfo.processInfo.environment["PROMPTER_OPEN"] ?? ""
    guard ["recordings", "recording", "editor"].contains(open) else { return }
    let title = "Sample clip"
    var sample = recordings.first { $0.scriptTitle == title && RecordingStore.exists($0.id) }
    if sample == nil {
      let recording = Recording(duration: SampleClip.duration, scriptTitle: title)
      guard (try? await SampleClip.write(to: RecordingStore.movieURL(for: recording.id))) != nil else { return }
      context.insert(recording)
      sample = recording
    }
    if open != "recordings", let sample, path.isEmpty { path.append(sample) }
  }
  #endif
}

private struct RecordingCard: View {
  let recording: Recording
  @State private var thumbnail: UIImage?

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Color(.secondarySystemGroupedBackground)
        .aspectRatio(3.0 / 4.0, contentMode: .fit)
        .overlay {
          if let thumbnail {
            Image(uiImage: thumbnail)
              .resizable()
              .scaledToFill()
          } else {
            Image(systemName: "film")
              .font(.title)
              .foregroundStyle(.tertiary)
          }
        }
        .overlay(alignment: .bottomTrailing) {
          Text(recording.playingDuration.clock)
            .font(.caption.weight(.semibold).monospacedDigit())
            .foregroundStyle(.white)
            .padding(.horizontal, 7)
            .padding(.vertical, 3)
            .background(.black.opacity(0.6), in: Capsule())
            .padding(8)
        }
        .overlay(alignment: .topTrailing) {
          HStack(spacing: 4) {
            if recording.isEdited { badge("scissors") }
            if recording.savedToPhotosAt != nil { badge("photo.fill") }
          }
          .padding(8)
        }
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        .shadow(color: .black.opacity(0.08), radius: 6, y: 3)

      Text(recording.displayTitle)
        .font(.subheadline.weight(.semibold))
        .lineLimit(1)
      Text(recording.createdAt, format: .dateTime.day().month().hour().minute())
        .font(.caption)
        .foregroundStyle(.secondary)
    }
    .contentShape(Rectangle())
    .task(id: recording.id) {
      thumbnail = await RecordingStore.thumbnail(for: recording.id)
    }
  }

  private func badge(_ symbol: String) -> some View {
    Image(systemName: symbol)
      .font(.caption2.weight(.bold))
      .foregroundStyle(.white)
      .padding(6)
      .background(.black.opacity(0.6), in: Circle())
  }
}
