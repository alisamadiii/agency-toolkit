@preconcurrency import AVFoundation
import UIKit

/// Where recordings live: `Application Support/Recordings/<id>/video.mov`, with a thumbnail and any music beside it.
nonisolated enum RecordingStore {
  static var root: URL {
    let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    return base.appendingPathComponent("Recordings", isDirectory: true)
  }

  static func folder(for id: UUID) -> URL {
    root.appendingPathComponent(id.uuidString, isDirectory: true)
  }

  static func movieURL(for id: UUID) -> URL {
    folder(for: id).appendingPathComponent("video.mov")
  }

  private static func thumbnailURL(for id: UUID) -> URL {
    folder(for: id).appendingPathComponent("thumb.jpg")
  }

  static func fileURL(for id: UUID, fileName: String) -> URL {
    folder(for: id).appendingPathComponent(fileName)
  }

  static func exists(_ id: UUID) -> Bool {
    FileManager.default.fileExists(atPath: movieURL(for: id).path)
  }

  /// Moves a finished movie out of the temp folder into the library.
  static func adopt(_ temp: URL, id: UUID) throws {
    let folder = folder(for: id)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    try FileManager.default.moveItem(at: temp, to: movieURL(for: id))
  }

  static func delete(_ id: UUID) {
    try? FileManager.default.removeItem(at: folder(for: id))
  }

  static func duplicate(_ id: UUID, to copy: UUID) throws {
    try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
    try FileManager.default.copyItem(at: folder(for: id), to: folder(for: copy))
  }

  /// Copies a picked audio file next to the movie and returns its file name.
  static func importMusic(from url: URL, id: UUID) throws -> String {
    let scoped = url.startAccessingSecurityScopedResource()
    defer { if scoped { url.stopAccessingSecurityScopedResource() } }
    let ext = url.pathExtension.isEmpty ? "m4a" : url.pathExtension
    let name = "music-\(UUID().uuidString.prefix(8)).\(ext)"
    try FileManager.default.createDirectory(at: folder(for: id), withIntermediateDirectories: true)
    try FileManager.default.copyItem(at: url, to: fileURL(for: id, fileName: name))
    return name
  }

  /// Copies a picked video next to the movie, to show on top of it, and returns its file name.
  @concurrent
  static func importClip(from url: URL, id: UUID) async throws -> String {
    let scoped = url.startAccessingSecurityScopedResource()
    defer { if scoped { url.stopAccessingSecurityScopedResource() } }
    let ext = url.pathExtension.isEmpty ? "mov" : url.pathExtension
    let name = "clip-\(UUID().uuidString.prefix(8)).\(ext)"
    try FileManager.default.createDirectory(at: folder(for: id), withIntermediateDirectories: true)
    try FileManager.default.copyItem(at: url, to: fileURL(for: id, fileName: name))
    return name
  }

  /// One small frame from near the start of a video.
  @concurrent
  static func poster(for url: URL) async -> UIImage? {
    let generator = AVAssetImageGenerator(asset: AVURLAsset(url: url))
    generator.appliesPreferredTrackTransform = true
    generator.maximumSize = CGSize(width: 240, height: 240)
    guard let frame = try? await generator.image(at: CMTime(seconds: 0.1, preferredTimescale: 600)).image else { return nil }
    return UIImage(cgImage: frame)
  }

  static func removeFile(_ fileName: String, id: UUID) {
    try? FileManager.default.removeItem(at: fileURL(for: id, fileName: fileName))
  }

  static func fileSize(of id: UUID) -> Int64 {
    let values = try? movieURL(for: id).resourceValues(forKeys: [.fileSizeKey])
    return Int64(values?.fileSize ?? 0)
  }

  /// First frame, cached on disk.
  @concurrent
  static func thumbnail(for id: UUID) async -> UIImage? {
    let cache = thumbnailURL(for: id)
    if let data = try? Data(contentsOf: cache), let image = UIImage(data: data) { return image }
    let generator = AVAssetImageGenerator(asset: AVURLAsset(url: movieURL(for: id)))
    generator.appliesPreferredTrackTransform = true
    generator.maximumSize = CGSize(width: 540, height: 540)
    guard let frame = try? await generator.image(at: CMTime(seconds: 0.1, preferredTimescale: 600)).image else { return nil }
    let image = UIImage(cgImage: frame)
    try? image.jpegData(compressionQuality: 0.8)?.write(to: cache)
    return image
  }

  /// Small frames spread evenly over the movie, for the editor timeline.
  @concurrent
  static func filmstrip(for url: URL, duration: Double, count: Int) async -> [UIImage] {
    guard duration > 0, count > 0 else { return [] }
    let generator = AVAssetImageGenerator(asset: AVURLAsset(url: url))
    generator.appliesPreferredTrackTransform = true
    generator.maximumSize = CGSize(width: 120, height: 120)
    generator.requestedTimeToleranceBefore = CMTime(seconds: 0.5, preferredTimescale: 600)
    generator.requestedTimeToleranceAfter = CMTime(seconds: 0.5, preferredTimescale: 600)
    var frames: [UIImage] = []
    for index in 0..<count {
      if Task.isCancelled { break }
      let time = duration * (Double(index) + 0.5) / Double(count)
      if let frame = try? await generator.image(at: CMTime(seconds: time, preferredTimescale: 600)).image {
        frames.append(UIImage(cgImage: frame))
      } else if let last = frames.last {
        frames.append(last)
      }
    }
    return frames
  }
}
