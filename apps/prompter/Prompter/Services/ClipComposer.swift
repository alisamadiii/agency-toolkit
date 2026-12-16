@preconcurrency import AVFoundation

/// An edited video, ready to play or export.
nonisolated struct ComposedClip: @unchecked Sendable {
  let composition: AVComposition
  let audioMix: AVAudioMix?
  let videoComposition: AVVideoComposition?
  let renderSize: CGSize
  let duration: CMTime
}

/// Turns an `EditProject` into something AVFoundation can play: the cuts and speeds as a composition,
/// the volumes as an audio mix, the frame shape and overlays as a video composition.
nonisolated enum ClipComposer {
  static let videoTrackID: CMPersistentTrackID = 1
  static let voiceTrackID: CMPersistentTrackID = 2
  static let musicTrackID: CMPersistentTrackID = 3
  /// Overlay clips take two ids each from here: picture, then sound.
  static let firstClipTrackID: CMPersistentTrackID = 10
  static let firstEffectTrackID: CMPersistentTrackID = 200
  private static let timescale: CMTimeScale = 600

  private static func time(_ seconds: Double) -> CMTime {
    CMTime(seconds: seconds, preferredTimescale: timescale)
  }

  /// `burnOverlays` draws captions and titles into the frames, for export. The live preview leaves them out
  /// and shows them as views, so they can be dragged.
  /// `clips` holds the loaded file of each overlay clip, by file name. A clip whose file is missing is left out.
  static func compose(
    project: EditProject, media: SourceMedia, music: MusicMedia?, clips: [String: SourceMedia] = [:],
    effects: [EditProject.SoundEffect: MusicMedia] = [:], burnOverlays: Bool
  ) throws -> ComposedClip {
    let composition = AVMutableComposition()
    guard let video = composition.addMutableTrack(withMediaType: .video, preferredTrackID: videoTrackID) else {
      throw MediaError.noVideo
    }
    let voice = media.audioTrack == nil ? nil : composition.addMutableTrack(withMediaType: .audio, preferredTrackID: voiceTrackID)

    var cursor = CMTime.zero
    for segment in project.segments {
      let start = time(max(0, segment.sourceStart))
      let end = CMTimeMinimum(time(segment.sourceEnd), media.duration)
      guard end > start else { continue }
      let range = CMTimeRange(start: start, end: end)
      let played = segment.speed == 1 ? range.duration : CMTimeMultiplyByFloat64(range.duration, multiplier: 1 / segment.speed)

      try video.insertTimeRange(range, of: media.videoTrack, at: cursor)
      if segment.speed != 1 {
        video.scaleTimeRange(CMTimeRange(start: cursor, duration: range.duration), toDuration: played)
      }

      if let voice, let audioTrack = media.audioTrack {
        let audible = range.intersection(media.audioRange)
        if audible.duration > .zero {
          // Sound that starts a moment after the picture keeps its place.
          let lead = CMTimeMultiplyByFloat64(audible.start - range.start, multiplier: 1 / segment.speed)
          try voice.insertTimeRange(audible, of: audioTrack, at: cursor + lead)
          if segment.speed != 1 {
            voice.scaleTimeRange(
              CMTimeRange(start: cursor + lead, duration: audible.duration),
              toDuration: CMTimeMultiplyByFloat64(audible.duration, multiplier: 1 / segment.speed)
            )
          }
        }
      }
      cursor = cursor + played
    }
    guard cursor > .zero else { throw MediaError.noVideo }

    var mixParameters: [AVMutableAudioMixInputParameters] = []
    if let voice {
      let parameters = AVMutableAudioMixInputParameters(track: voice)
      parameters.setVolume(Float(project.voiceVolume), at: .zero)
      parameters.audioTimePitchAlgorithm = .spectral
      mixParameters.append(parameters)
    }

    if let settings = project.music, let music,
      let track = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: musicTrackID)
    {
      // Loop the song until the video ends.
      var at = CMTime.zero
      while at < cursor {
        let length = CMTimeMinimum(music.duration, cursor - at)
        try track.insertTimeRange(CMTimeRange(start: .zero, duration: length), of: music.track, at: at)
        at = at + length
      }
      let parameters = AVMutableAudioMixInputParameters(track: track)
      let volume = Float(settings.volume)
      parameters.setVolume(volume, at: .zero)
      if settings.fadeOut {
        let fade = CMTimeMinimum(time(1.5), cursor)
        parameters.setVolumeRamp(fromStartVolume: volume, toEndVolume: 0, timeRange: CMTimeRange(start: cursor - fade, duration: fade))
      }
      mixParameters.append(parameters)
    }

    var layers: [CanvasInstruction.Layer] = []
    for (index, clip) in project.clips.enumerated() {
      guard let file = clips[clip.fileName] else { continue }
      let videoID = firstClipTrackID + CMPersistentTrackID(index * 2)
      let at = CMTimeMinimum(time(max(0, clip.start)), cursor)
      let from = time(max(0, clip.sourceStart))
      let length = CMTimeMinimum(CMTimeMinimum(time(clip.duration), file.duration - from), cursor - at)
      guard length > .zero, let track = composition.addMutableTrack(withMediaType: .video, preferredTrackID: videoID) else { continue }
      let range = CMTimeRange(start: from, duration: length)
      try track.insertTimeRange(range, of: file.videoTrack, at: at)
      layers.append(CanvasInstruction.Layer(
        trackID: videoID, range: CMTimeRange(start: at, duration: length),
        orientation: CanvasInstruction.orientation(for: file.transform), clip: clip
      ))

      if clip.volume > 0, let sound = file.audioTrack {
        let audible = range.intersection(file.audioRange)
        if audible.duration > .zero,
          let track = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: videoID + 1)
        {
          try track.insertTimeRange(audible, of: sound, at: at + (audible.start - range.start))
          let parameters = AVMutableAudioMixInputParameters(track: track)
          parameters.setVolume(Float(clip.volume), at: .zero)
          mixParameters.append(parameters)
        }
      }
    }

    // Sound effects share as few tracks as possible: each goes on the first one that is free by then.
    var effectTracks: [(track: AVMutableCompositionTrack, end: CMTime)] = []
    let cues = project.clips.flatMap(\.soundCues).sorted { $0.time < $1.time }
    for cue in cues {
      guard let sound = effects[cue.effect] else { continue }
      let at = time(max(0, cue.time))
      let length = CMTimeMinimum(sound.duration, cursor - at)
      guard length > .zero else { continue }
      var index = effectTracks.firstIndex { $0.end <= at }
      if index == nil {
        let id = firstEffectTrackID + CMPersistentTrackID(effectTracks.count)
        guard let track = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: id) else { continue }
        let parameters = AVMutableAudioMixInputParameters(track: track)
        parameters.setVolume(SoundLibrary.volume, at: .zero)
        mixParameters.append(parameters)
        effectTracks.append((track, .zero))
        index = effectTracks.count - 1
      }
      guard let index else { continue }
      try effectTracks[index].track.insertTimeRange(CMTimeRange(start: .zero, duration: length), of: sound.track, at: at)
      effectTracks[index].end = at + length
    }

    var audioMix: AVMutableAudioMix?
    if !mixParameters.isEmpty {
      audioMix = AVMutableAudioMix()
      audioMix?.inputParameters = mixParameters
    }

    video.preferredTransform = media.transform
    let renderSize = project.renderSize(source: media.uprightSize)
    return ComposedClip(
      composition: composition,
      audioMix: audioMix,
      videoComposition: videoComposition(project: project, media: media, duration: cursor, layers: layers, burnOverlays: burnOverlays),
      renderSize: renderSize,
      duration: cursor
    )
  }

  /// Nil when the frames can be shown as they are, which is cheaper.
  static func videoComposition(
    project: EditProject, media: SourceMedia, duration: CMTime, layers: [CanvasInstruction.Layer] = [], burnOverlays: Bool
  ) -> AVVideoComposition? {
    let overlays = burnOverlays && project.hasOverlays
    guard project.changesFrame || overlays || !layers.isEmpty else { return nil }
    let renderSize = project.renderSize(source: media.uprightSize)
    let composition = AVMutableVideoComposition()
    composition.customVideoCompositorClass = CanvasCompositor.self
    composition.renderSize = renderSize
    let rate = media.frameRate > 1 ? min(media.frameRate.rounded(), 60) : 30
    composition.frameDuration = CMTime(value: 1, timescale: CMTimeScale(rate))
    let orientation = CanvasInstruction.orientation(for: media.transform)
    let layout = overlays ? OverlayLayout(project: project, renderSize: renderSize) : nil

    // One instruction per stretch between the moments an overlay clip starts or ends,
    // so each asks only for the tracks that have a picture then.
    var cuts = [CMTime.zero, duration]
    for layer in layers { cuts += [layer.range.start, layer.range.end] }
    cuts = cuts.filter { $0 >= .zero && $0 <= duration }.sorted()
    var instructions: [CanvasInstruction] = []
    for (start, end) in zip(cuts, cuts.dropFirst()) where end > start {
      let range = CMTimeRange(start: start, end: end)
      instructions.append(CanvasInstruction(
        timeRange: range,
        trackID: videoTrackID,
        orientation: orientation,
        canvas: project.canvas,
        renderSize: renderSize,
        layers: layers.filter { $0.range.start <= start && $0.range.end >= end },
        overlays: layout
      ))
    }
    composition.instructions = instructions
    return composition
  }
}
