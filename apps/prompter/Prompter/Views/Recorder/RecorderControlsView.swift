import SwiftUI

struct RecorderControlsView: View {
  var model: RecorderViewModel
  let onClose: () -> Void
  let onSettings: () -> Void

  @AppStorage(PrompterSettings.autoWPMKey) private var autoWPM = PrompterSettings.defaultAutoWPM

  var body: some View {
    VStack(spacing: 18) {
      HStack(spacing: 12) {
        if model.isRecording {
          Label(model.elapsedText, systemImage: "record.circle.fill")
            .monospacedDigit()
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(.white)
            .padding(.horizontal, 12)
            .padding(.vertical, 6)
            .background(.red, in: Capsule())
            .transition(.scale.combined(with: .opacity))
        }
        if model.thermalSerious {
          Image(systemName: "thermometer.high")
            .foregroundStyle(.orange)
            .padding(8)
            .background(.black.opacity(0.5), in: Circle())
            .accessibilityLabel("Phone is getting hot")
        }
      }
      .animation(.spring(duration: 0.3), value: model.isRecording)

      HStack(spacing: 14) {
        smallButton("Restart script", systemImage: "arrow.counterclockwise") { model.restartScript() }
        smallButton("Slower", systemImage: "minus") { model.adjustWPM(by: -10) }
        Text("\(autoWPM) wpm")
          .monospacedDigit()
          .font(.subheadline.weight(.semibold))
          .foregroundStyle(.white)
          .frame(minWidth: 72)
          .padding(.vertical, 8)
          .background(.black.opacity(0.5), in: Capsule())
        smallButton("Faster", systemImage: "plus") { model.adjustWPM(by: 10) }
        Button(model.isPlaying ? "Pause" : "Play", systemImage: model.isPlaying ? "pause.fill" : "play.fill") {
          model.togglePlay()
        }
        .labelStyle(.iconOnly)
        .font(.body.weight(.semibold))
        .foregroundStyle(model.isPlaying ? .black : .white)
        .frame(width: 40, height: 40)
        .background(model.isPlaying ? AnyShapeStyle(Color.accentColor) : AnyShapeStyle(.black.opacity(0.5)), in: Circle())
        .contentTransition(.symbolEffect(.replace))
        .disabled(model.paragraphs.isEmpty)
      }

      HStack {
        controlButton("Close", systemImage: "xmark", action: onClose)
          .disabled(model.isRecording)
        Spacer()
        RecordButton(isRecording: model.isRecording) { model.toggleRecording() }
          .disabled(model.capture == nil || model.isSaving)
          .opacity(model.capture == nil ? 0.4 : 1)
        Spacer()
        if model.isRecording {
          controlButton("Settings", systemImage: "gearshape", action: onSettings)
        } else {
          controlButton("Flip camera", systemImage: "arrow.triangle.2.circlepath.camera") { model.flipCamera() }
            .disabled(model.capture == nil)
            .contextMenu {
              Button("Settings", systemImage: "gearshape", action: onSettings)
            }
        }
      }
      .padding(.horizontal, 28)
    }
    .padding(.bottom, 12)
  }

  private func smallButton(_ title: String, systemImage: String, action: @escaping () -> Void) -> some View {
    Button(title, systemImage: systemImage, action: action)
      .labelStyle(.iconOnly)
      .font(.body.weight(.semibold))
      .foregroundStyle(.white)
      .frame(width: 40, height: 40)
      .background(.black.opacity(0.5), in: Circle())
  }

  private func controlButton(_ title: String, systemImage: String, action: @escaping () -> Void) -> some View {
    Button(title, systemImage: systemImage, action: action)
      .labelStyle(.iconOnly)
      .font(.title3.weight(.medium))
      .foregroundStyle(.white)
      .frame(width: 52, height: 52)
      .background(.black.opacity(0.5), in: Circle())
  }
}
