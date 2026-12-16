@preconcurrency import AVFoundation
import os

nonisolated enum CaptureEvent: Sendable {
  case interrupted
  case interruptionEnded
  case runtimeError(String)
}

nonisolated enum CaptureError: LocalizedError {
  case noCamera
  case cannotAddInput
  case cannotAddOutput
  case alreadyRecording
  case notRecording
  case noVideoSettings

  var errorDescription: String? {
    switch self {
    case .noCamera: "No camera is available on this device."
    case .cannotAddInput: "The camera could not be added to the capture session."
    case .cannotAddOutput: "The video output could not be added to the capture session."
    case .alreadyRecording: "Already recording."
    case .notRecording: "Not recording."
    case .noVideoSettings: "The camera gave no recording settings."
    }
  }
}

/// Owns the AVCaptureSession. Configuration runs on `sessionQueue`, sample buffers on `dataQueue`.
/// Data outputs + AVAssetWriter rather than AVCaptureMovieFileOutput, so recording can start and stop
/// without touching the running session.
nonisolated final class CaptureService: @unchecked Sendable {
  let session = AVCaptureSession()
  let router: SampleBufferRouter
  let events: AsyncStream<CaptureEvent>

  private let sessionQueue = DispatchQueue(label: "com.alisamadi.prompter.capture.session")
  private let dataQueue = DispatchQueue(label: "com.alisamadi.prompter.capture.data")
  private let videoOutput = AVCaptureVideoDataOutput()
  private let audioOutput = AVCaptureAudioDataOutput()
  private var videoInput: AVCaptureDeviceInput?
  private var audioInput: AVCaptureDeviceInput?
  private var observers: [NSObjectProtocol] = []
  private let eventContinuation: AsyncStream<CaptureEvent>.Continuation
  private let recording = OSAllocatedUnfairLock(initialState: false)

  var isRecording: Bool { recording.withLock { $0 } }

  init() {
    router = SampleBufferRouter()
    var continuation: AsyncStream<CaptureEvent>.Continuation!
    events = AsyncStream { continuation = $0 }
    eventContinuation = continuation
    observeNotifications()
  }

  deinit {
    observers.forEach(NotificationCenter.default.removeObserver)
    eventContinuation.finish()
  }

  // MARK: Session

  func configure(position: AVCaptureDevice.Position) async throws {
    try await onSessionQueue { [self] in
      session.beginConfiguration()
      defer { session.commitConfiguration() }

      if session.canSetSessionPreset(.hd1920x1080) {
        session.sessionPreset = .hd1920x1080
      }

      guard let camera = Self.camera(at: position) else { throw CaptureError.noCamera }
      let input = try AVCaptureDeviceInput(device: camera)
      guard session.canAddInput(input) else { throw CaptureError.cannotAddInput }
      session.addInput(input)
      videoInput = input

      if let mic = AVCaptureDevice.default(for: .audio),
        let micInput = try? AVCaptureDeviceInput(device: mic),
        session.canAddInput(micInput)
      {
        session.addInput(micInput)
        audioInput = micInput
      }

      videoOutput.alwaysDiscardsLateVideoFrames = true
      videoOutput.videoSettings = [
        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange,
      ]
      videoOutput.setSampleBufferDelegate(router, queue: dataQueue)
      guard session.canAddOutput(videoOutput) else { throw CaptureError.cannotAddOutput }
      session.addOutput(videoOutput)

      audioOutput.setSampleBufferDelegate(router, queue: dataQueue)
      if session.canAddOutput(audioOutput) {
        session.addOutput(audioOutput)
      }

      applyVideoSettings(camera: camera)
    }
  }

  func start() async {
    await onSessionQueue { [self] in
      if !session.isRunning { session.startRunning() }
    }
  }

  func stop() async {
    await onSessionQueue { [self] in
      if session.isRunning { session.stopRunning() }
    }
  }

  /// Swaps front/back. Not allowed while recording.
  func switchCamera() async throws -> AVCaptureDevice.Position {
    guard !isRecording else { throw CaptureError.alreadyRecording }
    return try await onSessionQueue { [self] in
      let current = videoInput?.device.position ?? .back
      let next: AVCaptureDevice.Position = current == .back ? .front : .back
      guard let camera = Self.camera(at: next) else { throw CaptureError.noCamera }
      let input = try AVCaptureDeviceInput(device: camera)

      session.beginConfiguration()
      defer { session.commitConfiguration() }
      if let videoInput { session.removeInput(videoInput) }
      guard session.canAddInput(input) else {
        if let videoInput { session.addInput(videoInput) }
        throw CaptureError.cannotAddInput
      }
      session.addInput(input)
      videoInput = input
      applyVideoSettings(camera: camera)
      return next
    }
  }

  // MARK: Recording

  func startRecording() async throws {
    guard !isRecording else { throw CaptureError.alreadyRecording }
    let url = FileManager.default.temporaryDirectory
      .appendingPathComponent("Prompter-\(UUID().uuidString)")
      .appendingPathExtension("mov")
    try await onDataQueue { [self] in
      let videoSettings = videoOutput.recommendedVideoSettings(forVideoCodecType: .hevc, assetWriterOutputFileType: .mov)
        ?? videoOutput.recommendedVideoSettingsForAssetWriter(writingTo: .mov)
      guard let videoSettings else { throw CaptureError.noVideoSettings }
      let audioSettings = audioOutput.recommendedAudioSettingsForAssetWriter(writingTo: .mov)
      let writer = try RecordingWriter(url: url, videoSettings: videoSettings, audioSettings: audioSettings)
      router.writer = writer
      recording.withLock { $0 = true }
    }
  }

  func stopRecording() async throws -> URL {
    guard isRecording else { throw CaptureError.notRecording }
    return try await withCheckedThrowingContinuation { continuation in
      dataQueue.async { [self] in
        guard let writer = router.writer else {
          recording.withLock { $0 = false }
          continuation.resume(throwing: CaptureError.notRecording)
          return
        }
        router.writer = nil
        recording.withLock { $0 = false }
        writer.finish { result in
          continuation.resume(with: result)
        }
      }
    }
  }

  // MARK: Helpers

  private static func camera(at position: AVCaptureDevice.Position) -> AVCaptureDevice? {
    AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: position)
  }

  /// Portrait buffers straight from the connection (iOS 17 rotates in hardware) and a steady 30 fps.
  private func applyVideoSettings(camera: AVCaptureDevice) {
    if let connection = videoOutput.connection(with: .video), connection.isVideoRotationAngleSupported(90) {
      connection.videoRotationAngle = 90
    }
    let supports30 = camera.activeFormat.videoSupportedFrameRateRanges.contains { $0.minFrameRate <= 30 && 30 <= $0.maxFrameRate }
    guard supports30, (try? camera.lockForConfiguration()) != nil else { return }
    camera.activeVideoMinFrameDuration = CMTime(value: 1, timescale: 30)
    camera.activeVideoMaxFrameDuration = CMTime(value: 1, timescale: 30)
    camera.unlockForConfiguration()
  }

  private func observeNotifications() {
    let center = NotificationCenter.default
    let continuation = eventContinuation
    observers = [
      center.addObserver(forName: AVCaptureSession.wasInterruptedNotification, object: session, queue: nil) { _ in
        continuation.yield(.interrupted)
      },
      center.addObserver(forName: AVCaptureSession.interruptionEndedNotification, object: session, queue: nil) { _ in
        continuation.yield(.interruptionEnded)
      },
      center.addObserver(forName: AVCaptureSession.runtimeErrorNotification, object: session, queue: nil) { note in
        let error = note.userInfo?[AVCaptureSessionErrorKey] as? NSError
        continuation.yield(.runtimeError(error?.localizedDescription ?? "Unknown capture error."))
      },
    ]
  }

  private func onSessionQueue<T: Sendable>(_ work: @escaping @Sendable () throws -> T) async throws -> T {
    try await withCheckedThrowingContinuation { continuation in
      sessionQueue.async {
        continuation.resume(with: Result { try work() })
      }
    }
  }

  private func onSessionQueue(_ work: @escaping @Sendable () -> Void) async {
    await withCheckedContinuation { continuation in
      sessionQueue.async {
        work()
        continuation.resume()
      }
    }
  }

  private func onDataQueue(_ work: @escaping @Sendable () throws -> Void) async throws {
    try await withCheckedThrowingContinuation { continuation in
      dataQueue.async {
        continuation.resume(with: Result { try work() })
      }
    }
  }
}
