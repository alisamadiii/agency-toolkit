@preconcurrency import AVFoundation
import Foundation
import Testing
@testable import Prompter

/// Runs the real composer and exporter on a generated clip.
@Suite("ClipComposer", .serialized)
struct ClipComposerTests {
  private static let length = 4.0

  private func sample() async throws -> (URL, SourceMedia) {
    let url = FileManager.default.temporaryDirectory.appendingPathComponent("composer-\(UUID().uuidString).mov")
    try await SampleClip.write(to: url, size: CGSize(width: 360, height: 640), seconds: Self.length)
    return (url, try await SourceMedia.load(url: url))
  }

  @Test func untouchedIsTheWholeClipWithNoRendering() async throws {
    let (url, media) = try await sample()
    defer { try? FileManager.default.removeItem(at: url) }
    #expect(media.uprightSize == CGSize(width: 360, height: 640))
    #expect(media.audioTrack != nil)

    let project = EditProject(sourceDuration: media.duration.seconds)
    let clip = try ClipComposer.compose(project: project, media: media, music: nil, burnOverlays: true)
    #expect(abs(clip.duration.seconds - Self.length) < 0.1)
    #expect(clip.videoComposition == nil)
    #expect(clip.renderSize == CGSize(width: 360, height: 640))
  }

  @Test func cutsAndSpeedSetTheLength() async throws {
    let (url, media) = try await sample()
    defer { try? FileManager.default.removeItem(at: url) }
    var project = EditProject(sourceDuration: media.duration.seconds)
    project.removeSourceRanges([TimeSpan(start: 1, end: 2)])
    project.setSpeed(2, for: project.segments[1].id)

    let clip = try ClipComposer.compose(project: project, media: media, music: nil, burnOverlays: false)
    #expect(abs(clip.duration.seconds - project.outputDuration) < 0.05)
    #expect(abs(clip.duration.seconds - 2) < 0.1)
    #expect(clip.composition.tracks(withMediaType: .audio).count == 1)
  }

  @Test func theSampleHasPausesToFind() async throws {
    let (url, _) = try await sample()
    defer { try? FileManager.default.removeItem(at: url) }
    let levels = try await SilenceDetector.levels(of: url)
    #expect(abs(Double(levels.count) * SilenceDetector.window - Self.length) < 0.3)
    #expect(!SilenceDetector.silences(levels: levels, minPause: 0.4).isEmpty)
  }

  @Test func exportsASquareVideoWithBlurAndCaptions() async throws {
    let (url, media) = try await sample()
    defer { try? FileManager.default.removeItem(at: url) }
    var project = EditProject(sourceDuration: media.duration.seconds)
    project.removeSourceRanges([TimeSpan(start: 3, end: 4)])
    project.canvas.aspect = .square
    project.canvas.mode = .fit
    project.canvas.background = .blur
    project.captions = [.init(start: 0.5, end: 2.5, text: "Hello from the test")]
    project.texts = [.init(text: "Title", start: 0, duration: 2, style: .outline)]

    let clip = try ClipComposer.compose(project: project, media: media, music: nil, burnOverlays: true)
    #expect(clip.videoComposition != nil)
    #expect(clip.renderSize == CGSize(width: 360, height: 360))

    let output = try await ClipExporter.export(clip) { _ in }
    defer { try? FileManager.default.removeItem(at: output) }
    let exported = try await SourceMedia.load(url: output)
    #expect(exported.uprightSize == CGSize(width: 360, height: 360))
    #expect(abs(exported.duration.seconds - 3) < 0.2)
    #expect(exported.audioTrack != nil)
  }
}
