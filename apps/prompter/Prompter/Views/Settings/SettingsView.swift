import SwiftUI

struct SettingsView: View {
  @Environment(\.dismiss) private var dismiss
  @AppStorage(PrompterSettings.fontSizeKey) private var fontSize = PrompterSettings.defaultFontSize
  @AppStorage(PrompterSettings.overlayHeightKey) private var overlayHeight = PrompterSettings.defaultOverlayHeight
  @AppStorage(PrompterSettings.overlayOpacityKey) private var overlayOpacity = PrompterSettings.defaultOverlayOpacity
  @AppStorage(PrompterSettings.mirrorTextKey) private var mirrorText = false
  @AppStorage(PrompterSettings.autoWPMKey) private var autoWPM = PrompterSettings.defaultAutoWPM
  @AppStorage(PrompterSettings.autoStartKey) private var autoStart = true
  @AppStorage(PrompterSettings.frontCameraKey) private var frontCamera = true
  @AppStorage(PrompterSettings.captionStyleKey) private var captionStyle = OverlayStyle.box.rawValue
  @AppStorage(PrompterSettings.captionLanguageKey) private var captionLanguage = ""
  @AppStorage(PrompterSettings.minPauseKey) private var minPause = PrompterSettings.defaultMinPause
  @AppStorage(PrompterSettings.blurBackgroundKey) private var blurBackground = true

  var body: some View {
    NavigationStack {
      Form {
        Section("Script") {
          VStack(alignment: .leading) {
            Text("Text size: \(Int(fontSize)) pt")
            Slider(value: $fontSize, in: PrompterSettings.fontSizeRange, step: 1)
          }
          VStack(alignment: .leading) {
            Text("Panel height: \(Int(overlayHeight * 100))% of the screen")
            Slider(value: $overlayHeight, in: PrompterSettings.overlayHeightRange, step: 0.05)
          }
          VStack(alignment: .leading) {
            Text("Panel darkness: \(Int(overlayOpacity * 100))%")
            Slider(value: $overlayOpacity, in: 0.2...0.9, step: 0.05)
          }
          Toggle("Mirror text", isOn: $mirrorText)
          Text("Mirror it when you read the phone through a teleprompter glass.")
            .font(.footnote)
            .foregroundStyle(.secondary)
        }

        Section {
          Stepper("\(autoWPM) words per minute", value: $autoWPM, in: PrompterSettings.wpmRange, step: 10)
          Toggle("Start scrolling when recording starts", isOn: $autoStart)
        } header: {
          Text("Scroll")
        } footer: {
          Text("A relaxed talking pace is 120–150. Change it live with − and + in the recorder; tap the script to pause or resume, drag it to move.")
        }

        Section("Camera") {
          Picker("Start with", selection: $frontCamera) {
            Text("Front camera").tag(true)
            Text("Back camera").tag(false)
          }
        }

        Section {
          Picker("Caption language", selection: $captionLanguage) {
            ForEach(PrompterSettings.captionLanguages, id: \.id) { language in
              Text(language.name).tag(language.id)
            }
          }
          Picker("Caption style", selection: $captionStyle) {
            ForEach(OverlayStyle.allCases) { style in
              Text(style.title).tag(style.rawValue)
            }
          }
          VStack(alignment: .leading) {
            Text("Remove pauses longer than \(minPause.formatted(.number.precision(.fractionLength(1)))) s")
            Slider(value: $minPause, in: PrompterSettings.minPauseRange, step: 0.1)
          }
          Toggle("Blurred background", isOn: $blurBackground)
        } header: {
          Text("Editing")
        } footer: {
          Text("What new recordings start with; each one can be changed in the editor. The blurred background fills the empty space when a video is fitted into another shape, like a tall video in a square. Off uses black.")
        }

        Section("About") {
          LabeledContent("Version", value: Bundle.main.shortVersion)
        }
      }
      .navigationTitle("Settings")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .confirmationAction) {
          Button("Done") { dismiss() }
        }
      }
    }
  }
}

extension Bundle {
  var shortVersion: String {
    let version = infoDictionary?["CFBundleShortVersionString"] as? String ?? "?"
    let build = infoDictionary?["CFBundleVersion"] as? String ?? "?"
    return "\(version) (\(build))"
  }
}
