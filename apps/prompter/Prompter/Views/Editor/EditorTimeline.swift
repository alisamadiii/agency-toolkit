import SwiftUI

/// The edit laid out in time. The playhead stays in the middle; dragging moves the video under it
/// and a swipe keeps it gliding, pinching zooms. Tap a clip to select it, then drag its yellow ends to trim.
struct EditorTimeline: View {
  var model: EditorModel

  /// Points per second.
  @State private var zoom: Double = 60
  @State private var scrubOrigin: Double?
  @State private var zoomOrigin: Double?
  @State private var trimOrigin: Double?
  @State private var textOrigin: EditProject.TextItem?
  @State private var clipOrigin: EditProject.OverlayClip?
  @State private var glide: Task<Void, Never>?

  private let videoHeight: CGFloat = 56
  private let chipHeight: CGFloat = 24
  static let clipHeight: CGFloat = 34

  var body: some View {
    GeometryReader { proxy in
      let width = proxy.size.width
      VStack(spacing: 5) {
        ruler(width: width)
        if !model.project.texts.isEmpty { textTrack(width: width) }
        if !model.project.clips.isEmpty { clipTrack(width: width) }
        videoTrack(width: width)
        if !model.overlays.captions.isEmpty { captionTrack(width: width) }
        if let music = model.project.music { musicTrack(music, width: width) }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .overlay {
        Capsule()
          .fill(.white)
          .frame(width: 2)
          .shadow(color: .black.opacity(0.6), radius: 2)
          .padding(.vertical, 2)
          .allowsHitTesting(false)
      }
      .contentShape(Rectangle())
      .gesture(scrubGesture)
      .simultaneousGesture(zoomGesture)
      // A finger put down on a gliding timeline stops it, like a scroll view.
      .simultaneousGesture(DragGesture(minimumDistance: 0).onChanged { _ in stopGlide() })
      .clipped()
    }
    .onDisappear { stopGlide() }
  }

  private func x(_ time: Double, _ width: CGFloat) -> CGFloat {
    width / 2 + (time - model.time) * zoom
  }

  // MARK: Gestures

  /// While the timeline moves, the player may show a frame up to this many seconds off, so the picture keeps up.
  private var movingTolerance: Double { min(max(3 / zoom, 1.0 / 30), 0.25) }

  private var scrubGesture: some Gesture {
    DragGesture(minimumDistance: 1)
      .onChanged { value in
        if scrubOrigin == nil {
          stopGlide()
          // Start from where the finger is now, so the first move is not a jump.
          scrubOrigin = model.time + value.translation.width / zoom
          model.beginScrub()
        }
        model.seek(to: (scrubOrigin ?? 0) - value.translation.width / zoom, tolerance: movingTolerance)
      }
      .onEnded { value in
        scrubOrigin = nil
        startGlide(pointsPerSecond: -value.velocity.width)
      }
  }

  /// Carries on at the speed of the swipe and slows to a stop.
  private func startGlide(pointsPerSecond: Double) {
    let momentum = ScrubMomentum(origin: model.time, velocity: pointsPerSecond / zoom)
    guard abs(pointsPerSecond) > 80 else {
      model.endScrub()
      return
    }
    let scale = zoom
    glide = Task {
      let clock = ContinuousClock()
      let began = clock.now
      while !Task.isCancelled {
        try? await Task.sleep(for: .milliseconds(8))
        if Task.isCancelled { return }
        let elapsed = Double((clock.now - began).components.attoseconds) / 1e18 + Double((clock.now - began).components.seconds)
        let target = momentum.position(after: elapsed)
        let resting = momentum.isResting(after: elapsed, scale: scale)
        let hitEnd = target <= 0 || target >= model.duration
        model.seek(to: target, tolerance: resting || hitEnd ? 0 : movingTolerance)
        if resting || hitEnd { break }
      }
      glide = nil
      model.endScrub()
    }
  }

  private func stopGlide() {
    guard let glide else { return }
    glide.cancel()
    self.glide = nil
    model.endScrub()
  }

  private var zoomGesture: some Gesture {
    MagnifyGesture()
      .onChanged { value in
        if zoomOrigin == nil { zoomOrigin = zoom }
        zoom = min(max((zoomOrigin ?? 60) * value.magnification, 12), 320)
      }
      .onEnded { _ in zoomOrigin = nil }
  }

  // MARK: Ruler

  private func ruler(width: CGFloat) -> some View {
    Canvas { context, size in
      let step = [0.5, 1, 2, 5, 10, 30, 60, 120].first { $0 * zoom >= 56 } ?? 300
      let first = max(0, ((model.time - width / 2 / zoom) / step).rounded(.down) * step)
      var tick = first
      while tick <= model.duration, x(tick, width) < size.width {
        let position = x(tick, width)
        let label = step < 1 ? tick.preciseClock : tick.clock
        context.draw(
          Text(label).font(.system(size: 9, weight: .medium).monospacedDigit()).foregroundStyle(.white.opacity(0.45)),
          at: CGPoint(x: position, y: size.height / 2)
        )
        tick += step
      }
    }
    .frame(height: 12)
    .allowsHitTesting(false)
  }

  // MARK: Video

  private func videoTrack(width: CGFloat) -> some View {
    ZStack {
      Canvas { context, size in
        drawSegments(&context, size: size, width: width)
      }
      if let id = model.selectedSegment, let span = model.project.outputSpan(of: id) {
        trimHandle(id, isStart: true)
          .position(x: x(span.start, width) - 6, y: videoHeight / 2)
        trimHandle(id, isStart: false)
          .position(x: x(span.end, width) + 6, y: videoHeight / 2)
      }
    }
    .frame(height: videoHeight)
    .contentShape(Rectangle())
    .onTapGesture(coordinateSpace: .local) { point in
      let time = model.time + (point.x - width / 2) / zoom
      guard time >= 0, time <= model.duration, let index = model.project.segmentIndex(atOutput: time) else {
        model.selectedSegment = nil
        return
      }
      let id = model.project.segments[index].id
      withAnimation(.spring(duration: 0.2)) {
        model.selectedSegment = model.selectedSegment == id ? nil : id
      }
      UISelectionFeedbackGenerator().selectionChanged()
    }
  }

  private func drawSegments(_ context: inout GraphicsContext, size: CGSize, width: CGFloat) {
    let project = model.project
    let starts = project.segmentStarts
    let strip = model.filmstrip
    let wave = model.waveform
    let images = strip.map { context.resolve(Image(uiImage: $0)) }

    for (index, segment) in project.segments.enumerated() {
      let left = x(starts[index], width)
      let right = x(starts[index] + segment.outputDuration, width)
      guard right > 0, left < size.width else { continue }
      let rect = CGRect(x: left + 1, y: 0, width: max(right - left - 2, 1), height: size.height)
      let shape = Path(roundedRect: rect, cornerRadius: 7, style: .continuous)

      var layer = context
      layer.clip(to: shape)
      layer.fill(Path(rect), with: .color(Color(white: 0.2)))

      if let sample = images.first, sample.size.height > 0 {
        let tile = max(size.height * sample.size.width / sample.size.height, 12)
        var tileX = left + max(0, ((0 - left) / tile).rounded(.down)) * tile
        while tileX < min(right, size.width) {
          let source = segment.sourceStart + (tileX - left + tile / 2) / zoom * segment.speed
          let picked = Int(source / max(project.sourceDuration, 0.01) * Double(images.count))
          layer.draw(images[min(max(picked, 0), images.count - 1)], in: CGRect(x: tileX, y: 0, width: tile + 0.5, height: size.height))
          tileX += tile
        }
        layer.fill(Path(rect), with: .linearGradient(
          Gradient(colors: [.black.opacity(0.05), .black.opacity(0.55)]),
          startPoint: CGPoint(x: 0, y: 0), endPoint: CGPoint(x: 0, y: size.height)
        ))
      }

      if !wave.isEmpty {
        var bars = Path()
        var column = max(rect.minX, 0)
        while column < min(rect.maxX, size.width) {
          let source = segment.sourceStart + (column - left) / zoom * segment.speed
          let sample = Int(source / SilenceDetector.window)
          if sample >= 0, sample < wave.count {
            let height = max(1, CGFloat(wave[sample]) * size.height * 0.5)
            bars.addRect(CGRect(x: column, y: size.height - height, width: 1.4, height: height))
          }
          column += 2.5
        }
        layer.fill(bars, with: .color(.white.opacity(0.8)))
      }

      if segment.speed != 1, rect.width > 34 {
        let label = Text("\(segment.speed.formatted(.number.precision(.fractionLength(0...2))))×")
          .font(.system(size: 10, weight: .bold))
          .foregroundStyle(.white)
        let resolved = layer.resolve(label)
        let labelSize = resolved.measure(in: CGSize(width: 60, height: 20))
        let badge = CGRect(x: max(rect.minX, 0) + 4, y: 4, width: labelSize.width + 8, height: labelSize.height + 4)
        layer.fill(Path(roundedRect: badge, cornerRadius: 4), with: .color(.black.opacity(0.6)))
        layer.draw(resolved, at: CGPoint(x: badge.midX, y: badge.midY))
      }

      if segment.id == model.selectedSegment {
        context.stroke(Path(roundedRect: rect.insetBy(dx: 1, dy: 1), cornerRadius: 6, style: .continuous), with: .color(.yellow), lineWidth: 2.5)
      }
    }
  }

  private func trimHandle(_ id: EditProject.Segment.ID, isStart: Bool) -> some View {
    RoundedRectangle(cornerRadius: 4, style: .continuous)
      .fill(.yellow)
      .frame(width: 14, height: videoHeight)
      .overlay {
        Capsule().fill(.black.opacity(0.55)).frame(width: 2.5, height: 18)
      }
      .frame(width: 34, height: videoHeight)
      .contentShape(Rectangle())
      .highPriorityGesture(
        DragGesture(minimumDistance: 1, coordinateSpace: .global)
          .onChanged { value in
            guard let segment = model.project.segments.first(where: { $0.id == id }) else { return }
            if trimOrigin == nil {
              trimOrigin = isStart ? segment.sourceStart : segment.sourceEnd
              model.pause()
              UISelectionFeedbackGenerator().selectionChanged()
            }
            let moved = (trimOrigin ?? 0) + value.translation.width / zoom * segment.speed
            if isStart {
              model.trim(id, sourceStart: moved)
            } else {
              model.trim(id, sourceEnd: moved)
            }
          }
          .onEnded { _ in
            trimOrigin = nil
            model.endGesture()
          }
      )
      .transition(.opacity)
  }

  // MARK: Titles

  private func textTrack(width: CGFloat) -> some View {
    ZStack {
      ForEach(model.project.texts) { item in
        let selected = item.id == model.selectedText
        let length = max(item.duration * zoom, 18)
        Text(item.text.isEmpty ? "Text" : item.text)
          .font(.caption2.weight(.semibold))
          .foregroundStyle(.white)
          .lineLimit(1)
          .padding(.horizontal, 7)
          .frame(width: length, height: chipHeight, alignment: .leading)
          .background(selected ? Color.purple : Color.purple.opacity(0.55), in: RoundedRectangle(cornerRadius: 6, style: .continuous))
          .overlay {
            if selected {
              RoundedRectangle(cornerRadius: 6, style: .continuous).strokeBorder(.white, lineWidth: 1.5)
            }
          }
          .overlay(alignment: .trailing) {
            if selected { lengthHandle(item) }
          }
          .contentShape(Rectangle())
          .onTapGesture {
            model.selectedText = item.id
            UISelectionFeedbackGenerator().selectionChanged()
          }
          .highPriorityGesture(
            DragGesture(minimumDistance: 3, coordinateSpace: .global)
              .onChanged { value in
                if textOrigin == nil {
                  textOrigin = item
                  model.selectedText = item.id
                }
                let start = (textOrigin?.start ?? item.start) + value.translation.width / zoom
                model.mutate(key: "text-start-\(item.id)") { $0.moveText(item.id, start: start) }
              }
              .onEnded { _ in
                textOrigin = nil
                model.endGesture()
              }
          )
          .position(x: x(item.start, width) + length / 2, y: chipHeight / 2)
      }
    }
    .frame(height: chipHeight)
  }

  private func lengthHandle(_ item: EditProject.TextItem) -> some View {
    Capsule()
      .fill(.white)
      .frame(width: 4, height: 14)
      .frame(width: 30, height: chipHeight)
      .contentShape(Rectangle())
      .offset(x: 12)
      .highPriorityGesture(
        DragGesture(minimumDistance: 1, coordinateSpace: .global)
          .onChanged { value in
            if textOrigin == nil { textOrigin = item }
            let length = max(0.3, (textOrigin?.duration ?? item.duration) + value.translation.width / zoom)
            model.mutate(key: "text-length-\(item.id)") { $0.moveText(item.id, duration: length) }
          }
          .onEnded { _ in
            textOrigin = nil
            model.endGesture()
          }
      )
  }

  // MARK: Overlay clips

  private func clipTrack(width: CGFloat) -> some View {
    ZStack {
      ForEach(model.project.clips) { clip in
        let selected = clip.id == model.selectedClip
        let length = max(clip.duration * zoom, 22)
        HStack(spacing: 5) {
          if let poster = model.clipPosters[clip.fileName] {
            Image(uiImage: poster)
              .resizable()
              .scaledToFill()
              .frame(width: Self.clipHeight - 8, height: Self.clipHeight - 8)
              .clipShape(RoundedRectangle(cornerRadius: 4, style: .continuous))
          } else {
            Image(systemName: "film")
              .font(.caption2)
          }
          Text(clip.title)
            .font(.caption2.weight(.semibold))
            .lineLimit(1)
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 4)
        .frame(width: length, height: Self.clipHeight, alignment: .leading)
        .background(selected ? Color.orange : Color.orange.opacity(0.55), in: RoundedRectangle(cornerRadius: 7, style: .continuous))
        .clipShape(RoundedRectangle(cornerRadius: 7, style: .continuous))
        .overlay {
          if selected {
            RoundedRectangle(cornerRadius: 7, style: .continuous).strokeBorder(.white, lineWidth: 1.5)
          }
        }
        .overlay(alignment: .leading) {
          if selected { clipHandle(clip, isStart: true) }
        }
        .overlay(alignment: .trailing) {
          if selected { clipHandle(clip, isStart: false) }
        }
        .contentShape(Rectangle())
        .onTapGesture {
          model.selectedClip = clip.id
          UISelectionFeedbackGenerator().selectionChanged()
        }
        .highPriorityGesture(
          DragGesture(minimumDistance: 3, coordinateSpace: .global)
            .onChanged { value in
              if clipOrigin == nil {
                clipOrigin = clip
                model.selectedClip = clip.id
                model.pause()
              }
              let start = (clipOrigin?.start ?? clip.start) + value.translation.width / zoom
              model.updateClip(clip.id, key: "clip-start") { $0.start = start }
            }
            .onEnded { _ in
              clipOrigin = nil
              model.endGesture()
            }
        )
        .position(x: x(clip.start, width) + length / 2, y: Self.clipHeight / 2)
      }
    }
    .frame(height: Self.clipHeight)
  }

  /// Drag an end of the selected clip to choose which part of it plays.
  private func clipHandle(_ clip: EditProject.OverlayClip, isStart: Bool) -> some View {
    Capsule()
      .fill(.white)
      .frame(width: 4, height: 18)
      .frame(width: 30, height: Self.clipHeight)
      .contentShape(Rectangle())
      .offset(x: isStart ? -12 : 12)
      .highPriorityGesture(
        DragGesture(minimumDistance: 1, coordinateSpace: .global)
          .onChanged { value in
            if clipOrigin == nil {
              clipOrigin = clip
              model.pause()
            }
            let origin = clipOrigin ?? clip
            let moved = value.translation.width / zoom
            let shortest = EditProject.OverlayClip.minimumDuration
            model.updateClip(clip.id, key: isStart ? "clip-head" : "clip-tail") {
              if isStart {
                // The end stays where it is; the start moves in the video and in the clip's own file together.
                let shift = min(max(moved, -min(origin.sourceStart, origin.start)), origin.duration - shortest)
                $0.sourceStart = origin.sourceStart + shift
                $0.start = origin.start + shift
                $0.duration = origin.duration - shift
              } else {
                $0.duration = max(shortest, origin.duration + moved)
              }
            }
          }
          .onEnded { _ in
            clipOrigin = nil
            model.endGesture()
          }
      )
  }

  // MARK: Captions and music

  private func captionTrack(width: CGFloat) -> some View {
    Canvas { context, size in
      for caption in model.overlays.captions {
        let left = x(caption.span.start, width)
        let right = x(caption.span.end, width)
        guard right > 0, left < size.width else { continue }
        let rect = CGRect(x: left + 0.5, y: 0, width: max(right - left - 1, 2), height: size.height)
        var layer = context
        layer.clip(to: Path(roundedRect: rect, cornerRadius: 4, style: .continuous))
        layer.fill(Path(rect), with: .color(.teal.opacity(0.6)))
        if rect.width > 24 {
          let text = layer.resolve(Text(caption.text).font(.system(size: 9, weight: .semibold)).foregroundStyle(.white))
          let textSize = text.measure(in: CGSize(width: 2000, height: size.height))
          layer.draw(text, at: CGPoint(x: max(rect.minX, 0) + 5 + textSize.width / 2, y: rect.midY))
        }
      }
    }
    .frame(height: 16)
    .allowsHitTesting(false)
  }

  private func musicTrack(_ music: EditProject.MusicTrack, width: CGFloat) -> some View {
    let left = max(x(0, width), 0)
    let right = min(x(model.duration, width), width)
    return Label(music.title, systemImage: "music.note")
      .font(.system(size: 9, weight: .semibold))
      .foregroundStyle(.white)
      .lineLimit(1)
      .padding(.horizontal, 6)
      .frame(width: max(right - left, 2), height: 16, alignment: .leading)
      .background(.green.opacity(0.55), in: RoundedRectangle(cornerRadius: 4, style: .continuous))
      .position(x: (left + right) / 2, y: 8)
      .frame(height: 16)
      .allowsHitTesting(false)
  }
}
