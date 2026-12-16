import Foundation

/// A stretch of time in seconds.
nonisolated struct TimeSpan: Codable, Sendable, Equatable, Hashable {
  var start: Double
  var end: Double

  var duration: Double { end - start }
  var middle: Double { (start + end) / 2 }

  func contains(_ time: Double) -> Bool { time >= start && time < end }
}

/// How captions and titles are drawn.
nonisolated enum OverlayStyle: String, Codable, CaseIterable, Sendable, Identifiable {
  /// White text on a black rounded box.
  case box
  /// White text with a black outline.
  case outline
  /// Outline text where the word being spoken turns yellow.
  case highlight

  var id: String { rawValue }

  var title: String {
    switch self {
    case .box: "Box"
    case .outline: "Outline"
    case .highlight: "Highlight"
    }
  }
}

/// The typeface of captions and titles.
nonisolated enum OverlayFont: String, Codable, CaseIterable, Sendable, Identifiable {
  case rounded, classic, montserrat, poppins, bebas, anton, condensed, futura, avenir, serif, times, georgia, typewriter, courier, marker

  var id: String { rawValue }

  var title: String {
    switch self {
    case .rounded: "Rounded"
    case .classic: "Classic"
    case .montserrat: "Montserrat"
    case .poppins: "Poppins"
    case .bebas: "Bebas"
    case .anton: "Anton"
    case .condensed: "Condensed"
    case .futura: "Futura"
    case .avenir: "Avenir"
    case .serif: "Serif"
    case .times: "Times"
    case .georgia: "Georgia"
    case .typewriter: "Typewriter"
    case .courier: "Courier"
    case .marker: "Marker"
    }
  }

  /// PostScript name of the face. Nil for the three that come from the system font.
  var faceName: String? {
    switch self {
    case .rounded, .classic, .serif: nil
    case .montserrat: "Montserrat-ExtraBold"
    case .poppins: "Poppins-Bold"
    case .bebas: "BebasNeue-Regular"
    case .anton: "Anton-Regular"
    case .condensed: "HelveticaNeue-CondensedBlack"
    case .futura: "Futura-Bold"
    case .avenir: "AvenirNext-Heavy"
    case .times: "TimesNewRomanPS-BoldMT"
    case .georgia: "Georgia-Bold"
    case .typewriter: "AmericanTypewriter-Bold"
    case .courier: "CourierNewPS-BoldMT"
    case .marker: "MarkerFelt-Wide"
    }
  }
}

/// Everything done to one recording. The movie file is never changed; this is applied at playback and export.
nonisolated struct EditProject: Codable, Sendable, Equatable {
  /// A piece of the original movie, played at `speed`.
  struct Segment: Codable, Sendable, Equatable, Identifiable {
    var id = UUID()
    var sourceStart: Double
    var sourceEnd: Double
    var speed: Double = 1

    var source: TimeSpan { TimeSpan(start: sourceStart, end: sourceEnd) }
    var outputDuration: Double { (sourceEnd - sourceStart) / speed }
  }

  /// One caption, timed against the original movie so it follows the speech through cuts and speed changes.
  struct CaptionLine: Codable, Sendable, Equatable, Identifiable {
    var id = UUID()
    var start: Double
    var end: Double
    var text: String
    /// Time of each word, when the transcriber gave one per word of `text`.
    var wordTimes: [TimeSpan] = []
  }

  /// A title placed by hand, timed against the edited video.
  struct TextItem: Codable, Sendable, Equatable, Identifiable {
    var id = UUID()
    var text: String
    var start: Double
    var duration: Double
    /// Centre, as a fraction of the frame. `y` grows downwards.
    var x: Double = 0.5
    var y: Double = 0.3
    var scale: Double = 1
    var style: OverlayStyle = .box
    var font: OverlayFont = .rounded

    var span: TimeSpan { TimeSpan(start: start, end: start + duration) }
  }

  /// Another video shown on top of the recording, like a screen capture. Timed against the edited video.
  /// How an overlay clip arrives or leaves. Leaving plays the same move backwards.
  enum ClipAnimation: String, Codable, Sendable, CaseIterable {
    case fade, pop, blur, rise, drop, slide, zoom

    /// Seconds an animation takes. A short clip gives each end at most half of itself.
    static let duration = 0.5

    var title: String {
      switch self {
      case .fade: "Fade"
      case .pop: "Pop"
      case .blur: "Blur"
      case .rise: "Rise"
      case .drop: "Drop"
      case .slide: "Slide"
      case .zoom: "Zoom"
      }
    }

    /// The clip `progress` of the way in: 0 is not there yet, 1 is in place.
    func pose(progress: Double) -> ClipPose {
      let p = min(max(progress, 0), 1)
      let settle = Self.spring(p)
      let quick = Self.ease(min(1, p * 2.5))
      var pose = ClipPose()
      switch self {
      case .fade:
        pose.opacity = Self.ease(p)
      case .pop:
        pose.scale = 0.6 + 0.4 * Self.bounce(p)
        pose.opacity = quick
      case .blur:
        pose.blur = (1 - settle) * 0.08
        pose.scale = 1.08 - 0.08 * settle
        pose.opacity = Self.ease(min(1, p * 1.6))
      case .rise:
        pose.dy = (1 - settle) * 0.2
        pose.opacity = quick
      case .drop:
        pose.dy = -(1 - settle) * 0.2
        pose.opacity = quick
      case .slide:
        pose.dx = (1 - settle) * 0.5
        pose.opacity = quick
      case .zoom:
        pose.scale = 1.5 - 0.5 * settle
        pose.opacity = quick
      }
      return pose
    }

    /// The sound that suits the move. Picking an animation picks this too; it can be changed after.
    var sound: SoundEffect? {
      switch self {
      case .fade: nil
      case .pop: .pop
      case .blur, .zoom: .whoosh
      case .rise, .drop, .slide: .swish
      }
    }

    private static func ease(_ p: Double) -> Double { p * p * (3 - 2 * p) }

    /// A spring that settles without overshoot, like the system's default.
    private static func spring(_ p: Double) -> Double {
      let k = 8.0
      return (1 - (1 + k * p) * exp(-k * p)) / (1 - (1 + k) * exp(-k))
    }

    /// A spring that goes a little past and comes back.
    private static func bounce(_ p: Double) -> Double {
      (1 - exp(-6 * p) * cos(9 * p)) / (1 - exp(-6) * cos(9))
    }
  }

  /// A short sound that can go with an overlay clip arriving or leaving.
  enum SoundEffect: String, Codable, Sendable, CaseIterable {
    case pop, bubble, whoosh, swish, click, ding

    var title: String {
      switch self {
      case .pop: "Pop"
      case .bubble: "Bubble"
      case .whoosh: "Whoosh"
      case .swish: "Swish"
      case .click: "Click"
      case .ding: "Ding"
      }
    }
  }

  /// A sound effect and the moment of the edited video it starts.
  struct SoundCue: Sendable, Equatable {
    var effect: SoundEffect
    var time: Double
  }

  /// How an overlay clip is drawn at one moment, relative to its resting place.
  struct ClipPose: Sendable, Equatable {
    var opacity = 1.0
    var scale = 1.0
    /// Offset as a fraction of the frame's width and height. `dy` grows downwards.
    var dx = 0.0
    var dy = 0.0
    /// Blur radius as a fraction of the clip's shorter side.
    var blur = 0.0

    var isResting: Bool { self == ClipPose() }
  }

  struct OverlayClip: Codable, Sendable, Equatable, Identifiable {
    static let minimumDuration = 0.3
    /// Corner rounding, as a fraction of the shorter side.
    static let cornerFraction = 0.04

    var id = UUID()
    /// File inside the recording's folder.
    var fileName: String
    var title: String
    var start: Double
    var duration: Double
    /// Where in its own file the clip starts playing.
    var sourceStart: Double = 0
    var sourceDuration: Double
    /// Centre, as a fraction of the frame. `y` grows downwards.
    var x: Double = 0.5
    var y: Double = 0.5
    /// Width as a fraction of the frame width.
    var width: Double = 1
    /// Width divided by height of the clip's picture.
    var aspect: Double
    /// Its own sound. Off by default so the voice stays clear.
    var volume: Double = 0
    /// Optional so edits saved before animations existed still open.
    var intro: ClipAnimation?
    var outro: ClipAnimation?
    var introSound: SoundEffect?
    var outroSound: SoundEffect?

    /// When this clip's sound effects start.
    var soundCues: [SoundCue] {
      var cues: [SoundCue] = []
      if let introSound { cues.append(SoundCue(effect: introSound, time: start)) }
      if let outroSound { cues.append(SoundCue(effect: outroSound, time: start + duration - animationDuration)) }
      return cues
    }

    /// Seconds each animation gets in this clip.
    var animationDuration: Double { min(ClipAnimation.duration, duration / 2) }

    /// How the clip is drawn at `time` of the edited video.
    func pose(at time: Double) -> ClipPose {
      let length = animationDuration
      guard length > 0 else { return ClipPose() }
      let sinceStart = time - start
      let untilEnd = start + duration - time
      if let intro, sinceStart < length { return intro.pose(progress: sinceStart / length) }
      if let outro, untilEnd < length { return outro.pose(progress: untilEnd / length) }
      return ClipPose()
    }

    var span: TimeSpan { TimeSpan(start: start, end: start + duration) }

    /// Where it is drawn in a frame of `render` pixels, y growing downwards.
    func rect(in render: CGSize) -> CGRect {
      let width = render.width * self.width
      let height = width / max(aspect, 0.01)
      return CGRect(x: render.width * x - width / 2, y: render.height * y - height / 2, width: width, height: height)
    }

    /// The width that shows the whole clip inside the frame.
    func fitWidth(in render: CGSize) -> Double {
      guard render.width > 0 else { return 1 }
      return min(1, render.height * aspect / render.width)
    }

    /// The width that covers the whole frame.
    func fillWidth(in render: CGSize) -> Double {
      guard render.width > 0 else { return 1 }
      return max(1, render.height * aspect / render.width)
    }
  }

  struct MusicTrack: Codable, Sendable, Equatable {
    /// File inside the recording's folder.
    var fileName: String
    var title: String
    var volume: Double = 0.25
    var fadeOut = true
  }

  enum Aspect: String, Codable, CaseIterable, Sendable, Identifiable {
    case original, portrait9x16, square, portrait4x5, landscape16x9

    var id: String { rawValue }

    var title: String {
      switch self {
      case .original: "Original"
      case .portrait9x16: "9:16"
      case .square: "1:1"
      case .portrait4x5: "4:5"
      case .landscape16x9: "16:9"
      }
    }

    /// Width divided by height.
    var ratio: Double? {
      switch self {
      case .original: nil
      case .portrait9x16: 9.0 / 16.0
      case .square: 1
      case .portrait4x5: 4.0 / 5.0
      case .landscape16x9: 16.0 / 9.0
      }
    }
  }

  enum FrameMode: String, Codable, CaseIterable, Sendable {
    /// The video covers the frame; what doesn't fit is cropped.
    case fill
    /// The whole video is visible; the rest of the frame is background.
    case fit
  }

  enum Background: String, Codable, CaseIterable, Sendable {
    /// The same video, enlarged and blurred.
    case blur
    case black
  }

  struct Canvas: Codable, Sendable, Equatable {
    var aspect: Aspect = .original
    var mode: FrameMode = .fit
    /// Where the crop sits in fill mode, -1...1 on each axis. 0 is centred.
    var offsetX: Double = 0
    var offsetY: Double = 0
    var background: Background = .blur
    /// 0...1.
    var blurStrength: Double = 0.6
  }

  static let minimumSegment = 0.1
  static let speeds: [Double] = [0.5, 0.75, 1, 1.25, 1.5, 2]

  var sourceDuration: Double
  var segments: [Segment]

  var captions: [CaptionLine] = []
  var captionsEnabled = true
  var captionStyle: OverlayStyle = .box
  var captionFont: OverlayFont = .rounded
  /// Multiplier on the standard caption size.
  var captionSize: Double = 1
  /// Vertical centre of captions as a fraction of the frame height.
  var captionY: Double = 0.78

  var texts: [TextItem] = []
  var clips: [OverlayClip] = []
  var music: MusicTrack?
  var voiceVolume: Double = 1
  var canvas = Canvas()

  init(sourceDuration: Double) {
    self.sourceDuration = sourceDuration
    segments = [Segment(sourceStart: 0, sourceEnd: sourceDuration)]
  }

  // MARK: Time

  var outputDuration: Double {
    segments.reduce(0) { $0 + $1.outputDuration }
  }

  /// Where each segment starts in the edited video.
  var segmentStarts: [Double] {
    var starts: [Double] = []
    var cursor = 0.0
    for segment in segments {
      starts.append(cursor)
      cursor += segment.outputDuration
    }
    return starts
  }

  func outputSpan(of id: Segment.ID) -> TimeSpan? {
    guard let index = segments.firstIndex(where: { $0.id == id }) else { return nil }
    let start = segmentStarts[index]
    return TimeSpan(start: start, end: start + segments[index].outputDuration)
  }

  /// The segment playing at `time` in the edited video. The very end belongs to the last segment.
  func segmentIndex(atOutput time: Double) -> Int? {
    guard !segments.isEmpty else { return nil }
    var cursor = 0.0
    for (index, segment) in segments.enumerated() {
      let end = cursor + segment.outputDuration
      if time < end { return index }
      cursor = end
    }
    return segments.count - 1
  }

  func sourceTime(forOutput time: Double) -> Double {
    guard let index = segmentIndex(atOutput: time) else { return 0 }
    let segment = segments[index]
    let local = min(max(time - segmentStarts[index], 0), segment.outputDuration)
    return segment.sourceStart + local * segment.speed
  }

  /// Nil when that moment of the original was cut out.
  func outputTime(forSource time: Double) -> Double? {
    let starts = segmentStarts
    for (index, segment) in segments.enumerated() where segment.source.contains(time) {
      return starts[index] + (time - segment.sourceStart) / segment.speed
    }
    return nil
  }

  // MARK: Cutting

  /// Cuts the segment under `time` in two. False when the cut would leave a sliver.
  @discardableResult
  mutating func split(atOutput time: Double) -> Bool {
    guard let index = segmentIndex(atOutput: time) else { return false }
    let segment = segments[index]
    let cut = sourceTime(forOutput: time)
    guard cut - segment.sourceStart >= Self.minimumSegment, segment.sourceEnd - cut >= Self.minimumSegment else { return false }
    let first = Segment(id: segment.id, sourceStart: segment.sourceStart, sourceEnd: cut, speed: segment.speed)
    let second = Segment(sourceStart: cut, sourceEnd: segment.sourceEnd, speed: segment.speed)
    segments.replaceSubrange(index...index, with: [first, second])
    clampOverlays()
    return true
  }

  /// Removes a segment. The last one stays, a video needs something in it.
  @discardableResult
  mutating func delete(segment id: Segment.ID) -> Bool {
    guard segments.count > 1, let index = segments.firstIndex(where: { $0.id == id }) else { return false }
    segments.remove(at: index)
    clampOverlays()
    return true
  }

  mutating func trim(segment id: Segment.ID, sourceStart: Double? = nil, sourceEnd: Double? = nil) {
    guard let index = segments.firstIndex(where: { $0.id == id }) else { return }
    var segment = segments[index]
    if let sourceStart {
      segment.sourceStart = min(max(sourceStart, 0), segment.sourceEnd - Self.minimumSegment)
    }
    if let sourceEnd {
      segment.sourceEnd = max(min(sourceEnd, sourceDuration), segment.sourceStart + Self.minimumSegment)
    }
    segments[index] = segment
    clampOverlays()
  }

  /// `id` nil changes every segment.
  mutating func setSpeed(_ speed: Double, for id: Segment.ID?) {
    for index in segments.indices where id == nil || segments[index].id == id {
      segments[index].speed = speed
    }
    clampOverlays()
  }

  /// Cuts these stretches of the original out of every segment. Returns the seconds of video removed.
  @discardableResult
  mutating func removeSourceRanges(_ ranges: [TimeSpan]) -> Double {
    let before = outputDuration
    var result: [Segment] = []
    for segment in segments {
      var pieces = [segment.source]
      for range in ranges {
        pieces = pieces.flatMap { piece -> [TimeSpan] in
          guard range.start < piece.end, range.end > piece.start else { return [piece] }
          var left: [TimeSpan] = []
          if range.start > piece.start { left.append(TimeSpan(start: piece.start, end: range.start)) }
          if range.end < piece.end { left.append(TimeSpan(start: range.end, end: piece.end)) }
          return left
        }
      }
      pieces = pieces.filter { $0.duration >= Self.minimumSegment }
      for (offset, piece) in pieces.enumerated() {
        result.append(Segment(id: offset == 0 ? segment.id : UUID(), sourceStart: piece.start, sourceEnd: piece.end, speed: segment.speed))
      }
    }
    guard !result.isEmpty else { return 0 }
    segments = result
    clampOverlays()
    return before - outputDuration
  }

  /// Back to the whole original, uncut.
  mutating func resetCuts() {
    segments = [Segment(sourceStart: 0, sourceEnd: sourceDuration)]
    clampOverlays()
  }

  private mutating func clampOverlays() {
    let total = outputDuration
    for index in texts.indices {
      texts[index].duration = min(max(texts[index].duration, 0.3), max(total, 0.3))
      texts[index].start = min(max(texts[index].start, 0), max(0, total - texts[index].duration))
    }
    let shortest = OverlayClip.minimumDuration
    for index in clips.indices {
      var clip = clips[index]
      clip.sourceStart = min(max(clip.sourceStart, 0), max(0, clip.sourceDuration - shortest))
      clip.duration = min(max(clip.duration, shortest), max(clip.sourceDuration - clip.sourceStart, shortest), max(total, shortest))
      clip.start = min(max(clip.start, 0), max(0, total - clip.duration))
      clips[index] = clip
    }
  }

  /// Puts a changed overlay clip back, kept inside its own file and inside the video.
  mutating func setClip(_ clip: OverlayClip) {
    guard let index = clips.firstIndex(where: { $0.id == clip.id }) else { return }
    clips[index] = clip
    clampOverlays()
  }

  mutating func moveText(_ id: TextItem.ID, start: Double? = nil, duration: Double? = nil) {
    guard let index = texts.firstIndex(where: { $0.id == id }) else { return }
    if let duration { texts[index].duration = duration }
    if let start { texts[index].start = start }
    clampOverlays()
  }

  // MARK: Captions

  /// A caption as it plays in the edited video.
  struct ResolvedCaption: Sendable, Equatable, Identifiable {
    var id: String
    var lineID: CaptionLine.ID
    var span: TimeSpan
    var words: [String]
    var wordSpans: [TimeSpan]

    var text: String { words.joined(separator: " ") }

    /// The word being spoken at `time`, for the highlight style.
    func activeWord(at time: Double) -> Int? {
      guard !words.isEmpty else { return nil }
      if let index = wordSpans.lastIndex(where: { time >= $0.start }) { return index }
      return 0
    }
  }

  /// Caption lines carried through the cuts and speed changes, in playing order.
  func resolvedCaptions() -> [ResolvedCaption] {
    var resolved: [ResolvedCaption] = []
    let starts = segmentStarts
    for (index, segment) in segments.enumerated() {
      let toOutput: (Double) -> Double = { source in
        starts[index] + (min(max(source, segment.sourceStart), segment.sourceEnd) - segment.sourceStart) / segment.speed
      }
      for line in captions where line.start < segment.sourceEnd && line.end > segment.sourceStart {
        let all = Self.timedWords(of: line)
        let timed = all.filter { segment.source.contains($0.span.middle) }
        guard let first = timed.first, let last = timed.last else { continue }
        // The line may be held a little past its last word so it can be read.
        let end = last.span == all.last?.span ? max(last.span.end, line.end) : last.span.end
        let piece = ResolvedCaption(
          id: "\(line.id.uuidString)-\(segment.id.uuidString)",
          lineID: line.id,
          span: TimeSpan(start: toOutput(first.span.start), end: toOutput(end)),
          words: timed.map(\.word),
          wordSpans: timed.map { TimeSpan(start: toOutput($0.span.start), end: toOutput($0.span.end)) }
        )
        // A pause cut out of the middle of a line leaves two halves that now touch; show them as one.
        if var previous = resolved.last, previous.lineID == line.id, piece.span.start - previous.span.end < 0.08 {
          previous.span.end = piece.span.end
          previous.words += piece.words
          previous.wordSpans += piece.wordSpans
          resolved[resolved.count - 1] = previous
        } else {
          resolved.append(piece)
        }
      }
    }
    return resolved.filter { $0.span.duration > 0.05 }
  }

  /// Each word of the line with its time. Uses the transcriber's timing when it still matches the text,
  /// otherwise spreads the words evenly, so hand-edited lines keep working.
  static func timedWords(of line: CaptionLine) -> [(word: String, span: TimeSpan)] {
    let words = line.text.split(whereSeparator: \.isWhitespace).map(String.init)
    guard !words.isEmpty else { return [] }
    if line.wordTimes.count == words.count {
      return zip(words, line.wordTimes).map { (word: $0, span: $1) }
    }
    let step = (line.end - line.start) / Double(words.count)
    return words.enumerated().map { index, word in
      (word: word, span: TimeSpan(start: line.start + step * Double(index), end: line.start + step * Double(index + 1)))
    }
  }

  // MARK: What the export needs

  var hasCuts: Bool {
    !(segments.count == 1 && segments[0].sourceStart <= 0.001 && segments[0].sourceEnd >= sourceDuration - 0.001 && segments[0].speed == 1)
  }

  var showsCaptions: Bool { captionsEnabled && !captions.isEmpty }
  var hasOverlays: Bool { showsCaptions || !texts.isEmpty }
  var changesFrame: Bool { canvas.aspect != .original }

  /// True when the edited video is the original file, so it can be shared without rendering.
  var isUntouched: Bool {
    !hasCuts && !hasOverlays && !changesFrame && clips.isEmpty && music == nil && voiceVolume == 1
  }

  /// Pixel size of the edited video for a source of `source` pixels (already upright).
  func renderSize(source: CGSize) -> CGSize {
    guard let ratio = canvas.aspect.ratio else { return source }
    let short = min(source.width, source.height)
    let size = ratio >= 1 ? CGSize(width: short * ratio, height: short) : CGSize(width: short, height: short / ratio)
    return CGSize(width: Self.even(size.width), height: Self.even(size.height))
  }

  private static func even(_ value: Double) -> Double {
    (value / 2).rounded() * 2
  }
}

// Saved edits from before a field existed must still open, so every field falls back to its default.
nonisolated extension EditProject {
  init(from decoder: any Decoder) throws {
    let values = try decoder.container(keyedBy: CodingKeys.self)
    let sourceDuration = try values.decode(Double.self, forKey: .sourceDuration)
    self.init(sourceDuration: sourceDuration)
    segments = try values.decodeIfPresent([Segment].self, forKey: .segments) ?? segments
    captions = try values.decodeIfPresent([CaptionLine].self, forKey: .captions) ?? captions
    captionsEnabled = try values.decodeIfPresent(Bool.self, forKey: .captionsEnabled) ?? captionsEnabled
    captionStyle = try values.decodeIfPresent(OverlayStyle.self, forKey: .captionStyle) ?? captionStyle
    captionFont = (try? values.decodeIfPresent(OverlayFont.self, forKey: .captionFont)) ?? captionFont
    captionSize = try values.decodeIfPresent(Double.self, forKey: .captionSize) ?? captionSize
    captionY = try values.decodeIfPresent(Double.self, forKey: .captionY) ?? captionY
    texts = try values.decodeIfPresent([TextItem].self, forKey: .texts) ?? texts
    clips = try values.decodeIfPresent([OverlayClip].self, forKey: .clips) ?? clips
    music = try values.decodeIfPresent(MusicTrack.self, forKey: .music)
    voiceVolume = try values.decodeIfPresent(Double.self, forKey: .voiceVolume) ?? voiceVolume
    canvas = try values.decodeIfPresent(Canvas.self, forKey: .canvas) ?? canvas
  }
}

nonisolated extension EditProject.TextItem {
  init(from decoder: any Decoder) throws {
    let values = try decoder.container(keyedBy: CodingKeys.self)
    self.init(
      text: try values.decode(String.self, forKey: .text),
      start: try values.decode(Double.self, forKey: .start),
      duration: try values.decode(Double.self, forKey: .duration)
    )
    id = try values.decodeIfPresent(UUID.self, forKey: .id) ?? id
    x = try values.decodeIfPresent(Double.self, forKey: .x) ?? x
    y = try values.decodeIfPresent(Double.self, forKey: .y) ?? y
    scale = try values.decodeIfPresent(Double.self, forKey: .scale) ?? scale
    style = try values.decodeIfPresent(OverlayStyle.self, forKey: .style) ?? style
    // A font that was later removed from the app falls back to the default.
    font = (try? values.decodeIfPresent(OverlayFont.self, forKey: .font)) ?? font
  }
}
