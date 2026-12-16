import Foundation

/// Turns the transcriber's stream of timed pieces into short caption lines.
nonisolated enum CaptionGrouping {
  struct Word: Sendable, Equatable {
    var text: String
    var span: TimeSpan
  }

  /// Joins pieces into words. A piece that starts with a space starts a new word;
  /// anything else (punctuation, a word ending) sticks to the word before it.
  static func words(fromTokens tokens: [(text: String, span: TimeSpan?)]) -> [Word] {
    var words: [Word] = []
    var breakPending = true
    for token in tokens {
      let parts = token.text.split(whereSeparator: \.isWhitespace).map(String.init)
      guard !parts.isEmpty else {
        breakPending = true
        continue
      }
      let startsNewWord = breakPending || (token.text.first?.isWhitespace ?? false)
      let previousEnd = words.last?.span.end ?? 0
      let span = token.span ?? TimeSpan(start: previousEnd, end: previousEnd)
      let step = span.duration / Double(parts.count)
      for (index, part) in parts.enumerated() {
        let partSpan = TimeSpan(start: span.start + step * Double(index), end: span.start + step * Double(index + 1))
        if index == 0, !startsNewWord, !words.isEmpty {
          words[words.count - 1].text += part
          if token.span != nil { words[words.count - 1].span.end = max(words[words.count - 1].span.end, partSpan.end) }
        } else {
          words.append(Word(text: part, span: partSpan))
        }
      }
      breakPending = token.text.last?.isWhitespace ?? false
    }
    return words
  }

  /// Breaks at sentence ends, at pauses, and when a line gets long.
  static func lines(
    from words: [Word], maxWords: Int = 6, maxDuration: Double = 2.5, maxGap: Double = 0.6, maxCharacters: Int = 34
  ) -> [EditProject.CaptionLine] {
    var lines: [EditProject.CaptionLine] = []
    var current: [Word] = []

    func flush() {
      guard let first = current.first, let last = current.last else { return }
      lines.append(EditProject.CaptionLine(
        start: first.span.start, end: last.span.end,
        text: current.map(\.text).joined(separator: " "),
        wordTimes: current.map(\.span)
      ))
      current = []
    }

    for word in words {
      if let first = current.first, let last = current.last {
        let characters = current.reduce(0) { $0 + $1.text.count + 1 } + word.text.count
        let endsSentence = last.text.last.map { ".?!".contains($0) } ?? false
        if current.count >= maxWords || word.span.end - first.span.start > maxDuration
          || word.span.start - last.span.end > maxGap || characters > maxCharacters || endsSentence
        {
          flush()
        }
      }
      current.append(word)
    }
    flush()

    // Keep very short lines on screen long enough to read, without running into the next one.
    for index in lines.indices {
      let nextStart = index + 1 < lines.count ? lines[index + 1].start : .infinity
      let wanted = max(lines[index].end, lines[index].start + 0.6)
      lines[index].end = max(lines[index].end, min(wanted, nextStart))
    }
    return lines
  }
}
