@preconcurrency import AVFoundation
import SwiftUI

/// The camera opened from the editor to film a clip that goes on top of the video.
/// A plain recorder: no script, and the take is handed back as a file instead of filed in Recordings.
@Observable
final class ClipRecorderModel {
  private(set) var cameraAccess: RecorderViewModel.CameraAccess = .unknown
  private(set) var cameraUnavailable = false
  private(set) var cameraPosition: AVCaptureDevice.Position
  private(set) var isRecording = false
  private(set) var isSaving = false
  private(set) var elapsed: TimeInterval = 0
  var errorMessage: String?
  /// The finished take, in the temp folder. Whoever takes it removes it.
  private(set) var finishedURL: URL?

  private(set) var capture: CaptureService?

  private var eventsTask: Task<Void, Never>?
  private var timerTask: Task<Void, Never>?
  private var recordingStart: Date?

  init() {
    cameraPosition = (UserDefaults.standard.object(forKey: PrompterSettings.frontCameraKey) as? Bool ?? true) ? .front : .back
  }

  func prepare() async {
    #if targetEnvironment(simulator)
    // The simulator has no camera, and its permission prompt never goes away.
    cameraUnavailable = true
    #if DEBUG
    if ProcessInfo.processInfo.environment["PROMPTER_RECORD"] == "sample" { useSampleClip() }
    #endif
    #else
    UIApplication.shared.isIdleTimerDisabled = true
    let camera = await PermissionService.requestCamera()
    let mic = await PermissionService.requestMicrophone()
    guard camera, mic else {
      cameraAccess = .denied
      return
    }
    cameraAccess = .granted

    let service = CaptureService()
    // Show the preview first so its layer joins the session while it is still idle.
    capture = service
    do {
      try await service.configure(position: cameraPosition)
    } catch CaptureError.noCamera {
      capture = nil
      cameraUnavailable = true
      return
    } catch {
      capture = nil
      errorMessage = error.localizedDescription
      return
    }
    await service.start()
    eventsTask = Task { [weak self] in
      for await event in service.events {
        self?.handle(event: event)
      }
    }
    #endif
  }

  func teardown() {
    UIApplication.shared.isIdleTimerDisabled = false
    timerTask?.cancel()
    eventsTask?.cancel()
    if let capture {
      Task {
        await stopRecording()
        await capture.stop()
      }
    }
  }

  /// Phone locked, call came in, app went to the background: finish the take so nothing is lost.
  func handleBackground() {
    guard isRecording else { return }
    Task { await stopRecording() }
  }

  private func handle(event: CaptureEvent) {
    switch event {
    case .interrupted:
      if isRecording { Task { await stopRecording() } }
    case .interruptionEnded:
      if let capture { Task { await capture.start() } }
    case .runtimeError(let message):
      errorMessage = message
      if isRecording { Task { await stopRecording() } }
    }
  }

  func toggleRecording() {
    Task {
      if isRecording { await stopRecording() } else { await startRecording() }
    }
  }

  private func startRecording() async {
    guard let capture, !isRecording, finishedURL == nil else { return }
    do {
      try await capture.startRecording()
    } catch {
      errorMessage = error.localizedDescription
      return
    }
    UIImpactFeedbackGenerator(style: .medium).impactOccurred()
    isRecording = true
    recordingStart = .now
    elapsed = 0
    timerTask = Task { [weak self] in
      while let self, !Task.isCancelled, isRecording {
        elapsed = Date.now.timeIntervalSince(recordingStart ?? .now)
        try? await Task.sleep(for: .milliseconds(250))
      }
    }
  }

  private func stopRecording() async {
    guard let capture, isRecording else { return }
    isRecording = false
    timerTask?.cancel()
    UIImpactFeedbackGenerator(style: .medium).impactOccurred()
    isSaving = true
    defer { isSaving = false }
    do {
      finishedURL = try await capture.stopRecording()
    } catch {
      errorMessage = error.localizedDescription
    }
  }

  func flipCamera() {
    guard let capture, !isRecording else { return }
    UIImpactFeedbackGenerator(style: .medium).impactOccurred()
    Task {
      do {
        cameraPosition = try await capture.switchCamera()
      } catch {
        errorMessage = error.localizedDescription
      }
    }
  }

  var elapsedText: String {
    let total = Int(elapsed)
    return String(format: "%02d:%02d", total / 60, total % 60)
  }

  #if DEBUG
  /// Stands in for a take where there is no camera.
  func useSampleClip() {
    guard !isSaving else { return }
    isSaving = true
    Task {
      defer { isSaving = false }
      let url = FileManager.default.temporaryDirectory.appendingPathComponent("take-\(UUID().uuidString.prefix(8)).mov")
      do {
        try await SampleClip.write(to: url, size: CGSize(width: 720, height: 1280), seconds: 3)
        finishedURL = url
      } catch {
        errorMessage = error.localizedDescription
      }
    }
  }
  #endif
}
