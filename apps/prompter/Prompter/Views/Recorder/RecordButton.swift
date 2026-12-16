import SwiftUI

struct RecordButton: View {
  let isRecording: Bool
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      ZStack {
        Circle()
          .strokeBorder(.white, lineWidth: 4)
          .frame(width: 76, height: 76)
        RoundedRectangle(cornerRadius: isRecording ? 8 : 32, style: .continuous)
          .fill(.red)
          .frame(width: isRecording ? 32 : 64, height: isRecording ? 32 : 64)
      }
      .contentShape(Circle())
    }
    .buttonStyle(.plain)
    .animation(.spring(duration: 0.3, bounce: 0.2), value: isRecording)
    .accessibilityLabel(isRecording ? "Stop recording" : "Start recording")
  }
}
