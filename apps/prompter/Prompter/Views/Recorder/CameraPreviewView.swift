@preconcurrency import AVFoundation
import SwiftUI

/// The live camera. The layer is the view's own layer, so it always fills it.
struct CameraPreviewView: UIViewRepresentable {
  let session: AVCaptureSession

  func makeUIView(context: Context) -> PreviewView {
    let view = PreviewView()
    view.previewLayer.session = session
    view.previewLayer.videoGravity = .resizeAspectFill
    return view
  }

  func updateUIView(_ uiView: PreviewView, context: Context) {
    uiView.applyPortraitRotationIfNeeded()
  }

  final class PreviewView: UIView {
    override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }

    var previewLayer: AVCaptureVideoPreviewLayer { layer as! AVCaptureVideoPreviewLayer }

    override func didMoveToWindow() {
      super.didMoveToWindow()
      applyPortraitRotationIfNeeded()
    }

    /// Portrait preview. Set once; re-setting it on every layout pass would stall the main thread.
    func applyPortraitRotationIfNeeded() {
      guard let connection = previewLayer.connection,
        connection.isVideoRotationAngleSupported(90),
        connection.videoRotationAngle != 90
      else { return }
      connection.videoRotationAngle = 90
    }
  }
}
