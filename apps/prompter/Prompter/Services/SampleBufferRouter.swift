@preconcurrency import AVFoundation

/// Receives every video and audio buffer on the capture data queue and hands them to the active recording.
nonisolated final class SampleBufferRouter: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate,
  AVCaptureAudioDataOutputSampleBufferDelegate, @unchecked Sendable
{
  /// Data-queue confined.
  var writer: RecordingWriter?

  func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
    if output is AVCaptureVideoDataOutput {
      writer?.append(video: sampleBuffer)
    } else {
      writer?.append(audio: sampleBuffer)
    }
  }
}
