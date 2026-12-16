import SwiftUI

struct RecorderView: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(\.scenePhase) private var scenePhase
  @Environment(\.modelContext) private var context
  @Environment(AppRouter.self) private var router
  @State private var model: RecorderViewModel
  @State private var showSettings = false

  init(script: Script) {
    _model = State(initialValue: RecorderViewModel(script: script))
  }

  var body: some View {
    GeometryReader { proxy in
      ZStack {
        Color.black.ignoresSafeArea()

        if let capture = model.capture {
          CameraPreviewView(session: capture.session)
            .ignoresSafeArea()
        } else if model.cameraUnavailable {
          ContentUnavailableView(
            "No Camera", systemImage: "camera.fill",
            description: Text("This device has no camera. The script still works, so you can rehearse.")
          )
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
          VStack(spacing: 0) {
            if !model.paragraphs.isEmpty {
              ScriptOverlayView(model: model, containerHeight: proxy.size.height)
                .padding(.horizontal, 12)
                .padding(.top, 4)
            }
            Spacer(minLength: 0)
            RecorderControlsView(model: model, onClose: { dismiss() }, onSettings: { showSettings = true })
          }
        }
      }
    }
    .preferredColorScheme(.dark)
    .statusBarHidden()
    .persistentSystemOverlays(.hidden)
    .task {
      model.modelContext = context
      await model.prepare()
    }
    .onDisappear { model.teardown() }
    .onChange(of: scenePhase) { _, phase in
      if phase != .active { model.handleBackground() }
    }
    .sheet(isPresented: $showSettings) {
      SettingsView()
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
    .sensoryFeedback(.success, trigger: model.savedCount)
    .overlay(alignment: .top) {
      if showSavedToast {
        HStack(spacing: 12) {
          Label("Saved in Recordings", systemImage: "checkmark.circle.fill")
            .font(.subheadline.weight(.semibold))
          if let recording = model.lastRecording {
            Button("View") {
              router.open(recording)
              dismiss()
            }
            .font(.subheadline.weight(.bold))
            .buttonStyle(.borderedProminent)
            .buttonBorderShape(.capsule)
            .controlSize(.small)
          }
        }
        .padding(.leading, 16)
        .padding(.trailing, 10)
        .padding(.vertical, 8)
        .background(.ultraThinMaterial, in: Capsule())
        .padding(.top, 60)
        .transition(.move(edge: .top).combined(with: .opacity))
      }
    }
    .onChange(of: model.savedCount) { _, _ in
      withAnimation(.spring(duration: 0.4)) { showSavedToast = true }
      Task {
        try? await Task.sleep(for: .seconds(5))
        withAnimation(.easeOut(duration: 0.3)) { showSavedToast = false }
      }
    }
  }

  @State private var showSavedToast = false
}
