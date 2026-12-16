import SwiftUI

/// Sends a recording out of the app, to Photos or the share sheet, rendering the edit first when there is one.
@Observable
final class ExportFlow {
  enum Purpose { case photos, share }

  enum Stage: Identifiable {
    case rendering
    case share(RecordingExporter.Output)

    var id: String {
      switch self {
      case .rendering: "rendering"
      case .share(let output): output.url.path
      }
    }
  }

  var stage: Stage?
  private(set) var progress: Double = 0
  private(set) var savedCount = 0
  private(set) var isBusy = false
  var errorMessage: String?
  var photosDenied = false

  @ObservationIgnored private var task: Task<Void, Never>?

  func run(_ purpose: Purpose, recording: Recording) {
    guard !isBusy else { return }
    let project = recording.project
    let id = recording.id
    isBusy = true
    progress = 0
    // The original goes out as it is, with nothing to wait for.
    if !project.isUntouched { stage = .rendering }
    task = Task { [weak self] in
      do {
        let output = try await RecordingExporter.render(id: id, project: project) { value in
          Task { @MainActor in self?.progress = value }
        }
        guard let self else { return }
        try Task.checkCancellation()
        switch purpose {
        case .photos:
          try await PhotoSaver.save(output.url, deleteAfter: output.isTemporary)
          recording.savedToPhotosAt = .now
          stage = nil
          savedCount += 1
        case .share:
          stage = .share(output)
        }
      } catch is CancellationError {
        self?.stage = nil
      } catch PhotoSaveError.denied {
        self?.stage = nil
        self?.photosDenied = true
      } catch {
        self?.stage = nil
        // A cancelled export reports its own error; that is not a failure.
        if !Task.isCancelled { self?.errorMessage = error.localizedDescription }
      }
      self?.isBusy = false
    }
  }

  func cancel() {
    task?.cancel()
    stage = nil
  }

  func finishedSharing(_ output: RecordingExporter.Output) {
    if output.isTemporary { try? FileManager.default.removeItem(at: output.url) }
  }
}

extension View {
  /// The progress sheet, share sheet, alerts and the "Saved to Photos" toast for an `ExportFlow`.
  func exportFlow(_ flow: ExportFlow) -> some View {
    modifier(ExportFlowModifier(flow: flow))
  }
}

private struct ExportFlowModifier: ViewModifier {
  @Bindable var flow: ExportFlow
  @State private var showToast = false

  func body(content: Content) -> some View {
    content
      .sheet(item: $flow.stage) { stage in
        switch stage {
        case .rendering:
          ExportProgressSheet(flow: flow)
        case .share(let output):
          ShareSheet(url: output.url) { flow.finishedSharing(output) }
            .presentationDetents([.medium, .large])
        }
      }
      .alert("Couldn't make the video", isPresented: Binding(get: { flow.errorMessage != nil }, set: { if !$0 { flow.errorMessage = nil } })) {
        Button("OK", role: .cancel) {}
      } message: {
        Text(flow.errorMessage ?? "")
      }
      .alert("Photos access is off", isPresented: $flow.photosDenied) {
        Button("Open Settings") { PermissionService.openSettings() }
        Button("Cancel", role: .cancel) {}
      } message: {
        Text("Allow Prompter to add to your Photos library in Settings, or use Share instead.")
      }
      .overlay(alignment: .top) {
        if showToast {
          Label("Saved to Photos", systemImage: "checkmark.circle.fill")
            .font(.subheadline.weight(.semibold))
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
            .background(.ultraThinMaterial, in: Capsule())
            .padding(.top, 8)
            .transition(.move(edge: .top).combined(with: .opacity))
        }
      }
      .sensoryFeedback(.success, trigger: flow.savedCount)
      .onChange(of: flow.savedCount) { _, _ in
        withAnimation(.spring(duration: 0.4)) { showToast = true }
        Task {
          try? await Task.sleep(for: .seconds(2.2))
          withAnimation(.easeOut(duration: 0.3)) { showToast = false }
        }
      }
  }
}

private struct ExportProgressSheet: View {
  var flow: ExportFlow

  var body: some View {
    VStack(spacing: 18) {
      Text("Making your video")
        .font(.headline)
      ProgressView(value: flow.progress)
        .animation(.easeOut(duration: 0.2), value: flow.progress)
      Text("\(Int(flow.progress * 100))%")
        .font(.subheadline.monospacedDigit())
        .foregroundStyle(.secondary)
        .contentTransition(.numericText())
      Button("Cancel", role: .cancel) { flow.cancel() }
        .buttonStyle(.bordered)
    }
    .padding(28)
    .presentationDetents([.height(230)])
    .interactiveDismissDisabled()
  }
}

struct ShareSheet: UIViewControllerRepresentable {
  let url: URL
  var onDone: () -> Void = {}

  func makeUIViewController(context: Context) -> UIActivityViewController {
    let controller = UIActivityViewController(activityItems: [url], applicationActivities: nil)
    controller.completionWithItemsHandler = { _, _, _, _ in onDone() }
    return controller
  }

  func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}
