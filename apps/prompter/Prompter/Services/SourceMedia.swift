@preconcurrency import AVFoundation

nonisolated enum MediaError: LocalizedError {
  case noVideo
  case missingFile
  case exportFailed(String)

  var errorDescription: String? {
    switch self {
    case .noVideo: "This recording has no video in it."
    case .missingFile: "The recording's file is missing."
    case .exportFailed(let message): "The video could not be made: \(message)"
    }
  }
}

/// A movie with its tracks loaded once, so edits can be rebuilt instantly.
nonisolated final class SourceMedia: @unchecked Sendable {
  let url: URL
  let asset: AVURLAsset
  let videoTrack: AVAssetTrack
  let audioTrack: AVAssetTrack?
  let audioRange: CMTimeRange
  let duration: CMTime
  let naturalSize: CGSize
  let transform: CGAffineTransform
  let frameRate: Float

  /// Pixel size as it is watched, after the track's rotation.
  var uprightSize: CGSize {
    let rect = CGRect(origin: .zero, size: naturalSize).applying(transform)
    return CGSize(width: abs(rect.width), height: abs(rect.height))
  }

  private init(
    url: URL, asset: AVURLAsset, videoTrack: AVAssetTrack, audioTrack: AVAssetTrack?, audioRange: CMTimeRange,
    duration: CMTime, naturalSize: CGSize, transform: CGAffineTransform, frameRate: Float
  ) {
    self.url = url
    self.asset = asset
    self.videoTrack = videoTrack
    self.audioTrack = audioTrack
    self.audioRange = audioRange
    self.duration = duration
    self.naturalSize = naturalSize
    self.transform = transform
    self.frameRate = frameRate
  }

  static func load(url: URL) async throws -> SourceMedia {
    guard FileManager.default.fileExists(atPath: url.path) else { throw MediaError.missingFile }
    let asset = AVURLAsset(url: url)
    guard let video = try await asset.loadTracks(withMediaType: .video).first else { throw MediaError.noVideo }
    let audio = try await asset.loadTracks(withMediaType: .audio).first
    let (size, transform, rate, videoRange) = try await video.load(.naturalSize, .preferredTransform, .nominalFrameRate, .timeRange)
    let audioRange = try await audio?.load(.timeRange) ?? .zero
    return SourceMedia(
      url: url, asset: asset, videoTrack: video, audioTrack: audio, audioRange: audioRange,
      duration: videoRange.duration, naturalSize: size, transform: transform, frameRate: rate
    )
  }
}

/// A music file with its track loaded.
nonisolated final class MusicMedia: @unchecked Sendable {
  let url: URL
  let asset: AVURLAsset
  let track: AVAssetTrack
  let duration: CMTime

  private init(url: URL, asset: AVURLAsset, track: AVAssetTrack, duration: CMTime) {
    self.url = url
    self.asset = asset
    self.track = track
    self.duration = duration
  }

  static func load(url: URL) async throws -> MusicMedia? {
    let asset = AVURLAsset(url: url)
    guard let track = try await asset.loadTracks(withMediaType: .audio).first else { return nil }
    let range = try await track.load(.timeRange)
    guard range.duration.seconds > 0.1 else { return nil }
    return MusicMedia(url: url, asset: asset, track: track, duration: range.duration)
  }
}
