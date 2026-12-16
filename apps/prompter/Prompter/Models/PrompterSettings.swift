import Foundation

/// `@AppStorage` keys and defaults shared by Settings and the recorder.
nonisolated enum PrompterSettings {
  static let fontSizeKey = "fontSize"
  static let defaultFontSize: Double = 28
  static let fontSizeRange: ClosedRange<Double> = 18...48

  static let overlayHeightKey = "overlayHeightFraction"
  static let defaultOverlayHeight: Double = 0.35
  static let overlayHeightRange: ClosedRange<Double> = 0.2...0.6

  static let overlayOpacityKey = "overlayOpacity"
  static let defaultOverlayOpacity: Double = 0.55

  static let autoWPMKey = "autoWPM"
  static let defaultAutoWPM = 140
  static let wpmRange: ClosedRange<Int> = 60...300

  /// Start the scroll the moment recording starts.
  static let autoStartKey = "autoStartScroll"

  static let mirrorTextKey = "mirrorText"
  static let frontCameraKey = "defaultCameraFront"

  /// Raw `OverlayStyle` new captions start with.
  static let captionStyleKey = "captionStyle"
  /// Locale identifier captions are transcribed in. Empty follows the phone's language.
  static let captionLanguageKey = "captionLanguage"
  static let captionLanguages: [(id: String, name: String)] = [
    ("", "Phone language"), ("en-US", "English (US)"), ("en-GB", "English (UK)"), ("es-ES", "Spanish"),
    ("fr-FR", "French"), ("de-DE", "German"), ("it-IT", "Italian"), ("pt-BR", "Portuguese"),
    ("ja-JP", "Japanese"), ("ko-KR", "Korean"), ("zh-CN", "Chinese"),
  ]

  /// Shortest pause, in seconds, that Remove Pauses cuts.
  static let minPauseKey = "minPause"
  static let defaultMinPause: Double = 0.7
  static let minPauseRange: ClosedRange<Double> = 0.4...2

  /// Fill the empty part of a reshaped video with a blurred copy of it instead of black.
  static let blurBackgroundKey = "blurBackground"

  static var captionLocale: Locale {
    let id = UserDefaults.standard.string(forKey: captionLanguageKey) ?? ""
    return id.isEmpty ? .current : Locale(identifier: id)
  }

  /// A fresh edit for a new recording, starting from the defaults chosen in Settings.
  static func newProject(sourceDuration: Double) -> EditProject {
    var project = EditProject(sourceDuration: sourceDuration)
    let defaults = UserDefaults.standard
    if let raw = defaults.string(forKey: captionStyleKey), let style = OverlayStyle(rawValue: raw) {
      project.captionStyle = style
    }
    project.canvas.background = (defaults.object(forKey: blurBackgroundKey) as? Bool ?? true) ? .blur : .black
    return project
  }
}
