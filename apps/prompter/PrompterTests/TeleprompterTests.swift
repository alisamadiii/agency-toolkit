import Foundation
import Testing
@testable import Prompter

private func at(_ seconds: Double) -> Date {
  Date(timeIntervalSinceReferenceDate: seconds)
}

@Suite("Teleprompter")
struct TeleprompterTests {
  private func prompter(contentHeight: Double = 1000, tailHeight: Double = 40, pps: Double = 50) -> Teleprompter {
    var p = Teleprompter()
    p.setLayout(contentHeight: contentHeight, tailHeight: tailHeight, at: at(0))
    p.setSpeed(pointsPerSecond: pps, at: at(0))
    return p
  }

  @Test func paceMeansTheSameAtAnyFontSize() {
    // 150 wpm over 300 words that span 3000 points: 2.5 words/s × 10 points/word.
    #expect(Teleprompter.pointsPerSecond(wpm: 150, contentHeight: 3000, wordCount: 300) == 25)
    #expect(Teleprompter.pointsPerSecond(wpm: 150, contentHeight: 0, wordCount: 300) == 0)
    #expect(Teleprompter.pointsPerSecond(wpm: 150, contentHeight: 3000, wordCount: 0) == 0)
  }

  @Test func playsAtSpeedAndStopsAtTheEnd() {
    var p = prompter()
    #expect(p.offset(at: at(5)) == 0)
    p.play(at: at(10))
    #expect(p.offset(at: at(12)) == 100)
    #expect(p.offset(at: at(100)) == 960)
    #expect(p.isFinished(at: at(100)))
    #expect(!p.isFinished(at: at(12)))
  }

  @Test func pauseKeepsThePosition() {
    var p = prompter()
    p.play(at: at(0))
    p.pause(at: at(4))
    #expect(p.offset(at: at(60)) == 200)
    p.play(at: at(60))
    #expect(p.offset(at: at(61)) == 250)
  }

  @Test func speedChangeDoesNotJump() {
    var p = prompter()
    p.play(at: at(0))
    p.setSpeed(pointsPerSecond: 100, at: at(2))
    #expect(p.offset(at: at(2)) == 100)
    #expect(p.offset(at: at(3)) == 200)
  }

  @Test func seekClampsAndContinues() {
    var p = prompter()
    p.seek(to: -50, at: at(0))
    #expect(p.offset(at: at(0)) == 0)
    p.seek(to: 5000, at: at(0))
    #expect(p.offset(at: at(0)) == 960)
    p.play(at: at(0))
    p.seek(to: 300, at: at(10))
    #expect(p.offset(at: at(11)) == 350)
  }

  @Test func restartAfterFinishing() {
    var p = prompter()
    p.play(at: at(0))
    #expect(p.isFinished(at: at(50)))
    p.pause(at: at(50))
    p.play(at: at(60))
    #expect(p.offset(at: at(60)) == 0)
    #expect(p.offset(at: at(61)) == 50)
  }

  @Test func layoutChangeKeepsThePosition() {
    var p = prompter()
    p.play(at: at(0))
    p.setLayout(contentHeight: 2000, tailHeight: 40, at: at(4))
    #expect(p.offset(at: at(4)) == 200)
    #expect(p.maxOffset == 1960)
  }
}
