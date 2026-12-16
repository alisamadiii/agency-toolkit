@preconcurrency import AVFoundation
import UIKit

enum PermissionService {
  static var cameraGranted: Bool { AVCaptureDevice.authorizationStatus(for: .video) == .authorized }
  static var microphoneGranted: Bool { AVCaptureDevice.authorizationStatus(for: .audio) == .authorized }

  static func requestCamera() async -> Bool {
    await AVCaptureDevice.requestAccess(for: .video)
  }

  static func requestMicrophone() async -> Bool {
    await AVCaptureDevice.requestAccess(for: .audio)
  }

  static func openSettings() {
    guard let url = URL(string: UIApplication.openSettingsURLString) else { return }
    UIApplication.shared.open(url)
  }
}
