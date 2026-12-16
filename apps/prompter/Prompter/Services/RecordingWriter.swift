@preconcurrency import AVFoundation

nonisolated enum RecordingError: LocalizedError {
  case notStarted
  case writerFailed(String)

  var errorDescription: String? {
    switch self {
    case .notStarted: "No video frames arrived, so nothing was recorded."
    case .writerFailed(let message): "Recording failed: \(message)"
    }
  }
}

/// Writes capture sample buffers into a .mov. Every method runs on the capture data queue.
nonisolated final class RecordingWriter: @unchecked Sendable {
  let url: URL
  private let writer: AVAssetWriter
  private let videoInput: AVAssetWriterInput
  private let audioInput: AVAssetWriterInput?
  private var sessionStarted = false
  private(set) var failure: Error?

  init(url: URL, videoSettings: [String: Any], audioSettings: [String: Any]?) throws {
    self.url = url
    writer = try AVAssetWriter(outputURL: url, fileType: .mov)

    videoInput = AVAssetWriterInput(mediaType: .video, outputSettings: videoSettings)
    videoInput.expectsMediaDataInRealTime = true
    guard writer.canAdd(videoInput) else { throw RecordingError.writerFailed("Video settings not accepted.") }
    writer.add(videoInput)

    if let audioSettings {
      let input = AVAssetWriterInput(mediaType: .audio, outputSettings: audioSettings)
      input.expectsMediaDataInRealTime = true
      if writer.canAdd(input) {
        writer.add(input)
        audioInput = input
      } else {
        audioInput = nil
      }
    } else {
      audioInput = nil
    }
  }

  func append(video buffer: CMSampleBuffer) {
    guard failure == nil else { return }
    if !sessionStarted {
      // Start on the first video frame so the clip never opens with black frames or leading audio.
      guard writer.startWriting() else {
        failure = writer.error ?? RecordingError.writerFailed("Could not start writing.")
        return
      }
      writer.startSession(atSourceTime: CMSampleBufferGetPresentationTimeStamp(buffer))
      sessionStarted = true
    }
    if videoInput.isReadyForMoreMediaData {
      videoInput.append(buffer)
    }
    if writer.status == .failed { failure = writer.error }
  }

  func append(audio buffer: CMSampleBuffer) {
    guard sessionStarted, failure == nil, let audioInput, audioInput.isReadyForMoreMediaData else { return }
    audioInput.append(buffer)
  }

  func finish(completion: @escaping @Sendable (Result<URL, Error>) -> Void) {
    if let failure {
      writer.cancelWriting()
      completion(.failure(failure))
      return
    }
    guard sessionStarted else {
      writer.cancelWriting()
      completion(.failure(RecordingError.notStarted))
      return
    }
    videoInput.markAsFinished()
    audioInput?.markAsFinished()
    let url = url
    writer.finishWriting { [self] in
      if writer.status == .completed {
        completion(.success(url))
      } else {
        completion(.failure(writer.error ?? RecordingError.writerFailed("Unknown error.")))
      }
    }
  }
}
