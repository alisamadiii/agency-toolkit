import SwiftUI

enum EditorTool: String, Identifiable {
  case pauses, speed, aspect, captions, text, overlay, music

  var id: String { rawValue }

  var title: String {
    switch self {
    case .pauses: "Remove Pauses"
    case .speed: "Speed"
    case .aspect: "Aspect Ratio"
    case .captions: "Captions"
    case .text: "Text"
    case .overlay: "Overlay"
    case .music: "Music"
    }
  }
}

/// The editor: the video on top, the timeline under it, tools at the bottom.
struct EditorView: View {
  var model: EditorModel
  let recording: Recording

  @Environment(\.dismiss) private var dismiss
  @State private var tool: EditorTool?
  @State private var flow = ExportFlow()

  var body: some View {
    VStack(spacing: 0) {
      topBar
      EditorPreview(model: model, interactive: true)
        .padding(.horizontal, 12)
        .padding(.vertical, 6)
      transport
      EditorTimeline(model: model)
        .frame(height: model.project.clips.isEmpty ? 150 : 150 + EditorTimeline.clipHeight + 4)
        .background(Color(white: 0.07))
      Group {
        if let tool {
          panel(tool)
            .transition(.move(edge: .bottom).combined(with: .opacity))
        } else {
          toolbar
            .transition(.opacity)
        }
      }
      .frame(maxWidth: .infinity)
      .background(Color(white: 0.11).ignoresSafeArea(edges: .bottom))
    }
    .background(Color.black.ignoresSafeArea())
    .preferredColorScheme(.dark)
    .task {
      await model.loadEditingAssets()
      #if DEBUG
      await openDebugTool()
      #endif
    }
    .onDisappear { model.pause() }
    .onChange(of: model.selectedText) { _, selected in
      if selected != nil, tool != .text {
        withAnimation(.spring(duration: 0.3)) { tool = .text }
      }
    }
    .onChange(of: model.selectedClip) { _, selected in
      if selected != nil, tool != .overlay {
        withAnimation(.spring(duration: 0.3)) { tool = .overlay }
      }
    }
    .alert("Something went wrong", isPresented: Binding(get: { model.message != nil }, set: { if !$0 { model.message = nil } })) {
      Button("OK", role: .cancel) {}
    } message: {
      Text(model.message ?? "")
    }
    .exportFlow(flow)
  }

  // MARK: Bars

  private var topBar: some View {
    HStack(spacing: 18) {
      Button("Done") { dismiss() }
        .fontWeight(.semibold)
      Spacer()
      Button("Undo", systemImage: "arrow.uturn.backward") { model.undo() }
        .disabled(!model.canUndo)
      Button("Redo", systemImage: "arrow.uturn.forward") { model.redo() }
        .disabled(!model.canRedo)
      Spacer()
      Menu {
        Button("Save to Photos", systemImage: "square.and.arrow.down") {
          model.pause()
          flow.run(.photos, recording: recording)
        }
        Button("Share", systemImage: "square.and.arrow.up") {
          model.pause()
          flow.run(.share, recording: recording)
        }
      } label: {
        Text("Export")
          .font(.subheadline.weight(.bold))
          .padding(.horizontal, 14)
          .padding(.vertical, 7)
          .background(Color.accentColor, in: Capsule())
          .foregroundStyle(.white)
      }
      .disabled(flow.isBusy)
    }
    .labelStyle(.iconOnly)
    .font(.body)
    .padding(.horizontal, 16)
    .padding(.vertical, 8)
  }

  private var transport: some View {
    HStack {
      Text(model.time.preciseClock)
        .frame(width: 70, alignment: .leading)
      Spacer()
      Button {
        model.togglePlay()
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
      } label: {
        Image(systemName: model.isPlaying ? "pause.fill" : "play.fill")
          .font(.title2)
          .contentTransition(.symbolEffect(.replace))
          .frame(width: 44, height: 36)
      }
      .tint(.white)
      Spacer()
      Text(model.duration.preciseClock)
        .frame(width: 70, alignment: .trailing)
    }
    .font(.caption.monospacedDigit())
    .foregroundStyle(.secondary)
    .padding(.horizontal, 16)
    .padding(.bottom, 4)
  }

  private var toolbar: some View {
    ScrollView(.horizontal, showsIndicators: false) {
      HStack(spacing: 4) {
        toolButton("Split", "scissors", enabled: model.canSplit) { model.split() }
        toolButton("Delete", "trash", enabled: model.canDelete) { model.deleteSelectedSegment() }
        Divider().frame(height: 32).padding(.horizontal, 4)
        toolButton("Pauses", "waveform.badge.minus") { open(.pauses) }
        toolButton("Speed", "gauge.with.dots.needle.67percent") { open(.speed) }
        toolButton("Aspect", "aspectratio") { open(.aspect) }
        toolButton("Captions", "captions.bubble") { open(.captions) }
        toolButton("Text", "textformat") { open(.text) }
        toolButton("Overlay", "rectangle.on.rectangle") { open(.overlay) }
        toolButton("Music", "music.note") { open(.music) }
      }
      .padding(.horizontal, 10)
      .padding(.vertical, 10)
    }
  }

  private func toolButton(_ title: String, _ symbol: String, enabled: Bool = true, action: @escaping () -> Void) -> some View {
    Button(action: action) {
      VStack(spacing: 5) {
        Image(systemName: symbol)
          .font(.system(size: 19))
          .frame(height: 24)
        Text(title)
          .font(.caption2)
      }
      .frame(width: 62, height: 52)
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .foregroundStyle(enabled ? .white : .white.opacity(0.3))
    .disabled(!enabled)
  }

  private func open(_ next: EditorTool) {
    UIImpactFeedbackGenerator(style: .light).impactOccurred()
    withAnimation(.spring(duration: 0.3)) { tool = next }
  }

  private func panel(_ tool: EditorTool) -> some View {
    VStack(spacing: 10) {
      HStack {
        Text(tool.title)
          .font(.subheadline.weight(.semibold))
        Spacer()
        Button("Done") {
          model.endGesture()
          model.selectedText = nil
          model.selectedClip = nil
          withAnimation(.spring(duration: 0.3)) { self.tool = nil }
        }
        .font(.subheadline.weight(.semibold))
      }
      switch tool {
      case .pauses: PausePanel(model: model)
      case .speed: SpeedPanel(model: model)
      case .aspect: AspectPanel(model: model)
      case .captions: CaptionPanel(model: model)
      case .text: TextPanel(model: model)
      case .overlay: OverlayPanel(model: model)
      case .music: MusicPanel(model: model)
      }
    }
    .padding(.horizontal, 16)
    .padding(.top, 12)
    .padding(.bottom, 8)
  }

  #if DEBUG
  /// Simulator convenience: `SIMCTL_CHILD_PROMPTER_TOOL=pauses|speed|aspect|captions|text|overlay|music` opens that panel
  /// with something in it, for screenshots. With `SIMCTL_CHILD_PROMPTER_RECORD=buttons|open|sample|image` the overlay panel
  /// starts empty, opens its camera, takes the sample clip the camera offers where there is none, or adds a picture.
  private func openDebugTool() async {
    guard let raw = ProcessInfo.processInfo.environment["PROMPTER_TOOL"], let wanted = EditorTool(rawValue: raw) else { return }
    switch wanted {
    case .aspect:
      model.mutate {
        $0.canvas.aspect = .square
        $0.canvas.mode = .fit
      }
    case .captions:
      if model.project.captions.isEmpty { model.generateCaptions() }
    case .text:
      if model.project.texts.isEmpty { model.addText() } else { model.selectedText = model.project.texts.first?.id }
    case .overlay:
      if let record = ProcessInfo.processInfo.environment["PROMPTER_RECORD"] {
        if record == "image" {
          let picture = UIGraphicsImageRenderer(size: CGSize(width: 800, height: 500)).image { context in
            UIColor.systemTeal.setFill()
            context.fill(CGRect(x: 0, y: 0, width: 800, height: 500))
            ("Screenshot" as NSString).draw(at: CGPoint(x: 60, y: 190), withAttributes: [
              .font: UIFont.boldSystemFont(ofSize: 110), .foregroundColor: UIColor.white,
            ])
          }
          if let data = picture.pngData() { model.addImage(data, title: "Pasted image") }
        }
      } else if let clip = model.project.clips.first {
        model.selectedClip = clip.id
        if let raw = ProcessInfo.processInfo.environment["PROMPTER_ANIMATION"] {
          model.updateClip(clip.id) {
            $0.intro = EditProject.ClipAnimation(rawValue: raw)
            $0.outro = .fade
          }
          tool = wanted
          model.seek(to: clip.start + clip.animationDuration * 0.35)
          return
        }
      } else {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("Website demo.mov")
        try? FileManager.default.removeItem(at: url)
        if (try? await SampleClip.write(to: url, size: CGSize(width: 1280, height: 720), seconds: 3)) != nil {
          model.addClip(from: url, temporary: true)
        }
      }
    case .speed:
      model.selectedSegment = model.project.segments.first?.id
    case .pauses, .music:
      break
    }
    tool = wanted
    model.seek(to: min(1.5, model.duration))
  }
  #endif
}
