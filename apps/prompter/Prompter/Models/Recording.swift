import Foundation
import SwiftData

/// One clip kept inside the app. The movie lives in `RecordingStore`; the edit is stored here.
@Model
final class Recording {
  @Attribute(.unique) var id: UUID
  var createdAt: Date
  var duration: Double
  var scriptTitle: String
  /// Encoded `EditProject`. Nil until the clip is edited.
  var editData: Data?
  var savedToPhotosAt: Date?

  init(id: UUID = UUID(), duration: Double, scriptTitle: String) {
    self.id = id
    createdAt = .now
    self.duration = duration
    self.scriptTitle = scriptTitle
  }

  var project: EditProject {
    get {
      if let editData, let project = try? JSONDecoder().decode(EditProject.self, from: editData) { return project }
      return PrompterSettings.newProject(sourceDuration: duration)
    }
    set {
      editData = try? JSONEncoder().encode(newValue)
    }
  }

  var isEdited: Bool { editData != nil && !project.isUntouched }

  /// Length of the clip as it plays now, after edits.
  var playingDuration: Double { editData == nil ? duration : project.outputDuration }

  var displayTitle: String {
    scriptTitle.isEmpty ? "Recording" : scriptTitle
  }
}

nonisolated extension Double {
  /// 75.4 → "1:15".
  var clock: String {
    let total = Int(self.rounded())
    return String(format: "%d:%02d", total / 60, total % 60)
  }

  /// 75.43 → "1:15.4", for the editor where tenths matter.
  var preciseClock: String {
    let tenths = Int((self * 10).rounded())
    return String(format: "%d:%02d.%d", tenths / 600, (tenths / 10) % 60, tenths % 10)
  }
}
