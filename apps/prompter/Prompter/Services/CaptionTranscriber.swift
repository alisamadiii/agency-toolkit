@preconcurrency import AVFoundation
import Speech

nonisolated enum CaptionError: LocalizedError {
  case unavailable
  case unsupportedLanguage(String)
  case noSound

  var errorDescription: String? {
    switch self {
    case .unavailable: "This iPhone can't turn speech into text on its own."
    case .unsupportedLanguage(let name): "Captions aren't available in \(name) yet. Pick another language in Settings."
    case .noSound: "This recording has no sound."
    }
  }
}

/// Writes captions from the voice in a recording, on the phone.
@available(iOS 26, *)
nonisolated enum CaptionTranscriber {
  /// `status` gets a short line to show while working.
  @concurrent
  static func transcribe(movie: URL, locale: Locale, status: @escaping @Sendable (String) -> Void) async throws -> [EditProject.CaptionLine] {
    guard SpeechTranscriber.isAvailable else { throw CaptionError.unavailable }
    guard let supported = await SpeechTranscriber.supportedLocale(equivalentTo: locale) else {
      throw CaptionError.unsupportedLanguage(Locale.current.localizedString(forIdentifier: locale.identifier) ?? locale.identifier)
    }
    let transcriber = SpeechTranscriber(
      locale: supported, transcriptionOptions: [], reportingOptions: [], attributeOptions: [.audioTimeRange]
    )
    if let request = try await AssetInventory.assetInstallationRequest(supporting: [transcriber]) {
      status("Downloading the language, one time only…")
      try await request.downloadAndInstall()
    }

    status("Listening to your recording…")
    let sound = try await extractAudio(from: movie)
    defer { try? FileManager.default.removeItem(at: sound) }
    let file = try AVAudioFile(forReading: sound)
    let analyzer = SpeechAnalyzer(modules: [transcriber])

    async let heard: [(text: String, span: TimeSpan?)] = {
      var tokens: [(text: String, span: TimeSpan?)] = []
      for try await result in transcriber.results {
        for run in result.text.runs {
          let text = String(result.text[run.range].characters)
          let span = run.audioTimeRange.map { TimeSpan(start: $0.start.seconds, end: $0.end.seconds) }
          tokens.append((text: text, span: span))
        }
        // Results are separate stretches of speech.
        tokens.append((text: " ", span: nil))
      }
      return tokens
    }()

    if let last = try await analyzer.analyzeSequence(from: file) {
      try await analyzer.finalizeAndFinish(through: last)
    } else {
      await analyzer.cancelAndFinishNow()
    }
    let tokens = try await heard
    try Task.checkCancellation()
    return CaptionGrouping.lines(from: CaptionGrouping.words(fromTokens: tokens))
  }

  private static func extractAudio(from movie: URL) async throws -> URL {
    let asset = AVURLAsset(url: movie)
    guard try await !asset.loadTracks(withMediaType: .audio).isEmpty,
      let session = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetAppleM4A)
    else { throw CaptionError.noSound }
    let url = FileManager.default.temporaryDirectory.appendingPathComponent("Prompter-voice-\(UUID().uuidString.prefix(8)).m4a")
    try await session.export(to: url, as: .m4a)
    return url
  }
}
