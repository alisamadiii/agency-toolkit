@preconcurrency import AVFoundation
import SwiftUI

/// One recording being watched or edited: the edit, its history, and the player showing it.
@Observable
final class EditorModel {
  enum CaptionStatus: Equatable {
    case idle
    case working(String)
    case failed(String)
  }

  let recordingID: UUID
  let player = AVPlayer()

  private(set) var project: EditProject
  private(set) var overlays: OverlayLayout
  private(set) var renderSize = CGSize(width: 1080, height: 1920)
  /// Pixel size of the original, upright.
  private(set) var sourceSize = CGSize(width: 1080, height: 1920)
  /// Position in the edited video, in seconds.
  private(set) var time: Double = 0
  private(set) var isPlaying = false
  private(set) var isLoading = true
  /// True when the player could not show the framed video itself, so the preview lays the frames out as views.
  /// Seen in the simulator. Export is not affected.
  private(set) var plainPreview = false
  private(set) var loadError: String?

  var selectedSegment: EditProject.Segment.ID?
  var selectedText: EditProject.TextItem.ID?
  var selectedClip: EditProject.OverlayClip.ID?
  /// A frame of each overlay clip, by file name, for the timeline.
  private(set) var clipPosters: [String: UIImage] = [:]
  private(set) var isAddingClip = false

  /// Loudness of the original, 0...1, one value per `SilenceDetector.window`.
  private(set) var waveform: [Float] = []
  private(set) var filmstrip: [UIImage] = []
  /// True once the sound has been measured, whether or not there was any.
  private(set) var levelsLoaded = false
  private(set) var captionStatus: CaptionStatus = .idle
  var message: String?

  /// Called with every change, to save it.
  @ObservationIgnored var onChange: ((EditProject) -> Void)?

  private var history = UndoStack<EditProject>()
  @ObservationIgnored private var media: SourceMedia?
  @ObservationIgnored private var music: MusicMedia?
  @ObservationIgnored private var loadedMusicFile: String?
  @ObservationIgnored private var clipFiles: [String: SourceMedia] = [:]
  @ObservationIgnored private var animationPreview: Task<Void, Never>?
  @ObservationIgnored private var effectFiles: [EditProject.SoundEffect: MusicMedia] = [:]
  @ObservationIgnored private var levels: [Float] = []
  @ObservationIgnored private var observer: Any?
  @ObservationIgnored private var endWatch: Task<Void, Never>?
  @ObservationIgnored private var rebuildTask: Task<Void, Never>?
  @ObservationIgnored private var needsNewItem = false
  @ObservationIgnored private var seekTask: Task<Void, Never>?
  @ObservationIgnored private var pendingSeek: Double?
  @ObservationIgnored private var pendingTolerance: Double = 0
  @ObservationIgnored private var isScrubbing = false
  @ObservationIgnored private var resumeAfterScrub = false
  @ObservationIgnored private var captionTask: Task<Void, Never>?
  @ObservationIgnored private var editingAssetsLoaded = false
  @ObservationIgnored private var framingWatch: Task<Void, Never>?

  var duration: Double { project.outputDuration }
  var canUndo: Bool { history.canUndo }
  var canRedo: Bool { history.canRedo }
  var hasSound: Bool { media?.audioTrack != nil }

  init(recordingID: UUID, project: EditProject) {
    self.recordingID = recordingID
    self.project = project
    overlays = OverlayLayout(project: project, renderSize: CGSize(width: 1080, height: 1920))
    player.actionAtItemEnd = .pause
  }

  // MARK: Loading

  func load() async {
    guard media == nil else { return }
    try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .moviePlayback)
    try? AVAudioSession.sharedInstance().setActive(true)
    do {
      let media = try await SourceMedia.load(url: RecordingStore.movieURL(for: recordingID))
      self.media = media
      sourceSize = media.uprightSize
      // The file is the truth about how long the recording is.
      let length = media.duration.seconds
      if length.isFinite, length > 0, abs(project.sourceDuration - length) > 0.05 {
        let untouched = !project.hasCuts
        project.sourceDuration = length
        if untouched { project.resetCuts() }
        for index in project.segments.indices {
          project.segments[index].sourceEnd = min(project.segments[index].sourceEnd, length)
        }
        project.segments.removeAll { $0.sourceEnd - $0.sourceStart < 0.01 }
        if project.segments.isEmpty { project.resetCuts() }
      }
      await loadMusicIfNeeded()
      await loadClipsIfNeeded()
      rebuild(newItem: true)
    } catch {
      loadError = error.localizedDescription
    }
    isLoading = false
    watchPlayer()
  }

  /// Waveform and thumbnails, only the editor needs them.
  func loadEditingAssets() async {
    guard !editingAssetsLoaded, let media else { return }
    editingAssetsLoaded = true
    let url = media.url
    let length = project.sourceDuration
    async let strip = RecordingStore.filmstrip(for: url, duration: length, count: min(max(Int(length / 1.5), 6), 60))
    if let levels = try? await SilenceDetector.levels(of: url) {
      self.levels = levels
      waveform = SilenceDetector.normalized(levels)
    }
    levelsLoaded = true
    filmstrip = await strip
  }

  private func watchPlayer() {
    guard observer == nil else { return }
    observer = player.addPeriodicTimeObserver(forInterval: CMTime(value: 1, timescale: 30), queue: .main) { [weak self] time in
      MainActor.assumeIsolated { self?.tick(time.seconds) }
    }
    endWatch = Task { [weak self] in
      for await _ in NotificationCenter.default.notifications(named: AVPlayerItem.didPlayToEndTimeNotification) {
        guard let self else { return }
        if time >= duration - 0.25 {
          isPlaying = false
          time = duration
        }
      }
    }
  }

  private func tick(_ seconds: Double) {
    guard !isScrubbing, seekTask == nil, seconds.isFinite else { return }
    time = min(max(seconds, 0), duration)
  }

  func close() {
    pause()
    endWatch?.cancel()
    rebuildTask?.cancel()
    framingWatch?.cancel()
    captionTask?.cancel()
    if let observer { player.removeTimeObserver(observer) }
    observer = nil
    player.replaceCurrentItem(with: nil)
  }

  // MARK: Player

  private func loadMusicIfNeeded() async {
    let wanted = project.music?.fileName
    guard wanted != loadedMusicFile else { return }
    loadedMusicFile = wanted
    music = nil
    if let wanted {
      music = try? await MusicMedia.load(url: RecordingStore.fileURL(for: recordingID, fileName: wanted))
    }
  }

  private func loadClipsIfNeeded() async {
    for name in Set(project.clips.map(\.fileName)) where clipFiles[name] == nil {
      let url = RecordingStore.fileURL(for: recordingID, fileName: name)
      guard let file = try? await SourceMedia.load(url: url) else { continue }
      clipFiles[name] = file
      if clipPosters[name] == nil { clipPosters[name] = await RecordingStore.poster(for: url) }
    }
  }

  private func loadEffectsIfNeeded() async {
    let missing = Set(project.clips.flatMap(\.soundCues).map(\.effect)).subtracting(effectFiles.keys)
    guard !missing.isEmpty else { return }
    effectFiles.merge(await SoundLibrary.load(missing)) { _, new in new }
  }

  private func scheduleRebuild(newItem: Bool) {
    needsNewItem = needsNewItem || newItem
    guard rebuildTask == nil else { return }
    rebuildTask = Task { [weak self] in
      // A drag changes the edit many times a second; the player is rebuilt a few times a second.
      try? await Task.sleep(for: .milliseconds(80))
      guard let self, !Task.isCancelled else { return }
      await loadMusicIfNeeded()
      await loadClipsIfNeeded()
      await loadEffectsIfNeeded()
      rebuildTask = nil
      let newItem = needsNewItem
      needsNewItem = false
      rebuild(newItem: newItem)
    }
  }

  private func rebuild(newItem: Bool) {
    guard let media else { return }
    do {
      let clip = try ClipComposer.compose(
        project: project, media: media, music: project.music == nil ? nil : music,
        // Without the compositor there is nothing to draw a second picture, so the preview shows a stand-in.
        clips: plainPreview ? [:] : clipFiles, effects: effectFiles, burnOverlays: false
      )
      renderSize = clip.renderSize
      overlays = OverlayLayout(project: project, renderSize: clip.renderSize)
      let framed = plainPreview ? nil : clip.videoComposition
      if let item = player.currentItem, !newItem {
        item.audioMix = clip.audioMix
        item.videoComposition = framed
      } else {
        let item = AVPlayerItem(asset: clip.composition)
        item.audioTimePitchAlgorithm = .spectral
        item.audioMix = clip.audioMix
        item.videoComposition = framed
        let wasPlaying = isPlaying
        player.replaceCurrentItem(with: item)
        seek(to: time)
        if wasPlaying { player.play() }
      }
      if framed != nil { watchForFramingFailure() }
    } catch {
      loadError = error.localizedDescription
    }
  }

  /// If the player refuses the framed video, play the plain one and let the preview do the framing.
  private func watchForFramingFailure() {
    framingWatch?.cancel()
    framingWatch = Task { [weak self] in
      for _ in 0..<30 {
        try? await Task.sleep(for: .milliseconds(100))
        guard let self, !Task.isCancelled, let item = player.currentItem else { return }
        if item.status == .readyToPlay { return }
        if item.status == .failed, item.videoComposition != nil {
          plainPreview = true
          rebuild(newItem: true)
          return
        }
      }
    }
  }

  func togglePlay() {
    if isPlaying { pause() } else { play() }
  }

  func play() {
    guard player.currentItem != nil else { return }
    if time >= duration - 0.05 { seek(to: 0) }
    player.play()
    isPlaying = true
  }

  func pause() {
    player.pause()
    isPlaying = false
  }

  /// `tolerance` in seconds lets the player show the nearest frame it has ready, which keeps up with a moving finger.
  /// Zero lands on the exact frame.
  func seek(to seconds: Double, tolerance: Double = 0) {
    time = min(max(seconds, 0), duration)
    pendingSeek = time
    pendingTolerance = tolerance
    guard seekTask == nil else { return }
    seekTask = Task { [weak self] in
      // Only the newest position matters; skip the ones that pile up while the player is busy.
      while let self, let target = pendingSeek {
        pendingSeek = nil
        let slack = CMTime(seconds: pendingTolerance, preferredTimescale: 600)
        await player.seek(to: CMTime(seconds: target, preferredTimescale: 600), toleranceBefore: slack, toleranceAfter: slack)
      }
      self?.seekTask = nil
    }
  }

  func beginScrub() {
    guard !isScrubbing else { return }
    isScrubbing = true
    resumeAfterScrub = isPlaying
    pause()
  }

  func endScrub(resume: Bool = false) {
    guard isScrubbing else { return }
    isScrubbing = false
    // Land on the exact frame once the timeline is still.
    seek(to: time)
    if resume, resumeAfterScrub { play() }
  }

  // MARK: Changing the edit

  /// Every change goes through here. Changes that share a `key` and come in a row are one undo step.
  func mutate(key: String? = nil, _ change: (inout EditProject) -> Void) {
    var next = project
    change(&next)
    guard next != project else { return }
    history.record(project, key: key)
    apply(next)
  }

  /// Ends a drag or a slider move, so the next one is its own undo step.
  func endGesture() {
    history.endRun()
  }

  func undo() {
    guard let previous = history.undo(from: project) else { return }
    UIImpactFeedbackGenerator(style: .light).impactOccurred()
    apply(previous)
  }

  func redo() {
    guard let next = history.redo(from: project) else { return }
    UIImpactFeedbackGenerator(style: .light).impactOccurred()
    apply(next)
  }

  private func apply(_ next: EditProject) {
    let old = project
    project = next
    overlays = OverlayLayout(project: next, renderSize: next.renderSize(source: sourceSize))
    if let id = selectedSegment, !next.segments.contains(where: { $0.id == id }) { selectedSegment = nil }
    if let id = selectedText, !next.texts.contains(where: { $0.id == id }) { selectedText = nil }
    if let id = selectedClip, !next.clips.contains(where: { $0.id == id }) { selectedClip = nil }
    onChange?(next)

    if next.segments != old.segments {
      // Stay on the same moment of the recording when the cuts around it change.
      let source = old.sourceTime(forOutput: time)
      if let kept = next.outputTime(forSource: source) {
        time = kept
      } else if let index = next.segments.firstIndex(where: { $0.sourceStart >= source }) {
        time = next.segmentStarts[index]
      } else {
        time = next.outputDuration
      }
      scheduleRebuild(newItem: true)
    } else if next.music?.fileName != old.music?.fileName || next.canvas.aspect != old.canvas.aspect
      || Self.tracks(of: next.clips) != Self.tracks(of: old.clips)
    {
      scheduleRebuild(newItem: true)
    } else if next.canvas != old.canvas || next.voiceVolume != old.voiceVolume || next.music != old.music || next.clips != old.clips {
      scheduleRebuild(newItem: false)
    }
    time = min(time, next.outputDuration)
  }

  /// What decides the tracks of the composition. Moving or resizing a clip on screen changes none of it.
  private static func tracks(of clips: [EditProject.OverlayClip]) -> [String] {
    clips.map { "\($0.id)|\($0.fileName)|\($0.start)|\($0.duration)|\($0.sourceStart)|\($0.volume > 0)|\($0.soundCues)" }
  }

  // MARK: Cuts

  var segmentUnderPlayhead: EditProject.Segment? {
    project.segmentIndex(atOutput: time).map { project.segments[$0] }
  }

  var canSplit: Bool {
    var copy = project
    return copy.split(atOutput: time)
  }

  func split() {
    guard canSplit else {
      UINotificationFeedbackGenerator().notificationOccurred(.warning)
      return
    }
    pause()
    mutate { $0.split(atOutput: time) }
    selectedSegment = nil
    UIImpactFeedbackGenerator(style: .medium).impactOccurred()
  }

  var canDelete: Bool { selectedSegment != nil && project.segments.count > 1 }

  func deleteSelectedSegment() {
    guard let id = selectedSegment, canDelete else { return }
    pause()
    mutate { $0.delete(segment: id) }
    UIImpactFeedbackGenerator(style: .medium).impactOccurred()
  }

  func trim(_ id: EditProject.Segment.ID, sourceStart: Double? = nil, sourceEnd: Double? = nil) {
    mutate(key: "trim-\(id)") { $0.trim(segment: id, sourceStart: sourceStart, sourceEnd: sourceEnd) }
  }

  func setSpeed(_ speed: Double) {
    let id = selectedSegment
    mutate { $0.setSpeed(speed, for: id) }
    UISelectionFeedbackGenerator().selectionChanged()
  }

  /// Speed of the selected clip, or of the whole video when every clip agrees.
  var currentSpeed: Double? {
    if let id = selectedSegment { return project.segments.first { $0.id == id }?.speed }
    let speeds = Set(project.segments.map(\.speed))
    return speeds.count == 1 ? speeds.first : nil
  }

  // MARK: Pauses

  var hasLevels: Bool { !levels.isEmpty }

  /// What Remove Pauses would do with this setting.
  func pausePreview(minPause: Double) -> (count: Int, seconds: Double) {
    let silences = SilenceDetector.silences(levels: levels, minPause: minPause)
    var copy = project
    let before = copy.segments.count
    let removed = copy.removeSourceRanges(silences)
    guard removed > 0.05 else { return (0, 0) }
    return (max(1, copy.segments.count - before), removed)
  }

  func removePauses(minPause: Double) {
    let silences = SilenceDetector.silences(levels: levels, minPause: minPause)
    guard !silences.isEmpty else { return }
    pause()
    mutate { $0.removeSourceRanges(silences) }
    selectedSegment = nil
    UINotificationFeedbackGenerator().notificationOccurred(.success)
  }

  func restoreCuts() {
    pause()
    mutate { $0.resetCuts() }
  }

  // MARK: Captions

  var canTranscribe: Bool {
    if #available(iOS 26, *) { return true }
    return false
  }

  var isTranscribing: Bool {
    if case .working = captionStatus { return true }
    return false
  }

  func generateCaptions() {
    guard !isTranscribing else { return }
    captionStatus = .working("Getting ready…")
    let movie = RecordingStore.movieURL(for: recordingID)
    captionTask = Task { [weak self] in
      do {
        let lines = try await Self.transcribe(movie: movie) { text in
          Task { @MainActor in
            if self?.isTranscribing == true { self?.captionStatus = .working(text) }
          }
        }
        guard let self, !Task.isCancelled else { return }
        if lines.isEmpty {
          captionStatus = .failed("No speech was found in this recording.")
        } else {
          mutate {
            $0.captions = lines
            $0.captionsEnabled = true
          }
          captionStatus = .idle
          UINotificationFeedbackGenerator().notificationOccurred(.success)
        }
      } catch is CancellationError {
        self?.captionStatus = .idle
      } catch {
        self?.captionStatus = .failed(error.localizedDescription)
        UINotificationFeedbackGenerator().notificationOccurred(.error)
      }
    }
  }

  func cancelCaptions() {
    captionTask?.cancel()
    captionStatus = .idle
  }

  private nonisolated static func transcribe(movie: URL, status: @escaping @Sendable (String) -> Void) async throws -> [EditProject.CaptionLine] {
    #if DEBUG && targetEnvironment(simulator)
    // The simulator has no speech model. Stand-in lines keep the caption tools testable there.
    let levels = try await SilenceDetector.levels(of: movie)
    let total = Double(levels.count) * SilenceDetector.window
    let silences = SilenceDetector.silences(levels: levels, minPause: 0.4, padding: 0)
    var spoken: [TimeSpan] = []
    var cursor = 0.0
    for silence in silences + [TimeSpan(start: total, end: total)] {
      if silence.start - cursor > 0.3 { spoken.append(TimeSpan(start: cursor, end: silence.start)) }
      cursor = silence.end
    }
    let script = "Welcome back to the channel. Today we build a website in seven days. Tell me what you think."
      .split(separator: " ").map(String.init)
    var words: [CaptionGrouping.Word] = []
    let perSpan = max(1, Int((Double(script.count) / Double(max(spoken.count, 1))).rounded(.up)))
    for (index, span) in spoken.enumerated() {
      let slice = script.dropFirst(index * perSpan).prefix(perSpan)
      let step = span.duration / Double(max(slice.count, 1))
      for (offset, word) in slice.enumerated() {
        words.append(.init(text: word, span: TimeSpan(start: span.start + step * Double(offset), end: span.start + step * Double(offset + 1))))
      }
    }
    return CaptionGrouping.lines(from: words)
    #else
    if #available(iOS 26, *) {
      return try await CaptionTranscriber.transcribe(movie: movie, locale: PrompterSettings.captionLocale, status: status)
    }
    throw CaptionError.unavailable
    #endif
  }

  func removeCaptions() {
    mutate { $0.captions = [] }
  }

  /// A binding to one field of the edit. Moves that share `key` are one undo step.
  func binding<T: Equatable>(_ keyPath: WritableKeyPath<EditProject, T> & Sendable, key: String? = nil) -> Binding<T> {
    Binding(
      get: { self.project[keyPath: keyPath] },
      set: { value in self.mutate(key: key) { $0[keyPath: keyPath] = value } }
    )
  }

  // MARK: Text

  func addText() {
    let length = min(3, max(duration, 0.3))
    let item = EditProject.TextItem(
      text: "Your text", start: min(time, max(0, duration - length)), duration: length, style: project.captionStyle == .highlight ? .outline : project.captionStyle
    )
    pause()
    mutate { $0.texts.append(item) }
    selectedText = item.id
    UIImpactFeedbackGenerator(style: .light).impactOccurred()
  }

  func updateText(_ id: EditProject.TextItem.ID, key: String? = nil, _ change: (inout EditProject.TextItem) -> Void) {
    mutate(key: key.map { "\($0)-\(id)" }) { project in
      guard let index = project.texts.firstIndex(where: { $0.id == id }) else { return }
      change(&project.texts[index])
      project.moveText(id)
    }
  }

  func deleteText(_ id: EditProject.TextItem.ID) {
    mutate { $0.texts.removeAll { $0.id == id } }
    UIImpactFeedbackGenerator(style: .medium).impactOccurred()
  }

  // MARK: Overlay clips

  /// Copies the video into the recording and puts it on top at the playhead.
  /// `temporary` files are removed once copied.
  func addClip(from url: URL, title: String? = nil, temporary: Bool = false) {
    guard !isAddingClip else { return }
    isAddingClip = true
    pause()
    Task {
      defer { isAddingClip = false }
      await place(url, title: title, temporary: temporary)
    }
  }

  /// How long a picture shows when it is first added.
  static let imageDuration = 3.0

  /// A picture goes in as a silent video of itself, long enough to be stretched over the whole edit.
  func addImage(_ data: Data, title: String = "Image") {
    guard !isAddingClip else { return }
    isAddingClip = true
    pause()
    Task {
      defer { isAddingClip = false }
      let url = FileManager.default.temporaryDirectory.appendingPathComponent("still-\(UUID().uuidString.prefix(8)).mov")
      do {
        try await StillClip.write(data, to: url, seconds: min(max(duration, 10), 600))
      } catch {
        message = "That image could not be added: \(error.localizedDescription)"
        return
      }
      await place(url, title: title, temporary: true, shows: Self.imageDuration)
    }
  }

  /// False for pictures and silent videos, which have nothing to turn up.
  func hasSound(_ clip: EditProject.OverlayClip) -> Bool {
    clipFiles[clip.fileName].map { $0.audioTrack != nil } ?? true
  }

  private func place(_ url: URL, title: String?, temporary: Bool, shows: Double? = nil) async {
      defer {
        if temporary { try? FileManager.default.removeItem(at: url) }
      }
      do {
        let name = try await RecordingStore.importClip(from: url, id: recordingID)
        let stored = RecordingStore.fileURL(for: recordingID, fileName: name)
        let file = try await SourceMedia.load(url: stored)
        clipFiles[name] = file
        clipPosters[name] = await RecordingStore.poster(for: stored)
        let size = file.uprightSize
        let length = file.duration.seconds
        let shortest = EditProject.OverlayClip.minimumDuration
        guard size.width > 0, size.height > 0, length >= shortest else {
          RecordingStore.removeFile(name, id: recordingID)
          message = "That video is too short to use."
          return
        }
        let start = min(time, max(0, duration - shortest))
        var clip = EditProject.OverlayClip(
          fileName: name, title: title ?? url.deletingPathExtension().lastPathComponent, start: start,
          duration: min(shows ?? length, length, max(duration - start, shortest)), sourceDuration: length, aspect: size.width / size.height
        )
        clip.width = clip.fitWidth(in: renderSize)
        mutate { $0.clips.append(clip) }
        selectedClip = clip.id
        UINotificationFeedbackGenerator().notificationOccurred(.success)
      } catch {
        message = "That could not be added: \(error.localizedDescription)"
      }
  }

  func updateClip(_ id: EditProject.OverlayClip.ID, key: String? = nil, _ change: (inout EditProject.OverlayClip) -> Void) {
    mutate(key: key.map { "\($0)-\(id)" }) { project in
      guard var clip = project.clips.first(where: { $0.id == id }) else { return }
      change(&clip)
      project.setClip(clip)
    }
  }

  /// Sets how a clip arrives or leaves, with the sound that suits it, then plays that moment once
  /// so the choice can be seen and heard.
  func setAnimation(_ animation: EditProject.ClipAnimation?, intro: Bool, for id: EditProject.OverlayClip.ID) {
    updateClip(id) {
      if intro {
        $0.intro = animation
        $0.introSound = animation?.sound
      } else {
        $0.outro = animation
        $0.outroSound = animation?.sound
      }
    }
    previewEnd(intro: intro, of: id, wanted: animation != nil)
  }

  func setSound(_ sound: EditProject.SoundEffect?, intro: Bool, for id: EditProject.OverlayClip.ID) {
    updateClip(id) { if intro { $0.introSound = sound } else { $0.outroSound = sound } }
    previewEnd(intro: intro, of: id, wanted: sound != nil)
  }

  private func previewEnd(intro: Bool, of id: EditProject.OverlayClip.ID, wanted: Bool) {
    animationPreview?.cancel()
    guard wanted, let clip = project.clips.first(where: { $0.id == id }) else { return }
    let length = clip.animationDuration
    let from = intro ? clip.start : max(clip.start, clip.start + clip.duration - length - 0.4)
    let seconds = intro ? length + 0.7 : min(length + 0.6, duration - from)
    animationPreview = Task {
      // Give the player a moment to take in the change before it runs.
      try? await Task.sleep(for: .milliseconds(300))
      guard !Task.isCancelled else { return }
      seek(to: from)
      play()
      try? await Task.sleep(for: .seconds(seconds))
      guard !Task.isCancelled else { return }
      pause()
    }
  }

  func deleteClip(_ id: EditProject.OverlayClip.ID) {
    // The file stays so undo can bring the clip back. It goes when the recording is deleted.
    mutate { $0.clips.removeAll { $0.id == id } }
    UIImpactFeedbackGenerator(style: .medium).impactOccurred()
  }

  // MARK: Music

  func setMusic(from url: URL) {
    do {
      let name = try RecordingStore.importMusic(from: url, id: recordingID)
      let title = url.deletingPathExtension().lastPathComponent
      mutate { $0.music = EditProject.MusicTrack(fileName: name, title: title) }
      UINotificationFeedbackGenerator().notificationOccurred(.success)
    } catch {
      message = "That file could not be added: \(error.localizedDescription)"
    }
  }

  func removeMusic() {
    // The file stays so undo can bring the music back. It goes when the recording is deleted.
    mutate { $0.music = nil }
  }
}
