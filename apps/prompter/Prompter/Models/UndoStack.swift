import Foundation

/// Value history for undo and redo. Changes that share a `key` and come in a row count as one step,
/// so a drag or a slider is one undo.
nonisolated struct UndoStack<Value: Equatable & Sendable>: Sendable {
  private(set) var past: [Value] = []
  private(set) var future: [Value] = []
  private var lastKey: String?
  var limit = 100

  var canUndo: Bool { !past.isEmpty }
  var canRedo: Bool { !future.isEmpty }

  /// Call before changing the value, with the value as it is now.
  mutating func record(_ current: Value, key: String? = nil) {
    if let key, key == lastKey { return }
    past.append(current)
    if past.count > limit { past.removeFirst(past.count - limit) }
    future.removeAll()
    lastKey = key
  }

  /// Ends a run of changes sharing a key, so the next one is its own step.
  mutating func endRun() {
    lastKey = nil
  }

  mutating func undo(from current: Value) -> Value? {
    guard let previous = past.popLast() else { return nil }
    future.append(current)
    lastKey = nil
    return previous
  }

  mutating func redo(from current: Value) -> Value? {
    guard let next = future.popLast() else { return nil }
    past.append(current)
    lastKey = nil
    return next
  }
}
