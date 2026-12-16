import Foundation
import Testing
@testable import Prompter

/// Loudness per 50 ms: `pattern` is (seconds, isSpeech).
private func levels(_ pattern: [(Double, Bool)]) -> [Float] {
  pattern.flatMap { seconds, speech in
    [Float](repeating: speech ? -18 : -55, count: Int((seconds / SilenceDetector.window).rounded()))
  }
}

private func near(_ a: Double, _ b: Double) -> Bool { abs(a - b) < 1e-6 }

@Suite("SilenceDetector")
struct SilenceDetectorTests {
  @Test func findsPausesAndKeepsABreathAroundWords() {
    let found = SilenceDetector.silences(levels: levels([(2, true), (1, false), (2, true)]), minPause: 0.5)
    #expect(found.count == 1)
    #expect(near(found[0].start, 2.15))
    #expect(near(found[0].end, 2.85))
  }

  @Test func shortPausesStay() {
    let found = SilenceDetector.silences(levels: levels([(2, true), (0.4, false), (2, true)]), minPause: 0.5)
    #expect(found.isEmpty)
  }

  @Test func deadAirAtTheEndsGoesCompletely() {
    let found = SilenceDetector.silences(levels: levels([(1, false), (2, true), (1, false)]), minPause: 0.5)
    #expect(found.count == 2)
    #expect(near(found[0].start, 0))
    #expect(near(found[0].end, 0.85))
    #expect(near(found[1].start, 3.15))
    #expect(near(found[1].end, 4))
  }

  @Test func aClickInsideAPauseIsStillAPause() {
    var pattern = levels([(2, true), (1, false), (2, true)])
    pattern[50] = -18
    #expect(SilenceDetector.silences(levels: pattern, minPause: 0.8).count == 1)
  }

  @Test func evenSoundHasNoPauses() {
    #expect(SilenceDetector.silences(levels: levels([(5, true)]), minPause: 0.5).isEmpty)
    #expect(SilenceDetector.silences(levels: levels([(5, false)]), minPause: 0.5).isEmpty)
    #expect(SilenceDetector.silences(levels: [], minPause: 0.5).isEmpty)
  }

  @Test func waveformIsZeroToOne() {
    #expect(SilenceDetector.normalized([-80, -60, -30, 0, 6]) == [0, 0, 0.5, 1, 1])
  }
}

@Suite("CaptionGrouping")
struct CaptionGroupingTests {
  private func words(_ text: String, each: Double = 0.3, from start: Double = 0) -> [CaptionGrouping.Word] {
    text.split(separator: " ").enumerated().map { index, word in
      .init(text: String(word), span: TimeSpan(start: start + each * Double(index), end: start + each * Double(index + 1)))
    }
  }

  @Test func tokensBecomeWords() {
    let tokens: [(text: String, span: TimeSpan?)] = [
      ("Hello", TimeSpan(start: 0, end: 0.4)), (",", TimeSpan(start: 0.4, end: 0.45)),
      (" wor", TimeSpan(start: 0.5, end: 0.7)), ("ld", TimeSpan(start: 0.7, end: 0.9)), (" ", nil), ("again", TimeSpan(start: 1, end: 1.3)),
    ]
    let result = CaptionGrouping.words(fromTokens: tokens)
    #expect(result.map(\.text) == ["Hello,", "world", "again"])
    #expect(result[0].span == TimeSpan(start: 0, end: 0.45))
    #expect(result[1].span == TimeSpan(start: 0.5, end: 0.9))
  }

  @Test func breaksAtSentenceEnds() {
    let lines = CaptionGrouping.lines(from: words("Hi there. How are you"))
    #expect(lines.map(\.text) == ["Hi there.", "How are you"])
  }

  @Test func breaksLongLines() {
    let lines = CaptionGrouping.lines(from: words("one two three four five six seven eight", each: 0.2))
    #expect(lines.allSatisfy { $0.text.split(separator: " ").count <= 6 && $0.text.count <= 34 })
    #expect(lines.map(\.text).joined(separator: " ") == "one two three four five six seven eight")
  }

  @Test func breaksAtPauses() {
    let lines = CaptionGrouping.lines(from: words("so") + words("anyway then", from: 2))
    #expect(lines.map(\.text) == ["so", "anyway then"])
    // A single short word stays up long enough to read.
    #expect(lines[0].end - lines[0].start >= 0.6 - 1e-9)
    #expect(lines[0].end <= lines[1].start)
  }

  @Test func keepsAWordTimeForEveryWord() {
    let lines = CaptionGrouping.lines(from: words("a b c d e f g h i j"))
    #expect(lines.allSatisfy { $0.wordTimes.count == $0.text.split(separator: " ").count })
  }
}
