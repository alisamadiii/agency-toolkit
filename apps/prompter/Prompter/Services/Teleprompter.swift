import Foundation

/// The scroll clock. Pure value: the view asks `offset(at:)` every frame while playing,
/// so there is no per-frame state mutation and the motion is as smooth as the display.
nonisolated struct Teleprompter: Sendable, Equatable {
  /// Where the reading line sits in the panel, as a fraction of its height from the top.
  static let focusFraction: Double = 0.28

  private(set) var offsetAtStart: Double = 0
  private(set) var playingSince: Date?
  private(set) var pointsPerSecond: Double = 0
  private(set) var contentHeight: Double = 0
  /// How much of the end of the script stays under the reading line when the scroll finishes.
  private(set) var tailHeight: Double = 0

  var isPlaying: Bool { playingSince != nil }

  /// The last offset: the final line sits on the reading line.
  var maxOffset: Double { max(0, contentHeight - tailHeight) }

  /// Words per minute turned into points per second for this layout, so the pace means the same at any font size.
  static func pointsPerSecond(wpm: Int, contentHeight: Double, wordCount: Int) -> Double {
    guard wordCount > 0, contentHeight > 0 else { return 0 }
    return Double(wpm) / 60 * contentHeight / Double(wordCount)
  }

  func offset(at now: Date) -> Double {
    guard let playingSince else { return clamp(offsetAtStart) }
    return clamp(offsetAtStart + pointsPerSecond * now.timeIntervalSince(playingSince))
  }

  func isFinished(at now: Date) -> Bool {
    maxOffset > 0 && offset(at: now) >= maxOffset
  }

  mutating func play(at now: Date) {
    guard playingSince == nil else { return }
    if isFinished(at: now) { offsetAtStart = 0 }
    playingSince = now
  }

  mutating func pause(at now: Date) {
    offsetAtStart = offset(at: now)
    playingSince = nil
  }

  mutating func seek(to offset: Double, at now: Date) {
    offsetAtStart = clamp(offset)
    if playingSince != nil { playingSince = now }
  }

  mutating func restart(at now: Date) {
    seek(to: 0, at: now)
  }

  /// Changes pace without a jump: the current position becomes the new starting point.
  mutating func setSpeed(pointsPerSecond: Double, at now: Date) {
    rebase(at: now)
    self.pointsPerSecond = max(0, pointsPerSecond)
  }

  /// New measurements from the view (font size or panel changed). Keeps the current position.
  mutating func setLayout(contentHeight: Double, tailHeight: Double, at now: Date) {
    rebase(at: now)
    self.contentHeight = max(0, contentHeight)
    self.tailHeight = max(0, tailHeight)
    offsetAtStart = clamp(offsetAtStart)
  }

  private mutating func rebase(at now: Date) {
    offsetAtStart = offset(at: now)
    if playingSince != nil { playingSince = now }
  }

  private func clamp(_ value: Double) -> Double {
    min(max(value, 0), maxOffset)
  }
}
