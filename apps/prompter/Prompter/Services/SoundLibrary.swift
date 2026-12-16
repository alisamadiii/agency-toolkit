@preconcurrency import AVFoundation

/// The app's sound effects. Each one is made here from a little maths instead of shipping audio files,
/// written once to the caches folder, and mixed into the edit from there.
nonisolated enum SoundLibrary {
  static let sampleRate = 44_100.0
  /// How loud an effect plays in the mix.
  static let volume: Float = 0.8

  /// The effect as samples between -1 and 1.
  static func samples(for effect: EditProject.SoundEffect) -> [Float] {
    var noise = Noise()
    var raw: [Double]
    switch effect {
    case .pop:
      // A tone that drops fast, like a cork.
      var phase = 0.0
      raw = render(seconds: 0.16) { t in
        phase += 2 * .pi * (150 + 520 * exp(-t * 40)) / sampleRate
        return sin(phase) * exp(-t * 32)
      }
    case .bubble:
      // A tone that climbs, like a drop of water.
      var phase = 0.0
      let length = 0.18
      raw = render(seconds: length) { t in
        let along = t / length
        phase += 2 * .pi * (320 + 950 * along * along) / sampleRate
        return sin(phase) * sin(.pi * along)
      }
    case .whoosh:
      // Air rushing past: noise through a filter that sweeps upwards.
      var filter = BandPass()
      let length = 0.5
      raw = render(seconds: length) { t in
        let along = t / length
        let swell = sin(.pi * along)
        return filter.next(noise.next(), frequency: 350 * pow(10, along)) * swell * swell
      }
    case .swish:
      // A shorter, brighter pass.
      var filter = BandPass()
      let length = 0.28
      raw = render(seconds: length) { t in
        let along = t / length
        return filter.next(noise.next(), frequency: 1400 + 4200 * along) * sqrt(along) * (1 - along) * (1 - along)
      }
    case .click:
      raw = render(seconds: 0.15) { t in
        sin(2 * .pi * 1800 * t) * exp(-t * 120) + noise.next() * exp(-t * 320) * 0.4
      }
    case .ding:
      // A small bell: a note and two quieter overtones that fade sooner.
      let note = 1318.5
      raw = render(seconds: 0.9) { t in
        sin(2 * .pi * note * t) * exp(-t * 5)
          + sin(2 * .pi * note * 2 * t) * exp(-t * 9) * 0.4
          + sin(2 * .pi * note * 3.01 * t) * exp(-t * 14) * 0.2
      }
    }
    // Soft edges so nothing clicks, and the same peak for every effect.
    let edge = Int(sampleRate * 0.004)
    for index in 0..<min(edge, raw.count) {
      let gain = Double(index) / Double(edge)
      raw[index] *= gain
      raw[raw.count - 1 - index] *= gain
    }
    let peak = raw.map(abs).max() ?? 0
    guard peak > 0 else { return raw.map { _ in 0 } }
    return raw.map { Float($0 / peak * 0.85) }
  }

  private static func render(seconds: Double, _ sample: (Double) -> Double) -> [Double] {
    (0..<Int(seconds * sampleRate)).map { sample(Double($0) / sampleRate) }
  }

  /// The effect as a sound file, made on first use.
  static func url(for effect: EditProject.SoundEffect) throws -> URL {
    let folder = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("SoundEffects")
    let url = folder.appendingPathComponent("\(effect.rawValue)-1.wav")
    if FileManager.default.fileExists(atPath: url.path) { return url }
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    try wave(samples(for: effect)).write(to: url, options: .atomic)
    return url
  }

  @concurrent
  static func load(_ effects: Set<EditProject.SoundEffect>) async -> [EditProject.SoundEffect: MusicMedia] {
    var loaded: [EditProject.SoundEffect: MusicMedia] = [:]
    for effect in effects {
      guard let url = try? url(for: effect), let media = try? await MusicMedia.load(url: url) else { continue }
      loaded[effect] = media
    }
    return loaded
  }

  /// A 16-bit mono WAV file.
  static func wave(_ samples: [Float]) -> Data {
    var data = Data()
    func append<T: FixedWidthInteger>(_ value: T) {
      withUnsafeBytes(of: value.littleEndian) { data.append(contentsOf: $0) }
    }
    let bytes = UInt32(samples.count * 2)
    data.append(contentsOf: Array("RIFF".utf8))
    append(36 + bytes)
    data.append(contentsOf: Array("WAVEfmt ".utf8))
    append(UInt32(16))
    append(UInt16(1))
    append(UInt16(1))
    append(UInt32(sampleRate))
    append(UInt32(sampleRate) * 2)
    append(UInt16(2))
    append(UInt16(16))
    data.append(contentsOf: Array("data".utf8))
    append(bytes)
    for sample in samples { append(Int16(max(-1, min(1, sample)) * 32767)) }
    return data
  }

  /// The same hiss every time, so an effect never changes between runs.
  private struct Noise {
    private var state: UInt32 = 0x2545_F491

    mutating func next() -> Double {
      state = state &* 1_664_525 &+ 1_013_904_223
      return Double(state >> 8) / Double(1 << 23) - 1
    }
  }

  /// Keeps the part of a sound around one frequency.
  private struct BandPass {
    private var low = 0.0
    private var band = 0.0

    mutating func next(_ input: Double, frequency: Double) -> Double {
      let f = 2 * sin(.pi * min(frequency, 7000) / SoundLibrary.sampleRate)
      low += f * band
      let high = input - low - 0.8 * band
      band += f * high
      return band
    }
  }
}
