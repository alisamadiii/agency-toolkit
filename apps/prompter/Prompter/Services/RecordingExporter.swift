@preconcurrency import AVFoundation

/// Makes the file that leaves the app: the edited video, or the original when nothing was changed.
nonisolated enum RecordingExporter {
  struct Output: Sendable {
    let url: URL
    /// A rendered copy in the temp folder, to delete once it has been handed over.
    let isTemporary: Bool
  }

  @concurrent
  static func render(id: UUID, project: EditProject, progress: @escaping @Sendable (Double) -> Void) async throws -> Output {
    let movie = RecordingStore.movieURL(for: id)
    if project.isUntouched {
      guard FileManager.default.fileExists(atPath: movie.path) else { throw MediaError.missingFile }
      return Output(url: movie, isTemporary: false)
    }
    let media = try await SourceMedia.load(url: movie)
    var music: MusicMedia?
    if let track = project.music {
      music = try? await MusicMedia.load(url: RecordingStore.fileURL(for: id, fileName: track.fileName))
    }
    var clips: [String: SourceMedia] = [:]
    for name in Set(project.clips.map(\.fileName)) {
      clips[name] = try? await SourceMedia.load(url: RecordingStore.fileURL(for: id, fileName: name))
    }
    let effects = await SoundLibrary.load(Set(project.clips.flatMap(\.soundCues).map(\.effect)))
    let clip = try ClipComposer.compose(
      project: project, media: media, music: music, clips: clips, effects: effects, burnOverlays: true
    )
    let url = try await ClipExporter.export(clip, progress: progress)
    return Output(url: url, isTemporary: true)
  }
}
