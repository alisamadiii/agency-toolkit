@preconcurrency import AVFoundation
import CoreImage
import Foundation
import Testing
import UIKit
@testable import Prompter

@Suite("Overlay clips and fonts", .serialized)
struct OverlayClipTests {
  private func clip(start: Double = 1, duration: Double = 2, sourceDuration: Double = 2) -> EditProject.OverlayClip {
    EditProject.OverlayClip(
      fileName: "clip.mov", title: "Demo", start: start, duration: duration, sourceDuration: sourceDuration, aspect: 16.0 / 9
    )
  }

  @Test func clipStaysInsideTheVideoAndItsOwnFile() {
    var project = EditProject(sourceDuration: 10)
    var item = clip()
    project.clips = [item]
    #expect(!project.isUntouched)

    item.start = 9.5
    project.setClip(item)
    #expect(project.clips[0].start == 8)

    item.start = -3
    item.duration = 50
    project.setClip(item)
    #expect(project.clips[0].start == 0)
    #expect(project.clips[0].duration == 2)

    item.sourceStart = 1.5
    project.setClip(item)
    #expect(abs(project.clips[0].duration - 0.5) < 0.0001)

    // Cutting the video shorter pulls the clip back in.
    item = clip(start: 7, duration: 2)
    project.setClip(item)
    project.removeSourceRanges([TimeSpan(start: 4, end: 10)])
    #expect(project.clips[0].start + project.clips[0].duration <= project.outputDuration + 0.0001)
  }

  @Test func clipRectFitsAndFills() {
    let render = CGSize(width: 1080, height: 1920)
    var item = clip()
    #expect(item.fitWidth(in: render) == 1)
    #expect(abs(item.fillWidth(in: render) - 1920 * (16.0 / 9) / 1080) < 0.0001)
    item.width = 0.5
    item.x = 0.5
    item.y = 0.25
    let rect = item.rect(in: render)
    #expect(abs(rect.width - 540) < 0.01)
    #expect(abs(rect.height - 303.75) < 0.01)
    #expect(abs(rect.midY - 480) < 0.01)
  }

  @Test func editsSavedBeforeTheNewFieldsStillOpen() throws {
    var project = EditProject(sourceDuration: 10)
    project.split(atOutput: 4)
    project.captions = [.init(start: 0.5, end: 2.5, text: "Hello")]
    project.texts = [.init(text: "Title", start: 0, duration: 2, style: .outline)]
    project.canvas.aspect = .square

    var json = try #require(JSONSerialization.jsonObject(with: JSONEncoder().encode(project)) as? [String: Any])
    json["clips"] = nil
    json["captionFont"] = nil
    var texts = try #require(json["texts"] as? [[String: Any]])
    texts[0]["font"] = nil
    json["texts"] = texts
    let old = try JSONSerialization.data(withJSONObject: json)

    let opened = try JSONDecoder().decode(EditProject.self, from: old)
    #expect(opened == project)
    #expect(opened.segments.count == 2)
    #expect(opened.texts[0].font == .rounded)

    // A font that no longer exists falls back instead of losing the edit.
    texts[0]["font"] = "comicSans"
    json["texts"] = texts
    json["captionFont"] = "comicSans"
    let renamed = try JSONDecoder().decode(EditProject.self, from: JSONSerialization.data(withJSONObject: json))
    #expect(renamed == project)
  }

  @Test func newFieldsSurviveSaving() throws {
    var project = EditProject(sourceDuration: 10)
    project.captionFont = .times
    project.texts = [.init(text: "Title", start: 0, duration: 2, font: .bebas)]
    project.clips = [clip()]
    let opened = try JSONDecoder().decode(EditProject.self, from: JSONEncoder().encode(project))
    #expect(opened == project)
  }

  @Test func everyFontResolvesToItsOwnFace() {
    for font in OverlayFont.allCases {
      let resolved = font.uiFont(size: 40)
      if let name = font.faceName {
        #expect(resolved.fontName == name, "\(font.rawValue) resolved to \(resolved.fontName)")
      }
    }
    #expect(OverlayFont.serif.uiFont(size: 40).fontName != OverlayFont.rounded.uiFont(size: 40).fontName)
    #expect(OverlayFont.classic.uiFont(size: 40).fontName != OverlayFont.rounded.uiFont(size: 40).fontName)
    var spec = OverlaySpec(id: "a", text: "Hello", style: .box, fontSize: 40, maxWidth: 400, center: .zero)
    let rounded = spec.imageKey
    spec.font = .anton
    #expect(spec.imageKey != rounded)
    #expect(OverlayPainter.shared.image(for: spec) != nil)
  }

  @Test func exportDrawsTheClipOverTheVideoOnlyWhileItShows() async throws {
    let folder = FileManager.default.temporaryDirectory.appendingPathComponent("overlay-\(UUID().uuidString)")
    defer { try? FileManager.default.removeItem(at: folder) }
    let mainURL = folder.appendingPathComponent("main.mov")
    let topURL = folder.appendingPathComponent("top.mov")
    try await SampleClip.write(to: mainURL, size: CGSize(width: 360, height: 640), seconds: 4)
    try await SampleClip.write(to: topURL, size: CGSize(width: 640, height: 360), seconds: 2)
    let media = try await SourceMedia.load(url: mainURL)
    let top = try await SourceMedia.load(url: topURL)

    var project = EditProject(sourceDuration: media.duration.seconds)
    var item = EditProject.OverlayClip(
      fileName: "top.mov", title: "Top", start: 1, duration: 1.5, sourceDuration: top.duration.seconds, aspect: 640.0 / 360
    )
    item.volume = 0.5
    project.clips = [item]

    // A missing file leaves the clip out rather than failing.
    let without = try ClipComposer.compose(project: project, media: media, music: nil, burnOverlays: true)
    #expect(without.videoComposition == nil)

    let with = try ClipComposer.compose(project: project, media: media, music: nil, clips: ["top.mov": top], burnOverlays: true)
    #expect(with.composition.tracks(withMediaType: .video).count == 2)
    #expect(with.composition.tracks(withMediaType: .audio).count == 2)
    #expect(with.videoComposition?.instructions.count == 3)
    #expect(abs(with.duration.seconds - 4) < 0.1)

    let plain = try await ClipExporter.export(without) { _ in }
    let layered = try await ClipExporter.export(with) { _ in }
    defer {
      try? FileManager.default.removeItem(at: plain)
      try? FileManager.default.removeItem(at: layered)
    }
    let exported = try await SourceMedia.load(url: layered)
    #expect(exported.uprightSize == CGSize(width: 360, height: 640))
    #expect(abs(exported.duration.seconds - 4) < 0.2)

    // The clip covers the middle band of the frame from 1 s to 2.5 s.
    let inside = CGPoint(x: 20, y: 320)
    let outside = CGPoint(x: 20, y: 560)
    #expect(try await difference(plain, layered, at: 1.7, point: inside) > 40)
    #expect(try await difference(plain, layered, at: 1.7, point: outside) < 30)
    #expect(try await difference(plain, layered, at: 0.4, point: inside) < 30)
    #expect(try await difference(plain, layered, at: 3.3, point: inside) < 30)
  }

  /// How far apart two videos are at one pixel, summed over red, green and blue.
  private func difference(_ first: URL, _ second: URL, at seconds: Double, point: CGPoint) async throws -> Int {
    let a = try await pixel(first, at: seconds, point: point)
    let b = try await pixel(second, at: seconds, point: point)
    return zip(a, b).reduce(0) { $0 + abs($1.0 - $1.1) }
  }

  private func pixel(_ url: URL, at seconds: Double, point: CGPoint) async throws -> [Int] {
    let generator = AVAssetImageGenerator(asset: AVURLAsset(url: url))
    generator.appliesPreferredTrackTransform = true
    generator.requestedTimeToleranceBefore = .zero
    generator.requestedTimeToleranceAfter = .zero
    let image = try await generator.image(at: CMTime(seconds: seconds, preferredTimescale: 600)).image
    var bytes = [UInt8](repeating: 0, count: 4)
    let context = try #require(CGContext(
      data: &bytes, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4, space: CGColorSpaceCreateDeviceRGB(),
      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    ))
    // Move the wanted pixel, counted from the top left, onto the one pixel of the context.
    context.draw(image, in: CGRect(
      x: -point.x, y: -(CGFloat(image.height) - 1 - point.y), width: CGFloat(image.width), height: CGFloat(image.height)
    ))
    return bytes.prefix(3).map(Int.init)
  }
}

@Suite("ScrubMomentum")
struct ScrubMomentumTests {
  @Test func startsAtTheFingerSpeedAndSlows() {
    let glide = ScrubMomentum(origin: 5, velocity: 4)
    #expect(glide.position(after: 0) == 5)
    #expect(glide.velocity(after: 0) == 4)
    // The first few milliseconds move at the speed of the swipe.
    #expect(abs((glide.position(after: 0.01) - 5) / 0.01 - 4) < 0.1)
    #expect(glide.velocity(after: 0.5) < glide.velocity(after: 0.1))
    #expect(glide.position(after: 1) > glide.position(after: 0.5))
  }

  @Test func aFasterSwipeGoesFurther() {
    let slow = ScrubMomentum(origin: 0, velocity: 2)
    let fast = ScrubMomentum(origin: 0, velocity: 6)
    #expect(abs(fast.restingPosition - slow.restingPosition * 3) < 0.0001)
    #expect(fast.position(after: 0.3) > slow.position(after: 0.3))
    let back = ScrubMomentum(origin: 10, velocity: -6)
    #expect(abs((10 - back.restingPosition) - fast.restingPosition) < 0.0001)
  }

  @Test func settlesAtTheRestingPosition() {
    let glide = ScrubMomentum(origin: 2, velocity: 5)
    #expect(!glide.isResting(after: 0.1, scale: 60))
    #expect(glide.isResting(after: 5, scale: 60))
    #expect(abs(glide.position(after: 10) - glide.restingPosition) < 0.001)
    #expect(glide.position(after: 3) <= glide.restingPosition)
  }
}

struct StillClipTests {
  @Test func pictureBecomesASilentVideoOfItsShape() async throws {
    let picture = UIGraphicsImageRenderer(size: CGSize(width: 301, height: 150)).image { context in
      UIColor.red.setFill()
      context.fill(CGRect(x: 0, y: 0, width: 301, height: 150))
    }
    let data = try #require(picture.pngData())
    let url = FileManager.default.temporaryDirectory.appendingPathComponent("still-test-\(UUID().uuidString).mov")
    defer { try? FileManager.default.removeItem(at: url) }
    try await StillClip.write(data, to: url, seconds: 10)
    let media = try await SourceMedia.load(url: url)
    #expect(abs(media.duration.seconds - 10) < 0.5)
    #expect(media.audioTrack == nil)
    #expect(abs(media.uprightSize.width / media.uprightSize.height - 301.0 / 150.0) < 0.05)
    #expect(Int(media.uprightSize.width) % 2 == 0)
  }

  @Test func unreadableDataIsRefused() async {
    let url = FileManager.default.temporaryDirectory.appendingPathComponent("still-bad-\(UUID().uuidString).mov")
    await #expect(throws: (any Error).self) {
      try await StillClip.write(Data([1, 2, 3]), to: url, seconds: 3)
    }
  }
}

struct ClipAnimationTests {
  private func clip(intro: EditProject.ClipAnimation?, outro: EditProject.ClipAnimation?) -> EditProject.OverlayClip {
    var clip = EditProject.OverlayClip(fileName: "a.mov", title: "A", start: 2, duration: 4, sourceDuration: 4, aspect: 1)
    clip.intro = intro
    clip.outro = outro
    return clip
  }

  @Test func everyAnimationStartsHiddenAndEndsInPlace() {
    for animation in EditProject.ClipAnimation.allCases {
      #expect(animation.pose(progress: 0).opacity == 0, "\(animation)")
      let end = animation.pose(progress: 1)
      #expect(abs(end.opacity - 1) < 0.001 && abs(end.scale - 1) < 0.001, "\(animation)")
      #expect(abs(end.dx) < 0.001 && abs(end.dy) < 0.001 && abs(end.blur) < 0.001, "\(animation)")
    }
  }

  @Test func popGoesPastItsSizeAndComesBack() {
    let largest = stride(from: 0.0, through: 1, by: 0.02).map { EditProject.ClipAnimation.pop.pose(progress: $0).scale }.max() ?? 0
    #expect(largest > 1.01 && largest < 1.12)
  }

  @Test func clipAnimatesOnlyAtItsEnds() {
    let animated = clip(intro: .rise, outro: .fade)
    #expect(animated.pose(at: 2.1).dy > 0)
    #expect(animated.pose(at: 4).isResting)
    #expect(animated.pose(at: 5.9).opacity < 0.5)
    #expect(animated.pose(at: 5.9).dy == 0)
    #expect(clip(intro: nil, outro: nil).pose(at: 2).isResting)
  }

  @Test func shortClipSplitsItsTimeBetweenBothEnds() {
    var short = clip(intro: .fade, outro: .fade)
    short.duration = 0.4
    #expect(short.animationDuration == 0.2)
    #expect(abs(short.pose(at: 2.2).opacity - 1) < 0.001)
  }

  /// Brightness of the middle pixel of a white clip drawn over black, at `time`.
  private func brightness(_ animated: EditProject.OverlayClip, at time: Double) -> Double {
    let size = CGSize(width: 200, height: 200)
    let range = CMTimeRange(start: .zero, duration: CMTime(seconds: 10, preferredTimescale: 600))
    let instruction = CanvasInstruction(
      timeRange: range, trackID: 1, orientation: .up, canvas: EditProject.Canvas(), renderSize: size,
      layers: [CanvasInstruction.Layer(trackID: 10, range: range, orientation: .up, clip: animated)], overlays: nil
    )
    let frame = CGRect(origin: .zero, size: size)
    let image = CanvasCompositor.compose(
      CIImage(color: .black).cropped(to: frame), layers: [CIImage(color: .white).cropped(to: frame)],
      instruction: instruction, time: time
    )
    var pixel = [UInt8](repeating: 0, count: 4)
    CIContext(options: [.workingColorSpace: NSNull()]).render(
      image, toBitmap: &pixel, rowBytes: 4, bounds: CGRect(x: 100, y: 100, width: 1, height: 1),
      format: .RGBA8, colorSpace: nil
    )
    return Double(pixel[0]) / 255
  }

  @Test func exportedFramesFadeTheClipInAndOut() {
    let animated = clip(intro: .fade, outro: .fade)
    #expect(brightness(animated, at: 2.0) < 0.05)
    let half = brightness(animated, at: 2.25)
    #expect(half > 0.3 && half < 0.7)
    #expect(brightness(animated, at: 4) > 0.95)
    #expect(brightness(animated, at: 5.95) < 0.2)
    #expect(brightness(clip(intro: nil, outro: nil), at: 2.0) > 0.95)
  }

  @Test func clipSavedBeforeAnimationsStillOpens() throws {
    let saved = try JSONEncoder().encode(clip(intro: nil, outro: nil))
    var fields = try #require(try JSONSerialization.jsonObject(with: saved) as? [String: Any])
    fields["intro"] = nil
    fields["outro"] = nil
    let opened = try JSONDecoder().decode(EditProject.OverlayClip.self, from: JSONSerialization.data(withJSONObject: fields))
    #expect(opened.intro == nil && opened.outro == nil)
    let kept = try JSONDecoder().decode(EditProject.OverlayClip.self, from: JSONEncoder().encode(clip(intro: .pop, outro: .blur)))
    #expect(kept.intro == .pop && kept.outro == .blur)
  }
}

struct SoundEffectTests {
  @Test func everyEffectIsAShortSoundThatStartsAndEndsQuietly() {
    for effect in EditProject.SoundEffect.allCases {
      let samples = SoundLibrary.samples(for: effect)
      let seconds = Double(samples.count) / SoundLibrary.sampleRate
      #expect(seconds > 0.12 && seconds < 1, "\(effect)")
      let peak = samples.map(abs).max() ?? 0
      #expect(peak > 0.8 && peak <= 1, "\(effect)")
      #expect(abs(samples[0]) < 0.01 && abs(samples[samples.count - 1]) < 0.01, "\(effect)")
      #expect(samples == SoundLibrary.samples(for: effect), "\(effect)")
    }
  }

  @Test func animationBringsItsSoundAtTheRightMoments() {
    var clip = EditProject.OverlayClip(fileName: "a.mov", title: "A", start: 2, duration: 4, sourceDuration: 4, aspect: 1)
    #expect(clip.soundCues.isEmpty)
    clip.introSound = EditProject.ClipAnimation.pop.sound
    clip.outroSound = .whoosh
    #expect(clip.soundCues == [
      EditProject.SoundCue(effect: .pop, time: 2), EditProject.SoundCue(effect: .whoosh, time: 5.5),
    ])
    #expect(EditProject.ClipAnimation.fade.sound == nil)
  }

  @Test func effectsAreMixedIntoTheEditOnSharedTracks() async throws {
    let url = FileManager.default.temporaryDirectory.appendingPathComponent("effects-\(UUID().uuidString).mov")
    defer { try? FileManager.default.removeItem(at: url) }
    try await SampleClip.write(to: url, size: CGSize(width: 360, height: 640), seconds: 4)
    let media = try await SourceMedia.load(url: url)
    let effects = await SoundLibrary.load(Set(EditProject.SoundEffect.allCases))
    #expect(effects.count == EditProject.SoundEffect.allCases.count)

    var first = EditProject.OverlayClip(fileName: "missing.mov", title: "A", start: 0.5, duration: 2, sourceDuration: 2, aspect: 1)
    first.introSound = .pop
    first.outroSound = .ding
    var second = first
    second.id = UUID()
    second.start = 2.2
    second.duration = 1
    second.introSound = .whoosh
    second.outroSound = nil
    var project = EditProject(sourceDuration: media.duration.seconds)
    project.clips = [first, second]

    let silent = try ClipComposer.compose(project: project, media: media, music: nil, burnOverlays: false)
    #expect(silent.composition.tracks(withMediaType: .audio).count == 1)
    // Pop at 0.5 and ding at 2.0 share a track; the whoosh at 2.2 overlaps the ding and needs a second.
    let loud = try ClipComposer.compose(project: project, media: media, music: nil, effects: effects, burnOverlays: false)
    #expect(loud.composition.tracks(withMediaType: .audio).count == 3)
    #expect(loud.audioMix?.inputParameters.count == 3)
    #expect(abs(loud.duration.seconds - 4) < 0.1)
  }
}
