import Foundation
import Testing
@testable import Prompter

private func near(_ a: Double, _ b: Double, tolerance: Double = 1e-6) -> Bool {
  abs(a - b) < tolerance
}

@Suite("EditProject")
struct EditProjectTests {
  @Test func startsAsTheWholeOriginal() {
    let project = EditProject(sourceDuration: 10)
    #expect(project.segments.count == 1)
    #expect(project.outputDuration == 10)
    #expect(project.isUntouched)
    #expect(!project.hasCuts)
  }

  @Test func splitKeepsTheLengthAndTheFirstID() {
    var project = EditProject(sourceDuration: 10)
    let id = project.segments[0].id
    let result1 = project.split(atOutput: 4)
    #expect(result1)
    #expect(project.segments.count == 2)
    #expect(project.segments[0].id == id)
    #expect(project.segments[0].sourceEnd == 4)
    #expect(project.segments[1].sourceStart == 4)
    #expect(project.outputDuration == 10)
    // A split alone changes nothing you can see, but it is a cut.
    #expect(project.hasCuts)
  }

  @Test func splitRefusesSlivers() {
    var project = EditProject(sourceDuration: 10)
    let result2 = project.split(atOutput: 0.05)
    #expect(!result2)
    let result3 = project.split(atOutput: 9.97)
    #expect(!result3)
    #expect(project.segments.count == 1)
  }

  @Test func deleteRemovesTheMiddleButNeverTheLastClip() {
    var project = EditProject(sourceDuration: 10)
    project.split(atOutput: 3)
    project.split(atOutput: 6)
    let middle = project.segments[1].id
    let result4 = project.delete(segment: middle)
    #expect(result4)
    #expect(project.outputDuration == 7)
    #expect(project.sourceTime(forOutput: 3.5) == 6.5)
    #expect(project.outputTime(forSource: 4) == nil)
    #expect(project.outputTime(forSource: 7) == 4)

    let result5 = project.delete(segment: project.segments[0].id)
    #expect(result5)
    let result6 = project.delete(segment: project.segments[0].id)
    #expect(!result6)
    #expect(project.segments.count == 1)
  }

  @Test func trimClampsToTheOriginalAndTheOtherEdge() {
    var project = EditProject(sourceDuration: 10)
    let id = project.segments[0].id
    project.trim(segment: id, sourceStart: 2, sourceEnd: 8)
    #expect(project.outputDuration == 6)
    project.trim(segment: id, sourceStart: -5)
    #expect(project.segments[0].sourceStart == 0)
    project.trim(segment: id, sourceEnd: 50)
    #expect(project.segments[0].sourceEnd == 10)
    project.trim(segment: id, sourceStart: 9.99)
    #expect(near(project.segments[0].outputDuration, EditProject.minimumSegment))
  }

  @Test func speedChangesLengthAndTimeMapping() {
    var project = EditProject(sourceDuration: 10)
    project.split(atOutput: 4)
    project.setSpeed(2, for: project.segments[1].id)
    #expect(project.outputDuration == 7)
    #expect(project.sourceTime(forOutput: 5) == 6)
    #expect(project.outputTime(forSource: 6) == 5)
    #expect(project.segmentStarts == [0, 4])
    #expect(project.segmentIndex(atOutput: 7) == 1)

    project.setSpeed(0.5, for: nil)
    #expect(project.outputDuration == 20)
  }

  @Test func removingRangesCutsThroughSegments() {
    var project = EditProject(sourceDuration: 10)
    project.split(atOutput: 5)
    let removed = project.removeSourceRanges([TimeSpan(start: 1, end: 2), TimeSpan(start: 4.5, end: 5.5), TimeSpan(start: 9, end: 10)])
    #expect(near(removed, 3))
    #expect(project.segments.map(\.sourceStart) == [0, 2, 5.5])
    #expect(project.segments.map(\.sourceEnd) == [1, 4.5, 9])
    #expect(near(project.outputDuration, 7))

    project.resetCuts()
    #expect(project.outputDuration == 10)
    #expect(!project.hasCuts)
  }

  @Test func removingEverythingChangesNothing() {
    var project = EditProject(sourceDuration: 10)
    let result7 = project.removeSourceRanges([TimeSpan(start: 0, end: 10)])
    #expect(result7 == 0)
    #expect(project.outputDuration == 10)
  }

  @Test func captionsFollowTheSpeechThroughCutsAndSpeed() {
    var project = EditProject(sourceDuration: 10)
    project.captions = [
      .init(start: 1, end: 2, text: "one two", wordTimes: [TimeSpan(start: 1, end: 1.5), TimeSpan(start: 1.5, end: 2)]),
      .init(start: 6, end: 8, text: "three four", wordTimes: [TimeSpan(start: 6, end: 7), TimeSpan(start: 7, end: 8)]),
    ]
    project.removeSourceRanges([TimeSpan(start: 2, end: 6)])
    project.setSpeed(2, for: project.segments[1].id)

    let resolved = project.resolvedCaptions()
    #expect(resolved.count == 2)
    #expect(resolved[0].span == TimeSpan(start: 1, end: 2))
    #expect(resolved[1].text == "three four")
    #expect(resolved[1].span == TimeSpan(start: 2, end: 3))
    #expect(resolved[1].activeWord(at: 2.6) == 1)
  }

  @Test func aCaptionWhoseSpeechWasCutIsDropped() {
    var project = EditProject(sourceDuration: 10)
    project.captions = [.init(start: 3, end: 4, text: "gone"), .init(start: 6, end: 7, text: "stays here")]
    project.removeSourceRanges([TimeSpan(start: 2.5, end: 4.5)])
    #expect(project.resolvedCaptions().map(\.text) == ["stays here"])
  }

  @Test func aLineSplitByACutShowsOnlyTheWordsThatAreLeft() {
    var project = EditProject(sourceDuration: 10)
    project.captions = [.init(start: 2, end: 6, text: "a b c d")]
    project.removeSourceRanges([TimeSpan(start: 4, end: 10)])
    #expect(project.resolvedCaptions().map(\.text) == ["a b"])
  }

  @Test func editedLinesSpreadTheirWordsEvenly() {
    let line = EditProject.CaptionLine(start: 0, end: 3, text: "now three words", wordTimes: [TimeSpan(start: 0, end: 3)])
    let words = EditProject.timedWords(of: line)
    #expect(words.map(\.word) == ["now", "three", "words"])
    #expect(words[1].span == TimeSpan(start: 1, end: 2))
  }

  @Test func titlesStayInsideTheVideo() {
    var project = EditProject(sourceDuration: 10)
    project.texts = [.init(text: "Hi", start: 8, duration: 2)]
    project.removeSourceRanges([TimeSpan(start: 5, end: 10)])
    #expect(project.texts[0].start == 3)
    project.moveText(project.texts[0].id, start: -4, duration: 99)
    #expect(project.texts[0].start == 0)
    #expect(project.texts[0].duration == 5)
  }

  @Test func renderSizeFollowsTheAspect() {
    var project = EditProject(sourceDuration: 1)
    let source = CGSize(width: 1080, height: 1920)
    #expect(project.renderSize(source: source) == source)
    project.canvas.aspect = .square
    #expect(project.renderSize(source: source) == CGSize(width: 1080, height: 1080))
    project.canvas.aspect = .portrait4x5
    #expect(project.renderSize(source: source) == CGSize(width: 1080, height: 1350))
    project.canvas.aspect = .landscape16x9
    #expect(project.renderSize(source: source) == CGSize(width: 1920, height: 1080))
    #expect(!project.isUntouched)
  }

  @Test func survivesSavingAndLoading() throws {
    var project = EditProject(sourceDuration: 10)
    project.split(atOutput: 4)
    project.captions = [.init(start: 1, end: 2, text: "hello")]
    project.texts = [.init(text: "Title", start: 0, duration: 2)]
    project.music = .init(fileName: "music.m4a", title: "Song")
    project.canvas.aspect = .square
    let copy = try JSONDecoder().decode(EditProject.self, from: JSONEncoder().encode(project))
    #expect(copy == project)
  }
}

@Suite("UndoStack")
struct UndoStackTests {
  @Test func undoAndRedo() {
    var stack = UndoStack<Int>()
    #expect(!stack.canUndo)
    stack.record(1)
    stack.record(2)
    #expect(stack.undo(from: 3) == 2)
    #expect(stack.undo(from: 2) == 1)
    #expect(stack.undo(from: 1) == nil)
    #expect(stack.redo(from: 1) == 2)
    #expect(stack.redo(from: 2) == 3)
    #expect(!stack.canRedo)
  }

  @Test func aRunWithOneKeyIsOneStep() {
    var stack = UndoStack<Int>()
    stack.record(0, key: "drag")
    stack.record(1, key: "drag")
    stack.record(2, key: "drag")
    #expect(stack.past == [0])
    stack.endRun()
    stack.record(3, key: "drag")
    #expect(stack.past == [0, 3])
  }

  @Test func aNewChangeForgetsRedo() {
    var stack = UndoStack<Int>()
    stack.record(1)
    _ = stack.undo(from: 2)
    #expect(stack.canRedo)
    stack.record(1)
    #expect(!stack.canRedo)
  }

  @Test func keepsOnlyTheLimit() {
    var stack = UndoStack<Int>()
    stack.limit = 3
    for value in 0..<10 { stack.record(value) }
    #expect(stack.past == [7, 8, 9])
  }
}
