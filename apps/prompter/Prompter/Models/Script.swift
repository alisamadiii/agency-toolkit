import Foundation
import SwiftData

/// One thing to say on camera. The body is the whole caption, any length.
@Model
final class Script {
  @Attribute(.unique) var id: UUID
  var title: String
  var body: String
  var createdAt: Date
  var updatedAt: Date

  init(title: String = "", body: String = "") {
    id = UUID()
    self.title = title
    self.body = body
    createdAt = .now
    updatedAt = .now
  }

  var wordCount: Int {
    body.split(whereSeparator: { $0.isWhitespace || $0.isNewline }).count
  }

  /// How long the script takes to read out at `wpm` words per minute.
  func estimatedSeconds(wpm: Int) -> Int {
    Int((Double(wordCount) / Double(max(wpm, 1))) * 60)
  }

  var displayTitle: String {
    let trimmed = title.trimmingCharacters(in: .whitespacesAndNewlines)
    if !trimmed.isEmpty { return trimmed }
    let firstLine = body.split(whereSeparator: \.isNewline).first.map(String.init) ?? ""
    let line = firstLine.trimmingCharacters(in: .whitespaces)
    return line.isEmpty ? "Untitled" : String(line.prefix(60))
  }

  var preview: String {
    body.split(whereSeparator: \.isNewline)
      .map { $0.trimmingCharacters(in: .whitespaces) }
      .filter { !$0.isEmpty }
      .dropFirst(title.trimmingCharacters(in: .whitespaces).isEmpty ? 1 : 0)
      .first ?? ""
  }
}
