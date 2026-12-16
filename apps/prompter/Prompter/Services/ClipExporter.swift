@preconcurrency import AVFoundation

/// Renders an edited video to a file.
nonisolated enum ClipExporter {
  /// Writes the clip into the temp folder and returns where. `progress` gets 0...1.
  @concurrent
  static func export(_ clip: ComposedClip, progress: @escaping @Sendable (Double) -> Void) async throws -> URL {
    let url = FileManager.default.temporaryDirectory
      .appendingPathComponent("Prompter-\(UUID().uuidString.prefix(8))")
      .appendingPathExtension("mp4")
    let presets = [AVAssetExportPresetHEVCHighestQuality, AVAssetExportPresetHighestQuality]
    var available: AVAssetExportSession?
    for preset in presets {
      if let candidate = AVAssetExportSession(asset: clip.composition, presetName: preset),
        candidate.supportedFileTypes.contains(.mp4)
      {
        available = candidate
        break
      }
    }
    guard let found = available else { throw MediaError.exportFailed("No export format is available.") }
    // Only this function touches the session; the progress watcher and the cancel handler just read it.
    nonisolated(unsafe) let session = found
    session.audioMix = clip.audioMix
    session.videoComposition = clip.videoComposition
    session.audioTimePitchAlgorithm = .spectral
    session.shouldOptimizeForNetworkUse = true

    let watcher = Task {
      while !Task.isCancelled {
        progress(Double(session.progress))
        try? await Task.sleep(for: .milliseconds(150))
      }
    }
    defer { watcher.cancel() }

    try await withTaskCancellationHandler {
      if #available(iOS 18, *) {
        try await session.export(to: url, as: .mp4)
      } else {
        session.outputURL = url
        session.outputFileType = .mp4
        await session.export()
        if session.status != .completed {
          throw session.error ?? MediaError.exportFailed("Unknown error.")
        }
      }
    } onCancel: {
      session.cancelExport()
    }
    progress(1)
    return url
  }
}
