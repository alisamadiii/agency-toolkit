@preconcurrency import AVFoundation
import SwiftData
import SwiftUI

/// One recorder session: camera, recording, and the script scroll.
@Observable
final class RecorderViewModel {
  enum CameraAccess { case unknown, granted, denied }

  let paragraphs: [String]
  let wordCount: Int

  private(set) var prompter = Teleprompter()
  var isPlaying: Bool { prompter.isPlaying }

  private(set) var cameraAccess: CameraAccess = .unknown
  private(set) var cameraUnavailable = false
  private(set) var cameraPosition: AVCaptureDevice.Position = .front
  private(set) var isRecording = false
  private(set) var isSaving = false
  private(set) var elapsed: TimeInterval = 0
  private(set) var savedCount = 0
  private(set) var thermalSerious = false
  var errorMessage: String?
  /// The clip that was just finished, so the recorder can offer to open it.
  private(set) var lastRecording: Recording?
  /// Where finished clips are filed. Set by the view.
  var modelContext: ModelContext?
  private let scriptTitle: String

  private(set) var capture: CaptureService?

  private var eventsTask: Task<Void, Never>?
  private var thermalTask: Task<Void, Never>?
  private var timerTask: Task<Void, Never>?
  private var finishWatch: Task<Void, Never>?
  private var recordingStart: Date?
  private var dragStartOffset: Double = 0
  private var dragWasPlaying = false

  var autoWPM: Int {
    get { UserDefaults.standard.object(forKey: PrompterSettings.autoWPMKey) as? Int ?? PrompterSettings.defaultAutoWPM }
    set { UserDefaults.standard.set(newValue, forKey: PrompterSettings.autoWPMKey) }
  }

  private var startsWithRecording: Bool {
    UserDefaults.standard.object(forKey: PrompterSettings.autoStartKey) as? Bool ?? true
  }

  init(script: Script) {
    paragraphs = script.body
      .split(whereSeparator: \.isNewline)
      .map { $0.trimmingCharacters(in: .whitespaces) }
      .filter { !$0.isEmpty }
    wordCount = script.wordCount
    scriptTitle = script.title.trimmingCharacters(in: .whitespaces)
    cameraPosition = (UserDefaults.standard.object(forKey: PrompterSettings.frontCameraKey) as? Bool ?? true) ? .front : .back
  }

  // MARK: Lifecycle

  func prepare() async {
    UIApplication.shared.isIdleTimerDisabled = true
    watchThermalState()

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
  }

  func teardown() {
    UIApplication.shared.isIdleTimerDisabled = false
    pause()
    timerTask?.cancel()
    eventsTask?.cancel()
    thermalTask?.cancel()
    if let capture {
      Task {
        // Closing the recorder mid-take keeps the take.
        await stopRecording()
        await capture.stop()
      }
    }
  }

  /// Phone locked, call came in, app went to the background: finish the clip so nothing is lost.
  func handleBackground() {
    pause()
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

  private func watchThermalState() {
    thermalSerious = Self.isHot(ProcessInfo.processInfo.thermalState)
    thermalTask = Task { [weak self] in
      for await _ in NotificationCenter.default.notifications(named: ProcessInfo.thermalStateDidChangeNotification) {
        guard let self else { return }
        thermalSerious = Self.isHot(ProcessInfo.processInfo.thermalState)
      }
    }
  }

  private static func isHot(_ state: ProcessInfo.ThermalState) -> Bool {
    state == .serious || state == .critical
  }

  // MARK: Scroll

  func togglePlay() {
    if isPlaying { pause() } else { play() }
    UIImpactFeedbackGenerator(style: .light).impactOccurred()
  }

  func play() {
    guard !isPlaying, !paragraphs.isEmpty else { return }
    prompter.play(at: .now)
    finishWatch?.cancel()
    finishWatch = Task { [weak self] in
      while let self, !Task.isCancelled, isPlaying {
        if prompter.isFinished(at: .now) {
          pause()
          UINotificationFeedbackGenerator().notificationOccurred(.success)
          return
        }
        try? await Task.sleep(for: .milliseconds(250))
      }
    }
  }

  func pause() {
    finishWatch?.cancel()
    finishWatch = nil
    guard isPlaying else { return }
    prompter.pause(at: .now)
  }

  func restartScript() {
    UISelectionFeedbackGenerator().selectionChanged()
    prompter.restart(at: .now)
  }

  func adjustWPM(by delta: Int) {
    autoWPM = min(max(autoWPM + delta, PrompterSettings.wpmRange.lowerBound), PrompterSettings.wpmRange.upperBound)
    UISelectionFeedbackGenerator().selectionChanged()
    applySpeed()
  }

  /// The view measured the script and the panel; keep pace and position consistent with the new layout.
  func layoutChanged(contentHeight: Double, tailHeight: Double) {
    guard contentHeight != prompter.contentHeight || tailHeight != prompter.tailHeight else { return }
    prompter.setLayout(contentHeight: contentHeight, tailHeight: tailHeight, at: .now)
    applySpeed()
  }

  private func applySpeed() {
    let pps = Teleprompter.pointsPerSecond(wpm: autoWPM, contentHeight: prompter.contentHeight, wordCount: wordCount)
    prompter.setSpeed(pointsPerSecond: pps, at: .now)
  }

  func dragBegan() {
    dragWasPlaying = isPlaying
    pause()
    dragStartOffset = prompter.offset(at: .now)
  }

  /// Finger moving up (negative translation) pushes the script up, so the offset grows.
  func drag(translation: Double) {
    prompter.seek(to: dragStartOffset - translation, at: .now)
  }

  func dragEnded() {
    if dragWasPlaying { play() }
    dragWasPlaying = false
  }

  // MARK: Recording

  func toggleRecording() {
    Task {
      if isRecording { await stopRecording() } else { await startRecording() }
    }
  }

  private func startRecording() async {
    guard let capture, !isRecording else { return }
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
    if startsWithRecording { play() }
  }

  private func stopRecording() async {
    guard let capture, isRecording else { return }
    isRecording = false
    timerTask?.cancel()
    pause()
    UIImpactFeedbackGenerator(style: .medium).impactOccurred()
    isSaving = true
    defer { isSaving = false }
    do {
      let url = try await capture.stopRecording()
      let id = UUID()
      let length = (try? await AVURLAsset(url: url).load(.duration).seconds) ?? elapsed
      try RecordingStore.adopt(url, id: id)
      let recording = Recording(id: id, duration: length, scriptTitle: scriptTitle)
      modelContext?.insert(recording)
      try? modelContext?.save()
      lastRecording = recording
      savedCount += 1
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
}
