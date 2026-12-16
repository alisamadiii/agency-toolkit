@preconcurrency import AVFoundation
import UIKit

/// Turns a picture into a silent video of itself, so an image can sit on the overlay row like any clip.
nonisolated enum StillClip {
  /// The longest side of the written video. Larger pictures are scaled down.
  static let longestSide: CGFloat = 1920

  @concurrent
  static func write(_ data: Data, to url: URL, seconds: Double) async throws {
    guard let image = UIImage(data: data), image.size.width > 0, image.size.height > 0 else {
      throw MediaError.exportFailed("That picture could not be read.")
    }
    let scale = min(1, longestSide / max(image.size.width, image.size.height))
    // The encoder wants even sizes.
    let width = max(2, Int((image.size.width * scale / 2).rounded()) * 2)
    let height = max(2, Int((image.size.height * scale / 2).rounded()) * 2)

    try? FileManager.default.removeItem(at: url)
    let writer = try AVAssetWriter(outputURL: url, fileType: .mov)
    let video = AVAssetWriterInput(mediaType: .video, outputSettings: [
      AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: width, AVVideoHeightKey: height,
    ])
    let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: video, sourcePixelBufferAttributes: [
      kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
      kCVPixelBufferWidthKey as String: width,
      kCVPixelBufferHeightKey as String: height,
    ])
    writer.add(video)
    guard writer.startWriting() else { throw writer.error ?? CocoaError(.fileWriteUnknown) }
    writer.startSession(atSourceTime: .zero)

    guard let pool = adaptor.pixelBufferPool else { throw CocoaError(.fileWriteUnknown) }
    var made: CVPixelBuffer?
    CVPixelBufferPoolCreatePixelBuffer(nil, pool, &made)
    guard let buffer = made else { throw CocoaError(.fileWriteUnknown) }
    draw(image, into: buffer)

    // The same frame once a second: a tiny file that still seeks anywhere.
    let frames = max(2, Int(seconds.rounded(.up)) + 1)
    var frame = 0
    var idle = 0
    while frame < frames {
      if video.isReadyForMoreMediaData {
        adaptor.append(buffer, withPresentationTime: CMTime(value: CMTimeValue(frame), timescale: 1))
        frame += 1
        idle = 0
      } else {
        try await Task.sleep(for: .milliseconds(4))
        idle += 1
        if idle > 2500 || writer.status == .failed { throw writer.error ?? CocoaError(.fileWriteUnknown) }
      }
    }
    video.markAsFinished()
    writer.endSession(atSourceTime: CMTime(value: CMTimeValue(frames - 1), timescale: 1))
    await writer.finishWriting()
    if writer.status != .completed { throw writer.error ?? CocoaError(.fileWriteUnknown) }
  }

  /// See-through parts come out white: the video has no transparency.
  private static func draw(_ image: UIImage, into buffer: CVPixelBuffer) {
    CVPixelBufferLockBaseAddress(buffer, [])
    defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
    let width = CVPixelBufferGetWidth(buffer)
    let height = CVPixelBufferGetHeight(buffer)
    guard let context = CGContext(
      data: CVPixelBufferGetBaseAddress(buffer), width: width, height: height, bitsPerComponent: 8,
      bytesPerRow: CVPixelBufferGetBytesPerRow(buffer), space: CGColorSpaceCreateDeviceRGB(),
      bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue
    ) else { return }
    // Flip so drawing is top-down like UIKit, which also turns the picture the way it was taken.
    context.translateBy(x: 0, y: CGFloat(height))
    context.scaleBy(x: 1, y: -1)
    let rect = CGRect(x: 0, y: 0, width: width, height: height)
    context.setFillColor(UIColor.white.cgColor)
    context.fill(rect)
    UIGraphicsPushContext(context)
    image.draw(in: rect)
    UIGraphicsPopContext()
  }
}
