import Foundation
import Photos

nonisolated enum PhotoSaveError: LocalizedError {
  case denied

  var errorDescription: String? {
    switch self {
    case .denied: "Prompter isn't allowed to add videos to your Photos library."
    }
  }
}

nonisolated enum PhotoSaver {
  /// Adds the movie to Photos. `deleteAfter` removes the file once it is in, for rendered copies in the temp folder.
  static func save(_ url: URL, deleteAfter: Bool) async throws {
    let status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
    guard status == .authorized || status == .limited else { throw PhotoSaveError.denied }
    try await PHPhotoLibrary.shared().performChanges { @Sendable in
      let request = PHAssetCreationRequest.forAsset()
      request.addResource(with: .video, fileURL: url, options: nil)
    }
    if deleteAfter { try? FileManager.default.removeItem(at: url) }
  }
}
