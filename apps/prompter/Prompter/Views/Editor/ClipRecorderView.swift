import SwiftUI

/// A camera over the editor. The take it films is handed to `onFinish` and the camera closes.
struct ClipRecorderView: View {
  let onFinish: (URL) -> Void

  @Environment(\.dismiss) private var dismiss
  @Environment(\.scenePhase) private var scenePhase
  @State private var model = ClipRecorderModel()

  var body: some View {
    ZStack {
      Color.black.ignoresSafeArea()

      if let capture = model.capture {
        CameraPreviewView(session: capture.session)
          .ignoresSafeArea()
      } else if model.cameraUnavailable {
        ContentUnavailableView {
          Label("No Camera", systemImage: "camera.fill")
        } description: {
          Text("This device has no camera.")
        } actions: {
          #if DEBUG
          Button("Use Sample Clip") { model.useSampleClip() }
            .buttonStyle(.borderedProminent)
          #endif
        }
        .foregroundStyle(.white)
      }

      if model.cameraAccess == .denied {
        ContentUnavailableView {
          Label("Camera and Microphone Needed", systemImage: "camera.fill")
        } description: {
          Text("Prompter records video and sound of you. Allow both in Settings.")
        } actions: {
          Button("Open Settings") { PermissionService.openSettings() }
            .buttonStyle(.borderedProminent)
          Button("Close") { dismiss() }
        }
        .foregroundStyle(.white)
      } else {
        VStack(spacing: 18) {
          Text("This video goes on top of yours, at the playhead.")
            .font(.footnote.weight(.medium))
            .foregroundStyle(.white)
            .padding(.horizontal, 14)
            .padding(.vertical, 8)
            .background(.black.opacity(0.5), in: Capsule())
            .padding(.top, 12)
            .opacity(model.isRecording ? 0 : 1)
          Spacer(minLength: 0)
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
          HStack {
            controlButton("Close", systemImage: "xmark") { dismiss() }
              .disabled(model.isRecording)
            Spacer()
            RecordButton(isRecording: model.isRecording) { model.toggleRecording() }
              .disabled(model.capture == nil || model.isSaving)
              .opacity(model.capture == nil ? 0.4 : 1)
            Spacer()
            controlButton("Flip camera", systemImage: "arrow.triangle.2.circlepath.camera") { model.flipCamera() }
              .disabled(model.capture == nil || model.isRecording)
          }
          .padding(.horizontal, 28)
          .padding(.bottom, 12)
        }
        .animation(.spring(duration: 0.3), value: model.isRecording)
      }
    }
    .preferredColorScheme(.dark)
    .statusBarHidden()
    .persistentSystemOverlays(.hidden)
    .task { await model.prepare() }
    .onDisappear { model.teardown() }
    .onChange(of: scenePhase) { _, phase in
      if phase != .active { model.handleBackground() }
    }
    .onChange(of: model.finishedURL) { _, url in
      guard let url else { return }
      onFinish(url)
      dismiss()
    }
    .alert("Something went wrong", isPresented: Binding(get: { model.errorMessage != nil }, set: { if !$0 { model.errorMessage = nil } })) {
      Button("OK", role: .cancel) {}
    } message: {
      Text(model.errorMessage ?? "")
    }
    .overlay(alignment: .top) {
      if model.isSaving {
        ProgressView("Saving…")
          .padding(14)
          .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 14))
          .padding(.top, 60)
          .transition(.opacity)
      }
    }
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
