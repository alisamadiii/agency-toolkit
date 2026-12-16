import Foundation

/// How the timeline keeps moving after a swipe: it starts at the finger's speed and slows down
/// the way a system scroll view does.
nonisolated struct ScrubMomentum: Sendable, Equatable {
  /// Share of the speed kept after each millisecond.
  static let decay = 0.998
  /// Slower than this, in points per second, counts as stopped.
  static let restSpeed = 12.0

  /// Position when the finger lifted.
  var origin: Double
  /// Speed when the finger lifted, per second.
  var velocity: Double

  func velocity(after seconds: Double) -> Double {
    velocity * pow(Self.decay, seconds * 1000)
  }

  /// Where the glide is after `seconds`, if nothing is in the way.
  func position(after seconds: Double) -> Double {
    origin + velocity * (pow(Self.decay, seconds * 1000) - 1) / (1000 * log(Self.decay))
  }

  /// Where the glide would end up.
  var restingPosition: Double {
    origin - velocity / (1000 * log(Self.decay))
  }

  /// True once the glide moves slower than `restSpeed`. `scale` turns the position's unit into points.
  func isResting(after seconds: Double, scale: Double) -> Bool {
    abs(velocity(after: seconds)) * scale < Self.restSpeed
  }
}
