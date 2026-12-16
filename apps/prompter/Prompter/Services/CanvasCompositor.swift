@preconcurrency import AVFoundation
import CoreImage

/// What the compositor needs for every frame of an edited video.
nonisolated final class CanvasInstruction: NSObject, AVVideoCompositionInstructionProtocol, @unchecked Sendable {
  let timeRange: CMTimeRange
  let enablePostProcessing = false
  let containsTweening = true
  let requiredSourceTrackIDs: [NSValue]?
  let passthroughTrackID = kCMPersistentTrackID_Invalid

  /// An overlay clip: which track holds its picture, when, and where it goes.
  struct Layer: @unchecked Sendable {
    let trackID: CMPersistentTrackID
    let range: CMTimeRange
    let orientation: CGImagePropertyOrientation
    let clip: EditProject.OverlayClip
  }

  let trackID: CMPersistentTrackID
  let orientation: CGImagePropertyOrientation
  let canvas: EditProject.Canvas
  let renderSize: CGSize
  /// Overlay clips showing during this instruction, bottom first.
  let layers: [Layer]
  /// Captions and titles to draw into the frame. Nil for the live preview, which draws them itself.
  let overlays: OverlayLayout?

  init(
    timeRange: CMTimeRange, trackID: CMPersistentTrackID, orientation: CGImagePropertyOrientation,
    canvas: EditProject.Canvas, renderSize: CGSize, layers: [Layer] = [], overlays: OverlayLayout?
  ) {
    self.timeRange = timeRange
    self.trackID = trackID
    self.orientation = orientation
    self.canvas = canvas
    self.renderSize = renderSize
    self.layers = layers
    self.overlays = overlays
    requiredSourceTrackIDs = ([trackID] + layers.map(\.trackID)).map { NSNumber(value: $0) }
  }

  /// The four upright rotations a camera writes. Anything else is treated as upright.
  static func orientation(for transform: CGAffineTransform) -> CGImagePropertyOrientation {
    switch (transform.a.rounded(), transform.b.rounded(), transform.c.rounded(), transform.d.rounded()) {
    case (0, 1, -1, 0): .right
    case (0, -1, 1, 0): .left
    case (-1, 0, 0, -1): .down
    default: .up
    }
  }
}

/// Places each video frame in the chosen frame shape: filled, or fitted over a blurred copy of itself or black.
/// Draws captions and titles on top when exporting.
nonisolated final class CanvasCompositor: NSObject, AVVideoCompositing, @unchecked Sendable {
  private let queue = DispatchQueue(label: "com.alisamadi.prompter.compositor")
  private let context = CIContext(options: [.workingColorSpace: NSNull(), .cacheIntermediates: false])

  let sourcePixelBufferAttributes: [String: any Sendable]? = [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
    kCVPixelBufferMetalCompatibilityKey as String: true,
  ]

  let requiredPixelBufferAttributesForRenderContext: [String: any Sendable] = [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
    kCVPixelBufferMetalCompatibilityKey as String: true,
  ]

  func renderContextChanged(_ newRenderContext: AVVideoCompositionRenderContext) {}

  func startRequest(_ request: AVAsynchronousVideoCompositionRequest) {
    queue.async { [self] in
      guard let instruction = request.videoCompositionInstruction as? CanvasInstruction,
        let source = request.sourceFrame(byTrackID: instruction.trackID),
        let output = request.renderContext.newPixelBuffer()
      else {
        request.finish(with: MediaError.exportFailed("A frame could not be drawn."))
        return
      }
      let pictures = instruction.layers.map { layer in
        request.sourceFrame(byTrackID: layer.trackID).map { CIImage(cvPixelBuffer: $0) }
      }
      let frame = Self.compose(
        CIImage(cvPixelBuffer: source), layers: pictures, instruction: instruction, time: request.compositionTime.seconds
      )
      context.render(frame, to: output, bounds: CGRect(origin: .zero, size: instruction.renderSize), colorSpace: nil)
      request.finish(withComposedVideoFrame: output)
    }
  }

  func cancelAllPendingVideoCompositionRequests() {
    queue.sync(flags: .barrier) {}
  }

  /// Core Image puts the origin at the bottom left, so every `y` from the project is flipped here.
  /// `layers` are the overlay clips' frames, in the order of `instruction.layers`; nil where a clip has no frame yet.
  static func compose(_ source: CIImage, layers: [CIImage?] = [], instruction: CanvasInstruction, time: Double) -> CIImage {
    let render = instruction.renderSize
    let frameRect = CGRect(origin: .zero, size: render)
    var upright = source.oriented(instruction.orientation)
    upright = upright.transformed(by: CGAffineTransform(translationX: -upright.extent.minX, y: -upright.extent.minY))
    let size = upright.extent.size
    guard size.width > 0, size.height > 0 else { return CIImage(color: .black).cropped(to: frameRect) }

    let fitScale = min(render.width / size.width, render.height / size.height)
    let fillScale = max(render.width / size.width, render.height / size.height)
    let canvas = instruction.canvas
    let scale = canvas.mode == .fill ? fillScale : fitScale
    let placed = CGSize(width: size.width * scale, height: size.height * scale)
    let overflow = CGSize(width: max(0, placed.width - render.width), height: max(0, placed.height - render.height))
    let origin = CGPoint(
      x: (render.width - placed.width) / 2 + canvas.offsetX * overflow.width / 2,
      y: (render.height - placed.height) / 2 - canvas.offsetY * overflow.height / 2
    )
    let foreground = upright
      .transformed(by: CGAffineTransform(scaleX: scale, y: scale))
      .transformed(by: CGAffineTransform(translationX: origin.x, y: origin.y))

    let coversFrame = placed.width >= render.width - 1 && placed.height >= render.height - 1
    var frame: CIImage
    if coversFrame {
      frame = foreground
    } else if canvas.background == .blur {
      frame = foreground.composited(over: blurred(upright, fillScale: fillScale, render: render, strength: canvas.blurStrength))
    } else {
      frame = foreground.composited(over: CIImage(color: .black))
    }
    frame = frame.cropped(to: frameRect)

    for (layer, picture) in zip(instruction.layers, layers) {
      guard let picture else { continue }
      frame = place(picture, layer: layer, render: render, time: time).composited(over: frame)
    }
    if !instruction.layers.isEmpty { frame = frame.cropped(to: frameRect) }

    if let overlays = instruction.overlays {
      for spec in overlays.specs(at: time) {
        guard let image = OverlayPainter.shared.coreImage(for: spec) else { continue }
        let x = (spec.center.x - image.extent.width / 2).rounded()
        let y = (render.height - spec.center.y - image.extent.height / 2).rounded()
        frame = image.transformed(by: CGAffineTransform(translationX: x, y: y)).composited(over: frame)
      }
      frame = frame.cropped(to: frameRect)
    }
    return frame
  }

  /// An overlay clip's frame, sized and moved to its place. Its corners are rounded unless it covers the frame.
  /// Its intro and exit animations are applied here.
  private static func place(_ picture: CIImage, layer: CanvasInstruction.Layer, render: CGSize, time: Double) -> CIImage {
    let pose = layer.clip.pose(at: time)
    guard pose.opacity > 0.001 else { return CIImage.empty() }
    var image = settled(picture, layer: layer, render: render)
    guard !pose.isResting else { return image }
    let rect = layer.clip.rect(in: render)
    let centre = CGPoint(x: rect.midX, y: render.height - rect.midY)
    if pose.blur > 0 {
      image = image.applyingFilter("CIGaussianBlur", parameters: [kCIInputRadiusKey: pose.blur * min(rect.width, rect.height)])
    }
    let move = CGAffineTransform(translationX: -centre.x, y: -centre.y)
      .concatenating(CGAffineTransform(scaleX: pose.scale, y: pose.scale))
      .concatenating(CGAffineTransform(
        translationX: centre.x + pose.dx * render.width, y: centre.y - pose.dy * render.height
      ))
    image = image.transformed(by: move)
    if pose.opacity < 1 {
      // The filter works on unpremultiplied colour, so only the alpha is scaled.
      image = image.applyingFilter("CIColorMatrix", parameters: [
        "inputAVector": CIVector(x: 0, y: 0, z: 0, w: pose.opacity),
      ])
    }
    return image
  }

  private static func settled(_ picture: CIImage, layer: CanvasInstruction.Layer, render: CGSize) -> CIImage {
    var upright = picture.oriented(layer.orientation)
    upright = upright.transformed(by: CGAffineTransform(translationX: -upright.extent.minX, y: -upright.extent.minY))
    let size = upright.extent.size
    guard size.width > 0, size.height > 0 else { return CIImage.empty() }
    let rect = layer.clip.rect(in: render)
    let target = CGRect(x: rect.minX, y: render.height - rect.maxY, width: rect.width, height: rect.height)
    let placed = upright
      .transformed(by: CGAffineTransform(scaleX: target.width / size.width, y: target.height / size.height))
      .transformed(by: CGAffineTransform(translationX: target.minX, y: target.minY))
    let covers = target.minX <= 1 && target.minY <= 1 && target.maxX >= render.width - 1 && target.maxY >= render.height - 1
    if covers { return placed }
    let rounded = CIFilter(name: "CIRoundedRectangleGenerator", parameters: [
      "inputExtent": CIVector(cgRect: target),
      "inputRadius": min(target.width, target.height) * EditProject.OverlayClip.cornerFraction,
      "inputColor": CIColor.white,
    ])
    guard let mask = rounded?.outputImage else { return placed }
    return placed.applyingFilter("CIBlendWithMask", parameters: [
      kCIInputBackgroundImageKey: CIImage.empty(), kCIInputMaskImageKey: mask,
    ]).cropped(to: target)
  }

  /// The frame enlarged to cover everything, blurred and dimmed. Blurred at a quarter of the size, which is
  /// four times cheaper and looks the same.
  private static func blurred(_ upright: CIImage, fillScale: Double, render: CGSize, strength: Double) -> CIImage {
    let shrink = 0.25
    let small = upright.transformed(by: CGAffineTransform(scaleX: fillScale * shrink, y: fillScale * shrink))
    let radius = (6 + strength * 44) * min(render.width, render.height) / 1080 * shrink
    let soft = small
      .clampedToExtent()
      .applyingFilter("CIGaussianBlur", parameters: [kCIInputRadiusKey: radius])
      .cropped(to: small.extent)
      .applyingFilter("CIColorControls", parameters: [kCIInputBrightnessKey: -0.06, kCIInputSaturationKey: 1.1])
    let large = soft.transformed(by: CGAffineTransform(scaleX: 1 / shrink, y: 1 / shrink))
    return large.transformed(by: CGAffineTransform(
      translationX: (render.width - large.extent.width) / 2 - large.extent.minX,
      y: (render.height - large.extent.height) / 2 - large.extent.minY
    ))
  }
}
