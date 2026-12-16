#if DEBUG
@preconcurrency import AVFoundation
import UIKit

/// A made-up recording for the simulator and the tests, which have no camera: moving colours,
/// and three bursts of sound with silence between them.
nonisolated enum SampleClip {
  static let duration = 12.0
  static let speech = [
    TimeSpan(start: 0.6, end: 3.2), TimeSpan(start: 4.4, end: 6.8), TimeSpan(start: 8.2, end: 11.2),
  ]

  @concurrent
  static func write(to url: URL, size: CGSize = CGSize(width: 720, height: 1280), seconds: Double = duration) async throws {
    try? FileManager.default.removeItem(at: url)
    try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    let writer = try AVAssetWriter(outputURL: url, fileType: .mov)
    let video = AVAssetWriterInput(mediaType: .video, outputSettings: [
      AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: Int(size.width), AVVideoHeightKey: Int(size.height),
    ])
    let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: video, sourcePixelBufferAttributes: [
      kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
      kCVPixelBufferWidthKey as String: Int(size.width),
      kCVPixelBufferHeightKey as String: Int(size.height),
    ])
    let sampleRate = 44_100
    let audio = AVAssetWriterInput(mediaType: .audio, outputSettings: [
      AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: sampleRate, AVNumberOfChannelsKey: 1, AVEncoderBitRateKey: 64_000,
    ])
    writer.add(video)
    writer.add(audio)
    guard writer.startWriting() else { throw writer.error ?? CocoaError(.fileWriteUnknown) }
    writer.startSession(atSourceTime: .zero)

    // Feed whichever input is ready and furthest behind. The writer interleaves the two,
    // so pushing one alone makes it stop and wait for the other.
    let fps = 30
    let frames = Int(seconds * Double(fps))
    let chunk = sampleRate / 10
    let chunks = Int((seconds * 10).rounded(.up))
    var frame = 0
    var sent = 0
    var idle = 0
    while frame < frames || sent < chunks {
      let videoTime = frame < frames ? Double(frame) / Double(fps) : .infinity
      let audioTime = sent < chunks ? Double(sent) / 10 : .infinity
      let videoFirst = videoTime <= audioTime
      if frame < frames, video.isReadyForMoreMediaData, videoFirst || !audio.isReadyForMoreMediaData {
        guard let pool = adaptor.pixelBufferPool else { throw CocoaError(.fileWriteUnknown) }
        var made: CVPixelBuffer?
        CVPixelBufferPoolCreatePixelBuffer(nil, pool, &made)
        guard let buffer = made else { throw CocoaError(.fileWriteUnknown) }
        draw(into: buffer, time: videoTime, total: seconds)
        adaptor.append(buffer, withPresentationTime: CMTime(value: CMTimeValue(frame), timescale: CMTimeScale(fps)))
        frame += 1
        if frame == frames { video.markAsFinished() }
        idle = 0
      } else if sent < chunks, audio.isReadyForMoreMediaData {
        if let buffer = audioBuffer(start: sent * chunk, count: chunk, sampleRate: sampleRate) { audio.append(buffer) }
        sent += 1
        if sent == chunks { audio.markAsFinished() }
        idle = 0
      } else {
        try await Task.sleep(for: .milliseconds(4))
        idle += 1
        if idle > 2500 || writer.status == .failed { throw writer.error ?? CocoaError(.fileWriteUnknown) }
      }
    }
    await writer.finishWriting()
    if writer.status != .completed { throw writer.error ?? CocoaError(.fileWriteUnknown) }
  }

  private static func draw(into buffer: CVPixelBuffer, time: Double, total: Double) {
    CVPixelBufferLockBaseAddress(buffer, [])
    defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
    let width = CVPixelBufferGetWidth(buffer)
    let height = CVPixelBufferGetHeight(buffer)
    guard let context = CGContext(
      data: CVPixelBufferGetBaseAddress(buffer), width: width, height: height, bitsPerComponent: 8,
      bytesPerRow: CVPixelBufferGetBytesPerRow(buffer), space: CGColorSpaceCreateDeviceRGB(),
      bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue
    ) else { return }
    // Flip so drawing is top-down like UIKit.
    context.translateBy(x: 0, y: CGFloat(height))
    context.scaleBy(x: 1, y: -1)
    let w = CGFloat(width), h = CGFloat(height)
    let speaking = speech.contains { $0.contains(time) }

    let hue = CGFloat(time / total)
    let colors = [
      UIColor(hue: hue, saturation: 0.65, brightness: 0.75, alpha: 1).cgColor,
      UIColor(hue: (hue + 0.25).truncatingRemainder(dividingBy: 1), saturation: 0.7, brightness: 0.35, alpha: 1).cgColor,
    ] as CFArray
    if let gradient = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors, locations: [0, 1]) {
      context.drawLinearGradient(gradient, start: .zero, end: CGPoint(x: w, y: h), options: [])
    }

    // A "head" that bobs while the sound is on.
    let bob = speaking ? sin(time * 14) * h * 0.008 : 0
    let head = CGRect(x: w * 0.3, y: h * 0.3 + bob, width: w * 0.4, height: w * 0.4)
    context.setFillColor(UIColor(white: 1, alpha: 0.92).cgColor)
    context.fillEllipse(in: head)
    context.setFillColor(UIColor(white: 0.1, alpha: 1).cgColor)
    context.fillEllipse(in: CGRect(x: head.minX + head.width * 0.28, y: head.minY + head.height * 0.36, width: head.width * 0.1, height: head.width * 0.1))
    context.fillEllipse(in: CGRect(x: head.minX + head.width * 0.62, y: head.minY + head.height * 0.36, width: head.width * 0.1, height: head.width * 0.1))
    let mouth = speaking ? head.height * (0.08 + 0.06 * abs(sin(time * 12))) : head.height * 0.02
    context.fill(CGRect(x: head.minX + head.width * 0.35, y: head.minY + head.height * 0.66, width: head.width * 0.3, height: mouth))
    context.setFillColor(UIColor(white: 1, alpha: 0.92).cgColor)
    context.fill(CGRect(x: w * 0.22, y: head.maxY + h * 0.02, width: w * 0.56, height: h))

    UIGraphicsPushContext(context)
    let label = String(format: "%04.1f s  %@", time, speaking ? "talking" : "pause") as NSString
    label.draw(at: CGPoint(x: w * 0.06, y: h * 0.06), withAttributes: [
      .font: UIFont.monospacedDigitSystemFont(ofSize: w * 0.07, weight: .bold), .foregroundColor: UIColor.white,
    ])
    UIGraphicsPopContext()
  }

  private static func audioBuffer(start: Int, count: Int, sampleRate: Int) -> CMSampleBuffer? {
    var samples = [Int16](repeating: 0, count: count)
    for index in 0..<count {
      let time = Double(start + index) / Double(sampleRate)
      var value = Double.random(in: -1...1) * 0.002
      if speech.contains(where: { $0.contains(time) }) {
        let syllable = 0.55 + 0.45 * sin(time * 2 * .pi * 4)
        value += (sin(time * 2 * .pi * 180) + 0.5 * sin(time * 2 * .pi * 360)) * 0.22 * syllable
      }
      samples[index] = Int16(max(-1, min(1, value)) * 32000)
    }
    var description = AudioStreamBasicDescription(
      mSampleRate: Double(sampleRate), mFormatID: kAudioFormatLinearPCM,
      mFormatFlags: kLinearPCMFormatFlagIsSignedInteger | kLinearPCMFormatFlagIsPacked,
      mBytesPerPacket: 2, mFramesPerPacket: 1, mBytesPerFrame: 2, mChannelsPerFrame: 1, mBitsPerChannel: 16, mReserved: 0
    )
    var format: CMAudioFormatDescription?
    CMAudioFormatDescriptionCreate(
      allocator: nil, asbd: &description, layoutSize: 0, layout: nil, magicCookieSize: 0, magicCookie: nil,
      extensions: nil, formatDescriptionOut: &format
    )
    let bytes = samples.count * 2
    var block: CMBlockBuffer?
    CMBlockBufferCreateWithMemoryBlock(
      allocator: nil, memoryBlock: nil, blockLength: bytes, blockAllocator: nil, customBlockSource: nil,
      offsetToData: 0, dataLength: bytes, flags: 0, blockBufferOut: &block
    )
    guard let format, let block else { return nil }
    samples.withUnsafeBytes { raw in
      _ = CMBlockBufferReplaceDataBytes(with: raw.baseAddress!, blockBuffer: block, offsetIntoDestination: 0, dataLength: bytes)
    }
    var buffer: CMSampleBuffer?
    CMAudioSampleBufferCreateReadyWithPacketDescriptions(
      allocator: nil, dataBuffer: block, formatDescription: format, sampleCount: samples.count,
      presentationTimeStamp: CMTime(value: CMTimeValue(start), timescale: CMTimeScale(sampleRate)),
      packetDescriptions: nil, sampleBufferOut: &buffer
    )
    return buffer
  }
}
#endif
