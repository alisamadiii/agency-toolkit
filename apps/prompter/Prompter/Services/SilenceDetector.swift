@preconcurrency import AVFoundation

/// Finds the stretches where nobody is talking.
nonisolated enum SilenceDetector {
  /// Length of one loudness sample.
  static let window = 0.05
  static let defaultPadding = 0.15

  /// Loudness of the movie's sound in decibels, one value per `window`. Empty when there is no sound.
  @concurrent
  static func levels(of url: URL) async throws -> [Float] {
    let asset = AVURLAsset(url: url)
    guard let track = try await asset.loadTracks(withMediaType: .audio).first else { return [] }
    let reader = try AVAssetReader(asset: asset)
    let sampleRate = 16_000.0
    let output = AVAssetReaderAudioMixOutput(audioTracks: [track], audioSettings: [
      AVFormatIDKey: kAudioFormatLinearPCM,
      AVSampleRateKey: sampleRate,
      AVNumberOfChannelsKey: 1,
      AVLinearPCMBitDepthKey: 16,
      AVLinearPCMIsFloatKey: false,
      AVLinearPCMIsBigEndianKey: false,
      AVLinearPCMIsNonInterleaved: false,
    ])
    guard reader.canAdd(output) else { return [] }
    reader.add(output)
    guard reader.startReading() else { throw reader.error ?? CocoaError(.fileReadUnknown) }

    let perWindow = Int(sampleRate * window)
    var levels: [Float] = []
    var sum = 0.0
    var count = 0
    var samples: [Int16] = []
    while let buffer = output.copyNextSampleBuffer() {
      if Task.isCancelled { reader.cancelReading(); break }
      guard let block = CMSampleBufferGetDataBuffer(buffer) else { continue }
      let length = CMBlockBufferGetDataLength(block)
      samples = [Int16](repeating: 0, count: length / 2)
      let status = samples.withUnsafeMutableBytes { bytes in
        CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: length, destination: bytes.baseAddress!)
      }
      guard status == kCMBlockBufferNoErr else { continue }
      for sample in samples {
        let value = Double(sample) / 32768
        sum += value * value
        count += 1
        if count == perWindow {
          levels.append(decibels(rms: (sum / Double(count)).squareRoot()))
          sum = 0
          count = 0
        }
      }
    }
    if count > perWindow / 2 {
      levels.append(decibels(rms: (sum / Double(count)).squareRoot()))
    }
    return levels
  }

  static func decibels(rms: Double) -> Float {
    Float(max(-80, 20 * log10(max(rms, 1e-9))))
  }

  /// The loudness that separates talking from background in this recording. Nil when it is all one or the other.
  static func threshold(for levels: [Float]) -> Float? {
    guard levels.count > 4 else { return nil }
    let sorted = levels.sorted()
    let floor = sorted[Int(Double(sorted.count - 1) * 0.1)]
    let loud = sorted[Int(Double(sorted.count - 1) * 0.95)]
    guard loud - floor >= 10 else { return nil }
    return floor + max(6, (loud - floor) * 0.3)
  }

  /// Pauses of at least `minPause` seconds, each shortened by `padding` on both sides so words are not clipped.
  static func silences(levels: [Float], window: Double = window, minPause: Double, padding: Double = defaultPadding) -> [TimeSpan] {
    guard let threshold = threshold(for: levels) else { return [] }
    var quiet = levels.map { $0 < threshold }

    // A single loud blip inside a pause (a click, a breath) is still a pause.
    if quiet.count > 2 {
      for index in 1..<(quiet.count - 1) where !quiet[index] && quiet[index - 1] && quiet[index + 1] {
        quiet[index] = true
      }
    }

    var spans: [TimeSpan] = []
    var runStart: Int?
    for index in 0...quiet.count {
      let isQuiet = index < quiet.count && quiet[index]
      if isQuiet {
        if runStart == nil { runStart = index }
      } else if let start = runStart {
        runStart = nil
        let raw = TimeSpan(start: Double(start) * window, end: Double(index) * window)
        guard raw.duration >= minPause - 1e-9 else { continue }
        // Dead air at the very start or end goes completely.
        let cut = TimeSpan(
          start: start == 0 ? 0 : raw.start + padding,
          end: index == quiet.count ? raw.end : raw.end - padding
        )
        if cut.duration >= 0.1 - 1e-9 { spans.append(cut) }
      }
    }
    return spans
  }

  /// Levels as 0...1 for drawing a waveform.
  static func normalized(_ levels: [Float]) -> [Float] {
    levels.map { min(max(($0 + 60) / 60, 0), 1) }
  }
}
